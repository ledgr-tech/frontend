import { Fragment } from "react";
import Image from "next/image";
import Link from "@/lib/link-do-app";
import { redirecionarNoApp } from "@/lib/rotas-servidor";
import { ArrowLeftRight, ArrowRight, CalendarCheck, Files, History, type LucideIcon } from "lucide-react";
import { extratosDasExecucoes, type Execucao } from "@/lib/adaptadores";
import { caminhoDaConciliacao, caminhoDoFechamento, EXTRATOS_COM_PROBLEMA } from "@/lib/caminhos";
import { execucoesVigentes } from "@/lib/rodadas";
import { formatarMoeda, type Conciliacao } from "@/lib/mock-data";
import { carregarRoteiro, carregarVisaoGeral, type VisaoGeral } from "../conciliacoes/acoes";
import { passosDoRoteiro, roteiroVisivel, type DadosDoRoteiro, type PassoDoRoteiro } from "./roteiro";
import { AcaoDoPasso, ContagemDosPassos, EnquantoPergunta, EtiquetaDoPasso, LadoDaTolerancia } from "./primeiros-passos";
import {
  formatarDataHora,
  formatarInteiro,
  formatarMoedaCurta,
  formatarPercentual,
  plural,
  resumir,
} from "../dashboard/resumo";
import { Reveal } from "@/app/efeitos-do-app";
import { matchNaTela, porConciliacao } from "../historico/execucoes";
import { GraficoDeMatch } from "../historico/grafico";
import { IconeOrigem } from "../icone-origem";
import { pendenciasDoMes } from "./pendencias";
import { TelaCarregada } from "../../../../transicao-de-tela";
import { Cabecalho } from "../cabecalho";
import { FalhaAoCarregar } from "../falha-ao-carregar";
import type { SaldoDoExtrato } from "@/lib/adaptadores";
import { carregarConexoesMcp, type ConexaoMcp } from "../conexoes-mcp/acoes";
import { tituloDaCompetencia } from "../fechamentos/fechamento";
import { NomeDoArquivo } from "../nome-do-arquivo";
import { data } from "../saldo";
import { CartaoDeConexao } from "./cartao-de-conexao";
import { BoasVindas } from "./boas-vindas";
import { emailDaSessao } from "@/lib/backend";
import { ehContaDeDemonstracao } from "@/lib/demo";

/**
 * A home do app: onde o mês está, os atalhos para as outras telas (cada um com o
 * estado dela), o que pede decisão, para onde a taxa de match vai e o que
 * aconteceu por último, em blocos (modelo D do canvas de 29/10). É composta com
 * as peças que as outras telas já têm, e só com dado real: um bloco sem dado não
 * aparece. Sem execução, os mesmos blocos vazios dizem o que fazer para enchê-los, e no primeiro mês
 * o passo de agora aparece no bloco onde ele acontece (modelo G do artefato de 30/10).
 */

/** Quantas conciliações a atividade recente mostra; o resto fica no histórico. */
const NA_ATIVIDADE = 5;

export default async function VisaoGeralPage() {
  const [resposta, roteiro, conexoes, email] = await Promise.all([
    carregarVisaoGeral(),
    carregarRoteiro(),
    // 403 para o analista e 404 com a conexão desligada no backend: em ambos, sem o bloco
    carregarConexoesMcp(),
    emailDaSessao().catch(() => null),
  ]);
  if (!resposta.ok && resposta.status === 401) await redirecionarNoApp("/login");

  const recente = resposta.ok ? resposta.dados.recente : null;
  // o roteiro de primeiros passos (spec 2026-10-15-primeiro-uso, parte 4): só no primeiro mês
  const roteiroAtivo = roteiro && roteiroVisivel(roteiro) ? roteiro : null;
  const passos = roteiroAtivo && passosDoRoteiro(roteiroAtivo);

  return (
    <TelaCarregada>
      <BoasVindas demonstracao={ehContaDeDemonstracao(email)} />
      <Cabecalho
        titulo="Visão geral"
        contexto={[recente && `competência ${recente.conciliacao.mes.toLowerCase()}`]}
        acoes={<ContagemDosPassos passos={passos} />}
      />

      {!resposta.ok ? (
        <FalhaAoCarregar oQue="a visão geral" status={resposta.status} voltar={null} />
      ) : recente === null ? (
        <ContaNova roteiro={roteiroAtivo} passos={passos} />
      ) : (
        <Conteudo
          visao={resposta.dados}
          execucao={recente.execucao}
          conciliacao={recente.conciliacao}
          conexoes={conexoes.ok ? conexoes.dados : null}
          roteiro={roteiroAtivo}
          passos={passos}
        />
      )}
    </TelaCarregada>
  );
}

