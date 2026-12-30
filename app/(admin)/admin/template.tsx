import type { ReactNode } from "react";
import { TransicaoDeTela } from "../../transicao-de-tela";
import { Espera } from "./espera";

export default function Template({ children }: { children: ReactNode }) {
  return (
    <TransicaoDeTela>
      <Espera>{children}</Espera>
    </TransicaoDeTela>
  );
}
