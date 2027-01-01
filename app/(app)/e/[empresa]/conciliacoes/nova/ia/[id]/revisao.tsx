"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useRoteador } from "@/lib/roteador";
import { caminhoDaConciliacao } from "@/lib/caminhos";
import type { Falha } from "../../../acoes";
import { RetomarNovaVersao } from "./retomar-nova-versao";
import { formatarMoeda } from "@/lib/mock-data";
import { MensagemErro } from "../../../../../../../(auth)/_compartilhado/mensagem-erro";
import { formatarDataHora, formatarInteiro, plural } from "../../../../dashboard/resumo";
import { SEM_SALDO } from "../../../../saldo";
import { IconeOrigem } from "../../../../icone-origem";
import { AvisoDeContaInativa, useContaInativa } from "../../../../conta";
import {
  acrescentarLinhaAoRascunho,
  carregarRascunho,
  confirmarImportacao,
  concluirNovaVersaoIa,
  type ContextoNovaVersaoIa,
  corrigirLinhaDoRascunho,
  descartarImportacao,
  recuperarExtratoConfirmado,
  removerLinhaDoRascunho,
  type LinhaDoRascunho,
  type Rascunho,
  type ResumoDoRascunho,
} from "../acoes";
import { avisarConciliacaoMudou } from "@/lib/eventos";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";

type Campos = { data: string; valor: string; descricao: string };
const VAZIA: Campos = { data: "", valor: "", descricao: "" };
const LINHA_FORA_DA_TELA = "A linha foi acrescentada no fim do rascunho, mas não foi possível abrir a página dela.";
const FALHA_AO_ATUALIZAR_RESUMO = "A linha foi removida, mas não foi possível atualizar o resumo. Tente atualizar o resumo antes de confirmar.";

/**
 * A tela de conferência (#225), no molde da Nova conciliação (versão D, 30/10): a tabela do rascunho
 * dentro da folha do sistema, com corrigir e remover por ícone (remover pede confirmação na linha), e o painel ao lado com quantos
 * lançamentos, entradas, saídas e as ações Confirmar e Descartar (Descartar pede confirmação). Cada mudança vai ao backend na
 * hora e devolve o resumo recalculado; só "Confirmar" faz os lançamentos entrarem no sistema, e
 * "Descartar" apaga o rascunho. O rascunho vence em 7 dias. Acima de mil linhas a tabela tem páginas (#730):
 * o resumo e a confirmação continuam sendo do rascunho inteiro.
 */
