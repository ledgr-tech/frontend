import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import postcss, { type Root } from "postcss";
import { afterAll, describe, expect, it } from "vitest";
import { alvos, especificidade, GRUPOS, partes, podeCasar, repartir } from "./estilos-por-rota.mjs";



const pastas: string[] = [];
afterAll(() => pastas.forEach((p) => rmSync(p, { recursive: true, force: true })));

/** Monta um projeto de mentira e devolve o CSS de cada folha. */
function dividir(css: string, arquivos: Record<string, string>) {
  const raiz = mkdtempSync(join(tmpdir(), "estilos-"));
  pastas.push(raiz);
  for (const [nome, texto] of Object.entries({ "app/layout.tsx": "", "app/globals.css": css, ...arquivos })) {
    mkdirSync(dirname(join(raiz, nome)), { recursive: true });
    writeFileSync(join(raiz, nome), texto);
  }
  const { folhas } = repartir(postcss, raiz);
  return Object.fromEntries(Object.entries(folhas).map(([f, r]) => [f, r.toString().replace(/\s+/g, " ").trim()]));
}

const LANDING = "app/(marketing)/page.tsx";
const LOGIN = "app/(auth)/login/page.tsx";
const APP = "app/(app)/e/page.tsx";

it("todo grupo de rotas está em alguma folha, e o layout dele a importa", () => {
  for (const nome of readdirSync("app").filter((n) => n.startsWith("("))) {
    const folha = Object.entries(GRUPOS).find(([, pastas]) => pastas.includes(`app/${nome}`))?.[0];
    expect(folha, nome).toBeDefined();
    const layout = nome === "(app)" ? "app/(app)/e/[empresa]/layout.tsx" : `app/${nome}/layout.tsx`;
    expect(readFileSync(layout, "utf8"), layout).toContain(`estilos/${folha}.css`);
  }
});

describe("a leitura do seletor", () => {
  it("separa por vírgula só fora dos parênteses", () => {
    expect(partes(".a:is(.b, .c), .d[x=','] > p")).toEqual([".a:is(.b, .c)", ".d[x=','] > p"]);
  });

  it("calcula a especificidade como o navegador", () => {
    const casos: Record<string, [number, number, number]> = {
      "h1": [0, 0, 1],
      ".a > *": [0, 1, 0],
      ".a:hover::after": [0, 2, 1],
      "#x .a": [1, 1, 0],
      ".a:is(.b, #c) p": [1, 1, 1],
      ".a:where(.b, #c)": [0, 1, 0],
      'html:not([data-tema="claro"]):has(.app)': [0, 2, 1],
      ".a:nth-child(2n + 1)": [0, 2, 0],
    };
    for (const [seletor, [a, b, c]] of Object.entries(casos)) expect([seletor, especificidade(seletor)]).toEqual([seletor, a * 1e6 + b * 1e3 + c]);
  });

  it("acha o elemento pintado, inclusive dentro do :is()", () => {
    expect(alvos(".a .x:hover::after")).toMatchObject([{ tag: "", classes: ["x"], pseudo: "::after" }]);
    expect(alvos(".painel :is(h1, h2.t)")).toMatchObject([{ tag: "h1", classes: [], dentro: ["painel"] }, { tag: "h2", classes: ["t"] }]);
  });

  it("sabe quando um seletor não tem como casar", () => {
    const tem = (nome: string) => ["a", "b"].includes(nome);
    expect(podeCasar(".a > .b:not(.z)", tem)).toBe(true);
    expect(podeCasar(".a .z", tem)).toBe(false);
    expect(podeCasar("html:has(.z)", tem)).toBe(false);
    expect(podeCasar(".a:is(.z, .b)", tem)).toBe(true);
  });
});

