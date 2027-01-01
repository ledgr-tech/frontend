"use client";

import { useEffect, useRef, useState } from "react";
import { useEmpresasDaConta } from "@/lib/empresa-ativa";
import {
  dataDeAcesso,
  prazoValido,
  soPrazo,
  type Acesso,
  type Acessos,
  type MudancaAcesso,
  type Prazo,
  type Selecao,
} from "@/lib/acesso-empresa";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { formatarCnpj } from "@/lib/cnpj";
import { useContaInativa } from "../conta";
import { listarAcessos, alterarAcesso } from "../equipe/acoes";
import { combina } from "../seletor-de-empresa";
import { ModalDaTela, BotaoFecharJanela } from "./modal-da-tela";

const PRAZOS = [5, 7, 14];

function PrazoDoAcesso({ valor, mudar }: { valor: Prazo; mudar: (p: Prazo) => void }) {
  // o prazo digitado continua à vista quando o campo volta à tela
  const [personalizado, definir] = useState("prazo_dias" in valor && !PRAZOS.includes(valor.prazo_dias));
  return (
    <div className="acesso-linha">
      <label className="field">
        Prazo
        <select
          className="input"
          value={personalizado ? "outro" : "sem_prazo" in valor ? "sem" : valor.prazo_dias}
          onChange={(e) => {
            const v = e.target.value;
            definir(v === "outro");
            mudar(v === "sem" ? { sem_prazo: true } : { prazo_dias: v === "outro" ? 1 : Number(v) });
          }}
        >
          {PRAZOS.map((n) => (
            <option key={n} value={n}>
              {n} dias
            </option>
          ))}
          <option value="outro">Personalizado</option>
          <option value="sem">Sem prazo</option>
        </select>
      </label>
      {personalizado && "prazo_dias" in valor && (
        <label className="field">
          Dias (1 a 30)
          <input
            className="input"
            type="number"
            min={1}
            max={30}
            value={valor.prazo_dias || ""}
            onChange={(e) => mudar({ prazo_dias: Number(e.target.value) })}
          />
        </label>
      )}
    </div>
  );
}

export function EscolherEmpresas({
  valor,
  mudar,
  ativas = [],
}: {
  valor: Selecao;
  mudar: (v: Selecao) => void;
  ativas?: string[];
}) {
  const empresas = useEmpresasDaConta();
  const [busca, buscar] = useState("");
  const jaAtivas = new Set(ativas);
  const opcoes = empresas.filter((c) => !jaAtivas.has(c.id) && combina(c, busca));
  const ids = valor.empresa_ids;
  const selecionadas = new Set(ids);
  return (
    <div className="acesso-pilha">
      <input
        type="search"
        className="input"
        aria-label="Buscar empresas"
        placeholder="Buscar por nome ou CNPJ"
        value={busca}
        onChange={(e) => buscar(e.target.value)}
      />
      <div className="acesso-opcoes">
        {!opcoes.length && <p>Nenhuma empresa disponível para essa seleção.</p>}
        {opcoes.map((c) => (
          <label key={c.id} className="acesso-linha">
            <input
              type="checkbox"
              checked={selecionadas.has(c.id)}
              disabled={!selecionadas.has(c.id) && ids.length >= 100}
              onChange={(e) =>
                mudar({
                  ...valor,
                  empresa_ids: e.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id),
                })
              }
            />
            {c.nome} · {formatarCnpj(c.cnpj)}
          </label>
        ))}
      </div>
      <small>{ids.length} de até 100 empresas selecionadas</small>
      <PrazoDoAcesso valor={valor} mudar={(p) => mudar({ empresa_ids: ids, ...p })} />
    </div>
  );
}

const inicial: Selecao = { empresa_ids: [], prazo_dias: 7 };
// o botão usado sai da tela com o formulário ou a confirmação: o foco vai ao resultado
const focar = (resultado: HTMLElement | null) => resultado?.focus();
const nome = (a: Acesso) => a.empresa.nome_exibicao || a.empresa.razao_social;

