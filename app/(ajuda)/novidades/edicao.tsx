import Image from "next/image";
import { LogoBarras } from "../../(app)/e/[empresa]/logo-barras";
import { ehNova, filtrarPorOrigem, type Edicao as DadosDaEdicao, type Origem } from "@/lib/novidades";
import { Nota } from "./nota";

/** "2026-12-01" → "1 de dezembro de 2026" */
const dataPorExtenso = (data: string) =>
  new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${data}T00:00:00Z`),
  );

/** A âncora da edição: a linha do tempo leva até ela. */
export const ancoraDaEdicao = (id: string) => `edicao-${id}`;

/**
 * Uma edição: a data, o título com o trecho em destaque, as pílulas (número e telas), a abertura em itálico e o
 * selo postal; depois as notas do filtro escolhido e, no fim, o logo entre duas linhas.
 * `vistaEm` undefined: o navegador ainda não disse o que a pessoa viu, e nenhuma nota aparece como nova.
 */
export function Edicao({
  edicao,
  filtro,
  giro,
  vistaEm,
  inicio,
}: {
  edicao: DadosDaEdicao;
  filtro: Origem | "tudo";
  giro: number;
  vistaEm: string | null | undefined;
  inicio: number;
}) {
  const notas = filtrarPorOrigem(edicao.novidades, filtro);
  const ancora = ancoraDaEdicao(edicao.id);
  return (
    <section id={ancora} className="nov-edicao" aria-labelledby={`${ancora}-titulo`}>
      <header className="nov-ed-cab">
        <p className="nov-ed-data">{dataPorExtenso(edicao.data)}</p>
        <h2 id={`${ancora}-titulo`} className="nov-ed-tit">
          {edicao.titulo.inicio} <em>{edicao.titulo.destaque}</em>
        </h2>
        <ul className="nov-ed-pilulas" aria-label="Nesta edição">
          <li data-numero>Edição nº {edicao.numero}</li>
          {edicao.telas.map((tela) => (
            <li key={tela}>{tela}</li>
          ))}
        </ul>
        <p className="nov-ed-abertura">{edicao.abertura}</p>
        <div className="nov-ed-selo" aria-hidden="true">
          <Image src="/mascotes/selo-postal.webp" alt="" width={1000} height={1000} sizes="116px" />
          <span>EDIÇÃO Nº {edicao.numero}</span>
        </div>
      </header>
      {notas.length > 0 ? (
        <div className="nov-ed-notas">
          {notas.map((nota, i) => (
            <Nota
              key={nota.id}
              nota={nota}
              ordem={i + 1}
              total={notas.length}
              nova={vistaEm !== undefined && ehNova(edicao, vistaEm)}
              posicao={inicio + i}
              giro={giro}
            />
          ))}
        </div>
      ) : (
        <p className="nov-ed-vazia">Nada deste tipo nesta edição.</p>
      )}
      <div className="nov-quebra" aria-hidden="true">
        <i />
        <LogoBarras className="nov-quebra-logo" sizes="24px" />
        <i />
      </div>
    </section>
  );
}
