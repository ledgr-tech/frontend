"use client";

import { Reveal } from "@/app/reveal";
import { Cabecalho } from "../cabecalho";
import { carregarConciliacoesAnteriores, type ListaDeConciliacoes } from "../conciliacoes/acoes";
import { MesesAnteriores, useMesesAnteriores } from "../meses-anteriores";
import { agruparPorMes, passaNoFiltro } from "./lista";
import { ListaDeTrabalho } from "./lista-de-trabalho";
import { formatarInteiro, plural } from "./resumo";

/** O cabeçalho e a lista de trabalho sobre as mesmas conciliações: as da abertura e as dos meses carregados depois. */
export function Conciliacoes({ daAbertura }: { daAbertura: ListaDeConciliacoes }) {
  const { dados, ...leitura } = useMesesAnteriores(daAbertura, carregarConciliacoesAnteriores, 0);
  const { conciliacoes, fechamentos, emAndamento, corte } = dados;
  // a mesma conta do filtro "Com pendência": num mês fechado nada mais se decide
  const pendentes = agruparPorMes(conciliacoes, fechamentos).reduce(
    (soma, mes) => soma + mes.conciliacoes.filter((item) => passaNoFiltro(item, mes.fechamento !== null, "pendentes")).length,
    0,
  );

  return (
    <>
      {/* o menu chama esta tela de Conciliações: o título é o mesmo */}
      <Cabecalho
        titulo="Conciliações"
        contexto={[
          conciliacoes.length > 0 && plural(conciliacoes.length, "conciliação", "conciliações"),
          pendentes > 0 && `${formatarInteiro(pendentes)} com pendência`,
          corte?.mesInteiro === null && "lista incompleta",
        ]}
      />
      <div className="conc-corpo">
        <Reveal>
          <ListaDeTrabalho
            conciliacoes={conciliacoes}
            naAbertura={daAbertura.conciliacoes}
            fechamentos={fechamentos}
            parcial={corte !== null}
            emAndamento={emAndamento}
          >
            <MesesAnteriores corte={corte} {...leitura} />
          </ListaDeTrabalho>
        </Reveal>
      </div>
    </>
  );
}
