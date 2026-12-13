import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss, { type AtRule, type Rule } from "postcss";

const css = postcss.parse(readFileSync(join(process.cwd(), "app", "globals.css"), "utf8"));

function seletores(regra: Rule): string[] {
  return regra.selectors.map((s) => s.replace(/\s+/g, " ").trim());
}

function estaNoPrint(regra: Rule): boolean {
  const pai = regra.parent;
  return pai?.type === "atrule" && (pai as AtRule).name === "media" && (pai as AtRule).params.trim() === "print";
}

/** Declarações das regras no @media print cuja lista de seletores inclui este seletor exato. */
function declaracoesNoPrint(seletor: string): Record<string, string> {
  const decl: Record<string, string> = {};
  css.walkRules((regra) => {
    if (!estaNoPrint(regra)) return;
    if (!seletores(regra).includes(seletor)) return;
    regra.walkDecls((d) => {
      decl[d.prop] = d.value;
    });
  });
  return decl;
}

/** Declarações das regras de topo (fora de @media) cuja lista de seletores inclui este seletor exato. */
function declaracoesNoTopo(seletor: string): Record<string, string> {
  const decl: Record<string, string> = {};
  css.walkRules((regra) => {
    if (regra.parent?.type !== "root") return;
    if (!seletores(regra).includes(seletor)) return;
    regra.walkDecls((d) => {
      decl[d.prop] = d.value;
    });
  });
  return decl;
}

/**
 * O jsdom não imprime nem aplica @media print; cada teste confere a regra do globals.css que
 * segura o relatório no papel sem quebrar a tela. A prova de verdade é o PDF A4 do relatório (#601).
 */
describe("impressão do relatório do fechamento", () => {
  // no PDF do relatório, o link "Pular para o conteúdo" (fora do .app-shell) saía impresso por cima das linhas
  it("esconde o atalho de pular para o conteúdo na impressão", () => {
    expect(declaracoesNoPrint(".pular-para-conteudo").display).toBe("none");
  });

  // na tela o atalho segue acessível ao teclado e aparece ao receber foco
  it("mantém o atalho de pular para o conteúdo servindo ao teclado fora da impressão", () => {
    const ocultacoesForaDoPrint: Array<{ seletor: string; prop: string; value: string }> = [];
    css.walkRules((regra) => {
      if (estaNoPrint(regra)) return;
      const lista = seletores(regra);
      if (!lista.some((s) => s.startsWith(".pular-para-conteudo"))) return;
      regra.walkDecls((d) => {
        if ((d.prop === "display" && d.value === "none") || (d.prop === "visibility" && d.value === "hidden")) {
          ocultacoesForaDoPrint.push({ seletor: lista.join(", "), prop: d.prop, value: d.value });
        }
      });
    });

    expect(ocultacoesForaDoPrint).toEqual([]);
    expect(declaracoesNoTopo(".pular-para-conteudo")).toMatchObject({ position: "fixed" });
    expect(declaracoesNoTopo(".pular-para-conteudo:focus")).toMatchObject({ transform: "none" });
  });

  // só a folha vai para o papel: sem menu, sem barra de cima, sem barra de ações, com tabela paginada limpa
  it("mantém a impressão só com a folha do relatório e a paginação da tabela", () => {
    expect(declaracoesNoPrint(".app-shell:has(.rel-folha) .app-aside").display).toBe("none");
    expect(declaracoesNoPrint(".app-shell:has(.rel-folha) .app-principal > :not(.app-conteudo)").display).toBe("none");
    expect(declaracoesNoPrint(".rel-barra").display).toBe("none");
    expect(declaracoesNoPrint(".rel-tabela tr")["break-inside"]).toBe("avoid");
    expect(declaracoesNoPrint(".rel-tabela thead").display).toBe("table-header-group");
  });
});
