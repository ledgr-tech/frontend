import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import ContaPage from "./page";

const { chamarBackend } = vi.hoisted(() => ({ chamarBackend: vi.fn() }));
vi.mock("@/lib/backend", async (original) => ({
  ...(await original<typeof import("@/lib/backend")>()),
  chamarBackend,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), notFound: vi.fn(), redirect: vi.fn() }));

const ID = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const CONTA = {
  id: ID, razao_social: "Empresa de teste", cnpj: "11222333000181", plano: "Padrão", piloto: false, situacao: "ativo",
  teste_termina_em: null, assinatura_ativa: true, inativa: false, criada_em: "2026-11-01T12:00:00Z", cidade: "Porto Alegre", uf: "RS",
  admin: { nome: "Ana", email: "ana@cliente.test" }, inativacao: null, ultimo_login_em: null,
  uso: {
    empresas: 2, usuarios_ativos: 3, convites_pendentes: 1, conciliacoes_total: 1200,
    extratos_do_banco_por_mes: [{ mes: "2026-12", extratos_do_banco: 4 }],
    chaves_api_ativas: 1, conexoes_mcp_ativas: 0, links_publicos_ativos: 2,
  },
  eventos: [],
};
const ASSINATURA = {
  status: "active", plano: "Padrão", periodo: "anual", periodo_atual_fim: "2027-12-01T12:00:00Z", cancelar_no_fim_do_periodo: false,
  cancelada_em: null, motivo_cancelamento: null, origem_cancelamento: null,
};
const PAGAMENTO = {
  id: "g1", valor_centavos: 305000, moeda: "brl", status: "paga", periodo_inicio: null, periodo_fim: null, ocorrido_em: "2026-12-01T12:00:00Z",
};

async function abrir(extra: object = {}) {
  chamarBackend.mockResolvedValue({ ...CONTA, ...extra });
  render(await ContaPage({ params: Promise.resolve({ conta: ID }) }));
}
const cartao = (nome: string) => within(screen.getByRole("region", { name: nome }));

beforeEach(() => chamarBackend.mockReset());

describe("ContaPage", () => {
  it("sem assinatura, mostra o uso e a conta, e não oferece cancelar o que não existe", async () => {
    await abrir();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Empresa de teste Ativa");
    expect(screen.getByText("+1 convite")).toBeInTheDocument();
    expect(cartao("Extratos do banco conciliados").getByRole("row", { name: "Dezembro de 2026 4" })).toBeInTheDocument();
    expect(cartao("Conta").getByText("Ana · ana@cliente.test")).toBeInTheDocument();
    expect(cartao("Conta").getByText("Nenhum evento ainda.")).toBeInTheDocument();
    expect(cartao("Assinatura").getByText("A conta nunca assinou pela Stripe.")).toBeInTheDocument();
    expect(cartao("Pagamentos recentes").getByText("Nenhum pagamento.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /cancelar assinatura/i })).not.toBeInTheDocument();
  });

  it("com assinatura ativa, diz quando renova, os cupons e os pagamentos", async () => {
    await abrir({
      assinatura: ASSINATURA,
      pagamentos: Array.from({ length: 12 }, (_, i) => ({ ...PAGAMENTO, id: `g${i}`, status: i ? "paga" : "falhou" })),
      cupons: [{ id: "c1", cupom: "Piloto", desconto: "20%", forma: "codigo", codigo: "PILOTO20", expira_em: "2027-01-31T12:00:00Z", email_enviado: false, usado_em: null, operador: "Bia", em: "2026-12-10T12:00:00Z" }],
    });
    const assinatura = cartao("Assinatura");
    expect(assinatura.getByText("Renova em").nextElementSibling).toHaveTextContent("01/12/2027");
    expect(assinatura.getByText("código PILOTO20 · vale até 31/01/2027 · e-mail não saiu")).toBeInTheDocument();
    const pagamentos = cartao("Pagamentos recentes");
    expect(pagamentos.getAllByText("Paga")).toHaveLength(11);
    expect(pagamentos.getByText("Falhou")).toBeInTheDocument();
    expect(pagamentos.getByRole("link", { name: "Ver todos os pagamentos" })).toHaveAttribute("href", `/admin/${ID}/pagamentos`);
  });

  it("cancelada e inativa, diz até quando vai o acesso, quem cancelou e por que a conta parou", async () => {
    await abrir({
      inativa: true, inativacao: { em: "2026-12-20T12:00:00Z", motivo: "Pedido do cliente" },
      assinatura: { ...ASSINATURA, status: "canceled", cancelada_em: "2026-12-15T12:00:00Z", origem_cancelamento: "falta_de_pagamento", motivo_cancelamento: "Cartão vencido" },
      eventos: [{ tipo: "inativada", em: "2026-12-20T12:00:00Z", motivo: "Pedido do cliente", operador: null, origem: "operador" }],
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Inativa");
    expect(screen.getByRole("status")).toHaveTextContent("Pedido do cliente");
    const assinatura = cartao("Assinatura");
    expect(assinatura.getByText("Acesso até")).toBeInTheDocument();
    expect(assinatura.getByText(/pedido em 15\/12\/2026, por falta de pagamento/)).toHaveTextContent("Cartão vencido");
    expect(cartao("Conta").getByText("Conta inativada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /cancelar assinatura/i })).not.toBeInTheDocument();
  });
});
