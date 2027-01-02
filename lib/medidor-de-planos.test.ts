import { afterEach, describe, it, expect } from "vitest";
import { DETALHES, PASSOS, lembrarPlano, passoDoPlano, planoDoVolume, planoLembrado, rotuloDoVolume, ULTIMO_PASSO, unidade, volumeDoPasso } from "./medidor-de-planos";

afterEach(() => sessionStorage.clear());

describe("o medidor de planos", () => {
  it("inclui a conexão a partir do Padrão e mantém só o assistente como futuro", () => {
    const conexao = "Conexão com o ChatGPT e o Claude";
    expect(DETALHES.essencial.itens.some(([item]) => item === conexao)).toBe(false);
    for (const plano of [DETALHES.padrao, DETALHES.avancado, DETALHES.volume]) {
      expect(plano.itens).toContainEqual([conexao]);
    }
    for (const plano of [DETALHES.avancado, DETALHES.volume]) {
      expect(plano.itens).toContainEqual(["Assistente de IA no Ledgr", true]);
    }
  });

  it("indica o plano pelo teto de conciliações de cada um, e acima de 125 o combinado com a equipe", () => {
    expect([1, 10, 11, 50, 51, 125, 126, 200].map(planoDoVolume)).toEqual([
      "essencial",
      "essencial",
      "padrao",
      "padrao",
      "avancado",
      "avancado",
      "volume",
      "volume",
    ]);
  });

  it("leva o medidor ao teto do plano, e o último passo quer dizer 'ou mais'", () => {
    expect(PASSOS[passoDoPlano("padrao")]).toBe(50);
    expect(planoDoVolume(PASSOS[passoDoPlano("avancado")])).toBe("avancado");
    expect(passoDoPlano("volume")).toBe(ULTIMO_PASSO);
    expect(rotuloDoVolume(ULTIMO_PASSO)).toBe("200+");
  });

  it("entre dois passos, o volume desliza de 1 em 1, sem perder a escala pequena", () => {
    expect(volumeDoPasso(0)).toBe(1);
    expect(volumeDoPasso(0.5)).toBe(2);
    expect(volumeDoPasso(PASSOS.indexOf(10) + 0.5)).toBe(13);
    expect(volumeDoPasso(ULTIMO_PASSO)).toBe(200);
  });

  it("fala 'conciliação' só quando é uma", () => {
    expect(unidade(1)).toBe("conciliação");
    expect(unidade(2)).toBe("conciliações");
  });

  it("lembra só um plano do teste: o que vier de outro jeito no navegador é ignorado", () => {
    expect(planoLembrado()).toBeNull();
    lembrarPlano("avancado");
    expect(planoLembrado()).toBe("avancado");
    sessionStorage.setItem("ledgr:plano-escolhido", "escala");
    expect(planoLembrado()).toBeNull();
  });

  it("lists team invites on every plan, without pinning the user limits the API already gives", () => {
    expect(DETALHES.essencial.itens.map(([item]) => item)).toContain("Convites para a equipe");
    // o do mês fechado é só PDF; o CSV é o de cada conciliação
    expect(DETALHES.essencial.itens.map(([item]) => item)).toContain("Fechamento do mês com relatório em PDF");
    expect(DETALHES.padrao.itens.map(([item]) => item)).toContain("Tudo do Essencial");
    expect(DETALHES.avancado.itens.map(([item]) => item)).toContain("Tudo do Padrão");
    expect(DETALHES.avancado.itens.map(([item]) => item)).not.toContain("Convites para a equipe");
    expect(JSON.stringify(DETALHES)).not.toMatch(/\b(2|5|10) usuários\b/);
  });
});
