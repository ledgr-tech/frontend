/**
 * No Next 16, a Server Action que termina em `redirect()` ou `signOut({ redirectTo })` rejeita a promessa
 * no cliente com o redirect enquanto a página já está trocando: a action deu certo, não é falha.
 */
// shortcut: lê o `digest` NEXT_REDIRECT;… do Next em vez de `unstable_rethrow` (os testes mocam next/navigation); rever se o Next mudar o formato
export function ehRedirectDoNext(erro: unknown): boolean {
  const digest = (erro as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT;");
}
