"use client";

import { memo, startTransition, useMemo, useLayoutEffect, useCallback, useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { useParams, useSearchParams } from "next/navigation";
import { useRoteador } from "@/lib/roteador";
import Link from "@/lib/link-do-app";
import { ehDivergencia } from "@/lib/adaptadores";
import { useAvisoAoSair } from "@/lib/aviso-ao-sair";
import { caminhoDaConciliacao } from "@/lib/caminhos";
import { useFiltroNaUrl } from "../../filtro-na-url";
import {
  formatarMoeda,
  type Conciliacao,
  type Decisao,
  type LinhaComparacao,
  type TipoEvento,
} from "@/lib/mock-data";
import { chaveDaLinha, type Mudancas } from "@/lib/rodadas";
import {
  estaResolvida,
  formatarDataHora,
  formatarInteiro,
  seloDoStatus,
  statusDaLinha,
} from "../../dashboard/resumo";
import { LinhasParciais } from "../linhas-parciais";
import { recarregarOhNavegador, useConciliacao } from "../usar-conciliacao";
import { EsqueletoTela } from "../../esqueleto";
import { FalhaAoCarregar } from "../../falha-ao-carregar";
import { TelaDeAviso } from "@/app/tela-de-aviso";
import {
  buscarLinhas,
  DIRECOES,
  filtrarDirecao,
  filtrarLinhas,
  FILTROS,
  lerOrdem,
  ORDENS,
  ordenarLinhas,
  type Coluna,
  type Direcao,
  type Filtro,
  type Ordem,
} from "./ordenar";
import { continuaDivergindo, decisoesLigadas, rotuloComDecisao, seloDaLinha, situacaoDaLinha, tomDaLinha } from "./situacao";
import { contarGrupos, juntarGrupos, montarLotes } from "./grupos";
import { parDoOutroLado } from "./par";
import { aceitarValorNoBackend, podeAceitarValor, pontasDoAceite, ResumoDoAceite } from "./aceite-do-valor";
import { decidir, type ResultadoDaDecisao } from "./decidir";
import { aplicarDensidade, densidadeAtual, type Densidade } from "../../densidade";
import { IconeOrigem, useMarca, type Origem } from "../../icone-origem";
import { entreParenteses, marcaDoBanco } from "@/lib/marcas";
import { CartaoLancamento, juntoComOutras, ladosDaLinha, quemDecidiu, type CartaoAberto } from "./cartao-lancamento";
import { Relatorio } from "./relatorio";
import { NovaVersao } from "./nova-versao";
import { LinhaDasRodadas } from "./linha-das-rodadas";
import { CirculoDeConferir } from "./circulo-de-conferir";
import { cabeNaLinha } from "./painel-da-comparacao";
import { PainelDoExtrato } from "./painel-do-extrato";
import { useRascunhos, type Modo, type Rascunho } from "./rascunhos";
import { usePainelAtivo } from "./painel-ativo";
import { semMovimento } from "../aviso-de-rolagem";
import { competencia, proximoDaCompetencia, tituloDaCompetencia } from "../../fechamentos/fechamento";
import { larguraDoValor } from "./largura";
import { Reveal } from "@/app/reveal";
import { MensagemErro } from "@/app/(auth)/_compartilhado/mensagem-erro";
import { Cabecalho } from "../../cabecalho";
import { DiferencaDosSaldos, FaixaDoSaldo, SaldoDaFolha, temTextoDaDiferenca } from "../../saldo";
import { SeloIa } from "../../selo-ia";
import { TelaCarregada } from "../../../../../transicao-de-tela";
import { AvisoDeContaInativa, useContaInativa, useNome, usePodeFechar } from "../../conta";
import { aprovadaDepois, podeDesfazerAprovacao } from "@/lib/aprovacao";
import { aprovarLote, decidirLinhas, justificarLinhas, rejeitarLote } from "../acoes";
import { AvisoDeTudoDecidido } from "./aviso-de-tudo-decidido";
import { ContadorDoLimite, DicaDoMotivo, LIMITE_DA_JUSTIFICATIVA, MotivosProntos } from "./dica-do-motivo";
import { chaveDaLinhaFocada, focarDescricaoDaLinha, passoDoAtalho } from "./atalhos-da-tabela";
import { montarRevisao } from "./revisao";
import { RevisaoDaConciliacao } from "./revisao-da-conciliacao";
import { JustificarEmLote, textoDoLote } from "./justificar-em-lote";
import { DecisaoEmLote } from "../decisao-em-lote";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { limparSelecao, podeSelecionar, somarLinhas } from "./selecao";
import { anuncioDaSoma, SomaDasSelecionadas } from "./soma-das-selecionadas";
import { marcarPainelComOTopo, useTopoQueSome } from "./topo-que-some";

/**
 * "Desde a rodada 1: 4 passaram a bater · 2 continuam divergindo · 1 nova divergência".
 * As três partes sempre: num relatório, o zero também informa.
 */
function textoDasMudancas(anterior: number, { passaramABater, continuamDivergindo, novas }: Mudancas): string {
  const parte = (quantidade: number, um: string, varios: string) =>
    `${formatarInteiro(quantidade)} ${quantidade === 1 ? um : varios}`;
  const partes = [
    parte(passaramABater, "passou a bater", "passaram a bater"),
    parte(continuamDivergindo, "continua divergindo", "continuam divergindo"),
    parte(novas, "nova divergência", "novas divergências"),
  ];
  return `Desde a rodada ${anterior}: ${partes.join(" · ")}`;
}

/** Por que a tabela ficou vazia no filtro, na busca ou ao ocultar as conferidas. */
function textoDoVazio(
  filtro: Filtro,
  justificadas: number,
  termo: string,
  ocultouTodas: boolean,
  direcao: Direcao,
  vazioPorDirecao: boolean,
): string {
  if (ocultouTodas) return "Todas as linhas à vista já foram conferidas.";
  if (vazioPorDirecao) return direcao === "saidas" ? "Nenhuma saída nesta visão." : "Nenhuma entrada nesta visão.";
  if (termo) return `Nenhuma linha bate com “${termo}” nesta conciliação.`;
  if (ehDivergencia(filtro)) return `Nenhuma linha em “${seloDoStatus(filtro).rotulo}” nesta conciliação.`;
  if (filtro === "justificadas") return "Nenhuma linha justificada nesta conciliação.";
  if (filtro === "aceitas") return "Nenhuma linha com valor do banco aceito nesta conciliação.";
  if (filtro === "aguardando") return "Nenhuma justificativa aguardando aprovação nesta conciliação.";
  // nem tudo bateu: o que sobrou foi justificado
  if (justificadas > 0) return "Nada em revisão nesta competência: o que não bateu está justificado.";
  return "Nada em revisão nesta competência: todos os lançamentos bateram.";
}

// aqui e não em ../acoes: um arquivo "use server" só exporta funções async, e o build recusa o resto
const FECHAMENTO_NAO_CARREGOU =
  "Não deu para saber se este mês está fechado. Conferir, justificar e enviar nova versão voltam quando carregar.";

/** Por que o texto que ficou numa rodada substituída não grava dali. */
const SO_A_MAIS_RECENTE = "Só a rodada mais recente pode ser alterada. Copie o texto e abra a mais recente.";

/** Do ponteiro sair da linha ao cartão fechar: o tempo de atravessar o vão até ele. */
const ESPERA_PARA_FECHAR_MS = 150;

/** Do ponteiro descer ao foco chegar: dentro disso, o foco veio do toque ou do clique, não do teclado. */
const FOCO_DO_PONTEIRO_MS = 1000;

/** Toque não tem hover: lá o toque na descrição já abre o diálogo da linha. */
function temHover(): boolean {
  return window.matchMedia?.("(hover: hover)").matches ?? false;
}

/**
 * A linha virou cartão (o modo cartão do CSS, até 680px, quem decide é o @container). O cartão já mostra
 * as duas folhas inteiras, e o balão aberto pelo mouse subia do selo por cima da caixa de seleção (#475),
 * da descrição e do Visto do próprio cartão, e o clique ia para ele: com o mouse, o balão não abre ali.
 */
function emCartao(linha: Element): boolean {
  return getComputedStyle(linha).display !== "table-row";
}

/**
 * Cabeçalho ordenável. Vive no escopo do módulo de propósito: definido dentro do
 * componente da página, cada render criava um tipo novo e o <thead> inteiro
 * remontava — perdendo foco de teclado no meio de uma ordenação.
 */
function CabecalhoOrdenavel({
  coluna,
  ordem,
  onOrdenar,
  children,
  direita = false,
  centro = false,
  folha,
}: {
  coluna: Coluna;
  ordem: Ordem;
  onOrdenar: (coluna: Coluna) => void;
  children: React.ReactNode;
  direita?: boolean;
  centro?: boolean;
  /** Em qual das duas folhas a coluna mora; sem folha, fica no fundo da página. */
  folha?: Origem;
}) {
  const ativa = ordem.coluna === coluna;
  const classes = [direita && "th-direita", centro && "th-centro", folha && `folha-${folha}`]
    .filter(Boolean)
    .join(" ");
  return (
    <th
      className={classes || undefined}
      style={direita ? { textAlign: "right" } : undefined}
      aria-sort={ativa ? (ordem.crescente ? "ascending" : "descending") : "none"}
    >
      <button type="button" className="th-ordena" onClick={() => onOrdenar(coluna)}>
        <span>{children}</span>
        <span className="th-ordena-seta" aria-hidden="true">
          {ativa ? (ordem.crescente ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );
}

/**
 * "Descrição" no cabeçalho, que vira "Desc." na tabela estreita (@container tabela-comparacao): lá a coluna
 * guarda 4,5rem e a palavra inteira, em caixa alta e com a seta, pede mais (#608). O leitor de tela ouve a
 * palavra inteira nos dois casos.
 */
function RotuloDaDescricao() {
  return (
    <>
      <span className="th-rotulo-longo">Descrição</span>
      <span className="th-rotulo-curto" aria-hidden="true">
        Desc.
      </span>
    </>
  );
}

const SEM_LINHAS: LinhaComparacao[] = [];
const SEM_SELECAO: ReadonlySet<string> = new Set();

export default function ConciliacaoPage() {
  // a barra do topo sai ao rolar para baixo: a tabela ganha a altura dela (topo-que-some.ts)
  useTopoQueSome();
  // aprovar ou rejeitar a justificativa é do admin e do gestor, como fechar o mês (backend #132)
  const podeAprovar = usePodeFechar();
  const marcaDoErp = useMarca("sistema", null);
  // a conta inativa (backend #156/#214) recusa toda decisão: a tela nem oferece, como no mês fechado
  const contaInativa = useContaInativa();
  const params = useParams<{ id: string; empresa?: string }>();
  const busca = useSearchParams();
  const sistema = busca.get("sistema") || undefined;
  const router = useRoteador();
  const { estado, substituir, recarregar, carregarMais } = useConciliacao(params.id, sistema, params.empresa);
  // a janela da linha guarda a chave, não a linha: depois de justificar, ela mostra a linha como voltou
  const [chaveAberta, setChaveAberta] = useState<string | null>(null);
  const [cartao, setCartao] = useState<CartaoAberto | null>(null);
  // os lotes conciliados por soma que a pessoa recolheu: por padrão todos vêm abertos, para ler sem clicar
  const [lotesFechados, setLotesFechados] = useState<Set<string>>(new Set());
  const idCartao = useId();
  // o painel da direita (#338): onde há margem para ele, o hover e o clique mexem nele, e não no balão
  const painel = usePainelAtivo();
  // a linha em foco no painel, pela chave: o ponteiro a troca; o clique a fixa; escrever ou esperar a trava
  const [foco, setFoco] = useState<string | null>(null);
  const [fixada, setFixada] = useState(false);
  const [ocupada, setOcupada] = useState(false);
  const chaveParaRolar = useRef<string | null>(null);
  const chaveParaFocar = useRef<string | null>(null);
  // o recorte mora na URL: quem volta do detalhe de uma linha, ou recarrega, reencontra o mesmo (#714)
  const [filtro, escolherFiltro] = useFiltroNaUrl("status", FILTROS, "todos");
  const [direcaoAtiva, escolherDirecao] = useFiltroNaUrl("direcao", DIRECOES, "todas");
  const [ordemNaUrl, escolherOrdem] = useFiltroNaUrl("ordem", ORDENS, "data");
  const ordem = useMemo(() => lerOrdem(ordemNaUrl), [ordemNaUrl]);
  const [termo, setTermo] = useState("");
  const [ocultarConferidas, setOcultarConferidas] = useState(false);
  const pilulaTodas = useRef<HTMLButtonElement>(null);
  const campoBusca = useRef<HTMLInputElement>(null);
  // null enquanto não lemos a preferência: só existe no cliente
  const [densidade, setDensidade] = useState<Densidade | null>(null);
  useEffect(() => {
    const chave = chaveParaRolar.current;
    if (chave === null) return;
    chaveParaRolar.current = null;
    const linha = Array.from(document.querySelectorAll<HTMLTableRowElement>("[data-chave-linha]")).find(
      (elemento) => elemento.dataset.chaveLinha === chave,
    );
    if (!linha) return;
    // a barra do topo e a faixa da seleção ficam presas por cima da tabela: a linha para antes delas
    linha.style.scrollMarginTop = "calc(var(--app-topo-altura, 78px) + 8px)";
    linha.style.scrollMarginBottom = "calc(var(--reserva-da-faixa, 0px) + 8px)";
    linha.scrollIntoView({ block: "nearest", behavior: semMovimento() ? "auto" : "smooth" });
  }, [foco, lotesFechados]);
  // a decisão que não gravou, dita acima da tabela
  const [erroDecisao, setErroDecisao] = useState<string | null>(null);
  // as linhas com uma decisão a caminho: o segundo clique não manda o contrário por cima
  const gravando = useRef(new Set<string>());
  // as linhas selecionadas para somar (#475) e aprovar de uma vez (#208), com a rodada em que foram marcadas:
  // não grava nada, sobrevive ao filtro e começa vazia em outra rodada ou conciliação
  // o resultado do último lote (justificar, aprovar ou rejeitar o lote), num role="status" sempre montado
  const [avisoDoLote, setAvisoDoLote] = useState<string | null>(null);
  const botaoLimpar = useRef<HTMLButtonElement>(null);
  // a rota do lote respondeu o 404 genérico (backend antes do #237): o botão some até recarregar a página
  const [loteIndisponivel, setLoteIndisponivel] = useState(false);
  const [selecao, setSelecao] = useState<{ de: string; chaves: ReadonlySet<string> }>({ de: "", chaves: new Set() });
  // as duas caixas de selecionar todas: a do cabeçalho (tabela) e a dos controles (cartões)
  const caixaDoCabecalho = useRef<HTMLInputElement>(null);
  const caixaDosCartoes = useRef<HTMLInputElement>(null);
  const faixaDaSelecao = useRef<HTMLDivElement | null>(null);
  // o grupo dos filtros: o aberto fica na tela mesmo quando a lista dele zera
  const grupoDosFiltros = useRef<HTMLDivElement>(null);
  const blocoDaRevisao = useRef<HTMLElement>(null);
  /**
   * A faixa presa no pé cobre o fim da tela: a altura dela vira a margem de rolagem (scroll-margin, no CSS) dos
   * focáveis da comparação, para o Tab que desce pelas linhas não deixar o foco escondido atrás (WCAG 2.4.11).
   * Medida, e não fixa no CSS: o lote quebra em linhas na coluna estreita, e a rejeição abre um campo. Não é um
   * scroll-padding da página: com ele, os botões da própria faixa contavam como escondidos, e o Tab que entra
   * nela rolava a tabela meia tela.
   */
  const prenderFaixa = useCallback((faixa: HTMLDivElement | null) => {
    faixaDaSelecao.current = faixa;
    const corpo = faixa?.parentElement;
    if (!faixa || !corpo || typeof ResizeObserver === "undefined") return;
    let espera: ReturnType<typeof setTimeout>;
    const medir = () => {
      // a folga da faixa até o pé (o bottom do sticky, maior que 12px com a barra do iPhone) e mais 12px de ar
      const folga = parseFloat(getComputedStyle(faixa).bottom) || 0;
      const reserva = `${faixa.offsetHeight + folga + 12}px`;
      if (corpo.style.getPropertyValue("--reserva-da-faixa") !== reserva) corpo.style.setProperty("--reserva-da-faixa", reserva);
    };
    // depois da pintura: toda linha herda a variável, e gravá-la recalcula a tabela inteira antes de o clique aparecer
    const observador = new ResizeObserver(() => {
      clearTimeout(espera);
      espera = setTimeout(medir);
    });
    observador.observe(faixa);
    return () => {
      clearTimeout(espera);
      observador.disconnect();
      corpo.style.removeProperty("--reserva-da-faixa");
      faixaDaSelecao.current = null;
    };
  }, []);
  // sair da linha só fecha o cartão depois de um instante: dá tempo de o ponteiro chegar nele
  const fechandoCartao = useRef<ReturnType<typeof setTimeout>>(undefined);
  // quando o ponteiro desceu pela última vez, em qualquer lugar da tela: o foco que chega logo depois vem de
  // um toque ou clique (na descrição, ou no Fechar da janela, que devolve o foco a ela), e não do teclado (#369)
  const ponteiroEm = useRef(-Infinity);
  // e quando uma tecla desceu: o que veio por último diz se a seleção foi limpa pelo mouse ou pelo teclado
  const tecladoEm = useRef(-Infinity);
  useEffect(() => {
    const doPonteiro = () => {
      ponteiroEm.current = performance.now();
    };
    const doTeclado = () => {
      tecladoEm.current = performance.now();
    };
    window.addEventListener("pointerdown", doPonteiro, { capture: true, passive: true });
    window.addEventListener("keydown", doTeclado, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", doPonteiro, { capture: true });
      window.removeEventListener("keydown", doTeclado, { capture: true });
    };
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDensidade(densidadeAtual());
  }, []);

  // o cartão é fixo na tela: rolar ou redimensionar o deixaria longe da linha
  useEffect(() => {
    if (!cartao) return;
    const fechar = () => setCartao(null);
    window.addEventListener("scroll", fechar, { capture: true, passive: true });
    window.addEventListener("resize", fechar);
    return () => {
      window.removeEventListener("scroll", fechar, { capture: true });
      window.removeEventListener("resize", fechar);
    };
  }, [cartao]);
  // abrir ou recolher o menu liga ou desliga o painel sem um resize (#560): o cartão também fecha
  const [painelDoCartao, setPainelDoCartao] = useState(painel);
  if (painelDoCartao !== painel) {
    setPainelDoCartao(painel);
    if (cartao) setCartao(null);
  }

  // Os hooks também rodam na carga e no erro. A identidade muda com a empresa, o par ou a rodada.
  const pronta = estado.situacao === "pronta" ? estado.conciliacao : null;
  const linhas = pronta?.linhas ?? SEM_LINHAS;
  const rodadaDasLinhas = pronta?.rodada ?? 1;
  const revisao = useMemo(() => pronta && montarRevisao(pronta, rodadaDasLinhas), [pronta, rodadaDasLinhas]);
  const rodadaAberta = pronta
    ? `${params.empresa ?? ""}|${pronta.id}|${pronta.extratoSistemaId ?? ""}|${rodadaDasLinhas}`
    : "";
  const mesmaRodada = selecao.de === rodadaAberta;
  const termoAtivo = mesmaRodada ? termo : "";
  const selecionadas = mesmaRodada ? selecao.chaves : SEM_SELECAO;
  const {
    emRevisao, justificadas, aceitas, conferidas, aguardando, larguraValor, porChave, agrupamentos,
    ocultarAtivo, ocultouTodas, vazioPorDirecao, ordenadas, lotes, indices, selecionaveisAVista,
    chavesSelecionadas, soma, todasSelecionadas, paraAprovar, paraJustificar, quantidadeJustificadas,
  } = useLinhas(linhas, rodadaDasLinhas, filtro, termoAtivo, direcaoAtiva, mesmaRodada && ocultarConferidas, ordem, selecionadas);
  // com o backend, sem rodada não se sabe qual vale; o mock não tem rodadas
  const naRodadaQueVale =
    estado.situacao === "pronta" && (estado.rodada ? estado.rodada.numero === estado.rodada.total : !estado.real);
  // a decisão vai só com a chave da linha: de uma rodada passada, ela cairia na linha da que vale, que não está na tela
  const rascunhos = useRascunhos(rodadaAberta, naRodadaQueVale ? null : SO_A_MAIS_RECENTE);
  useAvisoAoSair(
    rascunhos.temTexto(
      (chave, modo) => {
        const linha = porChave.get(chave);
        // a conciliação grande vem em partes: a releitura pode ter tirado a linha da lista
        if (!linha) return estado.situacao === "pronta" && estado.truncada;
        return cabeNaLinha(modo, { linha, rodada: rodadaDasLinhas, podeAprovar, real: true });
      },
      // fora da que vale, o texto das outras conta: pode ser o dela. Nela, o de uma substituída não tem mais onde entrar
      !naRodadaQueVale,
    ),
  );
  const termoLimpo = termoAtivo.trim();
  const { montadas, quantas, corpo, proximoBloco, mostrarMais, revelar } = useBlocosDaTabela(
    ordenadas, JSON.stringify([rodadaAberta, filtro, termoAtivo, direcaoAtiva, ocultarAtivo, ordem]),
  );
  // a linha que sai da tabela com o mouse em cima (justificada, ou outro filtro) não manda mouseleave: o cartão ficava preso
  if (cartao && !montadas.some((linha) => linha.id === cartao.linha.id)) setCartao(null);
  const parcial = quantas < ordenadas.length;

  /** O painel passa a outra linha: na que ele deixa, o que estava aberto e o motivo de uma falha saem; o texto fica. */
  function focarNoPainel(chave: string) {
    if (foco !== null && foco !== chave) rascunhos.da(foco).abrir(null);
    setFoco(chave);
  }

  // Só os eventos consultam esta referência. Uma linha que não redesenhou também usa a decisão,
  // a seleção e o destino da última tela confirmada pelo React.
  const acoes = useAcoesDaTabela({
    setCartao, setChaveAberta, setLotesFechados, ponteiroEm,
    cancelarFechamento() {
      clearTimeout(fechandoCartao.current);
    },
    agendarFechamento(fechar) {
      clearTimeout(fechandoCartao.current);
      fechandoCartao.current = setTimeout(fechar, ESPERA_PARA_FECHAR_MS);
    },
    conferir, alternarSelecao,
    focar(alvo) {
      if (!fixada && !ocupada) focarNoPainel(chaveDaLinha(alvo));
    },
    fixar(alvo) {
      if (ocupada) return;
      const chave = chaveDaLinha(alvo);
      if (fixada && foco === chave) setFixada(false);
      else {
        focarNoPainel(chave);
        setFixada(true);
      }
    },
    detalhe(id) {
      if (pronta) router.push(caminhoDaConciliacao(pronta.id, pronta.extratoSistemaId, id, busca));
    },
  });

  // setas e J/K andam entre as linhas à vista; Enter abre a linha, como o clique na descrição
  const atalhosDaTabela = useRef({ ordenadas, indices, ocupada, revelar, painel, chaveAberta, focarNoPainel, fixada });
  useLayoutEffect(() => {
    atalhosDaTabela.current = { ordenadas, indices, ocupada, revelar, painel, chaveAberta, focarNoPainel, fixada };
  });
  useEffect(() => {
    if (estado.situacao !== "pronta") return;
    function aoTeclar(evento: KeyboardEvent) {
      const passo = passoDoAtalho(evento);
      if (passo === null) return;
      const {
        ordenadas: lista, indices: mapa, ocupada: travada, revelar: revelarAte, painel: comPainel,
        chaveAberta: aberta, focarNoPainel: focarPainel, fixada: presa,
      } = atalhosDaTabela.current;
      if (travada || aberta !== null || lista.length === 0) return;
      evento.preventDefault();
      if (passo === "abrir") {
        const chave = chaveDaLinhaFocada();
        const linha = chave ? lista[mapa.get(chave) ?? -1] : lista[0];
        if (!linha) return;
        if (comPainel) {
          focarPainel(chaveDaLinha(linha));
          setFixada(true);
        } else {
          setChaveAberta(chaveDaLinha(linha));
        }
        return;
      }
      const atual = chaveDaLinhaFocada();
      const indiceAtual = atual !== null ? (mapa.get(atual) ?? -1) : -1;
      const proximo = indiceAtual < 0 ? (passo > 0 ? 0 : lista.length - 1) : indiceAtual + passo;
      if (proximo < 0 || proximo >= lista.length) return;
      const destino = lista[proximo];
      const chave = chaveDaLinha(destino);
      revelarAte(proximo);
      chaveParaRolar.current = chave;
      chaveParaFocar.current = chave;
      if (comPainel && !presa) focarPainel(chave);
      // a linha pode ainda não estar no DOM (bloco seguinte): o efeito abaixo tenta de novo
      if (!focarDescricaoDaLinha(chave)) return;
      chaveParaFocar.current = null;
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [estado.situacao]);

  useEffect(() => {
    const chave = chaveParaFocar.current;
    if (chave === null) return;
    if (focarDescricaoDaLinha(chave)) chaveParaFocar.current = null;
  }, [montadas, foco]);

  if (estado.situacao === "carregando") {
    return <EsqueletoTela />;
  }

  if (estado.situacao === "ausente") {
    return (
      <TelaDeAviso
        titulo="Esta conciliação não foi encontrada."
        texto="O endereço pode ter mudado, ou o link chegou incompleto."
        mascote="lupa"
      >
        <Link href="/dashboard" className="btn btn-primary">
          Ver as conciliações
        </Link>
      </TelaDeAviso>
    );
  }

  if (estado.situacao === "falhou") {
    return (
      <FalhaAoCarregar
        oQue="a conciliação"
        status={estado.status}
        releitura={estado.releitura ? { aviso: avisoDoLote } : undefined}
        tentar={recarregarOhNavegador}
        voltar={{ href: "/dashboard", rotulo: "Ver as conciliações" }}
        nivel="h1"
      />
    );
  }

  const {
    conciliacao,
    real,
    truncada,
    rodada,
    rodadas,
    mudancas,
    fechamento,
    fechamentoIndisponivel,
  } = estado;

  if (conciliacao.status === "fechada") {
    return (
      <Fechamento
        conciliacao={conciliacao}
        onNovaConciliacao={() => router.push("/conciliacoes/nova")}
      />
    );
  }

  const ligadas = decisoesLigadas(conciliacao, real);
  const podeRevisar =
    real && rodada && rodada.numero === rodada.total && !truncada && !fechamento && !fechamentoIndisponivel;
  const revisaoAberta = podeRevisar ? revisao : null;
  const categoria = ehDivergencia(filtro) ? filtro : null;
  // trocar de rodada ou de conciliação apaga a seleção, a busca e o ocultar (ajuste no render, o
  // padrão do React para estado que segue outro valor). Uma releitura mantém a rodada na tela até a
  // resposta chegar (useConciliacao não volta a "carregando"), então não apaga nada
  if (selecao.de !== rodadaAberta) {
    setSelecao({ de: rodadaAberta, chaves: new Set() });
    // o resultado do lote é da rodada em que foi feito
    setAvisoDoLote(null);
    if (termo !== "") setTermo("");
    if (ocultarConferidas) setOcultarConferidas(false);
  } else if (ocultarConferidas && conferidas === 0) {
    setOcultarConferidas(false);
  }
  function escolherDensidade(proxima: Densidade) {
    aplicarDensidade(proxima);
    setDensidade(proxima);
  }

  // a outra rodada abre no mesmo filtro e na mesma ordem, e a direção volta a Todas (#559)
  const recorteDaRodada = new URLSearchParams(busca);
  recorteDaRodada.delete("direcao");

  // invertida nos cartões ("Ordem crescente"), a lista começa do menor: o botão não fica pressionado
  const maiorPrimeiro = ordem.coluna === "valorEmAberto" && !ordem.crescente;

  function alternarOrdem(coluna: Coluna) {
    // o maior valor em aberto começa do maior: é por onde quem fecha o mês começa
    const crescente = ordem.coluna === coluna ? !ordem.crescente : coluna !== "valorEmAberto";
    escolherOrdem(crescente ? coluna : `-${coluna}`);
  }

  // decidir só onde há onde gravar, só na rodada que vale (a passada é para ler) e só com o mês
  // aberto: no fechado, o backend recusa (409) até reabrir, e sem saber se está fechado não decide
  const podeDecidir = ligadas && naRodadaQueVale && !fechamento && !fechamentoIndisponivel && !contaInativa;
  const parDaTela = { extratoBancoId: conciliacao.id, extratoSistemaId: conciliacao.extratoSistemaId };
  function mudarSelecao(mudar: (chaves: Set<string>) => void) {
    setSelecao((atual) => {
      const chaves = new Set(atual.de === rodadaAberta ? atual.chaves : []);
      mudar(chaves);
      return { de: rodadaAberta, chaves };
    });
  }

  function alternarSelecao(chave: string) {
    mudarSelecao((chaves) => {
      if (!chaves.delete(chave)) chaves.add(chave);
    });
  }

  /**
   * Zerar a seleção some com a faixa, e o foco que estava nela (Limpar, Aprovar) cairia no body. Do Limpar, ele
   * vai para a caixa de selecionar todas à vista, ou para o filtro aberto quando não há caixa ligada (um filtro
   * sem linhas). Do lote, direto para o filtro: a releitura pode esvaziar a lista e desligar a caixa.
   */
  function esvaziarSelecao(depoisDoLote = false) {
    // o foco volta só para quem usa o teclado: com o mouse, o destino pode estar a telas dali, a página pularia
    // até ele e o Espaço que rola a página marcaria todas. E só com o foco na faixa, ou já no body (o botão do
    // lote desliga enquanto grava, e o Chrome tira o foco dele): quem foi para outro lugar fica lá
    const ativo = document.activeElement;
    const devolver =
      tecladoEm.current >= ponteiroEm.current && (ativo === document.body || faixaDaSelecao.current?.contains(ativo));
    // desmarca antes de focar: o leitor de tela anuncia a caixa já "não marcada"
    flushSync(() => mudarSelecao((chaves) => chaves.clear()));
    if (!devolver) return;
    const filtro = grupoDosFiltros.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    // o primeiro que aceitar: focus() não pega em caixa escondida ou desligada
    for (const alvo of depoisDoLote ? [filtro] : [caixaDoCabecalho.current, caixaDosCartoes.current, filtro]) {
      alvo?.focus();
      if (alvo && document.activeElement === alvo) return;
    }
  }

  // marcada, tira as à vista; desmarcada, põe todas elas. As de fora do filtro ficam como estão
  function alternarTodasSelecao() {
    mudarSelecao((chaves) => {
      for (const chave of selecionaveisAVista) {
        if (todasSelecionadas) chaves.delete(chave);
        else chaves.add(chave);
      }
    });
  }

  // aprovar ou rejeitar de uma vez (#208): só quem aprova, só com o backend (o lote não tem mock) e, das
  // selecionadas, só as que aguardam aprovação; em qualquer filtro
  const aguardandoSelecionadas = podeDecidir && podeAprovar && real ? paraAprovar : [];

  /** O lote das selecionadas que aguardam; deu certo, a seleção some e a tela é lida de novo. */
  async function decidirSelecionadas(acao: "aprovar" | "rejeitar", motivo?: string): Promise<string | null> {
    setAvisoDoLote(null);
    const resposta = await decidirLinhas(conciliacao.id, aguardandoSelecionadas, acao, motivo);
    if (resposta.ok) {
      esvaziarSelecao(true);
      recarregar();
      return null;
    }
    if (resposta.status === 401) router.push("/login");
    if (resposta.status === 409) recarregar();
    return resposta.erro;
  }

  // justificar em lote (#473): todos os papéis, só com o backend (a demo não tem lote) e nos mesmos portões do
  // "Justificar" da linha (rodada que vale, mês aberto e conhecido). Vão as selecionadas menos as com o valor do
  // banco aceito à espera de aprovação (backend #217): o backend gravaria a justificativa por cima do aceite. O que
  // mais não serve o backend conta em ignoradas
  const podeJustificarEmLote = podeDecidir && real && !loteIndisponivel;
  const jaJustificadas = podeJustificarEmLote ? quantidadeJustificadas : 0;

  async function justificarSelecionadas(texto: string): Promise<string | null> {
    setAvisoDoLote(null);
    const resposta = await justificarLinhas(conciliacao.id, paraJustificar.map(chaveDaLinha), texto);
    if (resposta.ok) {
      esvaziarSelecao(true);
      recarregar();
      setAvisoDoLote(textoDoLote(resposta.dados.processadas, resposta.dados.porMotivo));
      return null;
    }
    if ("indisponivel" in resposta) {
      // o formulário some junto com o botão: o texto fica no aviso do lote, uma vez. O foco estava nele (ou já
      // caiu no body, com o campo desligado no envio): vai ao "Limpar seleção", que fica, só para o teclado
      const doTeclado = tecladoEm.current >= ponteiroEm.current;
      flushSync(() => {
        setLoteIndisponivel(true);
        setAvisoDoLote(resposta.erro);
      });
      if (doTeclado && (document.activeElement === document.body || document.activeElement === null)) botaoLimpar.current?.focus();
      return null;
    }
    if (resposta.status === 401) router.push("/login");
    if (resposta.status === 404 || resposta.status === 409) recarregar();
    return resposta.erro;
  }

  /** "Aprovar/Rejeitar as N do lote": todas as do lote que ainda aguardam, mesmo fora da tela; depois relê. */
  async function decidirOLote(
    linha: LinhaComparacao | null,
    acao: "aprovar" | "rejeitar",
    motivo?: string,
  ): Promise<string | null> {
    const loteId = linha?.decisao?.loteId;
    if (!loteId) return null;
    setAvisoDoLote(null);
    setErroDecisao(null);
    let resposta: Awaited<ReturnType<typeof aprovarLote>>;
    try {
      resposta =
        acao === "aprovar"
          ? await aprovarLote(conciliacao.id, loteId)
          : await rejeitarLote(conciliacao.id, loteId, motivo || undefined);
    } catch {
      return SEM_SERVIDOR;
    }
    if (resposta.ok) {
      recarregar();
      const n = resposta.dados.processadas;
      const verbo = acao === "aprovar" ? ["aprovada", "aprovadas"] : ["rejeitada", "rejeitadas"];
      setAvisoDoLote(`${n.toLocaleString("pt-BR")} ${n === 1 ? `justificativa ${verbo[0]}` : `justificativas ${verbo[1]}`}.`);
      return null;
    }
    if (resposta.status === 401) router.push("/login");
    if (resposta.status === 404 || resposta.status === 409) recarregar();
    return resposta.erro;
  }

  /** "Aceitar valor do banco" (#607): grava no par (ou só nesta linha), relê a conciliação e anuncia no status. */
  async function aceitarValor(linha: LinhaComparacao, observacao: string): Promise<string | null> {
    setAvisoDoLote(null);
    setErroDecisao(null);
    let resposta: Awaited<ReturnType<typeof aceitarValorNoBackend>>;
    try {
      resposta = await aceitarValorNoBackend(conciliacao.id, linha, conciliacao.linhas, observacao);
    } catch {
      return SEM_SERVIDOR;
    }
    if (resposta.ok) {
      recarregar();
      setAvisoDoLote(resposta.aviso);
      return null;
    }
    if (resposta.status === 401) router.push("/login");
    if (resposta.status === 404 || resposta.status === 409) recarregar();
    return resposta.erro;
  }

  /** Fecha a janela desta linha, e só a dela: a gravação pode terminar com a de outra já aberta. */
  function fecharJanela(linha: LinhaComparacao) {
    setChaveAberta((atual) => (atual === chaveDaLinha(linha) ? null : atual));
  }

  const linhaEmFoco = foco === null ? null : (porChave.get(foco) ?? null);
  const linhaAberta = chaveAberta === null ? null : (porChave.get(chaveAberta) ?? null);
  const indiceEmFoco = fixada && foco !== null ? (indices.get(foco) ?? -1) : -1;

  function navegarPara(indice: number) {
    if (!fixada || ocupada || indice < 0 || indice >= ordenadas.length) return;
    const linha = ordenadas[indice];
    const chave = chaveDaLinha(linha);
    revelar(indice);
    chaveParaRolar.current = chave;
    const grupoId = linha.grupoId;
    if (grupoId && lotesFechados.has(grupoId)) {
      setLotesFechados((atuais) => {
        const proximos = new Set(atuais);
        proximos.delete(grupoId);
        return proximos;
      });
    }
    focarNoPainel(chave);
  }

  /** Troca uma linha na conciliação que estiver na tela quando a resposta chegar. */
  function trocarLinha(
    par: { extratoBancoId: string; extratoSistemaId: string | undefined },
    chave: string,
    troca: (linha: LinhaComparacao) => LinhaComparacao,
  ) {
    substituir((atual) => {
      if (atual.id !== par.extratoBancoId || atual.extratoSistemaId !== par.extratoSistemaId) return atual;
      return {
        ...atual,
        linhas: atual.linhas.map((linha) => (chaveDaLinha(linha) === chave ? troca(linha) : linha)),
      };
    });
  }

  /**
   * Grava uma decisão e põe na tela a linha como voltou. Devolve o motivo de não ter
   * gravado, ou null. Sessão vencida vai ao login; linha que mudou ou mês fechado recarrega a tela.
   */
  async function gravarDecisao(linha: LinhaComparacao, tipo: TipoEvento, texto?: string): Promise<string | null> {
    // nem o aviso do lote anterior nem a falha de antes são a resposta desta decisão
    setAvisoDoLote(null);
    setErroDecisao(null);
    const chave = chaveDaLinha(linha);
    const par = { extratoBancoId: conciliacao.id, extratoSistemaId: conciliacao.extratoSistemaId };
    let resposta: ResultadoDaDecisao;
    try {
      resposta = await decidir({ conciliacao, real, linha, tipo, texto });
    } catch {
      // a Server Action lançou (rede caída, deploy novo no meio) em vez de devolver um Resultado
      return SEM_SERVIDOR;
    }
    if (resposta.ok) {
      const gravada = resposta.conciliacao.linhas.find((atual) => chaveDaLinha(atual) === chave);
      if (gravada) trocarLinha(par, chave, () => gravada);
      return null;
    }
    if (resposta.status === 401) router.push("/login");
    // outra rodada entrou no meio (404), ou fecharam o mês com a tela aberta (409): recarregar
    // traz a linha de agora, ou a tela travada com o aviso de mês fechado
    if (resposta.status === 404 || resposta.status === 409) recarregar();
    return resposta.erro;
  }

  /** A caixa do eixo. Otimista: marca na hora e volta, com o motivo, se não gravar. */
  async function conferir(linha: LinhaComparacao) {
    const chave = chaveDaLinha(linha);
    if (gravando.current.has(chave) || rascunhos.da(chave).enviando) return;
    gravando.current.add(chave);
    const marcada = situacaoDaLinha(linha, rodadaDasLinhas) === "conferida";
    const otimista: Decisao | null = marcada
      ? null
      : { tipo: "conferida", texto: null, autor: "Você", em: new Date().toISOString(), rodada: rodadaDasLinhas };
    // com "Ocultar conferidas", marcar tira a linha da vista e desmonta o círculo com o foco: quem vem pelo teclado
    // segue para o círculo da linha seguinte (ou da anterior, na última), e sem nenhum para o filtro aberto
    const ativo = document.activeElement;
    const sairDaVista =
      ocultarAtivo && !marcada && tecladoEm.current >= ponteiroEm.current &&
      ativo instanceof HTMLElement && ativo.classList.contains("conferir-circulo");
    let proximo: HTMLElement | null | undefined = null;
    if (sairDaVista) {
      const circulos = Array.from(document.querySelectorAll<HTMLElement>(".conferir-circulo"));
      const aqui = circulos.indexOf(ativo);
      proximo = circulos[aqui + 1] ?? circulos[aqui - 1];
    }
    flushSync(() => trocarLinha(parDaTela, chave, (atual) => ({ ...atual, decisao: otimista })));
    if (sairDaVista) {
      const destino = proximo?.isConnected ? proximo : grupoDosFiltros.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
      destino?.focus();
    }

    const erro = await gravarDecisao(linha, marcada ? "conferencia_desfeita" : "conferida");
    gravando.current.delete(chave);
    if (erro === null) return;
    trocarLinha(parDaTela, chave, (atual) => ({ ...atual, decisao: linha.decisao }));
    setErroDecisao(erro);
  }

  return (
    <TelaCarregada className="comparacao-tela">
      <Cabecalho
        titulo="Comparação direta"
        contexto={[
          // sem data nenhuma, o mês é o "Conciliação" genérico do adaptador
          conciliacao.mes !== "Conciliação" && `competência ${conciliacao.mes.toLowerCase()}`,
          `${formatarInteiro(conciliacao.linhas.length)} ${conciliacao.linhas.length === 1 ? "lançamento" : "lançamentos"}`,
          // a rodada só aparece quando há mais de uma: "rodada 1" sozinha é ruído
          rodada &&
            rodada.total > 1 &&
            `rodada ${rodada.numero} · ${rodada.arquivoSistema}, ${formatarDataHora(rodada.executadaEm)}`,
        ]}
        acoes={
          // só conciliação de verdade, só na rodada que vale (a passada é para ler) e com o mês aberto
          real &&
          !fechamento &&
          !fechamentoIndisponivel &&
          !contaInativa &&
          (!rodada || rodada.numero === rodada.total) && (
            <NovaVersao
              extratoBancoId={conciliacao.id}
              extratoSistemaId={rodada?.extratoSistemaId ?? conciliacao.extratoSistemaId ?? undefined}
            />
          )
        }
      />
      {/* os avisos e as faixas do topo ficam juntos; o resumo e a tabela abrem blocos com mais ar (#228) */}
      {/* com o painel (#338), a tabela usa o espaço que sobra à esquerda */}
      <div className="comparacao-grade" data-painel={painel ? "" : undefined}>
      <div className="comparacao-corpo">
        {truncada && <LinhasParciais estado={estado} carregarMais={carregarMais} recarregar={recarregar} />}
        {/* o mês fechado trava conferir, justificar e conciliar de novo (backend #86): a tela não
            oferece o que o backend recusaria, e diz onde reabrir */}
        {fechamento && (
          <p role="status" aria-label="Mês fechado" className="mes-fechado-aviso">
            {`${tituloDaCompetencia(fechamento.competencia)} está fechado. Para conferir, justificar ou conciliar de novo, reabra o fechamento. `}
            <Link href={`/fechamentos?mes=${fechamento.competencia}`}>Ver o fechamento</Link>
            {" · "}
            <Link href="/conciliacoes/nova">{`Começar ${proximoDaCompetencia(fechamento.competencia)}`}</Link>
          </p>
        )}
        {/* a conta inativa: conferir, justificar e enviar nova versão saem da tela; ler e exportar seguem */}
        {real && <AvisoDeContaInativa className="mes-fechado-aviso" />}
        {/* decidida a conciliação, o próximo passo é o fechamento do mês (#505): antes dele, o que foi decidido, para
            conferir. Só na rodada que vale, com o mês aberto e todas as linhas à mão: com menos, a conta mentiria */}
        {revisaoAberta && rodada && (
          <RevisaoDaConciliacao
            ref={blocoDaRevisao}
            revisao={revisaoAberta}
            conciliacao={conciliacao}
            endereco={busca}
            mes={competencia(rodada.periodoInicio, rodada.executadaEm)}
            onRever={(proximo) => {
              // a pílula do filtro pode nascer agora ("Valor aceito"): só depois do render há onde pôr o foco
              // o bloco conta a conciliação inteira: a busca e a direção de antes esconderiam parte do que ele promete
              flushSync(() => {
                escolherFiltro(proximo);
                setTermo("");
                escolherDirecao("todas");
              });
              grupoDosFiltros.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
            }}
          />
        )}
        {fechamentoIndisponivel && (
          <p role="status" className="mes-fechado-aviso">
            {FECHAMENTO_NAO_CARREGOU}{" "}
            <button type="button" className="btn btn-secondary" onClick={recarregar}>
              Tentar de novo
            </button>
          </p>
        )}
        {/* a faixa da rodada: o aviso da rodada passada (só para ler, leva à que vale) ou o que
            mudou desde a anterior, e à direita a linha das rodadas, que chega ao fechamento */}
        {rodada && (rodada.numero < rodada.total || mudancas || rodadas.length > 1) && (
          <div className="rodada-faixa" data-tutorial={rodadas.length > 1 ? "rodadas" : undefined}>
            {rodadas.length > 1 && (
              <div className="rodada-faixa-trilha">
                <span className="rodada-faixa-rotulo" aria-hidden="true">
                  Rodadas
                </span>
                <LinhaDasRodadas
                  extratoBancoId={conciliacao.id}
                  endereco={recorteDaRodada}
                  rodadas={rodadas}
                  aberta={rodada.numero}
                  // o mês do fechamento como Fechamentos o calcula: o do período do extrato do banco
                  mes={competencia(rodada.periodoInicio, rodada.executadaEm)}
                  // o que falta é o da rodada que vale; numa passada, a conta não diria nada. Com o mês fechado, ou
                  // sem saber se está, o zero não vira "pronto para fechar" (#457)
                  pendentes={
                    !truncada && rodada.numero === rodada.total && (emRevisao.length > 0 || (!fechamento && !fechamentoIndisponivel))
                      ? emRevisao.length
                      : null
                  }
                />
              </div>
            )}
            {rodada.numero < rodada.total ? (
              <p role="status">
                {`Rodada ${rodada.numero} de ${rodada.total} · `}
                <Link href={caminhoDaConciliacao(conciliacao.id, undefined, undefined, recorteDaRodada)}>ver a mais recente</Link>
              </p>
            ) : (
              mudancas && <p>{textoDasMudancas(rodada.numero - 1, mudancas)}</p>
            )}
          </div>
        )}
        {/* o saldo do extrato do banco (#118), o mesmo em todas as rodadas: esta faixa só aparece nos
            cartões (até 680px), onde o thead e o tfoot somem; nas outras larguras ele fica na coluna do banco (#474) */}
        <FaixaDoSaldo banco={conciliacao.saldo} sistema={conciliacao.saldoSistema} diferenca={conciliacao.diferencaSaldo} />
        {/* desligar uma categoria volta ao "Só revisão": as cinco são o que ele junta.
            As justificadas saem das categorias e são contadas à parte. */}
        <Reveal className="comparacao-bloco">
          <Relatorio
            linhas={emRevisao}
            justificadas={justificadas.length}
            agrupamentos={agrupamentos}
            ativa={categoria}
            onEscolher={(status) => escolherFiltro(status ?? "revisao")}
          />
        </Reveal>

        {/* uma faixa só de controles, colada na tabela: o filtro à esquerda, a densidade à direita */}
        <Reveal delay={0.08} className="tabela-ferramentas comparacao-bloco">
          <div className="tabela-filtros" data-tutorial="filtros">
            <div ref={grupoDosFiltros} className="pills segmentado" role="group" aria-label="Filtrar lançamentos">
              <button
                type="button"
                className="pill"
                aria-pressed={filtro === "todos"}
                onClick={() => escolherFiltro("todos")}
              >
                Todos ({conciliacao.linhas.length})
              </button>
              <button
                type="button"
                className="pill"
                aria-pressed={filtro === "revisao"}
                onClick={() => escolherFiltro("revisao")}
              >
                Só revisão ({emRevisao.length})
              </button>
              {/* sem onde gravar a decisão, não há justificada para filtrar */}
              {ligadas && (
                <button
                  type="button"
                  className="pill"
                  aria-pressed={filtro === "justificadas"}
                  onClick={() => escolherFiltro("justificadas")}
                >
                  Justificadas ({justificadas.length})
                </button>
              )}
              {/* as de valor do banco aceito: resolvidas, e aqui para conferir ou achar um aceite a desfazer */}
              {ligadas && (aceitas.length > 0 || filtro === "aceitas") && (
                <button
                  type="button"
                  className="pill"
                  aria-pressed={filtro === "aceitas"}
                  onClick={() => escolherFiltro("aceitas")}
                >
                  Valor aceito ({aceitas.length})
                </button>
              )}
              {/* as que esperam o admin ou o gestor, juntas: é aqui que se marcam para decidir de uma vez */}
              {ligadas && (aguardando > 0 || filtro === "aguardando") && (
                <button
                  type="button"
                  className="pill"
                  aria-pressed={filtro === "aguardando"}
                  onClick={() => escolherFiltro("aguardando")}
                >
                  Aguardando aprovação ({aguardando})
                </button>
              )}
            </div>
            <div className="pills segmentado" role="group" aria-label="Filtrar por direção">
              {DIRECOES.map((opcao) => (
                <button
                  key={opcao}
                  type="button"
                  className="pill"
                  aria-pressed={direcaoAtiva === opcao}
                  ref={opcao === "todas" ? pilulaTodas : undefined}
                  onClick={() => escolherDirecao(opcao)}
                >
                  {opcao === "todas" ? "Todas" : opcao === "entradas" ? "Entradas" : "Saídas"}
                </button>
              ))}
            </div>
            {/* sem nada a conferir, "0 de 0 conferidas" não diria nada */}
            {ligadas && emRevisao.length > 0 && (
              <span className="tabela-progresso">
                {`${formatarInteiro(conferidas)} de ${formatarInteiro(emRevisao.length)} ${emRevisao.length === 1 ? "conferida" : "conferidas"}`}
                {aguardando > 0 && ` · ${formatarInteiro(aguardando)} aguardando aprovação`}
              </span>
            )}
            {ligadas && conferidas > 0 && (
              <label className="selecionar-todas">
                <input
                  type="checkbox"
                  checked={ocultarAtivo}
                  onChange={(evento) => setOcultarConferidas(evento.target.checked)}
                />
                Ocultar conferidas
              </label>
            )}
          </div>
          <input
            ref={campoBusca}
            type="search"
            className="input tabela-busca"
            autoComplete="off"
            aria-label="Buscar nesta conciliação"
            placeholder="Descrição, valor ou data"
            value={termoAtivo}
            onChange={(evento) => setTermo(evento.target.value)}
          />
          {/* fora da tabela, sem coluna própria: clicar num cabeçalho volta à ordem dele */}
          <button
            type="button"
            className="pill"
            aria-pressed={maiorPrimeiro}
            onClick={() => escolherOrdem(maiorPrimeiro ? "data" : "-valorEmAberto")}
          >
            Maior valor em aberto primeiro
          </button>
          {densidade !== null && (
            <div className="pills segmentado" role="group" aria-label="Densidade da tabela">
              <button
                type="button"
                className="pill"
                aria-pressed={densidade === "padrao"}
                onClick={() => escolherDensidade("padrao")}
              >
                Padrão
              </button>
              <button
                type="button"
                className="pill"
                aria-pressed={densidade === "compacta"}
                onClick={() => escolherDensidade("compacta")}
              >
                Compacta
              </button>
            </div>
          )}
        </Reveal>

        {parcial && (
          <p className="tabela-progresso">
            Exibindo {formatarInteiro(quantas)} de {formatarInteiro(ordenadas.length)} lançamentos.
            A busca e a seleção de todas as divergências incluem todo o filtro.{" "}
            <button type="button" className="btn btn-secondary" onClick={() => revelar(ordenadas.length)}>
              Mostrar todos os lançamentos
            </button>
          </p>
        )}
        {ordenadas.length > 0 && (
          <p className="tabela-progresso">Setas ou J e K andam entre as linhas. Enter abre a linha.</p>
        )}
        {ordenadas.length > 0 && (
          <div className="comparacao-controles-cartoes">
            <label className="field">
              <span>Ordenar lançamentos por</span>
              <select
                className="input"
                value={ordem.coluna}
                onChange={(evento) => alternarOrdem(evento.currentTarget.value as Coluna)}
              >
                <option value="data">Data</option>
                <option value="descricao">Descrição</option>
                <option value="valorBanco">Valor no banco</option>
                <option value="valorSistema">Valor no sistema</option>
                <option value="status">Status</option>
                <option value="valorEmAberto">Maior valor em aberto</option>
              </select>
            </label>
            <button type="button" className="btn btn-secondary" onClick={() => alternarOrdem(ordem.coluna)}>
              {ordem.crescente ? "Ordem crescente" : "Ordem decrescente"}
            </button>
            {/* nos cartões o cabeçalho some, e com ele a caixa de selecionar todas */}
            {selecionaveisAVista.length > 0 && (
              <label className="selecionar-todas">
                <input ref={caixaDosCartoes} type="checkbox" checked={todasSelecionadas} onChange={alternarTodasSelecao} />
                {parcial ? "Selecionar todas as divergências do filtro" : "Selecionar todas"}
              </label>
            )}
          </div>
        )}

        {/* sempre montado: a região que já nasce com o texto não é anunciada, e a primeira marcação passaria calada */}
        <p role="status" className="sr-only">
          {anuncioDaSoma(soma)}
        </p>

        {/* presa no pé da tela pelo CSS, depois da tabela (decisão de 21/11: acima dela, empurrava as linhas no
            primeiro clique), mas antes dela no DOM: o teclado chega nas ações antes de percorrer as linhas */}
        {chavesSelecionadas.length > 0 && (
          <div ref={prenderFaixa} className="lote-faixa" role="region" aria-label="Linhas selecionadas">
            {/* com o painel, a soma vai nele; sem ele, aqui, e ela já diz quantas são */}
            {painel ? (
              <span className="tabela-progresso">
                {`${formatarInteiro(chavesSelecionadas.length)} ${chavesSelecionadas.length === 1 ? "selecionada" : "selecionadas"}`}
              </span>
            ) : (
              <SomaDasSelecionadas soma={soma} />
            )}
            {podeJustificarEmLote && paraJustificar.length > 0 && (
              <JustificarEmLote quantidade={paraJustificar.length} jaJustificadas={jaJustificadas} onJustificar={justificarSelecionadas} />
            )}
            {/* quando nem todas aguardam, diz quantas vão no lote; o botão já diz o resto */}
            {aguardandoSelecionadas.length > 0 && aguardandoSelecionadas.length < chavesSelecionadas.length && (
              <span className="tabela-progresso">
                {`${formatarInteiro(aguardandoSelecionadas.length)} das ${formatarInteiro(chavesSelecionadas.length)} selecionadas ${aguardandoSelecionadas.length === 1 ? "aguarda" : "aguardam"} aprovação`}
              </span>
            )}
            {aguardandoSelecionadas.length > 0 && (
              <DecisaoEmLote
                quantidade={aguardandoSelecionadas.length}
                limite={500}
                objeto={{ um: "justificativa selecionada", varios: "justificativas selecionadas" }}
                onDecidir={decidirSelecionadas}
              />
            )}
            <button ref={botaoLimpar} type="button" className="btn btn-secondary" onClick={() => esvaziarSelecao()}>
              Limpar seleção
            </button>
          </div>
        )}

        {/* no mesmo lugar da faixa da seleção, e nunca junto com ela */}
        <AvisoDeTudoDecidido
          identidade={rodadaAberta}
          decidida={podeRevisar ? revisao !== null : null}
          escondida={chavesSelecionadas.length > 0}
          calado={linhaAberta !== null}
          alvo={blocoDaRevisao}
          prender={prenderFaixa}
        />

        {/* sempre montado, como o anúncio da soma: o resultado do lote é dito mesmo com a faixa já fechada */}
        <p role="status" className={avisoDoLote ? "espia-aviso" : "sr-only"}>
          {avisoDoLote}
        </p>

        {erroDecisao && (
          <p role="alert" className="selo selo-risco decisao-erro">
            {erroDecisao}
          </p>
        )}

        <Reveal delay={0.08}>
          <div className="dash-tabela-rolagem tabela-cartoes">
            <table
              className="table tabela-folhas folhas-com-eixo"
              role="table"
              // a coluna de valor cresce para o maior valor da conciliação, na tabela larga e na estreita (#572)
              style={
                {
                  "--valor-largura": larguraValor.larga ?? undefined,
                  "--valor-largura-estreita": larguraValor.estreita ?? undefined,
                } as CSSProperties
              }
            >
              {/* larguras fixas (globals.css): as folhas saem iguais dos dois lados do eixo,
                  e as colunas não mudam de largura ao trocar de página ou de filtro */}
              <colgroup>
                <col className="col-selecao" />
                <col className="col-data" />
                <col />
                <col className="col-valor" />
                <col className="col-eixo" />
                <col className="col-data" />
                <col />
                <col className="col-valor" />
                {podeDecidir && <col className="col-conferir" />}
              </colgroup>
              <thead role="rowgroup">
                {/* Duas folhas, como a "folha a folha" do design: o extrato do banco
                    e o do sistema são coisas diferentes, cada um com seu tom. O status
                    fica no eixo entre as duas, como no design: é o veredito sobre o par,
                    e o olho passa por ele no caminho de um lado ao outro. */}
                <tr role="row" className="folhas-titulos">
                  <td className="folha-fora" aria-hidden="true" />
                  {/* o aria-label esconde o texto do ícone: a marca vai nele */}
                  <th colSpan={3} scope="colgroup" className="folha-banco folha-titulo" aria-label={`Extrato do banco${entreParenteses(marcaDoBanco(estado.rodada?.bancoCodigo))}`} aria-describedby={conciliacao.saldo ? "saldo-inicial-do-banco" : undefined}>
                    <span className="folha-titulo-conteudo">
                      <IconeOrigem origem="banco" bancoCodigo={estado.rodada?.bancoCodigo} />
                      <span className="folha-nome">Extrato do banco</span>
                      {/* o nome é só "Extrato do banco"; o saldo inicial chega ao leitor de tela como descrição */}
                      <SaldoDaFolha saldo={conciliacao.saldo} momento="inicial" id="saldo-inicial-do-banco" />
                    </span>
                  </th>
                  <td className="folha-fora" aria-hidden="true" />
                  <th colSpan={3} scope="colgroup" className="folha-sistema folha-titulo" aria-label={`Sistema de gestão${entreParenteses(marcaDoErp)}`} aria-describedby={conciliacao.saldoSistema ? "saldo-inicial-do-sistema" : undefined}>
                    <span className="folha-titulo-conteudo">
                      <IconeOrigem origem="sistema" />
                      <span className="folha-nome">Sistema de gestão</span>
                      <SaldoDaFolha saldo={conciliacao.saldoSistema} momento="inicial" id="saldo-inicial-do-sistema" />
                    </span>
                  </th>
                  {podeDecidir && <td className="folha-fora" aria-hidden="true" />}
                </tr>
                <tr role="row">
                  <th className="th-selecao">
                    <input
                      ref={caixaDoCabecalho}
                      type="checkbox"
                      aria-label={parcial ? "Selecionar todas as divergências do filtro" : "Selecionar todas as divergências à vista"}
                      checked={todasSelecionadas}
                      disabled={selecionaveisAVista.length === 0}
                      onChange={alternarTodasSelecao}
                    />
                  </th>
                  <CabecalhoOrdenavel coluna="data" ordem={ordem} onOrdenar={alternarOrdem} folha="banco">
                    Data
                  </CabecalhoOrdenavel>
                  <CabecalhoOrdenavel coluna="descricao" ordem={ordem} onOrdenar={alternarOrdem} folha="banco">
                    <RotuloDaDescricao />
                  </CabecalhoOrdenavel>
                  <CabecalhoOrdenavel
                    coluna="valorBanco"
                    ordem={ordem}
                    onOrdenar={alternarOrdem}
                    direita
                    folha="banco"
                  >
                    Banco
                  </CabecalhoOrdenavel>
                  <CabecalhoOrdenavel coluna="status" ordem={ordem} onOrdenar={alternarOrdem} centro>
                    Status
                  </CabecalhoOrdenavel>
                  {/* ponytail: sem ordenar — a data e a descrição que ordenam são as do
                      banco. Ordenar pelo lado do sistema entra se alguém pedir. */}
                  <th className="folha-sistema">Data</th>
                  <th className="folha-sistema">
                    <RotuloDaDescricao />
                  </th>
                  <CabecalhoOrdenavel
                    coluna="valorSistema"
                    ordem={ordem}
                    onOrdenar={alternarOrdem}
                    direita
                    folha="sistema"
                  >
                    Sistema
                  </CabecalhoOrdenavel>
                  {/* a conferência no fim da linha, com nome: depois de ler o par, "já conferi" */}
                  {podeDecidir && (
                    <th className="th-conferir" data-tutorial="conferida" title="Marque as divergências que você já olhou. As que bateram não precisam.">
                      Visto
                    </th>
                  )}
                </tr>
              </thead>
              {/* contínua, sem páginas: num extrato grande, folhear de 25 em 25 escondia o resto do mês.
                  Só as linhas de `montadas` vão para o DOM; as outras entram em blocos, ao rolar */}
              <tbody ref={corpo} role="rowgroup">
                {montadas.map((linha) => {
                  const chave = chaveDaLinha(linha);
                  const focada = painel && foco === chave;
                  return (
                    <LinhaDaTabela
                      key={linha.id}
                      linha={linha}
                      lote={linha.grupoId ? lotes.get(linha.grupoId) : undefined}
                      loteAberto={!!linha.grupoId && !lotesFechados.has(linha.grupoId)}
                      marcada={selecionadas.has(chave)}
                      focada={focada}
                      fixa={focada && fixada}
                      comDica={cartao?.linha.id === linha.id}
                      idCartao={idCartao}
                      painel={painel}
                      podeDecidir={podeDecidir}
                      rodadaDasLinhas={rodadaDasLinhas}
                      acoes={acoes}
                    />
                  );
                })}
              </tbody>
              {(conciliacao.saldo !== undefined || conciliacao.saldoSistema !== undefined) && (
                <tfoot role="rowgroup">
                  <tr role="row">
                    {/* a coluna da seleção (#475) vem antes do banco, como no título */}
                    <td role="cell" className="folha-fora" aria-hidden="true" />
                    <td role="cell" colSpan={3} className="folha-banco">
                      <SaldoDaFolha saldo={conciliacao.saldo} momento="final" />
                    </td>
                    <td role="cell" className="folha-fora" aria-hidden={temTextoDaDiferenca(conciliacao.diferencaSaldo) ? undefined : true}>
                      <DiferencaDosSaldos diferenca={conciliacao.diferencaSaldo} />
                    </td>
                    <td role="cell" colSpan={3} className="folha-sistema">
                      <SaldoDaFolha saldo={conciliacao.saldoSistema} momento="final" />
                    </td>
                    {podeDecidir && <td role="cell" className="celula-conferir" />}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {parcial && (
            <div className="tabela-progresso">
              <button ref={proximoBloco} type="button" className="btn btn-secondary" onClick={mostrarMais}>
                Mostrar mais lançamentos
              </button>{" "}
              {formatarInteiro(quantas)} de {formatarInteiro(ordenadas.length)} no filtro
            </div>
          )}

          {cartao && (
            <CartaoLancamento
              id={idCartao}
              aberto={cartao}
              rodada={rodadaDasLinhas}
              linhas={conciliacao.linhas}
              // o ponteiro chegou ao cartão: fica aberto para ler e selecionar o texto, e fecha ao sair dele
              onMouseEnter={() => clearTimeout(fechandoCartao.current)}
              onMouseLeave={() => setCartao(null)}
            />
          )}

          {ordenadas.length === 0 && (
            <div className="tabela-vazia">
              <p>
                {textoDoVazio(filtro, justificadas.length, termoLimpo, ocultouTodas, direcaoAtiva, vazioPorDirecao)}
              </p>
              {vazioPorDirecao && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    escolherDirecao("todas");
                    // o botão some com o vazio: o foco vai à pílula que ele ligou, como o "Limpar busca" volta ao campo
                    pilulaTodas.current?.focus();
                  }}
                >
                  Mostrar todas
                </button>
              )}
              {termoLimpo !== "" && (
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
              )}
            </div>
          )}

        </Reveal>

        {linhaAberta && (
          <EspiaDaLinha
            // uma janela por linha: abrir outra linha monta outra, e o showModal roda de novo
            key={linhaAberta.id}
            linha={linhaAberta}
            rodada={rodadaDasLinhas}
            bancoCodigo={estado.rodada?.bancoCodigo}
            linhas={conciliacao.linhas}
            real={real}
            podeDecidir={podeDecidir}
            podeAprovar={podeAprovar}
            detalhe={caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId, linhaAberta.id, busca)}
            onJustificar={(texto) => gravarDecisao(linhaAberta, "justificada", texto)}
            onDesfazer={() => gravarDecisao(linhaAberta, "justificativa_desfeita")}
            onAprovar={() => gravarDecisao(linhaAberta, "justificativa_aprovada")}
            onAprovarLote={async () => {
              // fecha a janela: com ela aberta (showModal) o resto da página é inerte, e o aviso do lote não seria lido
              const erro = await decidirOLote(linhaAberta, "aprovar");
              if (erro === null) fecharJanela(linhaAberta);
              return erro;
            }}
            onRejeitar={(motivo) => gravarDecisao(linhaAberta, "justificativa_rejeitada", motivo || undefined)}
            onRejeitarLote={async (motivo) => {
              const erro = await decidirOLote(linhaAberta, "rejeitar", motivo);
              if (erro === null) fecharJanela(linhaAberta);
              return erro;
            }}
            onDesfazerAprovacao={() => gravarDecisao(linhaAberta, "aprovacao_desfeita")}
            onAceitarValor={async (observacao) => {
              // a janela fecha como em onAprovarLote: com ela aberta o resto da página é inerte, e o aviso do role="status" da página não seria lido
              const erro = await aceitarValor(linhaAberta, observacao);
              if (erro === null) fecharJanela(linhaAberta);
              return erro;
            }}
            rascunho={rascunhos.da(chaveDaLinha(linhaAberta))}
            onFechar={() => setChaveAberta(null)}
            onFalhaJaFechada={setErroDecisao}
            onAbrirDetalhe={() => {
              setChaveAberta(null);
              router.push(caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId, linhaAberta.id, busca));
            }}
          />
        )}
      </div>
      {/* o painel abre e fecha: nasce já sabendo se a barra do topo está escondida (topo-que-some.ts) */}
      {painel && (
        <div className="comparacao-lateral" ref={marcarPainelComOTopo}>
          <PainelDoExtrato
            linha={linhaEmFoco}
            fixada={fixada}
            posicao={indiceEmFoco >= 0 ? indiceEmFoco + 1 : undefined}
            total={indiceEmFoco >= 0 ? ordenadas.length : undefined}
            ocupada={ocupada}
            onAnterior={indiceEmFoco >= 0 ? () => navegarPara(indiceEmFoco - 1) : undefined}
            onProxima={indiceEmFoco >= 0 ? () => navegarPara(indiceEmFoco + 1) : undefined}
            rodada={rodadaDasLinhas}
            linhas={conciliacao.linhas}
            soma={soma}
            real={real}
            podeDecidir={podeDecidir}
            podeAprovar={podeAprovar}
            onJustificar={(texto) => (linhaEmFoco ? gravarDecisao(linhaEmFoco, "justificada", texto) : Promise.resolve(null))}
            onAprovar={() => (linhaEmFoco ? gravarDecisao(linhaEmFoco, "justificativa_aprovada") : Promise.resolve(null))}
            onAprovarLote={() => decidirOLote(linhaEmFoco, "aprovar")}
            onRejeitar={(motivo) =>
              linhaEmFoco ? gravarDecisao(linhaEmFoco, "justificativa_rejeitada", motivo || undefined) : Promise.resolve(null)
            }
            onRejeitarLote={(motivo) => decidirOLote(linhaEmFoco, "rejeitar", motivo)}
            onDesfazer={() => (linhaEmFoco ? gravarDecisao(linhaEmFoco, "justificativa_desfeita") : Promise.resolve(null))}
            onDesfazerAprovacao={() => (linhaEmFoco ? gravarDecisao(linhaEmFoco, "aprovacao_desfeita") : Promise.resolve(null))}
            onAceitarValor={(observacao) => (linhaEmFoco ? aceitarValor(linhaEmFoco, observacao) : Promise.resolve(null))}
            onExplicada={(linha, explicacao) =>
              trocarLinha(parDaTela, chaveDaLinha(linha), (atual) => ({
                ...atual,
                explicacao: explicacao.texto,
                explicacaoPorIa: explicacao.geradaPorIa,
              }))
            }
            onAbrirDetalhe={() => {
              if (linhaEmFoco) router.push(caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId, linhaEmFoco.id, busca));
            }}
            onOcupar={setOcupada}
            rascunho={rascunhos.da(foco ?? "")}
          />
        </div>
      )}
      </div>
    </TelaCarregada>
  );
}

/** O meio segundo do duplo clique padrão do Windows: um clique depois disso é outro clique. */
const JANELA_DO_DUPLO_CLIQUE_MS = 500;

/**
 * O espia rápido de uma linha: os dois valores, a explicação e o caminho para o
 * detalhe inteiro. <dialog> nativo com showModal, como as configurações: prende
 * o foco, fecha no Esc e deixa o fundo inerte. Ao fechar, o foco volta ao botão
 * da linha que o abriu.
 *
 * ponytail: o detalhe inteiro é tela própria no design. Os dois mostram a mesma
 * linha — quando a tela provar que basta, o espia pode sair.
 */
function EspiaDaLinha({
  linha,
  rodada,
  real,
  podeDecidir,
  podeAprovar,
  detalhe,
  onJustificar,
  onDesfazer,
  onAprovar,
  onAprovarLote,
  onRejeitar,
  onRejeitarLote,
  onDesfazerAprovacao,
  onAceitarValor,
  rascunho,
  onFechar,
  onFalhaJaFechada,
  onAbrirDetalhe,
  linhas,
  bancoCodigo,
}: {
  linha: LinhaComparacao;
  /** A rodada das linhas na tela: diz se uma conferência ainda vale. */
  rodada: number;
  /** O código do banco do extrato, para o ícone de origem. */
  bancoCodigo?: string;
  /** Dado do backend: só nele o aceite do valor do banco aparece na janela da linha (#607). */
  real: boolean;
  /** Há onde gravar a decisão, e a rodada é a que vale: qualquer papel confere, justifica e desfaz. */
  podeDecidir: boolean;
  /** Aprovar e rejeitar a justificativa: só o admin e o gestor. */
  podeAprovar: boolean;
  detalhe: string;
  /** Devolvem o motivo de não ter gravado, ou null. */
  onJustificar: (texto: string) => Promise<string | null>;
  onDesfazer: () => Promise<string | null>;
  onAprovar: () => Promise<string | null>;
  /** Aprova todas as do lote desta linha que ainda aguardam (backend #237). */
  onAprovarLote: () => Promise<string | null>;
  /** O motivo é opcional: vazio vai sem texto. */
  onRejeitar: (motivo: string) => Promise<string | null>;
  /** Rejeita todas as do lote desta linha que ainda aguardam, com o mesmo motivo (backend #237). */
  onRejeitarLote: (motivo: string) => Promise<string | null>;
  /** Volta a justificativa aprovada para aguardando; só quem aprovou (backend #164). */
  onDesfazerAprovacao: () => Promise<string | null>;
  /** Aceita o valor do banco (#607), com o par como no detalhe. */
  onAceitarValor: (observacao: string) => Promise<string | null>;
  /** O que está por gravar nesta linha. Vive na página: fechar a janela não apaga nada. */
  rascunho: Rascunho;
  onFechar: () => void;
  /** A gravação falhou depois de a janela fechar: a tela é que diz por quê. */
  onFalhaJaFechada: (erro: string) => void;
  /** O duplo clique na descrição: o primeiro clique abriu esta janela, o segundo cai nela. */
  onAbrirDetalhe: () => void;
  /** As linhas da conciliação: uma divergência de valor ou de data tem o outro lado numa delas. */
  linhas: LinhaComparacao[];
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  // o mesmo par que o painel lateral mostra (dadosDoLancamento): sem ele, um dos lados ficava "—"
  const par = parDoOutroLado(linha, linhas);
  const valorBanco = par?.lado === "banco" ? par.valor : linha.valorBanco;
  const valorSistema = par?.lado === "sistema" ? par.valor : linha.valorSistema;
  // quando a janela abriu, para reconhecer o segundo clique do duplo clique que a abriu
  const abertaEm = useRef(0);
  // quem estava com o foco antes de a janela abrir, lido uma vez só: o React de
  // desenvolvimento roda o efeito duas vezes, e na segunda o foco já está dentro dela
  const quemAbriu = useRef<Element | null>(null);
  const idTitulo = useId();
  const idCampo = useId();
  const idAviso = useId();
  const idDica = useId();
  const idContador = useId();
  const idErro = useId();
  const situacao = situacaoDaLinha(linha, rodada);
  const [emBranco, setEmBranco] = useState(false);
  const idMotivo = useId();
  const idObservacao = useId();
  // aprovada por alguém, não a que nasce aprovada com a aprovação desligada: só sai pelo desfazer da aprovação
  const aprovada = aprovadaDepois(linha.decisao);
  const nome = useNome();
  const souQuemAprovou = podeAprovar && podeDesfazerAprovacao(linha.decisao, nome);
  // a mesma regra de acoesDoPainel (painel-da-comparacao.ts), inclusive o aceite do valor do banco (#607): mude as duas
  const podeLote = Boolean(linha.decisao?.loteId) && (linha.decisao?.loteTamanho ?? 0) > 1;
  const aceito = linha.decisao?.tipo === "valor_do_banco_aceito";
  const podeAceitar = real && podeAceitarValor(linha, podeDecidir);
  const { textos, enviando } = rascunho;
  const erro = rascunho.erro?.motivo ?? null;
  const mensagem = emBranco ? "Escreva o motivo da justificativa." : erro;
  // o que a janela mostra aberto, se ainda cabe na linha: o campo da gravação que falhou, o que a pessoa abriu ou o
  // que já tem texto
  const campo = [
    rascunho.erro?.modo,
    rascunho.aberto,
    ...(["aceitarValor", "rejeitar", "justificar"] as const).filter((modo) => textos[modo]?.trim()),
  ].find((modo) => modo && cabeNaLinha(modo, { linha, rodada, podeAprovar, nome, real }));
  const aceitando = campo === "aceitarValor";
  const rejeitando = campo === "rejeitar";
  const desfazendoAprovacao = campo === "desfazerAprovacao";
  // no mês fechado, só a linha que já tem texto mostra o campo
  const justificando =
    !aceitando && (situacao === "a_conferir" || situacao === "conferida") && (podeDecidir || campo === "justificar");
  function fechar() {
    rascunho.abrir(null);
    onFechar();
  }

  useEffect(() => {
    const elemento = dialogo.current;
    quemAbriu.current ??= document.activeElement;
    abertaEm.current = performance.now();
    if (elemento && !elemento.open) {
      // sem showModal (navegador antigo, jsdom), só abre
      if (typeof elemento.showModal === "function") elemento.showModal();
      else elemento.setAttribute("open", "");
      // o foco vai ao Fechar, e não ao primeiro botão: ele pode ser o "Desfazer justificativa"
      elemento.querySelector<HTMLElement>(".dialog-actions button")?.focus();
    }
    return () => {
      const alvo = quemAbriu.current;
      if (alvo instanceof HTMLElement) alvo.focus();
    };
  }, []);

  /** Uma gravação por vez; o texto fica no campo se ela falhar. */
  async function enviar(modo: Modo | null, acao: () => Promise<string | null>) {
    if (enviando) return;
    const falha = await rascunho.gravar(modo, acao);
    if (falha !== null && !dialogo.current) onFalhaJaFechada(falha);
  }

  function justificar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const motivo = (textos.justificar ?? "").trim();
    // o motivo é o que fica no registro: sem ele, não há o que gravar
    if (!motivo) {
      setEmBranco(true);
      return;
    }
    void enviar("justificar", () => onJustificar(motivo));
  }

  const rejeitar = (gravar: (motivo: string) => Promise<string | null>) =>
    void enviar("rejeitar", () => gravar((textos.rejeitar ?? "").trim()));

  return (
    <dialog
      ref={dialogo}
      className="espia"
      aria-labelledby={idTitulo}
      // o Esc fecha na hora: o evento close chega depois, e só quando o navegador
      // redesenha a tela; ele fica para o que fechar a janela por outro caminho
      onKeyDown={(evento) => {
        if (evento.key !== "Escape") return;
        evento.preventDefault();
        fechar();
      }}
      onClose={fechar}
      onClick={(evento) => {
        // o segundo clique de um duplo clique na descrição: vai ao detalhe em vez de só fechar. O
        // navegador conta os cliques pela posição e pelo tempo, mesmo com a janela por cima
        if (evento.detail >= 2 && performance.now() - abertaEm.current < JANELA_DO_DUPLO_CLIQUE_MS) {
          window.getSelection()?.removeAllRanges();
          onAbrirDetalhe();
          return;
        }
        // o clique no fundo escuro cai no próprio <dialog>; dentro da caixa, num filho
        if (evento.target === evento.currentTarget) fechar();
      }}
    >
      <div className="dialog">
        <span id={idTitulo} className="dialog-title">
          {linha.descricao}
        </span>
        <div style={{ display: "flex", gap: 16 }}>
          <div>
            <div className="rotulo-origem">
              <IconeOrigem origem="banco" bancoCodigo={bancoCodigo} tamanho={14} />
              Extrato do banco
            </div>
            <div className="font-titulo" style={{ fontSize: 24, fontWeight: 600 }}>
              {valorBanco !== null ? formatarMoeda(valorBanco) : "—"}
            </div>
          </div>
          <div>
            <div className="rotulo-origem">
              <IconeOrigem origem="sistema" tamanho={14} />
              Extrato do sistema
            </div>
            <div className="font-titulo" style={{ fontSize: 24, fontWeight: 600 }}>
              {valorSistema !== null ? formatarMoeda(valorSistema) : "—"}
            </div>
          </div>
        </div>
        {linha.explicacao && (
          <div>
            {/* os Termos prometem o selo em todo texto escrito pela IA */}
            {linha.explicacaoPorIa && <SeloIa />}
            <p className="dialog-body">{linha.explicacao}</p>
          </div>
        )}
        {/* a justificativa que espera aprovação (backend #132): o admin e o gestor aprovam ou rejeitam;
            o analista vê que aguarda, e quem pode decidir ainda pode desfazer */}
        {situacao === "aguardando" && linha.decisao && (
          <div className="espia-decisao">
            <strong>{`${quemDecidiu(linha.decisao)} em ${formatarDataHora(linha.decisao.em)} · aguardando aprovação`}</strong>
            {juntoComOutras(linha.decisao) && <p className="espia-aviso">{juntoComOutras(linha.decisao)}</p>}
            {linha.decisao.texto && <p className="dialog-body">{linha.decisao.texto}</p>}
            {podeDecidir && podeAprovar && !rejeitando && (
              <div className="cfg-form-botoes">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={enviando}
                  aria-busy={enviando || undefined}
                  onClick={() => enviar(null, onAprovar)}
                >
                  Aprovar
                </button>
                {podeLote && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={enviando}
                    aria-busy={enviando || undefined}
                    onClick={() => enviar(null, onAprovarLote)}
                  >
                    {`Aprovar as ${(linha.decisao.loteTamanho ?? 0).toLocaleString("pt-BR")} do lote`}
                  </button>
                )}
                <button type="button" className="btn btn-secondary" disabled={enviando} onClick={() => rascunho.abrir("rejeitar")}>
                  Rejeitar
                </button>
              </div>
            )}
            {podeAprovar && rejeitando && (
              <form
                className="espia-decisao"
                noValidate
                onSubmit={(evento) => {
                  evento.preventDefault();
                  rejeitar(onRejeitar);
                }}
              >
                <div className="field">
                  <label htmlFor={idMotivo}>Motivo da rejeição (opcional)</label>
                  <textarea
                    id={idMotivo}
                    className="input"
                    rows={2}
                    value={textos.rejeitar ?? ""}
                    disabled={enviando}
                    onChange={(evento) => rascunho.escrever("rejeitar", evento.target.value)}
                  />
                </div>
                <div className="cfg-form-botoes">
                  <button type="submit" className="btn btn-secondary" disabled={enviando} aria-busy={enviando || undefined}>
                    Rejeitar justificativa
                  </button>
                  {podeLote && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={enviando}
                      aria-busy={enviando || undefined}
                      onClick={() => rejeitar(onRejeitarLote)}
                    >
                      {`Rejeitar as ${(linha.decisao.loteTamanho ?? 0).toLocaleString("pt-BR")} do lote`}
                    </button>
                  )}
                  <button type="button" className="btn btn-secondary" disabled={enviando} onClick={() => rascunho.descartar("rejeitar")}>
                    Voltar
                  </button>
                </div>
              </form>
            )}
            {!podeAprovar && <p className="espia-aviso">Aguarda a aprovação do admin ou do gestor do escritório.</p>}
            {/* o valor do banco aceito (backend #217) se desfaz ponta a ponta, no detalhe da linha */}
            {podeDecidir && !rejeitando && !aceito && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={enviando}
                aria-busy={enviando || undefined}
                onClick={() => enviar(null, onDesfazer)}
              >
                Desfazer justificativa
              </button>
            )}
            {!aceitando && erro && <MensagemErro id={idErro}>{erro}</MensagemErro>}
          </div>
        )}
        {/* a justificativa feita se lê em qualquer rodada; desfazer, só na que vale */}
        {situacao === "justificada" && linha.decisao && (
          <div className="espia-decisao">
            <strong>{`Justificada por ${linha.decisao.autor} em ${formatarDataHora(linha.decisao.em)}`}</strong>
            {juntoComOutras(linha.decisao) && <p className="espia-aviso">{juntoComOutras(linha.decisao)}</p>}
            {/* a que nasce aprovada (aprovação desligada) também traz aprovada_por: só a aprovada depois diz quem */}
            {aprovada && linha.decisao.aprovadaPor && (
              <p className="espia-aviso">
                {`Aprovada por ${linha.decisao.aprovadaPor}${linha.decisao.aprovadaEm ? ` em ${formatarDataHora(linha.decisao.aprovadaEm)}` : ""}`}
              </p>
            )}
            {linha.decisao.texto && <p className="dialog-body">{linha.decisao.texto}</p>}
            {podeDecidir && !aprovada && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={enviando}
                aria-busy={enviando || undefined}
                onClick={() => enviar(null, onDesfazer)}
              >
                Desfazer justificativa
              </button>
            )}
            {/* a aprovada não se retira nem se refaz (o backend responde 409): antes, quem aprovou desfaz a aprovação */}
            {podeDecidir && aprovada && souQuemAprovou && !desfazendoAprovacao && (
              <button type="button" className="btn btn-secondary" disabled={enviando} onClick={() => rascunho.abrir("desfazerAprovacao")}>
                Desfazer aprovação…
              </button>
            )}
            {podeDecidir && aprovada && souQuemAprovou && desfazendoAprovacao && (
              <div className="espia-decisao" role="group" aria-label="Desfazer a aprovação">
                <p className="espia-aviso">
                  A justificativa volta a aguardar aprovação, e o mês só fecha depois que ela for aprovada de novo.
                </p>
                <div className="cfg-form-botoes">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={enviando}
                    aria-busy={enviando || undefined}
                    onClick={() => enviar("desfazerAprovacao", onDesfazerAprovacao)}
                  >
                    Desfazer aprovação
                  </button>
                  <button type="button" className="btn btn-secondary" disabled={enviando} onClick={() => rascunho.abrir(null)}>
                    Voltar
                  </button>
                </div>
              </div>
            )}
            {podeDecidir && aprovada && !souQuemAprovou && (
              <p className="espia-aviso">{`Para alterar ou retirar, ${linha.decisao.aprovadaPor} precisa desfazer a aprovação.`}</p>
            )}
            {!aceitando && erro && <MensagemErro id={idErro}>{erro}</MensagemErro>}
          </div>
        )}
        {/* o valor do banco aceito e valendo (backend #217): desfazer o aceite é no detalhe da linha; o aprovado
            por alguém antes sai pelo desfazer da aprovação, como a justificativa */}
        {situacao === "aceita" && linha.decisao && (
          <div className="espia-decisao">
            <strong>{`${quemDecidiu(linha.decisao)} em ${formatarDataHora(linha.decisao.em)}`}</strong>
            {juntoComOutras(linha.decisao) && <p className="espia-aviso">{juntoComOutras(linha.decisao)}</p>}
            {aprovada && linha.decisao.aprovadaPor && (
              <p className="espia-aviso">
                {`Aprovado por ${linha.decisao.aprovadaPor}${linha.decisao.aprovadaEm ? ` em ${formatarDataHora(linha.decisao.aprovadaEm)}` : ""}`}
              </p>
            )}
            {linha.decisao.texto && <p className="dialog-body">{linha.decisao.texto}</p>}
            {podeDecidir && aprovada && souQuemAprovou && !desfazendoAprovacao && (
              <button type="button" className="btn btn-secondary" disabled={enviando} onClick={() => rascunho.abrir("desfazerAprovacao")}>
                Desfazer aprovação…
              </button>
            )}
            {podeDecidir && aprovada && souQuemAprovou && desfazendoAprovacao && (
              <div className="espia-decisao" role="group" aria-label="Desfazer a aprovação">
                <p className="espia-aviso">
                  O valor do banco aceito volta a aguardar aprovação, e o mês só fecha depois que for aprovado de novo.
                </p>
                <div className="cfg-form-botoes">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={enviando}
                    aria-busy={enviando || undefined}
                    onClick={() => enviar("desfazerAprovacao", onDesfazerAprovacao)}
                  >
                    Desfazer aprovação
                  </button>
                  <button type="button" className="btn btn-secondary" disabled={enviando} onClick={() => rascunho.abrir(null)}>
                    Voltar
                  </button>
                </div>
              </div>
            )}
            {podeDecidir && aprovada && !souQuemAprovou && (
              <p className="espia-aviso">{`Para desfazer o aceite, ${linha.decisao.aprovadaPor} precisa desfazer a aprovação.`}</p>
            )}
            {erro && <MensagemErro id={idErro}>{erro}</MensagemErro>}
          </div>
        )}
        {!aceitando && !rejeitando && podeAceitar && (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={enviando}
            onClick={() => rascunho.abrir("aceitarValor")}
          >
            Aceitar valor do banco
          </button>
        )}
        {aceitando && (
          <form
            className="espia-decisao"
            onSubmit={(evento) => {
              evento.preventDefault();
              void enviar("aceitarValor", () => onAceitarValor(textos.aceitarValor ?? ""));
            }}
            noValidate
            aria-label="Aceitar o valor do banco"
          >
            <ResumoDoAceite pontas={pontasDoAceite(linha, linhas)} />
            <div className="field">
              <label htmlFor={idObservacao}>Observação (opcional)</label>
              <textarea
                id={idObservacao}
                className="input"
                rows={2}
                maxLength={1000}
                value={textos.aceitarValor ?? ""}
                disabled={enviando}
                aria-describedby={erro ? idErro : undefined}
                onChange={(evento) => rascunho.escrever("aceitarValor", evento.target.value)}
              />
            </div>
            {erro && <MensagemErro id={idErro}>{erro}</MensagemErro>}
            <div className="cfg-form-botoes">
              <button type="submit" className="btn btn-secondary" disabled={enviando} aria-busy={enviando || undefined}>
                Confirmar
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={enviando}
                onClick={() => rascunho.descartar("aceitarValor")}
              >
                Voltar
              </button>
            </div>
          </form>
        )}
        {justificando && (
          <form className="espia-decisao" onSubmit={justificar} noValidate>
            <div className="field">
              <label htmlFor={idCampo}>Justificativa</label>
              <MotivosProntos campo={idCampo} desligado={enviando} />
              <textarea
                id={idCampo}
                className="input"
                rows={3}
                maxLength={LIMITE_DA_JUSTIFICATIVA}
                value={textos.justificar ?? ""}
                disabled={enviando}
                aria-invalid={emBranco || undefined}
                aria-describedby={`${idDica} ${idContador} ${idAviso}${mensagem ? ` ${idErro}` : ""}`}
                onChange={(evento) => {
                  rascunho.escrever("justificar", evento.target.value);
                  if (evento.target.value.trim()) setEmBranco(false);
                }}
              />
            </div>
            <ContadorDoLimite id={idContador} texto={textos.justificar ?? ""} />
            <DicaDoMotivo id={idDica} texto={textos.justificar ?? ""} />
            <p id={idAviso} className="espia-aviso">
              Fica no registro com o seu nome e o horário. Desfazer depois gera um novo registro.
            </p>
            {mensagem && <MensagemErro id={idErro}>{mensagem}</MensagemErro>}
            <button type="submit" className="btn btn-secondary" disabled={enviando} aria-busy={enviando || undefined}>
              Justificar
            </button>
          </form>
        )}
        {/* o backend não registra eventos por lançamento: sem evento, sem tabela vazia */}
        {linha.historico.length > 0 && (
          <table className="table">
            <thead>
              <tr>
                <th>Quando</th>
                <th>Evento</th>
              </tr>
            </thead>
            <tbody>
              {linha.historico.map((evento) => (
                <tr key={`${evento.quando}-${evento.evento}`}>
                  <td>{evento.quando}</td>
                  <td>{evento.evento}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={fechar}>
            Fechar
          </button>
          {/* o detalhe abre no painel sobre esta página, que fica montada: a janela sai antes */}
          <Link href={detalhe} className="btn btn-primary" onClick={fechar}>
            Abrir detalhe
          </Link>
        </div>
      </div>
    </dialog>
  );
}

function Fechamento({
  conciliacao,
  onNovaConciliacao,
}: {
  conciliacao: Conciliacao;
  onNovaConciliacao: () => void;
}) {
  const total = conciliacao.linhas.length;
  const batidos = conciliacao.linhas.filter((linha) => estaResolvida(linha.status)).length;
  const pendentes = total - batidos;

  return (
    <div style={{ padding: "44px 0 64px", display: "flex", flexDirection: "column", gap: 34 }}>
      <div>
        <div className="rotulo" style={{ marginBottom: 14 }}>
          Mês conciliado
        </div>
        <h2 style={{ margin: "0 0 12px", fontSize: 42, fontWeight: 400 }}>
          {pendentes === 0
            ? `${conciliacao.mes} fechou sem divergência pendente.`
            : `${conciliacao.mes} fechado com ${pendentes} ${pendentes === 1 ? "item revisado" : "itens revisados"}.`}
        </h2>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          borderTop: "1px solid var(--color-divider)",
          borderBottom: "1px solid var(--color-divider)",
        }}
      >
        <div style={{ padding: "18px 0" }}>
          <span className="rotulo" style={{ display: "block" }}>Lançamentos</span>
          <span className="font-titulo" style={{ fontSize: 34 }}>{total}</span>
        </div>
        <div style={{ padding: "18px 0" }}>
          <span className="rotulo" style={{ display: "block" }}>
            Batidos automaticamente
          </span>
          <span className="font-titulo" style={{ fontSize: 34 }}>{batidos}</span>
        </div>
        <div style={{ padding: "18px 0" }}>
          <span className="rotulo" style={{ display: "block" }}>
            Revisados manualmente
          </span>
          <span className="font-titulo" style={{ fontSize: 34 }}>{pendentes}</span>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onNovaConciliacao}
          style={{ fontSize: 15, padding: "12px 22px" }}
        >
          Começar o próximo mês
        </button>
      </div>
    </div>
  );
}


