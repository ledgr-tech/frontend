import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss, { type AtRule } from "postcss";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { avisarToleranciaSalva, MASCOTE_NOTA } from "@/lib/eventos";
import userEvent from "@testing-library/user-event";
import NovaConciliacaoPage from "./page";
import * as pedacos from "./pedacos";
import { lerBytes } from "./ler-arquivo";
import { ProvedorDaConta } from "../../conta";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";
import type { Assinatura, PrecoDoPlano } from "@/lib/assinatura";
import { naEmpresa, perguntaAoSair } from "@/tests/aviso-ao-sair";
import { saltosDeTitulo } from "@/tests/titulos";

const push = vi.fn();
// a query da tela (?sistema=): a importação via IA confirmada chega com o id do extrato do sistema
let consulta = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(consulta),
}));

const enviarExtrato = vi.fn();
const situacaoDoExtrato = vi.fn();
const conciliar = vi.fn();
const descartarExtrato = vi.fn<(id: string) => Promise<unknown>>().mockResolvedValue({ ok: true, dados: null });
const carregarRegras = vi.fn();
vi.mock("../acoes", () => ({
  enviarExtrato: (dados: FormData) => enviarExtrato(dados),
  situacaoDoExtrato: (id: string) => situacaoDoExtrato(id),
  conciliar: (banco: string, sistema: string) => conciliar(banco, sistema),
  descartarExtrato: (id: string) => descartarExtrato(id),
  carregarRegras: () => carregarRegras(),
}));

// o mínimo de cada etapa do palco é para gente, não para o teste
vi.mock("../envio", async (original) => ({ ...(await original<typeof import("../envio")>()), segurarEtapa: async () => {} }));
vi.mock("../../../../../(auth)/acoes", () => ({ salvarPreferencias: async () => true }));
// os preços da Stripe que a tela de bloqueio mostra; null é a cobrança desligada
const carregarPrecos = vi.fn(async (): Promise<PrecoDoPlano[] | null> => null);
vi.mock("../../assinatura/acoes", () => ({ carregarPrecos: () => carregarPrecos() }));

function montarComAssinatura(assinatura: Assinatura | null, contaInativa = false) {
  return render(
    <ProvedorDaConta
      cobrancaHabilitada
      preferencias={{ tutoriaisDispensados: [], roteiroDispensado: false }}
      assinatura={assinatura}
      contaInativa={contaInativa}
    >
      <NovaConciliacaoPage />
    </ProvedorDaConta>,
  );
}

// Um CSV que o backend lê como está; OFX não passa pela checagem, então o
// conteúdo dele não importa aqui.
const CSV_PRONTO = "data;valor;descricao\n2026-09-04;-12604.00;Boleto Aço Norte\n";

// CSV cortado no fim do download: a linha 5 tem só 2 de 3 colunas.
const CSV_CORTADO =
  [
    "data;valor;descricao",
    "2024-03-01;100.00;Receita",
    "2024-03-04;24.00;Ajuste",
    "2024-03-12;-0.01;Extra",
    "2024-03-15;-0.44",
  ].join("\n") + "\n";

// O layout do design que o backend não lê: débito e crédito separados, vírgula decimal.
const CSV_CIGAM = [
  "DT_LANC;HISTORICO;DOC;DEB;CRED",
  "04/09/2026;Boleto Aço Norte;00071;12.604,00;0,00",
  "05/09/2026;Repasse cartão;4471;0,00;7.912,40",
].join("\n");

function arquivo(nome: string, tamanho = 8, conteudo?: string) {
  const corpo = conteudo ?? (nome.endsWith(".csv") ? CSV_PRONTO : "x".repeat(tamanho));
  return new File([corpo], nome, { type: "text/csv" });
}

async function textoEnviado(chamada: number) {
  const [dados] = enviarExtrato.mock.calls[chamada] as [FormData];
  return new TextDecoder().decode(await lerBytes(dados.get("arquivo") as File));
}

function concluido(origem: "banco" | "sistema", erros: { identificador: string; motivo: string }[] = []) {
  return {
    ok: true as const,
    dados: {
      extrato_id: `extrato-${origem}`,
      status: erros.length > 0 ? ("concluido_com_erros" as const) : ("concluido" as const),
      origem,
      quantidade_lancamentos: 3,
      erros,
    },
  };
}

async function enviarOsDois(sistema = arquivo("sistema.csv"), { cobranca = false } = {}) {
  const user = userEvent.setup();
  if (cobranca) montarComAssinatura(null);
  else render(<NovaConciliacaoPage />);
  await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
  await user.upload(screen.getByLabelText("Extrato do sistema"), sistema);
  await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
  return user;
}

// o que a tela baixa depois da abertura chega antes dos testes, como para quem já está nela
beforeAll(() => Promise.all(Object.values(pedacos).map((pedaco) => pedaco.preparar())), 30_000);

