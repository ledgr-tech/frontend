import { describe, expect, it } from "vitest";
import type { ArquivoExtrato } from "../conciliacoes/acoes";
import { conciliacoesDe, passaNoFiltro, pendencias, porMes, selo, versoesDoSistema } from "./macos-modelo";

function arquivo(parcial: Partial<ArquivoExtrato> & Pick<ArquivoExtrato, "id" | "nome">): ArquivoExtrato {
  return {
    origem: "banco",
    situacao: "concluido",
    lancamentos: 40,
    naoLidas: 0,
    competencia: "2026-10",
    enviadoEm: "2026-10-02T10:00:00Z",
    conciliado: true,
    ...parcial,
  };
}

const rodada = (divergencias: number, justificadas = 0) => ({ com: "x", acerto: 90, divergencias, justificadas, toleranciaDias: 2 });
const banco = arquivo({ id: "b", nome: "banco.ofx", ligados: ["s2", "s1"], ultimaRodada: rodada(4, 1) });
const s1 = arquivo({ id: "s1", nome: "erp.csv", origem: "sistema", rodada: { numero: 1, total: 2 }, situacao: "concluido_com_erros", naoLidas: 1, ligados: ["b", "s2"] });
const s2 = arquivo({ id: "s2", nome: "erp-v2.csv", origem: "sistema", rodada: { numero: 2, total: 2 }, ligados: ["b", "s1"], ultimaRodada: rodada(4, 1) });
const solto = arquivo({ id: "s3", nome: "erp-novembro.csv", origem: "sistema", competencia: "2026-11", conciliado: false });

describe("conciliacoesDe", () => {
  it("junta o extrato do banco com os do sistema dele; vale o que não foi substituído", () => {
    const [c] = conciliacoesDe([s1, banco, s2]);
    expect(c.banco).toBe(banco);
    expect(c.sistema).toBe(s2);
    expect(versoesDoSistema(c).map((a) => a.id)).toEqual(["s1", "s2"]);
  });

  it("o extrato do sistema sem banco vira um maço só dele", () => {
    const lista = conciliacoesDe([solto]);
    expect(lista).toEqual([{ chave: "s3", banco: null, sistema: solto, anteriores: [] }]);
  });
});

describe("porMes", () => {
  it("ordena do mês mais recente, e deixa o sem período no fim", () => {
    const sem = arquivo({ id: "x", nome: "lendo.ofx", competencia: null, situacao: "processando" });
    expect(porMes([banco, s1, s2, sem, solto]).map((m) => m.chave)).toEqual(["2026-11", "2026-10", "sem-periodo"]);
  });
});

describe("selo do maço", () => {
  const [c] = conciliacoesDe([banco, s1, s2]);

  it("diz quantas pendências há, em vez de 'Conciliado' com coisa em aberto", () => {
    expect(pendencias(c)).toBe(3);
    expect(selo(c, false)).toEqual({ rotulo: "3 pendências", tom: "atencao" });
  });

  it("não acende pelo problema de uma versão substituída", () => {
    expect(selo(c, false).rotulo).not.toMatch(/não lidas/);
  });

  it("acende pelo problema do sistema em uso", () => {
    const [comProblema] = conciliacoesDe([banco, s1, { ...s2, situacao: "concluido_com_erros", naoLidas: 2 }]);
    expect(selo(comProblema, false)).toEqual({ rotulo: "Com linhas não lidas", tom: "atencao" });
  });

  it("sem as conciliações lidas, o lado sozinho não vira 'Falta o banco' (#457)", () => {
    expect(selo(conciliacoesDe([{ ...solto, conciliado: true }])[0], false, true)).toEqual({ rotulo: "Par não carregado", tom: "neutro" });
    // este nunca entrou em conciliação: não há par para carregar
    expect(selo(conciliacoesDe([solto])[0], false, true)).toEqual({ rotulo: "Não conciliado", tom: "neutro" });
  });

  it("mês fechado é assunto resolvido, e falta de lado se diz", () => {
    expect(selo(c, true)).toEqual({ rotulo: "Mês fechado", tom: "neutro" });
    expect(selo(conciliacoesDe([solto])[0], false).rotulo).toBe("Falta o banco");
  });
});

describe("filtros", () => {
  const [c] = conciliacoesDe([banco, s1, s2]);
  const [soltoC] = conciliacoesDe([solto]);

  it("com pendência só conta mês aberto (ou ainda sem saber)", () => {
    expect(passaNoFiltro(c, "pendencia", false)).toBe(true);
    expect(passaNoFiltro(c, "pendencia", null)).toBe(true);
    expect(passaNoFiltro(c, "pendencia", true)).toBe(false);
  });

  it("incompletos são os que têm um lado só ou não entraram em conciliação", () => {
    expect(passaNoFiltro(soltoC, "incompletos", false)).toBe(true);
    expect(passaNoFiltro(c, "incompletos", false)).toBe(false);
  });

  it("com problema olha o banco e o sistema em uso, ou um arquivo rejeitado", () => {
    expect(passaNoFiltro(c, "problema", false)).toBe(false);
    const [rejeitado] = conciliacoesDe([arquivo({ id: "b9", nome: "ruim.ofx", situacao: "erro", conciliado: false })]);
    expect(passaNoFiltro(rejeitado, "problema", false)).toBe(true);
  });
});
