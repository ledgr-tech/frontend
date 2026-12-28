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

const rodada = (divergencias: number, justificadas = 0, tomPendencias: "atencao" | "risco" = "atencao") => ({
  com: "x", acerto: 90, divergencias, tomPendencias, justificadas, toleranciaDias: 2,
});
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

  it("quando só vem a anterior, preserva a rodada do banco e mantém a antiga fora da contagem", () => {
    const [c] = conciliacoesDe([banco, { ...s1, ultimaRodada: rodada(12) }]);
    expect(c.sistema).toBeNull();
    expect(versoesDoSistema(c).map((a) => a.id)).toEqual(["s1"]);
    expect(pendencias(c)).toBe(3);
    expect(passaNoFiltro(c, "problema", false)).toBe(false);
    expect(passaNoFiltro(c, "pendencia", false)).toBe(true);
    expect(passaNoFiltro(c, "incompletos", false)).toBe(false);
    expect(selo(c, false, true).rotulo).toBe("Par não carregado");
  });

  it("uma versão anterior sozinha conserva o mês, sem se tornar a atual", () => {
    const [mes] = porMes([s1]);
    expect(mes.chave).toBe(s1.competencia);
    const [c] = mes.conciliacoes;
    expect(c.sistema).toBeNull();
    expect(versoesDoSistema(c)).toEqual([s1]);
    expect(selo(c, false, true).rotulo).toBe("Par não carregado");
    expect(passaNoFiltro(c, "problema", false)).toBe(false);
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

  it("usa o tom da rodada em uso e só sinaliza risco enquanto falta decidir", () => {
    const ultimaRodada = { ...rodada(4, 1, "risco"), valoresAceitos: 2 };
    const [aberta] = conciliacoesDe([banco, { ...s2, ultimaRodada }]);
    expect(selo(aberta, false)).toEqual({ rotulo: "1 pendência", tom: "risco" });
    const [resolvida] = conciliacoesDe([banco, { ...s2, ultimaRodada: { ...ultimaRodada, justificadas: 2 } }]);
    expect(selo(resolvida, false)).toEqual({ rotulo: "Conciliado", tom: "ok" });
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

  it("o mês fechado não esconde o extrato que ficou fora da conciliação", () => {
    const rejeitado = { ...solto, situacao: "erro" as const };
    expect(selo(conciliacoesDe([rejeitado])[0], true)).toEqual({ rotulo: "Rejeitado", tom: "risco" });
    expect(selo(conciliacoesDe([solto])[0], true)).toEqual({ rotulo: "Falta o banco", tom: "neutro" });
    // conciliado, sem o par: o mês é o do banco, e o do sistema sozinho pode começar no anterior
    expect(selo(conciliacoesDe([{ ...solto, conciliado: true }])[0], true, true).rotulo).toBe("Par não carregado");
    expect(selo(conciliacoesDe([{ ...banco, ligados: undefined }])[0], true, true).rotulo).toBe("Mês fechado");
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

describe("o mesmo extrato do sistema com dois bancos (#681)", () => {
  const itau = arquivo({ id: "itau", nome: "itau.ofx", ligados: ["erp"], ultimaRodada: rodada(7) });
  const bb = arquivo({ id: "bb", nome: "bb.ofx", ligados: ["erp"], ultimaRodada: rodada(0) });
  // a rodada do próprio arquivo é a mais recente, a do bb
  const erp = arquivo({
    id: "erp",
    nome: "erp.csv",
    origem: "sistema",
    rodada: { numero: 1, total: 1 },
    ultimaRodada: rodada(0),
    porBanco: {
      itau: { conciliadoEm: "2026-10-02T10:00:00Z", resultado: "/conciliacoes/itau", rodada: { numero: 1, total: 1 }, ultimaRodada: rodada(7) },
      bb: { conciliadoEm: "2026-10-03T10:00:00Z", resultado: "/conciliacoes/bb", rodada: { numero: 1, total: 1 }, ultimaRodada: rodada(0) },
    },
  });

  it("cada maço diz as pendências do seu banco", () => {
    const [doItau, doBb] = conciliacoesDe([itau, bb, erp]);
    expect(selo(doItau, false)).toEqual({ rotulo: "7 pendências", tom: "atencao" });
    expect(passaNoFiltro(doItau, "pendencia", false)).toBe(true);
    expect(selo(doBb, false)).toEqual({ rotulo: "Conciliado", tom: "ok" });
    expect(passaNoFiltro(doBb, "pendencia", false)).toBe(false);
  });

  it("a versão em uso é a do banco do maço, mesmo que com o outro banco ela tenha sido substituída", () => {
    const substituido = { ...erp, rodada: { numero: 1, total: 2 }, porBanco: { ...erp.porBanco, bb: { ...erp.porBanco!.bb, rodada: { numero: 1, total: 2 } } } };
    const v2 = arquivo({ id: "erp-2", nome: "erp-2.csv", origem: "sistema", rodada: { numero: 2, total: 2 } });
    const antigo = arquivo({ id: "erp-0", nome: "erp-0.csv", origem: "sistema", rodada: { numero: 1, total: 2 } });
    const doItau = { ...itau, ligados: ["erp-0", "erp"] };
    const itauR2 = { ...substituido, porBanco: { ...substituido.porBanco, itau: { ...erp.porBanco!.itau, rodada: { numero: 2, total: 2 } } } };
    const [a, b] = conciliacoesDe([doItau, { ...bb, ligados: ["erp", "erp-2"] }, antigo, itauR2, v2]);
    expect(versoesDoSistema(a).map((s) => s.id)).toEqual(["erp-0", "erp"]);
    expect(versoesDoSistema(b).map((s) => s.id)).toEqual(["erp", "erp-2"]);
  });

  it("bancos de meses diferentes: nenhum dos maços diz que falta o sistema", () => {
    const setembro = { ...itau, competencia: "2026-09" };
    const meses = porMes([setembro, bb, erp]);
    expect(meses.map((m) => [m.chave, m.conciliacoes.map((c) => [c.chave, c.sistema?.id])])).toEqual([
      ["2026-10", [["bb", "erp"]]],
      ["2026-09", [["itau", "erp"]]],
    ]);
    expect(selo(meses[1].conciliacoes[0], false).rotulo).toBe("7 pendências");
  });
});
