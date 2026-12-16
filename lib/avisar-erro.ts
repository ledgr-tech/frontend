"use client";

import { useEffect } from "react";

const carregarSentry = () => import("./sentry-navegador");

/**
 * Manda ao Sentry o erro que um error boundary engoliu (sem isto o SDK do navegador não o vê).
 * Pelo mesmo import tardio do `ligarSentryDepois`, para o SDK não pesar nas páginas.
 */
export function useAvisarErro(erro: unknown) {
  useEffect(() => {
    void carregarSentry().then((sentry) => sentry.captureException(erro));
  }, [erro]);
}

/**
 * Liga o Sentry só depois de a página carregar e o navegador ficar livre, para o SDK não disputar a conexão e o
 * processador com a primeira tela. Os erros soltos de antes disso ficam guardados e vão assim que ele chega.
 */
export function ligarSentryDepois() {
  const antes: { erro: unknown; tipo: string }[] = [];
  const aoErrar = (evento: ErrorEvent) => void antes.push({ erro: evento.error ?? evento.message, tipo: "onerror" });
  const aoRejeitar = (evento: PromiseRejectionEvent) => void antes.push({ erro: evento.reason, tipo: "onunhandledrejection" });
  window.addEventListener("error", aoErrar);
  window.addEventListener("unhandledrejection", aoRejeitar);

  const ligar = async () => {
    const sentry = await carregarSentry();
    // daqui em diante quem ouve é o próprio SDK
    window.removeEventListener("error", aoErrar);
    window.removeEventListener("unhandledrejection", aoRejeitar);
    for (const { erro, tipo } of antes) sentry.captureException(erro, { mechanism: { type: tipo, handled: false } });
  };
  // o Safari não tem requestIdleCallback
  const quandoLivre = () => (window.requestIdleCallback ? window.requestIdleCallback(() => void ligar(), { timeout: 5000 }) : setTimeout(() => void ligar(), 1500));
  if (document.readyState === "complete") quandoLivre();
  else window.addEventListener("load", quandoLivre, { once: true });
}
