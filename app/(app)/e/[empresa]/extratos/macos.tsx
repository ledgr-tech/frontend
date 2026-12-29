"use client";

import { Fragment, startTransition, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { ArrowLeft, ArrowRight, Upload } from "lucide-react";
import Link from "@/lib/link-do-app";
import { useRoteador } from "@/lib/roteador";
import { caminhoDoFechamento, caminhoDoReenvio } from "@/lib/caminhos";
import { chegarNaRolagem } from "@/lib/chegada-na-rolagem";
import { useTrocaSuave } from "@/lib/troca-suave";
import type { ArquivoExtrato } from "../conciliacoes/acoes";
import { formatarDataHora, formatarInteiro, formatarPercentual } from "../dashboard/resumo";
import { FaixaFiltros } from "../faixa-filtros";
import { useFiltroNaUrl } from "../filtro-na-url";
import { Grupo, alternarNoConjunto, mostrarPainelDoEscolhido } from "../grupo";
import { IconeOrigem } from "../icone-origem";
import { NomeDoArquivo } from "../nome-do-arquivo";
import { AgruparPor, useAgrupamento } from "../agrupar-por";
import { ConciliarArquivo, extensao, lido, MesFechadoParaConciliar, Painel, ResultadoDaRodada, semente, tolerancia } from "./galeria";
import { ExcluirExtrato } from "./excluir-extrato";
import { criarLeitorDeMotivos } from "./linhas-nao-lidas";
import {
  FILTROS,
  SEM_PERIODO,
  arquivoDeReferencia,
  arquivosDoMaco,
  buscarMacos,
  numeroDaVersao,
  parNaoLido,
  passaNoFiltro,
  porMes,
  selo as seloDoMaco,
  situacao,
  temProblema,
  versaoAnterior,
  versoesDoSistema,
  type Conciliacao,
  type Filtro,
  type Mes,
} from "./macos-modelo";
import { ListaVazia } from "../lista-vazia";

/**
 * Extratos em maços (desenho em docs/superpowers/specs/2026-12-22-extratos-em-macos-design.md). Cada conciliação é
 * um maço com a capa do mês; o clique abre logo abaixo uma faixa com as folhas em linha do tempo (o banco à parte,
 * as versões do sistema da primeira à em uso, ligadas pelo fio das rodadas), e o painel ao lado mostra a conciliação
 * do maço ou o arquivo escolhido. Os dados chegam prontos da página, que roda no servidor.
 */

const AGRUPAMENTOS = ["ano", "nenhum"] as const;

const diaEMes = (iso: string) => formatarDataHora(iso).slice(0, 5);
const nomeDoMes = (mes: Mes) => (mes.chave === SEM_PERIODO ? "Sem período" : mes.titulo.split(" de ")[0]);

function Selo({ selo }: { selo: { rotulo: string; tom: string } }) {
  return <span className={selo.tom === "neutro" ? "selo" : `selo selo-${selo.tom}`}>{selo.rotulo}</span>;
}

/**
 * A folha que diz o que o arquivo é: o do banco desenhado como extrato (data, descrição e valor), o do sistema como
 * planilha (a grade do CSV), e a versão substituída com o canto dobrado e um carimbo. O dourado segue só para a linha
 * não lida.
 */
function FolhaDoArquivo({ arquivo, rotulo }: { arquivo: ArquivoExtrato; rotulo: string }) {
  const problema = temProblema(arquivo);
  const base = semente(arquivo.id);
  return (
    <span className="extrato-folha maco-folha" data-origem={arquivo.origem} data-anterior={versaoAnterior(arquivo) !== null || undefined} aria-hidden="true">
      <span className="maco-folha-topo">
        <IconeOrigem origem={arquivo.origem} tamanho={13} />
        <span className="extrato-folha-titulo">{rotulo}</span>
      </span>
      {arquivo.origem === "banco" ? (
        <span className="maco-extrato">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="maco-extrato-linha" data-marcada={problema && (i === 2 || i === 5) ? "" : undefined}>
              <i />
              <i style={{ maxWidth: `${40 + ((base + i * 17) % 50)}%` }} />
              <i />
            </span>
          ))}
        </span>
      ) : (
        <span className="maco-planilha">
          {Array.from({ length: 21 }, (_, k) => (
            <i key={k} data-cabecalho={k < 3 || undefined} data-marcada={problema && (k === 10 || k === 16) ? "" : undefined} />
          ))}
        </span>
      )}
      {versaoAnterior(arquivo) !== null && <span className="maco-carimbo">Substituída</span>}
      <span className="extrato-etiqueta" data-problema={problema ? "true" : undefined}>
        {extensao(arquivo.nome)}
      </span>
    </span>
  );
}

