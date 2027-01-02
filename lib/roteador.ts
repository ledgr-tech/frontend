"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useEmpresaAtiva } from "./empresa-ativa";
import { caminhoDoLogin, comEmpresa } from "./rotas";
import { SESSAO_VENCIDA } from "./sessao-vencida";

type Opcoes = Parameters<ReturnType<typeof useRouter>["push"]>[1];

/**
 * O `useRouter` do Next para dentro do app: `push`, `replace` e `prefetch` prefixam as telas da empresa
 * com a empresa da aba, como o `LinkDoApp`; um caminho que já tem `/e/<uuid>` segue como veio (é assim
 * que o seletor leva a outra empresa). Ao login, leva junto a tela aberta, e entrar volta a ela (#714).
 * `refresh` e `back` passam direto.
 */
export function useRoteador() {
  const router = useRouter();
  const empresa = useEmpresaAtiva()?.id;
  return useMemo(() => {
    const alvo = (href: string) => {
      if (href === "/login") return caminhoDoLogin(`${window.location.pathname}${window.location.search}`);
      return empresa ? comEmpresa(empresa, href) : href;
    };
    return {
      // as opções vão só quando existem: quem confere a chamada de um argumento (os testes do app) segue valendo
      push: (href: string, opcoes?: Opcoes) => {
        // as telas do app só mandam ao login quando o backend recusa a sessão
        if (href === "/login") window.dispatchEvent(new Event(SESSAO_VENCIDA));
        if (opcoes) router.push(alvo(href), opcoes);
        else router.push(alvo(href));
      },
      replace: (href: string, opcoes?: Opcoes) => (opcoes ? router.replace(alvo(href), opcoes) : router.replace(alvo(href))),
      prefetch: (href: string) => router.prefetch(alvo(href)),
      refresh: () => router.refresh(),
      back: () => router.back(),
    };
  }, [router, empresa]);
}