// A busca, a ordenação, a soma e a seleção continuam sobre a lista inteira.
// Acrescentar blocos mantém as linhas anteriores no DOM, inclusive o foco de teclado.
const TAMANHO_DO_BLOCO = 200;
// O bloco entra em trechos: o clique num filtro só espera o primeiro, que já enche a tela, e os outros vêm em
// transições, que o próximo clique interrompe. Com as 200 linhas de uma vez, um computador lento travava ~0,9 s.
const TRECHO = 50;

function useBlocosDaTabela(ordenadas: LinhaComparacao[], vista: string) {
  // Uma decisão atualiza as linhas sem mudar a vista. Não desmontar o trecho em que o usuário trabalha.
  const corpo = useRef<HTMLTableSectionElement>(null);
  const [janela, setJanela] = useState({ vista, limite: TRECHO, alvo: TAMANHO_DO_BLOCO });
  const proximoBloco = useRef<HTMLButtonElement>(null);
  const focarNova = useRef<number | null>(null);
  if (janela.vista !== vista) {
    setJanela({ vista, limite: TRECHO, alvo: TAMANHO_DO_BLOCO });
  }
  const { limite, alvo } = janela;
  const enchendo = limite < Math.min(alvo, ordenadas.length);
  useEffect(() => {
    if (!enchendo) return;
    startTransition(() => setJanela((atual) =>
      atual.vista === vista ? { ...atual, limite: Math.min(atual.alvo, atual.limite + TRECHO) } : atual));
  }, [enchendo, limite, vista]);
  const montadas = useMemo(() => {
    let fim = limite;
    if (fim >= ordenadas.length) return ordenadas;
    // Não cortar um lote entre a ponta única e os seus membros.
    const grupo = ordenadas[fim - 1].grupoId;
    if (grupo) while (ordenadas[fim]?.grupoId === grupo) fim++;
    return ordenadas.slice(0, fim);
  }, [ordenadas, limite]);
  const quantas = enchendo ? Math.min(alvo, ordenadas.length) : montadas.length;

  const revelar = useCallback((indice: number) => {
    if (indice < montadas.length) return;
    // a linha pedida entra já (o painel rola até ela); o resto do bloco vem em trechos
    setJanela({ vista, limite: Math.min(indice, ordenadas.length - 1) + 1, alvo: indice + TAMANHO_DO_BLOCO });
  }, [montadas.length, ordenadas.length, vista]);

  useEffect(() => {
    const botao = proximoBloco.current;
    if (enchendo || !botao || typeof IntersectionObserver === "undefined") return;
    let ativo = true;
    const observador = new IntersectionObserver(([entrada]) => {
      if (ativo && entrada.isIntersecting && document.activeElement !== botao) revelar(montadas.length);
    }, { rootMargin: "800px 0px" });
    observador.observe(botao);
    return () => {
      ativo = false;
      observador.disconnect();
    };
  }, [enchendo, revelar, montadas.length]);

  useLayoutEffect(() => {
    const indice = focarNova.current;
    if (indice === null) return;
    focarNova.current = null;
    const novas = corpo.current?.rows;
    if (!novas) return;
    for (let i = indice; i < novas.length; i++) {
      const controle = novas[i].querySelector<HTMLElement>("input:enabled, button:enabled, a[href]");
      if (controle) {
        controle.focus();
        break;
      }
    }
  }, [montadas]);

  function mostrarMais() {
    // com o bloco ainda enchendo, o botão já conta as 200: monta o que falta antes de medir onde começam as novas
    if (enchendo) flushSync(() => setJanela({ vista, limite: alvo, alvo }));
    // Um lote recolhido ocupa menos linhas no DOM que no resultado.
    focarNova.current = corpo.current?.rows.length ?? null;
    revelar(quantas);
  }

  return { montadas, quantas, corpo, proximoBloco, mostrarMais, revelar };
}

