"use client";

import { memo, useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import Image from "next/image";
import Link from "@/lib/link-do-app";
import { useRoteador } from "@/lib/roteador";
import { ChevronDown, Circle, CircleCheck, FileDown } from "lucide-react";
import { useAvisoAoSair } from "@/lib/aviso-ao-sair";
import { caminhoDaConciliacao } from "@/lib/caminhos";
import type { Tom } from "@/lib/mock-data";
import { aprovarPendentes, fecharMes, reabrirMes, rejeitarPendentes, type Resultado } from "../conciliacoes/acoes";
import { DecisaoEmLote } from "../conciliacoes/decisao-em-lote";
import { useAvisoDeRolagem } from "../conciliacoes/aviso-de-rolagem";
import { ExportarCsv } from "../conciliacoes/[id]/exportar-csv";
import { formatarDataHora, formatarInteiro, formatarPercentual } from "../dashboard/resumo";
import { paraRevisar } from "../historico/execucoes";
import { LinkPublico } from "./link-publico";
import { ConfirmarReabertura } from "./confirmar-reabertura";
import { chegarNaRolagem } from "@/lib/chegada-na-rolagem";
import { useTrocaSuave } from "@/lib/troca-suave";
import { avisarMascote } from "@/lib/eventos";
import { FaixaFiltros } from "../faixa-filtros";
import { AgruparPor, useAgrupamento } from "../agrupar-por";
import { Grupo, alternarNoConjunto, mostrarPainelDoEscolhido } from "../grupo";
import { fraseDoSaldoFinal } from "../saldo";
import { caminhoDosExtratos, type MesDeFechamento } from "./fechamento";
import { AvisoDeContaInativa, useContaInativa, usePodeFechar } from "../conta";
import { SO_O_GESTOR_APROVA, SO_O_GESTOR_FECHA } from "@/lib/gestor";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { usePaginaRolaPrimeiro } from "./pagina-rola-primeiro";
import { ListaVazia } from "../lista-vazia";

/**
 * A mesa de fechamento: cada mês é uma folha, e o selecionado abre ao lado o
 * que falta para fechá-lo e o fechamento em si — o mesmo desenho da galeria de
 * extratos. Fica no cliente pelo filtro, pela seleção e por fechar e reabrir,
 * que leem a tela de novo; os meses chegam prontos do servidor.
 */

type Filtro = "todos" | "prontos" | "pendentes" | "fechados";

const FILTROS: { id: Filtro; rotulo: string; vazio: string; dica?: string }[] = [
  { id: "todos", rotulo: "Todos", vazio: "Nenhum mês." },
  { id: "prontos", rotulo: "Prontos para fechar", vazio: "Nenhum mês pronto para fechar ainda.", dica: "Um mês fica pronto quando toda divergência tem decisão e todas as linhas foram lidas." },
  { id: "pendentes", rotulo: "Com pendência", vazio: "Nenhum mês com pendência.", dica: "Nenhum mês aberto espera decisão sua." },
  { id: "fechados", rotulo: "Fechados", vazio: "Nenhum mês fechado ainda.", dica: "Quando você fechar um mês, ele fica aqui com o relatório para o contador." },
];

/** Fechado agora: o registro mais recente do mês não foi reaberto. */
function estaFechado(mes: MesDeFechamento): boolean {
  return mes.fechamento?.estado === "fechado";
}

/** Nada mais a fazer no mês: fechado, ou pronto para fechar. É o que recolhe nos anos passados. */
function resolvido(mes: MesDeFechamento): boolean {
  return estaFechado(mes) || mes.pronto;
}

function passaNoFiltro(mes: MesDeFechamento, filtro: Filtro): boolean {
  if (filtro === "prontos") return mes.pronto && !estaFechado(mes);
  if (filtro === "pendentes") return !mes.pronto && !estaFechado(mes);
  if (filtro === "fechados") return estaFechado(mes);
  return true;
}

function plural(quantidade: number, singular: string, plural: string): string {
  return `${formatarInteiro(quantidade)} ${quantidade === 1 ? singular : plural}`;
}

function taxa(mes: MesDeFechamento): number {
  return mes.lancamentos === 0 ? 0 : (mes.conciliados / mes.lancamentos) * 100;
}

/** As divergências que ainda pedem decisão: as justificadas e as com o valor do banco aceito já foram decididas. */
function pendentes(mes: MesDeFechamento): number {
  return Math.max(0, mes.divergentes - mes.justificadas - mes.valoresAceitos);
}

/** Sem a lista de fechamentos, nenhum mês pode ser dito aberto, pronto ou fechado. */
const MES_INDISPONIVEL = "Situação do mês indisponível";

function seloDoMes(mes: MesDeFechamento, naoLidasIndisponivel: boolean, situacaoConhecida: boolean): { rotulo: string; tom: Tom } {
  if (!situacaoConhecida) return { rotulo: MES_INDISPONIVEL, tom: "atencao" };
  if (estaFechado(mes)) {
    return mes.fechamento?.ressalva ? { rotulo: "Fechado com ressalva", tom: "atencao" } : { rotulo: "Fechado", tom: "ok" };
  }
  if (mes.pronto) return { rotulo: "Pronto para fechar", tom: "ok" };
  // só falta aprovar o que já foi justificado: não é decisão de quem concilia, é do admin e do gestor
  if (mes.aguardandoAprovacao > 0 && pendentes(mes) === mes.aguardandoAprovacao) {
    return { rotulo: "Aguardando aprovação", tom: "atencao" };
  }
  if (naoLidasIndisponivel && mes.naoLidas.length === 0 && pendentes(mes) === 0) {
    return { rotulo: "Leitura não conferida", tom: "atencao" };
  }
  // sem divergência por decidir, o que segura o mês são as linhas que o parser não leu
  if (pendentes(mes) === 0) return { rotulo: "Linhas não lidas", tom: "atencao" };
  return {
    rotulo: plural(pendentes(mes), "pendência", "pendências"),
    tom: mes.pendencias[0]?.tom === "risco" ? "risco" : "atencao",
  };
}

type Ano = { ano: string; meses: MesDeFechamento[] };

// cada folha já é um mês: agrupar por mês não juntaria nada
const AGRUPAMENTOS = ["ano", "nenhum"] as const;

/** Os meses já vêm do mais recente para o mais antigo: cada troca de ano abre um grupo. */
function agruparPorAno(meses: MesDeFechamento[]): Ano[] {
  const anos: Ano[] = [];
  for (const mes of meses) {
    const ultimo = anos.at(-1);
    if (ultimo?.ano === mes.ano) ultimo.meses.push(mes);
    else anos.push({ ano: mes.ano, meses: [mes] });
  }
  return anos;
}

function resumoDoAno(meses: MesDeFechamento[], situacaoConhecida: boolean): string {
  const quantos = plural(meses.length, "competência", "competências");
  // sem a lista de fechamentos, nenhum mês é dito pronto (#457)
  if (!situacaoConhecida) return quantos;
  const pendentes = meses.filter((mes) => !resolvido(mes)).length;
  const situacao =
    pendentes > 0 ? `${formatarInteiro(pendentes)} com pendência` : meses.length === 1 ? "pronta" : "todas prontas";
  return `${quantos} · ${situacao}`;
}

export function MesaDeFechamento({
  meses,
  inicial,
  historicoIncompleto = false,
  naoLidasIndisponivel = false,
  podeFechar,
}: {
  meses: MesDeFechamento[];
  /** A competência (AAAA-MM) que abre no painel; sem ela, ou sem esse mês, a mais recente. */
  inicial?: string;
  historicoIncompleto?: boolean;
  naoLidasIndisponivel?: boolean;
  /** Falso quando os fechamentos não carregaram: sem saber o que está fechado, a mesa só mostra. */
  podeFechar: boolean;
}) {
  const router = useRoteador();
  const [filtroEscolhido, setFiltro] = useState<Filtro>("todos");
  // sem a situação dos meses a faixa dos filtros sai, e o escolhido antes esconderia meses sem ninguém ver
  const filtro = podeFechar ? filtroEscolhido : "todos";
  const filtroAtual = FILTROS.find((item) => item.id === filtro);
  // o backend não diz se o link público está ligado: o 404 do primeiro "Gerar link" vale para todos os
  // meses até recarregar (fica aqui, e não no cartão, que monta de novo a cada mês)
  const [linkSemCriacao, setLinkSemCriacao] = useState(false);
  // o cartão do link desmonta quando a releitura mostra o mês reaberto; o aviso fica com o mês
  const [avisoDoLink, setAvisoDoLink] = useState<{ competencia: string; texto: string; reabertoVisto?: boolean } | null>(null);
  // a ressalva pela metade de cada mês: olhar outro mês e voltar não apaga o texto
  const [ressalvas, setRessalvas] = useState<Record<string, string>>({});
  useAvisoAoSair(meses.some((mes) => !estaFechado(mes) && ressalvas[mes.chave]?.trim()));
  // depois de a releitura mostrar o mês reaberto, fechá-lo de novo tira o aviso: ele falava daquele intervalo
  if (avisoDoLink) {
    const mesDoAviso = meses.find((mes) => mes.chave === avisoDoLink.competencia);
    const fechadoAgora = mesDoAviso !== undefined && estaFechado(mesDoAviso);
    if (!fechadoAgora && !avisoDoLink.reabertoVisto) setAvisoDoLink({ ...avisoDoLink, reabertoVisto: true });
    else if (fechadoAgora && avisoDoLink.reabertoVisto) setAvisoDoLink(null);
  }
  const [selecionado, setSelecionado] = useState<string | null>(
    () => meses.find((mes) => mes.chave === inicial)?.chave ?? meses[0]?.chave ?? null,
  );
  // os anos passados que a pessoa abriu para ver também os meses prontos
  const [prontosAbertos, setProntosAbertos] = useState<ReadonlySet<string>>(new Set());
  // os anos recolhidos inteiros pelo título, para chegar ao seguinte sem rolar por eles
  const [anosFechados, setAnosFechados] = useState<ReadonlySet<string>>(new Set());
  const [agrupamento, escolherAgrupamento] = useAgrupamento("fechamentos", AGRUPAMENTOS, "ano");

  const filtros = useMemo(() => FILTROS.map((item) => ({
    ...item,
    total: meses.filter((mes) => passaNoFiltro(mes, item.id)).length,
  })), [meses]);
  const visiveis = useMemo(() => meses.filter((mes) => passaNoFiltro(mes, filtro)), [meses, filtro]);
  // se o filtro esconder o selecionado, o painel passa ao primeiro visível
  const aberto = visiveis.find((mes) => mes.chave === selecionado) ?? visiveis[0] ?? null;

  // Por ano (o padrão), cada ano vira um bloco com título, que recolhe o ano inteiro, como em Extratos (22/12:
  // antes, num ano só, a grade ficava sem título). Do ano corrente aparecem todos os meses; dos anteriores, só o
  // que ainda pede decisão, e os prontos abrem no botão. No filtro de prontos nada recolhe: é o que se pediu para
  // ver. Sem agrupar, uma grade só, com todos os meses.
  const anos = useMemo(
    () => (agrupamento === "nenhum" ? [{ ano: "todos", meses: visiveis }] : agruparPorAno(visiveis)),
    [agrupamento, visiveis],
  );
  const lista = useRef<HTMLDivElement>(null);
  useTrocaSuave(lista, `${filtro}:${agrupamento}`);
  const comTitulo = agrupamento === "ano";
  const anoCorrente = meses[0]?.ano;

  return (
    <div className="extratos-corpo">
      {historicoIncompleto && (
        <p className="vg-nota">Esta tela mostra os meses mais recentes. Fale com o Ledgr se precisar de um mês mais antigo.</p>
      )}
      {naoLidasIndisponivel && (
        <p className="vg-nota">Não foi possível conferir as linhas não lidas dos extratos. Tente de novo antes de fechar o mês.</p>
      )}
      {!podeFechar && (
        <p role="status" className="vg-nota">
          Não deu para saber quais meses estão fechados.{" "}
          <button type="button" className="btn btn-secondary" onClick={() => router.refresh()}>
            Tentar de novo
          </button>
        </p>
      )}
      {/* a faixa dos filtros fica presa sob a barra do topo enquanto os meses rolam; sem a situação
          dos meses, os filtros por situação contariam errado e saem */}
      {podeFechar && (
      <FaixaFiltros>
        <div className="pills segmentado" role="group" aria-label="Filtrar meses">
          {filtros.map((item) => (
            <button
              key={item.id}
              type="button"
              className="pill"
              aria-pressed={filtro === item.id}
              onClick={() => setFiltro(item.id)}
            >
              {item.rotulo} ({item.total})
            </button>
          ))}
        </div>
        <AgruparPor id="fech" opcoes={AGRUPAMENTOS} valor={agrupamento} onEscolher={escolherAgrupamento} />
      </FaixaFiltros>
      )}

      {aberto === null ? (
        <ListaVazia titulo={filtroAtual?.vazio ?? ""} texto={filtroAtual?.dica}>
          {filtro !== "todos" && (
            <button type="button" className="btn btn-secondary" onClick={() => setFiltro("todos")}>
              Ver todos
            </button>
          )}
        </ListaVazia>
      ) : (
        <div className="extratos-area fech-area">
          <div ref={lista} className="grupos" data-tutorial="meses">
            {anos.map(({ ano, meses: doAno }) => {
              const recolhivel = podeFechar && comTitulo && filtro === "todos" && ano !== anoCorrente;
              const expandido = !recolhivel || prontosAbertos.has(ano);
              // o mês aberto no painel fica à vista mesmo resolvido, para a folha não sumir debaixo dele
              const mostrados = expandido ? doAno : doAno.filter((mes) => !resolvido(mes) || mes.chave === aberto.chave);
              const ocultos = doAno.length - mostrados.length;
              const temProntos = doAno.some(resolvido);
              const id = `fech-ano-${ano}`;
              const conteudo = (
                <>
                  <div id={`${id}-meses`} className="extratos-grade" hidden={mostrados.length === 0}>
                    {mostrados.map((mes) => (
                      <CartaoDoMes
                        key={mes.chave}
                        mes={mes}
                        selecionado={mes.chave === aberto.chave}
                        naoLidasIndisponivel={naoLidasIndisponivel}
                        podeFechar={podeFechar}
                        selecionar={setSelecionado}
                      />
                    ))}
                  </div>
                  {recolhivel && (expandido ? temProntos : ocultos > 0) && (
                    <button
                      type="button"
                      className="btn btn-ghost grupo-alternar"
                      aria-expanded={expandido}
                      aria-controls={`${id}-meses`}
                      onClick={() => setProntosAbertos(alternarNoConjunto(ano))}
                    >
                      {expandido
                        ? doAno.filter(resolvido).length === 1
                          ? "Esconder o mês pronto"
                          : "Esconder os meses prontos"
                        : ocultos === 1
                          ? "Mostrar o mês pronto"
                          : `Mostrar os ${formatarInteiro(ocultos)} meses prontos`}
                    </button>
                  )}
                </>
              );
              return comTitulo ? (
                <Grupo
                  key={ano}
                  id={id}
                  titulo={ano}
                  resumo={resumoDoAno(doAno, podeFechar)}
                  fechado={anosFechados.has(ano)}
                  onAlternar={() => setAnosFechados(alternarNoConjunto(ano))}
                >
                  {conteudo}
                </Grupo>
              ) : (
                <div key={ano} className="grupo-corpo">
                  {conteudo}
                </div>
              );
            })}
          </div>
          <Painel
            mes={aberto}
            podeFechar={podeFechar}
            naoLidasIndisponivel={naoLidasIndisponivel}
            linkSemCriacao={linkSemCriacao}
            aoFicarSemCriacao={() => setLinkSemCriacao(true)}
            avisoDoLink={avisoDoLink?.competencia === aberto.chave ? avisoDoLink.texto : null}
            aoMesReaberto={(texto) => setAvisoDoLink({ competencia: aberto.chave, texto })}
            ressalva={ressalvas[aberto.chave] ?? ""}
            aoEscreverRessalva={(texto) => setRessalvas((atuais) => ({ ...atuais, [aberto.chave]: texto }))}
          />
        </div>
      )}
    </div>
  );
}

const CartaoDoMes = memo(function CartaoDoMes({
  mes, selecionado, naoLidasIndisponivel, podeFechar, selecionar,
}: {
  mes: MesDeFechamento;
  selecionado: boolean;
  naoLidasIndisponivel: boolean;
  podeFechar: boolean;
  selecionar: (chave: string) => void;
}) {
  const selo = seloDoMes(mes, naoLidasIndisponivel, podeFechar);
  return (
    <button
      ref={chegarNaRolagem}
      type="button"
      className="extrato-cartao"
      // hover e seleção na cor do selo, como na galeria de extratos
      data-tom={selo.tom}
      aria-pressed={selecionado}
      onClick={(evento) => {
        selecionar(mes.chave);
        mostrarPainelDoEscolhido(evento.detail === 0);
      }}
    >
      <FolhaDoMes mes={mes} pronto={podeFechar && resolvido(mes)} />
      <span className="extrato-nome">{mes.titulo}</span>
      <span className="extrato-meta">
        {`${formatarInteiro(mes.conciliados)} de ${plural(mes.lancamentos, "lançamento", "lançamentos")}`}
      </span>
      <span className={`selo selo-${selo.tom}`}>{selo.rotulo}</span>
    </button>
  );
});

/** A folha do mês, como uma página de calendário: o mês, o ano e quanto já bateu. */
function FolhaDoMes({ mes, pronto }: { mes: MesDeFechamento; pronto: boolean }) {
  return (
    <span className="extrato-folha mes-folha" data-pronto={pronto || undefined} aria-hidden="true">
      <span className="extrato-folha-titulo">Competência</span>
      <span className="mes-folha-nome">{mes.nome}</span>
      <span className="mes-folha-ano">{mes.ano}</span>
      <span className="mes-folha-taxa">{formatarPercentual(taxa(mes))}</span>
      <span className="mes-folha-rotulo">conciliado</span>
      <span className="vg-progresso">
        <span className="vg-progresso-feito" style={{ "--feito": `${taxa(mes)}%` } as CSSProperties} />
      </span>
    </span>
  );
}

function Passo({ feito, icone, titulo, children }: { feito?: boolean; icone?: ReactNode; titulo: string; children: ReactNode }) {
  return (
    <li className="fech-passo" data-feito={feito}>
      <span className="fech-passo-icone" aria-hidden="true">
        {icone ?? (feito ? <CircleCheck size={18} /> : <Circle size={18} />)}
      </span>
      <div className="fech-passo-corpo">
        <span className="fech-passo-titulo">
          {titulo}
          {feito !== undefined && <span className="sr-only">{feito ? " (feito)" : " (pendente)"}</span>}
        </span>
        {children}
      </div>
    </li>
  );
}

function Painel({ mes, podeFechar, naoLidasIndisponivel, linkSemCriacao, aoFicarSemCriacao, avisoDoLink, aoMesReaberto, ressalva, aoEscreverRessalva }: {
  mes: MesDeFechamento;
  podeFechar: boolean;
  naoLidasIndisponivel: boolean;
  linkSemCriacao: boolean;
  aoFicarSemCriacao: () => void;
  avisoDoLink: string | null;
  aoMesReaberto: (mensagem: string) => void;
  ressalva: string;
  aoEscreverRessalva: (texto: string) => void;
}) {
  // o podeFechar daqui diz só que os fechamentos carregaram; o papel vem da conta
  const gestor = usePodeFechar();
  const conciliadas = mes.pares.map((par) => ({
    ...par,
    caminho: caminhoDaConciliacao(par.execucao.extratoBancoId, par.execucao.extratoSistemaId),
  }));
  // "Revisar" abre a primeira conciliação do mês que ainda pede decisão: a já toda justificada, não
  const comPendencia = conciliadas.find((par) => paraRevisar(par.execucao) > 0) ?? conciliadas[0];
  const ultima = mes.pares[0].execucao.executadaEm;
  const fechado = estaFechado(mes) ? mes.fechamento : null;
  const { caixa, conteudo, medir, descer, acima, abaixo } = useAvisoDeRolagem();
  // a roda sobre o painel desce a página primeiro; o painel só rola por dentro quando ela não vai mais
  usePaginaRolaPrimeiro(caixa);

  return (
    <section className="extrato-painel fech-painel" aria-label="Mês selecionado" data-tutorial="painel">
      {/* a partir de 1001px o card cabe na janela e rola por dentro, sem barra: a borda esfuma e o
          "Mais abaixo" diz que há mais, como no painel da comparação */}
      <div
        ref={caixa}
        className="fech-rolagem"
        onScroll={medir}
        data-acima={acima || undefined}
        data-abaixo={abaixo || undefined}
      >
      <div ref={conteudo} className="fech-conteudo">
      <h6 style={{ margin: 0 }}>
        Fechamento · {!podeFechar ? MES_INDISPONIVEL.toLowerCase() : fechado ? "fechado" : mes.pronto ? "pronto para fechar" : "em aberto"}
      </h6>
      <div className="extrato-painel-topo">
        <h3 className="extrato-painel-nome" tabIndex={-1}>{mes.titulo}</h3>
        {/* fechado, o mês tem cadeado; pronto para fechar, um joinha */}
        {podeFechar && resolvido(mes) && (
          <Image
            src={fechado ? "/mascotes/mascote-cadeado.png" : "/mascotes/mao-joinha.webp"}
            alt=""
            width={fechado ? 1033 : 1254}
            height={fechado ? 1130 : 1254}
            sizes="56px"
            style={{ width: 56, height: "auto", flex: "none" }}
          />
        )}
      </div>

      {fechado && (
        <div className="fech-encerrado">
          <p className="fech-passo-texto" style={{ margin: 0 }}>
            {`Fechado em ${formatarDataHora(fechado.fechadoEm)} por ${fechado.fechadoPor}.`}
          </p>
          {fechado.ressalva && (
            <blockquote className="fech-ressalva">
              <span className="fech-ressalva-rotulo">Ressalva</span>
              <span>{fechado.ressalva}</span>
            </blockquote>
          )}
        </div>
      )}
      {/* reaberto: foi fechado e alguém abriu de novo; fechar outra vez cria outro registro */}
      {mes.fechamento?.estado === "reaberto" && mes.fechamento.reabertoEm && (
        <p className="fech-passo-texto" style={{ margin: 0 }}>
          {`Reaberto em ${formatarDataHora(mes.fechamento.reabertoEm)} por ${mes.fechamento.reabertoPor}.`}
        </p>
      )}

      {avisoDoLink && <p role="alert" className="fech-passo-texto">{avisoDoLink}</p>}

      <div className="fech-progresso extrato-resultado">
        <p className="extrato-resultado-numero">
          {formatarPercentual(taxa(mes))} <span>conciliado</span>
        </p>
        <div
          className="vg-progresso"
          role="progressbar"
          aria-label="Lançamentos conciliados"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(taxa(mes))}
          aria-valuetext={`${formatarPercentual(taxa(mes))} conciliado`}
        >
          <span className="vg-progresso-feito" style={{ "--feito": `${taxa(mes)}%` } as CSSProperties} />
        </div>
        <span className="vg-nota">
          {`${formatarInteiro(mes.conciliados)} de ${plural(mes.lancamentos, "lançamento conciliado", "lançamentos conciliados")}`}
        </span>
      </div>

      {/* as ações no topo, logo abaixo do progresso: no fim do painel ninguém as achava (#505) */}
      {podeFechar ? (
        // o erro é do mês: atualizar a contagem não deve apagar o texto do 409
        <AcoesDoFechamento
          key={mes.chave}
          mes={mes}
          revisar={comPendencia.caminho}
          ressalva={ressalva}
          aoEscreverRessalva={aoEscreverRessalva}
        />
      ) : (
        // sem a lista de fechamentos, o caminho de antes: começar o próximo, revisar ou ver os extratos
        <div className="fech-acoes">
          {mes.pronto ? (
            <Link href="/conciliacoes/nova" className="btn btn-primary">
              {`Começar ${mes.proximo}`}
            </Link>
          ) : (
            <Link href={pendentes(mes) > 0 ? comPendencia.caminho : caminhoDosExtratos(mes)} className="btn btn-primary">
              {pendentes(mes) > 0 ? "Revisar pendências" : "Ver extratos"}
            </Link>
          )}
        </div>
      )}

      <ol className="fech-passos" aria-label="Para fechar o mês">
        <Passo feito titulo="Extratos conciliados">
          <ul className="fech-passo-lista">
            {conciliadas.map((par) => (
              <li key={par.execucao.id}>
                <Link href={par.caminho} className="fech-link">
                  {`${par.execucao.arquivoBanco} × ${par.execucao.arquivoSistema}`}
                </Link>
                {/* o saldo final do extrato do banco do par (#118): o número que fecha o mês */}
                {par.saldo !== undefined && <p className="fech-passo-texto fech-saldo">{fraseDoSaldoFinal(par.saldo)}</p>}
              </li>
            ))}
          </ul>
        </Passo>

        <Passo feito={pendentes(mes) === 0} titulo="Divergências decididas">
          {pendentes(mes) === 0 ? (
            <span className="fech-passo-texto">Nenhuma divergência espera decisão.</span>
          ) : (
            <>
              <ul className="fech-passo-lista">
                {mes.pendencias.map((pendencia) => (
                  <li key={pendencia.status} className="fech-pendencia">
                    <span className={`vg-ponto vg-ponto-${pendencia.tom}`} aria-hidden="true" />
                    <span>{pendencia.rotulo}</span>
                    <span className="fech-pendencia-quantidade">{formatarInteiro(pendencia.quantidade)}</span>
                  </li>
                ))}
                {/* F-01 (#386): o backend conta cada categoria com as justificadas, sem dizer de qual
                    saíram; descontá-las aqui faz a lista somar o mesmo número do selo do mês */}
                {mes.justificadas > 0 && (
                  <li className="fech-pendencia">
                    <span className="vg-ponto vg-ponto-ok" aria-hidden="true" />
                    <span>Já justificadas</span>
                    <span className="fech-pendencia-quantidade">{`−${formatarInteiro(mes.justificadas)}`}</span>
                  </li>
                )}
                {mes.valoresAceitos > 0 && (
                  <li className="fech-pendencia">
                    <span className="vg-ponto vg-ponto-ok" aria-hidden="true" />
                    <span>Valor do banco aceito</span>
                    <span className="fech-pendencia-quantidade">{`−${formatarInteiro(mes.valoresAceitos)}`}</span>
                  </li>
                )}
              </ul>
              <Link href={comPendencia.caminho} className="fech-link">
                Revisar na conciliação
              </Link>
            </>
          )}
        </Passo>

        {/* justificativas e valores do banco aceitos que esperam aprovação (backend #132 e #217): seguram o mês, e a ressalva não os libera */}
        {mes.aguardandoAprovacao > 0 && (
          <Passo
            feito={false}
            titulo={plural(mes.aguardandoAprovacao, "decisão aguardando aprovação", "decisões aguardando aprovação")}
          >
            <span className="fech-passo-texto">O mês só fecha depois que o admin ou o gestor aprovar ou rejeitar cada uma.</span>
            <AprovarPendentes key={mes.chave} mes={mes} />
          </Passo>
        )}

        {/* as justificadas, à parte: decididas, mas não batidas (spec 2026-10-02-conciliacao-em-rodadas) */}
        {mes.justificadas > 0 && (
          <Passo feito titulo={plural(mes.justificadas, "divergência justificada", "divergências justificadas")}>
            <span className="fech-passo-texto">O motivo de cada uma fica no registro da conciliação.</span>
          </Passo>
        )}

        <Passo feito={!naoLidasIndisponivel && mes.naoLidas.length === 0} titulo="Arquivos lidos por inteiro">
          {mes.naoLidas.length === 0 ? (
            <span className="fech-passo-texto">
              {naoLidasIndisponivel ? "A conferência das linhas ficou incompleta." : "O Ledgr leu todas as linhas dos arquivos."}
            </span>
          ) : (
            <>
              <ul className="fech-passo-lista">
                {mes.naoLidas.map((arquivo) => (
                  <li key={arquivo.nome} className="fech-passo-texto">
                    {`${plural(arquivo.linhas, "linha não lida", "linhas não lidas")} em ${arquivo.nome}`}
                  </li>
                ))}
              </ul>
              <Link href={caminhoDosExtratos(mes)} className="fech-link">
                Ver nos extratos
              </Link>
            </>
          )}
        </Passo>

        {/* não é condição para fechar: é o que se entrega depois, por isso não tem marca */}
        <Passo icone={<FileDown size={18} />} titulo="Relatório para o contador">
          {/* o documento do mês (#117): só existe com o mês fechado, porque leva o resumo do fechamento */}
          <div className="fech-relatorio">
            <span className="fech-passo-texto">
              {fechado
                ? "Resumo do mês, divergências e como cada uma foi resolvida."
                : !podeFechar
                  ? `Não deu para saber se o mês está fechado, e o PDF só sai com ele fechado.${conciliadas.length > 0 ? " O CSV já pode ser baixado." : ""}`
                  : `O PDF sai depois de fechar o mês.${conciliadas.length > 0 ? " O CSV já pode ser baixado." : ""}`}
            </span>
            {fechado ? (
              <Link
                href={`/fechamentos/${mes.chave}/relatorio?imprimir=1`}
                target="_blank"
                rel="noopener"
                prefetch={false}
                className="btn btn-secondary"
              >
                Baixar PDF
              </Link>
            ) : (
              <button type="button" className="btn btn-secondary" disabled>
                Baixar PDF
              </button>
            )}
          </div>
          {/* a chave zera o link ao trocar de mês: o endereço com o token só vale para o mês em que foi gerado */}
          {fechado && podeFechar && gestor && (
            <LinkPublico key={mes.chave} competencia={mes.chave} semCriacao={linkSemCriacao} aoFicarSemCriacao={aoFicarSemCriacao} aoMesReaberto={aoMesReaberto} />
          )}
          {conciliadas.map((par) => (
            <div key={par.execucao.id} className="fech-relatorio">
              {conciliadas.length > 1 && <span className="fech-passo-texto">{par.execucao.arquivoBanco}</span>}
              <ExportarCsv
                extratoBancoId={par.execucao.extratoBancoId}
                extratoSistemaId={par.execucao.extratoSistemaId}
                mes={`${mes.nome}/${mes.ano}`}
                filtrada={false}
              />
            </div>
          ))}
        </Passo>
      </ol>

      <p className="vg-nota" style={{ margin: 0, fontSize: 13 }}>
        {`Última conciliação em ${formatarDataHora(ultima)}.`}
      </p>
      </div>
      </div>
      {/* atalho do ponteiro: o teclado e o leitor de tela já percorrem o card */}
      <button
        type="button"
        className="comp-mais"
        aria-hidden="true"
        tabIndex={-1}
        data-visivel={abaixo || undefined}
        onMouseDown={(evento) => evento.preventDefault()}
        onClick={descer}
      >
        Mais abaixo <ChevronDown size={14} aria-hidden="true" />
      </button>
    </section>
  );
}

