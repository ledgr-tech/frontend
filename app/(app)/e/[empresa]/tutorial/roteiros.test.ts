import { existsSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { TELAS_DO_TUTORIAL } from "@/lib/preferencias";
import { passosDaAbertura, TUTORIAIS } from "./roteiros";
import { telaDoCaminho } from "./tela-do-caminho";

describe("tutoriais", () => {
  it("cada tela tem passos curtos, com até quatro passos fora do painel da comparação", () => {
    for (const tela of TELAS_DO_TUTORIAL) {
      const { passos } = TUTORIAIS[tela];
      expect(passos.length).toBeGreaterThanOrEqual(2);
      const painel = passos.filter((passo) => tela === "comparacao" && ["painel", "justificar"].includes(passo.alvo));
      expect(passos.length - painel.length).toBeLessThanOrEqual(4);
      if (tela === "comparacao") expect(painel.map((passo) => passo.titulo)).toEqual(["Lançamento em foco", "Fixado", "Justificar", "Abrir detalhe"]);
      for (const passo of passos) {
        expect(passo.alvo).toMatch(/^[a-z-]+$/);
        expect(passo.texto.length).toBeLessThanOrEqual(220);
        // texto do app sem travessão entre orações
        expect(passo.texto).not.toMatch(/ — /);
        // um nome só para o que foi conciliado (#734)
        expect(passo.texto).not.toMatch(/\bbate(u|ram)?\b|\bmatch\b/i);
      }
    }
  });

  it("só inclui Justificar quando o botão existe, mesmo ao abrir sem nenhum alvo", () => {
    const { passos } = TUTORIAIS.comparacao;
    const titulos = (alvos: string[]) =>
      passosDaAbertura(passos, ({ alvo }) => alvos.includes(alvo)).map((passo) => passo.titulo);

    expect(titulos(["painel"])).toEqual(["Lançamento em foco", "Fixado", "Abrir detalhe"]);
    expect(titulos(["painel", "justificar"])).toContain("Justificar");
    expect(titulos([])).not.toContain("Justificar");
  });

  it("o mascote de cada passo é um arquivo que existe", () => {
    for (const tela of TELAS_DO_TUTORIAL) {
      const { mascote, passos } = TUTORIAIS[tela];
      for (const passo of passos) expect(existsSync(`public${passo.mascote ?? mascote}`)).toBe(true);
    }
  });

  it("acha a tela pelo endereço", () => {
    expect(telaDoCaminho("/visao-geral")).toBe("visao-geral");
    expect(telaDoCaminho("/dashboard")).toBe("conciliacoes");
    expect(telaDoCaminho("/conciliacoes/nova")).toBe("nova-conciliacao");
    expect(telaDoCaminho("/conciliacoes/abc")).toBe("comparacao");
    expect(telaDoCaminho("/conciliacoes/abc/linha-1")).toBe("divergencia");
    expect(telaDoCaminho("/extratos")).toBe("extratos");
    expect(telaDoCaminho("/historico")).toBe("historico");
    expect(telaDoCaminho("/fechamentos")).toBe("fechamentos");
    expect(telaDoCaminho("/fechamentos/2026-09/relatorio")).toBeNull();
    expect(telaDoCaminho("/assinatura")).toBeNull();
  });

  it("na Visão geral, passos seguidos não repetem o mascote e as poses apontando ficam de fora", () => {
    const { mascote, passos } = TUTORIAIS["visao-geral"];
    const usados = passos.map((passo) => passo.mascote ?? mascote);
    usados.forEach((atual, i) => {
      if (i > 0) expect(atual).not.toBe(usados[i - 1]);
      expect(atual).not.toMatch(/mascote-(apresenta|explicando)\.png$/);
    });
    expect(mascote).not.toMatch(/mascote-(apresenta|explicando)\.png$/);
  });

  it("acha Empresas pelo endereço, com ou sem ?aba=equipe", () => {
    expect(telaDoCaminho("/empresas")).toBe("empresas");
    expect(telaDoCaminho("/empresas?aba=equipe")).toBe("empresas");
    expect(telaDoCaminho("/empresas/outra")).toBeNull();
  });

  it("o roteiro de Empresas traz os quatro passos das duas abas com alvo, título e texto", () => {
    const roteiro = TUTORIAIS.empresas;
    expect(roteiro.nome).toBe("Empresas");
    expect(roteiro.mascote).toBe("/mascotes/mascote-apresenta.png");
    expect(roteiro.passos.map((passo) => passo.alvo)).toEqual(["lista", "previa", "filtros", "pessoa"]);
    for (const passo of roteiro.passos) {
      expect(passo.alvo.trim().length).toBeGreaterThan(0);
      expect(passo.titulo.trim().length).toBeGreaterThan(0);
      expect(passo.texto.trim().length).toBeGreaterThan(0);
    }
  });
});