describe("NovaConciliacaoPage", () => {
  beforeEach(() => {
    push.mockClear();
    descartarExtrato.mockClear();
    enviarExtrato.mockReset();
    situacaoDoExtrato.mockReset();
    conciliar.mockReset();
    carregarRegras.mockReset();
    carregarRegras.mockResolvedValue({
      ok: true,
      dados: { toleranciaDias: 2, toleranciaDiasMaximo: 7, atualizadoPor: null, atualizadoEm: null },
    });

    enviarExtrato
      .mockResolvedValueOnce({ ok: true, dados: { extratoId: "extrato-banco" } })
      .mockResolvedValueOnce({ ok: true, dados: { extratoId: "extrato-sistema" } });
    situacaoDoExtrato.mockImplementation((id: string) =>
      Promise.resolve(concluido(id === "extrato-banco" ? "banco" : "sistema")),
    );
    conciliar.mockResolvedValue({
      ok: true,
      dados: { extrato_banco_id: "extrato-banco", extrato_sistema_id: "extrato-sistema", total: 3 },
    });
  });

  describe("o aviso do navegador ao fechar a aba", () => {
    it("só pergunta depois de escolher um arquivo, e segue com as colunas por apontar", async () => {
      const user = userEvent.setup();
      render(naEmpresa(<NovaConciliacaoPage />));
      expect(perguntaAoSair()).toBe(false);

      await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
      expect(perguntaAoSair()).toBe(true);

      await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("cigam.csv", 8, CSV_CIGAM));
      await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
      await screen.findByText(/cigam\.csv/);
      expect(screen.queryByRole("button", { name: "Conciliar extratos" })).not.toBeInTheDocument();
      expect(perguntaAoSair()).toBe(true);
    });

    it("com os planos no lugar do envio, não pergunta: ali os arquivos não servem mais", async () => {
      conciliar.mockResolvedValue({ ok: false, status: 402, erro: "O teste acabou. Escolha um plano para conciliar." });
      const user = userEvent.setup();
      render(
        naEmpresa(
          <ProvedorDaConta cobrancaHabilitada preferencias={null} assinatura={null}>
            <NovaConciliacaoPage />
          </ProvedorDaConta>,
        ),
      );
      await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
      await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("sistema.csv"));
      expect(perguntaAoSair()).toBe(true);
      await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
      await screen.findByText("O teste acabou. Escolha um plano para conciliar.");
      expect(perguntaAoSair()).toBe(false);
    });
  });

  it("aceita só CSV do sistema de gestão, porque o backend ainda não lê o PDF do ERP", () => {
    render(<NovaConciliacaoPage />);

    expect(screen.getByLabelText("Extrato do sistema")).toHaveAttribute("accept", ".csv");
    expect(screen.getByText("Arquivo CSV exportado do seu sistema de gestão")).toBeInTheDocument();
    expect(screen.getByLabelText("Extrato do banco")).toHaveAttribute("accept", ".ofx,.csv");
  });

  it("na folha, a etiqueta diz só de onde o arquivo vem: o nome dele é Extrato do sistema (#734)", () => {
    render(<NovaConciliacaoPage />);

    const folha = screen.getByLabelText("Extrato do sistema").closest("label") as HTMLElement;
    expect(folha.querySelector(".nova-folha-rotulo")).toHaveTextContent(/^Sistema$/);
    expect(folha.querySelector(".nova-folha-titulo")).toHaveTextContent(/^Extrato do sistema$/);
  });

  it("os títulos descem um nível de cada vez (#734)", () => {
    render(<NovaConciliacaoPage />);
    expect(saltosDeTitulo()).toEqual([]);
  });

  it("diz a regra de ouro em frases, sem travessão", () => {
    render(<NovaConciliacaoPage />);
    const regra = screen.getByText(/O extrato do banco é sempre a fonte da verdade\./);

    expect(regra).toHaveTextContent(
      "O extrato do banco é sempre a fonte da verdade. Toda divergência aparece como “o sistema diverge do banco”. Se o valor no seu sistema estiver diferente, é ele que precisa de ajuste.",
    );
    expect(regra.textContent).not.toContain("—");
  });

  it("explica o ciclo em três passos no painel, antes do envio", () => {
    render(<NovaConciliacaoPage />);
    const painel = screen.getByRole("complementary", { name: "Antes de conciliar" });
    const como = within(painel).getByRole("region", { name: "Como funciona" });

    const passos = within(within(como).getByRole("list")).getAllByRole("listitem");
    expect(passos.map((passo) => passo.querySelector("strong")?.textContent)).toEqual([
      "Envie os dois extratos",
      "Confira e aponte",
      "Corrija no seu sistema e envie de novo",
    ]);
  });

  it("diz no painel que o Ledgr não altera nada, só confere", () => {
    render(<NovaConciliacaoPage />);
    const painel = screen.getByRole("complementary", { name: "Antes de conciliar" });

    expect(
      within(painel).getByText("O Ledgr não altera nada no seu banco nem no seu sistema: ele só lê os extratos e confere."),
    ).toBeInTheDocument();
  });

  it("põe o Conciliar no painel ao lado das folhas, com o motivo de estar desligado embaixo", () => {
    render(<NovaConciliacaoPage />);
    const painel = screen.getByRole("complementary", { name: "Antes de conciliar" });

    expect(within(painel).getByRole("button", { name: "Conciliar extratos" })).toBeInTheDocument();
    expect(within(painel).getByText("Envie os dois extratos para conciliar.")).toBeInTheDocument();
  });

  it("diz no título do painel quantos extratos faltam", async () => {
    const user = userEvent.setup();
    render(<NovaConciliacaoPage />);
    const painel = screen.getByRole("complementary", { name: "Antes de conciliar" });
    const titulo = () => within(painel).getByRole("heading", { level: 2 });

    expect(titulo()).toHaveTextContent("Envie os dois extratos");
    expect(within(painel).getByText("0 de 2")).toBeInTheDocument();

    await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("sistema.csv"));
    expect(titulo()).toHaveTextContent("Falta um extrato");
    // só escolhido: nada sai do navegador antes de "Conciliar extratos"
    expect(within(painel).getByText("Extrato do sistema: escolhido")).toBeInTheDocument();
    expect(within(painel).getByText("Banco: falta")).toBeInTheDocument();

    await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
    expect(titulo()).toHaveTextContent("Pronta para conciliar");
    expect(within(painel).getByText("Banco: escolhido")).toBeInTheDocument();
    expect(within(painel).getByText("2 de 2")).toBeInTheDocument();
  });

  it("mostra a tolerância que esta conciliação vai usar, com o atalho para mudar", async () => {
    render(<NovaConciliacaoPage />);

    expect(await screen.findByText(/^2 dias/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mudar" })).toBeInTheDocument();
  });

  it("a tolerância salva em Configurações aparece aqui sem reabrir a tela", async () => {
    render(<NovaConciliacaoPage />);
    await screen.findByText(/^2 dias/);

    act(() => avisarToleranciaSalva(1));
    expect(screen.getByText(/^1 dia ·/)).toBeInTheDocument();
  });

  it("sem resposta da configuração, a linha da tolerância não aparece", async () => {
    carregarRegras.mockResolvedValue({ ok: false, status: 404, erro: "Não encontrado." });
    render(<NovaConciliacaoPage />);

    await waitFor(() => expect(carregarRegras).toHaveBeenCalled());
    expect(screen.queryByText("Tolerância de data")).not.toBeInTheDocument();
    // o resto do painel continua: o mês e a rodada não dependem dela
    expect(screen.getByText("Lido das datas do extrato do banco")).toBeInTheDocument();
  });

  it("deixa o botão desligado até os dois arquivos estarem escolhidos", async () => {
    const user = userEvent.setup();
    render(<NovaConciliacaoPage />);

    const botao = screen.getByRole("button", { name: "Conciliar extratos" });
    expect(botao).toBeDisabled();
    // o motivo do botão desabilitado fica escrito e ligado a ele
    expect(botao).toHaveAccessibleDescription("Envie os dois extratos para conciliar.");

    await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
    expect(botao).toBeDisabled();

    await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("sistema.csv"));
    expect(botao).toBeEnabled();
    expect(botao).not.toHaveAccessibleDescription();
  });

  it("com a conta inativa, desliga a conciliação e mantém a navegação de leitura", async () => {
    const user = userEvent.setup();
    montarComAssinatura(null, true);

    await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
    await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("sistema.csv"));

    expect(screen.getByRole("button", { name: "Conciliar extratos" })).toBeDisabled();
    expect(screen.getByText("Conta inativa: você pode consultar e exportar, mas não fazer alterações.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Importar via IA" })).toBeInTheDocument();
    expect(enviarExtrato).not.toHaveBeenCalled();
    expect(conciliar).not.toHaveBeenCalled();
  });

  it("sobe os dois extratos marcando a origem de cada um", async () => {
    await enviarOsDois();

    await waitFor(() => expect(enviarExtrato).toHaveBeenCalledTimes(2));
    // o campo que trava a integração (issue #20): tem que ir, e com o valor certo
    const [primeiro] = enviarExtrato.mock.calls[0] as [FormData];
    const [segundo] = enviarExtrato.mock.calls[1] as [FormData];
    expect(primeiro.get("origem")).toBe("banco");
    expect((primeiro.get("arquivo") as File).name).toBe("banco.ofx");
    expect(segundo.get("origem")).toBe("sistema");
    expect((segundo.get("arquivo") as File).name).toBe("sistema.csv");
  });

  it("concilia e abre o resultado do par que acabou de conciliar", async () => {
    await enviarOsDois();

    await waitFor(() =>
      expect(conciliar).toHaveBeenCalledWith("extrato-banco", "extrato-sistema"),
    );
    // a listagem parte do extrato do banco, filtrada pelo do sistema: sem o
    // filtro, viriam também as linhas de outros pares daquele extrato do banco
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/conciliacoes/extrato-banco?sistema=extrato-sistema"),
    );
  });

  it.each([
    ["conta ao mascote que os dois extratos foram lidos", [], ["extrato-lido"]],
    ["não conta nada se um deles foi lido em parte", [{ identificador: "L12", motivo: "valor inválido" }], []],
  ])("%s", async (_, erros, notas) => {
    const nota = vi.fn();
    const anotar = (evento: Event) => nota((evento as CustomEvent).detail);
    window.addEventListener(MASCOTE_NOTA, anotar);
    try {
      situacaoDoExtrato.mockImplementation((id: string) =>
        Promise.resolve(id === "extrato-banco" ? concluido("banco", erros) : concluido("sistema")),
      );
      await enviarOsDois();
      if (erros.length) await screen.findByRole("alert");
      else await waitFor(() => expect(conciliar).toHaveBeenCalledOnce());
      expect(nota.mock.calls.flat()).toEqual(notas);
    } finally {
      window.removeEventListener(MASCOTE_NOTA, anotar);
    }
  });

  it("retoma só o segundo arquivo se o primeiro já foi recebido", async () => {
    enviarExtrato.mockReset()
      .mockResolvedValueOnce({ ok: true, dados: { extratoId: "extrato-banco" } })
      .mockResolvedValueOnce({ ok: false, status: 503, erro: "Sistema indisponível" })
      .mockResolvedValueOnce({ ok: true, dados: { extratoId: "extrato-sistema" } });
    const user = await enviarOsDois();
    await screen.findByText("Sistema indisponível");
    await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(enviarExtrato.mock.calls.map(([dados]) => dados.get("origem"))).toEqual(["banco", "sistema", "sistema"]);
    expect(conciliar).toHaveBeenCalledWith("extrato-banco", "extrato-sistema");
  });

  it("reaproveita ambos após recusa ao conciliar e dispensa nova leitura do CSV", async () => {
    const leitura = vi.spyOn(FileReader.prototype, "readAsArrayBuffer");
    try {
      conciliar.mockResolvedValueOnce({ ok: false, status: 409, erro: "Tente novamente" });
      const user = await enviarOsDois();
      await screen.findByText("Tente novamente");
      await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
      await waitFor(() => expect(push).toHaveBeenCalled());
      expect(enviarExtrato).toHaveBeenCalledTimes(2);
      expect(leitura).toHaveBeenCalledTimes(1);
    } finally {
      leitura.mockRestore();
    }
  });

  it("ao retomar, só recria o extrato cuja consulta devolveu 404", async () => {
    conciliar.mockResolvedValueOnce({ ok: false, status: 409, erro: "Rever par" });
    const user = await enviarOsDois();
    await screen.findByText("Rever par");
    situacaoDoExtrato.mockResolvedValueOnce({ ok: false, status: 404, erro: "Ausente" });
    enviarExtrato.mockResolvedValueOnce({ ok: true, dados: { extratoId: "novo-banco" } });
    await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
    await waitFor(() => expect(conciliar).toHaveBeenCalledWith("novo-banco", "extrato-sistema"));
    expect(enviarExtrato).toHaveBeenCalledTimes(3);
  });

  it("trocar o arquivo mesmo com o mesmo nome invalida apenas esse envio", async () => {
    conciliar.mockResolvedValueOnce({ ok: false, status: 409, erro: "Rever par" });
    const user = await enviarOsDois();
    await screen.findByText("Rever par");
    enviarExtrato.mockResolvedValueOnce({ ok: true, dados: { extratoId: "novo-sistema" } });
    await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("sistema.csv"));
    await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
    await waitFor(() => expect(conciliar).toHaveBeenCalledWith("extrato-banco", "novo-sistema"));
    expect(enviarExtrato).toHaveBeenCalledTimes(3);
  });

  it("sair enquanto o banco sobe impede o envio do sistema", async () => {
    const banco = Promise.withResolvers<unknown>();
    enviarExtrato.mockReset().mockReturnValueOnce(banco.promise);
    await enviarOsDois();
    await waitFor(() => expect(enviarExtrato).toHaveBeenCalledTimes(1));
    cleanup();
    await act(async () => banco.resolve({ ok: true, dados: { extratoId: "extrato-banco" } }));
    expect(enviarExtrato).toHaveBeenCalledTimes(1);
    expect(conciliar).not.toHaveBeenCalled();
  });

  it("não concilia quando o upload falha, e mostra o motivo", async () => {
    enviarExtrato.mockReset();
    enviarExtrato.mockResolvedValue({
      ok: false,
      status: 429,
      erro: "Muitos envios seguidos. Espere um minuto e tente de novo.",
    });

    await enviarOsDois();

    expect(await screen.findByRole("alert")).toHaveTextContent("Espere um minuto");
    expect(conciliar).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("manda para o login quando a sessão expirou", async () => {
    enviarExtrato.mockReset();
    enviarExtrato.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou." });

    await enviarOsDois();

    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
  });

  describe("extrato lido em parte", () => {
    type Erro = { identificador: string; motivo: string };
    const L12: Erro = { identificador: "L12", motivo: "valor inválido" };

    function lidoEmParte(doBanco: Erro[], doSistema: Erro[] = []) {
      situacaoDoExtrato.mockImplementation((id: string) =>
        Promise.resolve(id === "extrato-banco" ? concluido("banco", doBanco) : concluido("sistema", doSistema)),
      );
    }

    it("para antes de conciliar, diz quais linhas ficaram de fora e põe o foco em voltar", async () => {
      lidoEmParte([L12]);

      await enviarOsDois();

      expect(await screen.findByRole("alert")).toHaveTextContent("1 linha do extrato do banco não foi lida.");
      expect(screen.getByText("Linha L12: valor inválido")).toBeInTheDocument();
      expect(screen.getByText(/os dois arquivos ficam em Extratos, sem conciliação\./)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Voltar para corrigir" })).toHaveFocus();
      expect(conciliar).not.toHaveBeenCalled();
    });

    it("com os dois lidos em parte, mostra todas as linhas de cada um", async () => {
      const seis = Array.from({ length: 6 }, (_, i) => ({ identificador: String(i + 2), motivo: "data inválida" }));
      lidoEmParte([L12], seis);

      await enviarOsDois();

      const alertas = await screen.findAllByRole("alert");
      expect(alertas.map((alerta) => alerta.textContent)).toEqual([
        "1 linha do extrato do banco não foi lida.",
        "6 linhas do extrato do sistema não foram lidas.",
      ]);
      const doSistema = screen.getByRole("region", { name: "Linhas não lidas do extrato do sistema" });
      expect(within(doSistema).getAllByRole("listitem")).toHaveLength(6);
      expect(within(screen.getByRole("region", { name: "Linhas não lidas do extrato do banco" })).getAllByRole("listitem")).toHaveLength(1);
    });

    it("continua com as linhas válidas sem enviar os arquivos de novo", async () => {
      lidoEmParte([L12]);
      const user = await enviarOsDois();

      await user.click(await screen.findByRole("button", { name: "Continuar com linhas válidas" }));

      expect(conciliar).toHaveBeenCalledWith("extrato-banco", "extrato-sistema");
      expect(enviarExtrato).toHaveBeenCalledTimes(2);
      await waitFor(() => expect(push).toHaveBeenCalledWith("/conciliacoes/extrato-banco?sistema=extrato-sistema"));
      expect(descartarExtrato).not.toHaveBeenCalled();
    });

    it("volta para corrigir sem conciliar: o arquivo lido em parte sai da folha e o outro fica", async () => {
      lidoEmParte([L12]);
      const user = await enviarOsDois();

      await user.click(await screen.findByRole("button", { name: "Voltar para corrigir" }));

      expect(conciliar).not.toHaveBeenCalled();
      // os dois subiram nesta tentativa e a próxima sobe os dois de novo: nenhum fica em Extratos (#308)
      expect(descartarExtrato.mock.calls.map(([id]) => id)).toEqual(["extrato-banco", "extrato-sistema"]);
      expect(screen.getByLabelText("Extrato do banco").closest("label")).not.toHaveAttribute("data-pronto");
      expect(screen.getByLabelText("Extrato do sistema").closest("label")).toHaveAttribute("data-pronto");
      expect(screen.getByRole("button", { name: "Conciliar extratos" })).toHaveAccessibleDescription(
        "Falta o extrato do banco.",
      );
    });

    it("volta para corrigir mesmo quando o descarte falha", async () => {
      descartarExtrato.mockRejectedValueOnce(new Error("Failed to fetch"));
      lidoEmParte([L12]);
      const user = await enviarOsDois();

      await user.click(await screen.findByRole("button", { name: "Voltar para corrigir" }));

      expect(screen.getByLabelText("Extrato do sistema").closest("label")).toHaveAttribute("data-pronto");
      expect(screen.queryByRole("button", { name: "Voltar para corrigir" })).not.toBeInTheDocument();
    });

    it("se a conciliação falha depois da decisão, volta a ela com o motivo e tenta de novo sem reenviar", async () => {
      lidoEmParte([L12]);
      conciliar.mockRejectedValueOnce(new Error("Failed to fetch"));
      const user = await enviarOsDois();

      await user.click(await screen.findByRole("button", { name: "Continuar com linhas válidas" }));
      expect(await screen.findByText(/Recarregue a página/)).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Continuar com linhas válidas" }));

      await waitFor(() => expect(push).toHaveBeenCalledWith("/conciliacoes/extrato-banco?sistema=extrato-sistema"));
      expect(conciliar).toHaveBeenCalledTimes(2);
      expect(enviarExtrato).toHaveBeenCalledTimes(2);
    });
  });

  describe("extratos sem nenhum dia em comum (#676)", () => {
    const SETEMBRO = { periodo_inicio: "2026-09-01", periodo_fim: "2026-09-30" };
    const OUTUBRO = { periodo_inicio: "2026-10-01", periodo_fim: "2026-10-31" };

    function lidos(doBanco: object, doSistema: object, errosDoBanco: { identificador: string; motivo: string }[] = []) {
      situacaoDoExtrato.mockImplementation((id: string) => {
        const lido = id === "extrato-banco" ? concluido("banco", errosDoBanco) : concluido("sistema");
        return Promise.resolve({ ...lido, dados: { ...lido.dados, ...(id === "extrato-banco" ? doBanco : doSistema) } });
      });
    }

    it("para antes de conciliar, mostra os dois períodos e põe o foco em voltar", async () => {
      lidos(SETEMBRO, OUTUBRO);
      await enviarOsDois();

      expect(await screen.findByRole("heading", { name: "Os extratos são de períodos diferentes" })).toBeInTheDocument();
      expect(screen.getByText(/Os períodos não têm nenhum dia em comum\./)).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Banco: 01/09/2026 a 30/09/2026. Sistema: 01/10/2026 a 31/10/2026.",
      );
      expect(screen.getByRole("button", { name: "Voltar para corrigir" })).toHaveFocus();
      expect(conciliar).not.toHaveBeenCalled();
    });

    it("concilia mesmo assim, sem enviar os arquivos de novo", async () => {
      lidos(SETEMBRO, OUTUBRO);
      const user = await enviarOsDois();
      await user.click(await screen.findByRole("button", { name: "Conciliar mesmo assim" }));

      await waitFor(() => expect(push).toHaveBeenCalledWith("/conciliacoes/extrato-banco?sistema=extrato-sistema"));
      expect(conciliar).toHaveBeenCalledTimes(1);
      expect(enviarExtrato).toHaveBeenCalledTimes(2);
      expect(descartarExtrato).not.toHaveBeenCalled();
    });

    it("volta para corrigir: descarta os dois envios e mantém as folhas, para a pessoa trocar o errado", async () => {
      lidos(SETEMBRO, OUTUBRO);
      const user = await enviarOsDois();
      await user.click(await screen.findByRole("button", { name: "Voltar para corrigir" }));

      expect(conciliar).not.toHaveBeenCalled();
      expect(descartarExtrato.mock.calls.map(([id]) => id)).toEqual(["extrato-banco", "extrato-sistema"]);
      expect(screen.getByLabelText("Extrato do banco").closest("label")).toHaveAttribute("data-pronto");
      expect(screen.getByLabelText("Extrato do sistema").closest("label")).toHaveAttribute("data-pronto");
    });

    it("com linhas não lidas também, mostra os dois avisos na mesma parada", async () => {
      lidos(SETEMBRO, OUTUBRO, [{ identificador: "L12", motivo: "valor inválido" }]);
      const user = await enviarOsDois();

      expect(await screen.findByRole("heading", { name: "Os extratos são de períodos diferentes" })).toBeInTheDocument();
      expect(screen.getByText("1 linha do extrato do banco não foi lida.")).toBeInTheDocument();
      expect(screen.getByText(/somente as linhas válidas/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Conciliar mesmo assim" })).toBeInTheDocument();
      // o errado pode ser o outro: nem a folha lida em parte sai
      await user.click(screen.getByRole("button", { name: "Voltar para corrigir" }));
      expect(screen.getByLabelText("Extrato do banco").closest("label")).toHaveAttribute("data-pronto");
      expect(screen.getByLabelText("Extrato do sistema").closest("label")).toHaveAttribute("data-pronto");
    });

    it("com um dia em comum, concilia direto", async () => {
      lidos({ ...SETEMBRO, periodo_fim: "2026-10-01" }, OUTUBRO);
      await enviarOsDois();

      await waitFor(() => expect(conciliar).toHaveBeenCalledWith("extrato-banco", "extrato-sistema"));
    });
  });

  // 4MB e não os 5MB do backend: o arquivo passa por uma Server Action, e a
  // Vercel corta o corpo da requisição em 4,5MB antes de o backend ver qualquer coisa
  it("barra arquivo acima de 4MB antes de gastar uma requisição", async () => {
    const user = userEvent.setup();
    render(<NovaConciliacaoPage />);
    await user.upload(
      screen.getByLabelText("Extrato do banco"),
      arquivo("gigante.ofx", 4 * 1024 * 1024 + 1),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("passa de 4 MB");
    await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("sistema.csv"));
    await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("passa de 4 MB");
    expect(enviarExtrato).not.toHaveBeenCalled();
  });

  it("aceita arquivo de exatamente 4MB", async () => {
    const user = userEvent.setup();
    render(<NovaConciliacaoPage />);
    await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("limite.ofx", 4 * 1024 * 1024));
    await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("sistema.csv"));
    await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));

    await waitFor(() => expect(enviarExtrato).toHaveBeenCalledTimes(2));
  });

  it("volta ao início com um recado quando o envio nem chega ao servidor", async () => {
    // a Server Action lança em vez de devolver Resultado: corpo grande demais,
    // rede caída ou deploy novo no meio ("Failed to find Server Action")
    enviarExtrato.mockReset();
    enviarExtrato.mockRejectedValue(new Error("Body exceeded 1 MB limit"));

    await enviarOsDois();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Confira em Extratos se ele já chegou antes de reenviar.",
    );
    expect(screen.getByRole("button", { name: "Conciliar extratos" })).toBeEnabled();
    expect(push).not.toHaveBeenCalled();
    expect(enviarExtrato).toHaveBeenCalledTimes(1);
  });

  it("também se recupera quando a conciliação lança no meio do caminho", async () => {
    conciliar.mockRejectedValue(new Error("Failed to fetch"));

    await enviarOsDois();

    expect(await screen.findByRole("alert")).toHaveTextContent("Recarregue a página");
    expect(screen.getByRole("button", { name: "Conciliar extratos" })).toBeEnabled();
  });

  describe("CSV fora do formato que o backend lê", () => {
    it("para antes de enviar qualquer arquivo e mostra o que não foi reconhecido", async () => {
      await enviarOsDois(arquivo("razao.csv", 0, CSV_CIGAM));

      expect(await screen.findByRole("heading", { name: "Não deu para conciliar" })).toBeInTheDocument();
      expect(screen.getByText(/não tem uma coluna de valor reconhecível/)).toBeInTheDocument();
      expect(enviarExtrato).not.toHaveBeenCalled();
    });

    async function mapear(csv: string) {
      const user = await enviarOsDois(arquivo("razao.csv", 0, csv));
      await user.click(await screen.findByRole("button", { name: "Apontar as colunas" }));
      for (const coluna of ["DEB", "CRED"]) {
        await user.click(within(screen.getByRole("group", { name: `Papel da coluna ${coluna}` })).getByRole("button", { name: "Valor" }));
      }
      await user.click(screen.getByRole("button", { name: "Confirmar mapeamento" }));
    }

    it("com linhas que não deu para ler, envia depois do mapeamento em vez de voltar a ele", async () => {
      await mapear(`${CSV_CIGAM}\nontem;Linha estragada;0;1,00;0,00`);

      await waitFor(() => expect(enviarExtrato).toHaveBeenCalledTimes(2));
      expect(await textoEnviado(1)).toMatch(/\n;Linha 4: Data que não dá para ler\.;\n$/);
    });

    it("continua de onde parou depois do mapeamento, enviando o arquivo reescrito", async () => {
      await mapear(CSV_CIGAM);

      await waitFor(() => expect(enviarExtrato).toHaveBeenCalledTimes(2));
      const [segundo] = enviarExtrato.mock.calls[1] as [FormData];
      expect(segundo.get("origem")).toBe("sistema");
      expect(await textoEnviado(1)).toBe(
        "data;valor;descricao\n2026-09-04;-12604.00;Boleto Aço Norte\n2026-09-05;7912.40;Repasse cartão\n",
      );
      await waitFor(() => expect(push).toHaveBeenCalledWith("/conciliacoes/extrato-banco?sistema=extrato-sistema"));
    });

    describe("as colunas da última vez (#730)", () => {
      const OUTRO_MES = [
        "DT_LANC;HISTORICO;DOC;DEB;CRED",
        "02/10/2026;Aluguel;00093;4.200,00;0,00",
      ].join("\n");
      const EMPRESA = { id: "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20", razaoSocial: "Telha Certa Ltda", nome: "Telha Certa", cnpj: "" };
      const OUTRA = { ...EMPRESA, id: "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d", nome: "Mercadinho" };

      async function enviar(csv: string, { empresa = EMPRESA, demonstracao = false } = {}) {
        cleanup();
        enviarExtrato.mockClear();
        const user = userEvent.setup();
        render(
          <ProvedorDaEmpresa ativa={empresa} empresas={[empresa]}>
            <ProvedorDaConta preferencias={null} email="ana@telhacerta.com.br" demonstracao={demonstracao}>
              <NovaConciliacaoPage />
            </ProvedorDaConta>
          </ProvedorDaEmpresa>,
        );
        await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
        await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("razao.csv", 0, csv));
        await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
        return user;
      }

      async function mapearPelaPrimeiraVez(opcoes?: Parameters<typeof enviar>[1]) {
        const user = await enviar(CSV_CIGAM, opcoes);
        await user.click(await screen.findByRole("button", { name: "Apontar as colunas" }));
        for (const coluna of ["DEB", "CRED"]) {
          await user.click(within(screen.getByRole("group", { name: `Papel da coluna ${coluna}` })).getByRole("button", { name: "Valor" }));
        }
        await user.click(screen.getByRole("button", { name: "Confirmar mapeamento" }));
        await waitFor(() => expect(enviarExtrato).toHaveBeenCalledTimes(2));
      }

      beforeEach(() => {
        window.localStorage.clear();
        // dois meses seguidos: o envio responde todas as vezes, não só as duas primeiras
        enviarExtrato.mockReset();
        enviarExtrato.mockImplementation(async (dados: FormData) => ({ ok: true, dados: { extratoId: `extrato-${dados.get("origem")}` } }));
      });

      it("vêm prontas no mês seguinte, e só sobem depois de a pessoa confirmar", async () => {
        await mapearPelaPrimeiraVez();

        const user = await enviar(OUTRO_MES);
        expect(await screen.findByText(/já vêm preenchidas com a sua última escolha/)).toBeInTheDocument();
        expect(enviarExtrato).not.toHaveBeenCalled();

        await user.click(screen.getByRole("button", { name: "Confirmar mapeamento" }));
        await waitFor(() => expect(enviarExtrato).toHaveBeenCalledTimes(2));
        expect(await textoEnviado(1)).toBe("data;valor;descricao\n2026-10-02;-4200.00;Aluguel\n");
      });

      it("não passam para outra empresa", async () => {
        await mapearPelaPrimeiraVez();
        await enviar(OUTRO_MES, { empresa: OUTRA });
        expect(await screen.findByRole("heading", { name: "Não deu para conciliar" })).toBeInTheDocument();
      });

      it("não são guardadas na conta de demonstração", async () => {
        await mapearPelaPrimeiraVez({ demonstracao: true });
        expect(JSON.stringify(Object.keys(window.localStorage))).not.toContain("colunas");
        await enviar(OUTRO_MES, { demonstracao: true });
        expect(await screen.findByRole("heading", { name: "Não deu para conciliar" })).toBeInTheDocument();
      });
    });

    it("volta ao formulário sem o arquivo quando a pessoa prefere subir outro", async () => {
      const user = await enviarOsDois(arquivo("razao.csv", 0, CSV_CIGAM));

      await user.click(await screen.findByRole("button", { name: "Subir outro arquivo" }));

      const botao = screen.getByRole("button", { name: "Conciliar extratos" });
      expect(botao).toBeDisabled();
      expect(screen.getByText("Arquivo CSV exportado do seu sistema de gestão")).toBeInTheDocument();
      expect(enviarExtrato).not.toHaveBeenCalled();
    });

    it("sobe como está o CSV que o backend já lê", async () => {
      await enviarOsDois();

      await waitFor(() => expect(enviarExtrato).toHaveBeenCalledTimes(2));
      expect(await textoEnviado(1)).toBe(CSV_PRONTO);
    });

    it("explica o CSV que nem dá para ler como tabela", async () => {
      await enviarOsDois(arquivo("vazio.csv", 0, ""));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        'Não foi possível ler "vazio.csv": O arquivo está vazio.',
      );
      expect(enviarExtrato).not.toHaveBeenCalled();
    });

    // o aviso continua sendo anunciado, barra o arquivo cortado e some quando a pessoa troca por um válido (#604)
    it("avisa sobre o CSV cortado no download, barra o envio e limpa o erro ao trocar por um válido", async () => {
      const nomeLongo =
        "extrato-do-sistema-exportado-do-erp-com-um-nome-bem-comprido-e-sem-espacos-marco-2024.csv";
      const user = await enviarOsDois(arquivo(nomeLongo, 0, CSV_CORTADO));

      const alerta = await screen.findByRole("alert");
      expect(alerta).toHaveTextContent(
        `Não foi possível ler "${nomeLongo}": A linha 5 tem menos colunas que o cabeçalho (2 de 3). O arquivo pode ter sido cortado no download: baixe de novo e envie outra vez.`,
      );
      expect(alerta).toHaveClass("selo", "selo-risco", "nova-erro");
      expect(enviarExtrato).not.toHaveBeenCalled();

      await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("sistema.csv"));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
      await waitFor(() => expect(enviarExtrato).toHaveBeenCalledTimes(2));
      expect(await textoEnviado(1)).toBe(CSV_PRONTO);
    });
  });

  describe("as folhas dos dois extratos", () => {
    const encaixe = () => document.querySelector(".nova-folhas");
    const folha = (nome: string) => screen.getByLabelText(nome).closest("label") as HTMLElement;

    it("acende a folha de cada extrato quando ele entra, em qualquer ordem", async () => {
      const user = userEvent.setup();
      render(<NovaConciliacaoPage />);
      expect(folha("Extrato do banco")).not.toHaveAttribute("data-pronto");
      expect(folha("Extrato do sistema")).not.toHaveAttribute("data-pronto");

      await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("sistema.csv"));
      expect(folha("Extrato do sistema")).toHaveAttribute("data-pronto");
      expect(folha("Extrato do banco")).not.toHaveAttribute("data-pronto");
      // o elo só acende com as duas
      expect(encaixe()).not.toHaveAttribute("data-ligado");

      await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
      expect(folha("Extrato do banco")).toHaveAttribute("data-pronto");
      expect(encaixe()).toHaveAttribute("data-ligado");
    });

    it("diz qual extrato falta enquanto só o do banco entrou", async () => {
      const user = userEvent.setup();
      render(<NovaConciliacaoPage />);
      await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));

      expect(screen.getByRole("button", { name: "Conciliar extratos" })).toHaveAccessibleDescription(
        "Falta o extrato do sistema.",
      );
    });

    it("diz qual extrato falta enquanto só o do sistema entrou", async () => {
      const user = userEvent.setup();
      render(<NovaConciliacaoPage />);
      await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("sistema.csv"));

      expect(screen.getByRole("button", { name: "Conciliar extratos" })).toHaveAccessibleDescription(
        "Falta o extrato do banco.",
      );
    });

    it("escolher o arquivo pela janela continua valendo depois de limpar o input", () => {
      render(<NovaConciliacaoPage />);
      const input = screen.getByLabelText("Extrato do banco") as HTMLInputElement;
      const escolhido = arquivo("banco.ofx");
      const lista = {
        0: escolhido,
        length: 1,
        item: (i: number) => (i === 0 ? escolhido : null),
        *[Symbol.iterator]() {
          yield escolhido;
        },
      };

      fireEvent.change(input, { target: { files: lista } });
      // o Chrome esvazia a FileList ao zerar o value: a tela já copiou o arquivo
      lista.length = 0;
      lista[0] = undefined as unknown as File;

      expect(screen.getByText("banco.ofx")).toBeInTheDocument();
    });

    it("mostra na folha o arquivo escolhido, com o tamanho e a opção de trocar", async () => {
      const user = userEvent.setup();
      render(<NovaConciliacaoPage />);
      await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx", 2048));

      const banco = screen.getByLabelText("Extrato do banco").closest("label") as HTMLElement;
      expect(within(banco).getByText("banco.ofx")).toBeInTheDocument();
      expect(within(banco).getByText("2 KB")).toBeInTheDocument();
      expect(within(banco).getByText("Trocar arquivo")).toBeInTheDocument();
      // a outra folha continua pedindo o arquivo
      const sistema = screen.getByLabelText("Extrato do sistema").closest("label") as HTMLElement;
      expect(within(sistema).queryByText("Trocar arquivo")).not.toBeInTheDocument();
    });

    it("aceita o extrato solto em cima da folha", () => {
      render(<NovaConciliacaoPage />);
      const banco = screen.getByLabelText("Extrato do banco").closest("label") as HTMLElement;

      fireEvent.drop(banco, { dataTransfer: { files: [arquivo("banco.ofx")] } });

      expect(banco).toHaveAttribute("data-pronto");
      expect(within(banco).getByText("banco.ofx")).toBeInTheDocument();
    });

    it("soltar dois arquivos avisa e não fica com o primeiro", () => {
      render(<NovaConciliacaoPage />);
      const banco = screen.getByLabelText("Extrato do banco").closest("label") as HTMLElement;

      fireEvent.drop(banco, { dataTransfer: { files: [arquivo("banco.ofx"), arquivo("sistema.csv")] } });

      expect(screen.getByRole("alert")).toHaveTextContent("Solte um arquivo por vez.");
      expect(banco).not.toHaveAttribute("data-pronto");
      expect(screen.queryByText("banco.ofx")).not.toBeInTheDocument();
    });

    it("recusa o arquivo solto que não é do formato daquele lado", () => {
      render(<NovaConciliacaoPage />);
      const sistema = screen.getByLabelText("Extrato do sistema").closest("label") as HTMLElement;

      // o accept do input só vale para a janela de escolher; o que é solto chega sem filtro
      fireEvent.drop(sistema, { dataTransfer: { files: [arquivo("lancamentos.txt")] } });

      const alerta = screen.getByRole("alert");
      expect(alerta).toHaveTextContent("O extrato do sistema precisa ser um arquivo CSV.");
      expect(sistema).not.toHaveAttribute("data-pronto");
      // o erro fica em cima das folhas, à vista de quem acabou de soltar
      expect(alerta.compareDocumentPosition(encaixe() as Element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("no PDF, aponta Importar via IA e mantém o extrato do outro lado", async () => {
      const user = userEvent.setup();
      render(<NovaConciliacaoPage />);
      await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
      const sistema = screen.getByLabelText("Extrato do sistema").closest("label") as HTMLElement;

      fireEvent.drop(sistema, { dataTransfer: { files: [arquivo("lancamentos.pdf")] } });

      const alerta = screen.getByRole("alert");
      expect(alerta).toHaveTextContent("O PDF não entra neste envio.");
      expect(within(alerta).getByRole("link", { name: "Importar via IA" })).toHaveAttribute("href", "/conciliacoes/nova/ia");
      expect(alerta).toHaveTextContent("O extrato do banco que você já escolheu não vai junto: Importar via IA abre outra página.");
      expect(sistema).not.toHaveAttribute("data-pronto");
      expect(screen.getByText("banco.ofx")).toBeInTheDocument();
    });

    it("escolhe o PDF pela janela de arquivo e aponta o mesmo caminho da IA", () => {
      render(<NovaConciliacaoPage />);
      const input = screen.getByLabelText("Extrato do sistema") as HTMLInputElement;

      // o user.upload respeita o accept; a janela do navegador deixa escolher "todos os arquivos"
      fireEvent.change(input, { target: { files: [arquivo("relatorio.pdf")] } });

      const alerta = screen.getByRole("alert");
      expect(alerta).toHaveTextContent("O PDF não entra neste envio.");
      expect(within(alerta).getByRole("link", { name: "Importar via IA" })).toHaveAttribute("href", "/conciliacoes/nova/ia");
      expect(input.closest("label")).not.toHaveAttribute("data-pronto");
    });

    it("bloqueia o mesmo arquivo nos dois lados antes de enviar", async () => {
      const user = userEvent.setup();
      render(<NovaConciliacaoPage />);
      const mesmo = new File([CSV_PRONTO], "extrato.csv", { type: "text/csv", lastModified: 1_700_000_000_000 });

      await user.upload(screen.getByLabelText("Extrato do banco"), mesmo);
      await user.upload(screen.getByLabelText("Extrato do sistema"), mesmo);

      expect(screen.getByRole("alert")).toHaveTextContent(
        "O mesmo arquivo foi escolhido para o banco e para o sistema. Envie o extrato de cada lado.",
      );
      expect(screen.getByRole("button", { name: "Conciliar extratos" })).toBeDisabled();
      await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
      expect(enviarExtrato).not.toHaveBeenCalled();
    });

    it("aceita escolher o mesmo arquivo de novo na folha", async () => {
      const user = userEvent.setup();
      render(<NovaConciliacaoPage />);
      const input = screen.getByLabelText("Extrato do sistema") as HTMLInputElement;
      const folhaSistema = input.closest("label") as HTMLElement;
      const mesmo = arquivo("sistema.csv");

      await user.upload(input, mesmo);
      expect(input.value).toBe("");
      fireEvent.drop(folhaSistema, { dataTransfer: { files: [arquivo("lancamentos.pdf")] } });
      expect(screen.getByRole("alert")).toHaveTextContent("O PDF não entra neste envio.");

      await user.upload(input, mesmo);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(input.value).toBe("");
    });

    it("troca as folhas pelo palco enquanto concilia, com a etapa em curso", async () => {
      // a comparação nunca responde: a tela fica parada na última etapa
      conciliar.mockReturnValue(new Promise(() => {}));

      await enviarOsDois();

      expect(await screen.findByText("Etapa 4 de 4")).toBeInTheDocument();
      const palco = document.querySelector(".nova-palco") as HTMLElement;
      expect(within(palco).getByText("banco.ofx")).toBeInTheDocument();
      expect(within(palco).getByText("sistema.csv")).toBeInTheDocument();
      expect(palco.querySelector(".nova-palco-sistema .rotulo")).toHaveTextContent(/^Sistema$/);
      expect(within(palco).getByText("Comparando banco e sistema…")).toBeInTheDocument();
      expect(within(palco).getByText("Vendo o que está correto e o que precisa da sua decisão")).toBeInTheDocument();
      // o texto da etapa fica embaixo da mesa das folhas, não no topo
      const mesa = palco.querySelector(".nova-palco-mesa") as Element;
      const recado = within(palco).getByText("Comparando banco e sistema…");
      expect(mesa.compareDocumentPosition(recado) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.queryByLabelText("Extrato do banco")).not.toBeInTheDocument();
    });

    it("volta às folhas cheias num erro, com os dois arquivos mantidos", async () => {
      enviarExtrato.mockReset();
      enviarExtrato.mockResolvedValue({ ok: false, status: 429, erro: "Muitos envios seguidos." });

      await enviarOsDois();

      await screen.findByRole("alert");
      expect(document.querySelector(".nova-palco")).not.toBeInTheDocument();
      expect(folha("Extrato do banco")).toHaveAttribute("data-pronto");
      expect(folha("Extrato do sistema")).toHaveAttribute("data-pronto");
    });
  });

  // o jsdom não pinta nem mede: estas regras do globals.css seguram o que só o navegador mostra
  describe("o estilo das folhas", () => {
    const css = postcss.parse(readFileSync(join(process.cwd(), "app", "globals.css"), "utf8"));

    /** As declarações do seletor exato dentro da at-rule com estes parâmetros. */
    function dentroDe(nome: string, params: string, seletor: string): Record<string, string> {
      const decl: Record<string, string> = {};
      css.walkRules((regra) => {
        const pai = regra.parent?.type === "atrule" ? (regra.parent as AtRule) : null;
        if (pai?.name !== nome || pai.params !== params) return;
        if (!regra.selector.split(",").some((s) => s.trim().replace(/\s+/g, " ") === seletor)) return;
        regra.walkDecls((d) => {
          decl[d.prop] = d.value;
        });
      });
      return decl;
    }

    it("com movimento reduzido, as folhas não deslizam e as linhas do palco não se mexem", () => {
      const reduzido = "(prefers-reduced-motion: reduce)";
      expect(dentroDe("media", reduzido, ".nova-folha")).toMatchObject({ transition: "none" });
      for (const seletor of [".nova-palco-folha", ".nova-palco-linha", ".nova-palco-barra", ".nova-palco-marca"]) {
        expect(dentroDe("media", reduzido, seletor)).toMatchObject({ animation: "none" });
      }
    });

    // as entradas de dentro da tela (o ✓ que pula, o elo que pulsa, as folhas que voltam depois de um
    // erro) também param, com o mesmo seletor da regra que anima, para não perder na especificidade
    it("com movimento reduzido, os estados da tela trocam sem animar", () => {
      const reduzido = "(prefers-reduced-motion: reduce)";
      for (const seletor of [
        ".nova-folha[data-pronto] .nova-folha-icone svg",
        ".nova-folhas[data-ligado] .nova-elo-no",
        ".nova-volta",
        ".nova-palco-rodape",
        ".ia-erros",
      ]) {
        expect(dentroDe("media", reduzido, seletor)).toMatchObject({ animation: "none" });
      }
    });

    it("volta às folhas com fade depois de um envio que falhou", async () => {
      enviarExtrato.mockReset();
      enviarExtrato.mockResolvedValue({ ok: false, status: 429, erro: "Muitos envios seguidos." });
      render(<NovaConciliacaoPage />);
      expect(document.querySelector(".nova-volta")).toBeNull();
      cleanup();

      await enviarOsDois();
      await screen.findByRole("alert");
      expect(document.querySelector(".nova-volta")).not.toBeNull();
    });

    /** As declarações do seletor exato fora de qualquer at-rule. */
    function solto(seletor: string): Record<string, string> {
      const decl: Record<string, string> = {};
      css.walkRules((regra) => {
        if (regra.parent?.type === "atrule") return;
        if (!regra.selector.split(",").some((s) => s.trim().replace(/\s+/g, " ") === seletor)) return;
        regra.walkDecls((d) => {
          decl[d.prop] = d.value;
        });
      });
      return decl;
    }

    // a ação principal da tela é a única preenchida, e só acende com os dois extratos; o tom escuro
    // do dourado é o que passa no contraste AA com o texto claro, nos dois temas
    it("preenche o botão de conciliar quando ele liga", () => {
      expect(solto(".nova-conciliar:not(:disabled)")).toMatchObject({
        background: "var(--color-accent-700)",
        color: "var(--color-bg)",
      });
    });

    // em 375 px o erro de CSV incompleto rolava a página de lado (#604) e o jsdom não mede, então a regra é que segura
    it("quebra linha e palavras longas no erro do envio para caber em 375 px", () => {
      expect(solto(".nova-erro")).toMatchObject({
        margin: "24px 0 0",
        "white-space": "normal",
        "overflow-wrap": "anywhere",
      });
    });

    // só o erro quebra linha, e as pílulas de status seguem numa linha
    it("mantém os selos de status sem quebra de linha", () => {
      expect(solto(".selo")["white-space"]).toBe("nowrap");
    });

    // estreito, as folhas quase inteiras, uma descendo menos sob a outra, e o elo no canto que sobra
    // as folhas ficam lado a lado, sem se cobrir, e o elo no centro do vão; no celular empilham
    it("põe as folhas lado a lado, sem sobreposição, e empilha no celular", () => {
      const sempre = "nova (min-width: 0px)";
      expect(dentroDe("container", sempre, ".nova-folhas")).toMatchObject({ display: "grid" });
      expect(dentroDe("container", sempre, ".nova-folha")).toMatchObject({ position: "relative", inset: "auto" });
      expect(dentroDe("container", sempre, ".nova-elo-no")).toMatchObject({ inset: "0", margin: "auto" });
      const estreito = "nova (max-width: 559px)";
      expect(dentroDe("container", estreito, ".nova-folhas")).toMatchObject({ "grid-template-columns": "minmax(0, 1fr)" });
    });
  });

  describe("arquivo que o servidor recusa inteiro", () => {
    it("diz que o servidor não leu o arquivo, em vez de só 'não foi possível'", async () => {
      situacaoDoExtrato.mockImplementation((id: string) =>
        Promise.resolve(
          id === "extrato-sistema"
            ? { ok: true, dados: { ...concluido("sistema").dados, status: "erro", erros: [] } }
            : concluido("banco"),
        ),
      );

      await enviarOsDois();

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "O servidor não conseguiu ler o extrato do sistema. Confira se é o arquivo certo, exportado em CSV.",
      );
      expect(conciliar).not.toHaveBeenCalled();
    });

    it("cita os formatos do banco quando é o extrato do banco que o servidor não leu", async () => {
      situacaoDoExtrato.mockImplementation((id: string) =>
        Promise.resolve(
          id === "extrato-banco"
            ? { ok: true, dados: { ...concluido("banco").dados, status: "erro", erros: [] } }
            : concluido("sistema"),
        ),
      );

      await enviarOsDois();

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "O servidor não conseguiu ler o extrato do banco. Confira se é o arquivo certo, exportado em OFX ou CSV.",
      );
    });

    it("mostra a linha e o motivo da recusa", async () => {
      situacaoDoExtrato.mockImplementation((id: string) =>
        Promise.resolve(
          id === "extrato-sistema"
            ? {
                ok: true,
                dados: {
                  ...concluido("sistema").dados,
                  status: "erro",
                  erros: [{ identificador: "2", motivo: "Valor inválido no CSV: 'doze'" }],
                },
              }
            : concluido("banco"),
        ),
      );

      await enviarOsDois();

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "O extrato do sistema não foi importado (linha 2: Valor inválido no CSV: 'doze').",
      );
    });
  });

  it("teste acabado: mostra os planos no lugar do envio", () => {
    montarComAssinatura({ situacao: "teste_encerrado", plano: "essencial", testeTerminaEm: "2026-10-01", fimDoTeste: null, cobranca: null });
    expect(screen.getByRole("heading", { name: "Seu teste de 14 dias acabou." })).toBeInTheDocument();
    expect(screen.queryByText(/A franquia recomeça/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Extrato do banco")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Conciliar extratos" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver minhas conciliações" })).toHaveAttribute("href", "/dashboard");
    // o cartão do plano na Assinatura
    expect(screen.getByRole("link", { name: "Assinar o Padrão" })).toHaveAttribute("href", "/assinatura#plano-padrao");
  });

  it("com os preços da Stripe, o mensal de cada plano; sem eles, nenhum valor (#296)", async () => {
    const mensal = (plano: PrecoDoPlano["plano"], valor: string, conciliacoesPorMes: number | null): PrecoDoPlano => ({ plano, periodo: "mensal", centavos: 0, valor, porMes: null, desconto: null, conciliacoesPorMes, empresas: null, usuarios: null });
    carregarPrecos.mockResolvedValueOnce([mensal("essencial", "R$ 149,00", null), mensal("padrao", "R$ 299,00", 60), mensal("avancado", "R$ 599,00", null)]);
    const { unmount } = montarComAssinatura({ situacao: "teste_encerrado", plano: "padrao", testeTerminaEm: "2026-10-01", fimDoTeste: null, cobranca: null });
    expect(await screen.findByText("R$ 299,00 /mês · até 60 conciliações por mês")).toBeInTheDocument();
    // sem franquia configurada, só o preço (#297)
    expect(screen.getByText("R$ 149,00 /mês")).toBeInTheDocument();
    unmount();

    montarComAssinatura({ situacao: "teste_encerrado", plano: "padrao", testeTerminaEm: "2026-10-01", fimDoTeste: null, cobranca: null });
    await waitFor(() => expect(carregarPrecos).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("region", { name: "Seu teste de 14 dias acabou." }).textContent).not.toMatch(/R\$/);
  });

  it("assinatura encerrada: também bloqueia, com o título dela", () => {
    montarComAssinatura({ situacao: "assinatura_encerrada", plano: "padrao", testeTerminaEm: null, fimDoTeste: null, cobranca: null });
    expect(screen.getByRole("heading", { name: "Sua assinatura foi encerrada." })).toBeInTheDocument();
    expect(screen.queryByLabelText("Extrato do banco")).not.toBeInTheDocument();
  });

  it("pagamento pendente: o envio segue aberto", () => {
    montarComAssinatura({ situacao: "pagamento_pendente", plano: "padrao", testeTerminaEm: null, fimDoTeste: null, cobranca: null });
    expect(screen.getByLabelText("Extrato do banco")).toBeInTheDocument();
  });

  it("em teste, o envio segue normal", () => {
    montarComAssinatura({ situacao: "teste", plano: "padrao", testeTerminaEm: "2026-10-29", fimDoTeste: null, cobranca: null });
    expect(screen.getByLabelText("Extrato do banco")).toBeInTheDocument();
  });

  it.each([
    ["em teste", "teste" as const],
    ["assinando", "ativo" as const],
  ])("%s, o 402 é a franquia do mês, não o fim do teste (#295)", async (_, situacao) => {
    conciliar.mockResolvedValue({ ok: false, status: 402, erro: "Sua conta chegou ao limite de conciliações do mês no plano Padrão." });
    const user = userEvent.setup();
    montarComAssinatura({ situacao, plano: "padrao", testeTerminaEm: null, fimDoTeste: null, cobranca: null });
    await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
    await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("sistema.csv"));
    await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
    expect(await screen.findByRole("heading", { name: "Seu escritório chegou ao limite de conciliações deste mês." })).toBeInTheDocument();
    expect(screen.getByText("Sua conta chegou ao limite de conciliações do mês no plano Padrão.")).toBeInTheDocument();
    expect(screen.getByText("A franquia recomeça no dia 1º. Para conciliar antes, escolha um plano maior.")).toBeInTheDocument();
  });

  it("o backend recusou com 402: mostra os planos com o texto dele", async () => {
    conciliar.mockResolvedValue({ ok: false, status: 402, erro: "O teste acabou. Escolha um plano para conciliar." });
    await enviarOsDois(undefined, { cobranca: true });
    expect(await screen.findByRole("heading", { name: "Seu teste de 14 dias acabou." })).toBeInTheDocument();
    expect(screen.getByText("O teste acabou. Escolha um plano para conciliar.")).toBeInTheDocument();
  });

  it("sem plano, o 402 não diz que um teste acabou: a conta nunca teve um (#636)", async () => {
    conciliar.mockResolvedValue({ ok: false, status: 402, erro: "Escolha um plano para começar a conciliar." });
    const user = userEvent.setup();
    montarComAssinatura({ situacao: "sem_plano", plano: null, testeTerminaEm: null, fimDoTeste: null, cobranca: null });
    await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
    await user.upload(screen.getByLabelText("Extrato do sistema"), arquivo("sistema.csv"));
    await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
    expect(await screen.findByRole("heading", { name: "Sua conta está sem plano." })).toBeInTheDocument();
    expect(screen.getByText("Escolha um plano para começar a conciliar.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Assinar o Padrão" })).toHaveAttribute("href", "/assinatura#plano-padrao");
  });

  it("com a cobrança desligada (backend #202), o 402 é um erro como os outros: sem planos e sem pedir os preços", async () => {
    carregarPrecos.mockClear();
    conciliar.mockResolvedValue({ ok: false, status: 402, erro: "Limite de conciliações do mês atingido." });
    // sem o ProvedorDaConta a cobrança é a desligada, como no `GET /me` sem o campo
    await enviarOsDois();

    expect(await screen.findByText("Limite de conciliações do mês atingido.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Seu teste de 14 dias acabou." })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Assinar o/ })).not.toBeInTheDocument();
    expect(carregarPrecos).not.toHaveBeenCalled();
  });
});

