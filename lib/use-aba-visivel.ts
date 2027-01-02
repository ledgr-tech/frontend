"use client";

import { useSyncExternalStore } from "react";

function ouvir(avisar: () => void) {
  document.addEventListener("visibilitychange", avisar);
  return () => document.removeEventListener("visibilitychange", avisar);
}

export function useAbaVisivel() {
  return useSyncExternalStore(ouvir, () => !document.hidden, () => true);
}
