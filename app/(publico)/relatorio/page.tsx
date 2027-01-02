import type { Metadata } from "next";
import { Visualizador } from "./visualizador";

// sem robôs e sem cache: o relatório de um cliente não vai para buscador (o backend manda o mesmo nos cabeçalhos)
// o nome da aba é do Visualizador, que sabe o mês e a empresa depois de abrir o link
export const metadata: Metadata = { title: null, robots: { index: false, follow: false } };

export default function RelatorioPublicoPage() {
  return <Visualizador />;
}
