import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Children, isValidElement } from "react";
import { ErroBackend } from "@/lib/backend";
import AdminPage from "./page";
import EstadosPage from "./estados/page";
import PagamentosPage from "./pagamentos/page";
import CancelamentosPage from "./cancelamentos/page";
import PromocoesPage from "./promocoes/page";
import VencimentosPage from "./vencimentos/page";
import ContaPage from "./[conta]/page";
import PagamentosDaContaPage from "./[conta]/pagamentos/page";
import { buscarContas } from "./acoes";
import { COOKIE_DA_BUSCA } from "./situacao";

const { chamarBackend, lerCookie, redirecionar, naoEncontrado, reler } = vi.hoisted(() => ({
  chamarBackend: vi.fn(), lerCookie: vi.fn(), redirecionar: vi.fn(), naoEncontrado: vi.fn(), reler: vi.fn(),
}));
vi.mock("@/lib/backend", async (original) => ({
  ...(await original<typeof import("@/lib/backend")>()),
  chamarBackend,
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: lerCookie }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: reler }),
  useParams: () => ({}),
  redirect: (destino: string) => {
    redirecionar(destino);
    throw new Error("NEXT_REDIRECT");
  },
  notFound: () => {
    naoEncontrado();
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const ID = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const PAGINAS = [
  { nome: "/admin", abrir: () => AdminPage({ searchParams: Promise.resolve({}) }) },
  { nome: "/admin/estados", abrir: () => EstadosPage() },
  { nome: "/admin/pagamentos", abrir: () => PagamentosPage({ searchParams: Promise.resolve({}) }) },
  { nome: "/admin/cancelamentos", abrir: () => CancelamentosPage({ searchParams: Promise.resolve({}) }) },
  { nome: "/admin/promocoes", abrir: () => PromocoesPage({ searchParams: Promise.resolve({}) }) },
  { nome: "/admin/vencimentos", abrir: () => VencimentosPage({ searchParams: Promise.resolve({}) }) },
  { nome: "/admin/[conta]", abrir: () => ContaPage({ params: Promise.resolve({ conta: ID }) }) },
  { nome: "/admin/[conta]/pagamentos", abrir: () => PagamentosDaContaPage({ params: Promise.resolve({ conta: ID }), searchParams: Promise.resolve({}) }) },
];

beforeEach(() => {
  chamarBackend.mockReset();
  lerCookie.mockReset();
  redirecionar.mockReset();
  naoEncontrado.mockReset();
  reler.mockReset();
});

describe("acesso às páginas do painel", () => {
  it("avisa quando o backend ainda não tem promoções", async () => {
    chamarBackend.mockRejectedValueOnce(new ErroBackend(404, "Not Found"));
    const pagina = await PromocoesPage({ searchParams: Promise.resolve({}) });
    expect(JSON.stringify(pagina)).toContain("As promoções ainda não estão disponíveis");
  });

  it.each(PAGINAS)("$nome responde 404 ao 403 do backend", async ({ abrir }) => {
    chamarBackend.mockRejectedValue(new ErroBackend(403, "Acesso restrito à equipe do Ledgr."));
    await expect(abrir()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(chamarBackend).toHaveBeenCalled();
    expect(naoEncontrado).toHaveBeenCalledExactlyOnceWith();
    expect(redirecionar).not.toHaveBeenCalled();
  });

  it.each(PAGINAS)("$nome pede login ao 401 do backend", async ({ abrir }) => {
    chamarBackend.mockRejectedValue(new ErroBackend(401, "Sessão expirada."));
    await expect(abrir()).rejects.toThrow("NEXT_REDIRECT");
    expect(chamarBackend).toHaveBeenCalled();
    expect(redirecionar).toHaveBeenCalledExactlyOnceWith("/login");
    expect(naoEncontrado).not.toHaveBeenCalled();
  });
});

describe("quando o painel não carrega", () => {
  it.each(PAGINAS)("$nome diz o que falhou e tenta de novo, sem fingir uma lista vazia", async ({ abrir }) => {
    chamarBackend.mockRejectedValue(new ErroBackend(503, "detalhe interno"));
    render(await abrir());
    const falha = await screen.findByRole("alert");
    expect(within(falha).getByRole("heading", { name: /^Não foi possível carregar / })).toBeInTheDocument();
    expect(falha).not.toHaveTextContent("detalhe interno");
    expect(screen.queryByText(/^(Nenhum|Nada vence)/)).not.toBeInTheDocument();
    await userEvent.click(within(falha).getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(reler).toHaveBeenCalledOnce());
  });

  it("a conta que não carregou ainda tem o caminho de volta à lista", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(503, "detalhe interno"));
    render(await ContaPage({ params: Promise.resolve({ conta: ID }) }));
    expect(screen.getByRole("link", { name: "← Contas" })).toHaveAttribute("href", "/admin");
  });

  it("no pedido recusado (422) mostra o motivo sem Tentar de novo, que repetiria a recusa", async () => {
    render(await PagamentosPage({ searchParams: Promise.resolve({ desde: "2026-12-10", ate: "2026-12-01" }) }));
    expect(screen.getByRole("alert")).toHaveTextContent("A data inicial é depois da final.");
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).not.toBeInTheDocument();
    // o filtro continua na tela para corrigir
    expect(screen.getByRole("button", { name: "Filtrar" })).toBeInTheDocument();
  });
});

