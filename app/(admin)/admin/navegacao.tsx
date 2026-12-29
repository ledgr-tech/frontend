import Link from "next/link";
import { POR_PAGINA } from "./situacao";

export const SECOES = [
  { href: "/admin", rotulo: "Contas" },
  { href: "/admin/estados", rotulo: "Estados" },
  { href: "/admin/pagamentos", rotulo: "Pagamentos" },
  { href: "/admin/cancelamentos", rotulo: "Cancelamentos" },
  { href: "/admin/promocoes", rotulo: "Promoções" },
  { href: "/admin/vencimentos", rotulo: "Vencimentos" },
] as const;

/** As telas do painel interno (#222 e #236), como links no controle segmentado. */
export function NavDoAdmin({ atual }: { atual: (typeof SECOES)[number]["href"] }) {
  return (
    // nome próprio na transição, como o menu do app: as abas do esqueleto e as da tela piscavam ao se trocar
    <nav aria-label="Painel interno" className="pills segmentado adm-folga-baixo-16" style={{ viewTransitionName: "abas-do-painel" }}>
      {SECOES.map((s) => (
        <Link prefetch={false} key={s.href} href={s.href} className="pill" aria-current={s.href === atual ? "page" : undefined}>
          {s.rotulo}
        </Link>
      ))}
    </nav>
  );
}

/** O rodapé da tabela: "1 a 20 de 53 contas" e Anterior/Próxima, `endereco(pagina)` montando o link. */
export function Paginacao({
  pagina,
  offset,
  quantos,
  total,
  nome,
  endereco,
}: {
  pagina: number;
  offset: number;
  quantos: number;
  total: number;
  nome: string;
  endereco: (pagina: number) => string;
}) {
  return (
    <nav
      aria-label="Páginas"
      className="adm-rodape-tabela"
    >
      <span>{`${offset + 1} a ${offset + quantos} de ${total} ${nome}`}</span>
      <span className="adm-linha">
        {pagina > 1 ? (
          <Link prefetch={false} className="btn btn-ghost" href={endereco(pagina - 1)}>
            Anterior
          </Link>
        ) : (
          <span className="btn btn-ghost adm-desligado" aria-disabled="true">
            Anterior
          </span>
        )}
        {pagina * POR_PAGINA < total ? (
          <Link prefetch={false} className="btn btn-secondary" href={endereco(pagina + 1)}>
            Próxima
          </Link>
        ) : (
          <span className="btn btn-secondary adm-desligado" aria-disabled="true">
            Próxima
          </span>
        )}
      </span>
    </nav>
  );
}