function Conteudo({
  visao,
  execucao,
  conciliacao,
  conexoes,
  roteiro,
  passos,
}: {
  visao: VisaoGeral;
  execucao: Execucao;
  conciliacao: Conciliacao;
  /** Null esconde o bloco: analista, ou a conexão desligada no backend. */
  conexoes: { itens: ConexaoMcp[]; endereco: string | null } | null;
  /** Null fora do primeiro mês: nenhum bloco fala de passo. */
  roteiro: DadosDoRoteiro | null;
  passos: PassoDoRoteiro[] | null;
}) {
  // o mês em foco inteiro; null quando as linhas dele não vieram inteiras, e os blocos que somam o mês
  // dizem isso em vez de mostrar um total pela metade. As aprovações também: sem o mês inteiro, a soma
  // delas sairia pela metade, então o bloco some e o passo de aprovar fica em Fechamentos
  const doMes = visao.mes?.conciliacoes ?? null;
  const resumo = doMes && resumir(doMes);
  const aguardando = doMes?.reduce((soma, item) => soma + (item.aguardandoAprovacao ?? 0), 0) ?? 0;

  const menores = [
    // undefined é o backend sem saldo (antes da #118): a tela não fala de saldo
    conciliacao.saldo !== undefined && (
      <BlocoDoSaldo key="saldo" saldo={conciliacao.saldo} arquivo={execucao.arquivoBanco} />
    ),
    aguardando > 0 && <BlocoDeAprovacao key="aprovacao" quantidade={aguardando} />,
  ].filter(Boolean);
  // a coluna ao lado do mês é a conexão; sem ela, os dois blocos menores sobem para lá (um só
  // deixaria a coluna quase vazia, então fica na fileira de baixo)
  // a tolerância nunca confirmada pergunta nessa coluna, no lugar da conexão, até alguém responder;
  // enquanto ela está lá, os menores que subiriam ficam embaixo (EnquantoPergunta)
  const perguntaTolerancia = roteiro !== null && !roteiro.toleranciaRevisada;
  const sobem = !conexoes && menores.length === 2;
  const lado = conexoes ? <CartaoDeConexao itens={conexoes.itens} endereco={conexoes.endereco} /> : sobem ? menores : null;

  return (
    <div className="vg-corpo">
      <Reveal className="vg-blocos-topo">
        <EstadoDoMes
          execucao={execucao}
          resumo={resumo}
          mes={conciliacao.mes}
          outrosAbertos={visao.outrosMesesAbertos}
          passos={passos}
        />
        {perguntaTolerancia ? (
          <LadoDaTolerancia passos={passos} regras={roteiro.regras}>
            {lado}
          </LadoDaTolerancia>
        ) : (
          lado && <div className="vg-blocos-lado">{lado}</div>
        )}
      </Reveal>

      <Reveal className="vg-blocos-meio">
        {!sobem ? menores : perguntaTolerancia && <EnquantoPergunta passos={passos}>{menores}</EnquantoPergunta>}
        {doMes && (
          <PedeAtencao
            conciliacoes={doMes}
            arquivos={visao.arquivosComLinhasNaoLidas}
            leituraIncompleta={visao.leituraIncompleta}
            passos={passos}
          />
        )}
      </Reveal>

      <Reveal className="vg-blocos-par">
        <section className="vg-bloco vg-tendencia" aria-label="Tendência da taxa de conciliação automática">
          {/* só a rodada que vale: a refeita e a anterior pareceriam uma queda que não houve */}
          <GraficoDeMatch execucoes={execucoesVigentes(visao.execucoes)} />
        </section>
        <Atalhos
          visao={visao}
          execucao={execucao}
          conciliacao={conciliacao}
          divergentes={resumo && resumo.divergentes}
          mesFechado={visao.mes?.fechado ?? false}
        />
      </Reveal>

      <Reveal>
        <AtividadeRecente execucoes={visao.execucoes} total={visao.total} />
      </Reveal>
    </div>
  );
}

