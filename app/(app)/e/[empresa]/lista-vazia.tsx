import Image from "next/image";
import type { ReactNode } from "react";

/**
 * O vazio de uma lista que tem dados, mas não neste filtro ou nesta busca: o que falta, por que e a saída (ver
 * todas, limpar a busca). A tela sem dado nenhum é o `SemNada`.
 */
export function ListaVazia({ titulo, texto, children }: { titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <div className="lista-vazia">
      <Image src="/mascotes/mascote-lupa.png" alt="" width={977} height={1122} sizes="72px" />
      <div>
        <p className="lista-vazia-titulo">{titulo}</p>
        {texto && <p className="lista-vazia-texto">{texto}</p>}
        {children}
      </div>
    </div>
  );
}
