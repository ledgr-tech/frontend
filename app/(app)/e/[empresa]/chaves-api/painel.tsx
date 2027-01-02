"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useEmpresaAtiva, useEmpresasDaConta } from "@/lib/empresa-ativa";
import { copiarOuSelecionar } from "@/lib/copiar";
import { enderecoExterno } from "@/lib/rotas";
import { MensagemErro } from "../../../../(auth)/_compartilhado/mensagem-erro";
import { formatarDataHora } from "../dashboard/resumo";
import { carregarChavesApi, criarChaveApi, revogarChaveApi, type ChaveApi, type ChavesDaApi } from "./acoes";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { AvisoDeContaInativa, useContaInativa } from "../conta";
import { Alvo, GuiaDePassos, Janela, Traco } from "../guia-de-passos";

type Estado =
  | { situacao: "carregando" }
  | { situacao: "falhou"; erro: string }
  | { situacao: "sem-rota" }
  | { situacao: "pronto"; dados: ChavesDaApi };

const FALHA_DE_REDE = SEM_SERVIDOR;

// a chave revogada sai da lista com o botão que tinha o foco: ele vai ao aviso do resultado
const focar = (aviso: HTMLElement | null) => aviso?.focus();

/**
 * Configurações › API (front #194): as chaves da API pública, só de leitura. Criar mostra o token uma
 * vez, com o aviso de copiar; revogar pede confirmação na própria linha. Só o admin e o gestor chegam
 * aqui (a seção some para o analista).
 */