function EstadoDoMes({
  execucao,
  resumo,
  mes,
  outrosAbertos,
  passos,
}: {
  execucao: Execucao;
  /** Null sem as linhas inteiras do mês. */
  resumo: ReturnType<typeof resumir> | null;
  mes: string;
  outrosAbertos?: string[];
  passos: PassoDoRoteiro[] | null;
}) {
  return (
    <section className="vg-bloco vg-estado" aria-labelledby="vg-estado-titulo" data-tutorial="estado-do-mes">
      {resumo && (
        <div
          className="vg-anel"
          role="progressbar"
          aria-label="Lançamentos conciliados"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(resumo.taxaMatch)}
          aria-valuetext={`${formatarPercentual(resumo.taxaMatch)} conciliado`}
          style={{ "--feito": `${resumo.taxaMatch}%` } as React.CSSProperties}
        >
          <span className="vg-anel-centro" aria-hidden="true">
            {/* para baixo: 99,6% não vira "100%" com lançamento em aberto */}
            <span className="vg-anel-numero">{`${Math.floor(resumo.taxaMatch)}%`}</span>
            conciliado
          </span>
        </div>
      )}
      <div className="vg-estado-corpo">
        <EtiquetaDoPasso passos={passos} id="fechar" />
        <span className="vg-bloco-rotulo">{mes.replace("/", " de ")}</span>
        {resumo ? (
          <>
            <h2 id="vg-estado-titulo" className="vg-estado-titulo">
              {`${formatarInteiro(resumo.batidos)} de ${plural(resumo.processados, "lançamento conciliado", "lançamentos conciliados")}`}
            </h2>
            {resumo.valorDivergente > 0 ? (
              <span className="vg-estado-aberto">{`${formatarMoedaCurta(resumo.valorDivergente)} em aberto`}</span>
            ) : (
              <span className="vg-estado-aberto" data-zerado="true">
                Nenhum valor em aberto
              </span>
            )}
          </>
        ) : (
          <>
            <h2 id="vg-estado-titulo" className="vg-estado-titulo">
              Confira o mês nas conciliações
            </h2>
            <span className="vg-nota">
              A visão geral não conseguiu ler todas as linhas deste mês e, para não mostrar um total pela metade, não
              soma os números aqui.
            </span>
          </>
        )}
        <span className="vg-nota">
          {`Última conciliação em ${formatarDataHora(execucao.executadaEm)} · ${execucao.arquivoBanco} × ${execucao.arquivoSistema}`}
        </span>
        {outrosAbertos && <OutrosMesesAbertos meses={outrosAbertos} ano={mes.slice(-4)} />}
        <Link
          href={caminhoDaConciliacao(execucao.extratoBancoId, execucao.extratoSistemaId)}
          className="btn btn-secondary"
        >
          Ver a conciliação
        </Link>
        <AcaoDoPasso passos={passos} id="fechar" />
      </div>
    </section>
  );
}

/** "Setembro também está aberto": o mês esquecido não some da tela quando o seguinte começa (#714). */
function OutrosMesesAbertos({ meses, ano }: { meses: string[]; ano: string }) {
  if (meses.length === 0) return null;
  const citados = meses.slice(0, 3);
  const resto = meses.length - citados.length;
  // o ano só some quando todos são do ano do mês em foco, escrito logo acima: em "Agosto e dezembro de 2025" o
  // agosto também pareceria de 2025
  const semAno = citados.every((mes) => mes.startsWith(ano));
  const itens = [
    ...citados.map((mes, indice) => {
      const titulo = tituloDaCompetencia(mes);
      const nome = semAno ? titulo.replace(` de ${ano}`, "") : titulo;
      return { href: caminhoDoFechamento(mes), rotulo: indice === 0 ? nome : nome.toLowerCase() };
    }),
    ...(resto > 0 ? [{ href: "/fechamentos", rotulo: `mais ${plural(resto, "mês", "meses")}` }] : []),
  ];
  return (
    <span className="vg-nota">
      {itens.map(({ href, rotulo }, indice) => (
        <Fragment key={href}>
          {indice > 0 && (indice === itens.length - 1 ? " e " : ", ")}
          <Link href={href} className="fech-link">{rotulo}</Link>
        </Fragment>
      ))}
      {meses.length === 1 ? " também está aberto." : " também estão abertos."}
    </span>
  );
}

