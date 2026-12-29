import Link from "@/lib/link-do-app";
import { redirecionarNoApp } from "@/lib/rotas-servidor";
import type { Execucao } from "@/lib/adaptadores";
import { execucoesVigentes } from "@/lib/rodadas";
import { listarExecucoes, listarMesesDoHistorico, listarMesesFechados } from "../conciliacoes/acoes";
import { formatarInteiro } from "../dashboard/resumo";
import { Reveal } from "@/app/reveal";
import { GraficoDeMatch } from "./grafico";
import { ExportarHistorico, HistoricoPorConciliacao } from "./por-conciliacao";
import { TelaCarregada } from "../../../../transicao-de-tela";
import { Cabecalho } from "../cabecalho";
import { FalhaAoCarregar } from "../falha-ao-carregar";
import { SemNada } from "../sem-nada";
import "./historico.css";

/**
 * O histórico lê `GET /execucoes` no servidor, uma página por vez, e junta as
 * execuções por extrato do banco: uma linha por conciliação, com as rodadas dela
 * (spec 2026-10-02-conciliacao-em-rodadas), agrupadas pelo mês do extrato, como
 * Fechamentos. O backend conta por execução e não guarda ajuste em reais, "fechado
 * com ressalva" nem economia acumulada, então isso do design segue fora.
 * O mês escolhido vai em `?mes=` e pede `?competencia=` ao backend; a busca por
 * arquivo não vai ao endereço.
 */

const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;

/** "3 conciliações nesta página", ou nada sem execução. */
function conciliacoesDaPagina(execucoes: Execucao[]): string | null {
  const quantas = new Set(execucoes.map((execucao) => execucao.extratoBancoId)).size;
  return quantas === 0 ? null : `${formatarInteiro(quantas)} ${quantas === 1 ? "conciliação" : "conciliações"} nesta página`;
}

/** "?pagina=2" → 2; qualquer outra coisa → a primeira. */
function lerPagina(valor: string | string[] | undefined): number {
  const numero = Number.parseInt(String(valor ?? ""), 10);
  return Number.isSafeInteger(numero) && numero > 0 ? numero : 0;
}

function lerMes(valor: string | string[] | undefined): string | null {
  const texto = String(valor ?? "");
  return COMPETENCIA.test(texto) ? texto : null;
}

export default async function HistoricoPage({ searchParams }: PageProps<"/e/[empresa]/historico">) {
  const parametros = await searchParams;
  const pagina = lerPagina(parametros.pagina);
  const mes = lerMes(parametros.mes);
  const [resposta, mesesFechados, meses] = await Promise.all([
    listarExecucoes(pagina, mes ?? undefined),
    listarMesesFechados(),
    listarMesesDoHistorico(),
  ]);
  if (!resposta.ok && resposta.status === 401) await redirecionarNoApp("/login");
  // O total é de execuções. Mesmo a primeira página pode cortar um mês ou uma rodada.
  const parcial = pagina > 0 || (resposta.ok && resposta.dados.total > resposta.dados.execucoes.length);
  const mesesDisponiveis = meses.ok ? meses.dados.meses : [];
  const mesesIncompletos = meses.ok ? meses.dados.incompleto : true;

  return (
    <TelaCarregada>
      <Cabecalho
        titulo="Histórico"
        contexto={[
          resposta.ok &&
            `${formatarInteiro(resposta.dados.total)} ${resposta.dados.total === 1 ? "execução" : "execuções"}`,
          // as conciliações desta página: o backend conta execuções, não extratos do banco
          resposta.ok && conciliacoesDaPagina(resposta.dados.execucoes),
        ]}
        acoes={
          resposta.ok &&
          resposta.dados.execucoes.length > 0 && <ExportarHistorico execucoes={resposta.dados.execucoes} pagina={parcial ? pagina : undefined} />
        }
      />

      {!resposta.ok ? (
        <FalhaAoCarregar oQue="o histórico" status={resposta.status} />
      ) : resposta.dados.execucoes.length === 0 ? (
        <SemExecucoes pagina={pagina} mes={mes} />
      ) : (
        <Historico
          execucoes={resposta.dados.execucoes}
          total={resposta.dados.total}
          pagina={pagina}
          parcial={parcial}
          porPagina={resposta.dados.porPagina}
          mesesFechados={mesesFechados}
          mesesDisponiveis={mesesDisponiveis}
          mesesIncompletos={mesesIncompletos}
          mes={mes}
        />
      )}
    </TelaCarregada>
  );
}

function SemExecucoes({ pagina, mes }: { pagina: number; mes: string | null }) {
  // uma página além do fim (link velho, número digitado): volta para o começo
  if (pagina > 0) {
    return (
      <div className="vg-inicio">
        <h2 style={{ margin: 0, fontSize: 32, fontWeight: 400 }}>Esta página do histórico está vazia.</h2>
        <Link href={mes ? `/historico?mes=${mes}` : "/historico"} className="btn btn-secondary">
          Ir para as mais recentes
        </Link>
      </div>
    );
  }
  if (mes) {
    return (
      <div className="vg-inicio">
        <h2 style={{ margin: 0, fontSize: 32, fontWeight: 400 }}>Nenhuma conciliação neste mês.</h2>
        <Link href="/historico" className="btn btn-secondary">
          Ver todos os meses
        </Link>
      </div>
    );
  }
  return (
    <SemNada
      titulo="Nenhuma conciliação ainda."
      texto="O histórico começa na primeira vez que você concilia o extrato do banco com o extrato do sistema."
    />
  );
}

function Historico({
  execucoes,
  total,
  pagina,
  parcial,
  porPagina,
  mesesFechados,
  mesesDisponiveis,
  mesesIncompletos,
  mes,
}: {
  execucoes: Execucao[];
  total: number;
  pagina: number;
  parcial: boolean;
  porPagina: number;
  mesesFechados: string[] | null;
  mesesDisponiveis: string[];
  mesesIncompletos: boolean;
  mes: string | null;
}) {
  const vigentes = execucoesVigentes(execucoes);

  return (
    <div className="hist-corpo">
      <Reveal>
        <GraficoDeMatch execucoes={vigentes} parcial={parcial} />
      </Reveal>

      <Reveal delay={0.08}>
        <HistoricoPorConciliacao
          execucoes={execucoes}
          parcial={parcial}
          mesesFechados={mesesFechados}
          mesesDisponiveis={mesesDisponiveis}
          mesesIncompletos={mesesIncompletos}
          mes={mes}
          paginacao={{ pagina, total, porPagina, naPagina: execucoes.length }}
        />
      </Reveal>
    </div>
  );
}