/**
 * A capa do maço: a folha de calendário de Fechamentos (o mês grande, o ano, quanto bateu) com o sumário do que tem
 * dentro, para achar o mês e ver como ele está sem abrir. Com mais de um maço no mesmo mês (duas contas, ou o extrato
 * do banco reenviado), o nome do arquivo do banco ocupa o lugar do ano e separa as capas.
 */
/** Com mais de um maço no mês, o nome do arquivo do banco (sem a extensão) distingue cada um. */
function varianteDoMaco(mes: Mes, c: Conciliacao): string | null {
  return mes.conciliacoes.length > 1 ? (arquivoDeReferencia(c)?.nome ?? "").replace(/\.[^.]+$/, "") : null;
}

function CapaDoMaco({ mes, c, semPares }: { mes: Mes; c: Conciliacao; semPares: boolean }) {
  const acerto = c.sistema?.ultimaRodada?.acerto ?? c.banco?.ultimaRodada?.acerto ?? null;
  const variante = varianteDoMaco(mes, c);
  const lado = (arquivo: ArquivoExtrato | null, origem: "banco" | "sistema") => (
    <span className="maco-capa-item" data-falta={arquivo || semPares ? undefined : ""}>
      <IconeOrigem origem={origem} tamanho={13} />
      <span>
        {origem === "banco" ? "Banco" : "Sistema"}
        {/* as versões anteriores numa etiqueta na linha do sistema: uma linha a mais não cabia na folha */}
        {origem === "sistema" && c.anteriores.length > 0 && <span className="maco-capa-versoes">+{c.anteriores.length}</span>}
      </span>
      <b>{arquivo ? (arquivo.lancamentos === null ? "—" : formatarInteiro(arquivo.lancamentos)) : semPares ? "—" : "falta"}</b>
    </span>
  );
  return (
    <span className="extrato-folha mes-folha maco-capa" aria-hidden="true">
      <span className="mes-folha-nome">{nomeDoMes(mes)}</span>
      <span className="mes-folha-ano" title={variante ?? undefined}>{variante ?? (mes.chave === SEM_PERIODO ? "" : mes.chave.slice(0, 4))}</span>
      <span className="maco-capa-sumario">
        {lado(c.banco, "banco")}
        {lado(c.sistema, "sistema")}
      </span>
      {acerto !== null && (
        <>
          <span className="mes-folha-taxa">
            {formatarPercentual(acerto)} <span className="maco-capa-bateu">bateu</span>
          </span>
          <span className="vg-progresso">
            <span className="vg-progresso-feito" style={{ "--feito": `${acerto}%` } as CSSProperties} />
          </span>
        </>
      )}
    </span>
  );
}