/** Mantém os cálculos independentes de foco, painel e abertura do cartão. */
function useLinhas(
  linhas: LinhaComparacao[], rodada: number, filtro: Filtro, termo: string, direcao: Direcao,
  ocultar: boolean, ordem: Ordem, selecionadas: ReadonlySet<string>,
) {
  const dados = useMemo(() => {
    const emRevisao = filtrarLinhas(linhas, "revisao", rodada);
    const justificadas = filtrarLinhas(linhas, "justificadas", rodada);
    const aceitas = filtrarLinhas(linhas, "aceitas", rodada);
    const conferidas = emRevisao.filter((linha) => situacaoDaLinha(linha, rodada) === "conferida").length;
    const aguardando = emRevisao.filter((linha) => situacaoDaLinha(linha, rodada) === "aguardando").length;
    const porChave = new Map(linhas.map((linha) => [chaveDaLinha(linha), linha]));
    return { emRevisao, justificadas, aceitas, conferidas, aguardando, larguraValor: larguraDoValor(linhas), agrupamentos: contarGrupos(linhas), porChave };
  }, [linhas, rodada]);

  const ocultarAtivo = ocultar && dados.conferidas > 0;
  const porFiltro = useMemo(() => filtrarLinhas(linhas, filtro, rodada), [linhas, filtro, rodada]);
  const porBusca = useMemo(() => buscarLinhas(porFiltro, termo), [porFiltro, termo]);
  const porDirecao = useMemo(() => filtrarDirecao(porBusca, direcao), [porBusca, direcao]);
  const visiveis = useMemo(() => ocultarAtivo
    ? porDirecao.filter((linha) => situacaoDaLinha(linha, rodada) !== "conferida")
    : porDirecao, [ocultarAtivo, porDirecao, rodada]);

  const vista = useMemo(() => {
    const ordenadas = juntarGrupos(ordenarLinhas(visiveis, ordem));
    const indices = new Map(ordenadas.map((linha, i) => [chaveDaLinha(linha), i]));
    const selecionaveisAVista = ordenadas.filter(podeSelecionar).map(chaveDaLinha);
    return { ordenadas, indices, selecionaveisAVista, lotes: montarLotes(ordenadas) };
  }, [visiveis, ordem]);

  // A seleção inclui linhas fora do filtro. Mantém a ordem do extrato nas somas e nos lotes.
  const marcacao = useMemo(() => {
    const chavesSelecionadas = selecionadas.size ? limparSelecao(selecionadas, linhas) : [];
    const valendo = new Set(chavesSelecionadas);
    const marcadas = valendo.size ? linhas.filter((linha) => valendo.has(chaveDaLinha(linha))) : [];
    const paraAprovar = marcadas.filter((linha) => situacaoDaLinha(linha, rodada) === "aguardando").map(chaveDaLinha);
    const paraJustificar = marcadas.filter((linha) => linha.decisao?.tipo !== "valor_do_banco_aceito");
    const quantidadeJustificadas = paraJustificar.filter((linha) => linha.decisao?.tipo === "justificada").length;
    return { chavesSelecionadas, valendo, soma: somarLinhas(marcadas), paraAprovar, paraJustificar, quantidadeJustificadas };
  }, [linhas, rodada, selecionadas]);

  const todasSelecionadas = useMemo(() => vista.selecionaveisAVista.length > 0 &&
    vista.selecionaveisAVista.every((chave) => marcacao.valendo.has(chave)), [vista, marcacao]);
  return {
    ...dados, ...vista, ...marcacao, todasSelecionadas, ocultarAtivo,
    ocultouTodas: ocultarAtivo && porDirecao.length > 0 && visiveis.length === 0,
    vazioPorDirecao: direcao !== "todas" && porBusca.length > 0 && porDirecao.length === 0,
  };
}

