import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { formatarMoeda, type Decisao, type LinhaComparacao } from "@/lib/mock-data";
import type { Resultado } from "../acoes";
import { aceitarValorNoBackend, podeAceitarValor, pontasDoAceite, ResumoDoAceite } from "./aceite-do-valor";

const registrarDecisao = vi.fn<(...args: unknown[]) => Promise<Resultado<Decisao | null>>>();
vi.mock("../acoes", () => ({
  registrarDecisao: (...args: unknown[]) => registrarDecisao(...args),
}));

function linha(parcial: Partial<LinhaComparacao>): LinhaComparacao {
  return {
    id: "l",
    descricao: "Linha",
    data: "06/07",
    dataISO: "2026-07-06",
    valorBanco: null,
    valorSistema: null,
    status: "divergente_valor",
    explicacao: null,
    historico: [],
    ...parcial,
  };
}

function decisao(tipo: Decisao["tipo"], situacao?: "pendente" | "aprovada"): Decisao {
  return { tipo, texto: "Juros.", autor: "Marina", em: "2026-07-06T13:12:00Z", rodada: 1, situacao };
}

// o par de valor do mesmo dia e do mesmo sentido: cada lado numa linha
const BANCO = linha({ id: "b", chave: "chave-banco", descricao: "BOLETO FORNECEDOR GAMA", valorBanco: -6500 });
const SISTEMA = linha({
  id: "s",
  chave: "chave-sistema",
  descricao: "Fornecedor Gama",
  descricaoSistema: "Pagamento Fornecedor Gama NF 77",
  dataSistema: "06/07",
  valorSistema: -6536,
});

beforeEach(() => {
  registrarDecisao.mockReset();
});

describe("pontasDoAceite", () => {
  // A1: o par do mesmo dia e sentido vai junto, partindo de qualquer das duas pontas
  it("junta a ponta do banco com a do sistema, partindo de qualquer lado", () => {
    const esperado = { linhaDoPar: SISTEMA, pontaDoBanco: BANCO, pontaDoSistema: SISTEMA };
    expect(pontasDoAceite(BANCO, [BANCO, SISTEMA])).toEqual(esperado);
    expect(pontasDoAceite(SISTEMA, [BANCO, SISTEMA])).toEqual({ ...esperado, linhaDoPar: BANCO });
  });

  // A1 negativo: crédito com débito o backend recusa (422), então não vira par
  it("sentido oposto não vira par: só a ponta da própria linha", () => {
    const credito = linha({ id: "c", valorBanco: 6159.29 });
    const debito = linha({ id: "d", dataSistema: "06/07", valorSistema: -500 });
    expect(pontasDoAceite(credito, [credito, debito])).toEqual({ linhaDoPar: null, pontaDoBanco: credito, pontaDoSistema: null });
  });

  // A1 negativo: a ponta já aceita está noutro lote e não entra de novo
  it("a outra ponta já com o valor do banco aceito não vira par", () => {
    const aceita = { ...SISTEMA, decisao: decisao("valor_do_banco_aceito", "aprovada") };
    expect(pontasDoAceite(BANCO, [BANCO, aceita])).toEqual({ linhaDoPar: null, pontaDoBanco: BANCO, pontaDoSistema: null });
  });

  // a outra ponta com justificativa aprovada por outra pessoa: o backend recusa (409), e a linha vai sozinha
  it("a outra ponta com justificativa aprovada depois não vira par", () => {
    const aprovada = {
      ...SISTEMA,
      decisao: { ...decisao("justificada", "aprovada"), aprovadaPor: "Gil Gestor", aprovadaEm: "2026-07-06T15:00:00Z" },
    };
    expect(pontasDoAceite(BANCO, [BANCO, aprovada])).toEqual({ linhaDoPar: null, pontaDoBanco: BANCO, pontaDoSistema: null });
  });
});

describe("podeAceitarValor", () => {
  // A2: a divergência de valor sem decisão, com as travas abertas
  it("vale numa \"Valor diverge\" sem decisão para quem pode mexer", () => {
    expect(podeAceitarValor(BANCO, true)).toBe(true);
  });

  // A2 negativo: travas fechadas (mês fechado, rodada passada, conta inativa)
  it("não vale sem poder mexer", () => {
    expect(podeAceitarValor(BANCO, false)).toBe(false);
  });

  // A2 negativo: só "Valor diverge" aceita o valor do banco
  it("não vale na que bateu nem na sem correspondência", () => {
    expect(podeAceitarValor({ ...BANCO, status: "match_exato" }, true)).toBe(false);
    expect(podeAceitarValor({ ...BANCO, status: "sem_correspondencia" }, true)).toBe(false);
  });

  // A2 negativo: o aceite já existe, pendente ou aprovado
  it("não vale com o valor do banco já aceito", () => {
    expect(podeAceitarValor({ ...BANCO, decisao: decisao("valor_do_banco_aceito", "pendente") }, true)).toBe(false);
    expect(podeAceitarValor({ ...BANCO, decisao: decisao("valor_do_banco_aceito", "aprovada") }, true)).toBe(false);
  });

  // A2 negativo: aprovada por outra pessoa, o backend recusa mudar antes de quem aprovou desfazer
  it("não vale com a justificativa aprovada por outra pessoa", () => {
    const aprovada = {
      ...BANCO,
      decisao: { ...decisao("justificada", "aprovada"), aprovadaPor: "Gil Gestor", aprovadaEm: "2026-07-06T15:00:00Z" },
    };
    expect(podeAceitarValor(aprovada, true)).toBe(false);
  });
});

