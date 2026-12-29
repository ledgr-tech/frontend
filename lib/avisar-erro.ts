"use client";

import { useEffect } from "react";

const carregarSentry = () => import("./sentry-navegador");

/**
 * Manda ao Sentry o erro que um error boundary engoliu (sem isto o SDK do navegador não o vê).
 * Pelo mesmo import tardio do `ligarSentryDepois`, para o SDK não pesar nas páginas.
 */
export function useAvisarErro(erro: unknown) {
  useEffect(() => {
    void carregarSentry().then((sentry) => sentry.captureException(erro)).catch(() => {}); // sem o SDK, não há a quem avisar
  }, [erro]);
}

/**
 * Liga o Sentry só depois de a página carregar e o navegador ficar livre, para o SDK não disputar a conexão e o
 * processador com a primeira tela. Os erros soltos de antes disso ficam guardados e vão assim que ele chega.
 */
export function ligarSentryDepois() {
  const antes: { erro: unknown; tipo: string }[] = [];
  // um erro em laço não pode encher a memória enquanto o SDK não chega
  const guardar = (erro: unknown, tipo: string) => void (antes.length < 20 && antes.push({ erro, tipo }));
  const aoErrar = (evento: ErrorEvent) => guardar(evento.error ?? evento.message, "onerror");
  const aoRejeitar = (evento: PromiseRejectionEvent) => guardar(evento.reason, "onunhandledrejection");
  window.addEventListener("error", aoErrar);
  window.addEventListener("unhandledrejection", aoRejeitar);

  const ligar = async () => {
    // um bloqueador pode barrar o SDK: sem ele, não há a quem avisar
    const sentry = await carregarSentry().catch(() => null);
    // daqui em diante quem ouve é o próprio SDK
    window.removeEventListener("error", aoErrar);
    window.removeEventListener("unhandledrejection", aoRejeitar);
    for (const { erro, tipo } of antes) sentry?.captureException(erro, { mechanism: { type: tipo, handled: false } });
  };
  // o Safari não tem requestIdleCallback
  const quandoLivre = () => (window.requestIdleCallback ? window.requestIdleCallback(() => void ligar(), { timeout: 5000 }) : setTimeout(() => void ligar(), 1500));
  if (document.readyState === "complete") quandoLivre();
  else window.addEventListener("load", quandoLivre, { once: true });
}
