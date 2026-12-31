// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

// o script roda sozinho, como no `postbuild`, dentro de uma pasta de build de mentira
const SCRIPT = resolve(__dirname, "verificar-mapas.mjs");
let pasta: string;
beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), "ledgr-mapas-"));
  mkdirSync(join(pasta, ".next/static/chunks"), { recursive: true });
  mkdirSync(join(pasta, ".next/server"), { recursive: true });
  writeFileSync(join(pasta, ".next/static/chunks/app.js"), "");
  writeFileSync(join(pasta, ".next/server/app.js.map"), "");
});
afterEach(() => rmSync(pasta, { recursive: true, force: true }));

const verificar = () => spawnSync(process.execPath, [SCRIPT], { cwd: pasta, encoding: "utf8" });

it("aprova o build sem mapa na pasta pública; o do servidor não conta", () => {
  expect(verificar().status).toBe(0);
});

it("reprova o build com um mapa em qualquer nível da pasta pública, e diz qual", () => {
  writeFileSync(join(pasta, ".next/static/chunks/app.js.map"), "");

  const { status, stderr } = verificar();
  expect(status).not.toBe(0);
  expect(stderr).toContain("app.js.map");
});

it("reprova quando não há build para conferir", () => {
  rmSync(join(pasta, ".next"), { recursive: true });

  expect(verificar().status).not.toBe(0);
});
