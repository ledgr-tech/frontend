import type { ReactNode } from "react";
import "../estilos/telas.css";
import "../estilos/site.css";

/** Só traz os estilos da landing e das páginas legais (scripts/estilos-por-rota.mjs). */
export default function MarketingLayout({ children }: { children: ReactNode }) {
  return children;
}
