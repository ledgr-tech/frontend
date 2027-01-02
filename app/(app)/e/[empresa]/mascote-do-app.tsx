"use client";

import Image from "next/image";
import { useState } from "react";
import { useMovimentoDoMascote } from "./movimento-do-mascote";

const imagens = {
  acenar: "/mascotes/mascote-bandeira.webp",
  comemorar: "/mascotes/medalha-comemorando.png",
};

/** Um gesto curto por abertura. O navegador escolhe a imagem antes de fazer o pedido. */
export function MascoteDoApp({ gesto }: { gesto: keyof typeof imagens }) {
  const animar = useMovimentoDoMascote();
  const [falhou, setFalhou] = useState(false);
  // A confirmação da assinatura pode vir no HTML do servidor. Reserve a caixa sem
  // antecipar o download da medalha se o navegador for mostrar o gesto.
  if (animar === null) return <span className="comemoracao-medalha" aria-hidden="true" />;
  return (
    <picture className="comemoracao-medalha">
      {animar && !falhou && (
        <source
          media="(prefers-reduced-motion: no-preference)"
          type="image/webp"
          srcSet={`/mascotes/app-${gesto}.webp`}
        />
      )}
      <Image
        src={imagens[gesto]}
        alt=""
        width={132}
        height={132}
        loading="eager"
        onError={() => setFalhou(true)}
      />
    </picture>
  );
}
