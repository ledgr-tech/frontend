"use client";

import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import Link from "@/lib/link-do-app";
import { useRoteador } from "@/lib/roteador";
import type { Execucao } from "@/lib/adaptadores";
import { caminhoDaConciliacao } from "@/lib/caminhos";
import { salvar } from "../conciliacoes/[id]/exportar-csv";
import { buscarNoHistorico } from "../conciliacoes/acoes";
import { passaNoFiltro, seloDaConciliacao } from "../dashboard/lista";
import { formatarDataHora, formatarInteiro, plural } from "../dashboard/resumo";
import { competencia, tituloDaCompetencia } from "../fechamentos/fechamento";
import { planilha, serialDoExcel, TIPO_XLSX, type Coluna, type Valor } from "@/lib/planilha";
import { FaixaFiltros } from "../faixa-filtros";
import { mostrarPreviaDoEscolhido } from "../grupo";
import { useFiltroNaUrl } from "../filtro-na-url";
import { IconeOrigem } from "../icone-origem";
import { NomeDoArquivo } from "../nome-do-arquivo";
import { chegarNaRolagem } from "@/lib/chegada-na-rolagem";
import { useTrocaSuave } from "@/lib/troca-suave";
import {
  LEGENDA_DOS_TONS,
  conciliados,
  matchNaTela,
  paraRevisar,
  porConciliacao,
  porMes,
  segmentos,
  taxaDeMatch,
  type ConciliacaoNoHistorico,
  type MesDoHistorico,
  type SituacaoNoHistorico,
} from "./execucoes";
import { ListaVazia } from "../lista-vazia";

/**
 * O histórico em folhas, como Conciliações (revisão de 29/10, versão B do artefato "Histórico e
 * Empresas no padrão"): cada extrato do banco é o par de folhas, agrupadas pelo mês do extrato, e ao
 * lado a prévia da escolhida, com o que bateu na rodada que vale e todas as rodadas que ela teve
 * (anteriores e refeitas). Um clique escolhe; dois abrem a comparação. Fica no cliente pelo filtro e
 * pela escolha; as execuções chegam prontas da página, que roda no servidor.
 */

type Filtro = "todas" | "pendentes";

const FILTROS: { id: Filtro; rotulo: string; vazio: string; dica?: string }[] = [
  { id: "todas", rotulo: "Todas", vazio: "Nenhuma conciliação nesta página." },
  { id: "pendentes", rotulo: "Com pendência", vazio: "Nenhuma conciliação com pendência nesta página.", dica: "Nos meses abertos, o que está nela foi conciliado ou já tem decisão." },
];

// abaixo disso a prévia sobe para antes das folhas (o mesmo corte do .conc-mesa em globals.css)
const PREVIA_AO_LADO = "(min-width: 1100px)";

function mesFechado(conciliacao: ConciliacaoNoHistorico, fechados: string[] | null): boolean | null {
  if (fechados === null) return null;
  return fechados.includes(conciliacao.competencia);
}

function comPendencia(conciliacao: ConciliacaoNoHistorico, fechados: string[] | null): boolean {
  return passaNoFiltro({ execucao: conciliacao.principal.execucao }, mesFechado(conciliacao, fechados), "pendentes");
}

/**
 * "24/09 14:02" quando rodou no ano do mês do extrato, que o título já diz; com o ano quando não (o
 * extrato de dezembro conciliado em janeiro).
 */
function quandoRodou(iso: string, ano: string): string {
  const completa = formatarDataHora(iso);
  return completa.slice(6, 10) === ano ? completa.replace(/\/\d{4}/, "") : completa;
}

// O campo atual da API vale por par, não pelo extrato do banco (#341).
function situacaoVisivel(situacao: SituacaoNoHistorico, parcial: boolean) {
  return parcial && situacao !== "substituida" ? "indefinida" : situacao;
}

function textoDaRodada({ principal, rodadas }: ConciliacaoNoHistorico, parcial: boolean): string {
  if (parcial) return principal.situacao === "substituida" ? "Execução substituída" : "Execução nesta página";
  return `Rodada ${principal.rodada} de ${rodadas}`;
}