function BlocoDoSaldo({ saldo, arquivo }: { saldo: SaldoDoExtrato | null; arquivo: string }) {
  return (
    <section className="vg-bloco vg-saldo" aria-labelledby="vg-saldo-titulo">
      <h2 id="vg-saldo-titulo" className="vg-bloco-rotulo">
        Saldo do banco
      </h2>
      {saldo === null ? (
        <div className="vg-saldo-vazio">
          <Image src="/mascotes/mascote-lupa.png" alt="" width={977} height={1122} sizes="96px" />
          <p className="vg-saldo-vazio-titulo">Este extrato veio sem o saldo.</p>
          <p className="vg-nota">
            {/\.ofx$/i.test(arquivo)
              ? `O banco não informou o saldo em ${arquivo}. Ele aparece aqui quando o arquivo trouxer.`
              : `Não há saldo em ${arquivo}. Para ver aqui, envie o próximo em OFX ou em CSV com a coluna “saldo”.`}
          </p>
          <p className="vg-nota">A conciliação funciona igual sem ele.</p>
        </div>
      ) : (
        <>
          <span className="vg-bloco-numero vg-saldo-numero">{formatarMoeda(saldo.final)}</span>
          {/* sem o inicial (linhas não lidas) a variação não sai: o front não calcula o que o backend não deu */}
          {saldo.inicial !== null && (
            <span
              className="vg-saldo-variacao"
              data-tom={saldo.final < saldo.inicial ? "queda" : saldo.final > saldo.inicial ? "alta" : "igual"}
            >
              {saldo.final === saldo.inicial
                ? "Sem movimento no extrato"
                : `${saldo.final < saldo.inicial ? "−" : "+"} ${formatarMoeda(Math.abs(saldo.final - saldo.inicial))} de movimento no extrato`}
            </span>
          )}
          {saldo.inicial === null ? (
            <dl className="vg-saldo-dados">
              <div>
                <dt>Saldo inicial</dt>
                <dd>depende das linhas não lidas</dd>
              </div>
            </dl>
          ) : (
            <BarrasDoSaldo inicial={saldo.inicial} final={saldo.final} />
          )}
          {/* o do extrato mais recente: com duas contas no mês, cada uma tem o seu */}
          <span className="vg-nota">{`Em ${data(saldo.data)} · ${arquivo}`}</span>
        </>
      )}
    </section>
  );
}

/**
 * O inicial e o final lado a lado, cada barra do tamanho do saldo (o maior enche a linha): a queda ou a
 * alta do mês se vê antes de se ler, e o cartão usa a altura que o vizinho dá. Saldo negativo fica em
 * vermelho, com a barra pelo valor absoluto.
 */
