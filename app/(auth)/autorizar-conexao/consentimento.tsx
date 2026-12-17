"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { fonteDestaque } from "../../(marketing)/fonte-destaque";
import { MolduraAuth } from "../_compartilhado/moldura-auth";
import { MascoteDoRelogio } from "../_compartilhado/mascote-do-relogio";
import { MensagemErro } from "../_compartilhado/mensagem-erro";
import {
  autorizarConexao,
  carregarPedidoDeConexao,
  recusarConexao,
  type PedidoDeConexao,
} from "../../(app)/e/[empresa]/conexoes-mcp/acoes";
import { PLANO_SEM_MCP } from "@/lib/conexao-ia";
import { escolherEmpresa } from "@/lib/rotas";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { CONTA_INATIVA_SO_LEITURA } from "../../(app)/e/[empresa]/conta";

const estiloTitulo: CSSProperties = {
  margin: "0 0 clamp(8px, 1.5vh, 14px)",
  fontSize: "clamp(26px, 3.2vw, 34px)",
  fontWeight: 400,
  lineHeight: 1.15,
  letterSpacing: "-0.016em",
  textWrap: "balance",
};

const estiloTexto: CSSProperties = {
  margin: "0 0 16px",
  fontSize: 15,
  lineHeight: 1.6,
  color: "color-mix(in srgb, var(--color-text) 72%, transparent)",
};

type Estado =
  | { situacao: "carregando" }
  | { situacao: "invalido"; erro: string; vencido?: boolean }
  | { situacao: "pronto"; pedido: PedidoDeConexao };

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function cnpjFormatado(cnpj: string): string {
  return cnpj.length === 14 ? `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${cnpj.slice(8, 12)}-${cnpj.slice(12)}` : cnpj;
}

/**
 * Quem está pedindo (o nome que o cliente deu e, em destaque, o host para onde o código volta), o que
 * poderá ler (só leitura) e de quais empresas. Autorizar e recusar mandam o navegador de volta ao cliente.
 * O analista só pode recusar: autorizar é do admin e do gestor.
 */
