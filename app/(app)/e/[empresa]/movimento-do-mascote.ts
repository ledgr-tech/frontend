import { useSyncExternalStore } from "react";

const CHAVE = "ledgr_mascote_estatico";
const EVENTO = "ledgr:movimento-do-mascote";
let temporario: boolean | undefined;

function permitido() {
  if (temporario !== undefined) return temporario;
  try {
    return localStorage.getItem(CHAVE) !== "1";
  } catch {
    return false;
  }
}

function observar(atualizar: () => void) {
  window.addEventListener(EVENTO, atualizar);
  window.addEventListener("storage", atualizar);
  return () => {
    window.removeEventListener(EVENTO, atualizar);
    window.removeEventListener("storage", atualizar);
  };
}

// A preferência é deste navegador. O servidor ainda não sabe qual imagem baixar.
export function useMovimentoDoMascote() {
  return useSyncExternalStore<boolean | null>(observar, permitido, () => null);
}

export function permitirMovimentoDoMascote(animar: boolean) {
  try {
    if (animar) localStorage.removeItem(CHAVE);
    else localStorage.setItem(CHAVE, "1");
    temporario = undefined;
  } catch {
    temporario = animar;
  }
  window.dispatchEvent(new Event(EVENTO));
}
