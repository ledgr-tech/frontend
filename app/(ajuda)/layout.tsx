import "@/app/estilos/telas.css";
import "@/app/estilos/app.css";
import "@/app/estilos/ajuda.css";
import type { ReactNode } from "react";
import { LucideProvider } from "lucide-react";
import { auth } from "@/auth";
import { redirecionarNoApp } from "@/lib/rotas-servidor";
import { MotionRoot } from "../reveal";
import { TRACO_ICONE } from "../(app)/e/[empresa]/traco-icone";
import { BarraDaAjuda } from "./barra-da-ajuda";

/**
 * A Central de ajuda como um sistema à parte: tela cheia, sem o menu e a barra do app, e só o
 * "Voltar ao Ledgr" para sair. Precisa da sessão como o app; o `app-shell` traz os tokens e o tema
 * escuro dele.
 */
export default async function AjudaLayout({ children }: { children: ReactNode }) {
  const sessao = await auth();
  if (!sessao?.user?.email) return redirecionarNoApp("/login");
  return (
    <LucideProvider strokeWidth={TRACO_ICONE}>
      <div className="app-shell ajd-sistema">
        <BarraDaAjuda />
        <MotionRoot revelar={false}>
          <main>{children}</main>
        </MotionRoot>
      </div>
    </LucideProvider>
  );
}
