import "@/app/estilos/telas.css";
import "@/app/estilos/app.css";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import { redirecionarNoApp } from "@/lib/rotas-servidor";

// a equipe do Ledgr, não buscador (o robots.ts também fecha /admin)
export const metadata: Metadata = { title: "Painel interno · Ledgr", robots: { index: false, follow: false } };

/**
 * A casca do painel interno (#222): fora do app dos clientes, sem o menu nem a empresa ativa. Pede sessão
 * como o app; quem é operador o backend decide a cada chamada, e as páginas respondem 404 aos demais.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const sessao = await auth();
  if (!sessao?.user?.email) return redirecionarNoApp("/login");
  return (
    // o .app-shell é a grade do menu + conteúdo; aqui só interessam os tokens dele, sem a coluna do menu
    <div className="app-shell adm-bloco">
      <main className="adm-pagina">
        <div className="adm-direita">
          <Link prefetch={false} href="/visao-geral" className="btn btn-ghost">
            Voltar ao Ledgr
          </Link>
        </div>
        {children}
      </main>
    </div>
  );
}
