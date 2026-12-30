/**
 * Divide o app/globals.css por grupo de rotas no build (plugin do PostCSS, ligado em postcss.config.mjs). O arquivo
 * continua um só e é nele que se escreve: cada regra vai para o CSS dos grupos que usam as classes dela, e o login não
 * baixa mais o estilo da comparação. app/estilos/<folha>.css só marca onde cada parte entra.
 *
 * - comum (globals.css, em toda rota): o que serve a mais de um grupo, o que não tem classe e toda dúvida;
 * - telas: só a landing (que tem réplicas do app) e o app usam;
 * - site e acesso: um grupo só usa;
 * - app: também entra na ajuda, que carrega as réplicas do app;
 * - ajuda: só a Central e as Novidades usam;
 * - cabecalho: o menu do site, também carregado sob demanda pela 404.
 *
 * As folhas carregam nessa ordem, e a ordem decide empates de especificidade. Por isso uma regra que perderia um empate
 * que ganhava, ou ganharia um que perdia, desce para a folha da rival e fica na ordem do arquivo (`descerAsDisputadas`).
 * Guia: docs/superpowers/arquitetura/desempenho.md
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

export const GRUPOS = {
  site: ["app/(marketing)"],
  acesso: ["app/(auth)"],
  app: ["app/(app)", "app/(admin)", "app/(publico)", "app/(sem-empresa)"],
  ajuda: ["app/(ajuda)", "public/ajuda"],
};
const ORDEM = { comum: 0, telas: 1, site: 2, acesso: 2, app: 2, ajuda: 3, cabecalho: 2 };
/** Quais folhas carregam juntas na mesma tela. */
const JUNTAS = {
  telas: ["comum"], site: ["comum", "telas"], app: ["comum", "telas"], acesso: ["comum"],
  cabecalho: ["comum", "telas"], ajuda: ["comum", "telas", "app"],
};

const FONTE = /\.(tsx?|m?js|json)$/;

const arquivosDe = (pasta) =>
  readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const caminho = join(pasta, e.name);
    if (e.isDirectory()) return arquivosDe(caminho);
    return FONTE.test(e.name) && !e.name.includes(".test.") ? [caminho] : [];
  });

/** O arquivo de um import do projeto; os de pacote não interessam. */
function resolver(de, alvo, raiz) {
  if (!/^(\.|@\/)/.test(alvo)) return null;
  const base = alvo.startsWith("@/") ? join(raiz, alvo.slice(2)) : resolve(dirname(de), alvo);
  return ["", ".tsx", ".ts", ".js", ".mjs", "/index.ts", "/index.tsx"].map((fim) => base + fim).find((c) => FONTE.test(c) && existsSync(c)) ?? null;
}

const palavras = (texto) => texto.match(/[\w-]+/g) ?? [];

/** O trecho entre chaves que começa em `inicio`, com as chaves de dentro. */
function entreChaves(texto, inicio) {
  let nivel = 0;
  for (let i = inicio; i < texto.length; i++) {
    if (texto[i] === "{") nivel++;
    else if (texto[i] === "}" && --nivel === 0) return texto.slice(inicio + 1, i);
  }
  return texto.slice(inicio + 1);
}