describe("a empresa para a qual se concilia (#169)", () => {
  const A = { id: "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20", razaoSocial: "Padaria Ltda", nome: "Padaria Ltda", cnpj: "11222333000181" };
  const B = { id: "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d", razaoSocial: "Mercado Ltda", nome: "Mercadinho", cnpj: "11444777000161" };

  function montarComEmpresas(empresas: (typeof A)[], ativa = empresas[0]) {
    return render(
      <ProvedorDaConta cobrancaHabilitada preferencias={{ tutoriaisDispensados: [], roteiroDispensado: false }}>
        <ProvedorDaEmpresa ativa={ativa} empresas={empresas}>
          <NovaConciliacaoPage />
        </ProvedorDaEmpresa>
      </ProvedorDaConta>,
    );
  }

  it("com mais de uma empresa, diz em destaque para qual delas o envio vai (pelo nome de exibição)", () => {
    montarComEmpresas([A, B], B);

    expect(screen.getByText(/Conciliando para/)).toHaveTextContent("Conciliando para Mercadinho");
  });

  it("mudar de empresa limpa os arquivos escolhidos", async () => {
    const tela = (ativa: typeof A) => (
      <ProvedorDaEmpresa ativa={ativa} empresas={[A, B]}><NovaConciliacaoPage /></ProvedorDaEmpresa>
    );
    const user = userEvent.setup();
    const { rerender } = render(tela(A));
    await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
    expect(screen.getByText("banco.ofx")).toBeInTheDocument();
    rerender(tela(B));
    expect(screen.queryByText("banco.ofx")).not.toBeInTheDocument();
  });

  it("com uma empresa só, não diz nada", () => {
    montarComEmpresas([A]);

    expect(screen.queryByText(/Conciliando para/)).not.toBeInTheDocument();
  });

  it("Importar via IA vai pela página inteira à importação da empresa ativa (#260)", () => {
    montarComEmpresas([A, B], B);

    // um <a> comum, com o prefixo da empresa: a navegação do cliente cairia no painel do detalhe da linha
    expect(screen.getByRole("link", { name: "Importar via IA" })).toHaveAttribute("href", `/e/${B.id}/conciliacoes/nova/ia`);
  });

  it("avisa no cartão, antes do clique, quando já há extrato escolhido", async () => {
    const user = userEvent.setup();
    render(<NovaConciliacaoPage />);
    expect(screen.queryByText(/não vai junto: Importar via IA abre outra página/)).not.toBeInTheDocument();

    await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));

    const aviso = screen.getByRole("status");
    expect(aviso).toHaveTextContent("O extrato do banco que você já escolheu não vai junto: Importar via IA abre outra página.");
    expect(screen.getByRole("link", { name: "Importar via IA" })).toHaveAccessibleDescription(
      "O extrato do banco que você já escolheu não vai junto: Importar via IA abre outra página.",
    );
  });

  it("fora de um provedor de empresa (os testes antigos), não diz nada", () => {
    render(<NovaConciliacaoPage />);

    expect(screen.queryByText(/Conciliando para/)).not.toBeInTheDocument();
  });
});

