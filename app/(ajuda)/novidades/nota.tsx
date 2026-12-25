import Link from "next/link";
import { ORIGENS, type Novidade } from "@/lib/novidades";
import { ImagemDaNota } from "./imagem-da-nota";

/** A cor do selo de cada origem: o pedido no dourado, a correção no verde, a função neutra. */
const TOM_DA_ORIGEM: Record<Novidade["origem"], string> = { pedido: "selo-atencao", funcao: "", correcao: "selo-ok" };

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "2026-12-01" → "1 dez" */
const diaCurto = (data: string) => `${Number(data.slice(8, 10))} ${MESES_CURTOS[Number(data.slice(5, 7)) - 1]}`;
const doisDigitos = (n: number) => String(n).padStart(2, "0");

/**
 * Uma nota, em uma coluna: o texto primeiro (origem, título, texto, como usar, para quem), depois a imagem da
 * tela e os links. `posicao` conta a nota na página inteira: a cascata da entrada e o lado da inclinação.
 */
export function Nota({
  nota,
  ordem,
  total,
  nova,
  posicao,
  giro,
}: {
  nota: Novidade;
  ordem: number;
  total: number;
  nova: boolean;
  posicao: number;
  giro: number;
}) {
  return (
    <article
      className="nov-nota"
      aria-labelledby={`nota-${nota.id}`}
      data-giro={giro % 2}
      style={{ animationDelay: `${Math.min(posicao, 5) * 60}ms` }}
    >
      <div className="nov-nota-fio" aria-hidden="true">
        <span>
          {doisDigitos(ordem)} / {doisDigitos(total)}
        </span>
        <i />
      </div>
      <div className="nov-nota-meta">
        <span className={`selo nov-origem ${TOM_DA_ORIGEM[nota.origem]}`}>{ORIGENS[nota.origem].rotulo}</span>
        <span className="nov-nota-quando">
          {diaCurto(nota.data)} · {nota.tela.nome}
        </span>
        {nova && <span className="nov-nova">Nova para você</span>}
      </div>
      <h3 id={`nota-${nota.id}`} className="nov-nota-titulo">
        {nota.titulo}
      </h3>
      <p className="nov-nota-texto">{nota.texto}</p>
      {nota.passos && nota.passos.length > 0 && (
        <div className="nov-passos">
          <p className="nov-rotulo">Como usar</p>
          <ol>
            {nota.passos.map((passo, i) => (
              <li key={passo}>
                <span aria-hidden="true">{i + 1}</span>
                <span>{passo}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {nota.quem && <p className="nov-quem">{nota.quem}</p>}
      <ImagemDaNota id={nota.id} figura={nota.figura} legenda={nota.legenda} inclinada={posicao % 2 ? "direita" : "esquerda"} />
      <div className="nov-nota-links">
        <Link href={nota.tela.caminho} className="nov-link">
          Abrir em {nota.tela.nome} <span aria-hidden="true">→</span>
        </Link>
        {nota.ajuda && (
          <Link href={nota.ajuda} className="nov-link-ajuda">
            Como funciona, na Central de ajuda
          </Link>
        )}
      </div>
    </article>
  );
}
