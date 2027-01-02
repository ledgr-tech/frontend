import { fileURLToPath } from "node:url";

const config = {
  plugins: {
    // o caminho inteiro: o Turbopack não resolve um relativo a este arquivo
    [fileURLToPath(new URL("./scripts/estilos-por-rota.mjs", import.meta.url))]: {},
    "@tailwindcss/postcss": {},
  },
};

export default config;
