import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Resultado } from "../../(app)/e/[empresa]/conciliacoes/acoes";
import type { PedidoDeConexao } from "../../(app)/e/[empresa]/conexoes-mcp/acoes";
import { Consentimento } from "./consentimento";

const carregarPedidoDeConexao = vi.fn<(pedido: string) => Promise<Resultado<PedidoDeConexao>>>();
const autorizarConexao = vi.fn<typeof import("../../(app)/e/[empresa]/conexoes-mcp/acoes").autorizarConexao>();
const recusarConexao = vi.fn<(pedido: string) => Promise<Resultado<{ destino: string }>>>();
vi.mock("../../(app)/e/[empresa]/conexoes-mcp/acoes", () => ({
  carregarPedidoDeConexao: (pedido: string) => carregarPedidoDeConexao(pedido),
  autorizarConexao: (pedido: string, empresas: string[]) => autorizarConexao(pedido, empresas),
  recusarConexao: (pedido: string) => recusarConexao(pedido),
}));

const TELHA = { id: "e-telha", razaoSocial: "Telha Certa Ltda", cnpj: "11222333000181" };
const OBRA = { id: "e-obra", razaoSocial: "Obra Firme Ltda", cnpj: "11444777000161" };

function pedido(extra: Partial<PedidoDeConexao> = {}): PedidoDeConexao {
  return {
    cliente: "Claude",
    origem: { host: "claude.ai", loopback: false },
    descricaoEscopo: "Ler o status das conciliações, as divergências por mês e os fechamentos de uma empresa.",
    expiraEm: "2026-10-23T13:10:00Z",
    empresas: [TELHA, OBRA],
    ...extra,
  };
}

const assign = vi.fn();
const localOriginal = window.location;

beforeEach(() => {
  carregarPedidoDeConexao.mockReset();
  autorizarConexao.mockReset();
  recusarConexao.mockReset();
  assign.mockReset();
  carregarPedidoDeConexao.mockResolvedValue({ ok: true, dados: pedido() });
  Object.defineProperty(window, "location", { configurable: true, value: { ...localOriginal, assign } });
});

afterEach(() => {
  Object.defineProperty(window, "location", { configurable: true, value: localOriginal });
});

function abrir(props: Partial<Parameters<typeof Consentimento>[0]> = {}) {
  render(<Consentimento pedido="Xy_9" email="ana@telhacerta.com.br" podeAutorizar {...props} />);
}