export function PainelDeChavesApi() {
  const [estado, setEstado] = useState<Estado>({ situacao: "carregando" });
  // o token da chave recém-criada: some ao fechar a janela das Configurações ou em "Já guardei", e o
  // backend não o devolve de novo
  const [tokenNovo, setTokenNovo] = useState<{ nome: string; token: string } | null>(null);
  // o nome da que acabou de sair das ativas
  const [recemRevogada, setRecemRevogada] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const idFalha = useId();
  const botaoCriar = useRef<HTMLButtonElement>(null);
  const avisoDoLimite = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let vivo = true;
    carregarChavesApi()
      .then((resposta) => {
        if (!vivo) return;
        if (resposta.ok) setEstado({ situacao: "pronto", dados: resposta.dados });
        else if (resposta.status === 404) setEstado({ situacao: "sem-rota" });
        else setEstado({ situacao: "falhou", erro: resposta.erro });
      })
      .catch(() => vivo && setEstado({ situacao: "falhou", erro: FALHA_DE_REDE }));
    return () => {
      vivo = false;
    };
  }, [tentativa]);

  if (estado.situacao === "carregando") return <p className="cfg-valor" aria-busy="true">Carregando as chaves…</p>;
  if (estado.situacao === "sem-rota") return <p className="cfg-valor">A API pública ainda não está disponível nesta conta.</p>;
  if (estado.situacao === "falhou") {
    return (
      <div className="api-chaves">
        <MensagemErro id={idFalha}>{estado.erro}</MensagemErro>
        <div className="cfg-form-botoes">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setEstado({ situacao: "carregando" });
              setTentativa((n) => n + 1);
            }}
          >
            Tentar de novo
          </button>
        </div>
      </div>
    );
  }

  const { itens, endereco } = estado.dados;
  const ativas = itens.filter((chave) => !chave.revogadaEm);
  const revogadas = itens.filter((chave) => chave.revogadaEm);

  function trocar(alterar: (itensAtuais: ChaveApi[]) => ChaveApi[]) {
    setEstado((atual) =>
      atual.situacao === "pronto"
        ? { situacao: "pronto", dados: { ...atual.dados, itens: alterar(atual.dados.itens) } }
        : atual,
    );
  }

  const linha = (chave: ChaveApi) => (
    <LinhaDaChave
      key={chave.id}
      chave={chave}
      onRevogada={(revogadaEm) => {
        trocar((itensAtuais) => itensAtuais.map((item) => (item.id === chave.id ? { ...item, revogadaEm } : item)));
        setRecemRevogada(chave.nome);
      }}
    />
  );

  return (
    <div className="api-chaves">
      <GuiaDePassos
        rotulo="Como usar a API"
        passos={[
          {
            titulo: "Crie a chave",
            texto: "Dê o nome do sistema que vai usá-la e escolha as empresas que ela lê.",
            feito: ativas.length > 0,
            figura: (
              <Janela lugar="Ledgr · API">
                <span className="guia-mono">Nome</span>
                <Alvo campo>Planilha do BI</Alvo>
                <Traco largura="60%" />
                <Alvo>Criar chave</Alvo>
              </Janela>
            ),
          },
          {
            titulo: "Guarde a chave",
            texto: "Ela aparece uma vez só: copie e guarde num lugar seguro.",
            // com a chave recém-criada ainda na tela, guardar é o passo de agora, não um feito
            feito: ativas.length > 0 && !tokenNovo,
            figura: (
              <Janela lugar="Ledgr · Chave criada">
                <Traco largura="72%" forte />
                <Alvo campo>ledgr_••••••••••</Alvo>
                <Alvo>Copiar chave</Alvo>
              </Janela>
            ),
          },
          {
            titulo: "Use no seu sistema",
            texto: "Configure a chave e o endereço abaixo no sistema que vai ler. A documentação mostra cada rota.",
            feito: ativas.some((chave) => chave.ultimoUsoEm),
            figura: (
              <Janela lugar="Seu sistema">
                <span className="guia-mono">GET /v1/conciliacoes</span>
                <Alvo campo>ledgr_••••••</Alvo>
                <Traco largura="80%" />
                <Traco largura="58%" />
              </Janela>
            ),
          },
        ]}
      />

      {endereco && (
        <p className="api-endereco">
          {"Endereço: "}
          <code>{`${endereco}/v1`}</code>
          {" · Documentação: "}
          <a href={enderecoExterno(`${endereco}/v1/openapi.json`)} target="_blank" rel="noreferrer" className="cfg-link">
            OpenAPI
          </a>
          {" e "}
          <a href={enderecoExterno(`${endereco}/llms.txt`)} target="_blank" rel="noreferrer" className="cfg-link">
            llms.txt
          </a>
        </p>
      )}

      {tokenNovo && (
        <TokenNovo
          key={tokenNovo.token}
          {...tokenNovo}
          onFechar={() => {
            setTokenNovo(null);
            // a décima chave desliga o botão: o foco vai ao motivo
            requestAnimationFrame(() => (avisoDoLimite.current ?? botaoCriar.current)?.focus());
          }}
        />
      )}

      <CriarChave
        botao={botaoCriar}
        avisoDoLimite={avisoDoLimite}
        // o backend aceita no máximo 10 ativas por conta (409); a tela já avisa antes
        limiteAtingido={ativas.length >= 10}
        onCriada={(chave, token) => {
          setRecemRevogada(null);
          trocar((itensAtuais) => [chave, ...itensAtuais]);
          setTokenNovo({ nome: chave.nome, token });
        }}
      />

      {recemRevogada && <p key={revogadas.length} ref={focar} tabIndex={-1} role="status" className="cfg-feito">{`Chave “${recemRevogada}” revogada.`}</p>}
      {ativas.length === 0 ? (
        <p className="cfg-valor">
          {itens.length === 0 ? "Nenhuma chave ainda." : "Nenhuma chave ativa."} Crie uma para outro sistema consultar as suas conciliações.
        </p>
      ) : (
        <ul className="api-lista" aria-label="Chaves da API">
          {ativas.map(linha)}
        </ul>
      )}
      {revogadas.length > 0 && (
        <details className="recolhivel">
          <summary className="recolhivel-titulo">
            <span className="cfg-valor">{revogadas.length === 1 ? "1 chave revogada" : `${revogadas.length} chaves revogadas`}</span>
          </summary>
          <ul className="api-lista" aria-label="Chaves revogadas">
            {revogadas.map(linha)}
          </ul>
        </details>
      )}
    </div>
  );
}

