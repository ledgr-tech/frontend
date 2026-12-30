"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "@/lib/link-do-app";
import { useRoteador } from "@/lib/roteador";
import { useEmpresaAtiva } from "@/lib/empresa-ativa";
import { caminhoDaConciliacao, caminhoDoFechamento, caminhoDoOriginal } from "@/lib/caminhos";
import { avisarConciliacaoMudou } from "@/lib/eventos";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { useCobranca, useGuardaArquivoOriginal, usePodeFechar } from "../conta";
import { salvar } from "../conciliacoes/[id]/exportar-csv";
import { ArrowRight } from "lucide-react";
import { conciliar, type ArquivoExtrato, type ResumoDaRodada } from "../conciliacoes/acoes";
import { conteudo, situacao, versaoAnterior } from "./macos-modelo";
import { formatarDataHora, formatarInteiro, formatarPercentual } from "../dashboard/resumo";
import { tituloDaCompetencia } from "../fechamentos/fechamento";
import { IconeOrigem } from "../icone-origem";
import { formatarMoeda } from "@/lib/mock-data";
import { data, periodo, periodosSemDiaEmComum } from "../saldo";
import { BotaoFecharJanela, ModalDaTela } from "../empresas/modal-da-tela";
import { LinhasNaoLidas, type LeitorDeMotivos } from "./linhas-nao-lidas";

/**
 * O painel do arquivo de Extratos: o que aconteceu com ele (quanto bateu, período, conteúdo, saldo, par,
 * linhas não lidas), baixar o original e conciliar o que ainda não entrou numa conciliação. A tela, em maços,
 * está em macos.tsx; as regras, em macos-modelo.ts.
 *
 * Do painel do design ficaram de fora caminho, tamanho, hash, "enviado por",
 * "Abrir o arquivo" e "Copiar caminho": o backend não guarda nada disso.
 */

export const ORIGEM = { banco: "Extrato do banco", sistema: "Extrato do sistema" };

export function extensao(nome: string): string {
  const partes = nome.split(".");
  return partes.length > 1 ? partes[partes.length - 1].toUpperCase().slice(0, 4) : "ARQ";
}

/** Um número estável por arquivo, para a largura das linhas desenhadas não sortear a cada render. */
export function semente(id: string): number {
  let soma = 0;
  for (const letra of id) soma = (soma * 31 + letra.charCodeAt(0)) % 997;
  return soma;
}

/** Os que passam na condição e depois os outros, cada parte na ordem em que veio. */
function primeiro(arquivos: ArquivoExtrato[], condicao: (arquivo: ArquivoExtrato) => boolean): ArquivoExtrato[] {
  return [...arquivos.filter(condicao), ...arquivos.filter((arquivo) => !condicao(arquivo))];
}