describe("página da lista", () => {
  const LISTAS = [
    { nome: "/admin", filtro: { uf: "RS" }, volta: "/admin?uf=RS&pagina=2", abrir: (b: object) => AdminPage({ searchParams: Promise.resolve(b) }) },
    { nome: "/admin/pagamentos", filtro: { status: "falhou" }, volta: "/admin/pagamentos?status=falhou&pagina=2", abrir: (b: object) => PagamentosPage({ searchParams: Promise.resolve(b) }) },
    { nome: "/admin/cancelamentos", filtro: { origem: "cliente" }, volta: "/admin/cancelamentos?origem=cliente&pagina=2", abrir: (b: object) => CancelamentosPage({ searchParams: Promise.resolve(b) }) },
    { nome: "/admin/promocoes", filtro: {}, volta: "/admin/promocoes?pagina=2", abrir: (b: object) => PromocoesPage({ searchParams: Promise.resolve(b) }) },
    { nome: "/admin/vencimentos", filtro: { dias: "30" }, volta: "/admin/vencimentos?dias=30&pagina=2", abrir: (b: object) => VencimentosPage({ searchParams: Promise.resolve(b) }) },
  ];

  it.each(LISTAS)("$nome além do fim vai à última página, com os filtros", async ({ filtro, volta, abrir }) => {
    chamarBackend.mockResolvedValue({ total: 21, limit: 20, offset: 19960, dias: 30, itens: [] });
    await expect(abrir({ ...filtro, pagina: "999" })).rejects.toThrow("NEXT_REDIRECT");
    expect(redirecionar).toHaveBeenCalledExactlyOnceWith(volta);
  });

  it("os pagamentos de uma conta além do fim vão à última página dela", async () => {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (!caminho.includes("/pagamentos")) throw new ErroBackend(503, "Fora do ar.");
      return { total: 21, limit: 20, offset: 19960, itens: [] };
    });
    const abrir = PagamentosDaContaPage({ params: Promise.resolve({ conta: ID }), searchParams: Promise.resolve({ pagina: "999" }) });
    await expect(abrir).rejects.toThrow("NEXT_REDIRECT");
    expect(redirecionar).toHaveBeenCalledExactlyOnceWith(`/admin/${ID}/pagamentos?pagina=2`);
  });

  it.each(LISTAS)("$nome com uma página que não existe abre a primeira", async ({ abrir }) => {
    chamarBackend.mockResolvedValue({ total: 0, limit: 20, offset: 0, dias: 7, itens: [] });
    for (const pagina of ["-1", "1.5"]) render(await abrir({ pagina }));
    for (const [endereco] of chamarBackend.mock.calls) expect(new URL(endereco, "https://ledgr.test").searchParams.get("offset")).toBe("0");
    expect(redirecionar).not.toHaveBeenCalled();
  });
});