export function Revisao({
  inicial,
  contexto,
}: {
  inicial: Rascunho;
  contexto?: ContextoNovaVersaoIa & { arquivoBanco: string };
}) {
  const roteador = useRoteador();
  const inativa = useContaInativa();
  const [linhas, setLinhas] = useState<LinhaDoRascunho[]>(inicial.itens);
  const [pagina, setPagina] = useState(inicial.pagina);
  const [abrindo, setAbrindo] = useState(false);
  const [resumo, setResumo] = useState<ResumoDoRascunho>(inicial.resumo);
  const [resumoDesatualizado, setResumoDesatualizado] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const [nova, setNova] = useState(false);
  const [confirmandoDescarte, setConfirmandoDescarte] = useState(false);
  // a linha em que "Remover" espera a confirmação: um clique no ícone ao lado do lápis não apaga nada
  const [removendo, setRemovendo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [falhaAoConciliar, setFalhaAoConciliar] = useState<Falha | null>(null);
  const [saindo, setSaindo] = useState(false);
  const trava = useRef(false);
  const comeco = useRef<HTMLDivElement>(null);
  const mesa = useRef<HTMLDivElement>(null);
  /** O `data-abre` do botão que abriu a edição ou a confirmação: recebe o foco de volta quando ela fecha. */
  const origem = useRef<string | null>(null);
  // quem saiu da tela durante a espera não é puxado de volta
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  const edicaoPendente = editando !== null || nova;
  const aberto = edicaoPendente || removendo !== null || confirmandoDescarte;

  // O botão usado sai da tela (ou desliga na espera) e o foco cai no body: volta ao de origem, ou, se a gravação
  // falhou e o formulário segue aberto, ao botão dele (WCAG 2.4.3). Quem já está em outro lugar fica onde está
  useEffect(() => {
    if (ocupado) return;
    const alvo = aberto ? "[data-retoma]" : origem.current && `[data-abre="${origem.current}"]`;
    const botao = alvo && mesa.current?.querySelector<HTMLElement>(`${alvo}:enabled`);
    // sem o resumo novo, os botões das linhas ficam desligados: o foco espera no "Atualizar resumo" e volta depois dele
    const destino = alvo ? botao || mesa.current?.querySelector<HTMLElement>("[data-atualiza]") : null;
    if (!aberto && (botao || !destino)) origem.current = null;
    if (document.activeElement === document.body) destino?.focus();
  }, [aberto, editando, nova, removendo, confirmandoDescarte, ocupado]);

  /** Uma chamada por vez: a trava fecha antes do primeiro await, como nos outros painéis. */
  async function executar(trabalho: () => Promise<string | null>) {
    if (trava.current) return;
    trava.current = true;
    setOcupado(true);
    setErro(null);
    try {
      const falha = await trabalho();
      if (falha) setErro(falha);
    } catch {
      setErro(SEM_SERVIDOR);
    } finally {
      trava.current = false;
      setOcupado(false);
    }
  }

  const salvar = (campos: Campos) =>
    executar(async () => {
      if (editando) {
        const r = await corrigirLinhaDoRascunho(inicial.id, editando, campos);
        if (!r.ok) return r.erro;
        setLinhas((atual) => atual.map((l) => (l.id === editando ? r.dados.linha : l)));
        setResumo(r.dados.resumo);
        setEditando(null);
      } else {
        const r = await acrescentarLinhaAoRascunho(inicial.id, campos);
        if (!r.ok) return r.erro;
        setResumo(r.dados.resumo);
        setNova(false);
        // a linha entra no fim do rascunho: fora desta página, a tela vai até ela
        const paginaDela = Math.ceil(r.dados.linha.numero / inicial.porPagina);
        if (paginaDela !== pagina) return abrir(paginaDela).then((falha) => falha && LINHA_FORA_DA_TELA, () => LINHA_FORA_DA_TELA);
        setLinhas((atual) => [...atual, r.dados.linha]);
      }
      return null;
    });

  /** Mostra uma página do rascunho, com o resumo de todas. Devolve o motivo se ela não veio: a atual fica na tela. */
  async function abrir(pedida: number): Promise<string | null> {
    const r = await carregarRascunho(inicial.id, pedida);
    if (!r.ok) return r.erro;
    setLinhas(r.dados.itens);
    setPagina(r.dados.pagina);
    setResumo(r.dados.resumo);
    setResumoDesatualizado(false);
    return null;
  }

  // a linha removida puxa a primeira da página seguinte, e só a releitura traz essa linha e a soma sem a que saiu
  const atualizarResumo = () =>
    abrir(pagina).then((falha) => falha && FALHA_AO_ATUALIZAR_RESUMO, () => FALHA_AO_ATUALIZAR_RESUMO);

  // a página atual conta mesmo que outra aba tenha encurtado o rascunho: sem ela a faixa sumiria, e a volta junto
  const paginas = Math.max(pagina, Math.ceil(resumo.quantidade / inicial.porPagina));
  const podeIrPara = (pedida: number) => !ocupado && !edicaoPendente && !saindo && pedida >= 1 && pedida <= paginas;

  function irPara(pedida: number) {
    if (!podeIrPara(pedida)) return;
    void executar(async () => {
      setRemovendo(null);
      setAbrindo(true);
      const falha = await abrir(pedida).finally(() => setAbrindo(false));
      if (!falha) comeco.current?.scrollIntoView?.({ block: "nearest" });
      return falha;
    });
  }

  const remover = (linha: LinhaDoRascunho) =>
    executar(async () => {
      const r = await removerLinhaDoRascunho(inicial.id, linha.id);
      if (!r.ok) return r.erro;
      // o botão de origem sai com a linha: o foco vai ao da que tomou o lugar dela
      const i = linhas.findIndex((l) => l.id === linha.id);
      const vizinha = linhas[i + 1] ?? linhas[i - 1];
      origem.current = vizinha ? `remover-${vizinha.id}` : "nova";
      setRemovendo(null);
      setLinhas((atual) => atual.filter((l) => l.id !== linha.id));
      setResumoDesatualizado(true);
      return atualizarResumo();
    });

  const confirmar = () =>
    executar(async () => {
      if (edicaoPendente || resumoDesatualizado || resumo.quantidade === 0 || saindo) return null;
      if (contexto) {
        const r = await concluirNovaVersaoIa(contexto, inicial.id);
        if (r.ok) {
          setSaindo(true);
          avisarConciliacaoMudou();
          if (vivo.current) roteador.replace(caminhoDaConciliacao(contexto.banco, r.dados.extratoId));
          return null;
        }
        if (r.status === 401) {
          setSaindo(true);
          if (vivo.current) roteador.push("/login");
          return null;
        }
        if (r.confirmada) {
          setFalhaAoConciliar(r);
          return null;
        }
        return r.erro;
      }
      let r;
      try {
        r = await confirmarImportacao(inicial.id);
      } catch {
        r = { ok: false, status: 0, erro: SEM_SERVIDOR } as const;
      }
      if (!r.ok && (r.status === 409 || r.status === 0)) {
        const confirmado = await recuperarExtratoConfirmado(inicial.id).catch(() => null);
        if (confirmado?.ok) {
          setSaindo(true);
          if (vivo.current) roteador.push(`/conciliacoes/nova?sistema=${confirmado.dados.extratoId}`);
          return null;
        }
        if (confirmado?.status === 401) {
          setSaindo(true);
          if (vivo.current) roteador.push("/login");
          return null;
        }
        // sem um extrato confirmado, vale a falha da confirmação, não a tentativa de recuperação
        return r.erro;
      }
      if (!r.ok) return r.erro;
      // segue para a Nova conciliação com o sistema já pronto: só falta enviar o extrato do banco
      setSaindo(true);
      if (vivo.current) roteador.push(`/conciliacoes/nova?sistema=${r.dados.extratoId}`);
      return null;
    });

  const descartar = () =>
    executar(async () => {
      const r = await descartarImportacao(inicial.id);
      if (!r.ok && r.status !== 404) return r.erro;
      if (vivo.current) roteador.push(contexto ? caminhoDaConciliacao(contexto.banco, contexto.sistemaAnterior) : "/conciliacoes/nova");
      return null;
    });

  const editar = useCallback((id: string) => {
    origem.current = `corrigir-${id}`;
    setEditando(id);
    setNova(false);
    setRemovendo(null);
    setConfirmandoDescarte(false);
    setErro(null);
  }, []);

  const pedirRemocao = useCallback((id: string | null) => {
    if (id) origem.current = `remover-${id}`;
    setRemovendo(id);
    setConfirmandoDescarte(false);
  }, []);

  function cancelar() {
    setEditando(null);
    setNova(false);
  }

  const primeira = (pagina - 1) * inicial.porPagina + 1;
  const lancamentos = plural(resumo.quantidade, "lançamento", "lançamentos");
  const avisoDeErro = erro && <MensagemErro id="erro-revisao-ia">{erro}</MensagemErro>;
  const dataBr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
  if (contexto && falhaAoConciliar) {
    return <RetomarNovaVersao contexto={contexto} importacaoId={inicial.id} falhaInicial={falhaAoConciliar} />;
  }

  const periodo =
    resumo.periodoInicio && resumo.periodoFim ? `${dataBr(resumo.periodoInicio)} a ${dataBr(resumo.periodoFim)}` : null;

  return (
    <div ref={mesa} className="nova-corpo conc-mesa">
      {/* a tabela do rascunho dentro da folha do sistema: é o que vai virar o extrato do sistema */}
      <div className="ia-rev">
        <div ref={comeco} className="ia-rev-cabeca">
          <span className="rotulo">
            <IconeOrigem origem="sistema" tamanho={13} />
            Relatório de lançamentos · rascunho
          </span>
          <span>{resumoDesatualizado ? "Resumo aguardando atualização" : `${lancamentos} lidos do arquivo da IA`}</span>
        </div>
        {/* uma faixa só, presa sob a barra do topo: no meio de mil linhas, trocar de página e o erro ficam à vista */}
        {paginas > 1 && (
          <nav className="paginacao ia-rev-paginas" aria-label="Páginas do rascunho">
            <span role="status" className="paginacao-conta">
              {abrindo
                ? "Carregando…"
                : !resumoDesatualizado &&
                  `Linhas ${formatarInteiro(primeira)} a ${formatarInteiro(primeira + linhas.length - 1)} de ${formatarInteiro(resumo.quantidade)}`}
            </span>
            <div className="paginacao-botoes">
              {/* aria-disabled, e não disabled: desligado, o botão perderia o foco na espera e na última página */}
              <button type="button" className="btn btn-secondary" onClick={() => irPara(pagina - 1)} aria-disabled={!podeIrPara(pagina - 1) || undefined} aria-describedby={edicaoPendente ? "ia-pagina-parada" : undefined}>
                Anterior
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => irPara(pagina + 1)} aria-disabled={!podeIrPara(pagina + 1) || undefined} aria-describedby={edicaoPendente ? "ia-pagina-parada" : undefined}>
                Próxima
              </button>
            </div>
            {edicaoPendente && (
              <p id="ia-pagina-parada" className="nova-nota">Salve ou cancele a edição da linha antes de trocar de página.</p>
            )}
            {avisoDeErro}
          </nav>
        )}
        <div className="ia-rolavel">
          <table className="table" aria-label="Linhas importadas">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Data</th>
                <th scope="col">Descrição</th>
                <th scope="col" className="rel-num">
                  Valor
                </th>
                <th scope="col">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((linha) =>
                editando === linha.id ? (
                  <FormularioDaLinha
                    key={linha.id}
                    titulo={`linha ${linha.numero}`}
                    inicial={{ data: linha.data, valor: linha.valor, descricao: linha.descricao }}
                    ocupado={ocupado}
                    inativa={inativa}
                    salvar={salvar}
                    cancelar={cancelar}
                  />
                ) : (
                  <LinhaEmLeitura
                    key={linha.id}
                    linha={linha}
                    bloqueada={ocupado || edicaoPendente || resumoDesatualizado || inativa}
                    ocupado={ocupado}
                    inativa={inativa}
                    editar={editar}
                    setRemovendo={pedirRemocao}
                    confirmarRemocao={removendo === linha.id ? () => remover(linha) : undefined}
                  />
                ),
              )}
              {nova && (
                <FormularioDaLinha
                  titulo="nova linha" inicial={VAZIA} ocupado={ocupado}
                  inativa={inativa} salvar={salvar} cancelar={cancelar}
                />
              )}
            </tbody>
          </table>
        </div>
        {((erro && paginas <= 1) || (!nova && !editando)) && (
          <div className="ia-rev-pe">
            {paginas <= 1 && avisoDeErro}
            {!nova && !editando && (
              <div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  data-abre="nova"
                  disabled={ocupado || resumoDesatualizado || inativa}
                  onClick={() => {
                    origem.current = "nova";
                    setNova(true);
                    setRemovendo(null);
                    setConfirmandoDescarte(false);
                    setErro(null);
                  }}
                >
                  <Plus size={16} aria-hidden="true" />
                  Acrescentar linha
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="conc-previa" aria-label="Resumo do rascunho">
        <span className="rotulo">{`Rascunho · vale até ${formatarDataHora(resumo.expiraEm).slice(0, 10)}`}</span>
        <h2 className="conc-previa-titulo">Confira antes de confirmar</h2>
        <div className="extrato-resultado" role="status">
          {resumoDesatualizado ? (
            <p>{ocupado ? "Atualizando resumo…" : "Atualize o resumo para conferir os totais antes de confirmar."}</p>
          ) : (
            <p className="conc-previa-numero">
              <strong>{formatarInteiro(resumo.quantidade)}</strong> {resumo.quantidade === 1 ? "lançamento" : "lançamentos"}
            </p>
          )}
        </div>
        {!resumoDesatualizado && (
          <dl className="conc-previa-dados">
            <dt>Entradas</dt>
            <dd>{formatarMoeda(Number(resumo.totalEntradas))}</dd>
            <dt>Saídas</dt>
            <dd>{formatarMoeda(Number(resumo.totalSaidas))}</dd>
            {periodo && (
              <>
                <dt>Período</dt>
                <dd>{periodo}</dd>
              </>
            )}
          </dl>
        )}
        {!resumoDesatualizado && resumo.saldoFinal !== undefined && (
          <p className="ia-rev-nota">
            {resumo.saldoFinal === null
              ? SEM_SALDO
              : `Saldo final do arquivo: ${formatarMoeda(Number(resumo.saldoFinal))}${resumo.saldoData ? ` em ${dataBr(resumo.saldoData)}` : ""}`}
          </p>
        )}
        <div className="conc-previa-acoes">
          {resumoDesatualizado && (
            <button type="button" className="btn btn-secondary" data-atualiza onClick={() => executar(atualizarResumo)} disabled={ocupado}>
              Atualizar resumo
            </button>
          )}
          <button
            type="button"
            className="btn nova-conciliar"
            onClick={confirmar}
            disabled={ocupado || saindo || edicaoPendente || resumoDesatualizado || resumo.quantidade === 0 || inativa}
            aria-describedby={edicaoPendente ? "ia-edicao-pendente" : undefined}
          >
            {resumoDesatualizado ? "Confirmar importação" : `Confirmar ${lancamentos}`}
            <ArrowRight aria-hidden="true" />
          </button>
          {edicaoPendente && (
            <p id="ia-edicao-pendente" className="nova-nota">Salve ou cancele a edição da linha antes de confirmar a importação.</p>
          )}
          {confirmandoDescarte ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={descartar} disabled={ocupado || inativa}>
                Descartar de vez
              </button>
              <button type="button" className="btn btn-ghost" autoFocus data-retoma onClick={() => setConfirmandoDescarte(false)}>
                Voltar
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              data-abre="descarte"
              onClick={() => {
                origem.current = "descarte";
                setRemovendo(null);
                setConfirmandoDescarte(true);
              }}
              disabled={ocupado || inativa}
            >
              Descartar importação
            </button>
          )}
        </div>
        <AvisoDeContaInativa />
        <p className="nova-nota">
          <ShieldCheck aria-hidden="true" />
          <span>
            {contexto
              ? `Ao confirmar, o Ledgr abre uma nova rodada com o mesmo extrato do banco (${contexto.arquivoBanco}).`
              : "Ao confirmar, as linhas entram como o extrato do sistema e você segue para enviar o extrato do banco."}
          </span>
        </p>
      </aside>
    </div>
  );
}

// As teclas só atualizam este formulário. A tela recebe os campos ao salvar.
function FormularioDaLinha({
  titulo, inicial, ocupado, inativa, salvar, cancelar,
}: {
  titulo: string;
  inicial: Campos;
  ocupado: boolean;
  inativa: boolean;
  salvar: (campos: Campos) => void;
  cancelar: () => void;
}) {
  // o valor vem do backend com ponto, e o exemplo do campo é com vírgula
  const [campos, setCampos] = useState<Campos>({ ...inicial, valor: inicial.valor.replace(".", ",") });
  return (
    <tr>
      <td />
      <td>
        <input className="input" type="date" autoFocus aria-label={`Data (${titulo})`} value={campos.data} disabled={inativa || ocupado} onChange={(e) => setCampos({ ...campos, data: e.target.value })} />
      </td>
      <td>
        <input className="input" aria-label={`Descrição (${titulo})`} value={campos.descricao} maxLength={500} disabled={inativa || ocupado} onChange={(e) => setCampos({ ...campos, descricao: e.target.value })} />
      </td>
      <td>
        <input className="input" inputMode="decimal" aria-label={`Valor (${titulo})`} placeholder="-120,50" value={campos.valor} disabled={inativa || ocupado} onChange={(e) => setCampos({ ...campos, valor: e.target.value })} />
      </td>
      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
        <button type="button" className="btn btn-primary" data-retoma onClick={() => salvar(campos)} disabled={ocupado || inativa}>
          Salvar
        </button>{" "}
        <button
          type="button"
          className="btn btn-ghost"
          disabled={ocupado}
          onClick={cancelar}
        >
          Cancelar
        </button>
      </td>
    </tr>
  );
}

const LinhaEmLeitura = memo(function LinhaEmLeitura({
  linha, bloqueada, ocupado, inativa, confirmarRemocao, setRemovendo, editar,
}: {
  linha: LinhaDoRascunho;
  bloqueada: boolean;
  ocupado: boolean;
  inativa: boolean;
  confirmarRemocao?: () => void;
  setRemovendo: (id: string | null) => void;
  editar: (id: string) => void;
}) {
  return (
    <tr>
      <td className="nova-apagado">{linha.numero}</td>
      <td>{linha.data.split("-").reverse().join("/")}</td>
      <td>{linha.descricao}</td>
      <td className="rel-num">{formatarMoeda(Number(linha.valor))}</td>
      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
        {confirmarRemocao ? (
          <>
            <button type="button" className="btn btn-perigo" aria-label={`Remover de vez a linha ${linha.numero}`} disabled={ocupado || inativa} onClick={confirmarRemocao}>
              Remover
            </button>{" "}
            {/* o ícone que trouxe até aqui sumiu: o foco vem para o que não apaga nada */}
            <button type="button" className="btn btn-ghost" aria-label={`Manter linha ${linha.numero}`} disabled={ocupado} autoFocus data-retoma onClick={() => setRemovendo(null)}>
              Manter
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              data-abre={`corrigir-${linha.id}`}
              aria-label={`Corrigir linha ${linha.numero}`}
              disabled={bloqueada}
              onClick={() => editar(linha.id)}
            >
              <Pencil size={16} aria-hidden="true" />
            </button>
            <button type="button" className="btn btn-ghost" data-abre={`remover-${linha.id}`} aria-label={`Remover linha ${linha.numero}`} disabled={bloqueada} onClick={() => setRemovendo(linha.id)}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </>
        )}
      </td>
    </tr>
  );
});