type AcoesDaTabela = {
  setCartao: React.Dispatch<React.SetStateAction<CartaoAberto | null>>;
  setChaveAberta: (chave: string) => void;
  setLotesFechados: React.Dispatch<React.SetStateAction<Set<string>>>;
  cancelarFechamento: () => void;
  agendarFechamento: (fechar: () => void) => void;
  ponteiroEm: React.RefObject<number>;
  conferir: (linha: LinhaComparacao) => Promise<void>;
  alternarSelecao: (chave: string) => void;
  focar: (linha: LinhaComparacao) => void;
  fixar: (linha: LinhaComparacao) => void;
  detalhe: (id: string) => void;
};

function useAcoesDaTabela(acoes: AcoesDaTabela) {
  const atuais = useRef(acoes);
  useLayoutEffect(() => {
    atuais.current = acoes;
  });
  return atuais;
}

const LinhaDaTabela = memo(function LinhaDaTabela({
  linha, lote, loteAberto, marcada, focada, fixa, comDica, idCartao, painel, podeDecidir, rodadaDasLinhas, acoes,
}: {
  linha: LinhaComparacao;
  lote: { ponta: LinhaComparacao; membros: LinhaComparacao[] } | undefined;
  loteAberto: boolean;
  marcada: boolean;
  focada: boolean;
  fixa: boolean;
  comDica: boolean;
  idCartao: string;
  painel: boolean;
  podeDecidir: boolean;
  rodadaDasLinhas: number;
  acoes: React.RefObject<AcoesDaTabela>;
}) {
  const idDoGrupo = linha.grupoId ? `${idCartao}-grupo-${linha.grupoId}` : undefined;
  const status = statusDaLinha(linha);
  const situacao = situacaoDaLinha(linha, rodadaDasLinhas);
  // conferida ou justificada, a linha sai da cor da categoria: alguém já cuidou dela
  const tom = tomDaLinha(linha, rodadaDasLinhas);
  const { banco, sistema } = ladosDaLinha(linha);
  // o cartão só nas linhas que pedem revisão, como na landing: nas batidas seria ruído
  const comCartao = !estaResolvida(linha.status);
  // o campo errado fica vermelho, para o olho achar de longe tudo o que falta
  // resolver: a data na "Data diverge", o valor no resto (o valor que diverge, o
  // que falta do outro lado, a duplicidade, a tarifa). A justificada e a conferida
  // já têm alguém cuidando delas e ficam sem.
  const campoErrado =
    situacao === "a_conferir" ? (linha.status === "divergente_data" ? "data" : "valor") : null;
  const diverge = (campo: "valor" | "data") => (campoErrado === campo ? "true" : undefined);
  // e o texto dele vai numa marca, com fundo, que acende mais com o ponteiro na linha
  const marcar = (campo: "valor" | "data", texto: string) =>
    diverge(campo) ? <span className="marca-diverge">{texto}</span> : texto;
  // a descrição fica numa linha só (globals.css); o texto inteiro vem na dica do
  // navegador, menos onde o cartão abre, que já traz as duas inteiras
  const dica = (descricao: string) => (painel || !comCartao ? descricao : undefined);
  // o cartão sai do selo do status, centrado nele: é o veredito que ele explica
  const abrirCartao = (tr: Element) => {
    acoes.current.cancelarFechamento();
    acoes.current.setCartao({
      linha,
      ancora: (tr.querySelector(".celula-status .selo") ?? tr.querySelector(".celula-status") ?? tr).getBoundingClientRect(),
    });
  };
  const focar = (alvo: LinhaComparacao) => acoes.current.focar(alvo);
  const fixar = (alvo: LinhaComparacao) => acoes.current.fixar(alvo);
  const fecharCartao = () =>
    acoes.current.setCartao((atual) => (atual?.linha.id === linha.id ? null : atual));
  const fecharCartaoDepois = () => acoes.current.agendarFechamento(fecharCartao);
  // botão de verdade: a linha inteira com onClick não era alcançável por
  // teclado. Fica na descrição do banco; sem lançamento no banco, na do sistema.
  const abrir = (descricao: string, alvo: LinhaComparacao = linha) => (
    <button
      type="button"
      className="celula-abrir"
      title={dica(descricao)}
      aria-describedby={comDica ? idCartao : undefined}
      // com o painel, um clique na descrição só escolhe a linha (como na tabela: um clique
      // escolhe, dois abrem); a janela da linha fica para as telas sem margem
      onClick={() => {
        if (painel) {
          fixar(alvo);
          return;
        }
        acoes.current.setCartao(null);
        acoes.current.setChaveAberta(chaveDaLinha(alvo));
      }}
      onFocus={(evento) => {
        // o cartão no foco é do teclado. No toque, o foco chega antes do clique e o cartão abria
        // por cima da descrição (nos cartões do celular o selo fica logo abaixo dela): o dedo
        // soltava em cima do cartão, o clique não chegava ao botão e a janela só abria no segundo toque
        // ponytail: um segundo de janela cobre o toque demorado; :focus-visible faria o mesmo sem
        // relógio, mas o jsdom dos testes não separa teclado de ponteiro
        const porPonteiro = performance.now() - acoes.current.ponteiroEm.current < FOCO_DO_PONTEIRO_MS;
        if (painel) focar(alvo);
        else if (comCartao && !porPonteiro) abrirCartao(evento.currentTarget.closest("tr")!);
      }}
      onBlur={painel ? undefined : fecharCartao}
      onKeyDown={(evento) => evento.key === "Escape" && fecharCartao()}
    >
      {descricao}
    </button>
  );
  // um lote conciliado por soma é uma linha só: a ponta única de um lado e, do outro, o resumo dos
  // lançamentos que a somam; abrir o resumo mostra cada um deles logo abaixo
  const ehPonta = lote?.ponta === linha;
  const pontaNoBanco = lote ? lote.ponta.valorBanco !== null : false;
  const celulasDe = (l: LinhaComparacao, lado: "banco" | "sistema") => {
    const dados = ladosDaLinha(l)[lado];
    if (!dados) return null;
    const folha = lado === "banco" ? "folha-banco" : "folha-sistema";
    const valor = lado === "banco" ? l.valorBanco : l.valorSistema;
    const rotulo = lado === "banco" ? ["Data", "Descrição", "Banco"] : ["Data no sistema", "Descrição no sistema", "Sistema"];
    return (
      <>
        <td role="cell" data-rotulo={rotulo[0]} className={`dash-celula-fraca ${folha}`}>{dados.data}</td>
        <td role="cell" data-rotulo={rotulo[1]} data-destaque="true" className={`${folha} celula-descricao`} title={dica(dados.descricao)}>
          {abrir(dados.descricao, l)}
        </td>
        <td role="cell" data-rotulo={rotulo[2]} className={`dash-valor-celula ${folha}`}>
          {valor !== null ? formatarMoeda(valor) : "—"}
        </td>
      </>
    );
  };
  // o outro lado da ponta: quantos lançamentos somam e o total, com o botão que abre a lista
  const resumoDoLote = (lado: "banco" | "sistema") => {
    if (!lote || !linha.grupoId) return null;
    const grupoId = linha.grupoId;
    const quantos = lote.membros.length;
    return (
      <td role="cell" colSpan={3} data-rotulo={lado === "banco" ? "Banco" : "Sistema"} className={lado === "banco" ? "folha-banco" : "folha-sistema"}>
        <button
          type="button"
          id={idDoGrupo}
          className="lote-resumo"
          title={`${quantos} lançamentos ${lado === "banco" ? "do banco" : "do sistema"} somam ${formatarMoeda(Math.abs(lote.ponta.valorBanco ?? lote.ponta.valorSistema ?? 0))}${lote.membros[0]?.grupo?.maiorDesvioDias ? ` · até ${lote.membros[0].grupo.maiorDesvioDias} dia(s) de diferença` : ""}`}
          aria-expanded={loteAberto}
          onClick={() =>
            acoes.current.setLotesFechados((atual) => {
              const proximo = new Set(atual);
              if (!proximo.delete(grupoId)) proximo.add(grupoId);
              return proximo;
            })
          }
        >
          <span className="lote-resumo-seta" aria-hidden="true">{loteAberto ? "▾" : "▸"}</span>
          <span className="lote-resumo-texto">{quantos} lançamentos somados</span>
          <span className="lote-resumo-acao">{loteAberto ? "Recolher" : "Ver lançamentos"}</span>
        </button>
      </td>
    );
  };
  return (
    <>
    {lote && !ehPonta ? (
      loteAberto && (
        <tr role="row" data-tom={tom} data-situacao={situacao} data-lote-membro="" data-chave-linha={chaveDaLinha(linha)}>
          <td role="cell" className="celula-selecao" />
          {pontaNoBanco ? <td role="cell" colSpan={3} className="folha-banco" /> : celulasDe(linha, "banco")}
          <td role="cell" data-rotulo="Status" className="celula-status" />
          {pontaNoBanco ? celulasDe(linha, "sistema") : <td role="cell" colSpan={3} className="folha-sistema" />}
          {podeDecidir && <td role="cell" className="celula-conferir" />}
        </tr>
      )
    ) : (
    /* o tom do status pinta o hover: a linha acende na cor do veredito dela */
    <tr
      role="row"
      data-tom={tom}
      data-situacao={situacao}
      data-chave-linha={chaveDaLinha(linha)}
      data-foco={focada ? "" : undefined}
      data-fixo={fixa ? "" : undefined}
      onMouseEnter={
        painel
          ? () => focar(linha)
          : comCartao
            ? (evento) => temHover() && !emCartao(evento.currentTarget) && abrirCartao(evento.currentTarget)
            : undefined
      }
      onMouseLeave={painel ? undefined : comCartao ? fecharCartaoDepois : undefined}
      onClick={
        painel
          ? (evento) => {
              if ((evento.target as Element).closest("button, a, input")) return;
              fixar(linha);
            }
          : undefined
      }
      // atalho para o detalhe inteiro; o círculo de conferir e a descrição (que abre o
      // espia, e trata o segundo clique lá) ficam com os cliques deles; com o painel a
      // descrição não abre a janela, então o duplo clique nela também leva ao detalhe
      onDoubleClick={(evento) => {
        if ((evento.target as Element).closest(painel ? "button:not(.celula-abrir), a, input" : "button, a, input")) return;
        // o duplo clique do navegador seleciona a palavra; ela ficaria azul atrás do painel
        window.getSelection()?.removeAllRanges();
        acoes.current.setCartao(null);
        acoes.current.detalhe(linha.id);
      }}
    >
      <td role="cell" className="celula-selecao">
        {podeSelecionar(linha) && (
          <input
            type="checkbox"
            aria-label={`Selecionar: ${linha.data} ${linha.descricao}`}
            checked={marcada}
            onChange={() => acoes.current.alternarSelecao(chaveDaLinha(linha))}
          />
        )}
      </td>
      {banco ? (
        <>
          <td
            role="cell"
            data-rotulo="Data"
            data-diverge={diverge("data")}
            className="dash-celula-fraca folha-banco"
          >
            {marcar("data", banco.data)}
          </td>
          <td
            role="cell"
            data-rotulo="Descrição"
            data-destaque="true"
            className="folha-banco celula-descricao"
            title={dica(banco.descricao)}
          >
            {abrir(banco.descricao)}
          </td>
          <td
            role="cell"
            data-rotulo="Banco"
            data-diverge={diverge("valor")}
            className="dash-valor-celula folha-banco"
          >
            {linha.valorBanco !== null ? marcar("valor", formatarMoeda(linha.valorBanco)) : "—"}
          </td>
        </>
      ) : ehPonta ? (
        resumoDoLote("banco")
      ) : (
        // uma célula só no lugar de três traços: a folha diz que falta, não que está em branco
        <td role="cell" colSpan={3} data-rotulo="Banco" className="folha-banco folha-vazia">
          <span className="folha-vazia-marca">sem lançamento no banco</span>
        </td>
      )}
      {/* o nome curto cabe no eixo; o inteiro fica para o leitor de tela. Todo status leva
          o selo na cor dele, o Conciliado em verde (a pedido de clientes: acham mais fácil) */}
      <td role="cell" data-rotulo="Status" className="celula-status">
        <span className={`selo selo-${tom}`} aria-hidden="true">
          {seloDaLinha(linha, rodadaDasLinhas).rotulo}
        </span>
        <span className="sr-only">
          {situacao === "aguardando"
            ? `${status.rotulo} · ${linha.decisao?.tipo === "valor_do_banco_aceito" ? "valor do banco aceito" : "justificada"}, aguardando aprovação`
            : rotuloComDecisao(status.rotulo, situacao)}
        </span>
      </td>
      {sistema ? (
        <>
          <td
            role="cell"
            data-rotulo="Data no sistema"
            data-diverge={diverge("data")}
            className="dash-celula-fraca folha-sistema"
          >
            {marcar("data", sistema.data)}
          </td>
          <td
            role="cell"
            data-rotulo="Descrição no sistema"
            data-destaque={banco ? undefined : "true"}
            className="folha-sistema celula-descricao"
            title={dica(sistema.descricao)}
          >
            {banco ? <span className="celula-texto">{sistema.descricao}</span> : abrir(sistema.descricao)}
          </td>
          <td
            role="cell"
            data-rotulo="Sistema"
            data-diverge={diverge("valor")}
            className="dash-valor-celula folha-sistema"
          >
            {linha.valorSistema !== null ? marcar("valor", formatarMoeda(linha.valorSistema)) : "—"}
          </td>
        </>
      ) : ehPonta ? (
        resumoDoLote("sistema")
      ) : (
        <td role="cell" colSpan={3} data-rotulo="Sistema" className="folha-sistema folha-vazia">
          <span className="folha-vazia-marca">sem lançamento no sistema</span>
        </td>
      )}
      {podeDecidir && (
        <td role="cell" data-rotulo="Visto" className="celula-conferir">
          {(situacao === "a_conferir" || situacao === "conferida") && (
            <CirculoDeConferir
              linha={linha}
              conferida={situacao === "conferida"}
              voltou={continuaDivergindo(linha, rodadaDasLinhas)}
              onConferir={() => acoes.current.conferir(linha)}
            />
          )}
        </td>
      )}
    </tr>
    )}
    </>
  );
});
