import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/** O que já engordou o JavaScript inicial sem ninguém ver (rodada 3 de desempenho, 16/12): um import basta para voltar. */

const RAIZ = process.cwd();
const arquivos = (pasta: string): string[] =>
  readdirSync(join(RAIZ, pasta), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name) && !e.name.includes(".test."))
    .map((e) => join(e.parentPath, e.name));
const nome = (arquivo: string) => relative(RAIZ, arquivo).replaceAll("\\", "/");
const codigo = [...arquivos("app"), ...arquivos("lib"), join(RAIZ, "instrumentation-client.ts")];

/** Tudo o que `arquivo` traz por import estático; o que vem por import() fica de fora, como no pacote. */
function alcance(arquivo: string, vistos = new Set<string>(), pacotes = new Set<string>()) {
  if (vistos.has(arquivo)) return pacotes;
  vistos.add(arquivo);
  const texto = readFileSync(arquivo, "utf8");
  if (/^\s*["']use server["']/.test(texto)) return pacotes;
  for (const [, tipo, alvo] of texto.matchAll(/^(?:import|export)(\s+type)?\s[^"';]*?["']([^"']+)["']/gm)) {
    if (tipo) continue;
    if (!/^(\.|@\/)/.test(alvo)) {
      pacotes.add(alvo);
      continue;
    }
    const base = alvo.startsWith("@/") ? join(RAIZ, alvo.slice(2)) : join(dirname(arquivo), alvo);
    const achado = [".tsx", ".ts", "/index.ts"].map((fim) => base + fim).find(existsSync);
    if (achado) alcance(achado, vistos, pacotes);
  }
  return pacotes;
}

describe("o que não pode voltar ao JavaScript inicial", () => {
  it("o m do Motion vem de motion/react-m: de motion/react ele traz arrastar e layout junto", () => {
    const errados = codigo.filter((a) => /import\s*\{[^}]*\b(m|motion)\b(?!\w)[^}]*\}\s*from\s*"motion\/react"/.test(readFileSync(a, "utf8")));
    expect(errados.map(nome)).toEqual([]);
  });

  it("o Sentry do navegador só entra pelo lib/sentry-navegador.ts: um import() direto leva o SDK inteiro", () => {
    expect(codigo.filter((a) => /import\(\s*"@sentry\//.test(readFileSync(a, "utf8"))).map(nome)).toEqual([]);
    expect([...alcance(join(RAIZ, "instrumentation-client.ts"))]).not.toContain("@sentry/nextjs");
  });

  it("o login abre sem a biblioteca de animação", () => {
    const pacotes = [...alcance(join(RAIZ, "app/(auth)/login/page.tsx"))];
    expect(pacotes).toContain("react");
    expect(pacotes.filter((p) => p.startsWith("motion"))).toEqual([]);
  });
});
