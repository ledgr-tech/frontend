import type { ReactNode } from "react";
import { TransicaoDeTela } from "../transicao-de-tela";

// entre Novidades e as páginas da Central, a mesma troca suave das telas do app; a barra de vidro fica parada
export default function Template({ children }: { children: ReactNode }) {
  return <TransicaoDeTela>{children}</TransicaoDeTela>;
}
