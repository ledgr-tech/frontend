"use client";

// Fora do reveal.tsx de propósito: o login só precisa desta preferência, e pelo reveal baixava a biblioteca Motion inteira.
import { useSyncExternalStore } from "react";

const CONSULTA_MOVIMENTO = "(prefers-reduced-motion: reduce)";

function observarMovimento(atualizar: () => void) {
  const consulta = window.matchMedia?.(CONSULTA_MOVIMENTO);
  consulta?.addEventListener?.("change", atualizar);
  return () => consulta?.removeEventListener?.("change", atualizar);
}

function lerMovimentoReduzido() {
  return window.matchMedia?.(CONSULTA_MOVIMENTO).matches ?? false;
}

// O HTML do servidor já chega parado, inclusive na primeira pintura de quem pediu menos movimento.
// Os players de cenas passam `noServidor = false`: nascem no primeiro quadro, como a maioria vai ver, e quem
// pediu menos movimento troca para o quadro parado sem transição (o CSS deles não tem).
export function useMovimentoReduzido(noServidor = true) {
  return useSyncExternalStore(observarMovimento, lerMovimentoReduzido, () => noServidor);
}
