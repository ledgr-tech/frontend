"use client";

import { useMemo, useLayoutEffect, useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { useParams, useSearchParams } from "next/navigation";
import { useRoteador } from "@/lib/roteador";
import Link from "@/lib/link-do-app";
import { ehDivergencia } from "@/lib/adaptadores";
import { useAvisoAoSair } from "@/lib/aviso-ao-sair";
import { caminhoDaConciliacao } from "@/lib/caminhos";
import { useFiltroNaUrl } from "../../filtro-na-url";
import {
  type Decisao,
  type LinhaComparacao,
  type TipoEvento,
} from "@/lib/mock-data";
import { chaveDaLinha } from "@/lib/rodadas";
import { formatarDataHora, formatarInteiro } from "../../dashboard/resumo";
import { LinhasParciais } from "../linhas-parciais";
import { recarregarOhNavegador, useConciliacao } from "../usar-conciliacao";
import { EsqueletoTela } from "../../esqueleto";
import { FalhaAoCarregar } from "../../falha-ao-carregar";
import { TelaDeAviso } from "@/app/tela-de-aviso";
import { DIRECOES, FILTROS, lerOrdem, ORDENS, type Coluna } from "./ordenar";
import { decisoesLigadas, situacaoDaLinha } from "./situacao";
import { aceitarValorNoBackend } from "./aceite-do-valor";
import { decidir, type ResultadoDaDecisao } from "./decidir";
import { aplicarDensidade, densidadeAtual, type Densidade } from "../../densidade";
import { IconeOrigem } from "../../icone-origem";
import { CartaoLancamento, type CartaoAberto } from "./cartao-lancamento";
import { Relatorio } from "./relatorio";
import { NovaVersao } from "./nova-versao";
import { LinhaDasRodadas } from "./linha-das-rodadas";
import { cabeNaLinha } from "./painel-da-comparacao";
import { EspiaDaLinha, JustificarEmLote, PainelDoExtrato } from "./pedacos";
import { useRascunhos } from "./rascunhos";
import { usePainelAtivo } from "./painel-ativo";
import { semMovimento } from "../aviso-de-rolagem";
import { competencia, proximoDaCompetencia, tituloDaCompetencia } from "../../fechamentos/fechamento";
import { Reveal } from "@/app/efeitos-do-app";
import { Cabecalho } from "../../cabecalho";
import { DiferencaDosSaldos, FaixaDoSaldo, SaldoDaFolha, temTextoDaDiferenca } from "../../saldo";
import { TelaCarregada } from "../../../../../transicao-de-tela";
import { AvisoDeContaInativa, useContaInativa, usePodeFechar } from "../../conta";
import { aprovarLote, decidirLinhas, justificarLinhas, rejeitarLote } from "../acoes";
import { AvisoDeTudoDecidido } from "./aviso-de-tudo-decidido";
import { chaveDaLinhaFocada, focarDescricaoDaLinha, passoDoAtalho } from "./atalhos-da-tabela";
import { montarRevisao } from "./revisao";
import { RevisaoDaConciliacao } from "./revisao-da-conciliacao";
import { AceitarEmLote } from "./aceitar-em-lote";
import {
  aceitarValorEmLote,
  LIMITE_DO_LOTE,
  linhasParaAceite,
  linhasParaVisto,
  marcarVistoEmLote,
  type ResultadoDoLoteSequencial,
  textoDoAceiteEmLote,
  textoDoVistoEmLote,
  textoDoLote,
} from "./acoes-em-lote";
import { DecisaoEmLote } from "../decisao-em-lote";
import { naFolga } from "@/lib/na-folga";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { anuncioDaSoma, SomaDasSelecionadas } from "./soma-das-selecionadas";
import { marcarPainelComOTopo, useTopoQueSome } from "./topo-que-some";
import {
  CabecalhoOrdenavel,
  ESPERA_PARA_FECHAR_MS,
  FECHAMENTO_NAO_CARREGOU,
  RotuloDaDescricao,
  SO_A_MAIS_RECENTE,
  textoDasMudancas,
  textoDoVazio,
} from "./cabecalho-e-textos";
import { Fechamento } from "./fechamento-da-comparacao";
import { LinhaDaTabela } from "./linha-da-tabela";
import { useAcoesDaTabela, useBlocosDaTabela, useLinhas } from "./usar-tabela";

const SEM_LINHAS: LinhaComparacao[] = [];
const SEM_SELECAO: ReadonlySet<string> = new Set();

export default function ConciliacaoPage() {
  // a barra do topo sai ao rolar para baixo: a tabela ganha a altura dela (topo-que-some.ts)
  useTopoQueSome();
  // aprovar ou rejeitar a justificativa é do admin e do gestor, como fechar o mês (backend #132)
  const podeAprovar = usePodeFechar();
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
  // o painel baixa junto com a conciliação, e não depois dela; a janela e o lote, com a tela já aberta, para o
  // primeiro clique não esperar. Uma falha aqui não diz nada: cada um tenta de novo quando aparece
  useEffect(() => {
    if (painel) void PainelDoExtrato.preparar().catch(() => undefined);
  }, [painel]);
  useEffect(() => {
    naFolga(() => void Promise.all([EspiaDaLinha.preparar(), JustificarEmLote.preparar()]).catch(() => undefined));
  }, []);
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
  // o Visto e o aceite em lote não têm rota própria: as chamadas individuais andam em sequência, com o progresso aqui
  const [loteSequencial, setLoteSequencial] = useState<string | null>(null);
  const loteEmCurso = useRef(false);
  // as linhas que a pessoa decidiu uma a uma enquanto um lote anda: ele as pula, em vez de gravar por cima
  const mexidas = useRef(new Set<string>());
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
  // fechar a aba no meio de um lote em sequência deixa o resto sem gravar
  useAvisoAoSair(
    Boolean(loteSequencial) || rascunhos.temTexto(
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

  // com o foco na tabela, setas e J/K andam entre as linhas à vista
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
    const resposta = await comATrava(() => decidirLinhas(conciliacao.id, aguardandoSelecionadas, acao, motivo));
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

  const linhasSelecionadas = chavesSelecionadas
    .map((chave) => porChave.get(chave))
    .filter((linha): linha is LinhaComparacao => linha !== undefined);
  const paraVisto = podeDecidir ? linhasParaVisto(linhasSelecionadas, rodadaDasLinhas) : [];
  const paraAceite = podeDecidir && real ? linhasParaAceite(linhasSelecionadas, linhas, true) : [];

  /** A decisão de uma linha só: o lote em curso a pula. Recusada, ou sem lote andando, a marca sai com a resposta. */
  async function daLinha<T extends { ok: boolean }>(linha: LinhaComparacao, acao: () => Promise<T>): Promise<T> {
    const chave = chaveDaLinha(linha);
    mexidas.current.add(chave);
    let gravou = false;
    try {
      const resposta = await acao();
      gravou = resposta.ok;
      return resposta;
    } finally {
      if (!gravou || !loteEmCurso.current) mexidas.current.delete(chave);
    }
  }

  /** Um lote por vez, e a faixa inteira espera: o Visto passaria por cima da justificativa que ainda está gravando. */
  async function comATrava<T>(acao: () => Promise<T>): Promise<T> {
    loteEmCurso.current = true;
    // "" é o lote de uma chamada só: trava os botões, sem progresso a dizer
    setLoteSequencial("");
    setAvisoDoLote(null);
    setErroDecisao(null);
    try {
      return await acao();
    } finally {
      loteEmCurso.current = false;
      mexidas.current.clear();
      setLoteSequencial(null);
    }
  }

  /** A faixa ficou, mas o botão usado desligou ou saiu dela: o foco que caiu no body volta à faixa, só para o teclado. */
  function focarFaixa() {
    const ativo = document.activeElement;
    if (tecladoEm.current >= ponteiroEm.current && (ativo === document.body || ativo === null)) botaoLimpar.current?.focus();
  }

  async function rodarLote(
    linhasDoLote: LinhaComparacao[],
    rotulo: string,
    texto: (resultado: ResultadoDoLoteSequencial) => string,
    rodar: (andamento: Pick<Parameters<typeof marcarVistoEmLote>[0], "mudou" | "onProgresso">) => Promise<ResultadoDoLoteSequencial>,
  ) {
    if (loteEmCurso.current || linhasDoLote.length === 0 || linhasDoLote.length > LIMITE_DO_LOTE) return;
    const resultado = await comATrava(() =>
      rodar({
        mudou: (linha) => mexidas.current.has(chaveDaLinha(linha)),
        onProgresso: (feita, total) => setLoteSequencial(`${rotulo}: ${feita} de ${total}`),
      }),
    );
    if (resultado.status === 401) router.push("/login");
    // parou no meio: as que faltaram continuam selecionadas, para tentar de novo
    if (resultado.feitas > 0 && resultado.faltaram === 0) esvaziarSelecao(true);
    if (resultado.feitas > 0 || resultado.status === 404 || resultado.status === 409) recarregar();
    flushSync(() => setAvisoDoLote(texto(resultado)));
    focarFaixa();
  }

  const marcarVistoSelecionadas = () =>
    rodarLote(paraVisto, "Marcando Visto", textoDoVistoEmLote, (andamento) =>
      marcarVistoEmLote({ conciliacao, real, linhas: paraVisto, ...andamento }),
    );

  const aceitarValorSelecionadas = () =>
    rodarLote(paraAceite, "Aceitando o valor do banco", textoDoAceiteEmLote, (andamento) =>
      aceitarValorEmLote({ extratoBancoId: conciliacao.id, linhas: paraAceite, todas: linhas, ...andamento }),
    );

  async function justificarSelecionadas(texto: string): Promise<string | null> {
    const resposta = await comATrava(() => justificarLinhas(conciliacao.id, paraJustificar.map(chaveDaLinha), texto));
    if (resposta.ok) {
      esvaziarSelecao(true);
      recarregar();
      setAvisoDoLote(textoDoLote(resposta.dados.processadas, resposta.dados.porMotivo));
      return null;
    }
    if ("indisponivel" in resposta) {
      // o formulário some junto com o botão: o texto fica no aviso do lote, uma vez. O foco estava nele (ou já
      // caiu no body, com o campo desligado no envio): vai ao "Limpar seleção", que fica
      flushSync(() => {
        setLoteIndisponivel(true);
        setAvisoDoLote(resposta.erro);
      });
      focarFaixa();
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
    if (!linha || !loteId) return null;
    setAvisoDoLote(null);
    setErroDecisao(null);
    let resposta: Awaited<ReturnType<typeof aprovarLote>>;
    try {
      resposta = await daLinha(linha, () =>
        acao === "aprovar"
          ? aprovarLote(conciliacao.id, loteId)
          : rejeitarLote(conciliacao.id, loteId, motivo || undefined),
      );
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
      resposta = await daLinha(linha, () => aceitarValorNoBackend(conciliacao.id, linha, conciliacao.linhas, observacao));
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
      resposta = await daLinha(linha, () => decidir({ conciliacao, real, linha, tipo, texto }));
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
        <Reveal className="tabela-ferramentas comparacao-bloco">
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
          <p className="tabela-progresso">Com o foco na tabela, setas ou J e K andam entre as linhas. Enter abre a linha.</p>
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
              <JustificarEmLote
                quantidade={paraJustificar.length}
                jaJustificadas={jaJustificadas}
                desligado={loteSequencial !== null}
                onJustificar={justificarSelecionadas}
              />
            )}
            {paraVisto.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={loteSequencial !== null || paraVisto.length > LIMITE_DO_LOTE}
                onClick={() => void marcarVistoSelecionadas()}
              >
                {paraVisto.length === 1 ? "Marcar Visto na selecionada" : `Marcar Visto nas ${paraVisto.length.toLocaleString("pt-BR")} selecionadas`}
              </button>
            )}
            {paraAceite.length > 0 && (
              <AceitarEmLote
                linhas={paraAceite}
                todas={linhas}
                desligado={loteSequencial !== null}
                onAceitar={() => void aceitarValorSelecionadas()}
              />
            )}
            {loteSequencial && <span className="tabela-progresso">{loteSequencial}</span>}
            {(paraVisto.length > LIMITE_DO_LOTE || paraAceite.length > LIMITE_DO_LOTE) && (
              <span className="tabela-progresso">O lote vai até 500 linhas.</span>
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
                desligado={loteSequencial !== null}
                objeto={{ um: "justificativa selecionada", varios: "justificativas selecionadas" }}
                onDecidir={decidirSelecionadas}
              />
            )}
            <button
              ref={botaoLimpar}
              type="button"
              className="btn btn-secondary"
              disabled={loteSequencial !== null}
              onClick={() => esvaziarSelecao()}
            >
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

        <Reveal>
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
                  <th colSpan={3} scope="colgroup" className="folha-banco folha-titulo" aria-label="Extrato do banco" aria-describedby={conciliacao.saldo ? "saldo-inicial-do-banco" : undefined}>
                    <span className="folha-titulo-conteudo">
                      <IconeOrigem origem="banco" />
                      <span className="folha-nome">Extrato do banco</span>
                      {/* o nome é só "Extrato do banco"; o saldo inicial chega ao leitor de tela como descrição */}
                      <SaldoDaFolha saldo={conciliacao.saldo} momento="inicial" id="saldo-inicial-do-banco" />
                    </span>
                  </th>
                  <td className="folha-fora" aria-hidden="true" />
                  <th colSpan={3} scope="colgroup" className="folha-sistema folha-titulo" aria-label="Extrato do sistema" aria-describedby={conciliacao.saldoSistema ? "saldo-inicial-do-sistema" : undefined}>
                    <span className="folha-titulo-conteudo">
                      <IconeOrigem origem="sistema" />
                      <span className="folha-nome">Extrato do sistema</span>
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
                    <th className="th-conferir" data-tutorial="conferida" title="Marque as divergências que você já olhou. As conciliadas não precisam.">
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

