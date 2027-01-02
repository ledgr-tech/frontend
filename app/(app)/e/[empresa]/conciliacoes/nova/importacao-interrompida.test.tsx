import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { analisarCsv, type Analise } from "@/lib/csv-extrato";
import type { EscolhaDeColunas } from "@/lib/colunas-do-csv";
import { saltosDeTitulo } from "@/tests/titulos";
import { ImportacaoInterrompida } from "./importacao-interrompida";
import { lerBytes } from "./ler-arquivo";

async function texto(arquivo: File) {
  return new TextDecoder().decode(await lerBytes(arquivo));
}

// O layout do design: débito e crédito separados, vírgula decimal, sem "valor".
const CIGAM = [
  "DT_LANC;HISTORICO;DOC;DEB;CRED;CTA_CONTABIL",
  "04/09/2026;Boleto Aço Norte;00071.4482-9;12.604,00;0,00;2.01.01",
  "05/09/2026;Repasse cartão D+30;4471;0,00;7.912,40;1.01.02",
  "15/09/2026;Folha de setembro;FP-09;38.420,17;0,00;3.01.01",
].join("\n");

type Parada = Extract<Analise, { motivo: "colunas" | "formato" }>;

function analise(csv: string): Parada {
  const resultado = analisarCsv(new TextEncoder().encode(csv));
  if (resultado.pronto || resultado.motivo === "ilegivel") throw new Error("fixture devia parar");
  return resultado;
}

function montar(csv = CIGAM, origem: "banco" | "sistema" = "sistema", lembradas: EscolhaDeColunas | null = null) {
  const onPronto = vi.fn<(arquivo: File, escolha: EscolhaDeColunas) => void>();
  const onOutroArquivo = vi.fn();
  render(
    <ImportacaoInterrompida
      nome="razao-092026.csv"
      origem={origem}
      analise={analise(csv)}
      lembradas={lembradas}
      onPronto={onPronto}
      onOutroArquivo={onOutroArquivo}
    />,
  );
  return { onPronto, onOutroArquivo, user: userEvent.setup() };
}

function coluna(nome: string) {
  return within(screen.getByRole("group", { name: `Papel da coluna ${nome}` }));
}

async function apontarDebitoECredito(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Apontar as colunas" }));
  await user.click(coluna("DEB").getByRole("button", { name: "Valor" }));
  await user.click(coluna("CRED").getByRole("button", { name: "Valor" }));
}

