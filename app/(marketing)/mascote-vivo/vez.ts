/**
 * Só existe um mascote: enquanto ele puxa a borda da seção, o do título espera a vez para entrar.
 */
let ocupado = false;
const esperando = new Set<() => void>();

export function ocupar() {
  ocupado = true;
}

export function liberar() {
  ocupado = false;
  const agora = [...esperando];
  esperando.clear();
  agora.forEach((chamar) => chamar());
}

/** Chama já, ou assim que ele soltar a borda. Devolve o cancelamento. */
export function naVez(chamar: () => void) {
  if (ocupado) esperando.add(chamar);
  else chamar();
  return () => void esperando.delete(chamar);
}
