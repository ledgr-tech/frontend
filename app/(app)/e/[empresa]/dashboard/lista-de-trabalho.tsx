"use client";

import { memo, useCallback, useDeferredValue, useRef, useState, type ReactNode } from "react";
import Link from "@/lib/link-do-app";
import { useRoteador } from "@/lib/roteador";
import type { Fechamento } from "@/lib/adaptadores";
import { caminhoDaConciliacao, caminhoDoFechamento } from "@/lib/caminhos";
import type { ListaDeConciliacoes } from "../conciliacoes/acoes";
import { NovaVersao } from "../conciliacoes/[id]/nova-versao";
import { tituloDaCompetencia } from "../fechamentos/fechamento";
import { FaixaFiltros } from "../faixa-filtros";
import { useFiltroNaUrl } from "../filtro-na-url";
import { AgruparPor, useAgrupamento } from "../agrupar-por";
import { mostrarPreviaDoEscolhido } from "../grupo";
import { IconeOrigem } from "../icone-origem";
import { NomeDoArquivo } from "../nome-do-arquivo";
import { conciliados, segmentos } from "../historico/execucoes";
import { BarraDoResultado } from "../historico/por-conciliacao";
import { formatarDataHora, formatarInteiro, plural } from "./resumo";
import { chegarNaRolagem } from "@/lib/chegada-na-rolagem";
import { useTrocaSuave } from "@/lib/troca-suave";
import {
  agruparPorMes,
  buscarConciliacoes,
  passaNoFiltro,
  pedemDecisao,
  seloDaConciliacao,
  type ConciliacaoNaLista,
  type FiltroDaLista,
  type MesNaLista,
} from "./lista";
import { ListaVazia } from "../lista-vazia";

/**
 * A lista de trabalho como folhas (revisão de 27/10, ideia 13 do artefato da tela): cada conciliação
 * é o par de folhas do banco e do sistema, agrupadas pelo mês, e ao lado a prévia da escolhida, com o
 * que bate, a barra com a legenda, a situação, a rodada, o mês e as ações. A primeira da fila já abre
 * escolhida, então a prévia faz o papel do antigo "Continue de onde parou". Um clique escolhe; dois
 * abrem a comparação. Fica no cliente pelo filtro e pela escolha; as conciliações chegam prontas da
 * página, que roda no servidor.
 */

const FILTROS: { id: FiltroDaLista; rotulo: string; vazio: string; dica?: string }[] = [
  { id: "pendentes", rotulo: "Com pendência", vazio: "Nenhuma conciliação com pendência.", dica: "Nos meses abertos, nenhuma divergência espera decisão." },
  { id: "prontas", rotulo: "Sem pendência", vazio: "Toda conciliação de mês aberto ainda tem alguma pendência.", dica: "Quando você decidir as divergências de uma delas, ela aparece aqui." },
  { id: "fechadas", rotulo: "Mês fechado", vazio: "Nenhum mês fechado ainda.", dica: "Quando você fechar um mês em Fechamentos, as conciliações dele ficam aqui." },
  { id: "todas", rotulo: "Todas", vazio: "Nenhuma conciliação." },
];

const AGRUPAMENTOS = ["mes", "ano", "nenhum"] as const;

type Bloco = { chave: string; cabecalho: ReactNode; itens: { conciliacao: ConciliacaoNaLista; mes: MesNaLista }[] };

/** Os meses visíveis como blocos da lista: um por mês (o de sempre), um por ano, ou um só, sem título. */
function blocosDaLista(visiveis: { mes: MesNaLista; linhas: ConciliacaoNaLista[] }[], como: "mes" | "ano" | "nenhum", indisponivel: boolean): Bloco[] {
  const itens = (mes: MesNaLista, linhas: ConciliacaoNaLista[]) => linhas.map((conciliacao) => ({ conciliacao, mes }));
  if (como === "mes")
    return visiveis.map(({ mes, linhas }) => ({ chave: mes.chave, cabecalho: <CabecalhoDoMes mes={mes} indisponivel={indisponivel} />, itens: itens(mes, linhas) }));
  if (como === "nenhum") return [{ chave: "todas", cabecalho: null, itens: visiveis.flatMap(({ mes, linhas }) => itens(mes, linhas)) }];
  // os meses abertos vêm antes dos fechados: o mesmo ano pode voltar depois de outro, e continua um bloco só
  const anos: { ano: string; meses: typeof visiveis }[] = [];
  for (const visivel of visiveis) {
    const ano = visivel.mes.chave.slice(0, 4);
    const doAno = anos.find((item) => item.ano === ano);
    if (doAno) doAno.meses.push(visivel);
    else anos.push({ ano, meses: [visivel] });
  }
  return anos.map(({ ano, meses }) => ({
    chave: ano,
    cabecalho: <CabecalhoDoAno ano={ano} meses={meses.map(({ mes }) => mes)} />,
    itens: meses.flatMap(({ mes, linhas }) => itens(mes, linhas)),
  }));
}

