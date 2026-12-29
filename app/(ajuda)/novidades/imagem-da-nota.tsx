import type { CSSProperties } from "react";
import type { Figura } from "@/lib/novidades";
import { FiguraDaTela } from "../ajuda/demonstracao";
import { PAGINAS } from "../ajuda/paginas";

/** A altura máxima da imagem da nota, em px: um painel comprido ainda cabe na tela com o título da nota. */
const ALTURA_MAXIMA = 560;

/** No máximo do tamanho do app: maior que isso o texto da figura passa o da nota. Os 2 px são da borda. */
const larguraDaFigura = ({ largura, altura }: { largura: number; altura: number }) =>
  Math.round(Math.min((ALTURA_MAXIMA * largura) / altura, largura)) + 2;

/**
 * A imagem da nota, numa foto levemente inclinada (para um lado ou para o outro, alternando), com a legenda: a
 * réplica do app recortada no que a nota conta, gravada para ela (`novidades--figuras.json`) ou para a Central.
 */
export function ImagemDaNota({ id, figura, legenda, inclinada }: { id: string; figura: Figura; legenda: string; inclinada: "esquerda" | "direita" }) {
  const [pagina, funcao] = "central" in figura ? figura.central.split("#") : ["novidades", id];
  const tamanho = "central" in figura ? PAGINAS.find((p) => p.id === pagina)?.funcoes.find((f) => f.id === funcao)?.figura : figura;
  return (
    <figure className="nov-foto" data-inclinada={inclinada}>
      {/* novidades.test.ts garante a figura; sem ela, só a legenda */}
      {tamanho && (
        <div className="nov-foto-tela" style={{ "--largura": `${larguraDaFigura(tamanho)}px` } as CSSProperties}>
          <FiguraDaTela src={`/ajuda/${pagina}--figuras.json`} id={funcao} largura={tamanho.largura} altura={tamanho.altura} rotulo={legenda} />
        </div>
      )}
      <figcaption>{legenda}</figcaption>
    </figure>
  );
}