const SELO: Record<ReturnType<typeof situacaoVisivel>, { rotulo: string; classe: string }> = {
  indefinida: { rotulo: "Vigência não confirmada", classe: "selo" },
  vale: { rotulo: "Vale", classe: "selo selo-ok" },
  anterior: { rotulo: "Anterior", classe: "selo" },
  // refeita depois com os mesmos arquivos: o traço diz que está no histórico mas não vale
  substituida: { rotulo: "Substituída", classe: "selo hist-selo-substituida" },
};

function metaDoMes(mes: MesDoHistorico, fechados: string[] | null): string {
  if (fechados === null) return plural(mes.conciliacoes.length, "conciliação", "conciliações");
  const pendentes = mes.conciliacoes.filter((conciliacao) => comPendencia(conciliacao, fechados)).length;
  return [
    plural(mes.conciliacoes.length, "conciliação", "conciliações"),
    pendentes > 0 ? `${formatarInteiro(pendentes)} com pendência` : "sem pendência",
  ].join(" · ");
}

function caminhoDoHistorico(busca: URLSearchParams): string {
  const query = busca.toString();
  return query ? `/historico?${query}` : "/historico";
}

/** O link de outra página do histórico. Leva o filtro junto, que muda no endereço sem passar pelo servidor (#714). */
export function LinkDaPagina({ pagina, children }: { pagina: number; children: ReactNode }) {
  const busca = new URLSearchParams(useSearchParams());
  if (pagina === 0) busca.delete("pagina");
  else busca.set("pagina", String(pagina));
  const query = busca.toString();
  return (
    <Link href={query ? `/historico?${query}` : "/historico"} className="btn btn-secondary">
      {children}
    </Link>
  );
}