describe("Consentimento", () => {
  it("diz quem pede, de onde, o que poderá ler e com qual conta", async () => {
    abrir();

    expect(await screen.findByRole("heading", { level: 1, name: "Conectar Claude ao Ledgr." })).toBeInTheDocument();
    expect(screen.getByText("Pedido de conexão · só leitura")).toBeInTheDocument();
    expect(screen.getByText("claude.ai")).toBeInTheDocument();
    expect(screen.getByText(/Você está no Ledgr como ana@telhacerta.com.br/)).toBeInTheDocument();
    expect(screen.getByText(/Ler o status das conciliações/)).toBeInTheDocument();
    expect(screen.getByText(/não muda nada no Ledgr/)).toBeInTheDocument();
    // as duas listas resumem a Política (#361): o que a IA lê e o que nunca recebe
    const le = screen.getByRole("list", { name: "Claude lê" });
    expect(within(le).getByText(/Todos os lançamentos do mês, inclusive os conciliados/)).toBeInTheDocument();
    expect(within(le).getByText(/as entradas, as saídas e o saldo final/)).toBeInTheDocument();
    expect(within(le).getByText(/nome de exibição/)).toBeInTheDocument();
    expect(within(le).getByText(/A razão social e o CNPJ das empresas escolhidas/)).toBeInTheDocument();
    const nunca = screen.getByRole("list", { name: "Claude nunca recebe" });
    expect(within(nunca).getAllByRole("listitem")).toHaveLength(5);
    expect(within(nunca).getByText("O nome de quem usa o Ledgr")).toBeInTheDocument();
    expect(within(nunca).getByText("A cidade e o estado do escritório")).toBeInTheDocument();
    const decisao = screen.getByRole("region", { name: "Sua decisão" });
    expect(within(decisao).getByText(/vale até/i)).toBeInTheDocument();
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    expect(carregarPedidoDeConexao).toHaveBeenCalledWith("Xy_9");
  });

  it("com a conta inativa, autorizar e recusar ficam desligados e o texto é o da conta (#594)", async () => {
    abrir({ contaInativa: true });

    expect(await screen.findByRole("button", { name: /Autorizar a leitura/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Recusar" })).toBeDisabled();
    expect(screen.getByText("Conta inativa: você pode consultar e exportar, mas não fazer alterações.")).toBeInTheDocument();
  });

  it("diz que o lido vai para a conta da IA e abre a Política em outra aba, sem perder o pedido (#361)", async () => {
    abrir();

    expect(await screen.findByText(/passa para a conta que você usa em Claude/)).toBeInTheDocument();
    // o rodapé da moldura já leva à Política inteira; este leva à seção da conexão
    const politica = screen
      .getAllByRole("link", { name: "Política de privacidade" })
      .find((link) => link.getAttribute("href") === "/privacidade#conexao-ia");
    expect(politica).toHaveAttribute("target", "_blank");
  });

  it("leva ao passo a passo da Central em outra aba (#362)", async () => {
    abrir();

    const passoAPasso = await screen.findByRole("link", { name: "passo a passo na Central de ajuda" });
    expect(passoAPasso).toHaveAttribute("href", "/ajuda/conectar-ia#passo-a-passo");
    expect(passoAPasso).toHaveAttribute("target", "_blank");
  });

  it("avisa quando o pedido vem de um programa do próprio computador", async () => {
    carregarPedidoDeConexao.mockResolvedValue({ ok: true, dados: pedido({ origem: { host: "127.0.0.1", loopback: true } }) });
    abrir();

    expect(await screen.findByRole("note")).toHaveTextContent("programa no seu próprio computador");
    // e não promete que o lido vai para a conta do nome que o programa deu a si mesmo
    expect(screen.getByText(/passa para o programa que pediu e para a IA que ele usa/)).toBeInTheDocument();
    expect(screen.queryByText(/passa para a sua conta do/)).not.toBeInTheDocument();
    // nem dá às listas o nome que ele se deu
    expect(screen.getByRole("list", { name: "O programa lê" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "O programa nunca recebe" })).toBeInTheDocument();
  });

  it("com várias empresas, a ativa vem marcada, dá para marcar mais e manda todas as marcadas", async () => {
    autorizarConexao.mockResolvedValue({ ok: true, dados: { destino: "https://claude.ai/api/mcp/auth_callback?code=c" } });
    const user = userEvent.setup();
    abrir({ empresaAtiva: OBRA.id });

    expect(await screen.findByRole("checkbox", { name: /Obra Firme Ltda/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Telha Certa Ltda/ })).not.toBeChecked();
    expect(screen.getByText("Para perguntar sobre uma empresa, é só citá-la na conversa.")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: /Telha Certa Ltda/ }));
    await user.click(screen.getByRole("button", { name: "Autorizar a leitura" }));

    expect(autorizarConexao).toHaveBeenCalledWith("Xy_9", [OBRA.id, TELHA.id]);
    expect(assign).toHaveBeenCalledWith("https://claude.ai/api/mcp/auth_callback?code=c");
  });

  it("sem a empresa ativa no pedido, marca a primeira, como o app ao entrar", async () => {
    abrir({ empresaAtiva: "de-outra-conta" });

    expect(await screen.findByRole("checkbox", { name: /Telha Certa Ltda/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Obra Firme Ltda/ })).not.toBeChecked();
  });

  it("sem nenhuma marcada, não deixa autorizar e diz por quê", async () => {
    const user = userEvent.setup();
    abrir();

    await user.click(await screen.findByRole("checkbox", { name: /Telha Certa Ltda/ }));

    const autorizar = screen.getByRole("button", { name: "Autorizar a leitura" });
    expect(autorizar).toBeDisabled();
    expect(autorizar).toHaveAccessibleDescription("Marque pelo menos uma empresa para autorizar.");
    // o botão desligado sai do Tab: o motivo também é anunciado e descreve o grupo das caixas
    expect(screen.getByRole("status")).toHaveTextContent("Marque pelo menos uma empresa para autorizar.");
    expect(screen.getByRole("group", { name: "Quais empresas?" })).toHaveAccessibleDescription("Marque pelo menos uma empresa para autorizar.");
    await user.click(autorizar);
    expect(autorizarConexao).not.toHaveBeenCalled();
    // recusar continua livre
    expect(screen.getByRole("button", { name: "Recusar" })).toBeEnabled();
  });

  it("com uma empresa só, não há o que marcar: mostra o nome dela e autoriza com ela", async () => {
    autorizarConexao.mockResolvedValue({ ok: true, dados: { destino: "https://claude.ai/cb?code=c" } });
    carregarPedidoDeConexao.mockResolvedValue({ ok: true, dados: pedido({ empresas: [TELHA] }) });
    const user = userEvent.setup();
    abrir();

    expect(await screen.findByText("Telha Certa Ltda")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/é só citá-la na conversa/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Autorizar a leitura" }));
    expect(autorizarConexao).toHaveBeenCalledWith("Xy_9", [TELHA.id]);
  });

  it("recusar volta ao cliente com a recusa", async () => {
    recusarConexao.mockResolvedValue({ ok: true, dados: { destino: "https://claude.ai/cb?error=access_denied" } });
    const user = userEvent.setup();
    abrir();

    await user.click(await screen.findByRole("button", { name: "Recusar" }));

    expect(recusarConexao).toHaveBeenCalledWith("Xy_9");
    expect(assign).toHaveBeenCalledWith("https://claude.ai/cb?error=access_denied");
  });

  it("o analista só recusa, e vê quem pode autorizar", async () => {
    abrir({ podeAutorizar: false });

    expect(await screen.findByRole("button", { name: "Recusar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Autorizar a leitura" })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("Só o admin ou o gestor do escritório autorizam");
  });

  it("o pedido vencido no meio (404) troca a tela pela de pedido indisponível", async () => {
    autorizarConexao.mockResolvedValue({ ok: false, status: 404, erro: "Este pedido de conexão não vale mais." });
    carregarPedidoDeConexao.mockResolvedValue({ ok: true, dados: pedido({ empresas: [TELHA] }) });
    const user = userEvent.setup();
    abrir();

    await user.click(await screen.findByRole("button", { name: "Autorizar a leitura" }));

    expect(await screen.findByRole("heading", { name: "Pedido indisponível." })).toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
    expect(document.querySelector('img[src*="mascote-relogio"]')).not.toBeNull();
  });

  it("a conexão desligada (503) ao abrir não mostra o relógio de pedido vencido", async () => {
    carregarPedidoDeConexao.mockResolvedValue({ ok: false, status: 503, erro: "A conexão com assistentes de IA está indisponível." });
    abrir();

    expect(await screen.findByRole("heading", { name: "Pedido indisponível." })).toBeInTheDocument();
    expect(document.querySelector('img[src*="mascote-relogio"]')).toBeNull();
  });

  it("o limite de conexões (409) fica na tela, com os botões de volta", async () => {
    autorizarConexao.mockResolvedValue({ ok: false, status: 409, erro: "Sua conta já tem 10 conexões ativas." });
    carregarPedidoDeConexao.mockResolvedValue({ ok: true, dados: pedido({ empresas: [TELHA] }) });
    const user = userEvent.setup();
    abrir();

    await user.click(await screen.findByRole("button", { name: "Autorizar a leitura" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("10 conexões ativas");
    expect(screen.getByRole("button", { name: "Autorizar a leitura" })).toBeEnabled();
  });

  it("a marca d'água do mascote fica escondida do leitor de tela", async () => {
    const { container } = render(<Consentimento pedido="Xy_9" email="ana@telhacerta.com.br" podeAutorizar />);
    await screen.findByRole("region", { name: "Sua decisão" });

    const marca = container.querySelector(".consent-marca");
    expect(marca).toHaveAttribute("aria-hidden", "true");
    expect(marca!.querySelector("img")).toHaveAttribute("alt", "");
  });

  it("sem pedido no endereço, nem chama o servidor", () => {
    abrir({ pedido: null });

    expect(screen.getByRole("heading", { name: "Pedido indisponível." })).toBeInTheDocument();
    expect(carregarPedidoDeConexao).not.toHaveBeenCalled();
    expect(document.querySelector('img[src*="mascote-relogio"]')).toBeNull();
  });
});

it.each(["pedido", "aprovação"])("mantém a recusa disponível quando o plano bloqueia na etapa de %s", async (etapa) => {
  const user = userEvent.setup();
  carregarPedidoDeConexao.mockResolvedValue({ ok: true, dados: pedido({ mcpLiberado: etapa !== "pedido" }) });
  autorizarConexao.mockResolvedValue({ ok: false, status: 402, codigo: "plano_sem_mcp", erro: "Plano alterado" });
  recusarConexao.mockResolvedValue({ ok: true, dados: { destino: "https://claude.ai/" } });
  abrir();
  const autorizar = await screen.findByRole("button", { name: /Autorizar a leitura/ });
  if (etapa === "aprovação") await user.click(autorizar);
  expect(autorizar).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent("O plano da conta não inclui");
  expect(screen.getByRole("link", { name: "Ver planos" })).toHaveAttribute("href", "/assinatura");
  await user.click(screen.getByRole("button", { name: "Recusar" }));
  expect(recusarConexao).toHaveBeenCalledWith("Xy_9");
});
