import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import type { DadosDasFiguras } from "@/app/(ajuda)/ajuda/demonstracao";
import { PAGINAS } from "@/app/(ajuda)/ajuda/paginas";
import { SECOES } from "@/lib/rotas";
import {
  EDICOES,
  ORIGENS,
  contarNaoVistas,
  contarPedidos,
  dataMaisNova,
  filtrarPorOrigem,
  ordenarPorData,
  type Edicao,
  type Novidade,
} from "./novidades";

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const palavras = (texto: string) => texto.trim().split(/\s+/).length;
const secaoDaCentral = (alvo: string) => {
  const [pagina, funcao] = alvo.split("#");
  return PAGINAS.find((p) => p.id === pagina)?.funcoes.find((f) => f.id === funcao);
};
const noPublic = (caminho: string) => existsSync(join(process.cwd(), "public", caminho));

const nota = (id: string, data: string, origem: Novidade["origem"] = "funcao"): Novidade => ({
  id,
  origem,
  data,
  titulo: id,
  texto: id,
  tela: { nome: "Conciliações", caminho: "/conciliacoes" },
  figura: { largura: 1, altura: 1 },
  legenda: id,
});
const edicao = (id: string, data: string, novidades: Novidade[]): Edicao => ({
  id,
  data,
  numero: 1,
  titulo: { inicio: "a", destaque: "b" },
  abertura: "",
  telas: [],
  capa: { imagem: "/ajuda/comparacao.webp", alt: "", frase: "" },
  novidades,
});

const TODAS = EDICOES.flatMap((e) => e.novidades.map((n) => ({ edicao: e, n })));

