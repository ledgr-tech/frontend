"use client";

import { useEffect, useState } from "react";
import { EDICOES, contarNaoVistas, dataMaisNova, ordenarPorData, type Origem } from "@/lib/novidades";
import { marcarNovidadesComoVistas, novidadesVistasEm } from "@/lib/novidades-vistas";
import { Capa } from "./capa";
import { LinhaDoTempo } from "./linha-do-tempo";
import { Filtros } from "./filtros";
import { Edicao } from "./edicao";
import { CardDoPedido } from "./card-do-pedido";
import { PilulaVisto } from "./pilula-visto";

const EM_ORDEM = ordenarPorData(EDICOES);
const MAIS_NOVA = dataMaisNova(EDICOES);
// onde cada edição começa na contagem de todas as notas: a cascata e a inclinação das fotos seguem a página inteira
const INICIOS = EM_ORDEM.map((_, i) => EM_ORDEM.slice(0, i).reduce((total, e) => total + e.novidades.length, 0));

/** A página inteira: guarda o filtro e até quando a pessoa já viu, e passa para as partes. */
export function Novidades({ email }: { email: string }) {
  const [filtro, setFiltro] = useState<Origem | "tudo">("tudo");
  // cada troca de filtro alterna a animação de entrada, para as notas entrarem de novo sem remontar
  const [giro, setGiro] = useState(0);
  // undefined: ainda não leu o navegador (no servidor e no primeiro render), e nada aparece como novo
  const [vistaEm, setVistaEm] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    // o localStorage só existe no navegador: lido depois da montagem, sem desencontro com o HTML do servidor
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVistaEm(novidadesVistasEm(email));
  }, [email]);

  const novas = vistaEm === undefined ? null : contarNaoVistas(EDICOES, vistaEm);

  return (
    <div className="nov-raiz">
      <Capa edicao={EM_ORDEM[0]} novas={novas} />
      <div className="nov-corpo">
        <LinhaDoTempo edicoes={EM_ORDEM} />
        <div className="nov-principal">
          <Filtros
            valor={filtro}
            onEscolher={(origem) => {
              setFiltro(origem);
              setGiro((g) => g + 1);
            }}
          />
          {EM_ORDEM.map((edicao, i) => (
            <Edicao key={edicao.id} edicao={edicao} filtro={filtro} giro={giro} vistaEm={vistaEm} inicio={INICIOS[i]} />
          ))}
          <CardDoPedido />
        </div>
      </div>
      <PilulaVisto
        novas={novas}
        vistaEm={vistaEm ?? null}
        onMarcar={() => {
          if (!MAIS_NOVA) return;
          marcarNovidadesComoVistas(email, MAIS_NOVA);
          setVistaEm(MAIS_NOVA);
        }}
      />
    </div>
  );
}
