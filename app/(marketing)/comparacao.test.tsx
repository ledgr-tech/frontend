import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { JanelaDaConciliacao, type LinhaExtrato } from "./comparacao";

// o painel é o do app (PainelDoExtrato), que pede o roteador; a janela nunca navega
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const PAGAMENTO: LinhaExtrato = {
  data: "04/08",
  desc: "Pagamento fornecedor #1082",
  valorBanco: "R$ 12.640,00",
  valorSistema: "R$ 12.604,00",
  status: "divergente_valor",
  explicacao: "O banco descontou R$ 36,00 de juros por atraso no boleto.",
};
const ALFA: LinhaExtrato = {
  data: "03/08",
  desc: "Recebimento cliente Alfa Comércio",
  valorBanco: "R$ 3.250,00",
  valorSistema: "R$ 3.250,00",
  status: "match_exato",
  explicacao: null,
};
const TARIFA: LinhaExtrato = {
  data: "06/08",
  desc: "Tarifa de manutenção da conta",
  valorBanco: "R$ 45,00",
  valorSistema: null,
  status: "tarifa_bancaria",
  explicacao: "O banco cobrou essa tarifa em 06/08.",
};
const ALUGUEL_BANCO: LinhaExtrato = {
  data: "11/08",
  desc: "Aluguel sede agosto",
  valorBanco: "R$ 9.800,00",
  valorSistema: "R$ 9.800,00",
  status: "divergente_data",
  explicacao: "Mesmo valor, datas diferentes.",
};
const ALUGUEL_SISTEMA: LinhaExtrato = { ...ALUGUEL_BANCO, data: "12/08" };

const SALDO = { inicial: 52380.47, final: 61904.12, data: "2026-08-31" };
const SALDO_SISTEMA = { inicial: 52380.47, final: 61985.07, data: "2026-08-31" };

function montar() {
  render(
    <JanelaDaConciliacao
      banco={[TARIFA, PAGAMENTO, ALUGUEL_BANCO, ALFA]}
      sistema={[PAGAMENTO, ALUGUEL_SISTEMA, ALFA]}
      saldo={SALDO}
      saldoSistema={SALDO_SISTEMA}
      diferencaSaldo={{ valor: -80.95, motivo: null }}
      destaque="Pagamento fornecedor #1082"
    />,
  );
}

const painel = () => within(screen.getByRole("complementary", { name: "Detalhe da linha" }));
const linha = (desc: string) =>
  [...document.querySelectorAll<HTMLElement>("tbody tr")].find((tr) => tr.textContent?.includes(desc))!;
const descricoes = () => [...document.querySelectorAll("tbody tr")].map((tr) => tr.querySelector("td.celula-descricao")!.textContent);

