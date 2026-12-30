import type { ReactNode } from "react";
import { NumeralQueDesce, Reveal } from "@/app/reveal";
import { FioDaTrilha } from "./fio-da-trilha";
import { MockupDemo } from "./mockup-demo";

/**
 * "Por dentro do Ledgr": a vida de uma linha, a #1082 da demonstração de "O
 * problema", dos dois extratos até o mês fechado, em cinco etapas numa trilha
 * vertical. Um fio em onda desce entre os numerais conforme a página
 * rola (`FioDaTrilha`) e termina numa animação do produto numa janela (`MockupDemo`, as telas do app; a
 * tela parada do app subiu para o hero em 03/11): cada etapa, e por último a janela,
 * aparece quando a ponta do fio chega nela. O fluxo conta, a animação mostra.
 *
 * As duas últimas etapas são o que o app grava: a decisão de cada linha (aceitar o valor
 * do banco ou justificar) e o fechamento do mês. O ajuste no sistema de gestão continua
 * com a pessoa, porque o Ledgr não escreve nele.
 */

// Altura da tela, em % a partir do topo, em que a ponta do fio desenha. As etapas e a janela se
// revelam quando o topo delas passa dessa mesma altura, então aparecem junto com o fio.
const PONTA_DO_FIO = 60;
const NA_PONTA_DO_FIO = { amount: 0, margin: `0px 0px -${100 - PONTA_DO_FIO}% 0px` };

function Etapa({ num, titulo, children }: { num: string; titulo: string; children: ReactNode }) {
  return (
    <li className="por-dentro-etapa">
      <Reveal viewport={NA_PONTA_DO_FIO} className="por-dentro-etapa-corpo">
        <NumeralQueDesce className="por-dentro-num">{num}</NumeralQueDesce>
        <h3 className="por-dentro-titulo">{titulo}</h3>
        <p className="por-dentro-texto">{children}</p>
      </Reveal>
    </li>
  );
}

/** `children` é o título da seção, que fica parado ao lado dos passos no desktop. */
export function PorDentro({ children }: { children: ReactNode }) {
  return (
    <>
      {/* título e passos num bloco só, sem a janela: o sticky anda dentro do pai, então o título
          para quando os passos acabam, em vez de descer por cima da tela do app */}
      <div className="por-dentro-passagem">
        <Reveal className="por-dentro-topo">{children}</Reveal>
        <div className="por-dentro-percurso">
          <FioDaTrilha ponta={PONTA_DO_FIO} />
          <ol className="por-dentro-trilha">
            <Etapa num="I" titulo="Duas versões da mesma linha">
              O pagamento ao fornecedor chega nos dois arquivos, no mesmo dia, com 36 reais de diferença.
            </Etapa>
            <Etapa num="II" titulo="O Ledgr acha a diferença">
              O Ledgr junta as duas pela data e mede a diferença. A linha entra em “Valor diverge na mesma data”, com
              outras 40 do mesmo tipo em agosto.
            </Etapa>
            <Etapa num="III" titulo="E diz o motivo">
              Cada divergência vem com o motivo mais provável, e o que corrigir fica por sua conta.
            </Etapa>
            <Etapa num="IV" titulo="Você aceita ou justifica">
              Como o banco é a referência, aceite o valor dele e a linha sai da pendência. Se a diferença tem
              explicação, escreva a justificativa. Cada decisão guarda quem decidiu e quando, e os 36 reais você
              ajusta no seu sistema de gestão.
            </Etapa>
            <Etapa num="V" titulo="E o mês fecha">
              Com tudo decidido, o mês fecha num clique, e ninguém muda a conciliação sem reabrir. O relatório sai em
              PDF, com as divergências e como cada uma foi resolvida, pronto para o contador.
            </Etapa>
          </ol>
        </div>
      </div>
      <Reveal viewport={NA_PONTA_DO_FIO} className="por-dentro-janela">
        <MockupDemo descricao="Animação do Ledgr: os dois extratos sobem, a comparação marca cada linha, o valor do banco é aceito numa divergência, a tarifa leva uma justificativa e o mês fecha em Fechamentos" />
      </Reveal>
    </>
  );
}
