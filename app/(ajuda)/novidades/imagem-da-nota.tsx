import type { ReactNode } from "react";
import Image from "next/image";
import type { Figura, Ilustracao } from "@/lib/novidades";
import { FiguraDaTela, TelaDaDemonstracao } from "../ajuda/demonstracao";
import { PAGINAS } from "../ajuda/paginas";

/** O tamanho de uma captura de public/ajuda/: a da capa de uma página da Central. */
export function tamanhoDaCaptura(src: string): { largura: number; altura: number } {
  // ponytail: toda captura usada aqui é a capa de uma página da Central; 16:10 só se um dia não for
  return PAGINAS.find((pagina) => pagina.capa.src === src)?.capa ?? { largura: 1600, altura: 1000 };
}

/**
 * A demonstração da página da Central cuja capa é esta captura: a mesma tela em HTML, nítida e leve, no lugar
 * da imagem. Sem demonstração (uma página que ainda não foi gravada), fica a imagem.
 */
export function demonstracaoDaCaptura(src: string): string | undefined {
  return PAGINAS.find((pagina) => pagina.capa.src === src)?.demonstracao;
}

/** Como na Central: até 420 px de altura e no máximo 1,5× o tamanho no app. */
const larguraDaFigura = ({ largura, altura }: { largura: number; altura: number }) =>
  Math.round(Math.min((420 * largura) / altura, largura * 1.5));

/**
 * A imagem da nota, numa foto levemente inclinada (para um lado ou para o outro, alternando), com a legenda.
 * A figura da Central (a réplica do app), uma ilustração só com as classes do app ou a captura da tela.
 */
export function ImagemDaNota({ figura, legenda, inclinada }: { figura: Figura; legenda: string; inclinada: "esquerda" | "direita" }) {
  return (
    <figure className="nov-foto" data-inclinada={inclinada}>
      <Conteudo figura={figura} legenda={legenda} />
      <figcaption>{legenda}</figcaption>
    </figure>
  );
}

function Conteudo({ figura, legenda }: { figura: Figura; legenda: string }) {
  if ("central" in figura) {
    const [pagina, funcao] = figura.central.split("#");
    const tamanho = PAGINAS.find((p) => p.id === pagina)?.funcoes.find((f) => f.id === funcao)?.figura;
    // novidades.test.ts garante a seção com figura; sem ela, só a legenda
    if (!tamanho) return null;
    return (
      <div className="nov-foto-central" style={{ width: `min(100%, ${larguraDaFigura(tamanho)}px)` }}>
        <FiguraDaTela src={`/ajuda/${pagina}--figuras.json`} id={funcao} {...tamanho} rotulo={legenda} />
      </div>
    );
  }
  if ("captura" in figura) {
    const demonstracao = demonstracaoDaCaptura(figura.captura);
    if (demonstracao) return <TelaDaDemonstracao src={demonstracao} rotulo={legenda} className="nov-foto-captura" />;
    const tamanho = tamanhoDaCaptura(figura.captura);
    return (
      <Image
        src={figura.captura}
        alt={legenda}
        width={tamanho.largura}
        height={tamanho.altura}
        sizes="(max-width: 720px) 100vw, 680px"
        className="nov-foto-captura"
      />
    );
  }
  return <IlustracaoDaNota tipo={figura.ilustracao} rotulo={legenda} />;
}

/** Uma linha cinza no lugar de um texto ou valor: a ilustração nunca inventa dados. */
const Linha = ({ largura = "100%", forte }: { largura?: string; forte?: boolean }) => (
  <i className="nov-ilu-linha" data-forte={forte || undefined} style={{ width: largura }} />
);

const Marcada = () => (
  <span className="nov-ilu-caixa" data-marcada>
    <svg width="8" height="8" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M2 5.2 4.2 7.4 8 3" />
    </svg>
  </span>
);

const Lupa = () => (
  <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="7" cy="7" r="5" />
    <path d="m11 11 3.5 3.5" />
  </svg>
);

