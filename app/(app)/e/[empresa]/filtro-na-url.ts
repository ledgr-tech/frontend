"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Uma escolha da tela (o filtro, a ordem) guardada no endereço (#714): voltar, recarregar ou mandar o link abre no
 * mesmo recorte. Só opções fixas passam por aqui: a busca leva descrição e valor de lançamento, que não vão ao
 * endereço. O estado responde ao clique na hora; o endereço vem por `replaceState`, que o Next leva ao
 * `useSearchParams` sem buscar a tela de novo, e o histórico do navegador não ganha um passo por clique.
 *
 * shortcut: o roteador guarda a busca antiga, e o `router.refresh()` seguinte volta ao topo (com o detalhe da linha
 * aberto, recarrega a página); se uma tela com filtro passar a se reler sozinha, trocar por `router.replace`.
 */
export function useFiltroNaUrl<T extends string>(nome: string, opcoes: readonly T[], padrao: T) {
  const pedida = useSearchParams().get(nome);
  const daUrl = opcoes.find((opcao) => opcao === pedida);
  const [lida, setLida] = useState(daUrl);
  const [escolhida, setEscolhida] = useState(daUrl ?? padrao);
  // um link para esta mesma tela (o das linhas não lidas) muda o endereço sem remontá-la
  if (lida !== daUrl) {
    setLida(daUrl);
    setEscolhida(daUrl ?? padrao);
  }

  function escolher(proxima: T) {
    setEscolhida(proxima);
    const busca = new URLSearchParams(window.location.search);
    if (proxima === padrao) busca.delete(nome);
    else busca.set(nome, proxima);
    const query = busca.toString();
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }

  return [escolhida, escolher] as const;
}
