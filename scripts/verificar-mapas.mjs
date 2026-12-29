import { readdirSync } from "node:fs";

// O Sentry pode gerar mapas durante o build. Só os que sobrarem na pasta pública são um problema.
const mapa = readdirSync(".next/static", { recursive: true }).find((arquivo) => arquivo.endsWith(".map"));
if (mapa) {
  throw new Error(`O build deixou um source map público em .next/static/${mapa}`);
}
