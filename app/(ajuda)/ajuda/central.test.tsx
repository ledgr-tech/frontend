import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CentralDeAjuda } from "./central";
import { PAGINAS, ajudaDaTela, paginaDeAjuda } from "./paginas";
import { TELAS_DO_TUTORIAL } from "@/lib/preferencias";
import PaginaDaAjuda, { generateMetadata } from "./[pagina]/page";

const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({
  notFound: () => notFound(),
  redirect: vi.fn(),
}));

describe("CentralDeAjuda", () => {
  it("mostra a tela: título, para que serve, cada funcionalidade com o como fazer", () => {
    render(<CentralDeAjuda id="fechamentos" />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Fechamentos" }),
    ).toBeInTheDocument();

    const funcoes = screen
      .getAllByRole("heading", { level: 2 })
      .map((titulo) => titulo.textContent);
    expect(funcoes).toEqual(
      PAGINAS.find((p) => p.id === "fechamentos")!.funcoes.map((f) => f.titulo),
    );

    const fechar = screen.getByRole("region", { name: "Fechar o mês" });
    expect(within(fechar).getByText("Como fazer")).toBeInTheDocument();
    // o **negrito** vira <b>, o nome do botão como aparece na tela
    const negritos = within(fechar).getAllByText("Fechar mesmo assim");
    expect(negritos.length).toBeGreaterThan(0);
    expect(negritos.every((el) => el.tagName === "B")).toBe(true);
  });

  it('"Nesta página" lista as funcionalidades com a âncora de cada uma', () => {
    render(<CentralDeAjuda id="comparacao" />);
    const indice = screen.getByRole("complementary", { name: "Nesta página" });
    const links = within(indice).getAllByRole("link");
    expect(links[0]).toHaveAttribute("href", "#resumo");
    // uma seção por vez é a atual
    expect(links.filter((link) => link.hasAttribute("aria-current"))).toHaveLength(1);
    for (const link of links) {
      expect(document.getElementById(link.getAttribute("href")!.slice(1))).not.toBeNull();
    }
  });

  it("anterior e próxima seguem a ordem das telas", () => {
    // as páginas em destaque ficam fora da sequência das telas
    const TELAS = PAGINAS.filter((pagina) => !pagina.destaque);
    const { rerender } = render(<CentralDeAjuda id={TELAS[0].id} />);
    expect(screen.queryByRole("link", { name: /Anterior/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Próxima/ })).toHaveAttribute(
      "href",
      `/ajuda/${TELAS[1].id}`,
    );
    rerender(<CentralDeAjuda id={TELAS.at(-1)!.id} />);
    expect(screen.getByRole("link", { name: /Anterior/ })).toHaveAttribute(
      "href",
      `/ajuda/${TELAS.at(-2)!.id}`,
    );
    expect(screen.queryByRole("link", { name: /Próxima/ })).not.toBeInTheDocument();
  });

  it("a tela aberta fica marcada na lista das telas", () => {
    render(<CentralDeAjuda id="extratos" />);
    const telas = screen.getByRole("navigation", { name: "Telas do Ledgr" });
    expect(within(telas).getAllByRole("link")).toHaveLength(PAGINAS.length);
    expect(within(telas).getByRole("link", { name: "Extratos" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("sem vídeo, fica só a capa, sem prometer o vídeo nem listar capítulos dele", () => {
    // Removemos a demonstração só durante este teste.
    const historico = PAGINAS.find((p) => p.id === "historico")!;
    const demonstracao = historico.demonstracao;
    delete historico.demonstracao;
    try {
      render(<CentralDeAjuda id="historico" />);
      expect(screen.getByRole("button", { name: `Ver a tela ${historico.titulo} maior` })).toBeInTheDocument();
      expect(screen.queryByText(/em breve/)).not.toBeInTheDocument();
      expect(document.querySelector("video")).toBeNull();
      expect(screen.queryByRole("list", { name: "Capítulos do vídeo" })).not.toBeInTheDocument();
    } finally {
      historico.demonstracao = demonstracao;
    }
  });

  it("clicar numa imagem a abre grande, e Fechar fecha", async () => {
    const user = userEvent.setup();
    render(<CentralDeAjuda id="extratos" />);
    await user.click(screen.getByRole("button", { name: /Ampliar a imagem de O painel da conciliação e do arquivo/ }));
    const janela = screen.getByRole("dialog", { hidden: true });
    expect(janela).toHaveAttribute("aria-label", "O painel da conciliação e do arquivo");
    await user.click(within(janela).getByRole("button", { name: "Fechar", hidden: true }));
    expect(screen.queryByRole("dialog", { hidden: true })).not.toBeInTheDocument();
  });
});

describe("a rota /ajuda/[pagina]", () => {
  it("dá 404 para uma página que não existe", async () => {
    await expect(
      PaginaDaAjuda({
        params: Promise.resolve({ pagina: "nao-existe" }),
      } as PageProps<"/ajuda/[pagina]">),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("a aba leva o nome da página da Central (#714)", async () => {
    const params = Promise.resolve({ pagina: "extratos" });
    expect(await generateMetadata({ params } as PageProps<"/ajuda/[pagina]">)).toEqual({ title: "Extratos · Central de ajuda" });
    // a página que não existe é um 404, que tem o nome dele
    const outra = Promise.resolve({ pagina: "nao-existe" });
    expect(await generateMetadata({ params: outra } as PageProps<"/ajuda/[pagina]">)).toEqual({ title: null });
  });

  it("publica Assinatura com as ações do administrador", async () => {
    await expect(
      PaginaDaAjuda({
        params: Promise.resolve({ pagina: "assinatura" }),
      } as PageProps<"/ajuda/[pagina]">),
    ).resolves.toBeDefined();
  });
});

describe("o conteúdo da ajuda", () => {
  it("ids únicos, e toda funcionalidade tem o que faz", () => {
    const ids = PAGINAS.map((pagina) => pagina.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const pagina of PAGINAS) {
      expect(pagina.funcoes.length).toBeGreaterThan(0);
      const funcoes = pagina.funcoes.map((f) => f.id);
      expect(new Set(funcoes).size).toBe(funcoes.length);
      for (const funcao of pagina.funcoes) expect(funcao.faz).not.toBe("");
    }
  });

  it("a Central tem a página Empresas logo depois do Histórico, e as Configurações não falam mais de empresas", () => {
    const ids = PAGINAS.map((pagina) => pagina.id);
    expect(ids.indexOf("empresas")).toBe(ids.indexOf("historico") + 1);
    expect(ids.indexOf("configuracoes")).toBe(ids.indexOf("empresas") + 1);

    const empresas = PAGINAS.find((pagina) => pagina.id === "empresas")!;
    expect(empresas.titulo).toBe("Empresas");
    expect(empresas.onde).toBe("Menu lateral › Empresas");
    expect(existsSync(join("public", empresas.capa.src)), empresas.capa.src).toBe(true);
    expect(empresas.funcoes.map((funcao) => funcao.id)).toEqual(["lista", "abrir", "cadastrar", "nome", "razao-social", "remover", "restaurar", "limite", "equipe"]);
    const cadastrar = empresas.funcoes.find((funcao) => funcao.id === "cadastrar")!;
    for (const botao of ["**Adicionar empresa**", "**Cadastrar empresa**"]) {
      expect(cadastrar.passos?.join(" "), botao).toContain(botao);
    }
    const passosDoLimite = empresas.funcoes.find((funcao) => funcao.id === "limite")!.passos?.join(" ") ?? "";
    expect(passosDoLimite).toContain("comercial@ledgrfinance.com.br");
    expect(passosDoLimite).not.toContain("**Assinatura**");

    // a equipe mudou das Configurações para a aba Equipe desta página
    const equipe = empresas.funcoes.find((funcao) => funcao.id === "equipe")!;
    const passosDaEquipe = equipe.passos?.join(" ") ?? "";
    for (const botao of ["**Equipe**", "**Convidar pessoa**", "**Remover**"]) {
      expect(passosDaEquipe, botao).toContain(botao);
    }
    // o papel editável e a transferência da administração (parte C do #169)
    expect(passosDaEquipe).toContain("**Gestor**");
    expect(passosDaEquipe).toContain("**Analista**");
    expect(passosDaEquipe).toContain("**Tornar administrador**");
    expect(passosDaEquipe).toMatch(/senha atual/);
    expect(passosDaEquipe).toMatch(/você vira \*\*Gestor\*\*/);
    expect(equipe.nota).toMatch(/Só o administrador troca papéis e passa a administração/);
    expect(equipe.figura).toBeDefined();

    const configuracoes = PAGINAS.find((pagina) => pagina.id === "configuracoes")!;
    expect(configuracoes.funcoes.some((funcao) => funcao.id === "empresas" || funcao.id === "equipe")).toBe(false);
    expect(configuracoes.funcoes.find((funcao) => funcao.id === "abrir")!.faz).toContain("Conta, Aparência");
    expect(configuracoes.funcoes.find((funcao) => funcao.id === "abrir")!.faz).not.toContain("Equipe");
    expect(configuracoes.serve).not.toMatch(/empresas|equipe/);
    expect(existsSync(join("public", "ajuda", "configuracoes--equipe.webp"))).toBe(false);
  });

  it("toda capa existe em public/", () => {
    for (const pagina of PAGINAS) expect(existsSync(join("public", pagina.capa.src)), pagina.capa.src).toBe(true);
  });

  it("toda tela com tutorial tem a sua página", () => {
    for (const tela of TELAS_DO_TUTORIAL) expect(ajudaDaTela(tela), tela).toBeDefined();
    expect(ajudaDaTela("divergencia")?.id).toBe("detalhe-da-linha");
    expect(ajudaDaTela(null)).toBeUndefined();
  });
});

describe("a página Nova conciliação ensina a exportar e a importar via IA", () => {
  const funcoes = PAGINAS.find((pagina) => pagina.id === "nova-conciliacao")!.funcoes;

  it("traz a exportação do banco e do sistema e a importação via IA, depois do envio", () => {
    const ids = funcoes.map((funcao) => funcao.id);
    expect(ids.slice(ids.indexOf("enviar"), ids.indexOf("enviar") + 4)).toEqual([
      "enviar",
      "exportar-banco",
      "exportar-sistema",
      "importar-via-ia",
    ]);
  });

  it("a importação termina em enviar o banco, e o PDF aponta para ela", () => {
    const via = funcoes.find((funcao) => funcao.id === "importar-via-ia")!;
    expect(via.passos!.join(" ")).toMatch(/Confirmar.*extrato do banco/);
    expect(funcoes.find((funcao) => funcao.id === "enviar")!.nota).toContain("Importar via IA");
  });
});

describe("a página Conectar o ChatGPT ou o Claude", () => {
  it("a conexão com IA tem a sua página em destaque, com uma aba por IA", () => {
    const pagina = paginaDeAjuda("conectar-ia")!;
    expect(pagina.destaque).toBe(true);
    expect(pagina.video).toBe("conexao-ia");
    expect(pagina.funcoes.map((f) => f.id)).toEqual(["antes", "passo-a-passo", "perguntar", "problemas"]);
    const abas = pagina.funcoes[1].abas!;
    expect(abas.map((a) => [a.id, a.passos.length])).toEqual([["chatgpt", 5], ["claude", 5], ["claude-code", 4]]);
    expect(abas.flatMap((a) => a.passos).every((p) => p.certo.length > 0)).toBe(true);
    expect(abas[2].passos[0].comando).toBe(true);
    expect(pagina.funcoes[0].itens).toHaveLength(4);
    expect(pagina.funcoes[0].itens?.find((item) => item.titulo === "Um plano com a conexão")?.texto).toMatch(/Essencial não a inclui/);
    expect(pagina.funcoes[3].sanfona).toBe(true);
    // cada problema é "Pergunta: resposta", dividido no primeiro ": "
    expect(pagina.funcoes[3].passos!.length).toBeGreaterThanOrEqual(6);
    for (const passo of pagina.funcoes[3].passos!) expect(passo).toMatch(/^[^:]+: \S/);
  });

  it("Configurações resume a conexão e aponta para a página nova", () => {
    const config = paginaDeAjuda("configuracoes")!;
    const ids = config.funcoes.map((f) => f.id);
    expect(ids).not.toContain("conexoes-problemas");
    expect(ids).not.toContain("conexoes-perguntas");
    expect(config.funcoes.find((f) => f.id === "conexoes")!.link!.href).toBe("/ajuda/conectar-ia");
  });

  it("a página em destaque fica num grupo próprio e sem anterior e próxima", () => {
    render(<CentralDeAjuda id="conectar-ia" endereco="https://api.x/mcp" />);
    const telas = screen.getByRole("navigation", { name: "Telas do Ledgr" });
    expect(within(telas).getByText("Destaque")).toBeInTheDocument();
    expect(within(telas).getByRole("link", { name: "Conectar o ChatGPT ou o Claude" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: /Anterior/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Próxima/ })).not.toBeInTheDocument();
  });

  it("as abas trocam com as setas e mostram o comando com o endereço no Claude Code", async () => {
    const user = userEvent.setup();
    render(<CentralDeAjuda id="conectar-ia" endereco="https://api.x/mcp" />);
    const chatgpt = screen.getByRole("tab", { name: "ChatGPT" });
    expect(chatgpt).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", chatgpt.id);
    // a lista numerada continua lista dentro do painel
    expect(within(screen.getByRole("tabpanel")).getByRole("list")).toBeInTheDocument();
    // o clique dá o foco; um focus() direto perde para o foco no título, que a Central põe ao montar
    await user.click(chatgpt);
    await user.keyboard("{ArrowRight}{ArrowRight}");
    const code = screen.getByRole("tab", { name: "Claude Code" });
    expect(code).toHaveAttribute("aria-selected", "true");
    expect(code).toHaveFocus();
    expect(screen.getByText("claude mcp add --transport http ledgr https://api.x/mcp")).toBeInTheDocument();
    await user.keyboard("{Home}");
    expect(chatgpt).toHaveAttribute("aria-selected", "true");
  });

  it("sem endereço, o comando mostra onde achar o endereço", async () => {
    const user = userEvent.setup();
    render(<CentralDeAjuda id="conectar-ia" endereco={null} />);
    await user.click(screen.getByRole("tab", { name: "Claude Code" }));
    expect(screen.getByText(/ledgr <endereço do conector>$/)).toBeInTheDocument();
    expect(screen.queryByText(/undefined|null/)).not.toBeInTheDocument();
  });

  it("cada passo diz quando deu certo e os links levam à ajuda de cada IA", () => {
    render(<CentralDeAjuda id="conectar-ia" endereco={null} />);
    expect(screen.getAllByText(/^Deu certo quando /)).toHaveLength(5);
    expect(screen.getByRole("link", { name: "ajuda do ChatGPT" })).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("link", { name: "ajuda do Claude" })).toHaveAttribute("target", "_blank");
  });

  it("Quando não funciona abre cada problema numa sanfona, e as colunas mostram título e texto", () => {
    render(<CentralDeAjuda id="conectar-ia" endereco={null} />);
    const problemas = document.getElementById("problemas")!;
    expect(problemas.querySelectorAll("details").length).toBeGreaterThanOrEqual(6);
    expect(within(problemas).getByText("Aparece “Pedido indisponível”")).toBeInTheDocument();
    const antes = document.getElementById("antes")!;
    expect(within(antes).getByText("Ser administrador ou gestor")).toBeInTheDocument();
  });

  it("Configurações leva ao passo a passo completo", () => {
    render(<CentralDeAjuda id="configuracoes" />);
    expect(screen.getByRole("link", { name: /Ver o passo a passo completo/ })).toHaveAttribute("href", "/ajuda/conectar-ia");
  });
});

describe("a ajuda diz o que a tela mostra (#610)", () => {
  const E = "app/(app)/e/[empresa]";

  const textoDaSecao = (paginaId: string, funcaoId: string) => {
    const secao = paginaDeAjuda(paginaId)!.funcoes.find((f) => f.id === funcaoId)!;
    const abas = (secao.abas ?? []).flatMap((aba) => aba.passos.map((passo) => passo.texto));
    return [secao.faz, ...(secao.passos ?? []), ...abas, secao.nota ?? ""].join(" ");
  };

  it("descreve os botões de Assinatura", () => {
    expect(textoDaSecao("assinatura", "codigo")).toContain("**Tenho um código de ativação**");
    expect(textoDaSecao("assinatura", "assinar")).toContain("**Assinar e pagar agora**");
    expect(textoDaSecao("assinatura", "cancelar")).toContain("**Gerenciar assinatura**");
  });

  it.each([
    {
      pagina: "visao-geral",
      funcao: "primeiros-passos",
      tela: [`${E}/visao-geral/primeiros-passos.tsx`, `${E}/visao-geral/page.tsx`],
      nomes: [
        "Até quantos dias de diferença dois lançamentos ainda são conciliados?",
        "Nova conciliação",
        "Resolver as divergências",
        "Fechar o mês",
        "Já sei usar",
      ],
    },
    {
      pagina: "visao-geral",
      funcao: "atalhos",
      tela: [`${E}/visao-geral/page.tsx`],
      nomes: [
        "Extratos",
        "Conciliações",
        "Fechamentos",
        "Histórico",
        "Atividade recente",
        "Ver histórico",
        "Executada em",
        "Arquivos",
        "Lançamentos",
        "Conciliação automática",
        "Ver",
      ],
    },
    {
      pagina: "nova-conciliacao",
      funcao: "importar-via-ia",
      tela: [`${E}/conciliacoes/nova/ia/[id]/revisao.tsx`],
      nomes: [
        "Corrigir",
        "Remover",
        "Manter",
        "Acrescentar linha",
        "Confira antes de confirmar",
        "Entradas",
        "Saídas",
        "Período",
        "Saldo final do arquivo",
        "Atualizar resumo",
        "Descartar importação",
        "Descartar de vez",
        "Voltar",
      ],
    },
    {
      pagina: "nova-conciliacao",
      funcao: "apontar-colunas",
      tela: [`${E}/conciliacoes/nova/importacao-interrompida.tsx`],
      nomes: [
        "Importação interrompida",
        "Colunas encontradas no arquivo",
        "Apontar as colunas",
        "Subir outro arquivo",
        "De quais colunas o Ledgr precisa",
        "Data",
        "Histórico",
        "Valor",
        "Ignorar",
        "Como o Ledgr vai ler",
        "Confirmar mapeamento",
      ],
    },
    {
      pagina: "detalhe-da-linha",
      funcao: "lados",
      tela: [`${E}/conciliacoes/[id]/[linha]/detalhe.tsx`, "lib/adaptadores.ts"],
      nomes: [
        "Extrato do banco",
        "Fonte da verdade",
        "Extrato do sistema",
        "Conciliado",
        "Valor do banco aceito",
        "Justificada",
        "Precisa de ajuste",
        "Data do lançamento",
        "Tipo",
        "sem par",
      ],
    },
    {
      pagina: "fechamentos",
      funcao: "fechar",
      tela: [`${E}/fechamentos/mesa.tsx`],
      nomes: [
        "Revisar pendências",
        "Ver extratos",
        "Fechar mesmo assim",
        "Ressalva",
        "Fechar com ressalva",
        "Cancelar",
        "Fechado com ressalva",
      ],
    },
    {
      pagina: "empresas",
      funcao: "equipe",
      tela: [`${E}/empresas/painel-da-equipe.tsx`],
      nomes: ["Convites pendentes", "Cancelar convite"],
    },
    // a revisão da #678
    {
      pagina: "visao-geral",
      funcao: "estado-do-mes",
      tela: [`${E}/visao-geral/page.tsx`],
      nomes: ["Saldo do banco", "Ver a conciliação", "Pendências", "Revisar"],
    },
    {
      pagina: "extratos",
      funcao: "painel",
      tela: [`${E}/extratos/macos.tsx`],
      nomes: ["Abrir a conciliação", "Enviar nova versão do sistema", "Ver a versão em uso"],
    },
    {
      pagina: "conciliacoes",
      funcao: "previa",
      tela: [`${E}/dashboard/lista-de-trabalho.tsx`, `${E}/conciliacoes/[id]/nova-versao.tsx`],
      nomes: ["Conferidas", "Abrir a comparação", "Enviar nova versão"],
    },
    {
      pagina: "comparacao",
      funcao: "filtros",
      tela: [`${E}/conciliacoes/[id]/page.tsx`],
      nomes: ["Todos", "Só revisão", "Justificadas", "Valor aceito", "Todas", "Entradas", "Saídas", "Descrição, valor ou data", "Visto", "Padrão", "Compacta"],
    },
    {
      pagina: "comparacao",
      funcao: "selecionar",
      tela: [`${E}/conciliacoes/[id]/page.tsx`],
      nomes: ["Selecionar todas", "Selecionar todas as divergências do filtro", "Limpar seleção"],
    },
    {
      pagina: "comparacao",
      funcao: "revisao",
      tela: [`${E}/conciliacoes/[id]/revisao-da-conciliacao.tsx`, `${E}/conciliacoes/[id]/aviso-de-tudo-decidido.tsx`],
      nomes: ["Ver a revisão", "Vale olhar de novo", "Rever as justificadas", "Rever os valores aceitos", "Ir para o fechamento"],
    },
    {
      pagina: "detalhe-da-linha",
      funcao: "decidir",
      tela: [`${E}/conciliacoes/[id]/[linha]/detalhe.tsx`, `${E}/conciliacoes/[id]/painel-do-extrato.tsx`, `${E}/conciliacoes/[id]/page.tsx`],
      nomes: ["Aceitar valor do banco", "Confirmar", "Desfazer aceite", "Histórico do lançamento", "Visto", "Justificar", "Desfazer justificativa"],
    },
    {
      pagina: "fechamentos",
      funcao: "relatorio",
      tela: [`${E}/fechamentos/mesa.tsx`, `${E}/conciliacoes/[id]/exportar-csv.tsx`],
      nomes: ["Baixar PDF", "Exportar CSV"],
    },
    {
      pagina: "historico",
      funcao: "lista",
      tela: [`${E}/historico/por-conciliacao.tsx`],
      nomes: ["Todas", "Com pendência", "Exportar histórico", "Exportar esta página"],
    },
    {
      pagina: "historico",
      funcao: "rodadas",
      tela: [`${E}/historico/por-conciliacao.tsx`],
      nomes: ["Abrir a comparação", "Anterior", "Ver", "Vigência não confirmada", "Substituída"],
    },
    {
      pagina: "empresas",
      funcao: "abrir",
      tela: [`${E}/empresas/painel-de-empresas.tsx`],
      nomes: ["Abrir esta empresa", "Ir para a Visão geral"],
    },
    {
      pagina: "configuracoes",
      funcao: "conta",
      tela: [`${E}/configuracoes.tsx`, `${E}/empresas/transferir-admin.tsx`, `${E}/empresas/menu-de-papel.tsx`],
      nomes: ["Trocar senha", "Abrir a Equipe", "Trocar e-mail", "Enviar link", "Sair", "Desativar conta", "Desativar minha conta", "Tornar administrador", "Pedir por e-mail"],
    },
    {
      pagina: "configuracoes",
      funcao: "tolerancia",
      tela: [`${E}/tolerancia-editavel.tsx`],
      nomes: ["Salvar", "Descartar"],
    },
    {
      pagina: "configuracoes",
      funcao: "aparencia",
      tela: [`${E}/configuracoes.tsx`],
      nomes: ["Tema", "Densidade das tabelas", "Mascote no app", "Animado", "Parado", "Menu lateral", "Tutoriais", "Mostrar de novo"],
    },
    {
      pagina: "assinatura",
      funcao: "assinar",
      tela: [`${E}/assinatura/painel-do-plano.tsx`],
      nomes: ["Assinar o", "Assinar e pagar agora"],
    },
    {
      pagina: "conectar-ia",
      funcao: "passo-a-passo",
      tela: [`${E}/conexoes-mcp/painel.tsx`],
      nomes: ["Claude", "Usa o Claude Code, no terminal?", "Autorizar a leitura", "Copiar"],
    },
  ])("$pagina/$funcao usa os mesmos nomes em negrito que estão no código da tela", ({ pagina, funcao, tela, nomes }) => {
    const texto = textoDaSecao(pagina, funcao);
    // colapsa quebras de linha do JSX para casar rótulos escritos em mais de uma linha
    const codigo = tela
      .map((arquivo) => readFileSync(join(process.cwd(), arquivo), "utf8"))
      .join(" ")
      .replace(/\s+/g, " ");
    for (const nome of nomes) {
      expect(texto, `${pagina}/${funcao} cita **${nome}**`).toContain(`**${nome}**`);
      expect(codigo, `${tela.join(" + ")} contém "${nome}"`).toContain(nome);
    }
  });

  it("não traz textos antigos que a tela não tem e mantém as regras atualizadas", () => {
    const apontar = textoDaSecao("nova-conciliacao", "apontar-colunas");
    expect(apontar).not.toContain("Retome a importação");
    expect(apontar).not.toContain("**descrição**");
    expect(apontar).not.toContain("Lembrar deste layout");

    const lados = textoDaSecao("detalhe-da-linha", "lados");
    expect(lados).not.toContain("**Data no sistema**");
    expect(lados).not.toContain("**Descrição no sistema**");

    const fechar = textoDaSecao("fechamentos", "fechar");
    expect(fechar).not.toContain("**Fechar o mês**");
    expect(fechar).toContain("**Fechar** seguido do nome do mês");

    for (const secao of paginaDeAjuda("nova-conciliacao")!.funcoes) {
      const texto = [secao.faz, ...(secao.passos ?? []), secao.nota ?? ""].join(" ");
      expect(texto, `nova-conciliacao/${secao.id}`).not.toContain("**Importar o PDF via IA**");
    }

    expect(textoDaSecao("visao-geral", "atalhos")).not.toContain("não foram lidas");
    expect(textoDaSecao("empresas", "equipe")).toContain("o gestor cancela só convites de analista");
  });

  // desligada em produção (backend #132): os textos dela ficam em comentário até a flag ligar. Fora daqui sobra a
  // pergunta 8 de lib/perguntas-para-a-ia.ts, que também está na tela de Conexões
  it("nenhuma explicação, passo ou nota fala da aprovação de justificativas", () => {
    for (const pagina of PAGINAS) {
      for (const funcao of pagina.funcoes) {
        expect(textoDaSecao(pagina.id, funcao.id), `${pagina.id}/${funcao.id}`).not.toMatch(/(aguard|esper)\S* aprovação|foi aprovada/i);
      }
    }
  });

  it("não promete o que a tela não faz (#678)", () => {
    expect(textoDaSecao("comparacao", "selecionar")).not.toContain("à vista");
    expect(textoDaSecao("comparacao", "filtros")).not.toContain("**Buscar nesta conciliação**");
    expect(textoDaSecao("configuracoes", "tolerancia")).toContain("**Usar N dias**");
    expect(textoDaSecao("extratos", "painel")).toContain("“Não informado no arquivo”");
    expect(textoDaSecao("assinatura", "periodo")).not.toContain("Confira os limites de empresas");
    expect(textoDaSecao("assinatura", "periodo")).toContain("**Uso neste mês**");
    const conciliar = paginaDeAjuda("nova-conciliacao")!.funcoes.find((f) => f.faz.includes("A comparação abre sozinha"))!;
    expect(textoDaSecao("nova-conciliacao", conciliar.id)).toMatch(/\*\*Conciliar mesmo assim\*\*.*\*\*Continuar com linhas válidas\*\*/);
    const conexao = paginaDeAjuda("conectar-ia")!;
    expect(`${conexao.serve} ${textoDaSecao("conectar-ia", "perguntar")}`).not.toMatch(/meses da empresa/);
  });

  it("dá um nome só ao que foi conciliado: saldos e somas é que batem (#734)", () => {
    for (const pagina of PAGINAS) {
      for (const funcao of pagina.funcoes) {
        expect(textoDaSecao(pagina.id, funcao.id), `${pagina.id}/${funcao.id}`).not.toMatch(/\bbate(u|ram)\b|lançamentos batem|\bmatch\b/i);
      }
    }
  });

  it("toda citação em exportar-sistema bate com o título exato de importar-via-ia", () => {
    const importar = paginaDeAjuda("nova-conciliacao")!.funcoes.find((f) => f.id === "importar-via-ia")!;
    expect(importar.titulo).toBe("Importar o PDF do sistema via IA");
    expect(textoDaSecao("nova-conciliacao", "exportar-sistema")).toContain(`**${importar.titulo}**`);
  });

  it("lista a página Assinatura em PAGINAS e na navegação", () => {
    expect(PAGINAS.some((pagina) => pagina.id === "assinatura")).toBe(true);
    render(<CentralDeAjuda id="extratos" />);
    const telas = screen.getByRole("navigation", { name: "Telas do Ledgr" });
    expect(within(telas).getByRole("link", { name: "Assinatura" })).toHaveAttribute("href", "/ajuda/assinatura");
  });
});
