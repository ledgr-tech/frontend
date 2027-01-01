"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "@/lib/link-do-app";
import { formatarMoeda, type LinhaComparacao } from "@/lib/mock-data";
import { formatarDataHora } from "../../dashboard/resumo";
import { situacaoDaLinha } from "./situacao";
import { parDoOutroLado } from "./par";
import { podeAceitarValor, pontasDoAceite, ResumoDoAceite } from "./aceite-do-valor";
import { IconeOrigem } from "../../icone-origem";
import { juntoComOutras, quemDecidiu } from "./cartao-lancamento";
import { cabeNaLinha } from "./painel-da-comparacao";
import { type Modo, type Rascunho } from "./rascunhos";
import { useFocoDoCampo } from "./foco-do-campo";
import { MensagemErro } from "@/app/(auth)/_compartilhado/mensagem-erro";
import { SeloIa } from "../../selo-ia";
import { useNome } from "../../conta";
import { aprovadaDepois, podeDesfazerAprovacao } from "@/lib/aprovacao";
import { ContadorDoLimite, DicaDoMotivo, LIMITE_DA_JUSTIFICATIVA, MotivosProntos } from "./dica-do-motivo";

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
export function EspiaDaLinha({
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
}: {
  linha: LinhaComparacao;
  /** A rodada das linhas na tela: diz se uma conferência ainda vale. */
  rodada: number;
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

  // o campo de justificar já está na janela quando ela abre: só os que abrem e fecham levam o foco
  useFocoDoCampo(dialogo, campo === "justificar" ? null : (campo ?? null), enviando);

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
        <span id={idTitulo} role="heading" aria-level={2} className="dialog-title">
          {linha.descricao}
        </span>
        <div style={{ display: "flex", gap: 16 }}>
          <div>
            <div className="rotulo-origem">
              <IconeOrigem origem="banco" tamanho={14} />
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
                <button type="button" className="btn btn-secondary" data-abre="rejeitar" disabled={enviando} onClick={() => rascunho.abrir("rejeitar")}>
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
              <button type="button" className="btn btn-secondary" data-abre="desfazerAprovacao" disabled={enviando} onClick={() => rascunho.abrir("desfazerAprovacao")}>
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
                  <button type="button" className="btn btn-secondary" data-seguro disabled={enviando} onClick={() => rascunho.abrir(null)}>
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
              <button type="button" className="btn btn-secondary" data-abre="desfazerAprovacao" disabled={enviando} onClick={() => rascunho.abrir("desfazerAprovacao")}>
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
                  <button type="button" className="btn btn-secondary" data-seguro disabled={enviando} onClick={() => rascunho.abrir(null)}>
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
            data-abre="aceitarValor"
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
          <button type="button" className="btn btn-secondary" data-descanso onClick={fechar}>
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
