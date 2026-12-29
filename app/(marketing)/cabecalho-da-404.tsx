"use client";

import { lazy, Suspense } from "react";

// A 404 acompanha todas as rotas. Só carrega o menu do site quando o erro aparece.
const CabecalhoSite = lazy(() => import("./cabecalho-site").then(({ CabecalhoSite }) => ({ default: CabecalhoSite })));

export function CabecalhoDa404() {
  return (
    <Suspense fallback={null}>
      <CabecalhoSite foraDaLanding />
    </Suspense>
  );
}
