import type { ReactNode } from "react";
import { TransicaoDeTela } from "../../transicao-de-tela";

export default function Template({ children }: { children: ReactNode }) {
  return <TransicaoDeTela>{children}</TransicaoDeTela>;
}
