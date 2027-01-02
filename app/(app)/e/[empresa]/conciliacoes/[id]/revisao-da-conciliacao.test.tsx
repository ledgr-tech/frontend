import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LinhaComparacao } from "@/lib/mock-data";
import type { ParaRever, Revisao, SaldoDaRevisao } from "./revisao";
import { RevisaoDaConciliacao } from "./revisao-da-conciliacao";

const VAZIA: Revisao = {
  divergencias: 1, justificadas: 0, valorJustificado: 0, motivoRepetido: null, aceitas: 0, aguardando: 0, paraRever: [], saldo: null,
};

function montar(revisao: Partial<Revisao>) {
  const onRever = vi.fn();
  render(
    <RevisaoDaConciliacao
      revisao={{ ...VAZIA, ...revisao }}
      conciliacao={{ id: "banco", extratoSistemaId: "sistema" }}
      endereco={new URLSearchParams("status=revisao")}
      mes="2026-09"
      onRever={onRever}
    />,
  );
  return { onRever, bloco: screen.getByRole("region") };
}

function paraRever(n: number, parcial: Partial<ParaRever> = {}): ParaRever {
  const linha: LinhaComparacao = {
    id: `l${n}`, descricao: `Linha ${n}`, data: "12/09", valorBanco: -2900, valorSistema: null, status: "sem_correspondencia",
    explicacao: null, historico: [],
    decisao: { tipo: "justificada", texto: "ok", autor: "Ana", em: "2026-10-01T12:00:00Z", rodada: 1 },
  };
  return { linha, duplicidade: false, motivoVago: true, ...parcial };
}

