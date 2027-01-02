import { useEffect } from "react";

/**
 * O código do link do e-mail (`#token=`). Sai do endereço, para não ficar na barra nem no histórico, e só com a
 * página já montada: antes disso o roteador do Next não vê a troca, guarda o endereço com o código e o regrava
 * quando uma ação mexe nos cookies, e o Voltar até esta página muda o endereço sem mudar a tela.
 */
export function lerTokenDoLink() {
  const { hash, pathname, search } = window.location;
  if (hash) setTimeout(() => window.history.replaceState(null, "", pathname + search));
  return new URLSearchParams(hash.slice(1)).get("token") ?? "";
}

/** O link colado de novo na mesma aba só troca o fragmento, e o navegador não recarrega: sem isto, nada aconteceria. */
export function useLinkNaMesmaAba() {
  useEffect(() => {
    const recarregar = () => {
      if (window.location.hash.startsWith("#token=")) window.location.reload();
    };
    window.addEventListener("hashchange", recarregar);
    return () => window.removeEventListener("hashchange", recarregar);
  }, []);
}
