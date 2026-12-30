"use client";

import { useSyncExternalStore } from "react";

const CONSULTA_TOQUE = "(pointer: coarse)";

function observarToque(atualizar: () => void) {
  const consulta = window.matchMedia?.(CONSULTA_TOQUE);
  consulta?.addEventListener?.("change", atualizar);
  return () => consulta?.removeEventListener?.("change", atualizar);
}

function lerToque() {
  return window.matchMedia?.(CONSULTA_TOQUE).matches ?? false;
}

/** No toque o gesto é o toque duplo; no mouse, o clique duplo. Começa no clique para o HTML do servidor bater. */
export function useGestoDuplo(): "Clique" | "Toque" {
  return useSyncExternalStore(observarToque, () => (lerToque() ? "Toque" : "Clique"), () => "Clique");
}
