import { Suspense } from "react";
import type { PrecoDoPlano } from "@/lib/assinatura";
import { Reveal } from "@/app/reveal";
import { ReguaQueMede } from "./regua-que-mede";

type Precificados = PrecoDoPlano[] | null;

async function ReguaQuandoChegar({ precos }: { precos: Promise<Precificados> }) {
  return <ReguaQueMede precos={await precos} />;
}

/** Os planos, logo abaixo do título de Preços: a escolha guiada pelo volume do mês (regua-que-mede.tsx). */
export function Precos({
  precos,
}: {
  /**
   * De `GET /assinatura/precos`; null sem cobrança ou com o backend fora, e a folha fica sem preço. A promessa é de
   * quando eles ainda não chegaram: a folha sai sem preço e os ganha depois.
   */
  precos: Precificados | Promise<Precificados>;
}) {
  return (
    <Reveal className="preco-regua">
      {precos instanceof Promise ? (
        <Suspense fallback={<ReguaQueMede precos={null} />}>
          <ReguaQuandoChegar precos={precos} />
        </Suspense>
      ) : (
        <ReguaQueMede precos={precos} />
      )}
    </Reveal>
  );
}
