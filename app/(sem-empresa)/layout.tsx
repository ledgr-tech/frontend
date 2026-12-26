import "@/app/estilos/telas.css";
import "@/app/estilos/app.css";
import type { ReactNode } from "react";

/** Só traz as folhas de estilo do app: `/acesso-empresas` usa as classes dele, fora do layout da empresa. */
export default function SemEmpresaLayout({ children }: { children: ReactNode }) {
  return children;
}