/**
 * Aprova ou rejeita de uma vez as justificativas que esperam aprovação no mês (`POST /justificativas/lote`).
 * Só o admin e o gestor veem os botões; para decidir uma a uma, o caminho é a conciliação.
 */
function AprovarPendentes({ mes }: { mes: MesDeFechamento }) {
  const router = useRoteador();
  const podeAprovar = usePodeFechar();
  const inativa = useContaInativa();
  if (!podeAprovar) return <span className="vg-nota">{SO_O_GESTOR_APROVA}</span>;
  // aprovar e rejeitar gravam: na conta inativa, o passo fica com o aviso no lugar dos botões
  if (inativa) return <AvisoDeContaInativa />;

  async function decidir(acao: "aprovar" | "rejeitar", motivo?: string): Promise<string | null> {
    const resposta = acao === "aprovar" ? await aprovarPendentes(mes.chave) : await rejeitarPendentes(mes.chave, motivo);
    if (resposta.ok) {
      router.refresh();
      return null;
    }
    if (resposta.status === 401) router.push("/login");
    if (resposta.status === 404 || resposta.status === 409) router.refresh();
    return resposta.erro;
  }

  return <DecisaoEmLote quantidade={mes.aguardandoAprovacao} objeto={{ um: "decisão", varios: "decisões" }} onDecidir={decidir} />;
}