describe("a divisão por grupo de rotas", () => {
  it("manda cada regra para quem usa a classe, e o que serve a todos fica no comum", () => {
    const f = dividir(".so-site{color:red} .so-login{color:red} .so-app{color:red} .replica{color:red} .todos{color:red} p{color:red} .ninguem{color:red}", {
      [LANDING]: '<i className="so-site replica todos" />',
      [LOGIN]: '<i className="so-login todos" />',
      [APP]: '<i className="so-app replica todos" />',
    });
    expect(f.site).toBe(".so-site{color:red}");
    expect(f.acesso).toBe(".so-login{color:red}");
    expect(f.app).toBe(".so-app{color:red}");
    expect(f.telas).toBe(".replica{color:red}");
    expect(f.comum).toBe(".todos{color:red} p{color:red} .ninguem{color:red}");
  });

  it("a ajuda usa as folhas do app e leva à parte só o que é dela", () => {
    const f = dividir(".busca{color:red} .menu{color:blue} .cena{color:green} .link{color:black}", {
      [LANDING]: '"cena"', [LOGIN]: '"link"', [APP]: '"menu"',
      "app/(ajuda)/page.tsx": '"busca link"', "public/ajuda/tela.json": '"cena menu"',
    });
    expect(f.ajuda).toBe(".busca{color:red}");
    expect(f.app).toBe(".menu{color:blue}");
    expect(f.telas).toBe(".cena{color:green}");
    expect(f.comum).toBe(".link{color:black}");
  });

  it("segue os imports e as classes montadas em pedaços", () => {
    const f = dividir(".selo-ok{color:red} .miolo{color:red}", {
      [LANDING]: 'import { Selo } from "@/lib/selo"; <Selo />',
      "lib/selo.tsx": "<i className={`selo-${tom}`} />",
      [LOGIN]: 'import type { X } from "@/lib/centro"; <i />',
      "lib/centro.tsx": '<i className="miolo" />',
      [APP]: 'import { Centro } from "@/lib/centro"; <Centro />',
    });
    expect(f.site).toBe(".selo-ok{color:red}");
    expect(f.app).toBe(".miolo{color:red}");
  });

  it("parte a lista de seletores e mantém o @media em volta", () => {
    const f = dividir("@media (max-width: 9px){.so-site, .so-app{color:red}}", { [LANDING]: '"so-site"', [APP]: '"so-app"', [LOGIN]: "" });
    expect(f.site).toBe("@media (max-width: 9px){.so-site{color:red}}");
    expect(f.app).toBe("@media (max-width: 9px){.so-app{color:red}}");
  });

  it("não inverte um empate: a regra que perdia para uma comum mais adiante fica com ela", () => {
    const telas = { [LANDING]: '<i className="so-site btn" />', [LOGIN]: '<i className="btn" />', [APP]: "" };
    // mesmo elemento, mesma propriedade, mesma especificidade: quem vem depois ganha, e a folha do site carrega depois
    expect(dividir(".so-site{color:red} .btn{color:blue}", telas).comum).toBe(".so-site{color:red} .btn{color:blue}");
    expect(dividir(".btn{color:blue} .so-site{color:red}", telas).site).toBe(".so-site{color:red}");
    expect(dividir(".so-site{color:red} .btn{margin:0}", telas).site).toBe(".so-site{color:red}");
    expect(dividir(".so-site{padding-left:1px} .btn{padding:0}", telas).site).toBe("");
  });

  it("uma classe passada por prop a um componente conta como do mesmo elemento", () => {
    const f = dividir(".marca{width:1px} .logo{width:2px}", {
      [LANDING]: 'import { Logo } from "@/lib/logo"; <Logo className="marca" />',
      "lib/logo.tsx": "<img className={`logo ${className}`} />",
      [LOGIN]: 'import { Logo } from "@/lib/logo"; <Logo />',
      [APP]: "",
    });
    expect(f.comum).toBe(".marca{width:1px} .logo{width:2px}");
  });
});

describe("o globals.css de verdade", () => {
  const raiz = process.cwd();
  const { folhas } = repartir(postcss, raiz);
  const regras = (css: Root) => {
    const lista: string[] = [];
    css.walkRules((r) => {
      const pais: string[] = [];
      for (let p = r.parent; p && p.type !== "root"; p = p.parent as typeof p) if (p.type === "atrule" && "params" in p) pais.unshift(`@${p.name} ${p.params}`);
      for (const s of partes(r.selector)) lista.push([...pais, s, r.nodes.filter((n) => n.type === "decl").join(";")].join(" | "));
    });
    return lista.sort();
  };

  it("não perde nem repete nenhuma regra", () => {
    const original = regras(postcss.parse(readFileSync(join(raiz, "app/globals.css"), "utf8")));
    expect(Object.values(folhas).flatMap(regras).sort()).toEqual(original);
  });

  it("o login não leva o estilo da comparação nem o da landing", () => {
    const doLogin = folhas.comum.toString() + folhas.acesso.toString();
    for (const classe of [".comparacao-grade", ".fech-painel", ".kin-titulo", ".kin-adesivo"]) expect(doLogin).not.toContain(classe);
    expect(doLogin).toContain(".login-cartao");
  });

  it("a 404 traz o menu responsivo do site sob demanda, sem incluí-lo no login", () => {
    const doLogin = folhas.comum.toString() + folhas.acesso.toString();
    for (const classe of [".site-nav", ".site-opcoes", ".site-menu-barras", ".site-menu-acoes .btn"]) {
      expect(doLogin).not.toContain(classe);
      expect(folhas.cabecalho.toString()).toContain(classe);
    }
  });

  it("a busca da Central só vai para a ajuda", () => {
    expect(folhas.ajuda.toString()).toContain(".ajd-busca");
    for (const f of ["comum", "telas", "app"]) expect(folhas[f].toString()).not.toContain(".ajd-busca");
  });

  it("a folha comum não volta a crescer sem ninguém ver", () => {
    expect(folhas.comum.toString().length).toBeLessThan(75_000);
  });
});
