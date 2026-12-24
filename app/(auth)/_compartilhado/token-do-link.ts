/**
 * O token de um link de e-mail (`#token=...`: senha, troca de e-mail e convite), "" quando não veio. Vem no
 * fragmento, que o navegador não manda ao servidor, e sai da barra de endereço na mesma hora, sem ficar no
 * histórico. Só a primeira chamada o encontra: quem chama guarda o valor e não lê de novo.
 */
export function lerTokenDoLink(): string {
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
  if (window.location.hash) {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  return token;
}