/** O painel do maço: a conciliação do mês, com a ação que a pessoa mais quer, abrir a que vale. */
function PainelDaConciliacao({
  mes,
  c,
  fechado,
  arquivos,
  mesesFechados,
  semPares,
  aoExcluir,
}: {
  mes: Mes;
  c: Conciliacao;
  fechado: boolean | null;
  arquivos: ArquivoExtrato[];
  mesesFechados: string[] | null;
  semPares: boolean;
  aoExcluir: (nome: string) => void;
}) {
  const emUso = c.sistema;
  const rodada = emUso?.ultimaRodada ?? c.banco?.ultimaRodada;
  const completa = c.banco?.resultado && c.sistema;
  // incompleto não é beco sem saída: concilia o arquivo que existe com o do outro lado
  const semPar = c.banco && c.sistema ? null : (c.banco ?? c.sistema);
  const conciliavel = semPar && !semPar.conciliado && lido(semPar) ? semPar : null;
  const vazio = !semPares ? "Não enviado" : parNaoLido(c) ? "Não carregado" : "Não conciliado";
  return (
    <section className="extrato-painel" aria-label="Conciliação selecionada" data-tutorial="painel">
      <h6 style={{ margin: 0 }}>Conciliação · {seloDoMaco(c, fechado, semPares).rotulo.toLowerCase()}</h6>
      <div className="extrato-painel-topo">
        <h3 className="extrato-painel-nome">{mes.titulo}</h3>
      </div>
      {rodada && <ResultadoDaRodada rodada={rodada} />}
      <dl className="extrato-campos">
        <div>
          <dt>Banco</dt>
          <dd className="extrato-par">
            <IconeOrigem origem="banco" tamanho={14} />
            {c.banco?.nome ?? vazio}
          </dd>
        </div>
        <div>
          <dt>Sistema em uso</dt>
          <dd className="extrato-par">
            <IconeOrigem origem="sistema" tamanho={14} />
            {emUso ? (c.anteriores.length > 0 ? `${emUso.nome} (R${numeroDaVersao(emUso)})` : emUso.nome) : vazio}
          </dd>
        </div>
        {emUso && c.anteriores.length > 0 && !semPares && (
          <div>
            <dt>Versões do sistema</dt>
            <dd>{`${c.anteriores.length + 1} enviadas`}</dd>
          </div>
        )}
        {rodada && (
          <div>
            <dt>Tolerância usada</dt>
            <dd>{tolerancia(rodada.toleranciaDias)}</dd>
          </div>
        )}
      </dl>
      {conciliavel && <ConciliarArquivo key={conciliavel.id} arquivo={conciliavel} arquivos={arquivos} mesesFechados={mesesFechados} />}
      <div className="extrato-abrir maco-acoes">
        {completa && (
          <Link href={c.banco!.resultado!} className="btn btn-primary">
            Abrir a conciliação <ArrowRight size={16} aria-hidden />
          </Link>
        )}
        {/* só com o mês sabidamente aberto: fechado, o backend recusa (409); sem saber, nunca supõe aberto (#457) */}
        {c.banco && emUso && fechado === false && (
          <Link href={caminhoDoReenvio(c.banco.id, emUso.id)} className="btn btn-secondary">
            <Upload size={16} aria-hidden /> Enviar nova versão do sistema
          </Link>
        )}
        {completa && fechado && (
          <p className="vg-nota maco-nota">
            Mês fechado: para enviar nova versão, reabra em <Link href={caminhoDoFechamento(mes.chave)}>Fechamentos</Link>.
          </p>
        )}
        {/* o conciliável já avisa pelo banco escolhido no seletor */}
        {!completa && !conciliavel && !parNaoLido(c) && fechado && <MesFechadoParaConciliar mes={mes.chave} />}
        {completa && fechado === null && <p className="vg-nota maco-nota">Não deu para saber se o mês está fechado; enviar nova versão fica para depois.</p>}
        {completa && <span className="extrato-abrir-dica">Abre sempre a versão em uso. Clique duas vezes no maço para ir direto.</span>}
      </div>
      {semPar && <ExcluirExtrato arquivo={semPar} aoExcluir={aoExcluir} />}
    </section>
  );
}

