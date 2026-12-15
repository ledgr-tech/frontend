import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss, { type AtRule, type Rule } from "postcss";
import NovidadesPage from "./page";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => ({ user: { email: "pessoa@exemplo.com" } })) }));
// a fonte local só existe no build do Next
vi.mock("../../(marketing)/fonte-destaque", () => ({ fonteDestaque: { variable: "fonte-destaque" } }));

const BLOCOS_IGNORADOS = new Set(["keyframes", "-webkit-keyframes", "font-face"]);

function dentroDeBlocoIgnorado(regra: Rule): boolean {
  let pai = regra.parent;
  while (pai && pai.type !== "root") {
    if (pai.type === "atrule" && BLOCOS_IGNORADOS.has((pai as AtRule).name.toLowerCase())) return true;
    pai = pai.parent;
  }
  return false;
}

// o jsdom aplica a especificidade da cascata, mas não resolve var(); trocar cada var(--nome)
// pelo próprio nome preserva o resultado vencedor em getComputedStyle
function trocarVarsPeloNome(valor: string): string {
  let atual = valor;
  let anterior = "";
  while (atual !== anterior) {
    anterior = atual;
    atual = atual.replace(/var\(--([a-zA-Z0-9_-]+)(?:\s*,\s*([^)]+))?\)/g, (_m, nome: string, reserva?: string) =>
      reserva ? `${nome}, ${reserva.trim()}` : nome,
    );
  }
  return atual;
}

// os testes de tela não carregam o globals.css; extraímos só as regras de font-family na ordem original
function extrairRegrasDeFonte(): string {
  const css = postcss.parse(readFileSync(join(process.cwd(), "app", "globals.css"), "utf8"));
  const regras: string[] = [];
  css.walkRules((regra) => {
    if (dentroDeBlocoIgnorado(regra)) return;
    regra.walkDecls(/^font-family$/i, (decl) => {
      const valor = trocarVarsPeloNome(decl.value);
      regras.push(`${regra.selector} { font-family: ${valor}${decl.important ? " !important" : ""}; }`);
    });
  });
  return regras.join("\n");
}

const fonte = (elemento: Element) => getComputedStyle(elemento).fontFamily;

const abrirNoShell = async () => render(<div className="app-shell">{await NovidadesPage()}</div>);

describe("a fonte da capa de Novidades", () => {
  let estilo: HTMLStyleElement;

  beforeAll(() => {
    estilo = document.createElement("style");
    estilo.textContent = extrairRegrasDeFonte();
    document.head.append(estilo);
  });

  afterAll(() => {
    estilo.remove();
  });

  beforeEach(() => {
    window.localStorage.clear();
  });

  it("usa Inter no título da capa, não a fonte dos títulos do app", async () => {
    await abrirNoShell();
    const titulo = screen.getByRole("heading", { level: 1 });
    expect(fonte(titulo)).toMatch(/^font-body(?:\s*,|$)/);
    expect(fonte(titulo)).not.toMatch(/^font-titulo(?:\s*,|$)/);
  });

  it("mantém o destaque em itálico da capa na fonte editorial", async () => {
    await abrirNoShell();
    const destaque = screen.getByRole("heading", { level: 1 }).querySelector("em")!;
    expect(destaque).toBeInTheDocument();
    expect(fonte(destaque)).toMatch(/^font-destaque-family(?:\s*,|$)/);
  });

  it("mantém os demais títulos da página e outros h1 no app-shell na fonte de título", async () => {
    const { unmount } = await abrirNoShell();
    const h2s = screen.getAllByRole("heading", { level: 2 });
    const h3s = screen.getAllByRole("heading", { level: 3 });
    expect(h2s.length).toBeGreaterThan(0);
    expect(h3s.length).toBeGreaterThan(0);
    for (const titulo of [...h2s, ...h3s]) {
      expect(fonte(titulo), titulo.textContent ?? "").toMatch(/^font-titulo(?:\s*,|$)/);
    }
    unmount();

    // a exceção é só da capa: qualquer outro h1 no app-shell continua em Newsreader
    render(
      <div className="app-shell">
        <h1>Título sem classe</h1>
        <h1 className="titulo-misto">
          Título <em>misto</em>
        </h1>
      </div>,
    );
    const [semClasse, misto] = screen.getAllByRole("heading", { level: 1 });
    expect(fonte(semClasse)).toMatch(/^font-titulo(?:\s*,|$)/);
    expect(fonte(misto)).toMatch(/^font-titulo(?:\s*,|$)/);
  });
});