function TokenNovo({ nome, token, onFechar }: { nome: string; token: string; onFechar: () => void }) {
  const [copiado, setCopiado] = useState<"sim" | "manual" | null>(null);
  const valor = useRef<HTMLElement>(null);
  const idAviso = useId();

  async function copiar() {
    setCopiado((await copiarOuSelecionar(token, valor.current)) ? "sim" : "manual");
  }

  return (
    <div className="api-token" role="status" aria-describedby={idAviso}>
      <strong>{`Chave “${nome}” criada`}</strong>
      <p id={idAviso} className="cfg-form-aviso">
        Copie agora e guarde num lugar seguro: o Ledgr não mostra esta chave de novo. Quem tiver a chave lê os dados
        que ela alcança.
      </p>
      <code ref={valor} className="api-token-valor">
        {token}
      </code>
      {copiado === "manual" && <p className="cfg-linha-descricao">O navegador não deixou copiar: a chave está selecionada, use Ctrl+C.</p>}
      <div className="cfg-form-botoes">
        <button type="button" className="btn btn-primary" autoFocus onClick={copiar}>
          {copiado === "sim" ? <span className="rotulo-troca">Copiada</span> : "Copiar chave"}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onFechar}>
          Já guardei
        </button>
      </div>
    </div>
  );
}

