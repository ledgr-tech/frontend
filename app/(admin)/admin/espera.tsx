"use client";

import { usePathname } from "next/navigation";
import { Suspense, useState, useSyncExternalStore, type ReactNode } from "react";
import { EsqueletoTela } from "../../(app)/e/[empresa]/esqueleto";
import { TelaCarregada } from "../../transicao-de-tela";
import { NavDoAdmin, SECOES } from "./navegacao";

const semAvisos = () => () => {};

/** As abas já na tela pedida (a de uma conta não as tem) e a forma do que vai chegar. */
function Esqueleto() {
  const caminho = usePathname();
  const secao = SECOES.find((s) => s.href === caminho);
  return (
    <>
      {secao && <NavDoAdmin atual={secao.href} />}
      <EsqueletoTela />
    </>
  );
}

/**
 * O esqueleto na troca de telas do painel, no lugar de um `loading.tsx`. Na abertura direta não há esqueleto: o
 * Suspense faria o Next começar a resposta com 200 antes de o backend dizer quem é operador, e a recusa deixaria de
 * ser 404. Ali é o navegador que mostra que está carregando.
 */
export function Espera({ children }: { children: ReactNode }) {
  // uma por endereço: o template não remonta entre a conta e os pagamentos dela, e um segundo, só para as duas,
  // mostrava dois esqueletos seguidos ao abrir uma conta
  return <EsperaDaTela key={usePathname()}>{children}</EsperaDaTela>;
}

function EsperaDaTela({ children }: { children: ReactNode }) {
  const jaNoNavegador = useSyncExternalStore(semAvisos, () => true, () => false);
  // o valor da montagem, falso no servidor e na hidratação: mudar depois remontaria a tela aberta
  const [naTroca] = useState(jaNoNavegador);
  if (!naTroca) return children;
  return (
    <Suspense fallback={<Esqueleto />}>
      <TelaCarregada>{children}</TelaCarregada>
    </Suspense>
  );
}
