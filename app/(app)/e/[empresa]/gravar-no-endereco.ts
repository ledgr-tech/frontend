/**
 * Põe, troca ou tira (`null`) um parâmetro do endereço, sem mexer nos outros. Com o `window.history.state` em
 * `estado`, o Next não percebe a troca: o `useSearchParams` não muda, e uma navegação em curso segue (avisado, ele a
 * largaria).
 *
 * Em arquivo próprio: o menu, que está em toda tela, também usa, e levaria junto o `useFiltroNaUrl`.
 */
export function gravarNoEndereco(nome: string, valor: string | null, estado: unknown = null) {
  const busca = new URLSearchParams(window.location.search);
  if (busca.get(nome) === valor) return;
  if (valor === null) busca.delete(nome);
  else busca.set(nome, valor);
  const query = busca.toString();
  const { pathname, hash } = window.location;
  window.history.replaceState(estado, "", pathname + (query ? `?${query}` : "") + hash);
}