// abaixo disso a prévia sobe para antes das folhas (o mesmo corte do .conc-mesa em globals.css)
const PREVIA_AO_LADO = "(min-width: 1100px)";

type Contagem = NonNullable<ListaDeConciliacoes["emAndamento"]>;

function textoDaRodada({ rodada, rodadas }: ConciliacaoNaLista): string {
  return rodadas > 1 ? `Rodada ${rodada} de ${rodadas}` : `Rodada ${rodada}`;
}

export function ListaDeTrabalho({
  conciliacoes,
  naAbertura = conciliacoes,
  fechamentos,
  parcial,
  emAndamento,
  children,
}: {
  conciliacoes: ConciliacaoNaLista[];
  /** As que a página trouxe ao abrir: é delas que sai o filtro inicial, e não do que foi carregado depois. */
  naAbertura?: ConciliacaoNaLista[];
  fechamentos: Fechamento[] | null;
  /** Há meses anteriores ainda por carregar. */
  parcial: boolean;
  /** A primeira da fila que pede decisão, com as conferidas (que só ela traz). */
  emAndamento: Contagem | null;
  /** O fim da lista: o aviso e o botão dos meses anteriores. */
  children?: ReactNode;
}) {
  const router = useRoteador();
  const situacaoConhecida = fechamentos !== null;
  const meses = agruparPorMes(conciliacoes, fechamentos);
  const contar = (filtro: FiltroDaLista, em = meses) =>
    em.reduce(
      (soma, mes) => soma + mes.conciliacoes.filter((item) => passaNoFiltro(item, situacaoConhecida ? mes.fechamento !== null : null, filtro)).length,
      0,
    );
  // abre no que pede trabalho; sem nada pendente, em todas
  const [filtroEscolhido, setFiltro] = useFiltroNaUrl("filtro", FILTROS.map((item) => item.id), contar("pendentes", agruparPorMes(naAbertura, fechamentos)) > 0 ? "pendentes" : "todas");
  const filtro = situacaoConhecida ? filtroEscolhido : "todas";
  const [digitado, setTermo] = useState("");
  // com mil folhas, trocar a lista demora: a letra aparece antes, e a lista vem em seguida
  const termo = useDeferredValue(digitado);
  const termoLimpo = termo.trim();
  const campoBusca = useRef<HTMLInputElement>(null);
  const [escolhida, setEscolhida] = useState<string | null>(emAndamento?.extratoBancoId ?? null);
  const [agrupamento, escolherAgrupamento] = useAgrupamento("conciliacoes", AGRUPAMENTOS, "mes");
  const previa = useRef<HTMLElement>(null);
  const visiveis = meses
    .map((mes) => ({
      mes,
      linhas: buscarConciliacoes(
        mes.conciliacoes.filter((item) => passaNoFiltro(item, situacaoConhecida ? mes.fechamento !== null : null, filtro)),
        termo,
      ),
    }))
    .filter(({ linhas }) => linhas.length > 0);
  // a escolhida que o filtro ou a busca escondeu dá lugar à primeira à vista
  const emVista = visiveis.flatMap(({ mes, linhas }) => linhas.map((conciliacao) => ({ conciliacao, mes })));
  const atual = emVista.find((item) => item.conciliacao.extratoBancoId === escolhida) ?? emVista[0] ?? null;
  const filtroAtual = FILTROS.find((item) => item.id === filtro);
  // com meses por carregar, o vazio não fala pela empresa inteira
  const nosCarregados = parcial ? " nos meses carregados" : "";
  const soMesesFechados = (filtro === "prontas" || filtro === "pendentes") &&
    meses.length > 0 && meses.every((mes) => mes.fechamento !== null);
  useTrocaSuave(previa, atual?.conciliacao.extratoBancoId);
  const lista = useRef<HTMLDivElement>(null);
  useTrocaSuave(lista, `${filtro}:${agrupamento}`);

  const escolher = useCallback((id: string, peloTeclado: boolean) => {
    setEscolhida(id);
    // com a prévia acima das folhas, escolher sem ver o que mudou não diria nada
    if (!window.matchMedia?.(PREVIA_AO_LADO).matches) mostrarPreviaDoEscolhido(previa.current, peloTeclado);
  }, []);

  return (
    <div className="extratos-corpo">
      <FaixaFiltros tutorial="filtros">
        {situacaoConhecida && (
        <div className="pills segmentado" role="group" aria-label="Filtrar conciliações">
          {FILTROS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="pill"
              aria-pressed={filtro === item.id}
              onClick={() => setFiltro(item.id)}
            >
              {item.rotulo} ({contar(item.id)})
            </button>
          ))}
        </div>
        )}
        <div className="empresas-filtros">
          <input
            ref={campoBusca}
            type="search"
            className="input empresas-busca"
            aria-label="Buscar por arquivo ou mês"
            placeholder="Buscar por arquivo ou mês"
            autoComplete="off"
            value={digitado}
            onChange={(evento) => setTermo(evento.target.value)}
          />
          <AgruparPor id="conc" opcoes={AGRUPAMENTOS} valor={agrupamento} onEscolher={escolherAgrupamento} />
          {/* as rodadas anteriores e o que já aconteceu ficam no histórico */}
          <Link href="/historico" className="btn btn-ghost conc-historico">
            Ver o histórico
          </Link>
        </div>
      </FaixaFiltros>

      {fechamentos === null && (
        <p role="status" className="vg-nota">
          Não deu para saber quais meses estão fechados.{" "}
          <button type="button" className="btn btn-secondary" onClick={() => router.refresh()}>
            Tentar de novo
          </button>
        </p>
      )}

      {!atual ? (
        termoLimpo === "" ? (
          <ListaVazia
            titulo={soMesesFechados
              ? `Todos os meses ${parcial ? "carregados" : "desta lista"} estão fechados.`
              : parcial ? `Nenhuma conciliação em “${filtroAtual?.rotulo}”${nosCarregados}.` : filtroAtual?.vazio ?? ""}
            texto={soMesesFechados
              ? "Para ver as conciliações, escolha “Mês fechado”."
              : parcial ? undefined : filtroAtual?.dica}
          >
            {filtro !== "todas" && (
              <button type="button" className="btn btn-secondary" onClick={() => setFiltro("todas")}>
                Ver todas
              </button>
            )}
          </ListaVazia>
        ) : (
          <div className="tabela-vazia">
            <p>
              {filtro === "todas"
                ? `Nenhuma conciliação bate com “${termoLimpo}”${nosCarregados}.`
                : `Nenhuma conciliação em “${filtroAtual?.rotulo}” bate com “${termoLimpo}”${nosCarregados}.`}
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setTermo("");
                campoBusca.current?.focus();
              }}
            >
              Limpar busca
            </button>
          </div>
        )
      ) : (
        <div className="conc-mesa">
          <div ref={lista} className="conc-meses" data-tutorial="lista">
            {blocosDaLista(visiveis, agrupamento, fechamentos === null).map(({ chave, cabecalho, itens }) => (
              <section key={chave} aria-labelledby={cabecalho ? `conc-mes-${chave}` : undefined} aria-label={cabecalho ? undefined : "Conciliações"}>
                {cabecalho}
                <ul className="conc-folhas">
                  {itens.map(({ conciliacao, mes }) => (
                    <li key={conciliacao.extratoBancoId} ref={chegarNaRolagem}>
                      <Folha
                        conciliacao={conciliacao}
                        mesFechado={mes.fechamento !== null}
                        escolhida={conciliacao.extratoBancoId === atual.conciliacao.extratoBancoId}
                        onEscolher={escolher}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <Previa
            ref={previa}
            conciliacao={atual.conciliacao}
            mes={atual.mes}
            conferidas={emAndamento?.extratoBancoId === atual.conciliacao.extratoBancoId ? emAndamento.conferidas : null}
            fechamentosIndisponiveis={fechamentos === null}
          />
        </div>
      )}
      {children}
    </div>
  );
}

// sem /fechamentos, nenhum mês é dito aberto: não se sabe (#457)
const MES_INDISPONIVEL = "Situação do mês indisponível";

function CabecalhoDoMes({ mes, indisponivel }: { mes: MesNaLista; indisponivel: boolean }) {
  const { fechamento } = mes;
  const quantas = plural(mes.conciliacoes.length, "conciliação", "conciliações");
  const meta = fechamento
    ? `Fechado em ${formatarDataHora(fechamento.fechadoEm).slice(0, 10)} por ${fechamento.fechadoPor} · ${quantas}`
    : [
        indisponivel ? MES_INDISPONIVEL : "Aberto",
        quantas,
        mes.pedemDecisao > 0 && plural(mes.pedemDecisao, "pendência", "pendências"),
      ]
        .filter(Boolean)
        .join(" · ");
  return (
    <div className="conc-mes">
      <h2 id={`conc-mes-${mes.chave}`} className="conc-mes-titulo">
        {mes.titulo}
      </h2>
      <span className="conc-mes-meta">{meta}</span>
    </div>
  );
}

/**
 * O título de um ano: quantas conciliações e quantas pendências somam os meses dele. Só as dos meses abertos, como
 * o título de cada mês: no fechado a pendência foi ressalvada, e o ano não pode mostrar o que nenhum mês mostra.
 */
function CabecalhoDoAno({ ano, meses }: { ano: string; meses: MesNaLista[] }) {
  const conciliacoes = meses.reduce((soma, mes) => soma + mes.conciliacoes.length, 0);
  const pendencias = meses.reduce((soma, mes) => soma + (mes.fechamento ? 0 : mes.pedemDecisao), 0);
  const meta = [plural(conciliacoes, "conciliação", "conciliações"), pendencias > 0 && plural(pendencias, "pendência", "pendências")]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="conc-mes">
      <h2 id={`conc-mes-${ano}`} className="conc-mes-titulo">
        {ano}
      </h2>
      <span className="conc-mes-meta">{meta}</span>
    </div>
  );
}

function seloDaFolha(conciliacao: ConciliacaoNaLista, mesFechado: boolean) {
  return mesFechado ? { rotulo: "Mês fechado", tom: "neutro" } : seloDaConciliacao(conciliacao);
}

function Selo({ selo }: { selo: { rotulo: string; tom: string } }) {
  return <span className={selo.tom === "neutro" ? "selo" : `selo selo-${selo.tom}`}>{selo.rotulo}</span>;
}

/**
 * O par de folhas de uma conciliação: a do banco por cima, a do sistema atrás, como na comparação. Memoizado porque,
 * com os meses anteriores carregados, a lista passa de mil folhas, e cada tecla da busca desenharia todas de novo.
 */
const Folha = memo(function Folha({
  conciliacao,
  mesFechado,
  escolhida,
  onEscolher,
}: {
  conciliacao: ConciliacaoNaLista;
  mesFechado: boolean;
  escolhida: boolean;
  onEscolher: (id: string, peloTeclado: boolean) => void;
}) {
  const router = useRoteador();
  const { extratoBancoId, arquivoBanco, arquivoSistema, execucao } = conciliacao;
  return (
    <button
      type="button"
      className="conc-folha"
      aria-pressed={escolhida}
      onClick={(evento) => onEscolher(extratoBancoId, evento.detail === 0)}
      // atalho para a comparação, como o duplo clique na linha dela; o clique simples só escolhe
      onDoubleClick={() => router.push(caminhoDaConciliacao(extratoBancoId))}
    >
      <span className="conc-folha-par" aria-hidden="true">
        <span className="conc-folha-banco">
          <span className="hist-arquivo">
            <IconeOrigem origem="banco" tamanho={14} />
            <NomeDoArquivo nome={arquivoBanco} />
          </span>
          <span className="conc-folha-linhas">
            <i />
            <i />
            <i />
          </span>
        </span>
        <span className="conc-folha-sistema">
          <span className="hist-arquivo hist-arquivo-sistema">
            <IconeOrigem origem="sistema" tamanho={13} />
            <NomeDoArquivo nome={arquivoSistema} />
          </span>
        </span>
      </span>
      <span className="sr-only">{`${arquivoBanco} × ${arquivoSistema}`}</span>
      <span className="conc-progresso">
        {execucao.lancamentos > 0 && <BarraDoResultado execucao={execucao} />}
        <span className="conc-folha-pe">
          <span>{`${formatarInteiro(conciliados(execucao))} de ${plural(execucao.lancamentos, "conciliado", "conciliados")}`}</span>
          <Selo selo={seloDaFolha(conciliacao, mesFechado)} />
        </span>
      </span>
      <span className="conc-folha-pe">
        <span>{formatarDataHora(execucao.executadaEm)}</span>
        <span>{textoDaRodada(conciliacao)}</span>
      </span>
    </button>
  );
});

/** A conciliação escolhida, ao lado das folhas: o número do que bate, a barra explicada e o caminho. */
function Previa({
  ref,
  conciliacao,
  mes,
  conferidas,
  fechamentosIndisponiveis,
}: {
  ref: React.Ref<HTMLElement>;
  conciliacao: ConciliacaoNaLista;
  mes: MesNaLista;
  /** Só a primeira da fila traz as conferidas; das outras, a linha não aparece. */
  conferidas: number | null;
  fechamentosIndisponiveis: boolean;
}) {
  const { extratoBancoId, arquivoBanco, arquivoSistema, execucao, competencia } = conciliacao;
  const { fechamento } = mes;
  const pendentes = pedemDecisao(conciliacao);
  const nomeDoMes = mes.titulo.split(" ")[0].toLowerCase();
  const titulo = fechamento
    ? "Mês fechado"
    : pendentes > 0
      ? plural(pendentes, "pendência", "pendências")
      : "Sem pendência";
  return (
    <aside ref={ref} className="conc-previa" aria-label="Conciliação escolhida" data-tutorial="previa">
      {/* na troca são anunciados o mês, o título e os arquivos, que dizem qual é ela; a prévia inteira seria lida a cada escolha */}
      <span className="rotulo" aria-live="polite">{tituloDaCompetencia(competencia)}</span>
      <h2 className="conc-previa-titulo" tabIndex={-1} aria-live="polite">{titulo}</h2>
      <div className="conc-previa-arquivos" aria-live="polite">
        <span className="hist-arquivo">
          <IconeOrigem origem="banco" tamanho={14} />
          <NomeDoArquivo nome={arquivoBanco} />
        </span>
        <span className="hist-arquivo hist-arquivo-sistema">
          <IconeOrigem origem="sistema" tamanho={13} />
          <NomeDoArquivo nome={arquivoSistema} prefixo="× " />
        </span>
      </div>
      <div className="extrato-resultado">
        <p className="conc-previa-numero">
          <strong>{formatarInteiro(conciliados(execucao))}</strong>
          {` de ${plural(execucao.lancamentos, "lançamento conciliado", "lançamentos conciliados")}`}
        </p>
        {execucao.lancamentos > 0 && (
          <>
            <BarraDoResultado execucao={execucao} />
            <ul className="conc-previa-legenda" aria-label="O que a barra mostra">
              {segmentos(execucao).map((parte) => (
                <li key={parte.tom}>
                  <span className="hist-legenda-cor" data-tom={parte.tom} aria-hidden="true" />
                  {`${formatarInteiro(parte.quantidade)} · ${parte.rotulo}`}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <dl className="conc-previa-dados">
        <dt>Situação</dt>
        <dd>
          <Selo selo={seloDaFolha(conciliacao, fechamento !== null)} />
        </dd>
        {execucao.justificadas > 0 && (
          <>
            <dt>Justificadas</dt>
            <dd>{formatarInteiro(execucao.justificadas)}</dd>
          </>
        )}
        {conferidas !== null && !fechamento && (
          <>
            <dt>Conferidas</dt>
            <dd>{`${formatarInteiro(conferidas)} de ${formatarInteiro(pendentes)}`}</dd>
          </>
        )}
        <dt>Rodada</dt>
        <dd>{`${textoDaRodada(conciliacao)} · ${formatarDataHora(execucao.executadaEm)}`}</dd>
        <dt>Mês</dt>
        <dd>
          {fechamento
            ? `Fechado em ${formatarDataHora(fechamento.fechadoEm).slice(0, 10)} por ${fechamento.fechadoPor} · `
            : `${fechamentosIndisponiveis ? MES_INDISPONIVEL : "Aberto"} · `}
          <Link href={caminhoDoFechamento(mes.chave)} className="conc-mes-link">
            {fechamento ? "Ver o fechamento" : `Fechamento de ${nomeDoMes}`}
          </Link>
        </dd>
      </dl>
      <div className="conc-previa-acoes">
        {/* pelo endereço só do banco, que abre a rodada que vale */}
        <Link href={caminhoDaConciliacao(extratoBancoId)} className="btn btn-primary">
          Abrir a comparação
        </Link>
        {/* como na comparação: com o mês fechado, nada se concilia de novo */}
        {!fechamento && !fechamentosIndisponiveis && (
          <NovaVersao extratoBancoId={extratoBancoId} extratoSistemaId={execucao.extratoSistemaId} />
        )}
      </div>
    </aside>
  );
}