/** As miniaturas do protótipo (`Figura.dc.html`): os nomes dos botões e rótulos como estão na tela; o resto, linhas. */
const ILUSTRACOES: Record<Ilustracao, () => ReactNode> = {
  lote: () => (
    <div className="nov-ilu-pilha">
      <div className="nov-ilu-folha">
        {["100%", "62%", "48%"].map((largura) => (
          <div key={largura} className="nov-ilu-linha-tabela">
            <Marcada />
            <Linha largura={largura} />
            <span className="selo selo-atencao">Diverge</span>
          </div>
        ))}
      </div>
      <div className="nov-ilu-folha nov-ilu-faixa">
        <span className="nov-ilu-botao">Justificar as 3 linhas selecionadas</span>
      </div>
    </div>
  ),
  soma: () => (
    <div className="nov-ilu-folha nov-ilu-cartao">
      <div className="nov-ilu-colunas">
        <div>
          <span className="nov-ilu-rotulo">Banco</span>
          <Linha largura="80%" forte />
        </div>
        <div>
          <span className="nov-ilu-rotulo">Sistema</span>
          <Linha largura="80%" forte />
        </div>
      </div>
      <div className="nov-ilu-total">
        <span className="nov-ilu-rotulo">Diferença</span>
        <Linha largura="34%" forte />
      </div>
      <span className="selo selo-ok">Fecha: a diferença zera</span>
    </div>
  ),
  saldo: () => (
    <div className="nov-ilu-pilha nov-ilu-centro">
      <div className="nov-ilu-colunas">
        {(["banco", "sistema"] as const).map((lado) => (
          <div key={lado} className="nov-ilu-folha nov-ilu-cartao" data-lado={lado}>
            <strong>{lado === "banco" ? "Banco" : "Sistema"}</strong>
            <Linha />
            <Linha largura="80%" />
            <span className="nov-ilu-rotulo">Saldo final</span>
            <Linha largura="70%" forte />
          </div>
        ))}
      </div>
      <span className="selo selo-ok">Saldos finais batem</span>
    </div>
  ),
  busca: () => (
    <div className="nov-ilu-pilha">
      <div className="nov-ilu-colunas nov-ilu-meio">
        <span className="nov-ilu-busca">
          <Lupa />
          <Linha largura="40%" />
        </span>
        <span className="nov-ilu-opcao">
          <Marcada />
          Ocultar conferidas
        </span>
      </div>
      <div className="nov-ilu-folha">
        {["100%", "40%"].map((largura) => (
          <div key={largura} className="nov-ilu-linha-tabela">
            <Linha largura="18%" />
            <Linha largura={largura} />
          </div>
        ))}
      </div>
    </div>
  ),
  topo: () => (
    <div className="nov-ilu-pilha">
      <span className="nov-ilu-busca">
        <Lupa />
        <Linha largura="30%" />
      </span>
      <div className="nov-ilu-folha">
        {["100%", "58%", "44%"].map((largura) => (
          <div key={largura} className="nov-ilu-linha-tabela">
            <Linha largura={largura} />
            <Linha largura="16%" />
          </div>
        ))}
      </div>
    </div>
  ),
  nome: () => (
    <div className="nov-ilu-folha nov-ilu-cartao">
      <span className="nov-ilu-rotulo">Nome de exibição</span>
      <div className="nov-ilu-colunas nov-ilu-meio">
        <span className="nov-ilu-campo">
          <Linha largura="55%" />
        </span>
        <span className="nov-ilu-botao">Salvar</span>
      </div>
      <div className="nov-ilu-total">
        <span className="nov-ilu-rotulo">Razão social</span>
        <Linha largura="55%" />
      </div>
    </div>
  ),
  mes: () => (
    <div className="nov-ilu-folha nov-ilu-cartao nov-ilu-inicio">
      <span className="selo">Situação do mês indisponível</span>
      <Linha largura="85%" />
      <span className="nov-ilu-botao" data-neutro>
        Tentar de novo
      </span>
    </div>
  ),
};

function IlustracaoDaNota({ tipo, rotulo }: { tipo: Ilustracao; rotulo: string }) {
  const Desenho = ILUSTRACOES[tipo];
  return (
    <div className="nov-ilu" role="img" aria-label={rotulo}>
      <div aria-hidden="true" className="nov-ilu-conteudo">
        <Desenho />
      </div>
    </div>
  );
}