describe("depois da importação via IA, só falta o banco", () => {
  const SISTEMA_DA_IA = "11111111-1111-4111-8111-111111111111";

  beforeEach(() => {
    push.mockClear();
    descartarExtrato.mockClear();
    enviarExtrato.mockReset();
    situacaoDoExtrato.mockReset();
    conciliar.mockReset();
    carregarRegras.mockReset();
    carregarRegras.mockResolvedValue({ ok: false, status: 404, erro: "" });
    enviarExtrato.mockResolvedValue({ ok: true, dados: { extratoId: "extrato-banco" } });
    situacaoDoExtrato.mockResolvedValue(concluido("banco"));
    conciliar.mockResolvedValue({ ok: true, dados: {} });
    consulta = `sistema=${SISTEMA_DA_IA}`;
  });

  afterEach(() => {
    consulta = "";
    cleanup();
  });

  it("mostra o sistema pronto, sem campo para ele, e pede só o banco", async () => {
    const user = userEvent.setup();
    render(<NovaConciliacaoPage />);

    expect(screen.getByText("Importado e confirmado")).toBeInTheDocument();
    expect(screen.getByText("Extrato do sistema: importado")).toBeInTheDocument();
    expect(screen.queryByLabelText("Extrato do sistema")).not.toBeInTheDocument();
    expect(screen.queryByText("Só tem o PDF do relatório?")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Falta um extrato" })).toBeInTheDocument();
    const botao = screen.getByRole("button", { name: "Conciliar extratos" });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAccessibleDescription("Falta o extrato do banco.");

    await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
    expect(screen.getByRole("heading", { name: "Pronta para conciliar" })).toBeInTheDocument();
    expect(botao).toBeEnabled();
  });

  it("sobe só o banco e concilia com o extrato que a IA já criou", async () => {
    const user = userEvent.setup();
    render(<NovaConciliacaoPage />);
    await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
    await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));

    await waitFor(() => expect(conciliar).toHaveBeenCalledWith("extrato-banco", SISTEMA_DA_IA));
    expect(enviarExtrato).toHaveBeenCalledTimes(1);
    expect((enviarExtrato.mock.calls[0] as [FormData])[0].get("origem")).toBe("banco");
    // o do sistema já está lido, mas o período dele é comparado com o do banco (#676)
    expect(situacaoDoExtrato.mock.calls.map(([id]) => id)).toEqual(["extrato-banco", SISTEMA_DA_IA]);
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/conciliacoes/extrato-banco?sistema=${SISTEMA_DA_IA}`));
  });

  it("ao voltar para corrigir o banco, descarta só ele: o extrato da IA fica (#308)", async () => {
    situacaoDoExtrato.mockResolvedValue(concluido("banco", [{ identificador: "12", motivo: "Data inválida" }]));
    const user = userEvent.setup();
    render(<NovaConciliacaoPage />);
    await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
    await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));

    await user.click(await screen.findByRole("button", { name: "Voltar para corrigir" }));

    expect(descartarExtrato.mock.calls.map(([id]) => id)).toEqual(["extrato-banco"]);
    expect(conciliar).not.toHaveBeenCalled();
  });

  it("banco de outro mês: para, diz como trocar cada lado e, ao voltar, descarta só o banco (#676)", async () => {
    situacaoDoExtrato.mockImplementation((id: string) => {
      const lido = concluido(id === "extrato-banco" ? "banco" : "sistema");
      const mes = id === "extrato-banco" ? "2026-09" : "2026-10";
      return Promise.resolve({ ...lido, dados: { ...lido.dados, periodo_inicio: `${mes}-01`, periodo_fim: `${mes}-30` } });
    });
    const user = userEvent.setup();
    render(<NovaConciliacaoPage />);
    await user.upload(screen.getByLabelText("Extrato do banco"), arquivo("banco.ofx"));
    await user.click(screen.getByRole("button", { name: "Conciliar extratos" }));
    expect(await screen.findByText(/Volte para trocar o extrato do banco\. Para trocar o do sistema, faça uma nova importação\./)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Voltar para corrigir" }));

    expect(conciliar).not.toHaveBeenCalled();
    expect(descartarExtrato.mock.calls.map(([id]) => id)).toEqual(["extrato-banco"]);
    expect(screen.getByLabelText("Extrato do banco").closest("label")).toHaveAttribute("data-pronto");
    expect(screen.getByText("Importado e confirmado")).toBeInTheDocument();
  });

  it("ignora um ?sistema= que não é um id", () => {
    consulta = "sistema=qualquer-coisa";
    render(<NovaConciliacaoPage />);

    expect(screen.getByLabelText("Extrato do sistema")).toBeInTheDocument();
  });
});

describe("botão Importar de um sistema na Nova conciliação (#253)", () => {
  afterEach(() => {
    consulta = "";
    cleanup();
  });

  it("não aparece com a flag desligada, nem no modo ?sistema=, nem no reenvio", () => {
    render(<NovaConciliacaoPage />);
    expect(screen.queryByRole("button", { name: "Importar de um sistema" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Configurar a integração" })).not.toBeInTheDocument();
    cleanup();

    // com flag ligada no modo normal, aparece
    render(
      <ProvedorDaConta preferencias={null} integracaoSistemaHabilitada integracaoSistemaConfigurada>
        <NovaConciliacaoPage />
      </ProvedorDaConta>,
    );
    expect(screen.getByRole("button", { name: "Importar de um sistema" })).toBeInTheDocument();
    cleanup();

    // quando a folha já veio pronta de ?sistema=, não aparece
    consulta = "sistema=11111111-1111-4111-8111-111111111111";
    render(
      <ProvedorDaConta preferencias={null} integracaoSistemaHabilitada integracaoSistemaConfigurada>
        <NovaConciliacaoPage />
      </ProvedorDaConta>,
    );
    expect(screen.queryByRole("button", { name: "Importar de um sistema" })).not.toBeInTheDocument();
  });
});
