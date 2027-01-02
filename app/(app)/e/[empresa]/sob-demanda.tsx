"use client";

import { useEffect, useState, type ComponentType, type ReactNode } from "react";

/**
 * Um pedaço de tela fora do JavaScript da abertura: baixa quando aparece pela primeira vez, ou antes, por `preparar()`.
 * No lugar do `next/dynamic`, que leva a falha do download (rede, deploy novo no meio) ao error.tsx e derruba a tela com
 * o que a pessoa escreveu nela: aqui a falha fica no lugar do pedaço. `moldura` desenha esse lugar enquanto ele não chega.
 */
export function sobDemanda<P extends object>(
  importar: () => Promise<ComponentType<P>>,
  moldura: (props: P, falha: ReactNode) => ReactNode = (_, falha) => falha,
) {
  let pronto: ComponentType<P> | null = null;
  const preparar = async () => {
    pronto ??= await importar();
  };

  function SobDemanda(props: P) {
    const [Pedaco, setPedaco] = useState(() => pronto);
    const [falhou, setFalhou] = useState(false);
    useEffect(() => {
      if (Pedaco || falhou) return;
      let vigente = true;
      preparar().then(
        () => vigente && setPedaco(() => pronto),
        () => vigente && setFalhou(true),
      );
      return () => {
        vigente = false;
      };
    }, [Pedaco, falhou]);

    if (Pedaco) return <Pedaco {...props} />;
    return moldura(
      props,
      falhou && (
        <p role="alert">
          Não foi possível carregar esta parte da tela. Tente de novo ou recarregue a página.{" "}
          <button type="button" className="btn btn-secondary" onClick={() => setFalhou(false)}>
            Tentar de novo
          </button>
        </p>
      ),
    );
  }

  return Object.assign(SobDemanda, { preparar });
}