describe("aceitarValorNoBackend", () => {
  // A3: com par, as duas chaves vão juntas, a do banco em `chave` e a do sistema em `outra_chave`
  it("com par, grava a ponta do banco com a do sistema", async () => {
    registrarDecisao.mockResolvedValue({ ok: true, dados: decisao("valor_do_banco_aceito", "aprovada") });
    await aceitarValorNoBackend("ext-1", SISTEMA, [BANCO, SISTEMA], "QA");
    expect(registrarDecisao).toHaveBeenCalledWith("ext-1", "chave-banco", "valor_do_banco_aceito", "QA", "chave-sistema");
  });

  // A3: sem par, só a ponta desta linha, sem `outra_chave`
  it("sem par, vai só a chave desta linha", async () => {
    registrarDecisao.mockResolvedValue({ ok: true, dados: null });
    await aceitarValorNoBackend("ext-1", BANCO, [BANCO], "QA");
    expect(registrarDecisao).toHaveBeenCalledWith("ext-1", "chave-banco", "valor_do_banco_aceito", "QA", undefined);
  });

  // A3: a observação em branco não vai como texto
  it("observação só com espaços vira undefined", async () => {
    registrarDecisao.mockResolvedValue({ ok: true, dados: null });
    await aceitarValorNoBackend("ext-1", BANCO, [BANCO, SISTEMA], "   ");
    expect(registrarDecisao).toHaveBeenCalledWith("ext-1", "chave-banco", "valor_do_banco_aceito", undefined, "chave-sistema");
  });

  // A3: o aviso diz se o aceite espera aprovação
  it("o aviso diz quando aguarda a aprovação, e o simples quando vale", async () => {
    registrarDecisao.mockResolvedValueOnce({ ok: true, dados: decisao("valor_do_banco_aceito", "pendente") });
    const pendente = await aceitarValorNoBackend("ext-1", BANCO, [BANCO, SISTEMA], "");
    expect(pendente).toEqual({ ok: true, aviso: "Valor do banco aceito. Aguarda a aprovação do admin ou do gestor." });

    registrarDecisao.mockResolvedValueOnce({ ok: true, dados: decisao("valor_do_banco_aceito", "aprovada") });
    expect(await aceitarValorNoBackend("ext-1", BANCO, [BANCO, SISTEMA], "")).toEqual({ ok: true, aviso: "Valor do banco aceito." });
  });

  // A3 negativo: a recusa volta como veio, para quem chama tratar o status
  it("a recusa do backend volta com o status e o erro", async () => {
    registrarDecisao.mockResolvedValue({ ok: false, status: 409, erro: "x" });
    expect(await aceitarValorNoBackend("ext-1", BANCO, [BANCO, SISTEMA], "QA")).toEqual({ ok: false, status: 409, erro: "x" });
  });
});

describe("ResumoDoAceite", () => {
  // com par: o título de juntar e as duas linhas que vão juntas
  it("com par, mostra as duas linhas que vão juntas", () => {
    render(<ResumoDoAceite pontas={pontasDoAceite(BANCO, [BANCO, SISTEMA])} />);
    expect(screen.getByText("Aceitar o valor do banco juntando estas duas linhas")).toBeTruthy();
    // o formato de moeda usa espaço não-quebrável: compara o texto do item como sai, sem normalizar
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      `Banco: BOLETO FORNECEDOR GAMA · 06/07 · ${formatarMoeda(-6500)}`,
      `Sistema: Pagamento Fornecedor Gama NF 77 · 06/07 · ${formatarMoeda(-6536)}`,
    ]);
    expect(screen.queryByText(/Sem par à vista/)).toBeNull();
  });

  // sem par: só esta linha, com o aviso
  it("sem par, avisa que só esta ponta fica com o valor aceito", () => {
    render(<ResumoDoAceite pontas={pontasDoAceite(BANCO, [BANCO])} />);
    expect(screen.getByText("Aceitar o valor do banco só nesta linha")).toBeTruthy();
    expect(screen.getByText("Sem par à vista do outro lado: só esta ponta fica com o valor aceito.")).toBeTruthy();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      `Banco: BOLETO FORNECEDOR GAMA · 06/07 · ${formatarMoeda(-6500)}`,
    ]);
  });
});