export function Galeria({
  arquivos,
  mesesFechados = null,
  paresIncompletos = false,
}: {
  arquivos: ArquivoExtrato[];
  mesesFechados?: string[] | null;
  /** As conciliações (`/execucoes`) ou a lista de arquivos não vieram inteiras: um arquivo pode aparecer sem o par. */
  paresIncompletos?: boolean;
}) {
  const router = useRoteador();
  // O histórico também denuncia uma lista incompleta quando não veio a versão em uso.
  const meses = useMemo(() => porMes(arquivos), [arquivos]);
  const semPares = paresIncompletos || meses.some((mes) => mes.conciliacoes.some((c) => !c.sistema && c.anteriores.length > 0));
  // só com tudo lido dá para dizer que o lado sem arquivo não foi enviado (#457)
  const ladoVazio = (c: Conciliacao) => (!semPares ? "não enviado" : parNaoLido(c) ? "não carregado" : "não conciliado");
  // aqui, e não no painel, que é outro a cada arquivo: reabrir um já lido não volta ao servidor
  const [lerMotivos] = useState(criarLeitorDeMotivos);
  const [filtro, setFiltro] = useFiltroNaUrl("filtro", FILTROS.map((item) => item.id), "todos");
  const filtroAtual = FILTROS.find((item) => item.id === filtro);
  const [termo, setTermo] = useState("");
  const termoLimpo = termo.trim();
  const campoBusca = useRef<HTMLInputElement>(null);
  const [agrupamento, escolherAgrupamento] = useAgrupamento("extratos", AGRUPAMENTOS, "ano");
  const [fechados, setFechados] = useState<ReadonlySet<string>>(new Set());
  const fechadoEm = (mes: Mes): boolean | null => (mesesFechados === null ? null : mesesFechados.includes(mes.chave));

  const visiveis = buscarMacos(
    meses.flatMap((mes) => mes.conciliacoes.filter((c) => passaNoFiltro(c, filtro, fechadoEm(mes))).map((c) => ({ mes, c }))),
    termo,
  );
  const contar = (f: Filtro) => meses.reduce((soma, mes) => soma + mes.conciliacoes.filter((c) => passaNoFiltro(c, f, fechadoEm(mes))).length, 0);

  // o que o painel mostra: a conciliação de um maço, ou um arquivo escolhido numa folha
  const [focoNoMaco, setFocoNoMaco] = useState<string | null>(visiveis[0]?.c.chave ?? null);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  // a faixa aberta (uma por vez) e a que está fechando, que fica 220ms marcada para o CSS encolher
  const [espalhado, setEspalhado] = useState<string | null>(null);
  const [fechando, setFechando] = useState<string | null>(null);
  // um objeto a cada exclusão: dois arquivos de mesmo nome dão dois avisos
  const [excluido, setExcluido] = useState<{ nome: string } | null>(null);
  const avisoDaExclusao = useRef<HTMLParagraphElement>(null);
  // o botão que tinha o foco saiu com o extrato
  useEffect(() => avisoDaExclusao.current?.focus(), [excluido]);
  const aoExcluir = (nome: string) => setExcluido({ nome });

  const daChave = (chave: string | null) => visiveis.find(({ c }) => c.chave === chave);
  // o maço clicado primeiro: o mesmo extrato do sistema pode estar em mais de um (#681)
  const doArquivo = [daChave(focoNoMaco), ...visiveis].find((v) => v && arquivosDoMaco(v.c).some((a) => a.id === selecionado)) ?? null;
  const arquivoAberto = (doArquivo && arquivosDoMaco(doArquivo.c).find((a) => a.id === selecionado)) ?? null;
  // o filtro ou a busca pode esconder o que estava no painel: ele passa ao primeiro maço à vista
  const macoNoPainel = arquivoAberto ? null : (daChave(focoNoMaco) ?? visiveis[0] ?? null);

  const area = useRef<HTMLDivElement>(null);
  // estável: recriado a cada render, o efeito da troca rodava de novo e a limpeza dele cancelava a animação
  const [painel] = useState(() => ({ get current() { return area.current?.querySelector<HTMLElement>(":scope > .extrato-painel") ?? null; } }) as RefObject<HTMLElement | null>);
  // a chave diz o que está no painel: o maço usa o id do banco, igual ao do arquivo do banco
  useTrocaSuave(painel, arquivoAberto ? `arquivo:${arquivoAberto.id}` : `maco:${macoNoPainel?.c.chave}`);

  const lista = useRef<HTMLDivElement>(null);
  useTrocaSuave(lista, `${filtro}:${agrupamento}`);

  // o painel troca como transição: a faixa que abre pinta primeiro, e o painel vem logo atrás (com a CPU lenta, o
  // clique no maço esperava os dois juntos, ~200ms)
  function mostrarMaco(chave: string) {
    startTransition(() => {
      setSelecionado(null);
      setFocoNoMaco(chave);
    });
  }
  function escolherArquivo(a: ArquivoExtrato, chave: string) {
    setSelecionado(a.id);
    setFocoNoMaco(chave);
    mostrarPainelDoEscolhido();
  }
  function fecharFaixa(chave: string) {
    setFechando(chave);
    window.setTimeout(() => {
      setEspalhado((atual) => (atual === chave ? null : atual));
      setFechando(null);
    }, 220);
  }
  function aoClicarNoMaco(chave: string) {
    const aberta = espalhado === chave;
    // com a faixa aberta e o painel num arquivo, o clique volta o painel à conciliação sem fechar a faixa (fechava,
    // e a pessoa perdia as folhas que estava olhando); fecha só no clique seguinte
    if (aberta && arquivoAberto) mostrarMaco(chave);
    else {
      if (aberta) fecharFaixa(chave);
      else setEspalhado(chave);
      mostrarMaco(chave);
    }
    mostrarPainelDoEscolhido();
  }
  // Esc fecha a faixa e devolve o foco ao maço dela. Na janela toda, não só na área: ao voltar o painel à
  // conciliação, o botão "← Conciliação de" sai da tela e o foco cai no corpo da página. Com uma janela aberta
  // (dialog), o Esc é dela.
  useEffect(() => {
    if (!espalhado) return;
    const chave = espalhado;
    function aoTeclar(evento: globalThis.KeyboardEvent) {
      if (evento.key !== "Escape" || evento.defaultPrevented || document.querySelector("dialog[open]")) return;
      setFechando(chave);
      window.setTimeout(() => {
        setEspalhado((atual) => (atual === chave ? null : atual));
        setFechando(null);
      }, 220);
      document.getElementById(`maco-${chave}`)?.focus();
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [espalhado]);

  const folhaEspalhada = ({ a, chave, papel, data, emUso, i }: { a: ArquivoExtrato; chave: string; papel: string; data: string; emUso?: boolean; i: number }) => {
    const s = situacao(a);
    const anterior = versaoAnterior(a) !== null;
    return (
      <button
        type="button"
        className="extrato-cartao maco-solta"
        data-tom={s.tom}
        data-anterior={anterior || undefined}
        data-em-uso={emUso || undefined}
        aria-pressed={arquivoAberto?.id === a.id}
        style={{ "--i": i } as CSSProperties}
        onClick={() => escolherArquivo(a, chave)}
        onDoubleClick={() => a.resultado && router.push(a.resultado)}
      >
        <FolhaDoArquivo arquivo={a} rotulo={papel} />
        <span className="extrato-nome extrato-nome-arquivo">
          <IconeOrigem origem={a.origem} tamanho={14} />
          <NomeDoArquivo nome={a.nome} />
        </span>
        <span className="extrato-meta">{data}</span>
        <span className="maco-selos">
          {emUso && <span className="selo selo-ok">Em uso</span>}
          {(s.tom !== "ok" || !emUso) && <Selo selo={{ rotulo: s.tom === "neutro" && anterior ? "Substituída" : s.curto ?? s.rotulo, tom: s.tom }} />}
        </span>
      </button>
    );
  };

  const maco = ({ mes, c }: { mes: Mes; c: Conciliacao }) => {
    const todos = arquivosDoMaco(c);
    const aberta = espalhado === c.chave;
    const fechado = fechadoEm(mes);
    const versoes = versoesDoSistema(c);
    return (
      <Fragment key={c.chave}>
        <button
          ref={chegarNaRolagem}
          id={`maco-${c.chave}`}
          type="button"
          className="extrato-cartao maco"
          data-tom={seloDoMaco(c, fechado, semPares).tom}
          aria-expanded={aberta}
          aria-controls={aberta ? `maco-${c.chave}-faixa` : undefined}
          onClick={() => aoClicarNoMaco(c.chave)}
          onDoubleClick={() => c.banco?.resultado && c.sistema && router.push(c.banco.resultado)}
        >
          <span className="maco-pilha">
            {todos.slice(1, 4).map((a, i) => (
              <span key={a.id} className="extrato-folha maco-atras" data-origem={a.origem} style={{ "--i": i + 1 } as CSSProperties} aria-hidden="true" />
            ))}
            <CapaDoMaco mes={mes} c={c} semPares={semPares} />
          </span>
          {/* a capa é desenho (aria-hidden): o nome do botão vem daqui */}
          <span className="sr-only">
            {mes.titulo}
            {/* dois maços no mesmo mês (duas contas): o nome do banco os separa também para o leitor de tela */}
            {varianteDoMaco(mes, c) && `, ${varianteDoMaco(mes, c)}`}: {c.banco && c.sistema ? "banco e sistema" : `${semPares ? "" : "só "}${c.banco ? "o banco" : "o sistema"}`}, {todos.length} {todos.length === 1 ? "arquivo" : "arquivos"}.
          </span>
          <Selo selo={seloDoMaco(c, fechado, semPares)} />
        </button>
        {/* a faixa ocupa a linha inteira; com grid-auto-flow: dense, os maços seguintes voltam a preencher a fileira
            de cima, e ela abre logo abaixo da fileira do maço */}
        {aberta && (
          <div className="maco-envelope" data-fechando={fechando === c.chave || undefined}>
            <div id={`maco-${c.chave}-faixa`} className="maco-mesa" role="group" aria-label={`Arquivos de ${mes.titulo}`}>
              <div className="maco-mesa-dentro">
                <p className="maco-mesa-titulo">
                  {mes.titulo} · {todos.length} {todos.length === 1 ? "arquivo" : "arquivos"}
                </p>
                <div className="maco-linha-do-tempo">
                  <div className="maco-coluna">
                    <span className="rotulo">Banco</span>
                    {c.banco ? (
                      folhaEspalhada({ a: c.banco, chave: c.chave, papel: "Banco", data: `Enviado em ${diaEMes(c.banco.enviadoEm)}`, i: 0 })
                    ) : (
                      <span className="maco-vazio">Extrato do banco {ladoVazio(c)}</span>
                    )}
                  </div>
                  <div className="maco-coluna maco-coluna-sistema">
                    <span className="rotulo">{versoes.length > 1 && !semPares && c.sistema ? "Sistema · da primeira versão à em uso →" : "Sistema"}</span>
                    {/* no celular a fila rola de lado: abre na ponta, com a versão em uso à vista */}
                    <div className="maco-versoes" ref={(fila) => {
                        // só ao abrir: a cada render, a fila voltaria à ponta quando a pessoa escolhe uma folha
                        if (fila && !fila.dataset.naPonta) {
                          fila.scrollLeft = fila.scrollWidth;
                          fila.dataset.naPonta = "";
                        }
                      }}>
                      {versoes.map((a, k) => (
                        <Fragment key={a.id}>
                          {k > 0 && <span className="rodadas-fio maco-fio" style={{ "--ordem": k } as CSSProperties} aria-hidden="true" />}
                          {folhaEspalhada({
                            a,
                            chave: c.chave,
                            papel: versoes.length > 1 ? `Sistema · R${numeroDaVersao(a)}` : "Sistema",
                            data: versoes.length > 1 ? `R${numeroDaVersao(a)} · ${diaEMes(a.enviadoEm)}` : `Enviado em ${diaEMes(a.enviadoEm)}`,
                            emUso: versoes.length > 1 && a === c.sistema,
                            i: k + 1,
                          })}
                        </Fragment>
                      ))}
                      {versoes.length === 0 && <span className="maco-vazio">Extrato do sistema {ladoVazio(c)}</span>}
                      {!c.sistema && versoes.length > 0 && <span className="maco-vazio">Versão em uso não carregada</span>}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </Fragment>
    );
  };

  const anos: { ano: string; itens: { mes: Mes; c: Conciliacao }[] }[] = [];
  for (const item of visiveis) {
    const ano = item.mes.chave === SEM_PERIODO ? "Sem período" : item.mes.chave.slice(0, 4);
    const grupo = anos.find((a) => a.ano === ano) ?? (anos.push({ ano, itens: [] }), anos[anos.length - 1]);
    grupo.itens.push(item);
  }
  // maços, e não conciliações: o incompleto também conta (#701)
  const resumo = (n: number) => `${formatarInteiro(n)} ${n === 1 ? "maço" : "maços"}`;

  return (
    <div className="extratos-corpo">
      {/* a faixa fica presa sob a barra do topo enquanto os maços rolam */}
      <FaixaFiltros tutorial="filtros">
        <div className="pills segmentado" role="group" aria-label="Filtrar extratos">
          {FILTROS.map((item) => (
            <button key={item.id} type="button" className="pill" aria-pressed={filtro === item.id} onClick={() => setFiltro(item.id)}>
              {item.rotulo}
              {/* os filtros contam maços, e sem as conciliações (`semPares`) cada arquivo vira um: o número seria falso (#457) */}
              {!semPares && ` (${contar(item.id)})`}
            </button>
          ))}
        </div>
        <div className="empresas-filtros">
          <input
            ref={campoBusca}
            type="search"
            className="input empresas-busca"
            aria-label="Buscar por arquivo ou mês"
            placeholder="Buscar por arquivo ou mês"
            autoComplete="off"
            value={termo}
            onChange={(evento) => {
              setTermo(evento.target.value);
              // um resultado dentro de um ano recolhido não apareceria
              setFechados(new Set());
            }}
            // com texto, o Esc limpa o campo: não fecha também a faixa aberta, que levaria o foco ao maço
            onKeyDown={(evento) => {
              if (evento.key === "Escape" && termo) evento.stopPropagation();
            }}
          />
          <AgruparPor id="extratos" opcoes={AGRUPAMENTOS} valor={agrupamento} onEscolher={escolherAgrupamento} />
        </div>
      </FaixaFiltros>

      {excluido && (
        // no <div>, o foco no aviso não para atrás da faixa grudada: a margem de rolagem vale para o que está dentro dos irmãos dela
        <div>
          <p ref={avisoDaExclusao} role="status" tabIndex={-1} className="mes-aviso">
            {excluido.nome} foi excluído.
          </p>
        </div>
      )}
      {semPares && (
        <p role="status" className="mes-aviso">
          Nem tudo carregou: alguns arquivos podem aparecer sem o par.{" "}
          <button type="button" className="btn btn-secondary" onClick={() => router.refresh()}>
            Tentar de novo
          </button>
        </p>
      )}
      {visiveis.length === 0 && termoLimpo ? (
        <div className="tabela-vazia">
          <p>
            {filtro === "todos"
              ? `Nenhum extrato bate com “${termoLimpo}”.`
              : `Nenhum extrato em “${filtroAtual?.rotulo}” bate com “${termoLimpo}”.`}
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
      ) : visiveis.length === 0 ? (
        <ListaVazia
          {...(semPares && filtro === "pendencia"
            ? { titulo: "Nem tudo carregou: não dá para dizer quais têm pendência." }
            : { titulo: filtroAtual?.vazio ?? "", texto: filtroAtual?.dica })}
        >
          {filtro !== "todos" && (
            <button type="button" className="btn btn-secondary" onClick={() => setFiltro("todos")}>
              Ver todos
            </button>
          )}
        </ListaVazia>
      ) : (
        <div className="extratos-area" ref={area}>
          <div ref={lista} className="grupos" data-tutorial="arquivos">
            {agrupamento === "nenhum" ? (
              <div className="maco-grade">{visiveis.map(maco)}</div>
            ) : (
              anos.map(({ ano, itens }) => (
                <Grupo key={ano} id={`extratos-${ano}`} titulo={ano} resumo={resumo(itens.length)} fechado={fechados.has(ano)} onAlternar={() => setFechados(alternarNoConjunto(ano))}>
                  <div className="maco-grade">{itens.map(maco)}</div>
                </Grupo>
              ))
            )}
          </div>
          {arquivoAberto && doArquivo ? (
            <Painel
              key={arquivoAberto.id}
              arquivo={arquivoAberto}
              arquivos={arquivos}
              mesesFechados={mesesFechados}
              lerMotivos={lerMotivos}
              antes={
                <button type="button" className="btn btn-ghost maco-voltar" onClick={() => mostrarMaco(doArquivo.c.chave)}>
                  <ArrowLeft size={15} aria-hidden /> Conciliação de {nomeDoMes(doArquivo.mes).toLowerCase()}
                </button>
              }
              aviso={(() => {
                const { c } = doArquivo;
                if (arquivoAberto.origem !== "sistema" || arquivoAberto === c.sistema) return null;
                if (!c.sistema) return <p className="maco-substituida">Esta versão foi substituída. A versão em uso não foi carregada.</p>;
                const lista = versoesDoSistema(c);
                const seguinte = lista[lista.indexOf(arquivoAberto) + 1];
                return (
                  <p className="maco-substituida">
                    <span>
                      {numeroDaVersao(seguinte) === numeroDaVersao(arquivoAberto) + 1
                        ? `Substituída pela R${numeroDaVersao(seguinte)} em ${diaEMes(seguinte.enviadoEm)}. `
                        : "Esta versão foi substituída. "}
                      A conciliação usa a R{numeroDaVersao(c.sistema)}.
                    </span>
                    <button type="button" className="btn btn-ghost maco-ir" onClick={() => escolherArquivo(c.sistema!, c.chave)}>
                      Ver a versão em uso <ArrowRight size={14} aria-hidden />
                    </button>
                  </p>
                );
              })()}
              excluir={<ExcluirExtrato arquivo={arquivoAberto} aoExcluir={aoExcluir} />}
            />
          ) : (
            macoNoPainel && <PainelDaConciliacao key={macoNoPainel.c.chave} mes={macoNoPainel.mes} c={macoNoPainel.c} fechado={fechadoEm(macoNoPainel.mes)} arquivos={arquivos} mesesFechados={mesesFechados} semPares={semPares} aoExcluir={aoExcluir} />
          )}
        </div>
      )}
    </div>
  );
}