function CriarChave({
  botao,
  avisoDoLimite,
  limiteAtingido,
  onCriada,
}: {
  botao: RefObject<HTMLButtonElement | null>;
  avisoDoLimite: RefObject<HTMLSpanElement | null>;
  limiteAtingido: boolean;
  onCriada: (chave: ChaveApi, token: string) => void;
}) {
  const inativa = useContaInativa();
  const empresas = useEmpresasDaConta();
  const ativa = useEmpresaAtiva();
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  // a menor permissão primeiro: a empresa ativa, e "todas" só se a pessoa escolher
  const [escopo, setEscopo] = useState<string>(ativa?.id ?? "conta");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const travado = useRef(false);
  const campoNome = useRef<HTMLInputElement>(null);
  const idNome = useId();
  const idEscopo = useId();
  const idErro = useId();

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (travado.current) return;
    if (!nome.trim()) {
      setErro("Dê um nome à chave, como o sistema que vai usá-la.");
      return;
    }
    travado.current = true;
    setEnviando(true);
    setErro(null);
    let resposta: Awaited<ReturnType<typeof criarChaveApi>>;
    try {
      resposta = await criarChaveApi(nome, escopo === "conta" ? null : escopo);
    } catch {
      resposta = { ok: false, status: 0, erro: FALHA_DE_REDE };
    }
    travado.current = false;
    if (!resposta.ok) {
      // o campo volta a aceitar o foco agora: com a resposta lenta, um quadro de espera chega antes do React
      flushSync(() => {
        setEnviando(false);
        setErro(resposta.erro);
      });
      campoNome.current?.focus();
      return;
    }
    setEnviando(false);
    setAberto(false);
    setNome("");
    onCriada(resposta.dados.chave, resposta.dados.token);
  }

  if (!aberto) {
    return (
      <div className="cfg-acao">
        {limiteAtingido && <span ref={avisoDoLimite} tabIndex={-1} className="cfg-valor">A conta já tem 10 chaves ativas. Revogue uma para criar outra.</span>}
        <button ref={botao} type="button" className="btn btn-secondary" disabled={limiteAtingido || inativa} onClick={() => setAberto(true)}>
          Criar chave
        </button>
        <AvisoDeContaInativa />
      </div>
    );
  }

  return (
    <form className="cfg-form" onSubmit={enviar} noValidate aria-label="Criar chave">
      <div className="field">
        <label htmlFor={idNome}>Nome</label>
        <input
          ref={campoNome}
          id={idNome}
          className="input"
          maxLength={60}
          autoFocus
          placeholder="Ex.: Planilha do financeiro"
          value={nome}
          disabled={enviando || inativa}
          aria-describedby={erro ? idErro : undefined}
          onChange={(evento) => setNome(evento.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor={idEscopo}>Empresas que a chave lê</label>
        <select
          id={idEscopo}
          className="input"
          value={escopo}
          disabled={enviando || inativa}
          onChange={(evento) => setEscopo(evento.target.value)}
        >
          {empresas.map((empresa) => (
            <option key={empresa.id} value={empresa.id}>
              {empresa.nome}
            </option>
          ))}
          <option value="conta">Todas as empresas do escritório</option>
        </select>
      </div>
      <p className="cfg-linha-descricao">Só leitura: a chave consulta conciliações, divergências e fechamentos, sem descrição de lançamento nem justificativas.</p>
      {erro && <MensagemErro id={idErro}>{erro}</MensagemErro>}
      <div className="cfg-form-botoes">
        <button type="submit" className="btn btn-primary" disabled={enviando || inativa}>
          {enviando ? "Criando…" : "Criar chave"}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={enviando}
          onClick={() => {
            setAberto(false);
            requestAnimationFrame(() => botao.current?.focus());
          }}
        >
          Cancelar
        </button>
      </div>
      <AvisoDeContaInativa />
    </form>
  );
}

function LinhaDaChave({ chave, onRevogada }: { chave: ChaveApi; onRevogada: (revogadaEm: string) => void }) {
  const [confirmando, setConfirmando] = useState(false);
  // o botão usado sai da tela: abrir leva o foco ao que não revoga nada, e cancelar o devolve
  const botaoRevogar = useRef<HTMLButtonElement>(null);
  const cancelar = useRef<HTMLButtonElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const idErro = useId();

  async function revogar() {
    setEnviando(true);
    setErro(null);
    let resposta: Awaited<ReturnType<typeof revogarChaveApi>>;
    try {
      resposta = await revogarChaveApi(chave.id);
    } catch {
      resposta = { ok: false, status: 0, erro: FALHA_DE_REDE };
    }
    if (!resposta.ok) {
      // como no criar: o botão precisa estar ligado antes do foco
      flushSync(() => {
        setEnviando(false);
        setErro(resposta.erro);
      });
      cancelar.current?.focus();
      return;
    }
    setEnviando(false);
    setConfirmando(false);
    onRevogada(new Date().toISOString());
  }

  return (
    <li className="api-chave" data-revogada={chave.revogadaEm ? "true" : undefined}>
      <div className="api-chave-texto">
        <span className="cfg-linha-titulo">
          {chave.nome}
          {chave.revogadaEm && <span className="tag">Revogada</span>}
        </span>
        <span className="cfg-linha-descricao">
          <code>{`ledgr_${chave.prefixo}…`}</code>
          {` · ${chave.empresa ? chave.empresa.razaoSocial : "Todas as empresas do escritório"}`}
        </span>
        <span className="cfg-linha-descricao">
          {[
            `Criada${chave.criadaPor ? ` por ${chave.criadaPor}` : ""} em ${formatarDataHora(chave.criadoEm)}`,
            chave.revogadaEm
              ? `revogada em ${formatarDataHora(chave.revogadaEm)}`
              : chave.ultimoUsoEm
                ? `último uso em ${formatarDataHora(chave.ultimoUsoEm)}`
                : "nunca usada",
          ].join(" · ")}
        </span>
        {erro && <MensagemErro id={idErro}>{erro}</MensagemErro>}
      </div>
      {!chave.revogadaEm &&
        (confirmando ? (
          <div className="cfg-form-botoes" role="group" aria-label={`Revogar ${chave.nome}`}>
            <span className="cfg-valor">Quem usa esta chave perde o acesso na hora.</span>
            <button type="button" className="btn btn-perigo" disabled={enviando} onClick={revogar}>
              {enviando ? "Revogando…" : "Revogar"}
            </button>
            <button
              ref={cancelar}
              type="button"
              className="btn btn-secondary"
              autoFocus
              disabled={enviando}
              onClick={() => {
                setConfirmando(false);
                requestAnimationFrame(() => botaoRevogar.current?.focus());
              }}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <button ref={botaoRevogar} type="button" className="btn btn-secondary" onClick={() => setConfirmando(true)}>
            Revogar
          </button>
        ))}
    </li>
  );
}
