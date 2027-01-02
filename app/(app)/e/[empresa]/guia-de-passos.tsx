import type { CSSProperties, ReactNode } from "react";
import { Check } from "lucide-react";

/**
 * O guia em passos das Configurações (API, Integração e Conexões, 22/12): uma fileira de cartões numerados,
 * cada um com o desenho da tela onde a pessoa age, ligados pela onda dourada das rodadas. O passo feito leva
 * o ✓; o primeiro ainda por fazer fica em destaque ("agora"). Os desenhos são HTML no estilo do Ledgr, nunca
 * imitação da tela de outra marca: os menus de lá mudam, e o texto do passo diz o nome deles.
 */
export type Passo = {
  titulo: string;
  texto: ReactNode;
  figura: ReactNode;
  feito?: boolean;
  /** O que a pessoa faz ali mesmo (copiar o endereço, por exemplo). */
  acao?: ReactNode;
};

export function GuiaDePassos({ rotulo, passos }: { rotulo: string; passos: Passo[] }) {
  const agora = passos.findIndex((passo) => !passo.feito);
  return (
    <ol className="guia" aria-label={rotulo} style={{ "--passos": passos.length } as CSSProperties}>
      {passos.map((passo, i) => (
        <li key={passo.titulo} className="guia-passo" data-estado={passo.feito ? "feito" : i === agora ? "agora" : undefined}>
          {i > 0 && <span className="rodadas-fio guia-fio" style={{ "--ordem": i } as CSSProperties} aria-hidden="true" />}
          <div className="guia-figura" aria-hidden="true">
            {passo.figura}
          </div>
          <p className="guia-titulo">
            <span className="guia-numero">{passo.feito ? <Check size={12} /> : i + 1}</span>
            {passo.titulo}
            {passo.feito && <span className="sr-only"> (feito)</span>}
          </p>
          <p className="guia-texto">{passo.texto}</p>
          {passo.acao && <div className="guia-acao">{passo.acao}</div>}
        </li>
      ))}
    </ol>
  );
}

/** Um traço de texto no desenho, da largura dada. */
export const Traco = ({ largura, forte }: { largura: string; forte?: boolean }) => (
  <i className="guia-traco" data-forte={forte ? "" : undefined} style={{ width: largura }} />
);

/** Uma janela no desenho: a barra com o nome do lugar e o miolo. */
export function Janela({ lugar, children }: { lugar: string; children: ReactNode }) {
  return (
    <div className="guia-janela">
      <span className="guia-janela-barra">
        <i />
        <i />
        <i />
        <span>{lugar}</span>
      </span>
      <div className="guia-janela-miolo">{children}</div>
    </div>
  );
}

/** O que a pessoa clica ou preenche, marcado em dourado. */
export const Alvo = ({ children, campo }: { children: ReactNode; campo?: boolean }) => (
  <span className="guia-alvo" data-campo={campo ? "" : undefined}>
    {children}
  </span>
);
