"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@/lib/link-do-app";
import { useRoteador } from "@/lib/roteador";
import { useEmpresaAtiva } from "@/lib/empresa-ativa";
import { caminhoDaConciliacao, caminhoDoOriginal } from "@/lib/caminhos";
import { avisarConciliacaoMudou } from "@/lib/eventos";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { useCobranca, useGuardaArquivoOriginal, usePodeFechar } from "../conta";
import { salvar } from "../conciliacoes/[id]/exportar-csv";
import type { Tom } from "@/lib/mock-data";
import { ArrowRight } from "lucide-react";
import { conciliar, type ArquivoExtrato, type ResumoDaRodada } from "../conciliacoes/acoes";
import { formatarDataHora, formatarInteiro, formatarPercentual } from "../dashboard/resumo";
import { tituloDaCompetencia } from "../fechamentos/fechamento";
import { FaixaFiltros } from "../faixa-filtros";
import { Grupo, alternarNoConjunto, mostrarPainelDoEscolhido } from "../grupo";
import { IconeOrigem } from "../icone-origem";
import { NomeDoArquivo } from "../nome-do-arquivo";
import { formatarMoeda } from "@/lib/mock-data";
import { data } from "../saldo";
import { agrupamentoSalvo, salvarAgrupamento, type Agrupamento } from "./agrupamento";

/**
 * A galeria de "Extratos carregados" do design: cada arquivo é uma folha, e o
 * selecionado abre no painel ao lado. Fica no cliente só pelo filtro e pela
 * seleção — os dados chegam prontos da página, que roda no servidor.
 *
 * Do painel do design ficaram de fora caminho, tamanho, hash, "enviado por",
 * "Abrir o arquivo" e "Copiar caminho": o backend não guarda nada disso.
 */

type Filtro = "todos" | "banco" | "sistema" | "problema" | "nao-conciliados";

const FILTROS: { id: Filtro; rotulo: string; vazio: string }[] = [
  { id: "todos", rotulo: "Todos", vazio: "Nenhum arquivo." },
  { id: "banco", rotulo: "Do banco", vazio: "Nenhum arquivo do banco." },
  { id: "sistema", rotulo: "Do sistema", vazio: "Nenhum arquivo do sistema." },
  { id: "problema", rotulo: "Com problema", vazio: "Nenhum arquivo com problema." },
  { id: "nao-conciliados", rotulo: "Não conciliados", vazio: "Todos os arquivos já foram conciliados." },
];


const AGRUPAMENTOS: { id: Agrupamento; rotulo: string }[] = [
  { id: "mes", rotulo: "Mês" },
  { id: "ano", rotulo: "Ano" },
  { id: "nenhum", rotulo: "Nenhum" },
];

type GrupoDeArquivos = { chave: string; titulo: string; arquivos: ArquivoExtrato[] };

/** O grupo de quem ainda não tem período: enviado e não lido, ou sem lançamento válido. */
const SEM_PERIODO = "sem-periodo";

/**
 * Os arquivos por competência (o mês em que o extrato começa, o mesmo do fechamento) ou por ano
 * dela, do mais recente para o mais antigo, e no fim os que ainda não têm período. A grade põe o
 * banco antes do sistema; dentro de cada origem seguem na ordem em que chegam (o enviado por último antes).
 */
function agrupar(arquivos: ArquivoExtrato[], como: "mes" | "ano"): GrupoDeArquivos[] {
  const grupos = new Map<string, ArquivoExtrato[]>();
  for (const arquivo of arquivos) {
    const chave = arquivo.competencia === null ? SEM_PERIODO : como === "mes" ? arquivo.competencia : arquivo.competencia.slice(0, 4);
    grupos.set(chave, [...(grupos.get(chave) ?? []), arquivo]);
  }
  return [...grupos]
    .sort(([a], [b]) => (a === SEM_PERIODO ? 1 : b === SEM_PERIODO ? -1 : b.localeCompare(a)))
    .map(([chave, doGrupo]) => ({
      chave,
      titulo: chave === SEM_PERIODO ? "Sem período" : como === "mes" ? tituloDaCompetencia(chave) : chave,
      arquivos: doGrupo,
    }));
}

