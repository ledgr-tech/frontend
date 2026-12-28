import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Resultado } from "../conciliacoes/acoes";
import { PainelAssistente } from "./painel";
import type { Contexto } from "./respostas";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";

const carregarContextoDoAssistente = vi.fn<() => Promise<Resultado<Contexto | null>>>();
vi.mock("../conciliacoes/acoes", () => ({
  carregarContextoDoAssistente: () => carregarContextoDoAssistente(),
  explicarDivergencia: vi.fn(),
}));

// o mesmo objeto a cada render, como o roteador do Next: o painel lê de novo se ele mudar
const push = vi.fn();
const roteador = { push };
vi.mock("next/navigation", () => ({ useRouter: () => roteador, usePathname: () => "/e/emp/visao-geral" }));
vi.mock("./acoes", () => ({ perguntarAoAssistente: vi.fn() }));

const COM_CONCILIACAO: Resultado<Contexto> = {
  ok: true,
  dados: {
    mes: "setembro",
    Mes: "Setembro",
    processados: 1,
    batidos: 1,
    taxa: 100,
    divergentes: 0,
    valorAberto: 0,
    grupos: [],
    naoLidas: [],
    caminho: "/conciliacoes/b",
    maior: null,
  },
};

function abrir(onFechar = vi.fn()) {
  render(<PainelAssistente id="painel" onFechar={onFechar} />);
  return screen.getByRole("dialog", { name: "Fale com o Ledgr" });
}

describe("PainelAssistente", () => {
  beforeEach(() => {
    carregarContextoDoAssistente.mockReset();
    push.mockReset();
  });

  it("reads the latest conciliation when it opens, and talks about it", async () => {
    carregarContextoDoAssistente.mockResolvedValue(COM_CONCILIACAO);
    const painel = abrir();

    expect(painel).toHaveTextContent("Lendo a última conciliação…");
    expect(await screen.findByRole("log", { name: "Conversa com o Ledgr" })).toHaveTextContent(
      "Setembro está 100,0% conciliado. Nenhuma pendência.",
    );
    expect(carregarContextoDoAssistente).toHaveBeenCalledOnce();
  });

  it("before the first conciliation, talks about using the Ledgr and points to a new conciliation", async () => {
    carregarContextoDoAssistente.mockResolvedValue({ ok: true, dados: null });
    abrir();

    const conversa = await screen.findByRole("log", { name: "Conversa com o Ledgr" });
    expect(conversa).toHaveTextContent("Ainda não há conciliação para eu olhar, mas posso explicar como usar o Ledgr");
    expect(screen.getByRole("link", { name: "Nova conciliação" })).toHaveAttribute("href", "/conciliacoes/nova");
    expect(screen.getByRole("button", { name: "Como fecho o mês?" })).toBeInTheDocument();
  });

  it.each([
    ["the backend fails", () => carregarContextoDoAssistente.mockResolvedValue({ ok: false, status: 0, erro: "x" })],
    ["the call throws", () => carregarContextoDoAssistente.mockRejectedValue(new Error("Failed to fetch"))],
  ])("still answers how to use the Ledgr when %s", async (_, preparar) => {
    preparar();
    abrir();
    expect(await screen.findByRole("log", { name: "Conversa com o Ledgr" })).toHaveTextContent(
      "Não consegui ler a última conciliação agora",
    );
  });

  it("sends an expired session to the login", async () => {
    carregarContextoDoAssistente.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou." });
    abrir();
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
  });

  it("troca de empresa: relê o contexto e esquece a conversa da anterior", async () => {
    const empresaA = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", razaoSocial: "Empresa A", nome: "Empresa A", cnpj: "" };
    const empresaB = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", razaoSocial: "Empresa B", nome: "Empresa B", cnpj: "" };
    const contextoB: Resultado<Contexto> = {
      ok: true,
      dados: { ...COM_CONCILIACAO.dados, mes: "outubro", Mes: "Outubro", caminho: "/conciliacoes/c" },
    };
    carregarContextoDoAssistente.mockResolvedValue(COM_CONCILIACAO);
    const user = userEvent.setup();
    const painel = (empresa: typeof empresaA) => (
      <ProvedorDaEmpresa ativa={empresa} empresas={[empresaA, empresaB]}>
        <PainelAssistente id="painel" onFechar={vi.fn()} />
      </ProvedorDaEmpresa>
    );
    const { rerender } = render(painel(empresaA));

    expect(await screen.findByRole("log", { name: "Conversa com o Ledgr" })).toHaveTextContent("Setembro está 100,0% conciliado");
    await user.click(screen.getByRole("button", { name: "O que falta para fechar?" }));
    expect(await screen.findByRole("log", { name: "Conversa com o Ledgr" })).toHaveTextContent("O que falta para fechar?");

    carregarContextoDoAssistente.mockResolvedValue(contextoB);
    rerender(painel(empresaB));

    const conversaB = await screen.findByRole("log", { name: "Conversa com o Ledgr" });
    expect(conversaB).toHaveTextContent("Outubro está 100,0% conciliado");
    expect(conversaB).not.toHaveTextContent("O que falta para fechar?");
    expect(conversaB).not.toHaveTextContent("Setembro");
    // a abertura, a pergunta sobre o mês e a troca de empresa
    expect(carregarContextoDoAssistente.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("ignora a leitura da empresa anterior se ela chega depois da troca", async () => {
    const empresaA = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", razaoSocial: "Empresa A", nome: "Empresa A", cnpj: "" };
    const empresaB = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", razaoSocial: "Empresa B", nome: "Empresa B", cnpj: "" };
    let responderA: (valor: Resultado<Contexto>) => void = () => {};
    const contextoB: Resultado<Contexto> = {
      ok: true,
      dados: { ...COM_CONCILIACAO.dados, mes: "outubro", Mes: "Outubro" },
    };
    carregarContextoDoAssistente
      .mockImplementationOnce(() => new Promise((ok) => (responderA = ok)))
      .mockResolvedValueOnce(contextoB);
    const painel = (empresa: typeof empresaA) => (
      <ProvedorDaEmpresa ativa={empresa} empresas={[empresaA, empresaB]}>
        <PainelAssistente id="painel" onFechar={vi.fn()} />
      </ProvedorDaEmpresa>
    );
    const { rerender } = render(painel(empresaA));
    expect(screen.getByText("Lendo a última conciliação…")).toBeInTheDocument();

    rerender(painel(empresaB));
    expect(await screen.findByRole("log", { name: "Conversa com o Ledgr" })).toHaveTextContent("Outubro está 100,0% conciliado");

    await act(async () => responderA(COM_CONCILIACAO));
    expect(screen.getByRole("log", { name: "Conversa com o Ledgr" })).toHaveTextContent("Outubro está 100,0% conciliado");
    expect(screen.getByRole("log", { name: "Conversa com o Ledgr" })).not.toHaveTextContent("Setembro");
  });

  it("closes on Escape and on its close button", async () => {
    carregarContextoDoAssistente.mockResolvedValue(COM_CONCILIACAO);
    const onFechar = vi.fn();
    const user = userEvent.setup();
    abrir(onFechar);

    await screen.findByRole("log", { name: "Conversa com o Ledgr" });
    await user.keyboard("{Escape}");
    expect(onFechar).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Fechar conversa" }));
    expect(onFechar).toHaveBeenCalledTimes(2);
  });
});