function BarrasDoSaldo({ inicial, final }: { inicial: number; final: number }) {
  const maior = Math.max(Math.abs(inicial), Math.abs(final)) || 1;
  const parte = (valor: number) => `${Math.max(2, (Math.abs(valor) / maior) * 100)}%`;
  const linhas = [
    { rotulo: "Saldo inicial", valor: inicial, tom: "neutro" },
    { rotulo: "Saldo final", valor: final, tom: final < inicial ? "queda" : "alta" },
  ];
  return (
    <dl className="vg-saldo-barras">
      {linhas.map((linha) => (
        // a barra é o ::after da linha (um dl só aceita dt e dd), com a largura em --parte
        <div key={linha.rotulo} data-tom={linha.tom} style={{ "--parte": parte(linha.valor) } as React.CSSProperties}>
          <dt>{linha.rotulo}</dt>
          <dd data-negativo={linha.valor < 0 || undefined}>{formatarMoeda(linha.valor)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Só chega alguma com `APROVACAO_JUSTIFICATIVAS_HABILITADA` ligado no backend; aprovar fica em Fechamentos. */
function BlocoDeAprovacao({ quantidade }: { quantidade: number }) {
  return (
    // o mesmo desenho do saldo ao lado: o número grande em cima, o caminho no pé, sem vão no meio
    <Link href="/fechamentos" className="vg-bloco vg-bloco-link vg-aprovacao">
      <span className="vg-bloco-rotulo">Aguardam aprovação</span>
      <span className="vg-bloco-numero vg-saldo-numero" data-tom="atencao">
        {formatarInteiro(quantidade)}
      </span>
      <span className="vg-nota">
        {`${plural(quantidade, "justificativa", "justificativas")} esperando o admin ou o gestor. O mês só fecha depois.`}
      </span>
      <span className="vg-aprovacao-pe">
        Aprovar em Fechamentos <ArrowRight size={16} aria-hidden="true" />
      </span>
    </Link>
  );
}

/**
 * O hub: um cartão por tela, cada um com o estado dela, para a pessoa chegar a
 * qualquer lugar do app pela home. Tudo sai do que a visão geral já carregou —
 * nenhuma chamada a mais ao backend.
 */
function Atalhos({
  visao,
  execucao,
  conciliacao,
  divergentes,
  mesFechado,
}: {
  visao: VisaoGeral;
  execucao: Execucao;
  conciliacao: Conciliacao;
  /** As do mês em foco inteiro, não só da última conciliação; null sem as linhas inteiras dele. */
  divergentes: number | null;
  mesFechado: boolean;
}) {
  const arquivos = extratosDasExecucoes(visao.execucoes);
  const doBanco = arquivos.filter((arquivo) => arquivo.origem === "banco").length;
  // uma versão nova do extrato do sistema é outra rodada da mesma conciliação
  const pares = execucoesVigentes(visao.execucoes).length;
  const naoLidas = visao.arquivosComLinhasNaoLidas.reduce((soma, arquivo) => soma + arquivo.linhas, 0);
  // sem /fechamentos o mês pode já estar fechado: nem "fechado" nem "pronto" (#457)
  const semFechamentos = visao.fechamentosIndisponiveis === true;
  const pronto = !semFechamentos && !visao.leituraIncompleta && divergentes === 0 && naoLidas === 0;

  return (
    <nav className="vg-bloco" aria-labelledby="vg-atalhos-titulo" data-tutorial="atalhos">
      <h2 id="vg-atalhos-titulo" className="vg-bloco-rotulo">
        Atalhos
      </h2>
      <ul className="vg-atalhos">
        <Atalho href="/extratos" icone={Files} nome="Extratos" numero={plural(arquivos.length, "arquivo", "arquivos")}>
          <span className="vg-atalho-detalhe">
            {`${formatarInteiro(doBanco)} do banco · ${formatarInteiro(arquivos.length - doBanco)} do sistema`}
          </span>
          {/* os dois arquivos da conciliação mais recente */}
          <span className="vg-atalho-arquivos">
            {arquivos.slice(0, 2).map((arquivo) => (
              <span key={arquivo.id} className="vg-atalho-arquivo">
                <IconeOrigem origem={arquivo.origem} tamanho={14} />
                <NomeDoArquivo nome={arquivo.nome} />
              </span>
            ))}
          </span>
          {naoLidas > 0 && (
            <span className="vg-atalho-aviso">
              <span className="vg-ponto vg-ponto-atencao" aria-hidden="true" />
              {plural(naoLidas, "linha não lida", "linhas não lidas")}
            </span>
          )}
        </Atalho>

        <Atalho
          href="/dashboard"
          icone={ArrowLeftRight}
          nome="Conciliações"
          numero={plural(pares, "conciliação", "conciliações")}
        >
          <span className="vg-atalho-detalhe">{`Última em ${formatarDataHora(execucao.executadaEm)}`}</span>
        </Atalho>

        <Atalho
          href="/fechamentos"
          icone={CalendarCheck}
          nome="Fechamentos"
          numero={conciliacao.mes.replace("/", " de ")}
        >
          {/* o mês em foco inteiro, como Fechamentos o fecharia */}
          <span className="vg-atalho-aviso">
            <span className={`vg-ponto vg-ponto-${!semFechamentos && (mesFechado || pronto) ? "ok" : "atencao"}`} aria-hidden="true" />
            {semFechamentos
              ? "Não deu para saber se o mês está fechado"
              : mesFechado
              ? "Mês fechado"
              : visao.leituraIncompleta
                ? "Leitura não conferida"
              : divergentes === null
                ? "Confira as conciliações do mês"
                : pronto
                  ? "Pronto para fechar"
                  : divergentes > 0
                    ? `${plural(divergentes, "pendência", "pendências")} no mês`
                    : "Linhas não lidas na última conciliação"}
          </span>
        </Atalho>

        <Atalho
          href="/historico"
          icone={History}
          nome="Histórico"
          numero={plural(visao.total, "execução", "execuções")}
        >
          {execucao.lancamentos > 0 && (
            <span className="vg-atalho-detalhe">{`${matchNaTela(execucao)} conciliado automaticamente na última`}</span>
          )}
        </Atalho>
      </ul>
    </nav>
  );
}

function Atalho({
  href,
  icone: Icone,
  nome,
  numero,
  children,
}: {
  href: string;
  icone: LucideIcon;
  nome: string;
  numero: string;
  children: React.ReactNode;
}) {
  return (
    <li>
      <Link href={href} className="vg-atalho">
        <span className="vg-atalho-topo">
          <Icone size={16} aria-hidden="true" />
          {nome}
          <ArrowRight size={16} aria-hidden="true" className="vg-atalho-ir" />
        </span>
        <span className="vg-atalho-numero">{numero}</span>
        {children}
      </Link>
    </li>
  );
}

function PedeAtencao({
  conciliacoes,
  arquivos,
  leituraIncompleta,
  passos,
}: {
  /** As conciliações do mês em foco. */
  conciliacoes: Conciliacao[];
  arquivos: VisaoGeral["arquivosComLinhasNaoLidas"];
  leituraIncompleta?: true;
  passos: PassoDoRoteiro[] | null;
}) {
  const grupos = pendenciasDoMes(conciliacoes);

  return (
    <section className="vg-bloco vg-atencao">
      <EtiquetaDoPasso passos={passos} id="divergencias" />
      <h2 id="vg-atencao-titulo" className="vg-bloco-rotulo">
        Pendências
      </h2>
      {grupos.length === 0 && arquivos.length === 0 && !leituraIncompleta ? (
        <div className="vg-tudo-certo">
          <Image
            src="/mascotes/mao-joinha.webp"
            alt=""
            width={1254}
            height={1254}
            sizes="72px"
            style={{ width: 72, height: "auto", flex: "none" }}
          />
          <p style={{ margin: 0 }}>
            Nenhuma pendência agora.
            <span className="vg-nota">Nenhuma divergência do mês espera decisão.</span>
          </p>
        </div>
      ) : (
        <ul className="vg-lista" aria-labelledby="vg-atencao-titulo">
          {grupos.map((grupo) => (
            <li key={grupo.rotulo}>
              <Link href={grupo.href} className="vg-item">
                <span className={`vg-ponto vg-ponto-${grupo.tom}`} aria-hidden="true" />
                <span className="vg-item-corpo">
                  <span className="vg-item-titulo">{grupo.rotulo}</span>
                  <span className="vg-item-detalhe">
                    {/* data trocada com o mesmo valor não deixa dinheiro em aberto: "R$ 0" confundiria */}
                    {grupo.valor > 0
                      ? `${plural(grupo.quantidade, "lançamento", "lançamentos")} · ${formatarMoedaCurta(grupo.valor)}`
                      : plural(grupo.quantidade, "lançamento", "lançamentos")}
                  </span>
                </span>
                <span className="vg-item-acao">Revisar</span>
              </Link>
            </li>
          ))}
          {/* o que o parser não leu nem entrou na conciliação: o número acima está incompleto */}
          {/* dois arquivos podem ter o mesmo nome: a posição separa as chaves */}
          {arquivos.map((arquivo, posicao) => (
            <li key={`${posicao}-${arquivo.nome}`}>
              <Link href={EXTRATOS_COM_PROBLEMA} className="vg-item">
                <span className="vg-ponto vg-ponto-atencao" aria-hidden="true" />
                <span className="vg-item-corpo">
                  <span className="vg-item-titulo">Linhas não lidas</span>
                  <span className="vg-item-detalhe">
                    {`${plural(arquivo.linhas, "linha", "linhas")} em ${arquivo.nome}`}
                  </span>
                </span>
                <span className="vg-item-acao">Ver extratos</span>
              </Link>
            </li>
          ))}
          {/* um GET /extratos/{id} falhou: pode haver linhas não lidas que a lista acima não mostra */}
          {leituraIncompleta && (
            <li>
              <Link href="/extratos" className="vg-item">
                <span className="vg-ponto vg-ponto-atencao" aria-hidden="true" />
                <span className="vg-item-corpo">
                  <span className="vg-item-titulo">Leitura não conferida</span>
                  <span className="vg-item-detalhe">Não deu para conferir as linhas lidas de um arquivo do mês</span>
                </span>
                <span className="vg-item-acao">Ver extratos</span>
              </Link>
            </li>
          )}
        </ul>
      )}
      <AcaoDoPasso passos={passos} id="divergencias" />
    </section>
  );
}

/**
 * As conciliações mais recentes, uma linha por extrato do banco com a rodada que vale, como no
 * histórico: a rodada anterior e a refeita não aparecem soltas, e o "Ver" abre a que vale.
 */
function AtividadeRecente({ execucoes, total }: { execucoes: Execucao[]; total: number }) {
  const conciliacoes = porConciliacao(execucoes);
  const recentes = conciliacoes.slice(0, NA_ATIVIDADE);

  return (
    <section className="vg-bloco">
      <div className="vg-secao-topo">
        <h2 id="vg-atividade-titulo" className="vg-bloco-rotulo">
          Atividade recente
        </h2>
        <Link href="/historico" className="btn btn-secondary">
          Ver histórico
        </Link>
      </div>
      {/* no celular, cartões (M-05): a tabela de 680px rolava de lado sem nenhum sinal de que havia mais */}
      <div className="dash-tabela-rolagem tabela-cartoes">
        <table className="table" role="table" aria-labelledby="vg-atividade-titulo">
          <thead>
            <tr role="row">
              <th role="columnheader" style={{ width: 160 }}>Executada em</th>
              <th role="columnheader">Arquivos</th>
              <th role="columnheader" style={{ width: 120, textAlign: "right" }}>Lançamentos</th>
              <th role="columnheader" style={{ width: 100, textAlign: "right" }}>Conciliação automática</th>
              <th role="columnheader" style={{ width: 90 }}>
                <span className="sr-only">Abrir</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {recentes.map(({ extratoBancoId, arquivoBanco, rodadas, principal: { execucao, rodada } }) => (
              <tr key={extratoBancoId} role="row">
                <td role="cell" data-rotulo="Executada em" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {formatarDataHora(execucao.executadaEm)}
                </td>
                <td role="cell" data-destaque="true" style={{ overflowWrap: "anywhere" }}>
                  {`${arquivoBanco} × ${execucao.arquivoSistema}`}
                  {rodadas > 1 && <span className="vg-rodada">{` · rodada ${rodada}`}</span>}
                </td>
                <td role="cell" data-rotulo="Lançamentos" style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                  {formatarInteiro(execucao.lancamentos)}
                </td>
                <td role="cell" data-rotulo="Conciliação automática" className="dash-valor-celula">{matchNaTela(execucao)}</td>
                <td role="cell" style={{ textAlign: "right" }}>
                  <Link href={caminhoDaConciliacao(extratoBancoId)} className="btn btn-secondary" style={{ whiteSpace: "nowrap" }}>
                    Ver{" "}<span className="sr-only">{arquivoBanco}</span>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(conciliacoes.length > recentes.length || total > execucoes.length) && (
        <p className="vg-nota" style={{ margin: "12px 0 0" }}>
          {`As ${formatarInteiro(recentes.length)} conciliações mais recentes. As outras estão no histórico.`}
        </p>
      )}
    </section>
  );
}

/**
 * A Visão geral sem nenhuma conciliação: os mesmos blocos de quando há dado, vazios, cada um dizendo
 * o que fazer para enchê-lo. O estado do mês pede os extratos; a coluna ao lado pergunta a tolerância
 * enquanto ela nunca foi confirmada.
 */
function ContaNova({ roteiro, passos }: { roteiro: DadosDoRoteiro | null; passos: PassoDoRoteiro[] | null }) {
  const enviouBanco = roteiro?.temExtratoDoBanco ?? false;

  return (
    <div className="vg-corpo">
      <Reveal className="vg-blocos-topo">
        <section className="vg-bloco vg-estado" aria-labelledby="vg-estado-titulo" data-tutorial="estado-do-mes">
          {/* sem conciliação, o anel não tem o que medir: no lugar dele, o mascote das telas vazias (#388) */}
          <Image
            src="/mascotes/mascote-espiando-mesa.webp"
            alt=""
            width={1000}
            height={1000}
            sizes="200px"
            style={{ flex: "none", width: 200, height: "auto", display: "block" }}
          />
          <div className="vg-estado-corpo">
            <EtiquetaDoPasso passos={passos} id={enviouBanco ? "conciliar" : "banco"} />
            <h2 id="vg-estado-titulo" className="vg-estado-titulo">
              {enviouBanco ? "Falta o extrato do sistema" : "Nenhuma conciliação ainda"}
            </h2>
            <span className="vg-nota">
              {enviouBanco
                ? "O extrato do banco chegou. Agora o CSV do seu sistema de gestão: o Ledgr compara os dois e mostra aqui o quanto foi conciliado."
                : "Envie o extrato do banco e o extrato do sistema: o Ledgr compara os dois e mostra aqui o quanto foi conciliado e o que ficou em aberto."}
            </span>
            <Link href="/conciliacoes/nova" className="btn btn-primary">
              Nova conciliação
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </section>
        {roteiro && !roteiro.toleranciaRevisada && <LadoDaTolerancia passos={passos} regras={roteiro.regras} />}
      </Reveal>

      <Reveal className="vg-blocos-par">
        <section className="vg-bloco vg-atencao">
          <h2 className="vg-bloco-rotulo">Pendências</h2>
          <div className="vg-vazio">
            <Image src="/mascotes/mascote-checklist.webp" alt="" width={1000} height={1000} sizes="128px" className="vg-vazio-mascote" />
            <div className="vg-vazio-corpo">
              <h3 className="pp-bloco-titulo">Nada pendente por enquanto</h3>
              <p className="vg-nota">
                Lançamentos não conciliados e justificativas esperando aprovação aparecem aqui depois da primeira conciliação.
              </p>
            </div>
          </div>
        </section>
        <nav className="vg-bloco" aria-labelledby="vg-atalhos-titulo" data-tutorial="atalhos">
          <h2 id="vg-atalhos-titulo" className="vg-bloco-rotulo">
            Atalhos
          </h2>
          <ul className="vg-atalhos">
            <Atalho href="/extratos" icone={Files} nome="Extratos" numero={enviouBanco ? "Só o do banco" : "Nenhum arquivo"}>
              <span className="vg-atalho-detalhe">OFX ou CSV do banco, CSV do sistema</span>
            </Atalho>
            <Atalho href="/dashboard" icone={ArrowLeftRight} nome="Conciliações" numero="Nenhuma">
              <span className="vg-atalho-detalhe">A primeira aparece aqui</span>
            </Atalho>
            <Atalho href="/fechamentos" icone={CalendarCheck} nome="Fechamentos" numero="Nenhum mês">
              <span className="vg-atalho-detalhe">Fecha depois de resolver as divergências</span>
            </Atalho>
            <Atalho href="/historico" icone={History} nome="Histórico" numero="Nada ainda">
              <span className="vg-atalho-detalhe">Cada conciliação fica guardada</span>
            </Atalho>
          </ul>
        </nav>
      </Reveal>
    </div>
  );
}
