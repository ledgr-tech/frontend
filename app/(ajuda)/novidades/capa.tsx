import Image from "next/image";
import type { Edicao } from "@/lib/novidades";
import { TelaDaDemonstracao } from "../ajuda/demonstracao";
import { PAGINAS } from "../ajuda/paginas";

export const mesEAno = (data: string) => {
  const texto = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${data}T00:00:00Z`));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

/**
 * A capa (opção D): o cartão creme com grão, a linha da edição mais nova, o título e a frase dela, e embaixo a
 * tela da edição numa janela cortada pela borda, com o jornaleiro espiando. Igual nos dois temas.
 * `novas` é null até o navegador dizer o que a pessoa já viu.
 */
export function Capa({ edicao, novas }: { edicao: Edicao; novas: number | null }) {
  // a página da Central de que esta captura é a capa: a demonstração dela mostra a mesma tela em HTML
  const pagina = PAGINAS.find((p) => p.capa.src === edicao.capa.imagem);
  const demonstracao = pagina?.demonstracao;
  const situacao = novas === null ? null : novas === 0 ? "tudo em dia" : `${novas} ${novas === 1 ? "nova" : "novas"} para você`;
  return (
    <header className="nov-capa">
      <div className="nov-banner nov-grao">
        <div className="nov-banner-texto">
          <p className="nov-capa-linha">
            Edição nº {edicao.numero} · {mesEAno(edicao.data)}
            {situacao && ` · ${situacao}`}
          </p>
          <h1 className="nov-capa-titulo titulo-misto">
            Novidades <em>do Ledgr</em>
          </h1>
          <p className="nov-capa-frase">{edicao.capa.frase}</p>
        </div>
        <div className="nov-janela">
          <div className="nov-janela-barra" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          {demonstracao ? (
            <TelaDaDemonstracao src={demonstracao} rotulo={edicao.capa.alt} />
          ) : (
            <Image
              src={edicao.capa.imagem}
              alt={edicao.capa.alt}
              width={pagina?.capa.largura ?? 1600}
              height={pagina?.capa.altura ?? 1000}
              sizes="(max-width: 920px) 100vw, 880px"
              preload
            />
          )}
        </div>
        <Image
          src="/mascotes/mascote-jornaleiro.webp"
          alt=""
          aria-hidden="true"
          width={1000}
          height={1000}
          sizes="150px"
          className="nov-jornaleiro"
        />
      </div>
    </header>
  );
}