export function GerenciarAcessos({
  usuario,
  aoFechar,
}: {
  usuario: { id: string; nome: string };
  aoFechar: (alterado: boolean) => void;
}) {
  const inativa = useContaInativa();
  const [dados, mostrar] = useState<Acessos>();
  const [versao, atualizar] = useState(0);
  const [erro, falha] = useState("");
  const [aviso, avisar] = useState("");
  const [ocupado, enviando] = useState(false);
  const [selecao, selecionar] = useState<Selecao>(inicial);
  const [estender, editar] = useState<string>();
  const [prazo, alterarPrazo] = useState<Prazo>({ prazo_dias: 7 });
  const [confirmacao, confirmar] = useState<{ texto: string; pedido: MudancaAcesso }>();
  /** O controle que abriu a confirmação: recebe o foco de volta em "Cancelar". */
  const origem = useRef<HTMLElement>(null);
  const fechar = () => aoFechar(versao > 0);

  useEffect(() => {
    let atual = true;
    listarAcessos(usuario.id)
      .then((r) => {
        if (!atual) return;
        if (r.ok) mostrar(r.dados);
        else falha(r.erro);
      })
      .catch(() => {
        if (atual) falha(SEM_SERVIDOR);
      });
    return () => {
      atual = false;
    };
  }, [usuario.id, versao]);

  async function salvar(pedido: MudancaAcesso) {
    if (ocupado) return;
    enviando(true);
    falha("");
    avisar("");
    confirmar(undefined);
    try {
      const r = await alterarAcesso(usuario.id, pedido);
      if (!r.ok) return falha(r.erro);
      avisar("Acesso atualizado.");
      editar(undefined);
      selecionar(inicial);
      mostrar(undefined);
      atualizar((n) => n + 1);
    } catch {
      falha(SEM_SERVIDOR);
    } finally {
      enviando(false);
    }
  }

  function linha(a: Acesso) {
    return (
      <div key={a.id} className="acesso-item">
        <strong>{nome(a)}</strong>
        <div>
          {a.situacao === "revogado" ? "Revogado" : a.situacao === "expirado" ? "Expirado" : "Ativo"}
          {a.expira_em
            ? ` · ${a.situacao === "expirado" ? "Venceu em" : "Até"} ${dataDeAcesso(a.expira_em)}`
            : " · Sem prazo"}
        </div>
        <small>
          Concedido por {a.concedido_por.nome} em {dataDeAcesso(a.concedido_em)}
        </small>
        {a.revogado_em && (
          <small>
            Revogado por {a.revogado_por?.nome} em {dataDeAcesso(a.revogado_em)}
          </small>
        )}
        <div className="acesso-linha">
          {a.situacao !== "revogado" && a.expira_em && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={inativa}
              onClick={() => {
                editar(a.id === estender ? undefined : a.id);
                alterarPrazo({ prazo_dias: 7 });
              }}
            >
              {estender === a.id ? "Cancelar extensão" : "Estender"}
            </button>
          )}
          {a.situacao === "ativo" && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={(e) => {
                origem.current = e.currentTarget;
                confirmar({
                  texto: `Revogar o acesso de ${usuario.nome} a ${nome(a)}?`,
                  pedido: { acao: "revogar", id: a.id },
                });
              }}
            >
              Revogar
            </button>
          )}
        </div>
        {!inativa && a.id === estender && (
          <>
            <PrazoDoAcesso valor={prazo} mudar={alterarPrazo} />
            <button
              className="btn btn-primary"
              disabled={!prazoValido(prazo)}
              onClick={() => salvar({ acao: "estender", id: a.id, prazo })}
            >
              Confirmar extensão
            </button>
          </>
        )}
      </div>
    );
  }

  const ativos = dados?.itens.filter((a) => a.situacao === "ativo") ?? [];
  const historico = dados?.itens.filter((a) => a.situacao !== "ativo") ?? [];
  return (
    <ModalDaTela titulo={`Acesso de ${usuario.nome}`} aoFechar={fechar} ocupado={ocupado} classe="acesso-modal">
      <div className="acesso-pilha">
        {inativa && <p className="vg-nota">Com a conta inativa, você só pode restringir ou revogar acessos.</p>}
        {aviso && <p ref={focar} tabIndex={-1} role="status">{aviso}</p>}
        {erro && <p ref={focar} tabIndex={-1} role="alert">{erro}</p>}
        {!dados &&
          (erro ? (
            <button
              className="btn btn-secondary"
              onClick={() => {
                falha("");
                atualizar((n) => n + 1);
              }}
            >
              Tentar de novo
            </button>
          ) : (
            <p role="status">Carregando acessos…</p>
          ))}
        {confirmacao && (
          <div className="acesso-pilha">
            <p role="alert">{confirmacao.texto}</p>
            <div className="acesso-linha">
              <button
                className="btn btn-secondary"
                autoFocus
                onClick={() => {
                  confirmar(undefined);
                  requestAnimationFrame(() => origem.current?.focus());
                }}
              >
                Cancelar
              </button>
              <button className="btn btn-primary" onClick={() => salvar(confirmacao.pedido)}>
                Confirmar
              </button>
            </div>
          </div>
        )}
        {/* escondida, e não desmontada: o botão que abriu a confirmação ainda existe para receber o foco */}
        {dados && (
          <fieldset className="acesso-pilha" hidden={!!confirmacao} disabled={ocupado}>
            <label className="acesso-linha">
              <input
                type="checkbox"
                checked={dados.restrito}
                disabled={inativa && dados.restrito}
                onChange={(e) => {
                  origem.current = e.currentTarget;
                  confirmar({
                    texto: e.target.checked
                      ? ativos.length
                        ? `Restringir a ${ativos.length} empresa(s) com acesso ativo? As demais deixarão de aparecer.`
                        : "Restringir sem acessos ativos? A pessoa ficará sem empresas."
                      : "Permitir acesso a todas as empresas? Os prazos individuais ficarão sem efeito.",
                    pedido: { acao: "restringir", restrito: e.target.checked },
                  });
                }}
              />
              Restringir às empresas liberadas
            </label>
            {!dados.restrito && (
              <p>
                Hoje esta pessoa vê todas as empresas.
                {!inativa && " Conceda os acessos antes de ligar a restrição."}
              </p>
            )}
            <details open={!inativa && !ativos.length}>
              <summary>Conceder acesso</summary>
              <fieldset className="acesso-pilha" disabled={inativa}>
                <EscolherEmpresas valor={selecao} mudar={selecionar} ativas={ativos.map((a) => a.empresa.id)} />
                <button
                  className="btn btn-primary"
                  disabled={!selecao.empresa_ids.length || !prazoValido(selecao)}
                  onClick={() =>
                    salvar({
                      acao: "conceder",
                      selecao: { empresa_ids: selecao.empresa_ids, ...soPrazo(selecao) },
                    })
                  }
                >
                  Conceder às selecionadas
                </button>
              </fieldset>
            </details>
            <h3>Acessos ativos ({ativos.length})</h3>
            {ativos.length ? ativos.map(linha) : <p>Nenhuma concessão ativa.</p>}
            <details>
              <summary>Histórico ({historico.length})</summary>
              {historico.length ? historico.map(linha) : <p>Nenhum acesso vencido ou revogado.</p>}
            </details>
          </fieldset>
        )}
        <BotaoFecharJanela className="btn btn-secondary" disabled={ocupado} aoFechar={fechar}>
          Fechar
        </BotaoFecharJanela>
      </div>
    </ModalDaTela>
  );
}
