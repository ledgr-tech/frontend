import type { ReactNode } from "react";
import "../estilos/acesso.css";

/** Só traz os estilos das telas de acesso (scripts/estilos-por-rota.mjs). */
export default function AcessoLayout({ children }: { children: ReactNode }) {
  return children;
}