describe("ImportacaoInterrompida", () => {
  describe("diagnóstico", () => {
    it("diz qual coluna aparece mais de uma vez, e a pessoa aponta a que vale", () => {
      montar("data;descricao;descrição;valor\n01/02/2026;Pix;Loja;10.00\n", "banco");
      expect(screen.getByText(/O arquivo do banco tem mais de uma coluna “descrição”\. Nada foi enviado\./)).toBeInTheDocument();
    });

    it("com colunas demais, diz quantas, e a pessoa aponta as que valem", () => {
      montar(`data;descricao;valor${";x".repeat(98)}\n01/02/2026;Pix;10.00${";".repeat(98)}\n`, "banco");
      expect(screen.getByText(/O arquivo do banco tem 101 colunas, e o Ledgr lê até 100\. Nada foi enviado\./)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Apontar as colunas" })).toBeEnabled();
    });

    it("says what is missing, and that nothing was sent", () => {
      montar();
      expect(screen.getByText("Importação interrompida")).toBeInTheDocument();
      expect(screen.getByText("razao-092026.csv · 3 linhas · ponto e vírgula")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Não deu para conciliar" })).toBeInTheDocument();
      expect(
        screen.getByText(/O arquivo do sistema não tem uma coluna de valor reconhecível\. Nada foi enviado\./),
      ).toBeInTheDocument();
    });

    it("lists each column with how it was read and its first line", () => {
      montar();
      const linha = (nome: string) => within(screen.getByRole("row", { name: new RegExp(`^${nome} `) }));

      expect(linha("DT_LANC").getByText("Data")).toBeInTheDocument();
      expect(linha("DT_LANC").getByText("04/09/2026")).toBeInTheDocument();
      expect(linha("DT_LANC").getByText("Reconhecida")).toBeInTheDocument();
      expect(linha("HISTORICO").getByText("Histórico")).toBeInTheDocument();
      expect(linha("DEB").getByText("Ambígua")).toBeInTheDocument();
      expect(linha("DEB").getByText("12.604,00")).toBeInTheDocument();
      expect(linha("CTA_CONTABIL").getByText("Não usada")).toBeInTheDocument();
    });

    it("a tabela, que rola de lado no celular, recebe o foco do teclado e tem nome", async () => {
      const { user } = montar();
      await user.tab();
      expect(screen.getByRole("region", { name: "Colunas encontradas no arquivo" })).toHaveFocus();
    });

    it("os títulos descem um nível de cada vez, aqui e ao apontar as colunas (#734)", async () => {
      const { user } = montar();
      expect(saltosDeTitulo()).toEqual([]);
      await user.click(screen.getByRole("button", { name: "Apontar as colunas" }));
      expect(screen.getByRole("heading", { level: 1, name: /De quais colunas/ })).toBeInTheDocument();
      expect(saltosDeTitulo()).toEqual([]);
    });

    it("explains a file whose columns are right but whose numbers are not", () => {
      montar("data;valor;descricao\n04/09/2026;1.500,75;Pix\n");
      expect(
        screen.getByText(/^As colunas do arquivo do sistema estão lá, mas os valores, as datas ou os separadores estão num formato que o Ledgr ainda não lê direto/),
      ).toBeInTheDocument();
    });

    it("lets the person pick another file instead", async () => {
      const { onOutroArquivo, user } = montar();
      await user.click(screen.getByRole("button", { name: "Subir outro arquivo" }));
      expect(onOutroArquivo).toHaveBeenCalledTimes(1);
    });
  });

  describe("mapeamento", () => {
    it("starts from what was recognized and holds the button until value is pointed", async () => {
      const { user } = montar();
      await user.click(screen.getByRole("button", { name: "Apontar as colunas" }));

      expect(screen.getByRole("heading", { name: "De quais colunas o Ledgr precisa" })).toBeInTheDocument();
      expect(coluna("DT_LANC").getByRole("button", { name: "Data" })).toHaveAttribute("aria-pressed", "true");
      expect(coluna("HISTORICO").getByRole("button", { name: "Histórico" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByText("Falta apontar a coluna de valor.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Confirmar mapeamento" })).toBeDisabled();
    });

    it("joins debit and credit into one value column, debit negative", async () => {
      const { user } = montar();
      await apontarDebitoECredito(user);

      expect(screen.getByText("Débito e crédito serão unidos em uma coluna de valor.")).toBeInTheDocument();
      expect(screen.getByRole("checkbox", { name: /Débito negativo, crédito positivo/ })).toBeChecked();
      const previa = within(screen.getByRole("table", { name: "Como o Ledgr vai ler" }));
      expect(previa.getByText("-R$ 12.604,00")).toBeInTheDocument();
      expect(previa.getByText("R$ 7.912,40")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Confirmar mapeamento" })).toBeEnabled();
    });

    it("keeps the signs from the file when the option is off", async () => {
      const { user } = montar();
      await apontarDebitoECredito(user);
      await user.click(screen.getByRole("checkbox", { name: /Débito negativo, crédito positivo/ }));

      const previa = within(screen.getByRole("table", { name: "Como o Ledgr vai ler" }));
      expect(previa.getByText("R$ 12.604,00")).toBeInTheDocument();
    });

    it("moves the date to the column just pointed, since there is only one", async () => {
      const { user } = montar();
      await user.click(screen.getByRole("button", { name: "Apontar as colunas" }));
      await user.click(coluna("DOC").getByRole("button", { name: "Data" }));

      expect(coluna("DOC").getByRole("button", { name: "Data" })).toHaveAttribute("aria-pressed", "true");
      expect(coluna("DT_LANC").getByRole("button", { name: "Data" })).toHaveAttribute("aria-pressed", "false");
    });

    it("shows the missing column in the preview", async () => {
      const { user } = montar();
      await user.click(screen.getByRole("button", { name: "Apontar as colunas" }));
      const previa = within(screen.getByRole("table", { name: "Como o Ledgr vai ler" }));
      expect(previa.getAllByText("sem coluna").length).toBeGreaterThan(0);
    });

    it("rewrites the file in the format the backend reads, keeping its name", async () => {
      const { onPronto, user } = montar();
      await apontarDebitoECredito(user);
      await user.click(screen.getByRole("button", { name: "Confirmar mapeamento" }));

      expect(onPronto).toHaveBeenCalledTimes(1);
      const arquivo = onPronto.mock.calls[0][0];
      expect(arquivo.name).toBe("razao-092026.csv");
      expect(await texto(arquivo)).toBe(
        [
          "data;valor;descricao",
          "2026-09-04;-12604.00;Boleto Aço Norte",
          "2026-09-05;7912.40;Repasse cartão D+30",
          "2026-09-15;-38420.17;Folha de setembro",
          "",
        ].join("\n"),
      );
    });

    it("tells which lines stay out, and still lets the rest go", async () => {
      const { onPronto, user } = montar(`${CIGAM}\nontem;Linha estragada;0;1,00;0,00;0`);
      await apontarDebitoECredito(user);

      expect(screen.getByText("3 linhas prontas para conciliar. 1 fica de fora.")).toBeInTheDocument();
      expect(screen.getByText('Linha 5: Data que não dá para ler: "ontem".')).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Confirmar mapeamento" }));
      const enviado = await texto(onPronto.mock.calls[0][0]);
      expect(enviado).not.toContain("Linha estragada");
      // o backend conta a linha, e o fechamento cobra a ressalva
      expect(enviado).toMatch(/\n;Linha 5: Data que não dá para ler\.;\n$/);
    });

    it("lists every line that stays out, outside the live region", async () => {
      const ruins = Array.from({ length: 12 }, (_, i) => `ontem;Linha ${i};0;1,00;0,00;0`).join("\n");
      const { user } = montar(`${CIGAM}\n${ruins}`);
      await apontarDebitoECredito(user);

      const lista = screen.getByRole("region", { name: "Linhas não lidas do extrato do sistema" });
      expect(within(lista).getAllByRole("listitem")).toHaveLength(12);
      expect(within(lista).getByText('Linha 16: Data que não dá para ler: "ontem".')).toBeInTheDocument();
      // o leitor de tela anuncia a contagem, não as doze linhas
      expect(lista.closest("[aria-live]")).toBeNull();
      expect(screen.getByText("3 linhas prontas para conciliar. 12 ficam de fora.").closest("[aria-live]")).not.toBeNull();
    });

    it("does not let every line stay out", async () => {
      const { user } = montar("DT;HIST;VALOR\nontem;Pix;1,00\n");
      await user.click(screen.getByRole("button", { name: "Apontar as colunas" }));

      expect(screen.getByText("Nenhuma linha dá para ler com esse mapeamento.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Confirmar mapeamento" })).toBeDisabled();
    });
  });
});

it("mostra na prévia e envia o débito com sinal (#637)", async () => {
  const { user, onPronto } = montar("data;valor;descricao;tipo\n2026-09-02;12,50;TARIFA;D");
  await user.click(screen.getByRole("button", { name: "Apontar as colunas" }));
  expect(screen.getByText("-R$ 12,50")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Confirmar mapeamento" }));
  expect(await texto(onPronto.mock.calls[0][0])).toContain("2026-09-02;-12.50;TARIFA");
});

it("a prévia não mostra valor na linha com coluna a mais, e diz por que ela fica de fora (#683)", async () => {
  const { user, onPronto } = montar("data;historico;valor\n01/09/2026;PIX;1,00;500,00\n02/09/2026;TED;20,00");
  await user.click(screen.getByRole("button", { name: "Apontar as colunas" }));
  const previa = within(screen.getByRole("table", { name: "Como o Ledgr vai ler" }));
  expect(previa.getByRole("row", { name: "01/09/2026 PIX —" })).toBeInTheDocument();
  expect(screen.getByText(/^Linha 2: A linha tem 4 colunas e o cabeçalho tem 3\./)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Confirmar mapeamento" }));
  expect(await texto(onPronto.mock.calls[0][0])).toBe(
    "data;valor;descricao\n2026-09-02;20.00;TED\n;Linha 2: A linha tem 4 colunas e o cabeçalho tem 3. Confira se há separador sobrando.;\n",
  );
});

it("a linha sem a coluna do meio aparece como problema e não leva o saldo no lugar do valor (#687)", async () => {
  const { user, onPronto } = montar(
    "data;historico;referencia;valor;saldo\n01/09/2026;PIX;REF1;1,00;501,00\n02/09/2026;TED;20,00;521,00",
  );
  await user.click(screen.getByRole("button", { name: "Apontar as colunas" }));
  const previa = within(screen.getByRole("table", { name: "Como o Ledgr vai ler" }));
  expect(previa.getByRole("row", { name: "02/09/2026 TED —" })).toBeInTheDocument();
  expect(screen.getByText(/1 linha pronta para conciliar\. 1 fica de fora\./)).toBeInTheDocument();
  expect(screen.getByText(/^Linha 3: A linha tem 4 colunas e o cabeçalho tem 5: não dá para saber qual falta\./)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Confirmar mapeamento" }));
  expect(await texto(onPronto.mock.calls[0][0])).toMatch(
    /^data;valor;descricao\n2026-09-01;1\.00;PIX\n;Linha 3: A linha tem 4 colunas e o cabeçalho tem 5: não dá para saber qual falta\.[^;]*;\n$/,
  );
});

it("débito que já vem negativo chega com a opção de inverter desligada, e a pessoa pode ligar (#683)", async () => {
  const { user } = montar(CIGAM.replace("12.604,00", "-12.604,00").replace("38.420,17", "-38.420,17"));
  await apontarDebitoECredito(user);
  const opcao = screen.getByRole("checkbox", { name: /Débito negativo, crédito positivo/ });
  const previa = within(screen.getByRole("table", { name: "Como o Ledgr vai ler" }));
  expect(opcao).not.toBeChecked();
  expect(previa.getByText("-R$ 12.604,00")).toBeInTheDocument();
  await user.click(opcao);
  expect(opcao).toBeChecked();
  expect(previa.getByText("R$ 12.604,00")).toBeInTheDocument();
});

it("status com um D no meio não vira débito/crédito fixo, e as duas linhas entram positivas (#687)", async () => {
  const { user, onPronto } = montar("data;historico;valor;situacao;obs\n01/09/2026;PIX;100,00;D;ok\n02/09/2026;TED;20,00;P;");
  await user.click(screen.getByRole("button", { name: "Apontar as colunas" }));
  expect(coluna("situacao").queryByText("Débito/crédito")).not.toBeInTheDocument();
  // a pessoa segue podendo dizer o que a coluna é
  expect(coluna("situacao").getAllByRole("button").length).toBeGreaterThan(0);
  expect(screen.queryByText(/fica de fora/)).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Confirmar mapeamento" }));
  expect(await texto(onPronto.mock.calls[0][0])).toBe("data;valor;descricao\n2026-09-01;100.00;PIX\n2026-09-02;20.00;TED\n");
});

describe("com as colunas da última vez (#730)", () => {
  const LEMBRADAS: EscolhaDeColunas = {
    mapa: ["data", "historico", "ignorar", "valor", "valor", "ignorar"],
    inverterDebito: null,
  };

  it("abre no mapa já preenchido, diz de onde veio e espera a pessoa confirmar", () => {
    const { onPronto } = montar(CIGAM, "sistema", LEMBRADAS);

    const titulo = screen.getByRole("heading", { name: "De quais colunas o Ledgr precisa" });
    expect(titulo).toHaveFocus();
    expect(screen.getByText(/já vêm preenchidas com a sua última escolha/)).toBeInTheDocument();
    expect(screen.queryByText(/Reconhecemos o que deu para reconhecer sozinhos/)).not.toBeInTheDocument();
    expect(coluna("DEB").getByRole("button", { name: "Valor" })).toHaveAttribute("aria-pressed", "true");
    expect(coluna("CRED").getByRole("button", { name: "Valor" })).toHaveAttribute("aria-pressed", "true");
    expect(within(screen.getByRole("table", { name: "Como o Ledgr vai ler" })).getByText("-R$ 12.604,00")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar mapeamento" })).toBeEnabled();
    expect(onPronto).not.toHaveBeenCalled();
  });

  it("deixa mudar antes de confirmar, e entrega a escolha que valeu", async () => {
    const { onPronto, user } = montar(CIGAM, "sistema", LEMBRADAS);
    await user.click(coluna("DEB").getByRole("button", { name: "Ignorar" }));
    await user.click(screen.getByRole("button", { name: "Confirmar mapeamento" }));

    expect(onPronto.mock.calls[0][1]).toEqual({
      mapa: ["data", "historico", "ignorar", "ignorar", "valor", "ignorar"],
      inverterDebito: null,
    });
  });

  it("sem escolha anterior, começa pelo diagnóstico, como sempre", () => {
    montar();
    expect(screen.getByRole("heading", { name: "Não deu para conciliar" })).toBeInTheDocument();
    expect(screen.queryByText(/última escolha/)).not.toBeInTheDocument();
  });

  it("só leva o sinal do débito quando a pessoa contrariou a sugestão do arquivo", async () => {
    const { onPronto, user } = montar();
    await apontarDebitoECredito(user);
    const opcao = screen.getByRole("checkbox", { name: /Débito negativo, crédito positivo/ });
    // mexeu e voltou ao que o arquivo sugere: no mês que vem, quem diz é o arquivo de lá
    await user.click(opcao);
    await user.click(opcao);
    await user.click(screen.getByRole("button", { name: "Confirmar mapeamento" }));
    expect(onPronto.mock.calls[0][1].inverterDebito).toBeNull();

    await user.click(opcao);
    await user.click(screen.getByRole("button", { name: "Confirmar mapeamento" }));
    expect(onPronto.mock.calls[1][1].inverterDebito).toBe(false);
  });

  it("traz o sinal que a pessoa tinha escolhido", () => {
    montar(CIGAM, "sistema", { ...LEMBRADAS, inverterDebito: false });
    expect(screen.getByRole("checkbox", { name: /Débito negativo, crédito positivo/ })).not.toBeChecked();
    expect(within(screen.getByRole("table", { name: "Como o Ledgr vai ler" })).getByText("R$ 12.604,00")).toBeInTheDocument();
  });
});