export function Painel({
  arquivo,
  arquivos,
  mesesFechados,
  lerMotivos,
  antes,
  aviso,
  excluir,
}: {
  arquivo: ArquivoExtrato;
  arquivos: ArquivoExtrato[];
  mesesFechados: string[] | null;
  lerMotivos: LeitorDeMotivos;
  antes?: ReactNode;
  aviso?: ReactNode;
  excluir?: ReactNode;
}) {
  const selo = situacao(arquivo);
  const guardaOriginal = useGuardaArquivoOriginal();
  // o mesmo papel que fecha o mês; o backend responde 403 ao analista de qualquer jeito
  const podeBaixar = usePodeFechar();
  return (
    <section className="extrato-painel" aria-label="Arquivo selecionado" data-tutorial="painel">
      {antes}
      <h6 style={{ margin: 0 }}>Arquivo · {selo.rotulo.toLowerCase()}</h6>
      <div className="extrato-painel-topo">
        {/* antes do nome na leitura ("Itaú: extrato.ofx"), à direita na tela (order) */}
        <IconeOrigem origem={arquivo.origem} bancoCodigo={arquivo.bancoCodigo} tamanho={22} />
        <h3 className="extrato-painel-nome">{arquivo.nome}</h3>
      </div>
      {aviso}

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
              {periodo(arquivo.periodo.inicio, arquivo.periodo.fim)}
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
              <IconeOrigem origem={arquivo.origem === "banco" ? "sistema" : "banco"} bancoCodigo={arquivo.ultimaRodada.bancoCodigo} tamanho={14} />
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

      {arquivo.naoLidas > 0 && <LinhasNaoLidas arquivo={arquivo} ler={lerMotivos} />}

      {!arquivo.conciliado && lido(arquivo) && <ConciliarArquivo arquivo={arquivo} arquivos={arquivos} mesesFechados={mesesFechados} />}

      {excluir}

      {arquivo.resultado && (
        <div className="extrato-abrir">
          {/* a rodada substituída não é o caminho principal: em botão secundário, para ninguém abrir a velha achando que é a que vale */}
          <Link href={arquivo.resultado} className={versaoAnterior(arquivo) === null ? "btn btn-primary" : "btn btn-secondary"}>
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
export function tolerancia(dias: number): string {
  return dias === 0 ? "Mesmo dia" : `± ${dias} ${dias === 1 ? "dia" : "dias"}`;
}

/**
 * O que a conciliação do arquivo deu, das contagens de `/execucoes`: quanto bateu e quantas
 * divergências ainda pedem decisão (nem justificadas nem com o valor do banco aceito, a regra de
 * `pedeDecisao` e a das pendências da mesa de fechamentos).
 */
export function ResultadoDaRodada({ rodada }: { rodada: ResumoDaRodada }) {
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
export function lido(arquivo: ArquivoExtrato): boolean {
  return arquivo.situacao === "concluido" || arquivo.situacao === "concluido_com_erros";
}

/** O período do arquivo nos campos de `GET /extratos/{id}`, para a conferência ser a mesma da Nova conciliação. */
const comPeriodo = ({ periodo: dias }: ArquivoExtrato) => ({ periodo_inicio: dias?.inicio, periodo_fim: dias?.fim });

/** Com o mês fechado o backend recusa a conciliação (409): o caminho é reabrir. */
export function MesFechadoParaConciliar({ mes }: { mes: string }) {
  return (
    <p className="vg-nota maco-nota">
      Mês fechado: para conciliar, reabra em <Link href={caminhoDoFechamento(mes)}>Fechamentos</Link>.
    </p>
  );
}

/**
 * Um arquivo enviado que nunca entrou numa conciliação (revisão de 15/10): em vez de só dizer "Não
 * conciliado", o painel oferece conciliá-lo com um arquivo do outro lado que já está no Ledgr
 * (`POST /conciliacoes` com os dois ids), o do mesmo mês primeiro, sem enviar nada de novo.
 */
export function ConciliarArquivo({
  arquivo,
  arquivos,
  mesesFechados,
}: {
  arquivo: ArquivoExtrato;
  arquivos: ArquivoExtrato[];
  mesesFechados: string[] | null;
}) {
  const router = useRoteador();
  const outroLado = arquivo.origem === "banco" ? "sistema" : "banco";
  // do mesmo mês primeiro; no resto, a ordem de chegada (o enviado por último antes)
  const opcoes = useMemo(
    () =>
      primeiro(
        arquivos.filter((outro) => outro.origem === outroLado && lido(outro)),
        (outro) => outro.competencia === arquivo.competencia,
      ),
    [arquivos, arquivo, outroLado],
  );
  // o painel abre com a sugerida, e as outras, que podem ser centenas, entram logo em seguida
  const naLista = useDeferredValue(opcoes, opcoes.slice(0, 1));
  const [escolha, setEscolha] = useState<string | null>(null);
  // derivado: as opções podem chegar depois ("Tentar de novo"), e vale sempre a que está à vista
  const escolhido = opcoes.find((opcao) => opcao.id === escolha) ?? opcoes[0];
  const [enviando, setEnviando] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // 402: o teste acabou (spec 2026-10-15-primeiro-uso); o motivo vem com o caminho para os planos
  const [semPlano, setSemPlano] = useState(false);
  const cobranca = useCobranca();
  const emCurso = useRef(false);
  // quem saiu daqui durante a espera não é puxado para a comparação
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  // o mês da conciliação é o do extrato do banco, que aqui pode ser o escolhido no seletor (#701)
  const doBanco = arquivo.origem === "banco" ? arquivo : escolhido;
  const mes = (doBanco ?? arquivo).competencia;
  const aviso = mes && mesesFechados?.includes(mes) && <MesFechadoParaConciliar mes={mes} />;

  if (opcoes.length === 0) {
    return (
      <>
        <p className="vg-nota">{`Envie um extrato do ${outroLado} para conciliar este.`}</p>
        {aviso}
      </>
    );
  }

  const [banco, sistema] = arquivo.origem === "banco" ? [arquivo, escolhido] : [escolhido, arquivo];
  // a conferência da Nova conciliação (#676): com o mês errado ou com linhas de fora, conciliar não tem volta
  const periodos = periodosSemDiaEmComum(comPeriodo(banco), comPeriodo(sistema));
  const lidosEmParte = [banco, sistema].filter((lado) => lado.situacao === "concluido_com_erros");

  async function enviar() {
    if (emCurso.current) return;
    emCurso.current = true;
    setConferindo(false);
    setEnviando(true);
    setErro(null);
    let resposta: Awaited<ReturnType<typeof conciliar>>;
    try {
      resposta = await conciliar(banco.id, sistema.id);
    } catch {
      resposta = { ok: false, status: 0, erro: SEM_SERVIDOR };
    }
    if (resposta.ok) {
      avisarConciliacaoMudou();
      if (vivo.current) router.push(caminhoDaConciliacao(banco.id, sistema.id));
      else router.refresh();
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
        <select className="input" value={escolhido.id} onChange={(evento) => setEscolha(evento.target.value)}>
          {naLista.map((opcao) => (
            <option key={opcao.id} value={opcao.id}>
              {opcao.competencia ? `${opcao.nome} · ${tituloDaCompetencia(opcao.competencia).toLowerCase()}` : opcao.nome}
            </option>
          ))}
        </select>
      </label>
      {aviso}
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => (periodos || lidosEmParte.length > 0 ? setConferindo(true) : void enviar())}
        disabled={enviando}
        aria-busy={enviando || undefined}
      >
        {enviando ? "Conciliando…" : "Conciliar"}
      </button>
      {conferindo && (
        <ModalDaTela
          titulo={periodos ? "Os extratos são de períodos diferentes" : "Nem todas as linhas foram lidas"}
          aoFechar={() => setConferindo(false)}
        >
          {periodos && (
            <>
              <p className="dialog-body">
                Os períodos não têm nenhum dia em comum. Isso pode gerar divergências na conciliação.
              </p>
              <p className="dialog-body">
                <strong>{`Banco: ${periodos.banco}. Sistema: ${periodos.sistema}.`}</strong>
              </p>
            </>
          )}
          {lidosEmParte.map((lado) => (
            <p key={lado.id} className="dialog-body">
              <strong>
                {`Extrato do ${lado.origem}: ${formatarInteiro(lado.naoLidas)} ${lado.naoLidas === 1 ? "linha não lida" : "linhas não lidas"}.`}
              </strong>
            </p>
          ))}
          {lidosEmParte.length > 0 && (
            <p className="dialog-body">
              A conciliação usará somente as linhas válidas. O motivo de cada linha está no painel do arquivo.
            </p>
          )}
          <div className="dialog-actions">
            {/* o primeiro botão recebe o foco: um Enter a mais não concilia sem a pessoa ler */}
            <BotaoFecharJanela aoFechar={() => setConferindo(false)} className="btn btn-secondary">
              Voltar
            </BotaoFecharJanela>
            <button type="button" className="btn btn-primary" onClick={() => void enviar()}>
              {periodos ? "Conciliar mesmo assim" : "Continuar com linhas válidas"}
            </button>
          </div>
        </ModalDaTela>
      )}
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
