import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss, { type AtRule, type Rule } from "postcss";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Folha } from "./folha";
import type { LinhaDoRelatorio, ParDoRelatorio, RelatorioDoFechamento } from "./relatorio";

const linha: LinhaDoRelatorio = {
  data: "04/09/2026", descricao: "Boleto", valorBanco: 12, valorSistema: null, status: "Falta no sistema",
  justificativa: "Tarifa do banco.", decididoPor: "Ana", decididoEm: null,
};
const par = (nome: string): ParDoRelatorio => ({
  arquivoBanco: `${nome}.ofx`, arquivoSistema: `erp-${nome}.csv`, rodada: 1, justificadas: [linha], pendentes: [linha], truncada: false,
});
const RELATORIO: RelatorioDoFechamento = {
  competencia: "2026-09", titulo: "Setembro de 2026", empresa: "Padaria Ltda", cnpj: "", situacao: "Fechado", ressalva: null,
  fechadoPor: "Ana", fechadoEm: "2026-10-06T15:20:00Z", total: 4, conciliadas: 2, justificadas: 1, pendentes: 1, valoresAceitos: 0,
  linhasNaoLidas: 0, valorEmAberto: 12, agrupamentos: 0, categorias: [{ status: "sem_correspondencia", rotulo: "Sem correspondência", quantidade: 2 }],
  pares: [par("itau"), par("sicredi")],
};

// o jsdom não mede nada: a caixa e a tabela têm a largura que o teste diz, e `medir` avisa como o navegador avisaria,
// só a quem observa o que mudou de largura
let largura: { caixa: number; tabela: number };
let observados: Map<Element, () => void>;
function medir(caixa: number, tabela: number) {
  const mudou = { DIV: caixa !== largura.caixa, TABLE: tabela !== largura.tabela };
  largura = { caixa, tabela };
  act(() => observados.forEach((avisar, alvo) => mudou[alvo.tagName as keyof typeof mudou] && avisar()));
}
beforeEach(() => {
  largura = { caixa: 0, tabela: 0 };
  observados = new Map();
  vi.stubGlobal("ResizeObserver", class {
    constructor(private avisar: () => void) {}
    observe(alvo: Element) {
      observados.set(alvo, this.avisar);
    }
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => largura.caixa);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(() => Math.max(largura.caixa, largura.tabela));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const TABELAS = [
  "Divergências por categoria",
  "Linhas justificadas: itau.ofx × erp-itau.csv",
  "Linhas pendentes: itau.ofx × erp-itau.csv",
  "Linhas justificadas: sicredi.ofx × erp-sicredi.csv",
  "Linhas pendentes: sicredi.ofx × erp-sicredi.csv",
];

describe("as tabelas do relatório no celular", () => {
  it("rolando de lado, cada uma recebe o foco do teclado, com um nome só dela", async () => {
    const user = userEvent.setup();
    render(<Folha relatorio={RELATORIO} />);
    medir(305, 420);

    for (const nome of TABELAS) {
      await user.tab();
      expect(screen.getByRole("region", { name: nome })).toHaveFocus();
    }
  });

  it("cabendo na folha, não são parada do Tab, e girar o aparelho muda isso na hora", () => {
    render(<Folha relatorio={RELATORIO} />);
    const primeira = screen.getByRole("table", { name: TABELAS[0] }).parentElement!;
    medir(748, 748);
    expect(primeira).not.toHaveAttribute("tabindex");
    expect(primeira).not.toHaveAttribute("role");

    medir(305, 748);
    expect(primeira).toHaveAttribute("tabindex", "0");
    medir(748, 748);
    expect(primeira).not.toHaveAttribute("tabindex");
  });

  it("a fonte que chega depois alarga só a tabela, e a caixa passa a receber o foco", () => {
    render(<Folha relatorio={RELATORIO} />);
    const primeira = screen.getByRole("table", { name: TABELAS[0] }).parentElement!;
    medir(305, 300);
    expect(primeira).not.toHaveAttribute("tabindex");
    medir(305, 420);
    expect(primeira).toHaveAttribute("tabindex", "0");
  });

  // o jsdom não aplica @media nem calcula largura: a prova de verdade é o navegador e o PDF; aqui, as regras que seguram os dois
  it("a rolagem é só da tela, e a tabela ocupa a folha sem fundo próprio", () => {
    const css = postcss.parse(readFileSync(join(process.cwd(), "app/globals.css"), "utf8"));
    const regras: { seletor: string; midia: string | null; decl: Record<string, string> }[] = [];
    css.walkRules((regra: Rule) => {
      if (![".rel-rolagem", ".rel-tabela"].includes(regra.selector)) return;
      const pai = regra.parent as AtRule | undefined;
      const decl: Record<string, string> = {};
      regra.walkDecls((d) => void (decl[d.prop] = d.value));
      regras.push({ seletor: regra.selector, midia: pai?.type === "atrule" ? pai.params : null, decl });
    });
    expect(regras.filter(({ decl }) => /auto|scroll|hidden/.test(decl["overflow-x"] ?? decl.overflow ?? "")).map(({ midia }) => midia)).toEqual(["screen"]);
    // `display: block` na <table> deixava as linhas mais estreitas que a caixa, com o fundo dela à mostra
    expect(regras.find(({ seletor }) => seletor.endsWith(".rel-tabela"))).toMatchObject({ midia: null, decl: { display: "table", background: "none" } });
  });

  it("dois pares de arquivos com os mesmos nomes não repetem a chave do React", () => {
    const erro = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<Folha relatorio={{ ...RELATORIO, pares: [par("extrato"), par("extrato")] }} />);
    expect(screen.getAllByRole("heading", { name: "extrato.ofx × erp-extrato.csv" })).toHaveLength(2);
    expect(erro).not.toHaveBeenCalled();
    erro.mockRestore();
  });
});