export function Consentimento({
  pedido,
  email,
  podeAutorizar,
  contaInativa = false,
  empresaAtiva = null,
}: {
  pedido: string | null;
  email: string;
  podeAutorizar: boolean;
  /** `conta_inativa` do `GET /me` (backend #214): autorizar e recusar gravam, e a conta inativa recusa os dois. */
  contaInativa?: boolean;
  /** A última empresa aberta no app (o cookie de empresa recente): vem marcada quando está no pedido. */
  empresaAtiva?: string | null;
}) {
  const [estado, setEstado] = useState<Estado>(
    pedido ? { situacao: "carregando" } : { situacao: "invalido", erro: "Este endereço não tem um pedido de conexão." },
  );
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [enviando, setEnviando] = useState<"autorizar" | "recusar" | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // um envio por vez: o pedido é de uso único, e o segundo clique só veria o 404
  const travado = useRef(false);
  const idErro = useId();
  const idDecisao = useId();
  const idLe = useId();
  const idFica = useId();
  const idSemEmpresa = useId();

  useEffect(() => {
    if (!pedido) return;
    let vivo = true;
    carregarPedidoDeConexao(pedido)
      .then((resposta) => {
        if (!vivo) return;
        if (!resposta.ok) {
          setEstado({ situacao: "invalido", erro: resposta.erro, vencido: resposta.status === 404 });
          return;
        }
        setEstado({ situacao: "pronto", pedido: resposta.dados });
        // a ativa vem marcada (a do cookie de empresa recente ou, sem ele, a primeira, como o app escolhe ao
        // entrar); com uma empresa só, é ela
        const ativa = escolherEmpresa(resposta.dados.empresas, empresaAtiva ?? undefined);
        setMarcadas(ativa ? [ativa] : []);
      })
      .catch(() => vivo && setEstado({ situacao: "invalido", erro: SEM_SERVIDOR }));
    return () => {
      vivo = false;
    };
  }, [pedido, empresaAtiva]);

  async function decidir(acao: "autorizar" | "recusar") {
    if (!pedido || travado.current) return;
    if (acao === "autorizar" && marcadas.length === 0) return;
    travado.current = true;
    setEnviando(acao);
    setErro(null);
    let resposta: Awaited<ReturnType<typeof autorizarConexao>>;
    try {
      resposta = acao === "autorizar" ? await autorizarConexao(pedido, marcadas) : await recusarConexao(pedido);
    } catch {
      resposta = { ok: false, status: 0, erro: SEM_SERVIDOR };
    }
    if (resposta.ok) {
      // volta ao ChatGPT ou ao Claude, com o código ou com a recusa; a tela fica travada até sair
      window.location.assign(resposta.dados.destino);
      return;
    }
    travado.current = false;
    setEnviando(null);
    if (resposta.status === 404) {
      setEstado({ situacao: "invalido", erro: resposta.erro, vencido: true });
      return;
    }
    if (resposta.codigo === "plano_sem_mcp" && estado.situacao === "pronto") {
      setEstado({ situacao: "pronto", pedido: { ...estado.pedido, mcpLiberado: false } });
      return;
    }
    setErro(resposta.erro);
  }

  if (estado.situacao === "carregando") {
    return (
      <MolduraAuth rotulo="Conexão">
        <p style={estiloTexto} role="status">
          Conferindo o pedido de conexão…
        </p>
      </MolduraAuth>
    );
  }

  if (estado.situacao === "invalido") {
    return (
      <MolduraAuth rotulo="Conexão">
        <div style={{ width: "100%", maxWidth: 424 }}>
          {/* o 404 é o pedido vencido ou já usado; sessão, papel, flag desligada ou servidor fora não ganham o relógio */}
          {estado.vencido && <MascoteDoRelogio />}
          <h1 style={estiloTitulo}>Pedido indisponível.</h1>
          <p style={estiloTexto}>{estado.erro}</p>
          <Link href="/visao-geral" className="btn btn-secondary btn-block">
            Ir para o Ledgr
          </Link>
        </div>
      </MolduraAuth>
    );
  }

  const { pedido: dados } = estado;
  // o nome do cliente é livre ("Ferramenta local"): sem artigo na frente dele (A-06, #386)
  const sujeito = dados.origem.loopback ? "O programa" : dados.cliente;
  const varias = dados.empresas.length > 1;
  const selecionadas = new Set(marcadas);
  const semEmpresa = podeAutorizar && marcadas.length === 0;
  function alternar(id: string) {
    setMarcadas((atuais) => (atuais.includes(id) ? atuais.filter((outra) => outra !== id) : [...atuais, id]));
  }
  return (
    <MolduraAuth rotulo="Conexão" larguraConteudo={1020}>
      <div className={`consent ${fonteDestaque.variable}`}>
        {/* ler à esquerda: quem pede, o que lê e o que nunca sai */}
        <div className="consent-ler">
          <div className="consent-cabeca">
            <p className="eyebrow">Pedido de conexão · só leitura</p>
            {/* as duas vozes da landing; o itálico é carregado só nesta página */}
            <h1 className="titulo-misto">
              {`Conectar ${dados.cliente} `}
              <em>ao Ledgr.</em>
            </h1>
            <p className="consent-sub">
              {"O pedido vem de "}
              <strong className="consent-host">{dados.origem.host || "um endereço sem nome"}</strong>
              {`. Você está no Ledgr como ${email}.`}
            </p>
          </div>
          {dados.origem.loopback && (
            <p className="consent-alerta" role="note">
              Este pedido vem de um programa no seu próprio computador. Qualquer programa instalado pode se apresentar
              com esse nome: só autorize se foi você quem começou esta conexão agora.
            </p>
          )}
          <p className="consent-escopo">{dados.descricaoEscopo}</p>

          {/* resumo fiel da Política (/privacidade#conexao-ia, #361): mudou lá, muda aqui. No loopback, o nome
              do cliente é o que o programa disse ser, então as listas falam do programa */}
          <div className="consent-listas">
            <Lista id={idLe} titulo={`${sujeito} lê`} itens={LE} />
            <Lista id={idFica} titulo={`${sujeito} nunca recebe`} itens={NUNCA_RECEBE} />
          </div>

          <p className="consent-nota">
            {"Não confere, não justifica, não fecha mês e não muda nada no Ledgr. "}
            {/* no loopback, o nome do cliente é o que o programa disse ser (o alerta acima avisa) */}
            {dados.origem.loopback
              ? "O que for lido passa para o programa que pediu e para a IA que ele usa, e fica sob as regras deles. Veja a "
              : `O que for lido passa para a conta que você usa em ${dados.cliente} e fica sob as regras dela. Veja a `}
            {/* em outra aba: o pedido vale minutos, e sair desta tela não pode custar a conexão */}
            <a href="/privacidade#conexao-ia" target="_blank" rel="noopener" className="link-animado">
              Política de privacidade
            </a>
            .
          </p>
        </div>

        {/* decidir à direita */}
        <section className="consent-decisao" aria-labelledby={idDecisao}>
          <div className="consent-decisao-topo">
            <h2 id={idDecisao} className="consent-rotulo">
              Sua decisão
            </h2>
            <span className="consent-validade">{`vale até ${hora(dados.expiraEm)}`}</span>
          </div>

          {podeAutorizar && varias ? (
            <fieldset
              className="consent-empresas"
              aria-describedby={[erro ? idErro : "", semEmpresa ? idSemEmpresa : ""].filter(Boolean).join(" ") || undefined}
            >
              <legend className="consent-pergunta">Quais empresas?</legend>
              {dados.empresas.map((opcao) => (
                <label key={opcao.id} className="consent-empresa" data-marcada={selecionadas.has(opcao.id) || undefined}>
                  <input
                    type="checkbox"
                    name="empresa"
                    value={opcao.id}
                    checked={selecionadas.has(opcao.id)}
                    disabled={enviando !== null}
                    onChange={() => alternar(opcao.id)}
                  />
                  <span>
                    {opcao.razaoSocial}
                    <span className="consent-cnpj">{cnpjFormatado(opcao.cnpj)}</span>
                  </span>
                </label>
              ))}
              <p className="consent-nota">Para perguntar sobre uma empresa, é só citá-la na conversa.</p>
              {/* sempre montado: ao desmarcar a última, o leitor de tela ouve o motivo (o botão desligado sai do Tab) */}
              <p id={idSemEmpresa} className="consent-nota" role="status">
                {semEmpresa ? "Marque pelo menos uma empresa para autorizar." : ""}
              </p>
            </fieldset>
          ) : podeAutorizar ? (
            // com uma empresa só, não há o que marcar: a tela diz qual é
            <div className="consent-empresas">
              <span className="consent-pergunta">Empresa</span>
              {dados.empresas.map((opcao) => (
                <div key={opcao.id} className="consent-empresa" data-marcada>
                  <span>
                    {opcao.razaoSocial}
                    <span className="consent-cnpj">{cnpjFormatado(opcao.cnpj)}</span>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="consent-alerta" role="note">
              Só o admin ou o gestor do escritório autorizam conexões com assistentes de IA. Peça a um deles, ou recuse.
            </p>
          )}

          {dados.mcpLiberado === false && (
            <p className="consent-alerta" role="alert">
              {PLANO_SEM_MCP} O administrador pode mudar o plano.{" "}
              <Link href="/assinatura" className="link-animado" target="_blank" rel="noopener">Ver planos</Link>
            </p>
          )}
          {erro && <MensagemErro id={idErro}>{erro}</MensagemErro>}
          {contaInativa && (
            <p className="consent-alerta" role="note">
              {CONTA_INATIVA_SO_LEITURA}
            </p>
          )}

          <div className="consent-botoes">
            {podeAutorizar && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={enviando !== null || semEmpresa || contaInativa || dados.mcpLiberado === false}
                aria-describedby={semEmpresa ? idSemEmpresa : undefined}
                aria-busy={enviando === "autorizar" || undefined}
                onClick={() => void decidir("autorizar")}
              >
                {enviando === "autorizar" ? (
                  "Autorizando…"
                ) : (
                  <>
                    Autorizar a leitura <span aria-hidden="true">→</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              disabled={enviando !== null || contaInativa}
              aria-busy={enviando === "recusar" || undefined}
              onClick={() => void decidir("recusar")}
            >
              {enviando === "recusar" ? "Recusando…" : "Recusar"}
            </button>
          </div>
          <p className="consent-nota consent-depois">
            {"Depois de autorizar, a conexão aparece em Configurações › Conexões, onde você revoga a qualquer momento. Veja o "}
            <a href="/ajuda/conectar-ia#passo-a-passo" target="_blank" rel="noopener" className="link-animado">
              passo a passo na Central de ajuda
            </a>
            .
          </p>
        </section>

        {/* marca d'água apagada ao fundo, como no cadastro (guia v5) */}
        <div className="consent-marca" aria-hidden="true">
          <Image src="/mascotes/mascote-conexao.webp" alt="" width={1966} height={794} sizes="420px" />
        </div>
      </div>
    </MolduraAuth>
  );
}

const LE = [
  "A razão social e o CNPJ das empresas escolhidas (numa empresa individual, costuma ser o nome do dono)",
  "Os meses, os números de cada conciliação, o período de cada extrato e a data de cada conciliação",
  "As divergências: categoria, data, valor, situação e o lado, banco ou sistema",
  "Os fechamentos, e se houve ressalva",
];
const NUNCA_RECEBE = [
  "A descrição dos lançamentos",
  "O texto das justificativas e das ressalvas",
  "O nome de quem usa o Ledgr",
  "Nomes de arquivos",
  "A cidade e o estado do escritório",
];

function Lista({ id, titulo, itens }: { id: string; titulo: string; itens: string[] }) {
  return (
    <div className="consent-lista">
      <span id={id} className="consent-rotulo">
        {titulo}
      </span>
      <ul aria-labelledby={id}>
        {itens.map((item, i) => (
          <li key={item}>
            <span className="consent-num" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
