import { readFileSync } from "node:fs";
import { describe, it, expect, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { fonteDestaque } from "./fonte-destaque";
import LandingPage, { metadata } from "./page";

// a landing aqui é a de sempre, sem depoimentos: nem a lista real, quando eles chegarem, nem os de
// exemplo (que dependem do ambiente) podem mudar estes testes. A landing com depoimentos é
// conferida em page-depoimentos.test.tsx, e a escolha entre reais e exemplo em lib/depoimentos.test.ts
vi.mock("@/lib/depoimentos", () => ({ depoimentosDaLanding: () => [] }));
// a landing lê os preços no servidor; aqui, sem catálogo (a régua tem os próprios testes, em precos.test.tsx)
vi.mock("@/app/(app)/e/[empresa]/assinatura/acoes", () => ({ carregarPrecos: async () => null }));
// a janela de "Na prática" usa o painel da comparação do app, que pede o roteador
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe("LandingPage", () => {
  // o hero é a primeira seção; a faixa de números vem logo abaixo dele
  const secoes = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>("main > section")];

  it("shows the official Instagram and X profiles and leaves out networks without a profile (#388)", async () => {
    const { container } = render(await LandingPage());
    const redes = within(screen.getByRole("list", { name: "Ledgr nas redes sociais" }));
    expect(redes.getAllByRole("link")).toHaveLength(2);
    expect(redes.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://www.instagram.com/ledgrtech/");
    expect(redes.getByRole("link", { name: "X (Twitter)" })).toHaveAttribute("href", "https://x.com/ledgrtech");
    for (const link of redes.getAllByRole("link")) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(redes.queryByRole("link", { name: "LinkedIn" })).toBeNull();
    expect(container.querySelector('footer a[href="#"]')).toBeNull();
  });

  it("shows the hero headline and a link into the product", async () => {
    const { container } = render(await LandingPage());
    const hero = within(secoes(container)[0]);
    expect(hero.getByRole("heading", { name: "Pare de conciliar extrato à mão." })).toBeInTheDocument();
    expect(hero.getByRole("link", { name: "Começar agora" })).toHaveAttribute("href", "/cadastro");
    expect(hero.getByText("O Ledgr não pede a senha do banco.")).toBeInTheDocument();
    expect(hero.queryByText(/não fica guardado/)).not.toBeInTheDocument();
  });

  it("says in the hero that you keep your system and nobody checks line by line", async () => {
    const { container } = render(await LandingPage());
    const hero = within(secoes(container)[0]);
    // os dois argumentos do pitch: não troca de sistema, e a conferência sai das mãos de alguém
    expect(hero.getByText(/^Continue no sistema de gestão que você já usa\./)).toBeInTheDocument();
    expect(
      hero.getByText(/o Ledgr confere linha por linha e aponta só o que não bate, com o motivo de cada diferença\.$/),
    ).toBeInTheDocument();
  });

  it("keeps the hero to the headline, the text and the CTA", async () => {
    const { container } = render(await LandingPage());
    const hero = within(secoes(container)[0]);
    // as provas saíram para a faixa de números; o formato dos arquivos já está no primeiro passo
    expect(hero.queryByText("categorias de divergência, sempre nomeadas")).not.toBeInTheDocument();
    expect(hero.queryByText("OFX ou CSV, direto do internet banking")).not.toBeInTheDocument();
  });

  it("uses one label for every link into the signup", async () => {
    const { container } = render(await LandingPage());
    // navegação, barra e menu do celular, hero, o fim da faixa do "Por que o Ledgr", a conexão com IA e preço; a régua de Preços
    // nomeia o plano que leva ao cadastro, de propósito
    const rotulos = [...container.querySelectorAll('a[href="/cadastro"]:not(.regua-mede-acao)')].map((link) => link.textContent);
    expect(rotulos).toHaveLength(7);
    expect(new Set(rotulos)).toEqual(new Set(["Começar agora"]));
    expect(container.querySelector(".regua-mede-acao")).toHaveTextContent(/^Começar com o /);
  });

  it("labels only the five chapters above the section titles", async () => {
    const { container } = render(await LandingPage());
    const rotulos = [...container.querySelectorAll(".eyebrow")].map((rotulo) => rotulo.textContent);
    expect(rotulos).toEqual([
      "Cap. I · O fechamento do mês",
      "Cap. II · O jeito de hoje",
      "Cap. III · Como funciona",
      "Cap. IV · Conexão com IA",
      "Cap. V · Começar",
    ]);
  });

  it("does not hide the top of the hero behind JavaScript", async () => {
    // com opacity:0 no HTML, o título só aparecia depois do JavaScript (no celular, ~4 s): a entrada é CSS
    const { container } = render(await LandingPage());
    const entradas = [...container.querySelectorAll<HTMLElement>(".kin-topo [data-reveal]")];
    expect(entradas.length).toBeGreaterThan(0);
    for (const entrada of entradas) expect(entrada.style.opacity).toBe("");
  });

  it("sets one short stretch of each main title in the display italic", async () => {
    const { container } = render(await LandingPage());
    // o hero tem o título próprio, letra por letra (hero.tsx): o mesmo itálico no "à mão.", num h1 que
    // o leitor de tela lê inteiro pelo texto escondido, e não letra por letra
    const hero = container.querySelector<HTMLElement>("main h1")!;
    expect(hero).toHaveAccessibleName("Pare de conciliar extrato à mão.");
    expect([...hero.querySelectorAll("em")].map((em) => em.textContent)).toEqual(["à mão."]);
    // a tela do app na vitrine tem os títulos dela, fora da mistura da landing
    const titulos = [...container.querySelectorAll<HTMLElement>("main h2")].filter((titulo) => !titulo.closest(".vitrine"));

    for (const titulo of titulos) expect(titulo).toHaveClass("titulo-misto");
    expect(titulos.map((titulo) => [titulo.textContent, [...titulo.querySelectorAll("em")].map((em) => em.textContent)])).toEqual([
      ["O sistema que você já usa, o mês que você já fecha.", ["o mês que você já fecha."]],
      ["Fechar o mês ainda é procurar linha por linha.", ["linha por linha."]],
      ["Três passos. A conferência linha por linha fica com o Ledgr.", ["com o Ledgr."]],
      ["Cada lançamento, do extrato ao mês fechado.", ["ao mês fechado."]],
      ["Sem trocar de sistema, e sem voltar para o manual.", ["e sem voltar para o manual."]],
      ["Pergunte à sua IA como está o seu mês.", ["o seu mês."]],
      ["O extrato do banco é sempre a fonte da verdade.", ["a fonte da verdade."]],
      ["Para quem fecha o mês, sozinho ou com equipe.", ["sozinho ou com equipe."]],
      ["Preço fechado, pelo tamanho do mês.", ["pelo tamanho do mês."]],
      ["Perguntas que sempre aparecem", ["sempre aparecem"]],
    ]);
  });

  it("says who the Ledgr is for, right before the price and its call to action (#233)", async () => {
    const { container } = render(await LandingPage());
    const secao = container.querySelector("#para-quem")!;
    // do menor ao maior, cada um numa folha com o seu mascote
    expect([...secao.querySelectorAll("h3")].map((titulo) => titulo.textContent)).toEqual([
      "Usuário único",
      "Consultor contábil",
      "Empresa",
      "Escritório contábil",
    ]);
    expect([...secao.querySelectorAll(".para-quem-mascote")].map((img) => img.getAttribute("src"))).toEqual([
      expect.stringContaining("mascote-laptop"),
      expect.stringContaining("mascote-maleta"),
      expect.stringContaining("mascote-loja"),
      expect.stringContaining("mascote-arquivo"),
    ]);
    // a pergunta fica junto dos perfis, não na abertura
    expect(within(secao as HTMLElement).getByText("Qual desses é você?").closest(".para-quem-abertura")).toBeNull();
    // cada folha diz só o que é daquele perfil: o preço e o relatório ficam nas seções deles
    expect(secao.textContent).not.toMatch(/fidelidade|implantação|por usuário|PDF|CSV/);
    expect(secao.nextElementSibling).toHaveAttribute("id", "preco");
  });

  it("links each profile to its plan on the price ruler", async () => {
    // sem animação a régua vai direto ao plano; a corrida em si está em regua-que-mede.test.tsx
    vi.stubGlobal("matchMedia", (consulta: string) => ({ matches: consulta.includes("reduce"), media: consulta }));
    const { container } = render(await LandingPage());
    const secao = container.querySelector<HTMLElement>("#para-quem")!;
    const links = within(secao).getAllByRole("link", { name: "Ver o meu plano" });
    // sem JS, o link desce até o preço
    for (const link of links) expect(link).toHaveAttribute("href", "#preco");
    const regua = () => container.querySelector<HTMLElement>(".regua-mede")!;
    regua().scrollIntoView = vi.fn();
    // async: o aviso de "visível" do observador chega num microtask
    const clicar = (link: HTMLElement) => act(async () => void fireEvent.click(link));
    const plano = () => regua().querySelector("#regua-mede-plano")!.textContent;

    // o Escritório contábil vai ao Avançado, o plano "para o escritório com equipe"
    await clicar(links[3]);
    expect(plano()).toBe("O seu plano é o Avançado.");
    expect(regua().scrollIntoView).toHaveBeenCalled();
    // o Usuário único e a Empresa, ao Essencial; o Consultor contábil, ao Padrão
    await clicar(links[0]);
    expect(plano()).toBe("O seu plano é o Essencial.");
    await clicar(links[1]);
    expect(plano()).toBe("O seu plano é o Padrão.");
    await clicar(links[2]);
    expect(plano()).toBe("O seu plano é o Essencial.");
  });

  it("loads the display italic only on the landing, under the variable its titles use", async () => {
    const { container } = render(await LandingPage());
    expect(container.querySelector("main")!.className).toContain(fonteDestaque.variable);
  });

  it("keeps the sticky header above the hover card of the hero window", async () => {
    const { container } = render(await LandingPage());
    // o cartão do hover é o do app (.cartao-lancamento, z-index 20 no globals.css)
    expect(container.querySelector(".kin-palco .cartao-lancamento")).not.toBeNull();
    expect(Number(container.querySelector("header")!.style.zIndex)).toBeGreaterThan(20);
  });

  it("sets the big numbers in lining figures, so the 0 does not read as an o", async () => {
    const { container } = render(await LandingPage());
    const numeros = [
      ...[...container.querySelectorAll(".numeros-grade > *")].map((item) => item.firstElementChild!),
      // e, na régua de Preços, o volume do medidor e as quatro marcas
      ...container.querySelectorAll(".regua-mede-valor output, .regua-mede-marcas span"),
    ];
    expect(numeros).toHaveLength(3 + 5);
    for (const numero of numeros) expect(numero).toHaveClass("numero-destaque");
  });

  it("downloads each mascot once, even where it shows up twice with its watermark", async () => {
    const { container } = render(await LandingPage());
    for (const mascote of ["mascote-explicando", "mascote-sentado"]) {
      const copias = [...container.querySelectorAll("img")].filter((img) => img.src.includes(mascote));
      // a marca d'água transparente e o mascote visível (o "explicando" ainda volta no painel 02 do Por que)
      expect(copias.length).toBeGreaterThanOrEqual(2);
      // o mesmo `sizes` faz o navegador escolher a mesma largura do srcset, e baixar uma vez só
      expect(new Set(copias.map((img) => img.getAttribute("sizes")))).toHaveProperty("size", 1);
    }
  });

  it("aligns its paragraphs to the left instead of justifying them", async () => {
    const { container } = render(await LandingPage());
    expect(container.querySelector(".texto-justificado")).toBeNull();
  });

  it("counts the same five divergence categories the product reports", async () => {
    render(await LandingPage());
    const prova = screen.getByText("categorias de divergência, todas com nome").parentElement!;
    // por extenso, como os outros destaques da faixa
    expect(within(prova).getByText("Cinco")).toBeInTheDocument();
  });

  it("writes its copy without dashes between clauses", async () => {
    render(await LandingPage());

    expect(
      screen.getByText(/Suba o extrato do banco e o do sistema: em minutos o Ledgr confere linha por linha/),
    ).toBeInTheDocument();
    expect(screen.getByText("O arquivo que o internet banking já exporta. Você não instala nada.")).toBeInTheDocument();
    expect(
      screen.getByText(/^Exporte os lançamentos do seu sistema de gestão no mesmo período, em CSV\. Só tem o PDF do relatório\?/),
    ).toBeInTheDocument();
  });

  it("promises only what production does: the accountant joins the team, the search exists, and nobody approves yet", async () => {
    render(await LandingPage());
    expect(screen.getByText(/^Sim, com convites para a equipe\. Em qualquer plano/)).toBeInTheDocument();
    expect(screen.queryByText(/plano Avançado, que tem convites/)).not.toBeInTheDocument();
    expect(screen.queryByText(/login só/)).not.toBeInTheDocument();
    expect(screen.getByText(/A busca do topo \(Ctrl K, ou ⌘K no Mac\) procura por valor, data ou palavras da descrição/)).toBeInTheDocument();
    // a aprovação de justificativas está desligada em produção: o gestor fecha o mês, não aprova
    expect(screen.getByText("O analista justifica; o gestor fecha o mês.")).toBeInTheDocument();
    expect(screen.queryByText(/gestor aprova/)).not.toBeInTheDocument();
    // a unidade da cobrança ainda não foi definida: a página não promete "por lançamentos"
    expect(document.body.textContent).not.toMatch(/volume de lançamentos|pelo número de lançamentos/);
  });

  it("tells the accountant about the report link as it works: no account, no password, and an end date", async () => {
    render(await LandingPage());
    const resposta = screen.getByText(/^Sim, com convites para a equipe/).textContent!;
    expect(resposta).toContain("Se a opção de compartilhar por link estiver disponível, quem tiver o link vê o relatório do mês sem conta nem senha.");
    expect(resposta).toMatch(/pode revogar o acesso antes\.$/);
    // as validades são as que a tela oferece
    const tela = readFileSync("app/(app)/e/[empresa]/fechamentos/link-publico.tsx", "utf8");
    const dias = tela.match(/const VALIDADES = \[([\d, ]+)\]/)![1].split(",").map((n) => n.trim());
    expect(resposta).toContain(`${dias.slice(0, -1).join(", ")} ou ${dias.at(-1)} dias`);
  });

  it("names both report formats wherever it promises the report: the closed month in PDF, each reconciliation in CSV", async () => {
    render(await LandingPage());
    const fecha = screen.getByRole("heading", { name: "E o mês fecha" }).nextElementSibling!.textContent;
    expect(fecha).toContain("O relatório do mês sai em PDF, com as divergências e como cada uma foi resolvida, e o de cada conciliação, em CSV");
    expect(screen.getByText(/^Sim, com convites para a equipe/)).toHaveTextContent(
      "O relatório do mês fechado sai em PDF, e o de cada conciliação, em CSV.",
    );
  });

  it("makes each promise once, where it convinces the most, instead of repeating it down the page", async () => {
    const { container } = render(await LandingPage());
    const vezes = (trecho: string) => container.textContent!.toLowerCase().split(trecho).length - 1;
    // no preço
    for (const promessa of ["fidelidade", "taxa de implantação", "cobrança por usuário"]) expect(vezes(promessa)).toBe(1);
    // a senha no hero, curta; o resto da segurança, inteiro, na pergunta sobre ela
    for (const promessa of ["senha do banco", "credencial bancária", "não fica guardado"]) expect(vezes(promessa)).toBe(1);
    // na Regra de ouro
    expect(vezes("fonte da verdade")).toBe(1);
  });

  it("states the golden rule and the pricing model", async () => {
    render(await LandingPage());
    expect(screen.getByRole("heading", { name: "O extrato do banco é sempre a fonte da verdade." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Preço fechado, pelo tamanho do mês." })).toBeInTheDocument();
  });

  it("has a header with nav links into the product and to the page sections", async () => {
    const { container } = render(await LandingPage());
    const header = within(container.querySelector<HTMLElement>("header .site-nav")!);
    expect(header.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/login");
    expect(header.getByRole("link", { name: "Começar agora" })).toHaveAttribute("href", "/cadastro");
    expect(header.getByRole("link", { name: "O problema" })).toHaveAttribute("href", "#problema");
    expect(header.getByRole("link", { name: "Como funciona" })).toHaveAttribute("href", "#como");
    expect(header.getByRole("link", { name: "Preços" })).toHaveAttribute("href", "#preco");
  });

  it("shows the numbers right below the hero, and only what is a quantity", async () => {
    const { container } = render(await LandingPage());
    const faixa = within(secoes(container)[1]);
    // abre com o argumento do pitch; as credenciais ficam na FAQ
    expect(faixa.getByRole("heading", { name: "O sistema que você já usa, o mês que você já fecha." })).toBeInTheDocument();
    expect(faixa.getByText("sistemas para trocar")).toBeInTheDocument();
    expect(faixa.queryByText(/credenciais bancárias/)).not.toBeInTheDocument();
    expect(screen.getByText(/^O Ledgr lê apenas os arquivos que você envia e não pede nenhuma credencial bancária/)).toBeInTheDocument();
    expect(faixa.getByText("para o relatório ficar pronto")).toBeInTheDocument();
    expect(faixa.getByText("categorias de divergência, todas com nome")).toBeInTheDocument();
    // por extenso: algarismo solto na faixa ficava com cara de letra
    expect([...faixa.getAllByText(/./, { selector: ".numero-destaque" })].map((valor) => valor.textContent)).toEqual([
      "Zero",
      "Minutos",
      "Cinco",
    ]);
    // os destaques que não eram número saem
    expect(screen.queryByText("Alto volume")).not.toBeInTheDocument();
    expect(screen.queryByText("Automático")).not.toBeInTheDocument();
    expect(screen.queryByText("Sem instalar nada")).not.toBeInTheDocument();
  });

  it("follows one line, #1082, from the two statements to the closed month, right after the how-it-works steps", async () => {
    const { container } = render(await LandingPage());
    // seção própria, logo depois dos três passos: é o que chega no terceiro
    const porDentro = container.querySelector<HTMLElement>("#por-dentro")!;
    expect(porDentro).toContainElement(
      screen.getByRole("heading", { name: "Cada lançamento, do extrato ao mês fechado." }),
    );
    expect(container.querySelector("#como")?.nextElementSibling).toBe(porDentro);
    // as três etapas, em ordem; termina no que o app grava: a decisão da linha e o fechamento do mês
    const etapas = [...porDentro.querySelectorAll<HTMLElement>(".por-dentro-etapa")];
    expect(etapas.map((etapa) => within(etapa).getByRole("heading").textContent)).toEqual([
      "O Ledgr acha a diferença e diz o motivo",
      "Você aceita ou justifica",
      "E o mês fecha",
    ]);
    // quem decide é a pessoa, e o Ledgr não escreve no ERP: o ajuste continua com ela
    expect(within(etapas[1]).getByText(/^A decisão é sua: .* os 36 reais você ajusta no seu sistema de gestão\.$/)).toBeInTheDocument();
    // sem recorte em cada etapa: quem mostra o produto é a tela inteira, logo abaixo
    expect(porDentro.querySelector(".por-dentro-recorte")).toBeNull();
  });

  describe("the vertical trail in Por dentro", () => {
    const fio = () => document.querySelector<HTMLElement>("#por-dentro .por-dentro-fio")!;

    it("puts the title beside the steps, and the app window below both", async () => {
      const { container } = render(await LandingPage());
      const [passagem, janela] = [...container.querySelector<HTMLElement>("#por-dentro .por-dentro")!.children];
      const [topo, trilha] = [...passagem.children];
      expect(topo).toHaveClass("por-dentro-topo");
      expect(topo).toContainElement(screen.getByRole("heading", { name: "Cada lançamento, do extrato ao mês fechado." }));
      expect(trilha).toHaveClass("por-dentro-percurso");
      expect(trilha.querySelectorAll("ol > li")).toHaveLength(3);
      expect(janela.querySelector(".vitrine")).not.toBeNull();
    });

    it("keeps the sticky title in a box that ends with the steps, so it stops before the app window", async () => {
      render(await LandingPage());
      // o sticky anda dentro do pai: se o pai tiver a janela, o título desce por cima dela
      const pai = document.querySelector("#por-dentro .por-dentro-topo")!.parentElement!;
      expect(pai.querySelector(".vitrine")).toBeNull();
    });

    it("draws one wavy line down the steps, not a stroke per step", async () => {
      render(await LandingPage());
      expect(document.querySelectorAll("#por-dentro .por-dentro-fio")).toHaveLength(1);
      // fora da lista: dentro do <ol> só cabem as etapas
      expect(fio().parentElement).toHaveClass("por-dentro-percurso");
      expect(fio()).toHaveAttribute("aria-hidden", "true");
    });

    // com movimento reduzido, o globals.css mostra o fio inteiro por cima do recorte
    it("starts with the line undrawn, to be drawn as the page scrolls", async () => {
      render(await LandingPage());
      expect(fio().style.clipPath).toMatch(/^inset\(0(?:px)? 0(?:px)? 100%(?: 0(?:px)?)?\)$/);
    });
  });

  it("ends the flow in Por dentro with the app animation, which loads its screens only near the viewport", async () => {
    const { container } = render(await LandingPage());
    const secao = container.querySelector<HTMLElement>("#por-dentro")!;
    expect(secao.querySelector("video")).toBeNull();
    const quadro = secao.querySelector<HTMLElement>(".mockup-quadro")!;
    expect(quadro).toHaveAccessibleName(/^Animação do Ledgr.*valor do banco é aceito.*justificativa.*mês fecha/);
    // sem rolar até perto, as telas (HTML do app) ainda não vieram: só a abertura
    expect(quadro.querySelector(".mockup-cena")).toBeNull();
    expect(within(secao).getByText(/animação de cerca de 1 minuto$/)).toBeInTheDocument();
  });

  it("shows the app screen under the hero, with line #1082 highlighted, as a showcase that is not clickable", async () => {
    const { container } = render(await LandingPage());
    const hero = secoes(container)[0];
    const tela = hero.querySelector<HTMLElement>(".vitrine-app")!;
    expect(tela.closest("[inert]")).not.toBeNull();
    const dentro = within(tela);
    // só a área principal do app, sem o menu lateral, para a tabela caber maior no hero
    expect(tela.querySelector(".vitrine-menu")).toBeNull();
    expect(dentro.getByRole("heading", { name: "Comparação direta" })).toBeInTheDocument();
    expect(dentro.getByText("Sua empresa · competência agosto/2026 · 4.218 lançamentos")).toBeInTheDocument();
    // o relatório é o componente do app, com o mesmo agosto do topo da página
    expect(dentro.getByRole("heading", { name: "Divergências por categoria" })).toBeInTheDocument();
    expect(dentro.getByText(/^157 pendências/)).toBeInTheDocument();
    // a linha do fluxo, em destaque na tabela das duas folhas (e no título do cartão aberto sobre ela)
    const linha = within(tela.querySelector<HTMLElement>("tr[data-destacada]")!);
    expect(linha.getAllByText("Pagamento fornecedor #1082")).toHaveLength(3);
    expect(linha.getByText("R$ 12.640,00")).toBeInTheDocument();
    expect(linha.getByText("R$ 12.604,00")).toBeInTheDocument();
    expect(linha.getByText("Valor diverge na mesma data")).toBeInTheDocument();
    // fora do leitor de tela, a réplica ganha uma descrição
    expect(screen.getByText(/^A tela Comparação direta do Ledgr/)).toBeInTheDocument();
  });

  it("freezes the app's hover card open over line #1082 in the showcase, with the reason for the difference", async () => {
    const { container } = render(await LandingPage());
    const linha = secoes(container)[0].querySelector<HTMLElement>(".vitrine-app tr[data-destacada]")!;
    const cartao = within(linha.querySelector<HTMLElement>(".cartao-lancamento")!);
    expect(cartao.getByText("Lançamento · Valor diverge na mesma data")).toBeInTheDocument();
    expect(cartao.getByText("Pagamento fornecedor #1082")).toBeInTheDocument();
    // no formato do cartão do app: a data de cada lado junto do valor
    expect(cartao.getByText("04/08 · R$ 12.640,00")).toBeInTheDocument();
    expect(cartao.getByText("04/08 · R$ 12.604,00")).toBeInTheDocument();
    expect(cartao.getByText(/^O banco descontou R\$ 36,00 de juros por atraso no boleto/)).toBeInTheDocument();
    // a explicação é da IA, que estará ligada no lançamento: vem com o selo, como no produto
    expect(cartao.getByText("Gerada por IA · confira antes de decidir")).toBeInTheDocument();
    // a legenda para o leitor de tela conta o cartão, já que a réplica fica fora dele
    expect(screen.getByText(/o cartão dela aberto com o motivo da diferença/)).toBeInTheDocument();
  });

  describe("the problem, read as the closing done by hand", () => {
    const problema = () => document.getElementById("problema")!;
    const lista = (nome: string) => within(within(problema()).getByRole("list", { name: nome })).getAllByRole("listitem");
    const linha = (nome: string, texto: string) => lista(nome).find((item) => item.textContent!.includes(texto))!;
    const marca = (item: HTMLElement) => item.querySelector(".mao-marca")?.textContent;

    it("opens with the closing of August as it is done by hand", async () => {
      render(await LandingPage());
      expect(
        within(problema()).getByText("O extrato do banco de um lado, o do sistema do outro, e os olhos indo e voltando entre os dois até o saldo fechar."),
      ).toBeInTheDocument();
    });

    it("shows the two statements as they come, without the Ledgr's marks", async () => {
      render(await LandingPage());
      // as cinco linhas de agosto e a escala do mês
      expect(lista("Extrato do banco")).toHaveLength(6);
      expect(linha("Extrato do banco", "mais 4.213 lançamentos")).toBeInTheDocument();
      expect(lista("Extrato do sistema").some((item) => item.textContent!.includes("R$ 12.604,00"))).toBe(true);
      expect(within(problema()).queryByText("Valor diverge")).not.toBeInTheDocument();
      expect(within(problema()).queryByRole("tooltip")).not.toBeInTheDocument();
      expect(problema().querySelector(".janela-conciliacao")).toBeNull();
    });

    it("numbers the lines behind each pain", async () => {
      render(await LandingPage());
      expect(marca(linha("Extrato do banco", "mais 4.213 lançamentos"))).toBe("1");
      expect(marca(linha("Extrato do banco", "Crédito cartão D+30"))).toBe("2");
      expect(marca(linha("Extrato do sistema", "Crédito cartão D+30"))).toBe("2");
      expect(marca(linha("Extrato do banco", "Tarifa de manutenção da conta"))).toBe("3");
      expect(marca(linha("Extrato do banco", "Pagamento fornecedor #1082"))).toBeUndefined();
      // a linha por trás de uma dor acende, para o olho achar as três de cara
      expect(linha("Extrato do banco", "Crédito cartão D+30")).toHaveAttribute("data-marcada");
      expect(linha("Extrato do sistema", "Crédito cartão D+30")).toHaveAttribute("data-marcada");
      expect(linha("Extrato do banco", "mais 4.213 lançamentos")).toHaveAttribute("data-marcada");
      expect(linha("Extrato do banco", "Pagamento fornecedor #1082")).not.toHaveAttribute("data-marcada");
    });

    it("names three pains, each led by its August number", async () => {
      render(await LandingPage());
      const dores = within(problema()).getAllByRole("listitem").filter((item) => item.classList.contains("mao-dor"));
      expect(dores.map((dor) => dor.querySelector(".mao-dor-rotulo")!.textContent)).toEqual(["Tempo", "Erro humano", "O que escapa"]);
      // o número de cada dor sai dos próprios lançamentos: a escala do hero, a diferença do cartão, a tarifa
      expect(dores.map((dor) => dor.querySelector(".mao-dor-numero")!.textContent)).toEqual(["4.218 linhas", "R$ 0,05", "R$ 45,00"]);
      expect(dores.map((dor) => within(dor).getByRole("heading", { level: 3 }).textContent)).toEqual([
        "Horas que não voltam",
        "O olho cansa",
        "Só aparece no saldo",
      ]);
      expect(dores.map((dor) => dor.querySelector(".mao-dor-texto")!.textContent)).toEqual([
        "Cada linha do banco é procurada no sistema, uma por uma, e no mês seguinte começa tudo de novo.",
        "Depois da centésima linha, R$ 7.912,45 e R$ 7.912,40 parecem o mesmo número.",
        "A tarifa que o banco cobrou e ninguém lançou só aparece quando o saldo não fecha, e aí a procura recomeça.",
      ]);
    });

    it("bridges to Como funciona in a band, without a button to the section right below", async () => {
      render(await LandingPage());
      const ponte = problema().querySelector(".mao-ponte")!;
      expect(ponte.querySelector("p")!.textContent).toBe("O Ledgr confere todas as linhas e aponta só as que não batem, com o motivo.");
      expect(ponte.querySelector("p em")!.textContent).toBe("O Ledgr confere todas as linhas");
      // Como funciona começa logo abaixo: um botão para ela só repetiria a rolagem
      expect(within(problema()).queryByRole("link")).not.toBeInTheDocument();
      expect(problema().nextElementSibling).toBe(document.getElementById("como"));
    });
  });

  it("shows the Ledgr's result at the end of Como funciona, after the three steps", async () => {
    render(await LandingPage());
    const como = document.getElementById("como")!;
    const terceiro = within(como).getByText("Receba as divergências");
    const pratica = within(como).getByRole("heading", { level: 3, name: "As mesmas duas telas, conferidas pelo Ledgr." });
    expect(terceiro.compareDocumentPosition(pratica) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pratica.compareDocumentPosition(como.querySelector(".janela-conciliacao")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows the bank vs. system statement comparison with a mismatch", async () => {
    render(await LandingPage());
    const tabela = within(document.querySelector<HTMLElement>("#como .tabela-folhas")!);
    expect(tabela.getByText("R$ 12.640,00")).toHaveClass("marca-diverge");
    expect(tabela.getByText("R$ 12.604,00")).toHaveClass("marca-diverge");
  });

  it("names each line's status with the same labels the app uses", async () => {
    render(await LandingPage());
    // só a tabela: os selos do terceiro passo, logo acima, usam os mesmos rótulos
    const demonstracao = () => within(document.querySelector<HTMLElement>("#como .tabela-folhas")!);
    // uma linha por par, como no app: o selo aparece uma vez, na coluna de status
    // a Alfa Comércio de "O problema" e as cinco que bateram no mesmo trecho de agosto
    expect(demonstracao().getAllByText("Conciliado por valor e data")).toHaveLength(6);
    expect(demonstracao().getAllByText("Valor diverge na mesma data")).toHaveLength(2);
    expect(demonstracao().getAllByText("Mesmo valor em outra data")).toHaveLength(1);
    // a tarifa só do lado do banco é a categoria própria do motor, não uma sobra qualquer
    expect(demonstracao().getByText("Tarifa bancária")).toBeInTheDocument();
  });

  it("draws the demo as the app's comparison in a window, with the hero's August lines among the others", async () => {
    render(await LandingPage());
    const janela = document.querySelector<HTMLElement>("#como .janela-conciliacao")!;
    expect(within(janela).getByText("Comparação direta · agosto/2026")).toBeInTheDocument();
    // a tabela e o painel da direita, sem o menu e a barra de cima do app
    expect(janela.querySelector(".comp-painel")).not.toBeNull();
    expect(janela.querySelector(".vitrine-menu, .vitrine-topo")).toBeNull();
    const descricoes = (raiz: Element) =>
      [...raiz.querySelectorAll(".tabela-folhas tbody tr")].map((linha) => linha.querySelector("td.celula-descricao")!.textContent);
    const vitrine = document.querySelector(".kin-palco .vitrine-app")!;
    expect(descricoes(janela)).toHaveLength(10);
    expect(descricoes(janela)).toEqual(expect.arrayContaining(descricoes(vitrine)));
  });

  it("shows the five categories in the third step as the app's seals, with its names and tones", async () => {
    render(await LandingPage());
    expect(screen.getByText("Relatório nas 5 categorias:")).toBeInTheDocument();
    const selos = [...document.querySelectorAll("#como .passo-selos .selo")];
    expect(selos.map((selo) => [selo.textContent, selo.className])).toEqual([
      ["Valor diverge na mesma data", "selo selo-risco"],
      ["Possível duplicidade", "selo selo-risco"],
      ["Mesmo valor em outra data", "selo selo-atencao"],
      ["Sem correspondência", "selo selo-atencao"],
      ["Tarifa bancária", "selo selo-neutro"],
    ]);
    // o formato de cada arquivo, na etiqueta dos dois primeiros passos
    const formatos = [...document.querySelectorAll('#como ul[aria-label="Formatos aceitos"]')];
    expect(formatos.map((lista) => [...lista.querySelectorAll("li")].map((item) => item.textContent))).toEqual([["OFX", "CSV"], ["CSV", "PDF via IA"]]);
    // o convite que repetia a lista (e o resto da página) saiu
    expect(screen.queryByText(/Cada divergência vem com o nome da categoria/)).not.toBeInTheDocument();
  });

  it("opens with the line of the flow in the panel and explains the line under the pointer", async () => {
    render(await LandingPage());
    const painel = () => within(document.querySelector<HTMLElement>("#como .comp-painel")!);
    expect(painel().getByRole("heading", { name: "Pagamento fornecedor #1082" })).toBeInTheDocument();
    expect(painel().getByText(/juros por atraso/)).toBeInTheDocument();

    fireEvent.mouseEnter(screen.getByRole("button", { name: "Crédito cartão D+30" }).closest("tr")!);

    expect(painel().getByText(/taxa de arredondamento/)).toBeInTheDocument();
  });

  it("tells mouse users to hover and touch users to tap the comparison lines", async () => {
    render(await LandingPage());
    expect(screen.getByText("Passe o mouse sobre as linhas")).toHaveClass("so-mouse");
    expect(screen.getByText("Toque nas linhas")).toHaveClass("so-toque");
  });

  it("brings a matched line to the panel too, as the app does", async () => {
    render(await LandingPage());

    fireEvent.click(screen.getByRole("button", { name: "Recebimento cliente Alfa Comércio" }));

    const painel = within(document.querySelector<HTMLElement>("#como .comp-painel")!);
    expect(painel.getByText("Fixado")).toBeInTheDocument();
    expect(painel.getByText("Conciliado: mesmo valor e mesma data nos dois extratos.")).toBeInTheDocument();
  });


  it("lists the three how-it-works steps", async () => {
    render(await LandingPage());
    expect(screen.getByText("Suba o extrato do banco")).toBeInTheDocument();
    expect(screen.getByText("Suba o extrato do sistema")).toBeInTheDocument();
    expect(screen.getByText("Receba as divergências")).toBeInTheDocument();
  });

  it("with billing off (the default), shows neither a price nor the free trial", async () => {
    render(await LandingPage());
    expect(document.body.textContent).not.toContain("14 dias grátis");
    expect(document.querySelector(".regua-mede")!.textContent).not.toMatch(/R\$ ?\d/);
    expect(within(document.getElementById("preco")!).getByText("A cobrança ainda não está no ar.")).toBeInTheDocument();
  });

  it("shows no price, only the free trial, until the final prices are in the live catalogue (#302)", async ({ onTestFinished }) => {
    onTestFinished(() => void vi.unstubAllEnvs());
    vi.stubEnv("NEXT_PUBLIC_LEDGR_COBRANCA", "1");
    render(await LandingPage());
    // só a régua: o resto da seção tem os exemplos da conciliação, com valores
    const regua = document.querySelector(".regua-mede")!;
    expect(regua.textContent).toContain("14 dias grátis");
    expect(regua.textContent).not.toMatch(/R\$ ?\d/);
    const hero = within(document.querySelector("main > section")!);
    expect(hero.getByText(/14 dias grátis, sem cartão/)).toBeInTheDocument();
    expect(within(document.getElementById("preco")!).queryByText("A cobrança ainda não está no ar.")).toBeNull();
  });

  it("goes from the price title straight to the plans, with nothing between them", async () => {
    render(await LandingPage());
    const titulo = screen.getByRole("heading", { name: "Preço fechado, pelo tamanho do mês." });
    const bloco = titulo.closest("[data-reveal]")!;
    expect(bloco).toHaveTextContent("Um plano mensal, sem fidelidade, taxa de implantação ou cobrança por usuário.");
    expect(bloco.nextElementSibling).toHaveClass("preco-regua");
    expect(within(bloco.nextElementSibling as HTMLElement).getByText("Os planos")).toBeInTheDocument();
  });

  describe("Por que o Ledgr", () => {
    const porQue = () => document.getElementById("por-que")!;
    const paineis = () => [...porQue().querySelectorAll<HTMLElement>("article.kin-motivo")];

    it("sits on its own between Por dentro and Regra de ouro", async () => {
      render(await LandingPage());
      expect(porQue().tagName).toBe("SECTION");
      expect(document.getElementById("por-dentro")!.nextElementSibling).toBe(porQue());
      // a conexão com IA vem logo depois, e então a regra de ouro
      expect(porQue().nextElementSibling).toBe(document.getElementById("conexao-ia"));
      expect(document.getElementById("conexao-ia")!.nextElementSibling).toBe(document.getElementById("regra"));
      expect(document.getElementById("problema")!.querySelector(".kin-motivo")).toBeNull();
    });

    it("opens with its label and title, without taking a chapter label", async () => {
      render(await LandingPage());
      expect(within(porQue()).getByText("Por que o Ledgr")).toHaveClass("rotulo-parte");
      const titulo = within(porQue()).getByRole("heading", { level: 2, name: "Sem trocar de sistema, e sem voltar para o manual." });
      expect(titulo.querySelector("em")!.textContent).toBe("e sem voltar para o manual.");
      expect(porQue()).toHaveAccessibleName("Sem trocar de sistema, e sem voltar para o manual.");
    });

    it("gives each question its own panel, in the order of the old table", async () => {
      render(await LandingPage());
      expect(paineis().map((painel) => within(painel).getByRole("heading", { level: 3 }).textContent)).toEqual([
        "Trocar de sistema",
        "Quem confere, todo mês",
        "O que custa",
      ]);
      // o número do painel é enfeite: o leitor de tela não o lê
      for (const painel of paineis()) expect(painel.querySelector(".kin-motivo-num")).toHaveAttribute("aria-hidden", "true");
    });

    it("leads each panel with the Ledgr's answer, big, and the rest of the sentence below", async () => {
      render(await LandingPage());
      expect(paineis().map((painel) => painel.querySelector(".kin-motivo-ledgr")!.textContent)).toEqual([
        "Não precisa.",
        "O Ledgr, linha por linha.",
        "Um plano mensal, pelo tamanho do mês.",
      ]);
      // cada palavra anima num inline-block, e o espaço no começo de um deles some na tela: o espaço
      // fica entre as palavras, nunca dentro delas ("Nãoprecisa." no navegador, embora o texto tivesse o espaço)
      for (const palavra of porQue().querySelectorAll(".kin-motivo-ledgr .kin-pal")) expect(palavra.textContent).toMatch(/^\S+$/);
      const [trocar, quem] = paineis().map((painel) => painel.querySelector(".kin-motivo-detalhe")!.textContent);
      expect(trocar).toBe("Funciona com o sistema que você já usa.");
      expect(quem).toBe("Você revisa só o que não bate, já com o motivo.");
      // o que custa leva aos planos, em vez de repetir o que está ao lado deles
      expect(within(paineis()[2]).getByRole("link", { name: "Ver os planos" })).toHaveAttribute("href", "#preco");
    });

    it("keeps the two ways of today under each answer, named, as the table compared them", async () => {
      render(await LandingPage());
      for (const painel of paineis()) {
        expect(within(painel).getByText("Hoje")).toHaveClass("kin-hoje-rotulo");
        expect([...painel.querySelectorAll("dl dt")].map((termo) => termo.textContent)).toEqual([
          "Conferir à mão",
          "Migrar para um sistema com conciliação",
        ]);
      }
      expect([...paineis()[0].querySelectorAll("dl dd")].map((saida) => saida.textContent)).toEqual([
        "Não precisa. É a planilha de sempre.",
        "Precisa. A empresa inteira passa para o sistema novo: migra cadastros, contas e histórico, e treina a equipe.",
      ]);
    });

    it("ends the strip with the call to start", async () => {
      render(await LandingPage());
      const fim = porQue().querySelector<HTMLElement>(".kin-motivo-fim")!;
      expect(within(fim).getByRole("link", { name: "Começar agora" })).toHaveAttribute("href", "/cadastro");
    });

    it("stays a strip that scrolls sideways where it cannot measure itself (no pinning, no progress line)", async () => {
      render(await LandingPage());
      expect(porQue()).not.toHaveAttribute("data-presa");
      expect(porQue().querySelector(".kin-lat-barra")).toBeNull();
    });

    it("compares kinds of solution, without naming competitors", async () => {
      render(await LandingPage());
      expect(porQue().textContent).not.toMatch(/Conta Azul|Omie|Nibo|Domínio/);
    });

    it("keeps the bands alternating", async () => {
      render(await LandingPage());
      // a onda de cada seção leva a cor da seção de cima: papel (o problema), superfície (Como
      // funciona), faixa clara (Por dentro), superfície (Por que o Ledgr), escura (a conexão com IA)
      expect(document.getElementById("como")).toHaveClass("onda", "onda-papel");
      expect(document.getElementById("por-dentro")).toHaveClass("onda", "onda-superficie");
      expect(porQue()).toHaveClass("onda", "onda-faixa-clara");
      expect(document.getElementById("conexao-ia")).toHaveClass("onda", "onda-superficie", "grao");
      expect(document.getElementById("regra")).toHaveClass("onda", "onda-escura");
    });
  });

  it("has no invite section repeating what the steps already say", async () => {
    render(await LandingPage());
    expect(screen.queryByRole("heading", { name: "Suba os arquivos e veja as divergências em minutos." })).not.toBeInTheDocument();
  });

  it("puts the reading mascot, and its watermark, beside the FAQ title", async () => {
    render(await LandingPage());
    const perguntas = within(document.getElementById("perguntas")!);
    expect(perguntas.getByRole("heading", { name: "Perguntas que sempre aparecem" })).toBeInTheDocument();
    expect(perguntas.getByAltText("Mascote Ledgr sentado lendo um panfleto")).toBeInTheDocument();
    expect(document.querySelector("#perguntas .perguntas-marca")).not.toBeNull();
  });

  it("answers whether uploading statements is safe, with what the privacy policy says", async () => {
    render(await LandingPage());
    const perguntas = within(document.getElementById("perguntas")!);
    expect(perguntas.getByText("É seguro subir os meus extratos?")).toBeInTheDocument();
    const resposta = perguntas.getByText(/O arquivo não fica guardado/);
    expect(resposta).toHaveTextContent("só a sua empresa vê");
    expect(resposta).toHaveTextContent("Os registros do servidor não guardam o valor nem a descrição completa dos lançamentos.");
    expect(within(resposta).getByRole("link", { name: "política de privacidade" })).toHaveAttribute(
      "href",
      "/privacidade#seguranca",
    );
  });

  it("answers the FAQ questions", async () => {
    render(await LandingPage());
    // só o que a página não respondeu antes delas
    expect([...document.querySelectorAll("#perguntas .faq-question")].map((pergunta) => pergunta.textContent)).toEqual([
      "É seguro subir os meus extratos?",
      "E se o CSV do meu sistema vier em outro formato?",
      "O contador consegue acessar?",
      "Consigo achar um lançamento de meses atrás?",
      "Consigo conciliar mais de um banco ao mesmo tempo?",
      "Posso cancelar quando quiser?",
    ]);
  });

  it("does not promise what the product does not do yet", async () => {
    render(await LandingPage());
    // um relatório por par de extratos, sem papéis de usuário, sem cobrança no ar
    expect(screen.queryByText(/consolida tudo/)).not.toBeInTheDocument();
    expect(screen.queryByText(/papel de leitor/)).not.toBeInTheDocument();
    expect(screen.queryByText(/direto pelo painel/)).not.toBeInTheDocument();
    expect(screen.queryByText(/bancos processados num só relatório/)).not.toBeInTheDocument();
    expect(screen.getByText(/a cobrança ainda não está no ar/)).toBeInTheDocument();
  });

  it("puts the FAQ after the prices, keeping the #perguntas anchor", async () => {
    const { container } = render(await LandingPage());
    expect(document.getElementById("preco")!.nextElementSibling).toBe(document.getElementById("perguntas"));
    expect(document.getElementById("perguntas")!.nextElementSibling).toBe(container.querySelector("footer"));
    expect(within(container.querySelector("footer")!).getByRole("link", { name: "Perguntas" })).toHaveAttribute("href", "#perguntas");
    expect(document.getElementById("perguntas")).toHaveClass("onda", "onda-escura");
    expect(document.getElementById("perguntas")).toHaveAttribute("style", expect.stringContaining("var(--color-bg)"));
    expect(document.getElementById("para-quem")).toHaveAttribute("style", expect.stringContaining("var(--color-surface)"));
    expect(document.getElementById("preco")).toHaveClass("onda", "onda-superficie");
    expect(container.querySelector("footer")).toHaveClass("onda", "onda-papel");
  });

  it("with billing on, describes cancellation as the app and the Terms do", async ({ onTestFinished }) => {
    onTestFinished(() => void vi.unstubAllEnvs());
    vi.stubEnv("NEXT_PUBLIC_LEDGR_COBRANCA", "1");
    render(await LandingPage());
    expect(screen.getByText(/O administrador cancela em Assinatura, no portal da Stripe/)).toBeInTheDocument();
    expect(screen.getByText(/podem ser pedidos por e-mail, como dizem os Termos/)).toBeInTheDocument();
    expect(screen.queryByText(/a cobrança ainda não está no ar/)).not.toBeInTheDocument();
  });

  it("marks the plans by volume on the ruler, and keeps the section's own start button", async () => {
    render(await LandingPage());
    const preco = within(document.getElementById("preco")!);
    for (const marca of ["10", "50", "125", "200+"]) expect(preco.getByText(marca)).toBeInTheDocument();
    expect(within(document.getElementById("preco")!).getByRole("link", { name: "Começar agora" })).toHaveAttribute(
      "href",
      "/cadastro",
    );
    // direto na janela com as telas do app: quem ainda não tem conta não passa do login
    expect(preco.getByRole("link", { name: "Ver o sistema por dentro" })).toHaveAttribute("href", "#telas");
    expect(within(document.getElementById("telas")!).getByText(/^As telas do Ledgr, com dados de teste/)).toBeInTheDocument();
  });

  it("has a footer organized into Produto, Empresa and Legal link columns", async () => {
    const { container } = render(await LandingPage());
    const footer = within(container.querySelector("footer")!);
    expect(footer.getByText("Produto")).toBeInTheDocument();
    // na ordem da página, depois dos ícones das redes
    const colunas = footer.getAllByRole("link").filter((link) => !link.closest(".rodape-redes"));
    expect(colunas.slice(0, 4).map((link) => link.textContent)).toEqual([
      "Por que o Ledgr",
      "Como funciona",
      "Regra de ouro",
      "Perguntas",
    ]);
    expect(footer.getByRole("link", { name: "Por que o Ledgr" })).toHaveAttribute("href", "#por-que");
    expect(footer.getByRole("link", { name: "Como funciona" })).toHaveAttribute("href", "#como");
    expect(footer.getByRole("link", { name: "Regra de ouro" })).toHaveAttribute("href", "#regra");
    expect(footer.getByRole("link", { name: "Perguntas" })).toHaveAttribute("href", "#perguntas");
    expect(footer.getByText("Empresa")).toBeInTheDocument();
    expect(footer.getByRole("link", { name: "Preços" })).toHaveAttribute("href", "#preco");
    expect(footer.getByRole("link", { name: "Contato" })).toHaveAttribute("href", "mailto:contato@ledgrfinance.com.br");
    expect(footer.getByRole("link", { name: "contato@ledgrfinance.com.br" })).toHaveAttribute("href", "mailto:contato@ledgrfinance.com.br");
    expect(footer.getByText("Legal")).toBeInTheDocument();
    expect(footer.getByRole("link", { name: "Termos de uso" })).toHaveAttribute("href", "/termos");
    expect(footer.getByRole("link", { name: "Privacidade" })).toHaveAttribute("href", "/privacidade");
    // "Segurança" é a seção da política, não a Regra de ouro
    expect(footer.getByRole("link", { name: "Segurança" })).toHaveAttribute("href", "/privacidade#seguranca");
    // os direitos do titular são a seção da LGPD na política
    expect(footer.getByRole("link", { name: "LGPD" })).toHaveAttribute("href", "/privacidade#direitos");
    // sem ano: a página fica pronta no build, e um ano escrito ali envelhece
    expect(screen.getByText("© Ledgr · Passo Fundo, RS")).toBeInTheDocument();
  });

  it("uses the home title for accounting offices, without changing the rest of the metadata", () => {
    expect(metadata.title).toBe("Ledgr · Conciliação bancária para escritórios de contabilidade");
    expect(metadata.openGraph).toBeUndefined();
  });
});