/**
 * Fechar e reabrir o mês (backend #86). Pronto, o botão principal fecha; com pendência, o
 * principal continua sendo revisar, e "Fechar mesmo assim" pergunta ao backend o que falta: o 409
 * vem com o texto, e a tela pede a ressalva para fechar com ela. Fechado, o mês leva ao próximo e
 * pode ser reaberto, com confirmação. Depois de cada um, a tela é lida de novo.
 */
function AcoesDoFechamento({ mes, revisar, ressalva, aoEscreverRessalva }: {
  mes: MesDeFechamento;
  revisar: string;
  ressalva: string;
  aoEscreverRessalva: (texto: string) => void;
}) {
  const router = useRoteador();
  const [enviando, setEnviando] = useState(false);
  const trava = useRef(false);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  // o backend recusou por pendência (409): a ressalva é o que falta para fechar. Com uma pela metade, o campo volta aberto
  const [pedeRessalva, setPedeRessalva] = useState(ressalva !== "");
  // aprovadas pendentes (a contagem cai), o 409 que falava do número antigo venceu
  const [aguardandoAntes, setAguardandoAntes] = useState(mes.aguardandoAprovacao);
  if (mes.aguardandoAprovacao !== aguardandoAntes) {
    setAguardandoAntes(mes.aguardandoAprovacao);
    // só quando cai: subir (0 → 2) é justamente a releitura que confirma o 409 e não pode apagá-lo
    if (mes.aguardandoAprovacao < aguardandoAntes) {
      setErro(null);
      setPedeRessalva(false);
    }
  }
  const mesSozinho = mes.nome.toLowerCase();
  // fechar e reabrir são do admin e do gestor (#168, #133); o analista vê o caminho de revisar
  const gestor = usePodeFechar();
  const inativa = useContaInativa();
  const avisoDoGestor = !gestor && <p className="vg-nota">{SO_O_GESTOR_FECHA}</p>;

  async function executar(acao: () => Promise<Resultado<unknown>>) {
    if (trava.current) return;
    trava.current = true;
    setEnviando(true);
    setErro(null);
    let resposta: Resultado<unknown>;
    try {
      resposta = await acao();
    } catch {
      // a Server Action lançou (rede caída, deploy novo no meio) em vez de devolver um Resultado
      resposta = { ok: false, status: 0, erro: SEM_SERVIDOR };
    }
    trava.current = false;
    setEnviando(false);
    // 404: alguém já reabriu, e a releitura mostra
    if (resposta.ok || resposta.status === 404) setConfirmando(false);
    if (resposta.ok) {
      setPedeRessalva(false);
      aoEscreverRessalva("");
      router.refresh();
      return;
    }
    if (resposta.status === 401) router.push("/login");
    setErro(resposta.erro);
    if (resposta.status === 404) router.refresh();
    if (resposta.status === 409) {
      // com justificativa aguardando, nem a ressalva libera (backend #132): o passo de aprovar é o caminho. A
      // contagem da tela pode estar vencida (outra aba justificou), então vale também o texto do 409, que só
      // traz o número na frase (_aguardando_aprovacao em api/fechamentos.py)
      setPedeRessalva(mes.aguardandoAprovacao === 0 && !/aguardando aprovação/.test(resposta.erro));
      // se o 409 for de um mês que outra aba já fechou, a tela relida o mostra fechado
      router.refresh();
    }
  }

  const fechar = (comRessalva?: string) =>
    executar(async () => {
      const resposta = await fecharMes(mes.chave, comRessalva);
      if (resposta.ok) avisarMascote("mes-fechado");
      return resposta;
    });

  if (estaFechado(mes)) {
    return (
      <div className="fech-acoes">
        <Link href="/conciliacoes/nova" className="btn btn-primary">
          {`Começar ${mes.proximo}`}
        </Link>
        {gestor && (
          <>
            <button
              type="button"
              className="btn btn-secondary"
              aria-haspopup="dialog"
              disabled={enviando || inativa}
              onClick={() => {
                setErro(null);
                setConfirmando(true);
              }}
            >
              {`Reabrir ${mesSozinho}`}
            </button>
            <AvisoDeContaInativa />
          </>
        )}
        {avisoDoGestor}
        {confirmando && (
          <ConfirmarReabertura
            mes={mes}
            enviando={enviando}
            erro={erro}
            aoFechar={() => {
              setConfirmando(false);
              setErro(null);
            }}
            aoConfirmar={() => void executar(() => reabrirMes(mes.chave))}
          />
        )}
        {erro && !confirmando && (
          <p role="alert" className="selo selo-risco fech-erro">
            {erro}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="fech-acoes">
      {mes.pronto ? (
        gestor && (
          <>
            <button type="button" className="btn btn-primary" disabled={enviando || inativa} onClick={() => fechar()}>
              {`Fechar ${mesSozinho}`}
            </button>
            <AvisoDeContaInativa />
          </>
        )
      ) : (
        <>
          <Link href={pendentes(mes) > 0 ? revisar : caminhoDosExtratos(mes)} className="btn btn-primary">
            {pendentes(mes) > 0 ? "Revisar pendências" : "Ver extratos"}
          </Link>
          {/* com justificativa esperando aprovação, a ressalva não libera o mês: o backend recusa (409) */}
          {gestor && !pedeRessalva && mes.aguardandoAprovacao === 0 && (
            <>
              <button type="button" className="btn btn-secondary" disabled={enviando || inativa} onClick={() => fechar()}>
                Fechar mesmo assim
              </button>
              <AvisoDeContaInativa />
            </>
          )}
        </>
      )}
      {avisoDoGestor}
      {/* o próximo mês não espera este fechar: o backend só recusa conciliar no mês fechado (#505) */}
      <p className="vg-nota fech-nota-linha">
        {`Não precisa fechar ${mesSozinho} para começar ${mes.proximo}. `}
        <Link href="/conciliacoes/nova" className="fech-link">
          Nova conciliação
        </Link>
      </p>
      {erro && (
        <p role="alert" className="selo selo-risco fech-erro">
          {erro}
        </p>
      )}
      {pedeRessalva && mes.aguardandoAprovacao === 0 && (
        <form
          className="fech-ressalva-form"
          onSubmit={(evento) => {
            evento.preventDefault();
            void fechar(ressalva);
          }}
        >
          <label className="fech-campo">
            <span>Ressalva</span>
            <textarea
              className="input"
              rows={3}
              maxLength={1000}
              value={ressalva}
              disabled={enviando || inativa}
              onChange={(evento) => aoEscreverRessalva(evento.target.value)}
            />
          </label>
          <span className="vg-nota">Fica registrada no fechamento, com o seu nome e o horário.</span>
          <div className="fech-acoes">
            <button type="submit" className="btn btn-primary" disabled={enviando || ressalva.trim() === "" || inativa}>
              Fechar com ressalva
            </button>
            <AvisoDeContaInativa />
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setPedeRessalva(false);
                aoEscreverRessalva("");
                setErro(null);
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
