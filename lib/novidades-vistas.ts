import { chaveDoDono } from "./chave-do-dono";

/**
 * Até que data a pessoa já viu as Novidades ("Marcar como visto"): a data da nota mais nova, por pessoa, no
 * navegador, como `preferenciasLocais` (`lib/preferencias.ts`).
 */
// ponytail: só no navegador até o backend aceitar o campo em /me/preferencias (um campo que ele não conhece volta 422 e derruba os tutoriais)

const CHAVE = "ledgr:novidades-vistas";
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** A data vista, ou null quando nunca viu (ou sem armazenamento: aí tudo conta como novo). */
export function novidadesVistasEm(dono: string): string | null {
  if (!dono) return null;
  try {
    const valor = window.localStorage.getItem(chaveDoDono(CHAVE, dono));
    return valor && DATA_ISO.test(valor) ? valor : null;
  } catch {
    // aba privada ou armazenamento bloqueado: só não lembra
    return null;
  }
}

export function marcarNovidadesComoVistas(dono: string, data: string): void {
  if (!dono || !DATA_ISO.test(data)) return;
  try {
    window.localStorage.setItem(chaveDoDono(CHAVE, dono), data);
  } catch {
    // sem armazenamento: vale até recarregar
  }
}
