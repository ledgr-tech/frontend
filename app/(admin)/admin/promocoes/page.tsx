import { notFound } from "next/navigation";
import { redirecionarNoApp } from "@/lib/rotas-servidor";
import { listarPromocoes } from "../acoes";
import { FalhaDoPainel } from "../falha";
import { NavDoAdmin, Paginacao } from "../navegacao";
import { POR_PAGINA } from "../situacao";
import { datasDaPromocao } from "../promocao";
import { PainelDePromocoes } from "./painel";

export default async function PromocoesPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const n = Number((await searchParams).pagina);
  const pagina = Number.isSafeInteger(n) && n > 0 ? n : 1;
  const r = await listarPromocoes(pagina);
  if (!r.ok && r.status === 401) await redirecionarNoApp("/login");
  if (!r.ok && r.status === 403) notFound();
  return (
    <div className="adm-pilha">
      <NavDoAdmin atual="/admin/promocoes" />
      <header>
        <div className="det-kicker">Painel interno</div>
        <h1 className="tela-titulo">Promoções por plano</h1>
      </header>
      {!r.ok ? (
        r.status === 404 ? (
          <p role="alert">As promoções ainda não estão disponíveis neste ambiente.</p>
        ) : (
          <FalhaDoPainel oQue="as promoções" falha={r} />
        )
      ) : (
        <>
          <PainelDePromocoes itens={r.dados.itens} {...datasDaPromocao(new Date())} />
          {r.dados.total > POR_PAGINA && (
            <Paginacao
              pagina={pagina}
              offset={(pagina - 1) * POR_PAGINA}
              quantos={r.dados.itens.length}
              total={r.dados.total}
              nome="promoções"
              endereco={(p) => `/admin/promocoes?pagina=${p}`}
            />
          )}
        </>
      )}
    </div>
  );
}