describe("busca de contas sem dados pessoais na URL", () => {
  it("usa o cookie no backend e no campo, ignora ?busca= antigo e mantém só filtros na paginação", async () => {
    lerCookie.mockImplementation((nome: string) => nome === COOKIE_DA_BUSCA ? { value: "financeiro@cliente.test" } : undefined);
    chamarBackend.mockResolvedValue({
      total: 21, limit: 20, offset: 0,
      itens: [{ id: ID, razao_social: "Empresa de teste", cnpj: "00000000000000", plano: null, situacao: "teste", teste_termina_em: null, assinatura_ativa: false, inativa: false, criada_em: "2026-11-01T00:00:00Z" }],
    });
    const arvore = await AdminPage({ searchParams: Promise.resolve({ busca: "url-antiga@cliente.test", situacao: "teste", ordem: "teste_termina_em", uf: "RS", com_busca: "1" }) });
    render(arvore);

    expect(lerCookie).toHaveBeenCalledWith(COOKIE_DA_BUSCA);
    const consulta = new URL(chamarBackend.mock.calls[0][0], "https://ledgr.test").searchParams;
    expect(consulta.get("busca")).toBe("financeiro@cliente.test");
    expect(screen.getByRole("searchbox", { name: "Buscar conta" })).toHaveValue("financeiro@cliente.test");
    expect(screen.getByRole("searchbox", { name: "Buscar conta" })).toHaveAttribute("autocomplete", "off");
    expect(screen.getByRole("link", { name: "Próxima" })).toHaveAttribute("href", "/admin?situacao=teste&ordem=teste_termina_em&uf=RS&com_busca=1&pagina=2");
    // a Server Action é a action do formulário; os botões continuam escolhendo a situação.
    const formulario = Children.toArray(arvore.props.children).find((filho) => isValidElement(filho) && filho.type === "form");
    expect(isValidElement<{ action: unknown }>(formulario) && formulario.props.action).toBe(buscarContas);
    expect(screen.getByRole("search")).not.toHaveAttribute("method");
    expect(screen.getByRole("button", { name: "Buscar" })).toHaveAttribute("name", "situacao");
  });

  it("sem cookie, ignora a busca de um link antigo mesmo com o marcador", async () => {
    chamarBackend.mockResolvedValue({ total: 0, limit: 20, offset: 0, itens: [] });
    render(await AdminPage({ searchParams: Promise.resolve({ busca: "url-antiga@cliente.test", pagina: "1", com_busca: "1" }) }));
    const consulta = new URL(chamarBackend.mock.calls[0][0], "https://ledgr.test").searchParams;
    expect(consulta.has("busca")).toBe(false);
    expect(screen.getByRole("searchbox", { name: "Buscar conta" })).toHaveValue("");
  });

  it.each([undefined, "", "0", "true"])("com cookie e sem marcador válido (%s), abre sem a busca guardada", async (com_busca) => {
    lerCookie.mockReturnValue({ value: "financeiro@cliente.test" });
    chamarBackend.mockResolvedValue({
      total: 21, limit: 20, offset: 0,
      itens: [{ id: ID, razao_social: "Empresa de teste", cnpj: "00000000000000", plano: null, situacao: "teste", teste_termina_em: null, assinatura_ativa: false, inativa: false, criada_em: "2026-11-01T00:00:00Z" }],
    });
    render(await AdminPage({ searchParams: Promise.resolve({ uf: "RS", com_busca, busca: "url-antiga@cliente.test" }) }));
    const consulta = new URL(chamarBackend.mock.calls[0][0], "https://ledgr.test").searchParams;
    expect(consulta.has("busca")).toBe(false);
    expect(consulta.get("uf")).toBe("RS");
    expect(screen.getByRole("searchbox", { name: "Buscar conta" })).toHaveValue("");
    expect(screen.getByRole("searchbox", { name: "Buscar conta" })).toHaveAttribute("autocomplete", "off");
    expect(screen.getByRole("link", { name: "Próxima" })).toHaveAttribute("href", "/admin?uf=RS&pagina=2");
  });
});