export function HistoricoPorConciliacao({
  execucoes,
  parcial = false,
  mesesFechados = [],
  mesesDisponiveis = [],
  mesesIncompletos = false,
  mes = null,
  paginacao,
}: {
  execucoes: Execucao[];
  parcial?: boolean;
  mesesFechados?: string[] | null;
  mesesDisponiveis?: string[];
  mesesIncompletos?: boolean;
  mes?: string | null;
  paginacao?: { pagina: number; total: number; porPagina: number; naPagina: number };
}) {
  const router = useRoteador();
  const situacaoConhecida = mesesFechados !== null;
  const fechados = mesesFechados;
  const [filtroEscolhido, setFiltro] = useFiltroNaUrl("filtro", FILTROS.map((item) => item.id), "todas");
  const filtro = situacaoConhecida ? filtroEscolhido : "todas";
  const filtroAtual = FILTROS.find((item) => item.id === filtro);
  const [termo, setTermo] = useState("");
  const termoLimpo = termo.trim();
  const campoBusca = useRef<HTMLInputElement>(null);
  const [busca, setBusca] = useState<{
    termo: string;
    mes: string | null;
    dados: { execucoes: Execucao[]; incompleto: boolean } | null;
  } | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const previa = useRef<HTMLElement>(null);
  const resultado = termoLimpo && busca?.termo === termoLimpo && busca.mes === mes ? busca : null;
  const listaAtual = termoLimpo ? resultado?.dados?.execucoes : execucoes;
  const parcialNaLista = resultado?.dados?.incompleto ?? parcial;
  const grupos = useMemo(() => {
    const todas = porConciliacao(listaAtual ?? []);
    return { todas, pendentes: todas.filter((conciliacao) => comPendencia(conciliacao, fechados)) };
  }, [listaAtual, fechados]);
  const { meses, emVista } = useMemo(() => {
    const meses = porMes(grupos[filtro]);
    const emVista = meses.flatMap((item) => item.conciliacoes.map((conciliacao) => ({ conciliacao, mes: item })));
    return { meses, emVista };
  }, [grupos, filtro]);
  // a escolhida que o filtro escondeu dá lugar à primeira à vista
  const atual = emVista.find((item) => item.conciliacao.extratoBancoId === escolhida) ?? emVista[0] ?? null;
  useTrocaSuave(previa, atual?.conciliacao.extratoBancoId);
  const lista = useRef<HTMLDivElement>(null);
  useTrocaSuave(lista, `${filtro}:${mes ?? ""}:${termoLimpo}`);

  useEffect(() => {
    if (termoLimpo === "") return;
    let viva = true;
    const espera = window.setTimeout(() => {
      const pedido = { termo: termoLimpo, mes };
      void buscarNoHistorico(termoLimpo, mes ?? undefined).then(
        (resposta) => {
          if (viva) setBusca({ ...pedido, dados: resposta.ok ? resposta.dados : null });
        },
        () => {
          if (viva) setBusca({ ...pedido, dados: null });
        },
      );
    }, 250);
    return () => {
      viva = false;
      window.clearTimeout(espera);
    };
  }, [termoLimpo, mes, tentativa]);

  const escolher = useCallback((id: string, peloTeclado: boolean) => {
    setEscolhida(id);
    // com a prévia acima das folhas, escolher sem ver o que mudou não diria nada
    if (!window.matchMedia?.(PREVIA_AO_LADO).matches) mostrarPreviaDoEscolhido(previa.current, peloTeclado);
  }, []);

  function escolherMes(proximo: string) {
    const endereco = new URLSearchParams(window.location.search);
    if (proximo) endereco.set("mes", proximo);
    else endereco.delete("mes");
    endereco.delete("pagina");
    router.push(caminhoDoHistorico(endereco));
  }

  const buscando = termoLimpo !== "" && !resultado;
  const buscaFalhou = resultado?.dados === null;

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
              {item.rotulo} ({grupos[item.id].length})
            </button>
          ))}
        </div>
        )}
        <div className="empresas-filtros">
          <input
            ref={campoBusca}
            type="search"
            className="input empresas-busca"
            aria-label="Buscar por arquivo"
            placeholder="Buscar por arquivo"
            autoComplete="off"
            maxLength={100}
            value={termo}
            onChange={(evento) => {
              setBusca(null);
              setTermo(evento.target.value);
            }}
          />
          <select
            className="input hist-mes"
            aria-label="Mês"
            value={mes ?? ""}
            onChange={(evento) => escolherMes(evento.target.value)}
          >
            <option value="">Todos os meses</option>
            {mes && !mesesDisponiveis.includes(mes) && <option value={mes}>{tituloDaCompetencia(mes)}</option>}
            {mesesDisponiveis.map((chave) => (
              <option key={chave} value={chave}>
                {tituloDaCompetencia(chave)}
              </option>
            ))}
          </select>
        </div>
        <ul className="hist-legenda" aria-label="Legenda das barras">
          {LEGENDA_DOS_TONS.map((item) => (
            <li key={item.tom}>
              <span className="hist-legenda-cor" data-tom={item.tom} aria-hidden="true" />
              {item.rotulo}
            </li>
          ))}
        </ul>
      </FaixaFiltros>

      {termoLimpo && (
        <p className="vg-nota" role="note">
          A busca filtra a lista. O gráfico e a planilha continuam mostrando a página original.
        </p>
      )}
      {parcial && termoLimpo === "" && (
        <p className="vg-nota" role="note">
          O histórico e a planilha incluem apenas esta página. Outras páginas podem conter mais rodadas
          da mesma conciliação. Abra a comparação para conferir a rodada vigente.
        </p>
      )}

      {mesesFechados === null && (
        <p role="status" className="vg-nota">
          Não deu para saber quais meses estão fechados.{" "}
          <button type="button" className="btn btn-secondary" onClick={() => router.refresh()}>
            Tentar de novo
          </button>
        </p>
      )}

      {mesesIncompletos && (
        <p role="status" className="vg-nota">
          Não deu para listar todos os meses.{" "}
          <button type="button" className="btn btn-secondary" onClick={() => router.refresh()}>
            Tentar de novo
          </button>
        </p>
      )}

      {buscaFalhou && (
        <p role="status" className="vg-nota">
          Não deu para buscar no histórico.{" "}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setBusca(null);
              setTentativa((n) => n + 1);
            }}
          >
            Tentar de novo
          </button>
        </p>
      )}

      {buscando && (
        <p role="status" className="vg-nota">
          Buscando…
        </p>
      )}

      {resultado?.dados?.incompleto && (
        <p className="vg-nota" role="note">
          A busca leu só uma parte do histórico. Pode haver outra conciliação com esse arquivo.
        </p>
      )}

      {buscando || buscaFalhou ? null : !atual ? (
        termoLimpo === "" ? (
        <ListaVazia titulo={filtroAtual?.vazio ?? ""} texto={filtroAtual?.dica}>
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
                ? `Nenhuma conciliação bate com “${termoLimpo}”.`
                : `Nenhuma conciliação em “${filtroAtual?.rotulo}” bate com “${termoLimpo}”.`}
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
            {meses.map((mes) => (
              <section key={mes.chave} aria-labelledby={`hist-mes-${mes.chave}`}>
                <div className="conc-mes">
                  <h2 id={`hist-mes-${mes.chave}`} className="conc-mes-titulo">
                    {mes.titulo}
                  </h2>
                  <span className="conc-mes-meta">{metaDoMes(mes, fechados)}</span>
                </div>
                <ul className="conc-folhas">
                  {mes.conciliacoes.map((conciliacao) => (
                    <li key={conciliacao.extratoBancoId} ref={chegarNaRolagem}>
                      <Folha
                        conciliacao={conciliacao}
                        ano={mes.chave.slice(0, 4)}
                        escolhida={conciliacao.extratoBancoId === atual.conciliacao.extratoBancoId}
                        parcial={parcialNaLista}
                        onEscolher={(peloTeclado) => escolher(conciliacao.extratoBancoId, peloTeclado)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <Previa ref={previa} parcial={parcialNaLista} conciliacao={atual.conciliacao} mes={atual.mes} />
        </div>
      )}
      {paginacao && termoLimpo === "" && (paginacao.pagina > 0 || paginacao.pagina * paginacao.porPagina + paginacao.naPagina < paginacao.total) && (
        <nav className="paginacao" aria-label="Páginas do histórico">
          <span className="paginacao-conta">
            {`${formatarInteiro(paginacao.pagina * paginacao.porPagina + 1)}–${formatarInteiro(paginacao.pagina * paginacao.porPagina + paginacao.naPagina)} de ${formatarInteiro(paginacao.total)}`}
          </span>
          <div className="paginacao-botoes">
            {paginacao.pagina > 0 && <LinkDaPagina pagina={paginacao.pagina - 1}>Mais recentes</LinkDaPagina>}
            {paginacao.pagina * paginacao.porPagina + paginacao.naPagina < paginacao.total && (
              <LinkDaPagina pagina={paginacao.pagina + 1}>Mais antigas</LinkDaPagina>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}

/** O par de folhas de uma conciliação, como em Conciliações, com as rodadas no pé. */
const Folha = memo(function Folha({
  parcial,
  conciliacao,
  ano,
  escolhida,
  onEscolher,
}: {
  conciliacao: ConciliacaoNoHistorico;
  /** O ano do mês do extrato, que o título do mês já diz. */
  ano: string;
  escolhida: boolean;
  parcial: boolean;
  onEscolher: (peloTeclado: boolean) => void;
}) {
  const router = useRoteador();
  const { extratoBancoId, arquivoBanco, principal, rodadas } = conciliacao;
  const { execucao } = principal;
  const selo = seloDaConciliacao(principal);
  return (
    <button
      type="button"
      className="conc-folha"
      aria-pressed={escolhida}
      onClick={(evento) => onEscolher(evento.detail === 0)}
      // atalho para a comparação, como em Conciliações; o clique simples só escolhe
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
            <NomeDoArquivo nome={execucao.arquivoSistema} />
          </span>
        </span>
      </span>
      <span className="sr-only">{`${arquivoBanco} × ${execucao.arquivoSistema}`}</span>
      <span className="conc-progresso">
        {execucao.lancamentos > 0 && <BarraDoResultado execucao={execucao} />}
        <span className="conc-folha-pe">
          <span className="hist-taxa">{`${matchNaTela(execucao)} conciliado automaticamente`}</span>
          <span className={`selo selo-${selo.tom}`}>{selo.rotulo}</span>
        </span>
      </span>
      <span className="conc-folha-pe">
        <time dateTime={execucao.executadaEm} title={formatarDataHora(execucao.executadaEm)}>
          {quandoRodou(execucao.executadaEm, ano)}
        </time>
        {!parcial && <QuadradosDasRodadas rodada={principal.rodada} rodadas={rodadas} />}
        <span className="sr-only">{textoDaRodada(conciliacao, parcial)}</span>
      </span>
    </button>
  );
});

/** A conciliação escolhida, ao lado das folhas: o que bateu na rodada que vale e cada execução que ela teve. */
function Previa({
  ref,
  parcial,
  conciliacao,
  mes,
}: {
  ref: React.Ref<HTMLElement>;
  parcial: boolean;
  conciliacao: ConciliacaoNoHistorico;
  mes: MesDoHistorico;
}) {
  const { extratoBancoId, arquivoBanco, principal, execucoes } = conciliacao;
  const { execucao } = principal;
  const revisar = paraRevisar(execucao);
  const ano = mes.chave.slice(0, 4);
  return (
    <aside ref={ref} className="conc-previa" aria-label="Conciliação escolhida" data-tutorial="previa">
      {/* na troca são anunciados o mês, o título e os arquivos, que dizem qual é ela; a prévia inteira seria lida a cada escolha */}
      <span className="rotulo" aria-live="polite">{mes.titulo}</span>
      <h2 className="conc-previa-titulo" tabIndex={-1} aria-live="polite">{textoDaRodada(conciliacao, parcial)}</h2>
      <div className="conc-previa-arquivos" aria-live="polite">
        <span className="hist-arquivo">
          <IconeOrigem origem="banco" tamanho={14} />
          <NomeDoArquivo nome={arquivoBanco} />
        </span>
        <span className="hist-arquivo hist-arquivo-sistema">
          <IconeOrigem origem="sistema" tamanho={13} />
          <NomeDoArquivo nome={execucao.arquivoSistema} prefixo="× " />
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
        <dt>Pendências</dt>
        <dd>
          {revisar > 0 ? plural(revisar, "linha", "linhas") : "Nenhuma"}
          {execucao.justificadas > 0 && ` · ${plural(execucao.justificadas, "justificada", "justificadas")}`}
        </dd>
        <dt>Tolerância</dt>
        <dd>{execucao.toleranciaDias === 1 ? "1 dia" : `${formatarInteiro(execucao.toleranciaDias)} dias`}</dd>
        <dt>Rodou em</dt>
        <dd>{formatarDataHora(execucao.executadaEm)}</dd>
      </dl>
      {execucoes.length > 1 && (
        <div className="hist-previa-rodadas">
          <h3 className="hist-previa-rodadas-titulo">Execuções desta conciliação</h3>
          <ol className="hist-previa-execucoes" aria-label={`Execuções de ${arquivoBanco}`}>
            {execucoes.map(({ execucao: item, rodada, situacao }) => {
              const visivel = situacaoVisivel(situacao, parcial);
              const selo = SELO[visivel];
              return (
                <li key={item.id} className="hist-previa-execucao" data-situacao={visivel}>
                  <span className="hist-previa-execucao-nome">{parcial ? item.arquivoSistema : `Rodada ${rodada} · ${item.arquivoSistema}`}</span>
                  <span className={selo.classe}>{selo.rotulo}</span>
                  <span className="hist-previa-execucao-numeros">
                    <time dateTime={item.executadaEm}>{quandoRodou(item.executadaEm, ano)}</time>
                    {` · ${matchNaTela(item)} conciliado automaticamente · ${plural(paraRevisar(item), "pendência", "pendências")}`}
                  </span>
                  {/* a rodada anterior ainda abre, com o aviso de que há uma mais recente; a refeita não:
                      o backend só guarda o resultado mais novo de cada par */}
                  {(visivel === "anterior" || visivel === "indefinida") && (
                    <Link
                      href={caminhoDaConciliacao(item.extratoBancoId, item.extratoSistemaId)}
                      className="btn btn-ghost hist-previa-execucao-ver"
                      aria-label={parcial ? `Ver execução de ${item.arquivoSistema}` : `Ver a rodada ${rodada}`}
                    >
                      Ver
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <div className="conc-previa-acoes">
        {/* pelo endereço só do banco, que abre a rodada que vale */}
        <Link href={caminhoDaConciliacao(extratoBancoId)} className="btn btn-primary">
          Abrir a comparação
        </Link>
      </div>
    </aside>
  );
}

/**
 * Os quadrados das rodadas, ligados pelo fio, com o da rodada que vale cheio: o desenho da faixa
 * da comparação, menor. Só para o olho; quem usa diz a rodada em texto ao lado.
 */
export function QuadradosDasRodadas({ rodada, rodadas }: { rodada: number; rodadas: number }) {
  return (
    <span className="hist-rodadas" aria-hidden="true">
      {Array.from({ length: rodadas }, (_, indice) => (
        <Fragment key={indice}>
          {indice > 0 && <span className="rodadas-fio" />}
          <span className="rodadas-quadrado" data-vale={indice + 1 === rodada || undefined}>
            {indice + 1}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

/** A barra do que casou e do que pediu revisão; quem usa diz o mesmo em texto ao lado. */
export function BarraDoResultado({ execucao }: { execucao: Execucao }) {
  return (
    <span className="hist-resultado-barra" aria-hidden="true">
      {segmentos(execucao).map((parte) => (
        <span
          key={parte.tom}
          data-tom={parte.tom}
          style={{ flexGrow: parte.quantidade }}
          title={`${parte.rotulo}: ${formatarInteiro(parte.quantidade)}`}
        />
      ))}
    </span>
  );
}

/** As colunas da planilha do histórico: a largura cabe o valor mais comum sem cortar, e cada número no formato dele. */
export const COLUNAS_DO_HISTORICO: Coluna[] = [
  { titulo: "Mês", largura: 16 },
  { titulo: "Executada em", largura: 17, formato: "dataHora" },
  { titulo: "Arquivo do banco", largura: 34 },
  { titulo: "Rodada", largura: 9, formato: "inteiro" },
  { titulo: "Arquivo do sistema", largura: 34 },
  { titulo: "Lançamentos", largura: 13, formato: "inteiro" },
  { titulo: "Conciliados", largura: 13, formato: "inteiro" },
  { titulo: "Justificadas", largura: 13, formato: "inteiro" },
  { titulo: "Taxa de conciliação", largura: 20, formato: "porcentagem" },
  { titulo: "Tolerância (dias)", largura: 17, formato: "inteiro" },
  { titulo: "Situação", largura: 24 },
];

/**
 * O histórico desta página, uma linha por execução, nos valores que a planilha formata (a taxa de 0 a 1). Numa
 * página parcial a rodada fica vazia e a situação não afirma o que vale: a conciliação pode estar cortada.
 */
export function linhasDoHistorico(execucoes: Execucao[], parcial = false): Valor[][] {
  const porId = new Map(
    porConciliacao(execucoes).flatMap((conciliacao) => conciliacao.execucoes.map((item) => [item.execucao.id, item])),
  );
  return execucoes.map((execucao) => {
    const item = porId.get(execucao.id)!;
    // A taxa é automática. A coluna Conciliados também soma os pares aceitos manualmente.
    const taxa = taxaDeMatch(execucao);
    return [
      tituloDaCompetencia(competencia(execucao.periodoInicio, execucao.executadaEm)),
      serialDoExcel(execucao.executadaEm),
      execucao.arquivoBanco,
      parcial ? null : item.rodada,
      execucao.arquivoSistema,
      execucao.lancamentos,
      conciliados(execucao),
      execucao.justificadas,
      // 100% só quando é tudo, como em formatarPercentual
      taxa === null ? null : Math.min(Math.round(taxa * 10), taxa < 100 ? 999 : 1000) / 1000,
      execucao.toleranciaDias,
      SELO[situacaoVisivel(item.situacao, parcial)].rotulo,
    ];
  });
}

export function ExportarHistorico({ execucoes, pagina }: { execucoes: Execucao[]; pagina?: number }) {
  const parcial = pagina !== undefined;
  const nome = parcial ? `ledgr-historico-pagina-${pagina + 1}.xlsx` : "ledgr-historico.xlsx";
  return (
    <button
      type="button"
      className="btn btn-secondary"
      onClick={() =>
        salvar(
          new Blob([planilha("Histórico", COLUNAS_DO_HISTORICO, linhasDoHistorico(execucoes, parcial))], { type: TIPO_XLSX }),
          nome,
        )
      }
    >
      {parcial ? "Exportar esta página" : "Exportar histórico"}
    </button>
  );
}