describe("as notas seguem o modelo de nota", () => {
  it.each(TODAS.map(({ n }) => [n.id, n] as const))("%s", (_id, n) => {
    expect(n.titulo.length, "título até 60 caracteres").toBeLessThanOrEqual(60);
    expect(palavras(n.texto), "texto até 60 palavras").toBeLessThanOrEqual(60);
    expect(n.passos?.length ?? 0, "até 3 passos").toBeLessThanOrEqual(3);
    expect(Object.keys(ORIGENS)).toContain(n.origem);
    expect(n.data).toMatch(DATA_ISO);
    expect(n.tela.nome.trim()).not.toBe("");
    expect(n.legenda.trim()).not.toBe("");
    // o caminho antigo, sem empresa: app/(sem-empresa) só redireciona as seções do app
    expect(SECOES).toContain(n.tela.caminho.split("/")[1]);
    // /conciliacoes sozinho não tem página: a lista de Conciliações é /dashboard, como no menu
    expect(n.tela.caminho, n.id).not.toBe("/conciliacoes");
    if ("central" in n.figura) expect(secaoDaCentral(n.figura.central)?.figura, `figura ${n.figura.central} na Central`).toBeDefined();
    if (n.ajuda) expect(secaoDaCentral(n.ajuda.replace(/^\/ajuda\//, "")), `seção ${n.ajuda} na Central`).toBeDefined();
  });

  it("cada nota entrou até o dia da sua edição, e os ids não se repetem", () => {
    for (const { edicao: e, n } of TODAS) expect(n.data <= e.data, n.id).toBe(true);
    const ids = TODAS.map(({ n }) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("as edições têm número, data, abertura e capa que existe", () => {
    const numeros = EDICOES.map((e) => e.numero);
    expect(new Set(numeros).size).toBe(numeros.length);
    for (const e of EDICOES) {
      expect(e.data).toMatch(DATA_ISO);
      expect(e.abertura.trim()).not.toBe("");
      expect(e.novidades.length).toBeGreaterThan(0);
      // as pílulas da edição são as telas das notas dela
      expect([...e.telas].sort()).toEqual([...new Set(e.novidades.map((n) => n.tela.nome))].sort());
      expect(noPublic(e.capa.imagem), e.capa.imagem).toBe(true);
    }
  });
});

// as fotos são gravadas do app (gravar.mjs --figuras novidades): se uma perder o recorte, some sem erro nenhum
describe("as fotos das notas", () => {
  const dados: DadosDasFiguras = JSON.parse(readFileSync(join("public", "ajuda", "novidades--figuras.json"), "utf8"));
  const gravadas = TODAS.flatMap(({ n }) => ("central" in n.figura ? [] : [[n.id, n.figura] as const]));

  it.each(gravadas)("%s: acha o que recorta, no tamanho da nota", (id, tamanho) => {
    const figura = dados.figuras[id];
    expect(figura, id).toBeDefined();
    expect({ largura: figura.largura, altura: figura.altura }).toEqual(tamanho);
    const tela = (figura.barra ?? "") + dados.cenas[figura.cena] + (figura.camada == null ? "" : dados.camadas![figura.camada]);
    expect(tela).toContain(`data-figura="${id}"`);
  });

  it("não sobra foto sem nota, nem nada que rode ou aponte para o app", () => {
    expect(Object.keys(dados.figuras).sort()).toEqual(gravadas.map(([id]) => id).sort());
    const barras = Object.values(dados.figuras).map((f) => f.barra ?? "");
    for (const html of [dados.barra, ...barras, ...dados.cenas, ...(dados.camadas ?? [])]) {
      expect(html).not.toMatch(/(?<!<noscript[^>]*>)<(script|style|iframe|object|embed|base|link|meta)\b|\son\w+\s*=|javascript:/i);
      expect(html).not.toMatch(/href="\/e\//);
      expect(html).not.toMatch(/localhost|127\.0\.0\.1/);
    }
  });
});

describe("funções das Novidades", () => {
  const antiga = edicao("out", "2026-10-30", [nota("a", "2026-10-19"), nota("b", "2026-10-29", "pedido")]);
  const nova = edicao("nov", "2026-11-27", [nota("c", "2026-11-23", "correcao"), nota("d", "2026-11-27", "pedido")]);

  it("ordena edições e notas da mais nova para a mais antiga, sem mexer na original", () => {
    const ordenadas = ordenarPorData([antiga, nova]);
    expect(ordenadas.map((e) => e.id)).toEqual(["nov", "out"]);
    expect(ordenadas[1].novidades.map((n) => n.id)).toEqual(["b", "a"]);
    expect(antiga.novidades.map((n) => n.id)).toEqual(["a", "b"]);
  });

  it("conta as notas das edições publicadas depois da data vista; sem data, todas", () => {
    expect(contarNaoVistas([antiga, nova], null)).toBe(4);
    expect(contarNaoVistas([antiga, nova], "2026-10-30")).toBe(2);
    expect(contarNaoVistas([antiga, nova], dataMaisNova([antiga, nova]))).toBe(0);
  });

  it("uma nota com data de produção anterior à última vista ainda é nova se sair numa edição depois dela", () => {
    const seguinte = edicao("dez", "2026-12-20", [nota("e", "2026-11-20")]);
    const vista = dataMaisNova([antiga, nova]);
    expect(contarNaoVistas([antiga, nova, seguinte], vista)).toBe(1);
  });

  it("a data mais nova é a da edição mais recente", () => {
    expect(dataMaisNova([antiga, nova])).toBe("2026-11-27");
    expect(dataMaisNova([])).toBeNull();
  });

  it("filtra por origem", () => {
    const todas = [...antiga.novidades, ...nova.novidades];
    expect(filtrarPorOrigem(todas, "tudo")).toHaveLength(4);
    expect(filtrarPorOrigem(todas, "pedido").map((n) => n.id)).toEqual(["b", "d"]);
    expect(filtrarPorOrigem(todas, "correcao").map((n) => n.id)).toEqual(["c"]);
  });

  it("conta os pedidos de cliente", () => {
    expect(contarPedidos([antiga, nova])).toEqual({ pedidos: 2, total: 4 });
  });
});