function ler(arquivo, raiz) {
  const texto = readFileSync(arquivo, "utf8");
  // dado e Server Action não montam tela: do que eles importam não sai classe nenhuma
  const semTela = arquivo.endsWith(".json") || /^\s*["']use server["']/.test(texto);
  return {
    // comentário conta como uso: na dúvida, a regra vai junto
    palavras: new Set(palavras(texto)),
    // uma classe montada em pedaços (`selo-${tom}`) vale por todas com aquele começo
    prefixos: [...texto.matchAll(/([\w-]+-)(?:\$\{|["'`]\s*\+)/g)].map((m) => m[1]),
    imports: semTela ? [] : [...texto.replace(/(?:im|ex)port type [^;]*?from\s*["'][^"']+["']/g, "").matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => resolver(arquivo, m[1], raiz)).filter(Boolean),
    // as classes que podem estar no mesmo elemento: as de um className inteiro, com as alternativas dele. `nativo`: está
    // numa tag do HTML, e não num componente, que junta as dele
    listas: [...texto.matchAll(/([cC]lass(?:e|es|Name)?)=(?:\\?["']([^"'\\]*)|(\{))/g)].map((m) => ({
      classes: palavras(m[3] ? entreChaves(texto, m.index + m[0].length - 1) : m[2]),
      nativo: /^class(Name)?$/.test(m[1]) && /^<[a-z]/.test(texto.slice(texto.lastIndexOf("<", m.index), m.index)),
    })),
  };
}

/** Tudo o que se alcança pelos imports, partindo de `entradas`: as classes e os ids que aquelas telas podem ter. */
function usoDe(entradas, raiz, lidos) {
  const todas = new Set();
  const prefixos = new Set();
  const vistos = new Set(entradas);
  for (const arquivo of vistos) {
    const lido = lidos.get(arquivo) ?? lidos.set(arquivo, ler(arquivo, raiz)).get(arquivo);
    lido.palavras.forEach((p) => todas.add(p));
    lido.prefixos.forEach((p) => prefixos.add(p));
    lido.imports.forEach((i) => vistos.add(i));
  }
  return (nome) => todas.has(nome) || [...prefixos].some((p) => nome.startsWith(p));
}

/** Separa por vírgula, fora de parênteses e colchetes. */
export function partes(texto) {
  const saida = [];
  let nivel = 0;
  let inicio = 0;
  for (let i = 0; i < texto.length; i++) {
    if ("([".includes(texto[i])) nivel++;
    else if (")]".includes(texto[i])) nivel--;
    else if (texto[i] === "," && nivel === 0) {
      saida.push(texto.slice(inicio, i));
      inicio = i + 1;
    }
  }
  return [...saida, texto.slice(inicio)].map((p) => p.trim()).filter(Boolean);
}

/** Tira cada pseudoclasse com argumento do seletor: devolve o resto e a lista de [nome, argumento, posição no resto]. */
function semArgumentos(seletor) {
  let resto = "";
  const funcoes = [];
  for (let i = 0; i < seletor.length; i++) {
    if (seletor[i] !== "(") {
      resto += seletor[i];
      continue;
    }
    let nivel = 1;
    let fim = i + 1;
    for (; nivel > 0 && fim < seletor.length; fim++) nivel += seletor[fim] === "(" ? 1 : seletor[fim] === ")" ? -1 : 0;
    // ::view-transition-old(nome) é um pseudoelemento, não uma condição: fica no resto, com o argumento no nome
    if (/::[\w-]+$/.test(resto)) {
      resto += seletor.slice(i + 1, fim - 1).replace(/[^\w-]/g, "_");
      i = fim - 1;
      continue;
    }
    const nome = resto.match(/:([\w-]+)$/)?.[1] ?? "";
    // o \0 guarda o lugar dela: sem ele, `.a :is(h1)` viraria `.a ` e o alvo seria o .a
    resto = `${resto.slice(0, resto.length - nome.length - 1)}\0`;
    funcoes.push([nome, seletor.slice(i + 1, fim - 1), resto.length]);
    i = fim - 1;
  }
  return [resto, funcoes];
}

const semAtributos = (texto) => texto.replace(/\[[^\]]*\]/g, "");

/** Se o seletor pode casar onde só existem as classes e os ids que `tem` conhece. `:not()` nunca impede. */
export function podeCasar(seletor, tem) {
  const [resto, funcoes] = semArgumentos(seletor);
  return (
    funcoes.every(([nome, arg]) => !/^(is|where|has)$/.test(nome) || partes(arg).some((p) => podeCasar(p, tem))) &&
    [...semAtributos(resto).matchAll(/[.#]([\w-]+)/g)].every((m) => tem(m[1]))
  );
}

/** A especificidade, num número só (a, b, c de três casas cada). */
export function especificidade(seletor) {
  const [resto, funcoes] = semArgumentos(seletor);
  let total = 0;
  for (const [nome, arg] of funcoes) {
    if (/^(is|not|has)$/.test(nome)) total += Math.max(...partes(arg).map(especificidade));
    else if (nome !== "where") total += 1e3;
  }
  total += (resto.match(/\[/g) ?? []).length * 1e3;
  const simples = semAtributos(resto);
  total += (simples.match(/#[\w-]+/g) ?? []).length * 1e6;
  total += (simples.match(/\.[\w-]+/g) ?? []).length * 1e3;
  total += (simples.match(/(?<!:):[\w-]+/g) ?? []).length * 1e3;
  total += (simples.match(/::[\w-]+/g) ?? []).length;
  return total + (simples.replace(/[.#:]+[\w-]+/g, "").match(/[a-zA-Z][\w-]*/g) ?? []).length;
}

/** O elemento que o seletor pinta: as alternativas de { tag, classes } (cada `:is()` abre uma) e o pseudoelemento. */
export function alvos(seletor) {
  const [resto, funcoes] = semArgumentos(seletor);
  const limpo = resto.replace(/\[[^\]]*\]/g, (a) => "_".repeat(a.length));
  const inicio = Math.max(...[" ", ">", "+", "~", "\n"].map((c) => limpo.trimEnd().lastIndexOf(c))) + 1;
  const simples = limpo.slice(inicio);
  const base = {
    tag: simples.match(/^[a-zA-Z][\w-]*/)?.[0] ?? "",
    classes: [...simples.matchAll(/[.#]([\w-]+)/g)].map((m) => m[1]),
    pseudo: simples.match(/::[\w-]+/)?.[0] ?? "",
    // de quem ele descende, para o alvo sem classe (`.lista > *`): as classes mais próximas antes dele
    dentro: limpo.slice(0, inicio).split(/[\s>+~]+/).map((c) => [...c.matchAll(/\.([\w-]+)/g)].map((m) => m[1])).findLast((c) => c.length) ?? [],
  };
  return funcoes
    .filter(([nome, , onde]) => /^(is|where)$/.test(nome) && onde >= inicio)
    .reduce((lista, [, arg]) => lista.flatMap((a) => partes(arg).flatMap(alvos).map((b) => ({ tag: a.tag || b.tag, classes: [...a.classes, ...b.classes], pseudo: a.pseudo || b.pseudo, dentro: a.dentro }))), [base]);
}

// propriedades que escrevem no mesmo lugar contam como a mesma: padding-left e padding, top e inset, width e inline-size
const IGUAIS = { "inline-size": "width", "block-size": "height", "row-gap": "gap", "column-gap": "gap", top: "inset", right: "inset", bottom: "inset", left: "inset", "line-height": "font" };
const FAMILIA = /^(padding|margin|border|background|font|flex|grid|overflow|transition|animation|text-decoration|list-style|outline|inset|mask|place|scroll-margin|scroll-padding|columns?)(?=-|$)/;
const familia = (prop) => (prop.startsWith("--") ? prop : (IGUAIS[prop] ?? FAMILIA.exec(prop)?.[1] ?? prop));
const MESMO_LUGAR = { place: ["align-items", "justify-items", "align-content", "justify-content"] };

function propriedades(regra) {
  const mapa = new Map();
  for (const d of regra.nodes) {
    if (d.type !== "decl") continue;
    const f = familia(d.prop);
    for (const nome of [f, ...(MESMO_LUGAR[f] ?? [])]) mapa.set(nome + (d.important ? "!" : ""), `${mapa.get(nome) ?? ""}${d.prop}:${d.value};`);
  }
  return mapa;
}

/** Diz se duas classes podem estar no mesmo elemento, pelo que o código escreve. */
function convivencia(lidos) {
  const juntas = new Map();
  const somar = (a, b) => (juntas.get(a) ?? juntas.set(a, new Set()).get(a)).add(b);
  const abertas = new Set();
  const passadas = new Set();
  for (const { listas } of lidos.values()) {
    for (const { classes: lista, nativo } of listas) {
      for (const a of lista) for (const b of lista) somar(a, b);
      // `className` dentro da lista é a classe que veio de fora, por prop: qualquer uma passada a um componente
      if (lista.includes("className")) lista.forEach((a) => abertas.add(a));
      if (!nativo) lista.forEach((a) => passadas.add(a));
    }
  }
  return (a, b) => a === b || juntas.get(a)?.has(b) || (abertas.has(a) && passadas.has(b)) || (abertas.has(b) && passadas.has(a));
}

/**
 * Diz se um elemento de classes `dele` pode estar dentro de um de classes `dentro`. O que vai dentro sai do arquivo que
 * escreve o de fora, do que ele importa ou, se ele recebe `children`, de quem o usa. Sem saber quem escreve, pode.
 */
function parentesco(raiz, lidos) {
  const telas = [...lidos].filter(([a]) => a.endsWith(".tsx"));
  const guardados = new Map();
  const vizinhos = (classe) => {
    const daClasse = new Set(telas.filter(([, l]) => l.palavras.has(classe)).map(([a]) => a));
    for (const a of daClasse) if (lidos.get(a).palavras.has("children")) for (const [quem, l] of telas) if (l.imports.includes(a)) daClasse.add(quem);
    return daClasse.size ? usoDe(daClasse, raiz, lidos) : () => true;
  };
  return (dentro, dele) => dentro.every((x) => dele.every((guardados.get(x) ?? guardados.set(x, vizinhos(x)).get(x))));
}

const mesmoElemento = (a, b, { convivem, cabe }) =>
  a.pseudo === b.pseudo &&
  (!a.tag || !b.tag || a.tag === b.tag) &&
  a.classes.every((x) => b.classes.every((y) => convivem(x, y))) &&
  (a.classes.length > 0 || cabe(a.dentro, [...b.classes, ...b.dentro])) &&
  (b.classes.length > 0 || cabe(b.dentro, [...a.classes, ...a.dentro]));

/**
 * As páginas, uma a uma, com tudo o que pode estar na tela junto: ela, os layouts e as rotas paralelas do grupo, e na
 * Central também a gravação que ela toca. Duas regras só disputam um elemento se cabem na mesma página.
 */
function paginasDe(raiz, lidos) {
  return Object.values(GRUPOS).flatMap((pastas) => {
    const arquivos = pastas.map((p) => join(raiz, p)).filter(existsSync).flatMap(arquivosDe);
    const sempre = arquivos.filter((a) => /[\\/](layout|template|error|loading|default|not-found)\.tsx$/.test(a) || /[\\/]@/.test(a));
    const gravacoes = arquivos.filter((a) => a.endsWith(".json"));
    return arquivos.filter((a) => /[\\/]page\.tsx$/.test(a) && !/[\\/]@/.test(a)).map((a) => usoDe([a, ...sempre, ...(/\(ajuda\)/.test(a) ? gravacoes : [])], raiz, lidos));
  });
}

function descerAsDisputadas(regras, paginas, relacoes) {
  for (const r of regras) r.paginas = paginas.reduce((bits, tem, i) => (podeCasar(r.seletor, tem) ? bits | (1n << BigInt(i)) : bits), 0n);
  const empata = (alta, baixa) =>
    (alta.paginas & baixa.paginas) !== 0n &&
    [...alta.props].some(([p, v]) => baixa.props.has(p) && baixa.props.get(p) !== v) &&
    alta.alvos.some((a) => baixa.alvos.some((b) => mesmoElemento(a, b, relacoes)));
  const porPeso = Map.groupBy(regras, (r) => r.peso);
  for (let mudou = true; mudou; ) {
    mudou = false;
    for (const lista of porPeso.values()) {
      for (const [i, alta] of lista.entries()) {
        if (alta.folha === "comum") continue;
        for (let j = i + 1; j < lista.length; j++) {
          const baixa = lista[j];
          if (ORDEM[baixa.folha] >= ORDEM[alta.folha] || !JUNTAS[alta.folha].includes(baixa.folha) || !empata(alta, baixa)) continue;
          alta.folha = baixa.folha;
          mudou = true;
          if (alta.folha === "comum") break;
        }
      }
    }
  }
}

/**
 * Reparte o CSS: devolve as folhas do postcss por nome, a lista de regras com o destino e os arquivos lidos.
 * @returns {{ folhas: Record<string, import("postcss").Root>, regras: any[], arquivos: string[] }}
 */
export function repartir(postcss, raiz, texto = readFileSync(join(raiz, "app/globals.css"), "utf8")) {
  const lidos = new Map();
  // o que está solto em app/ (layout, erro, 404) aparece em qualquer rota
  const soltos = ["layout", "template", "error", "global-error", "not-found"].map((n) => join(raiz, "app", `${n}.tsx`)).filter(existsSync);
  const emToda = usoDe(soltos, raiz, lidos);
  const usos = Object.fromEntries(Object.entries(GRUPOS).map(([g, pastas]) => [g, usoDe(pastas.map((p) => join(raiz, p)).filter(existsSync).flatMap(arquivosDe), raiz, lidos)]));

  const css = postcss.parse(texto, { from: join(raiz, "app/globals.css") });
  const regras = [];
  css.walkRules((regra) => {
    if (/keyframes$/.test(regra.parent.name ?? "")) return;
    const props = propriedades(regra);
    for (const seletor of partes(regra.selector)) {
      const grupos = Object.keys(GRUPOS).filter((g) => podeCasar(seletor, usos[g]));
      // A 404 faz parte da raiz, mas só o CabecalhoSite usa .site-* e traz a folha dele.
      const folha = seletor.startsWith(".site-") ? "cabecalho"
        : podeCasar(seletor, emToda) || !grupos.length ? "comum"
        : grupos.length === 1 ? grupos[0]
        : grupos.includes("acesso") ? "comum"
        // A ajuda já carrega telas e app. Compartilhar com ela não leva o estilo para o login.
        : grupos.includes("site") ? "telas" : "app";
      regras.push({ regra, seletor, grupos, folha, props, peso: especificidade(seletor), alvos: alvos(seletor) });
    }
  });
  descerAsDisputadas(regras, paginasDe(raiz, lidos), { convivem: convivencia(lidos), cabe: parentesco(raiz, lidos) });

  const daRegra = Map.groupBy(regras, (r) => r.regra);
  const folhas = Object.fromEntries(Object.keys(ORDEM).map((f) => [f, postcss.root()]));
  const copiar = (de, para) => {
    for (const no of de.nodes) {
      if (no.type === "rule") {
        for (const [folha, donas] of Map.groupBy(daRegra.get(no), (r) => r.folha)) para[folha].append(no.clone({ selector: donas.map((r) => r.seletor).join(", ") }));
      } else if (no.type === "atrule" && no.nodes && /^(media|supports|container|layer)$/.test(no.name)) {
        const caixas = Object.fromEntries(Object.keys(para).map((f) => [f, no.clone({ nodes: [] })]));
        copiar(no, caixas);
        for (const [f, caixa] of Object.entries(caixas)) if (caixa.nodes.length) para[f].append(caixa);
      } else if (no.type !== "comment") {
        // @import, @property e @keyframes: os nomes deles valem para a página toda
        para.comum.append(no.clone());
      }
    }
  };
  copiar(css, folhas);

  // um @keyframes que só uma folha usa vai com ela
  const citados = Object.entries(folhas).map(([f, arvore]) => {
    const nomes = new Set();
    arvore.walkDecls(/^(animation|--)/, (d) => palavras(d.value).forEach((p) => nomes.add(p)));
    return [f, nomes];
  });
  folhas.comum.each((no) => {
    if (no.type !== "atrule" || !/keyframes$/.test(no.name)) return;
    const usam = citados.filter(([, nomes]) => nomes.has(no.params));
    if (usam.length === 1 && usam[0][0] !== "comum") folhas[usam[0][0]].append(no.remove());
  });
  return { folhas, regras, arquivos: [...lidos.keys()] };
}

// as folhas saem da mesma conta (~1,5 s): no mesmo processo, ela só se refaz quando um arquivo muda
let ultima;
function repartirUmaVez(postcss, raiz) {
  const arquivos = new Set([join(raiz, "app/globals.css"), ...Object.values(GRUPOS).flat().map((p) => join(raiz, p)).filter(existsSync).flatMap(arquivosDe), ...(ultima?.arquivos ?? [])]);
  const chave = [...arquivos].map((a) => a + (existsSync(a) ? statSync(a).mtimeMs : "")).join();
  if (ultima?.chave !== chave) ultima = { chave, ...repartir(postcss, raiz) };
  return ultima;
}

export default function estilosPorRota() {
  return {
    postcssPlugin: "estilos-por-rota",
    Once(raizCss, { postcss, result }) {
      const [, raiz, folha = "comum"] = resolve(result.opts.from ?? "").replaceAll("\\", "/").match(/^(.*)\/app\/(?:globals|estilos\/(telas|site|acesso|app|ajuda|cabecalho))\.css$/) ?? [];
      if (!raiz) return;
      const { folhas, arquivos } = repartirUmaVez(postcss, raiz);
      raizCss.removeAll();
      raizCss.append(folhas[folha].clone().nodes);
      for (const file of [join(raiz, "app/globals.css"), ...arquivos]) result.messages.push({ type: "dependency", plugin: "estilos-por-rota", file, parent: result.opts.from });
    },
  };
}
estilosPorRota.postcss = true;