describe("JanelaDaConciliacao", () => {
  it("draws the app's comparison in a Mac window: the filters, the two sheets with Conferida and the panel", () => {
    montar();
    expect(document.querySelectorAll(".vitrine-barra > span")).toHaveLength(3);
    expect(screen.getByText("Comparação direta · agosto/2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Todos (4)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Só revisão (3)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Justificadas (0)" })).toBeInTheDocument();
    expect(screen.getByText("0 de 3 conferidas")).toBeInTheDocument();
    expect([...document.querySelectorAll("thead tr:last-child th")].map((th) => th.textContent?.replace(/[▲▼↕]/g, ""))).toEqual([
      // a caixa de selecionar todas (#475), sem texto
      "",
      "Data",
      "Descrição",
      "Banco",
      "Status",
      "Data",
      "Descrição",
      "Sistema",
      "Visto",
    ]);
    expect(screen.getByRole("columnheader", { name: "Visto" })).toHaveAttribute("title", "Marque as divergências que você já olhou. As conciliadas não precisam.");
    // ordenada pela data, como a comparação abre
    expect(descricoes()).toEqual(["Recebimento cliente Alfa Comércio", "Pagamento fornecedor #1082", "Tarifa de manutenção da conta", "Aluguel sede agosto"]);
    const banco = screen.getByRole("columnheader", { name: /Extrato do banco/ });
    expect(within(banco).getByText("Saldo inicial")).toBeInTheDocument();
    expect(within(banco).getByText("R$ 52.380,47")).toBeInTheDocument();
    const pe = document.querySelector<HTMLElement>("tfoot[role='rowgroup']")!;
    const celulaBanco = pe.querySelector<HTMLElement>(".folha-banco")!;
    expect(within(celulaBanco).getByText(/Saldo final em 31\/08\/2026/)).toBeInTheDocument();
    expect(within(celulaBanco).getByText("R$ 61.904,12")).toBeInTheDocument();
    expect(painel().queryByText("R$ 61.904,12")).not.toBeInTheDocument();
    // na landing a tabela não vira cartões no celular (rola para o lado, #471): o topo e o pé seguem à vista,
    // então não há a faixa do saldo do app, que repetiria os dois valores
    expect(screen.queryByRole("region", { name: "Saldo do extrato do banco" })).not.toBeInTheDocument();
  });

  it("shows the system balance and the difference of the final balances, as the app does (#474)", () => {
    montar();
    const sistema = screen.getByRole("columnheader", { name: /Extrato do sistema/ });
    expect(within(sistema).getByText("R$ 52.380,47")).toBeInTheDocument();
    const pe = document.querySelector<HTMLElement>("tfoot[role='rowgroup']")!;
    expect(within(pe.querySelector<HTMLElement>(".folha-sistema")!).getByText("R$ 61.985,07")).toBeInTheDocument();
    expect(within(pe).getByText(/Diferença/)).toHaveTextContent("Diferença -R$ 80,95");
  });

  it("selects divergences only, sums them and justifies the selected ones at once (#475, #473)", async () => {
    const user = userEvent.setup();
    montar();
    // a que bateu não tem caixa
    expect(within(linha("Recebimento cliente Alfa Comércio")).queryByRole("checkbox")).not.toBeInTheDocument();
    await user.click(within(linha("Pagamento fornecedor #1082")).getByRole("checkbox"));
    await user.click(within(linha("Tarifa de manutenção da conta")).getByRole("checkbox"));
    // sem o painel ao lado (jsdom não casa com a mídia), a soma vai na faixa
    const faixa = within(screen.getByRole("region", { name: "Linhas selecionadas" }));
    expect(faixa.getByText("2 linhas selecionadas")).toBeInTheDocument();
    expect(faixa.getByText("Falta R$ 81,00 para zerar")).toBeInTheDocument();
    // clicar na caixa não fixa a linha no painel
    expect(linha("Tarifa de manutenção da conta")).not.toHaveAttribute("data-fixo");

    await user.click(faixa.getByRole("button", { name: "Justificar as 2 linhas selecionadas" }));
    await user.type(faixa.getByRole("textbox", { name: "Motivo da justificativa" }), "Acertado com o financeiro");
    await user.click(faixa.getByRole("button", { name: "Justificar" }));
    expect(screen.queryByRole("region", { name: "Linhas selecionadas" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Justificadas (2)" })).toBeInTheDocument();
  });

  it("com tudo justificado, a tabela vazia diz o mesmo que a do app (#734)", async () => {
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("button", { name: "Só revisão (3)" }));
    for (const caixa of within(document.querySelector("tbody")!).getAllByRole("checkbox")) await user.click(caixa);
    const faixa = within(screen.getByRole("region", { name: "Linhas selecionadas" }));
    await user.click(faixa.getByRole("button", { name: "Justificar as 3 linhas selecionadas" }));
    await user.type(faixa.getByRole("textbox", { name: "Motivo da justificativa" }), "Acertado com o financeiro");
    await user.click(faixa.getByRole("button", { name: "Justificar" }));
    expect(screen.getByText("Nada em revisão nesta competência: o que não foi conciliado está justificado.")).toBeInTheDocument();
  });

  it("marks the diverging field, the missing side and the other day as the app does", () => {
    montar();
    expect(within(linha("Pagamento fornecedor #1082")).getByText("R$ 12.604,00")).toHaveClass("marca-diverge");
    expect(within(linha("Tarifa de manutenção da conta")).getByText("sem lançamento no sistema")).toBeInTheDocument();
    expect(within(linha("Aluguel sede agosto")).getByText("12/08")).toHaveClass("marca-diverge");
    expect(within(linha("Recebimento cliente Alfa Comércio")).getByText("Conciliado")).toHaveClass("selo", "selo-ok");
  });

  it("opens with the highlighted line in the panel, follows the pointer and keeps the clicked one", () => {
    montar();
    expect(painel().getByText("Em foco")).toBeInTheDocument();
    expect(painel().getByRole("heading", { name: "Pagamento fornecedor #1082" })).toBeInTheDocument();
    expect(painel().getByText(/juros por atraso/)).toBeInTheDocument();
    expect(painel().getByText("R$ 36,00")).toBeInTheDocument();

    fireEvent.mouseEnter(linha("Aluguel sede agosto"));
    expect(painel().getByRole("heading", { name: "Aluguel sede agosto" })).toBeInTheDocument();

    fireEvent.click(linha("Tarifa de manutenção da conta"));
    expect(painel().getByText("Fixado")).toBeInTheDocument();
    fireEvent.mouseEnter(linha("Recebimento cliente Alfa Comércio"));
    expect(painel().getByRole("heading", { name: "Tarifa de manutenção da conta" })).toBeInTheDocument();
    expect(linha("Tarifa de manutenção da conta")).toHaveAttribute("data-fixo");
  });

  it("counts a checked divergence and takes the color off its line", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Marcar Pagamento fornecedor #1082 como conferida" }));
    expect(screen.getByText("1 de 3 conferidas")).toBeInTheDocument();
    expect(linha("Pagamento fornecedor #1082")).toHaveAttribute("data-tom", "neutro");
    expect(screen.getByRole("button", { name: "Marcar Pagamento fornecedor #1082 como conferida" })).toHaveAttribute("aria-pressed", "true");
  });

  it("justifies the line in the panel, which leaves the review for Justificadas", async () => {
    const usuario = userEvent.setup();
    montar();
    await usuario.click(painel().getByRole("button", { name: "Justificar" }));
    await usuario.type(painel().getByLabelText("Justificativa"), "Juros do boleto pago com atraso.");
    await usuario.click(painel().getByRole("button", { name: "Justificar" }));

    expect(within(linha("Pagamento fornecedor #1082")).getByText("Justificada")).toBeInTheDocument();
    expect(painel().getByText(/^Justificada por você em/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Só revisão (2)" })).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Justificadas (1)" }));
    expect(descricoes()).toEqual(["Pagamento fornecedor #1082"]);
  });

  it("filters the review, sorts by a column and switches the density", async () => {
    const usuario = userEvent.setup();
    montar();
    await usuario.click(screen.getByRole("button", { name: "Só revisão (3)" }));
    expect(descricoes()).not.toContain("Recebimento cliente Alfa Comércio");

    await usuario.click(screen.getByRole("button", { name: "Todos (4)" }));
    await usuario.click(screen.getByRole("button", { name: /^Banco/ }));
    expect(descricoes()[0]).toBe("Tarifa de manutenção da conta");
    await usuario.click(screen.getByRole("button", { name: /^Banco/ }));
    expect(descricoes()[0]).toBe("Pagamento fornecedor #1082");

    await usuario.click(screen.getByRole("button", { name: "Compacta" }));
    expect(document.querySelector(".janela-conciliacao")).toHaveAttribute("data-densidade", "compacta");
  });

  it("opens on the review on a phone, where the table turns into cards, until a filter is chosen", async () => {
    const usuario = userEvent.setup();
    const original = window.matchMedia;
    window.matchMedia = ((consulta: string) =>
      ({ matches: consulta === "(max-width: 680px)", addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList) as typeof window.matchMedia;
    try {
      montar();
      expect(screen.getByRole("button", { name: "Só revisão (3)" })).toHaveAttribute("aria-pressed", "true");
      expect(descricoes()).not.toContain("Recebimento cliente Alfa Comércio");
      await usuario.click(screen.getByRole("button", { name: "Todos (4)" }));
      expect(descricoes()).toContain("Recebimento cliente Alfa Comércio");
    } finally {
      window.matchMedia = original;
    }
  });
});
