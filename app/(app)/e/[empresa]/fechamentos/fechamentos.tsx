"use client";

import { useMemo } from "react";
import { Reveal } from "@/app/efeitos-do-app";
import { Cabecalho } from "../cabecalho";
import { carregarFechamentosAnteriores, type DadosDoFechamento } from "../conciliacoes/acoes";
import { plural } from "../dashboard/resumo";
import { desdeQuando, MesesAnteriores, useMesesAnteriores } from "../meses-anteriores";
import { agruparPorMes } from "./fechamento";
import { MesaDeFechamento } from "./mesa";

/** O cabeçalho e a mesa sobre os mesmos meses: os da abertura e os carregados depois. */
export function Fechamentos({ daAbertura, inicial }: { daAbertura: DadosDoFechamento; inicial?: string }) {
  const { dados, ...leitura } = useMesesAnteriores(daAbertura, carregarFechamentosAnteriores, 1);
  const { pares, fechamentos, naoLidasIndisponivel, corte } = dados;
  // os cartões da mesa são memoizados: sem isto, começar a carregar desenharia todos os meses de novo
  const meses = useMemo(
    () => agruparPorMes(pares, fechamentos ?? [], naoLidasIndisponivel),
    [pares, fechamentos, naoLidasIndisponivel],
  );

  return (
    <>
      <Cabecalho titulo="Fechamentos" contexto={[meses.length > 0 && plural(meses.length, "competência", "competências"), desdeQuando(corte)]} />
      <Reveal style={{ padding: "28px 0 56px" }}>
        <MesaDeFechamento
          meses={meses}
          naoLidasIndisponivel={naoLidasIndisponivel}
          inicial={inicial}
          // sem a lista de fechamentos não dá para saber o que já está fechado: a mesa só mostra
          podeFechar={fechamentos !== null}
          parcial={corte !== null}
        >
          <MesesAnteriores corte={corte} {...leitura} />
        </MesaDeFechamento>
      </Reveal>
    </>
  );
}