/** Banco antes de sistema na grade, mantendo a ordem de chegada em cada origem para não alternarem ao acaso. */
function bancoAntes(arquivos: ArquivoExtrato[]): ArquivoExtrato[] {
  return [...arquivos].sort((a, b) => Number(b.origem === "banco") - Number(a.origem === "banco"));
}

function resumoDoGrupo(arquivos: ArquivoExtrato[]): string {
  const problemas = arquivos.filter(temProblema).length;
  const total = `${formatarInteiro(arquivos.length)} ${arquivos.length === 1 ? "arquivo" : "arquivos"}`;
  return problemas > 0 ? `${total} · ${formatarInteiro(problemas)} com problema` : total;
}

const ORIGEM = { banco: "Extrato do banco", sistema: "Extrato do sistema" };

/** Linhas da folha desenhada: a largura varia por arquivo, sem sortear a cada render. */
const LINHAS_DA_FOLHA = 9;

function temProblema(arquivo: ArquivoExtrato): boolean {
  return arquivo.situacao === "erro" || arquivo.situacao === "concluido_com_erros" || arquivo.naoLidas > 0;
}

function passaNoFiltro(arquivo: ArquivoExtrato, filtro: Filtro): boolean {
  if (filtro === "banco" || filtro === "sistema") return arquivo.origem === filtro;
  if (filtro === "problema") return temProblema(arquivo);
  if (filtro === "nao-conciliados") return !arquivo.conciliado;
  return true;
}

/** A versão do extrato do sistema que uma mais nova substituiu na mesma conciliação. */
function versaoAnterior(arquivo: ArquivoExtrato): number | null {
  return arquivo.rodada && arquivo.rodada.numero < arquivo.rodada.total ? arquivo.rodada.numero : null;
}

function situacao(arquivo: ArquivoExtrato): { rotulo: string; curto?: string; tom: Tom } {
  switch (arquivo.situacao) {
    case "concluido": {
      // lido, e ainda fora de qualquer conciliação
      if (!arquivo.conciliado) return { rotulo: "Não conciliado", tom: "neutro" };
      // entrou numa rodada que já não vale: foi conciliado, mas não é ele que conta
      const anterior = versaoAnterior(arquivo);
      return anterior === null
        ? { rotulo: "Conciliado", tom: "ok" }
        : { rotulo: `Versão anterior · rodada ${anterior}`, curto: `Anterior · R${anterior}`, tom: "neutro" };
    }
    case "concluido_com_erros":
      return { rotulo: "Com linhas não lidas", tom: "atencao" };
    case "erro":
      return { rotulo: "Rejeitado", tom: "risco" };
    case "pendente":
    case "processando":
      return { rotulo: "Processando", tom: "neutro" };
  }
}

function extensao(nome: string): string {
  const partes = nome.split(".");
  return partes.length > 1 ? partes[partes.length - 1].toUpperCase().slice(0, 4) : "ARQ";
}

function conteudo(arquivo: ArquivoExtrato): string {
  if (arquivo.lancamentos === null) return "Conteúdo indisponível";
  return `${formatarInteiro(arquivo.lancamentos)} ${arquivo.lancamentos === 1 ? "lançamento" : "lançamentos"}`;
}

function semente(id: string): number {
  let soma = 0;
  for (const letra of id) soma = (soma * 31 + letra.charCodeAt(0)) % 997;
  return soma;
}

function Folha({ arquivo }: { arquivo: ArquivoExtrato }) {
  const base = semente(arquivo.id);
  const problema = temProblema(arquivo);
  return (
    <span className="extrato-folha" data-origem={arquivo.origem} aria-hidden="true">
      <span className="extrato-folha-titulo">{ORIGEM[arquivo.origem]}</span>
      <span className="extrato-folha-linhas">
        {Array.from({ length: LINHAS_DA_FOLHA }, (_, i) => (
          <span
            key={i}
            className="extrato-folha-linha"
            // as linhas douradas marcam o arquivo que tem linha não lida, como no design
            data-marcada={problema && (i === 3 || i === 6) ? "true" : undefined}
          >
            <span style={{ maxWidth: `${34 + ((base + i * 13) % 44)}%` }} />
            <span />
          </span>
        ))}
      </span>
      <span className="extrato-etiqueta" data-problema={problema ? "true" : undefined}>
        {extensao(arquivo.nome)}
      </span>
    </span>
  );
}