describe("RevisaoDaConciliacao", () => {
  it("resume o que foi decidido, sem as contagens zeradas", () => {
    const { bloco } = montar({
      justificadas: 18, valorJustificado: 4320, motivoRepetido: { texto: "tarifa bancária", linhas: 14 }, aceitas: 2, aguardando: 3,
    });
    expect(bloco).toHaveAccessibleName("Tudo decidido. Confira antes de seguir para o fechamento.");
    expect(bloco).toHaveTextContent("18 justificadas R$ 4.320,00");
    expect(bloco).toHaveTextContent("“tarifa bancária” em 14 linhas");
    expect(bloco).toHaveTextContent("2 linhas com valor do banco aceito");
    expect(bloco).toHaveTextContent("3 aguardam aprovação");
    expect(screen.getByRole("link", { name: "Ir para o fechamento" })).toHaveAttribute("href", "/fechamentos?mes=2026-09");
    expect(screen.queryByRole("button", { name: /confirmar/i })).not.toBeInTheDocument();
  });

  it("no singular, e sem dizer o que é zero", () => {
    expect(montar({ justificadas: 1, valorJustificado: 12 }).bloco).toHaveTextContent("1 justificada R$ 12,00");
    expect(screen.queryByText(/valor do banco aceito|aprovação|Vale olhar/)).not.toBeInTheDocument();
  });

  it("uma aceita e uma aguardando, no singular", () => {
    const { bloco } = montar({ aceitas: 1, aguardando: 1 });
    expect(bloco).toHaveTextContent("1 linha com valor do banco aceito");
    expect(bloco).toHaveTextContent("1 aguarda aprovação");
  });

  it("sem divergência, diz isso e não oferece rever", () => {
    const { bloco } = montar({ divergencias: 0, saldo: { tipo: "batem" } });
    expect(bloco).toHaveAccessibleName("Nenhuma divergência para decidir.");
    expect(bloco).toHaveTextContent("Saldos finais batem");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir para o fechamento" })).toBeInTheDocument();
  });

  it.each<[SaldoDaRevisao, string]>([
    [{ tipo: "batem" }, "Saldos finais batem"],
    [{ tipo: "explicada", diferenca: -1200 }, "Saldos finais Diferença de R$ 12,00, explicada pelas divergências"],
    [{ tipo: "sem_julgar", diferenca: -1200 }, "Saldos finais Diferença de R$ 12,00"],
    [{ tipo: "com_sobra", diferenca: -15000, sobra: -13800, deAntes: true }, "Saldos finais Diferença de R$ 150,00 R$ 138,00 já vinham de antes do período"],
    [
      { tipo: "com_sobra", diferenca: 15000, sobra: 13800, deAntes: false },
      "Saldos finais Diferença de R$ 150,00 R$ 138,00 não vêm das linhas desta conciliação",
    ],
    [{ tipo: "datas_diferentes" }, "Saldos em datas diferentes"],
    [{ tipo: "sem_saldo" }, "Saldo não informado no arquivo"],
  ])("saldo %j", (saldo, texto) => {
    expect(montar({ saldo }).bloco).toHaveTextContent(texto);
  });

  it("sem julgar, não diz que está explicada nem que vinha de antes", () => {
    expect(montar({ saldo: { tipo: "sem_julgar", diferenca: 1200 } }).bloco).not.toHaveTextContent(/explicada|vinham|não vêm/);
  });

  it("sem o dado do backend, não fala de saldo", () => {
    expect(montar({ saldo: null }).bloco).not.toHaveTextContent(/saldo/i);
  });

  it("lista o que vale olhar de novo, e cada item leva ao detalhe da linha", () => {
    montar({
      paraRever: [paraRever(1), paraRever(2, { duplicidade: true, motivoVago: false }), paraRever(3, { duplicidade: true })],
    });
    const itens = within(screen.getByRole("list", { name: "Vale olhar de novo" })).getAllByRole("listitem");
    expect(itens[0]).toHaveTextContent("12/09 · R$ 2.900,00 · “ok”");
    expect(itens[0]).toHaveTextContent("motivo pouco claro");
    expect(itens[0]).not.toHaveTextContent("duplicidade");
    expect(itens[1]).toHaveTextContent("possível duplicidade justificada");
    expect(itens[1]).not.toHaveTextContent("motivo pouco claro");
    expect(itens[2]).toHaveTextContent("possível duplicidade justificada, motivo pouco claro");
    expect(within(itens[0]).getByRole("link")).toHaveAttribute("href", "/conciliacoes/banco/l1?sistema=sistema&status=revisao");
  });

  it("motivo comprido aparece cortado: o texto inteiro está no detalhe da linha", () => {
    const texto = "Pagamento em duas parcelas ".repeat(20).trim();
    const item = paraRever(1);
    const { bloco } = montar({
      motivoRepetido: { texto, linhas: 14 },
      paraRever: [{ ...item, linha: { ...item.linha, decisao: { ...item.linha.decisao!, texto } } }],
    });
    expect(bloco).not.toHaveTextContent(texto);
    expect(bloco).toHaveTextContent(/“Pagamento em duas parcelas .{40,80}…” em 14 linhas/);
    expect(within(screen.getByRole("list", { name: "Vale olhar de novo" })).getByRole("link")).toHaveAccessibleName(/…”$/);
  });

  it("mostra até cinco e diz quantas ficaram", () => {
    montar({ paraRever: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => paraRever(n)) });
    expect(screen.getAllByText("motivo pouco claro")).toHaveLength(5);
    expect(screen.getByText("e mais 3")).toBeInTheDocument();
  });

  it("com cinco, não há resto", () => {
    montar({ paraRever: [1, 2, 3, 4, 5].map((n) => paraRever(n)) });
    expect(screen.getAllByText("motivo pouco claro")).toHaveLength(5);
    expect(screen.queryByText(/^e mais/)).not.toBeInTheDocument();
  });

  it.each([
    ["justificadas", { justificadas: 1, aceitas: 1, aguardando: 1 }, "Rever as justificadas"],
    ["aguardando", { aguardando: 2, aceitas: 1 }, "Rever as que aguardam"],
    ["aceitas", { aceitas: 2 }, "Rever os valores aceitos"],
  ] as const)("o botão de rever abre o filtro %s", async (filtro, contagens, rotulo) => {
    const { onRever } = montar(contagens);
    await userEvent.setup().click(screen.getByRole("button", { name: rotulo }));
    expect(onRever).toHaveBeenCalledWith(filtro);
  });
});
