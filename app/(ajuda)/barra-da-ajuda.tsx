"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogoBarras } from "../(app)/e/[empresa]/logo-barras";
import { paraOndeVoltar } from "./ajuda/voltar";
import { TROCA_DE_SISTEMA } from "../transicao-de-tela";

/**
 * O menu da Central de ajuda e das Novidades: uma pílula de vidro flutuante com as duas seções (a aberta
 * escura, `aria-current`) e a única saída, "Voltar ao Ledgr". No celular, o logo sem a palavra, "Ajuda" e
 * "Voltar" (o "ao Ledgr" fica só para o leitor de tela).
 */
export function BarraDaAjuda() {
  const router = useRouter();
  const caminho = usePathname();
  const atual = (secao: string) => (caminho === secao || caminho.startsWith(`${secao}/`) ? "page" : undefined);

  return (
    // o contêiner sticky tem altura 0 para o conteúdo passar por baixo do vidro
    <header className="ajd-barra">
      <nav className="ajd-barra-menu" aria-label="Ajuda e novidades">
        <span className="ajd-barra-marca">
          <LogoBarras className="app-logo" />
          <span className="ajd-barra-palavra">Ledgr</span>
        </span>
        <Link href="/novidades" className="ajd-barra-link" aria-current={atual("/novidades")}>
          Novidades
        </Link>
        <Link href="/ajuda" className="ajd-barra-link" aria-current={atual("/ajuda")} aria-label="Central de ajuda">
          <span className="ajd-barra-longo">Central de ajuda</span>
          <span className="ajd-barra-curto" aria-hidden="true">
            Ajuda
          </span>
        </Link>
        <Link
          href="/visao-geral"
          className="ajd-barra-link ajd-barra-voltar"
          onClick={(evento) => {
            evento.preventDefault();
            router.push(paraOndeVoltar(), { transitionTypes: [TROCA_DE_SISTEMA] });
          }}
        >
          Voltar <span className="ajd-barra-ao">ao Ledgr</span>
        </Link>
      </nav>
    </header>
  );
}