export function Galeria({ arquivos }: { arquivos: ArquivoExtrato[] }) {
  const router = useRoteador();
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [selecionado, setSelecionado] = useState<string | null>(arquivos[0]?.id ?? null);
  // por mês de saída (com dezenas de arquivos, a grade solta virava uma parede de folhas), até ler a
  // escolha salva: ela só existe no navegador, e lida já no primeiro render o HTML do servidor divergiria
  const [agrupamento, setAgrupamento] = useState<Agrupamento>("mes");
  // os grupos recolhidos pelo título, pela chave (AAAA-MM ou AAAA), que não se repete entre os modos
  const [fechados, setFechados] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAgrupamento(agrupamentoSalvo());
  }, []);

  function escolherAgrupamento(proximo: Agrupamento) {
    salvarAgrupamento(proximo);
    setAgrupamento(proximo);
  }

  const visiveis = arquivos.filter((arquivo) => passaNoFiltro(arquivo, filtro));
  // se o filtro esconder o selecionado, o painel passa ao primeiro visível
  const aberto = visiveis.find((arquivo) => arquivo.id === selecionado) ?? visiveis[0] ?? null;

  const grade = (doGrupo: ArquivoExtrato[], selecionadoId: string) => (
    <div className="extratos-grade">
      {bancoAntes(doGrupo).map((arquivo) => {
        const selo = situacao(arquivo);
        return (
          <button
            key={arquivo.id}
            type="button"
            className="extrato-cartao"
            // hover e seleção na cor da situação do arquivo, como o selo
            data-tom={selo.tom}
            aria-pressed={arquivo.id === selecionadoId}
            onClick={() => {
              setSelecionado(arquivo.id);
              mostrarPainelDoEscolhido();
            }}
            // atalho de quem já conhece a tela; o botão do painel faz o mesmo para teclado e toque
            onDoubleClick={() => arquivo.resultado && router.push(arquivo.resultado)}
          >
            <Folha arquivo={arquivo} />
            <span className="extrato-nome extrato-nome-arquivo">
              <IconeOrigem origem={arquivo.origem} tamanho={15} />
              <NomeDoArquivo nome={arquivo.nome} />
            </span>
            <span className="extrato-meta">{conteudo(arquivo)}</span>
            <span
              className={selo.tom === "neutro" ? "selo extrato-selo" : `selo selo-${selo.tom} extrato-selo`}
              title={selo.rotulo}
            >
              {selo.curto ? (
                <>
                  <span aria-hidden="true">{selo.curto}</span>
                  <span className="sr-only">{selo.rotulo}</span>
                </>
              ) : (
                selo.rotulo
              )}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="extratos-corpo">
      {/* a faixa fica presa sob a barra do topo enquanto as folhas rolam */}
      <FaixaFiltros tutorial="filtros">
        <div className="pills segmentado" role="group" aria-label="Filtrar arquivos">
          {FILTROS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="pill"
              aria-pressed={filtro === item.id}
              onClick={() => setFiltro(item.id)}
            >
              {item.rotulo} ({arquivos.filter((arquivo) => passaNoFiltro(arquivo, item.id)).length})
            </button>
          ))}
        </div>
        <div className="extratos-agrupar">
          <span id="extratos-agrupar-rotulo" className="extratos-agrupar-rotulo">
            Agrupar por
          </span>
          <div className="pills segmentado" role="group" aria-labelledby="extratos-agrupar-rotulo">
            {AGRUPAMENTOS.map((item) => (
              <button
                key={item.id}
                type="button"
                className="pill"
                aria-pressed={agrupamento === item.id}
                onClick={() => escolherAgrupamento(item.id)}
              >
                {item.rotulo}
              </button>
            ))}
          </div>
        </div>
      </FaixaFiltros>

      {aberto === null ? (
        <p className="extratos-vazio">{FILTROS.find((item) => item.id === filtro)?.vazio}</p>
      ) : (
        <div className="extratos-area">
          {agrupamento === "nenhum" ? (
            grade(visiveis, aberto.id)
          ) : (
            <div className="grupos" data-tutorial="arquivos">
              {agrupar(visiveis, agrupamento).map((grupo) => (
                <Grupo
                  key={grupo.chave}
                  id={`extratos-${grupo.chave}`}
                  titulo={grupo.titulo}
                  resumo={resumoDoGrupo(grupo.arquivos)}
                  fechado={fechados.has(grupo.chave)}
                  onAlternar={() => setFechados(alternarNoConjunto(grupo.chave))}
                >
                  {grade(grupo.arquivos, aberto.id)}
                </Grupo>
              ))}
            </div>
          )}
          <Painel key={aberto.id} arquivo={aberto} arquivos={arquivos} />
        </div>
      )}
    </div>
  );
}

function Painel({ arquivo, arquivos }: { arquivo: ArquivoExtrato; arquivos: ArquivoExtrato[] }) {
  const selo = situacao(arquivo);
  const { naoLidas } = arquivo;
  const guardaOriginal = useGuardaArquivoOriginal();
  // o mesmo papel que fecha o mês; o backend responde 403 ao analista de qualquer jeito
  const podeBaixar = usePodeFechar();
  return (
    <section className="extrato-painel" aria-label="Arquivo selecionado" data-tutorial="painel">
      <h6 style={{ margin: 0 }}>Arquivo · {selo.rotulo.toLowerCase()}</h6>
      <div className="extrato-painel-topo">
        <h3 className="extrato-painel-nome">{arquivo.nome}</h3>
        <IconeOrigem origem={arquivo.origem} tamanho={22} />
      </div>

      {arquivo.ultimaRodada && <ResultadoDaRodada rodada={arquivo.ultimaRodada} />}

      <dl className="extrato-campos">
        <div>
          <dt>Origem</dt>
          <dd>{ORIGEM[arquivo.origem]}</dd>
        </div>
        {arquivo.periodo && (
          <div>
            <dt>Período</dt>
            <dd>
              {arquivo.periodo.inicio === arquivo.periodo.fim
                ? data(arquivo.periodo.inicio)
                : `${data(arquivo.periodo.inicio)} a ${data(arquivo.periodo.fim)}`}
            </dd>
          </div>
        )}
        <div>
          <dt>Conteúdo</dt>
          <dd>{conteudo(arquivo)}</dd>
        </div>
        {/* o saldo é do extrato do banco: é por ele que a conciliação fecha (#118) */}
        {arquivo.origem === "banco" && arquivo.saldo !== undefined && (
          <div>
            <dt>Saldo final</dt>
            <dd>{arquivo.saldo ? formatarMoeda(arquivo.saldo.final) : "Não informado no arquivo"}</dd>
          </div>
        )}
        {arquivo.origem === "banco" && arquivo.saldo && (
          <div>
            <dt>Data do saldo</dt>
            <dd>{data(arquivo.saldo.data)}</dd>
          </div>
        )}
        <div>
          <dt>Enviado em</dt>
          <dd>{formatarDataHora(arquivo.enviadoEm)}</dd>
        </div>
        {arquivo.ultimaRodada && (
          <div>
            <dt>Conciliado com</dt>
            <dd className="extrato-par">
              <IconeOrigem origem={arquivo.origem === "banco" ? "sistema" : "banco"} tamanho={14} />
              {arquivo.ultimaRodada.com}
            </dd>
          </div>
        )}
        {arquivo.conciliadoEm && (
          <div>
            <dt>Última conciliação</dt>
            <dd>{formatarDataHora(arquivo.conciliadoEm)}</dd>
          </div>
        )}
        {arquivo.ultimaRodada && (
          <div>
            <dt>Tolerância usada</dt>
            <dd>{tolerancia(arquivo.ultimaRodada.toleranciaDias)}</dd>
          </div>
        )}
        {arquivo.rodada && arquivo.rodada.total > 1 && (
          <div>
            <dt>Rodada</dt>
            <dd>{`${arquivo.rodada.numero} de ${arquivo.rodada.total}`}</dd>
          </div>
        )}
        {/* com a flag do backend desligada os dois vêm false e a linha some (#174) */}
        {(arquivo.arquivoOriginal || guardaOriginal) && (
          <div>
            <dt>Arquivo original</dt>
            <dd>{arquivo.arquivoOriginal ? "Guardado" : "Não guardado neste envio"}</dd>
          </div>
        )}
      </dl>

      {arquivo.arquivoOriginal && podeBaixar && <BaixarOriginal arquivo={arquivo} />}

      {naoLidas > 0 && (
        <div className="extrato-nao-lidas">
          <h4>
            {formatarInteiro(naoLidas)} {naoLidas === 1 ? "linha não lida" : "linhas não lidas"}
          </h4>
          {/* o motivo de cada uma vem do detalhe do arquivo; se ele não carregou, fica a contagem */}
          {arquivo.erros.length > 0 && (
            <ul>
              {arquivo.erros.map((erro) => (
                <li key={`${erro.identificador}-${erro.motivo}`}>
                  <span className="extrato-nao-lida-onde">{erro.identificador}</span>
                  <span>{erro.motivo}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {!arquivo.conciliado && lido(arquivo) && <ConciliarArquivo arquivo={arquivo} arquivos={arquivos} />}

      {arquivo.resultado && (
        <div className="extrato-abrir">
          <Link href={arquivo.resultado} className="btn btn-primary">
            {versaoAnterior(arquivo) === null ? "Ver conciliação" : `Ver a rodada ${versaoAnterior(arquivo)}`}
            <ArrowRight size={16} aria-hidden />
          </Link>
          <span className="extrato-abrir-dica">Ou clique duas vezes no arquivo.</span>
        </div>
      )}
    </section>
  );
}

const FALHA_DO_ORIGINAL = "Não foi possível baixar o arquivo original agora. Tente de novo em instantes.";

/** "Baixar original": busca com fetch, como o CSV, para o erro aparecer no painel e o nome ser o do envio. */
function BaixarOriginal({ arquivo }: { arquivo: ArquivoExtrato }) {
  const router = useRoteador();
  const empresa = useEmpresaAtiva();
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function baixar() {
    setBaixando(true);
    setErro(null);
    try {
      const resposta = await fetch(caminhoDoOriginal(arquivo.id, empresa?.id));
      if (resposta.status === 401) {
        router.push("/login");
        return;
      }
      if (!resposta.ok) {
        const corpo: { erro?: unknown } | null = await resposta.json().catch(() => null);
        setErro(typeof corpo?.erro === "string" ? corpo.erro : FALHA_DO_ORIGINAL);
        return;
      }
      salvar(await resposta.blob(), arquivo.nome);
    } catch {
      setErro(FALHA_DO_ORIGINAL);
    } finally {
      setBaixando(false);
    }
  }

  return (
    <div className="exportar-csv">
      <button type="button" className="btn btn-secondary" onClick={() => void baixar()} disabled={baixando} aria-busy={baixando}>
        {baixando ? "Baixando…" : "Baixar original"}
      </button>
      {erro && (
        <p role="alert" className="exportar-csv-erro">
          {erro}
        </p>
      )}
    </div>
  );
}

/** "± 2 dias", como a tolerância aparece nas configurações. */
function tolerancia(dias: number): string {
  return dias === 0 ? "Mesmo dia" : `± ${dias} ${dias === 1 ? "dia" : "dias"}`;
}

/**
 * O que a conciliação do arquivo deu, das contagens de `/execucoes`: quanto bateu e quantas
 * divergências ainda pedem decisão (nem justificadas nem com o valor do banco aceito, a regra de
 * `pedeDecisao` e a das pendências da mesa de fechamentos).
 */
function ResultadoDaRodada({ rodada }: { rodada: ResumoDaRodada }) {
  const pendentes = Math.max(rodada.divergencias - rodada.justificadas - (rodada.valoresAceitos ?? 0), 0);
  return (
    <div className="extrato-resultado">
      {rodada.acerto !== null && (
        <>
          <p className="extrato-resultado-numero">
            {formatarPercentual(rodada.acerto)} <span>bateu</span>
          </p>
          <span className="extrato-resultado-barra" aria-hidden="true">
            <i style={{ width: `${Math.min(Math.max(rodada.acerto, 0), 100)}%` }} />
          </span>
        </>
      )}
      <p className="extrato-resultado-pendencias" data-pendente={pendentes > 0 ? "true" : undefined}>
        {pendentes > 0
          ? `${formatarInteiro(pendentes)} ${pendentes === 1 ? "pendência" : "pendências"}`
          : "Nenhuma pendência"}
        {rodada.justificadas > 0 &&
          ` · ${formatarInteiro(rodada.justificadas)} ${rodada.justificadas === 1 ? "justificada" : "justificadas"}`}
      </p>
    </div>
  );
}

/** Lido o bastante para entrar numa conciliação: o backend recusa o que ainda processa ou deu erro. */
function lido(arquivo: ArquivoExtrato): boolean {
  return arquivo.situacao === "concluido" || arquivo.situacao === "concluido_com_erros";
}

/**
 * Um arquivo enviado que nunca entrou numa conciliação (revisão de 15/10): em vez de só dizer "Não
 * conciliado", o painel oferece conciliá-lo com um arquivo do outro lado que já está no Ledgr
 * (`POST /conciliacoes` com os dois ids), o do mesmo mês primeiro, sem enviar nada de novo.
 */
function ConciliarArquivo({ arquivo, arquivos }: { arquivo: ArquivoExtrato; arquivos: ArquivoExtrato[] }) {
  const router = useRoteador();
  const outroLado = arquivo.origem === "banco" ? "sistema" : "banco";
  // do mesmo mês primeiro; no resto, a ordem de chegada (o enviado por último antes)
  const opcoes = arquivos
    .filter((outro) => outro.origem === outroLado && lido(outro))
    .sort((a, b) => Number(b.competencia === arquivo.competencia) - Number(a.competencia === arquivo.competencia));
  const [escolhido, setEscolhido] = useState(opcoes[0]?.id ?? "");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // 402: o teste acabou (spec 2026-10-15-primeiro-uso); o motivo vem com o caminho para os planos
  const [semPlano, setSemPlano] = useState(false);
  const cobranca = useCobranca();
  const emCurso = useRef(false);

  if (opcoes.length === 0) {
    return <p className="vg-nota">{`Envie um extrato do ${outroLado} para conciliar este.`}</p>;
  }

  async function enviar() {
    if (emCurso.current) return;
    emCurso.current = true;
    const banco = arquivo.origem === "banco" ? arquivo.id : escolhido;
    const sistema = arquivo.origem === "banco" ? escolhido : arquivo.id;
    setEnviando(true);
    setErro(null);
    let resposta: Awaited<ReturnType<typeof conciliar>>;
    try {
      resposta = await conciliar(banco, sistema);
    } catch {
      resposta = { ok: false, status: 0, erro: SEM_SERVIDOR };
    }
    if (resposta.ok) {
      avisarConciliacaoMudou();
      router.push(caminhoDaConciliacao(banco, sistema));
      return;
    }
    emCurso.current = false;
    setEnviando(false);
    if (resposta.status === 401) router.push("/login");
    else setErro(resposta.erro);
    setSemPlano(resposta.status === 402);
  }

  return (
    <div className="extrato-conciliar">
      <h4>Conciliar este extrato</h4>
      <label className="extrato-conciliar-campo">
        <span>{`Com o extrato do ${outroLado}`}</span>
        <select className="input" value={escolhido} onChange={(evento) => setEscolhido(evento.target.value)}>
          {opcoes.map((opcao) => (
            <option key={opcao.id} value={opcao.id}>
              {opcao.competencia ? `${opcao.nome} · ${tituloDaCompetencia(opcao.competencia).toLowerCase()}` : opcao.nome}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="btn btn-primary" onClick={() => void enviar()} disabled={enviando} aria-busy={enviando || undefined}>
        {enviando ? "Conciliando…" : "Conciliar"}
      </button>
      {erro && (
        <p role="alert" className="extrato-conciliar-erro">
          {erro}
        </p>
      )}
      {semPlano && cobranca && (
        <Link href="/assinatura" className="btn btn-secondary">
          Ver os planos
        </Link>
      )}
    </div>
  );
}
