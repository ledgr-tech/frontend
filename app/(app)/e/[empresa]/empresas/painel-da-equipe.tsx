"use client";

import Image from "next/image";
import { memo, useCallback, useId, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import type { Convite, Pessoa } from "@/lib/adaptadores";
import { useAcessoPorEmpresa } from "@/lib/empresa-ativa";
import { dataDeAcesso, prazoValido, type Selecao } from "@/lib/acesso-empresa";
import { EscolherEmpresas, GerenciarAcessos } from "./acessos";
import { iniciais } from "@/lib/iniciais";
import { situacaoDoLimite, textoDoLimite } from "@/lib/limites";
import { papeisQueConvida, podeConvidar, ROTULO_DO_PAPEL, type Papel } from "@/lib/papel";
import { useRoteador } from "@/lib/roteador";
import { MensagemErro } from "../../../../(auth)/_compartilhado/mensagem-erro";
import { EMAIL_VALIDO, MENSAGEM_EMAIL_INCOMPLETO } from "../../../../(auth)/_compartilhado/validacao";
import type { Resultado } from "../conciliacoes/acoes";
import { AvisoDeContaInativa, useContaInativa, useCobranca, useEmail, useLimites, usePapel } from "../conta";
import { cancelarConvite, convidar, reenviarConvite, removerPessoa, trocarPapel, type Equipe } from "../equipe/acoes";
import { FaixaDoPlano } from "./faixa-do-plano";
import { DESCRICAO_DO_PAPEL, MenuDePapel } from "./menu-de-papel";
import { NotaDePapel } from "./nota-de-papel";
import { BotaoFecharJanela, ModalDaTela } from "./modal-da-tela";
import type { EstadoDaEquipe } from "./use-equipe";
import { TransferirAdmin } from "./transferir-admin";
import { useTrocaSuave } from "@/lib/troca-suave";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";

/**
 * A aba Equipe da tela Empresas (spec 2026-10-22-empresas-na-configuracao, revisão de 23/10; as regras de
 * papel são as de 2026-10-16-equipe-e-convites): o admin convida gestor ou analista, o gestor convida só
 * analista, os dois cancelam convite; remover pessoas é do admin; o analista vê a lista. O backend
 * garante cada regra; aqui só some o que ele recusaria. A troca de papel é a parte C do #169.
 */

// abaixo disso o painel sobe para antes da lista (o mesmo corte do .conc-mesa em globals.css)
const PAINEL_AO_LADO = "(min-width: 1100px)";

// o foco vai ao aviso do topo: a pessoa ou o convite pode ter saído da lista com o botão que o tinha, e no celular o
// topo está fora da vista
const focar = (aviso: HTMLElement | null) => aviso?.focus();

export const PainelDaEquipe = memo(function PainelDaEquipe({
  estado,
  recarregar,
  aplicar,
  conviteAberto,
  aoFecharConvite,
}: {
  estado: EstadoDaEquipe;
  recarregar: () => void;
  aplicar: (depois: (equipe: Equipe) => Equipe) => void;
  /** O botão "Convidar pessoa" do cabeçalho da tela abre o painel do convite. */
  conviteAberto: boolean;
  aoFecharConvite: () => void;
}) {
  const papel = usePapel();
  const email = useEmail();
  const inativa = useContaInativa();
  const limites = useLimites();
  const cobranca = useCobranca();
  const router = useRoteador();
  /** A ação em curso: o id da pessoa ou do convite. Trava os botões dela. */
  const [emCurso, setEmCurso] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [erroDeAcao, setErroDeAcao] = useState("");
  // o menu de papel aberto (um por vez)
  const [menuAberto, setMenuAberto] = useState<string | null>(null);
  // o resultado da ação fica no painel da pessoa ou do convite: o topo da lista pode estar fora da vista
  const [erroNoPainel, setErroNoPainel] = useState<{ id: string; texto: string } | null>(null);
  const [reenviado, setReenviado] = useState<string | null>(null);
  // a pessoa que vai receber a administração (a janela de confirmação) e o aviso de que ela já a tem
  const habilitado = useAcessoPorEmpresa();
  const [acessos, gerenciar] = useState<Pessoa>();
  const [avisoPapel, avisar] = useState("");
  const [paraTransferir, setParaTransferir] = useState<{ id: string; nome: string } | null>(null);
  const [avisoDaTransferencia, setAvisoDaTransferencia] = useState("");
  // a pessoa ou o convite escolhido na lista, que o painel ao lado mostra
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const painel = useRef<HTMLElement>(null);
  /** O "Remover" ou o "Cancelar convite" do painel: recebe o foco de volta quando a confirmação fecha. */
  const pedido = useRef<HTMLButtonElement>(null);
  // antes do retorno de "carregando": o hook não pode depender de a equipe já ter chegado
  useTrocaSuave(painel, escolhida);
  const erroId = useId();

  /** O que toda ação faz com a resposta: 401 vai ao login, 403 avisa e relê a equipe. */
  async function agir<T>(
    id: string,
    acao: () => Promise<Resultado<T>>,
    depois: (equipe: Equipe, dados: T) => Equipe,
    aoConcluir?: (dados: T) => void,
  ) {
    if (emCurso) return;
    /** O botão da confirmação saiu da tela e o foco caiu no body. Quem já foi a outro lugar na espera fica onde está. */
    const focar = (alvo: HTMLElement | null | undefined) => {
      if (document.activeElement === document.body) alvo?.focus();
    };
    const confirmava = confirmando === id;
    setEmCurso(id);
    setErroDeAcao("");
    setErroNoPainel(null);
    setReenviado(null);
    const resposta = await acao().catch(
      (): Resultado<T> => ({ ok: false, status: 0, erro: SEM_SERVIDOR }),
    );
    // o foco precisa da tela já trocada: com a resposta lenta, um quadro de espera chega antes do React
    flushSync(() => {
      setEmCurso(null);
      setConfirmando(null);
      if (!resposta.ok) return;
      aplicar((equipe) => depois(equipe, resposta.dados));
      aoConcluir?.(resposta.dados);
    });
    if (resposta.ok) {
      // o painel passa a mostrar outra pessoa: o foco vai ao título, e não ao "Remover" dela
      if (confirmava) focar(painel.current?.querySelector("h2"));
      // os limites vêm do /me, lido uma vez por carregamento: a faixa e a barra se atualizam relendo a página
      router.refresh();
      return;
    }
    if (resposta.status === 401) {
      router.push("/login");
      return;
    }
    // a pessoa ou o convite pode ter saído da lista: a equipe se relê, e o aviso sobe ao topo
    if (resposta.status === 403 || resposta.status === 404) {
      setErroDeAcao(resposta.erro);
      recarregar();
      if (resposta.status === 403) router.refresh();
      return;
    }
    setErroNoPainel({ id, texto: resposta.erro });
    if (confirmava) focar(pedido.current);
  }

  function desistir() {
    setConfirmando(null);
    requestAnimationFrame(() => pedido.current?.focus());
  }

  /** Escolher outro papel troca na hora; o mesmo papel só fecha o menu. O erro fica na linha da pessoa. */
  async function mudarPapel(pessoa: { id: string; papel: Papel }, novo: "gestor" | "analista") {
    setMenuAberto(null);
    if (novo === pessoa.papel || emCurso || inativa) return;
    setEmCurso(pessoa.id);
    setErroNoPainel(null);
    const resposta = await trocarPapel(pessoa.id, novo).catch(
      (): Resultado<Pessoa> => ({ ok: false, status: 0, erro: SEM_SERVIDOR }),
    );
    setEmCurso(null);
    if (resposta.ok) {
      avisar(resposta.dados.aviso ?? "");
      aplicar((equipe) => ({ ...equipe, pessoas: equipe.pessoas.map((p) => (p.id === pessoa.id ? resposta.dados : p)) }));
      router.refresh();
      return;
    }
    if (resposta.status === 401) {
      router.push("/login");
      return;
    }
    // a pessoa saiu da conta ou o papel de quem decide mudou por fora: a equipe e o papel se relêem,
    // e o aviso sobe ao topo porque a linha da pessoa pode deixar de existir
    if (resposta.status === 403 || resposta.status === 404) {
      setErroDeAcao(resposta.erro);
      recarregar();
      if (resposta.status === 403) router.refresh();
      return;
    }
    setErroNoPainel({ id: pessoa.id, texto: resposta.erro });
  }

  const escolher = useCallback((id: string, novaEscolha: boolean) => {
    if (novaEscolha) {
      setConfirmando(null);
      setMenuAberto(null);
    }
    setEscolhida(id);
    // com o painel acima da lista, escolher sem ver o que mudou não diria nada
    if (!window.matchMedia?.(PAINEL_AO_LADO).matches) painel.current?.scrollIntoView?.({ block: "start" });
  }, []);

  if (typeof estado !== "object") {
    return (
      <div className="equipe-estado">
        {estado === "carregando" ? (
          <p className="empresas-nota">Carregando a equipe…</p>
        ) : estado === "sem-rota" ? (
          <p className="empresas-nota">A equipe ainda não está disponível.</p>
        ) : (
          <div className="equipe-falha">
            <p role="alert" className="empresas-nota">Não foi possível carregar a equipe.</p>
            <button type="button" className="btn btn-secondary" onClick={recarregar}>
              Tentar de novo
            </button>
          </div>
        )}
      </div>
    );
  }

  const gerencia = podeConvidar(papel);
  const limite = limites?.usuarios ?? null;
  const situacao = limite ? situacaoDoLimite(limite) : null;
  const convites = estado.convites ?? [];
  const visiveis = gerencia ? convites : [];
  // a escolhida que saiu da lista (removida, convite cancelado) dá lugar à primeira pessoa
  const atual =
    estado.pessoas.find((pessoa) => pessoa.id === escolhida) ?? visiveis.find((convite) => convite.id === escolhida) ?? estado.pessoas[0] ?? null;

  return (
    <div>
      {avisoPapel && <p role="status">{avisoPapel}</p>}
      {gerencia && habilitado && acessos && (
        <GerenciarAcessos usuario={acessos} aoFechar={alterado => {
          gerenciar(undefined);
          if (alterado) recarregar();
        }} />
      )}
      {gerencia && conviteAberto && (
        <ModalDaTela titulo="Convidar pessoa" aoFechar={aoFecharConvite}>
          <ConvidarPessoa
            papeis={papeisQueConvida(papel)}
            aoConvidar={(convite) => {
              aplicar((equipe) => comConvite(equipe, convite));
              router.refresh();
            }}
            aoFechar={aoFecharConvite}
            aoSairDaSessao={() => router.push("/login")}
            aoRecusar={(texto) => {
              aoFecharConvite();
              setErroDeAcao(texto);
              recarregar();
              router.refresh();
            }}
          />
        </ModalDaTela>
      )}

      {paraTransferir && (
        <ModalDaTela titulo="Transferir administração" aoFechar={() => setParaTransferir(null)}>
          <TransferirAdmin
            pessoa={paraTransferir}
            aoConcluir={(pessoas) => {
              aplicar((equipe) => ({ ...equipe, pessoas }));
              setAvisoDaTransferencia(`${paraTransferir.nome} agora é o administrador do escritório. Você é Gestor.`);
              setParaTransferir(null);
              router.refresh();
            }}
            aoFechar={() => setParaTransferir(null)}
            aoRecusar={(texto) => {
              setParaTransferir(null);
              setErroDeAcao(texto);
              recarregar();
              router.refresh();
            }}
            aoSairDaSessao={() => router.push("/login")}
            aoDivergir={() => router.refresh()}
          />
        </ModalDaTela>
      )}

      {avisoDaTransferencia && (
        <p className="equipe-feito" role="status">
          {avisoDaTransferencia}
        </p>
      )}

      {erroDeAcao && (
        <div ref={focar} tabIndex={-1} style={{ marginBottom: 14 }}>
          <MensagemErro id={erroId}>{erroDeAcao}</MensagemErro>
        </div>
      )}

      <div className="conc-mesa">
        <div className="empresas-lista" data-tutorial="equipe">
          <section aria-labelledby={`${erroId}-pessoas`}>
            <div className="conc-mes">
              <h2 id={`${erroId}-pessoas`} className="conc-mes-titulo">
                Com acesso
              </h2>
              <span className="conc-mes-meta">{`${estado.pessoas.length} ${estado.pessoas.length === 1 ? "pessoa" : "pessoas"}`}</span>
            </div>
            <div className="empresas-tabela">
              <table className="table tabela-escolha" aria-label="Pessoas com acesso">
                <thead>
                  <tr>
                    <th scope="col">Pessoa</th>
                    <th scope="col">Papel</th>
                  </tr>
                </thead>
                <tbody>
                  {estado.pessoas.map((pessoa) => (
                    <LinhaDaPessoa
                      key={pessoa.id}
                      pessoa={pessoa}
                      eu={pessoa.email.toLowerCase() === email.toLowerCase()}
                      selecionada={pessoa.id === atual?.id}
                      novaEscolha={pessoa.id !== escolhida}
                      salvando={emCurso === pessoa.id}
                      mostrarAcessos={gerencia && habilitado}
                      escolher={escolher}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {visiveis.length > 0 && (
            <section aria-labelledby={`${erroId}-convites`}>
              <div className="conc-mes">
                <h2 id={`${erroId}-convites`} className="conc-mes-titulo">
                  Convites pendentes
                </h2>
                <span className="conc-mes-meta">{`${visiveis.length} ${visiveis.length === 1 ? "convite" : "convites"}`}</span>
              </div>
              <div className="empresas-tabela">
                <table className="table tabela-escolha" aria-label="Convites pendentes">
                  <thead>
                    <tr>
                      <th scope="col">Convite</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiveis.map((convite) => (
                      <tr key={convite.id} className="equipe-pendente" aria-selected={convite.id === atual?.id} onClick={() => escolher(convite.id, convite.id !== escolhida)}>
                        <td>
                          <span className="equipe-quem-linha">
                            <span className="equipe-avatar" aria-hidden="true">
                              @
                            </span>
                            <span className="equipe-quem">
                              <span className="equipe-nome-linha">
                                <button
                                  type="button"
                                  className="tabela-escolha-botao equipe-nome"
                                  aria-pressed={convite.id === atual?.id}
                                  onClick={(evento) => {
                                    evento.stopPropagation();
                                    escolher(convite.id, convite.id !== escolhida);
                                  }}
                                >
                                  <EmailQuebravel email={convite.email} />
                                </button>
                              </span>
                              {habilitado && convite.acesso && <span>{convite.acesso.tipo === "todas" ? "Todas as empresas" :
                                `${convite.acesso.empresa_ids.length} empresa(s) · ${"sem_prazo" in convite.acesso ? "Sem prazo" : convite.acesso.prazo_dias + " dias"}`}</span>}
                              <span>{`${convite.papel ? `${ROTULO_DO_PAPEL[convite.papel]} · ` : ""}Enviado em ${convite.enviadoEm} · vale até ${convite.valeAte}`}</span>
                            </span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {!gerencia && (
            <NotaDePapel>Só o administrador e o gestor convidam pessoas; só o administrador remove.</NotaDePapel>
          )}

          {/* sem máximo no plano, a contagem só repetiria a do título da lista */}
          {gerencia && limite && limite.maximo !== null && (
            <FaixaDoPlano
              contagem={`${limite.usadas} de ${limite.maximo} ${limite.maximo === 1 ? "pessoa" : "pessoas"}`}
              usadas={limite.usadas}
              maximo={limite.maximo}
              aviso={textoDoLimite("usuarios", limite, cobranca) ?? "Os convites pendentes contam."}
              verPlanos={situacao === "no-limite" || situacao === "acima"}
            />
          )}
        </div>

        {/* uma região só, que fica entre a pessoa e o convite: montada já com o texto, ela não seria anunciada */}
        <p className="sr-only" aria-live="polite">{atual ? ("nome" in atual ? atual.nome : atual.email) : ""}</p>
        {atual && "nome" in atual ? (
          <PainelDaPessoa
            ref={painel}
            pedido={pedido}
            pessoa={atual}
            aoGerenciar={
              gerencia && habilitado && atual.papel === "analista"
                ? () => {
                    // a lista se relê ao fechar a janela, e o erro de antes tomaria o foco de novo
                    setErroDeAcao("");
                    gerenciar(atual);
                  }
                : undefined
            }
            eu={atual.email.toLowerCase() === email.toLowerCase()}
            papelDeQuemVe={papel}
            emCurso={emCurso}
            confirmando={confirmando === atual.id}
            menuAberto={menuAberto === atual.id}
            erro={erroNoPainel?.id === atual.id ? erroNoPainel.texto : null}
            erroId={`${erroId}-${atual.id}`}
            aoAlternarMenu={(abrir) => setMenuAberto(abrir ? atual.id : null)}
            aoEscolherPapel={(novo) => void mudarPapel(atual, novo)}
            aoTransferir={() => {
              setMenuAberto(null);
              setErroDeAcao("");
              setAvisoDaTransferencia("");
              setParaTransferir({ id: atual.id, nome: atual.nome });
            }}
            aoPedirRemocao={() => {
              setErroDeAcao("");
              setErroNoPainel(null);
              setConfirmando(atual.id);
            }}
            aoDesistir={desistir}
            aoRemover={() =>
              void agir(
                atual.id,
                () => removerPessoa(atual.id),
                (equipe) => ({ ...equipe, pessoas: equipe.pessoas.filter((p) => p.id !== atual.id) }),
              )
            }
          />
        ) : atual ? (
          <aside ref={painel} className="conc-previa" aria-label="Convite escolhido">
            <span className="rotulo">Convite pendente</span>
            <h2 className="conc-previa-titulo" tabIndex={-1}>
              <EmailQuebravel email={atual.email} />
            </h2>
            {atual.papel && DESCRICAO_DO_PAPEL[atual.papel] && (
              <div className="extrato-resultado">
                <p className="equipe-papel-texto">
                  <b>{`${ROTULO_DO_PAPEL[atual.papel]}.`}</b> {DESCRICAO_DO_PAPEL[atual.papel]}
                </p>
              </div>
            )}
            <dl className="conc-previa-dados">
              <dt>Enviado em</dt>
              <dd>{atual.enviadoEm}</dd>
              <dt>Vale até</dt>
              <dd>{atual.valeAte}</dd>
            </dl>
            {confirmando === atual.id ? (
              <div className="equipe-confirma">
                <span id={`${erroId}-confirma`}>O link do convite deixa de funcionar na hora.</span>
                <button
                  type="button"
                  className="btn btn-perigo"
                  disabled={emCurso !== null || inativa}
                  onClick={() =>
                    void agir(
                      atual.id,
                      () => cancelarConvite(atual.id),
                      (equipe) => ({ ...equipe, convites: (equipe.convites ?? []).filter((c) => c.id !== atual.id) }),
                    )
                  }
                >
                  Cancelar convite
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  autoFocus
                  aria-describedby={`${erroId}-confirma`}
                  disabled={emCurso !== null}
                  onClick={desistir}
                >
                  Voltar
                </button>
              </div>
            ) : (
              <div className="conc-previa-acoes">
                {atual.papel && (papel === "admin" || atual.papel === "analista") && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={emCurso !== null || inativa}
                    onClick={() =>
                      void agir(atual.id, () => reenviarConvite(atual.id), comConvite, (novo) => {
                        setEscolhida(novo.id);
                        setReenviado(novo.id);
                      })
                    }
                  >
                    Reenviar
                  </button>
                )}
                {(papel === "admin" || atual.papel === "analista") && (
                  <button
                    ref={pedido}
                    type="button"
                    className="btn btn-secondary"
                    disabled={emCurso !== null || inativa}
                    onClick={() => {
                      setErroDeAcao("");
                      setErroNoPainel(null);
                      setReenviado(null);
                      setConfirmando(atual.id);
                    }}
                  >
                    Cancelar convite
                  </button>
                )}
              </div>
            )}
            {reenviado === atual.id && (
              <p className="equipe-feito" role="status">
                {`Convite reenviado. O link novo vale até ${atual.valeAte}, e o anterior deixou de funcionar.`}
              </p>
            )}
            {erroNoPainel?.id === atual.id && <MensagemErro id={`${erroId}-${atual.id}`}>{erroNoPainel.texto}</MensagemErro>}
          </aside>
        ) : null}
      </div>
    </div>
  );
});

const LinhaDaPessoa = memo(function LinhaDaPessoa({
  pessoa, eu, selecionada, novaEscolha, salvando, mostrarAcessos, escolher,
}: {
  pessoa: Pessoa;
  eu: boolean;
  selecionada: boolean;
  // Sem escolha explícita, o painel mostra a primeira pessoa como selecionada.
  novaEscolha: boolean;
  salvando: boolean;
  mostrarAcessos: boolean;
  escolher: (id: string, novaEscolha: boolean) => void;
}) {
  return (
    <tr aria-selected={selecionada} onClick={() => escolher(pessoa.id, novaEscolha)}>
      <td>
        <span className="equipe-quem-linha">
          <span className="equipe-avatar" aria-hidden="true">
            {iniciais(pessoa.nome)}
          </span>
          <span className="equipe-quem">
            <span className="equipe-nome-linha">
              <button
                type="button"
                className="tabela-escolha-botao equipe-nome"
                aria-pressed={selecionada}
                onClick={(evento) => {
                  evento.stopPropagation();
                  escolher(pessoa.id, novaEscolha);
                }}
              >
                {pessoa.nome}
              </button>
              {eu && <span className="tag tag-outline">você</span>}
            </span>
            <span>
              <EmailQuebravel email={pessoa.email} />
            </span>
          </span>
        </span>
      </td>
      <td>
        {salvando ? "Salvando…" : ROTULO_DO_PAPEL[pessoa.papel]}
        {mostrarAcessos && pessoa.papel === "analista" && (
          <div className="acesso-resumo">
            {pessoa.acessoRestrito ? `${pessoa.acessosAtivos} ${pessoa.acessosAtivos === 1 ? "empresa" : "empresas"}` : "Todas as empresas"}
            {pessoa.acessoRestrito && pessoa.acessoVenceEm && ` · Próximo vencimento em ${dataDeAcesso(pessoa.acessoVenceEm)}`}
          </div>
        )}
      </td>
    </tr>
  );
});

/** A pessoa escolhida, ao lado da lista: o papel explicado e o que o admin pode fazer com ela. */
function PainelDaPessoa({
  aoGerenciar,
  ref,
  pedido,
  pessoa,
  eu,
  papelDeQuemVe,
  emCurso,
  confirmando,
  menuAberto,
  erro,
  erroId,
  aoAlternarMenu,
  aoEscolherPapel,
  aoTransferir,
  aoPedirRemocao,
  aoDesistir,
  aoRemover,
}: {
  ref: React.Ref<HTMLElement>;
  pedido: React.Ref<HTMLButtonElement>;
  aoGerenciar?: () => void;
  pessoa: Pessoa;
  eu: boolean;
  papelDeQuemVe: Papel;
  emCurso: string | null;
  confirmando: boolean;
  menuAberto: boolean;
  erro: string | null;
  erroId: string;
  aoAlternarMenu: (abrir: boolean) => void;
  aoEscolherPapel: (novo: "gestor" | "analista") => void;
  aoTransferir: () => void;
  aoPedirRemocao: () => void;
  aoDesistir: () => void;
  aoRemover: () => void;
}) {
  const inativa = useContaInativa();
  // só o admin troca papel e remove, e nunca a si mesmo nem outro admin
  const gerenciavel = papelDeQuemVe === "admin" && !eu && pessoa.papel !== "admin";
  const descricao = DESCRICAO_DO_PAPEL[pessoa.papel];
  return (
    <aside ref={ref} className="conc-previa" aria-label="Pessoa escolhida" data-tutorial="pessoa">
      <span className="rotulo">{ROTULO_DO_PAPEL[pessoa.papel]}</span>
      <h2 className="conc-previa-titulo equipe-previa-titulo" tabIndex={-1}>
        {pessoa.nome}
        {eu && <span className="tag tag-outline">você</span>}
      </h2>
      {descricao && (
        <div className="extrato-resultado">
          <p className="equipe-papel-texto">{descricao}</p>
        </div>
      )}
      <dl className="conc-previa-dados">
        <dt>E-mail</dt>
        <dd>
          <EmailQuebravel email={pessoa.email} />
        </dd>
      </dl>
      {aoGerenciar && <button type="button" className="btn btn-secondary" disabled={!!emCurso} onClick={aoGerenciar}>Gerenciar acesso</button>}
      {gerenciavel && confirmando ? (
        <div className="equipe-confirma">
          <span id={`${erroId}-confirma`}>
            {pessoa.nome} perde o acesso na hora. As chaves de API e as conexões com o ChatGPT e o Claude que criou param de funcionar, e os convites pendentes que mandou são cancelados. As decisões que registrou continuam no histórico com o nome da pessoa.
          </span>
          <button type="button" className="btn btn-perigo" disabled={emCurso === pessoa.id} onClick={aoRemover}>
            Remover
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            aria-describedby={`${erroId}-confirma`}
            disabled={emCurso === pessoa.id}
            onClick={aoDesistir}
          >
            Cancelar
          </button>
        </div>
      ) : (
        gerenciavel && (
          <>
            {pessoa.papel === "gestor" && (
              <p className="equipe-papel-texto">
                Se {pessoa.nome} virar Analista, as chaves de API e as conexões com o ChatGPT e o Claude que criou param de funcionar, e os convites pendentes que mandou são cancelados.
              </p>
            )}
            <div className="conc-previa-acoes equipe-previa-acoes">
              <MenuDePapel
                nome={pessoa.nome}
                papel={pessoa.papel}
                aberto={menuAberto}
                aoAlternar={aoAlternarMenu}
                salvando={emCurso === pessoa.id}
                desabilitado={emCurso !== null || inativa}
                aoEscolher={aoEscolherPapel}
                aoTransferir={aoTransferir}
              />
              <button ref={pedido} type="button" className="btn btn-secondary" disabled={emCurso !== null} onClick={aoPedirRemocao}>
                Remover
              </button>
            </div>
          </>
        )
      )}
      {erro && <MensagemErro id={erroId}>{erro}</MensagemErro>}
    </aside>
  );
}

/** O e-mail de quem convidar, o papel que terá (cada um explicado) e o retorno do backend, na janela do convite. */
function ConvidarPessoa({
  papeis,
  aoConvidar,
  aoFechar,
  aoSairDaSessao,
  aoRecusar,
}: {
  /** Os papéis que quem convida pode dar. */
  papeis: Papel[];
  aoConvidar: (convite: Convite) => void;
  aoFechar: () => void;
  aoSairDaSessao: () => void;
  aoRecusar: (texto: string) => void;
}) {
  const inativa = useContaInativa();
  const [email, setEmail] = useState("");
  // o padrão é o papel de menos poder: o último da lista (analista)
  const habilitado = useAcessoPorEmpresa();
  const [tipo, escolher] = useState<"todas" | "empresas">();
  const [selecao, selecionar] = useState<Selecao>({ empresa_ids: [], prazo_dias: 7 });
  const [escolhido, setEscolhido] = useState<Papel>(papeis[papeis.length - 1]);
  const [enviando, setEnviando] = useState(false);
  const [retorno, setRetorno] = useState<{ ok: boolean; texto: string; campo?: "email" | "acesso" } | null>(null);
  const campoEmail = useRef<HTMLInputElement>(null);
  const campoAcesso = useRef<HTMLFieldSetElement>(null);
  const campoId = useId();
  const retornoId = useId();

  function recusarEmail(texto: string) {
    setRetorno({ ok: false, texto, campo: "email" });
    campoEmail.current?.focus();
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando || inativa) return;
    if (!EMAIL_VALIDO.test(email.trim())) return recusarEmail(MENSAGEM_EMAIL_INCOMPLETO);
    if (habilitado && escolhido === "analista" && (!tipo || (tipo === "empresas" &&
        (!selecao.empresa_ids.length || !prazoValido(selecao))))) {
      setRetorno({ ok: false, texto: "Escolha o acesso e confira as empresas e o prazo.", campo: "acesso" });
      // o foco vai ao que falta: a escolha, as empresas (a busca) ou os dias do prazo
      const falta = !tipo ? "radio" : !selecao.empresa_ids.length ? "search" : "number";
      campoAcesso.current?.querySelector<HTMLInputElement>(`input[type="${falta}"]`)?.focus();
      return;
    }
    setEnviando(true);
    setRetorno(null);
    const pedido = escolhido === "analista"
      ? convidar(email, escolhido, habilitado && tipo === "empresas" ? { tipo, ...selecao } : { tipo: "todas" })
      : convidar(email, escolhido);
    const resposta = await pedido.catch(
      (): Awaited<typeof pedido> => ({ ok: false, status: 0, erro: SEM_SERVIDOR }),
    );
    setEnviando(false);
    if (resposta.ok) {
      setEmail("");
      escolher(undefined);
      selecionar({ empresa_ids: [], prazo_dias: 7 });
      setRetorno({ ok: true, texto: `Convite enviado para ${resposta.dados.email}. O link vale até ${resposta.dados.valeAte}.` });
      aoConvidar(resposta.dados);
      return;
    }
    if (resposta.status === 401) {
      aoSairDaSessao();
      return;
    }
    if (resposta.status === 403) {
      aoRecusar(resposta.erro);
      return;
    }
    // e-mail que já tem conta, ou que o backend não aceitou
    if (!resposta.campo && (resposta.status === 409 || resposta.status === 422)) return recusarEmail(resposta.erro);
    setRetorno({ ok: false, texto: resposta.erro });
  }

  return (
    <form className="equipe-convite" onSubmit={enviar} noValidate aria-label="Convidar pessoa">
      <div className="field">
        <label htmlFor={campoId}>E-mail da pessoa</label>
        <input
          ref={campoEmail}
          id={campoId}
          className="input"
          type="email"
          autoComplete="off"
          value={email}
          disabled={inativa}
          aria-invalid={retorno?.campo === "email" ? true : undefined}
          aria-describedby={retorno && retorno.campo !== "acesso" ? retornoId : undefined}
          onChange={(evento) => setEmail(evento.target.value)}
        />
        {/* junto do campo que recebe o foco: numa tela pequena, o fim do formulário fica fora da vista */}
        {retorno?.campo === "email" && <MensagemErro id={retornoId}>{retorno.texto}</MensagemErro>}
      </div>
      <div className="equipe-papeis">
        {papeis.map((papel) => (
          <button
            key={papel}
            type="button"
            className="equipe-papel-opcao"
            aria-pressed={escolhido === papel}
            disabled={papeis.length === 1 || inativa}
            onClick={() => { setEscolhido(papel); escolher(undefined); }}
          >
            <b>{ROTULO_DO_PAPEL[papel]}</b>
            <span>{DESCRICAO_DO_PAPEL[papel]}</span>
          </button>
        ))}
      </div>
      {habilitado && escolhido === "analista" && (
        <fieldset
          ref={campoAcesso}
          className="acesso-pilha"
          disabled={inativa || enviando}
          aria-describedby={retorno?.campo === "acesso" ? retornoId : undefined}
        >
          <legend>Empresas que o analista poderá acessar</legend>
          <label className="acesso-linha"><input type="radio" name="acesso" checked={tipo === "todas"} onChange={() => escolher("todas")} />Todas as empresas</label>
          <label className="acesso-linha"><input type="radio" name="acesso" checked={tipo === "empresas"} onChange={() => escolher("empresas")} />Só estas empresas</label>
          {tipo === "empresas" && <>
            <EscolherEmpresas valor={selecao} mudar={selecionar} />
            <small>O prazo começa quando a pessoa aceita o convite.</small>
          </>}
        </fieldset>
      )}
      {retorno && retorno.campo !== "email" &&
        (retorno.ok ? (
          <p id={retornoId} className="equipe-feito" role="status" style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Image src="/mascotes/mascote-envelope.png" alt="" width={555} height={720} sizes="44px" style={{ width: 44, height: "auto", flex: "none" }} />
            <span>{retorno.texto}</span>
          </p>
        ) : (
          <MensagemErro id={retornoId}>{retorno.texto}</MensagemErro>
        ))}
      <div className="equipe-convite-botoes">
        <button type="submit" className="btn btn-primary" disabled={enviando || inativa}>
          {enviando ? "Enviando…" : "Enviar convite"}
        </button>
        <BotaoFecharJanela aoFechar={aoFechar} className="btn btn-secondary">
          Fechar
        </BotaoFecharJanela>
        <span className="equipe-nota">O link vale por 7 dias.</span>
      </div>
      <AvisoDeContaInativa />
    </form>
  );
}

/** O convite novo no topo, no lugar do pendente para o mesmo e-mail, que o backend cancelou. */
function comConvite(equipe: Equipe, convite: Convite): Equipe {
  const email = convite.email.toLowerCase();
  return { ...equipe, convites: [convite, ...(equipe.convites ?? []).filter((c) => c.id !== convite.id && c.email.toLowerCase() !== email)] };
}

/** O e-mail quebra antes do "@" numa coluna estreita, em vez de no meio do domínio (M-03). */
function EmailQuebravel({ email }: { email: string }) {
  const arroba = email.indexOf("@");
  if (arroba <= 0) return email;
  return (
    <>
      {email.slice(0, arroba)}
      <wbr />
      {email.slice(arroba)}
    </>
  );
}
