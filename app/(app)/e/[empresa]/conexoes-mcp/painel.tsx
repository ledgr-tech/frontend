"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { DOCUMENTACAO_DA_IA, NOME_DA_IA, PLANO_SEM_MCP, RESUMO_DA_CONEXAO, VOLTA_COM_O_PLANO, type IaDaConexao } from "@/lib/conexao-ia";
import { copiarOuSelecionar } from "@/lib/copiar";
import LinkDoApp from "@/lib/link-do-app";
import { enderecoExterno } from "@/lib/rotas";
import { MensagemErro } from "../../../../(auth)/_compartilhado/mensagem-erro";
import { useMcpForaDoPlano } from "../conta";
import { formatarDataHora } from "../dashboard/resumo";
import { revogarConexaoMcp, type ConexaoMcp } from "./acoes";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { PERGUNTAS } from "@/lib/perguntas-para-a-ia";
import { PerguntasSugeridas } from "./perguntas-sugeridas";
import { Alvo, GuiaDePassos, Janela, Traco, type Passo } from "../guia-de-passos";

type Assistente = IaDaConexao;

// Os passos de cada assistente, pela documentação oficial de 11/11: no ChatGPT, o servidor entra pelos
// Plugins (em 29/10 era pelo Modo desenvolvedor, que a ajuda da Central guarda para contas antigas). Os
// menus são do ChatGPT e do Claude, não nossos: mudam sem aviso, e a nota embaixo leva à documentação de
// cada um. O Ledgr só aparece no passo 3, na tela /autorizar-conexao.
const PASSOS: Record<Assistente, ReactNode[]> = {
  chatgpt: [
    <>No ChatGPT, abra os <strong>Plugins</strong> (chatgpt.com/plugins), clique em <strong>+</strong> e escolha adicionar um servidor MCP personalizado.</>,
    <>Dê o nome <strong>Ledgr</strong>, cole o endereço do conector, escolha a autenticação <strong>OAuth</strong>, confirme o aviso e crie o plugin.</>,
    <>Quando o ChatGPT abrir o Ledgr, entre com a sua conta, marque as empresas que ele pode ler e clique em <strong>Autorizar a leitura</strong>.</>,
    <>Numa conversa, digite <strong>@</strong>, escolha o Ledgr e pergunte.</>,
  ],
  claude: [
    <>No Claude, abra <strong>Conectores</strong> e clique em <strong>Adicionar conector personalizado</strong>.</>,
    <>Dê o nome <strong>Ledgr</strong>, cole o endereço do conector e clique em <strong>Adicionar</strong>.</>,
    <>Clique em <strong>Conectar</strong>: o Claude abre o Ledgr. Entre com a sua conta, marque as empresas que ele pode ler e clique em <strong>Autorizar a leitura</strong>.</>,
    <>Numa conversa, clique em <strong>+</strong>, abra <strong>Conectores</strong>, ligue o Ledgr e pergunte.</>,
  ],
};

// o nome curto de cada passo no guia (o texto inteiro está em PASSOS)
const TITULOS: Record<Assistente, string[]> = {
  chatgpt: ["Abra os Plugins", "Cole o endereço", "Autorize no Ledgr", "Pergunte"],
  claude: ["Abra os Conectores", "Cole o endereço", "Autorize no Ledgr", "Pergunte"],
};

/** Os desenhos dos quatro passos: o lugar no assistente, o formulário, a tela de autorizar do Ledgr e a conversa. */
function figuras(assistente: Assistente): ReactNode[] {
  const lugar = assistente === "chatgpt" ? "ChatGPT · Plugins" : "Claude · Conectores";
  return [
    <Janela key="1" lugar={lugar}>
      <Traco largura="55%" forte />
      <Traco largura="80%" />
      <Traco largura="68%" />
      <Alvo>{assistente === "chatgpt" ? "+ Adicionar" : "+ Personalizado"}</Alvo>
    </Janela>,
    <Janela key="2" lugar={`${NOME_DA_IA[assistente]} · Novo conector`}>
      <span className="guia-mono">Nome</span>
      <Alvo campo>Ledgr</Alvo>
      <span className="guia-mono">Endereço</span>
      <Alvo campo>https://…/mcp</Alvo>
    </Janela>,
    <Janela key="3" lugar="Ledgr · Autorizar">
      <span className="guia-linha"><i className="guia-caixa" /><Traco largura="70%" forte /></span>
      <span className="guia-linha"><i className="guia-caixa" /><Traco largura="55%" forte /></span>
      <span className="guia-linha"><i className="guia-caixa" data-vazia="" /><Traco largura="62%" /></span>
      <Alvo>Autorizar a leitura</Alvo>
    </Janela>,
    <Janela key="4" lugar={`${NOME_DA_IA[assistente]} · Conversa`}>
      <span className="guia-balao">Como foi outubro?</span>
      <Traco largura="88%" />
      <Traco largura="74%" />
      <Traco largura="50%" />
    </Janela>,
  ];
}

const NOME = NOME_DA_IA;
const DOCUMENTACAO = DOCUMENTACAO_DA_IA;

// quatro perguntas do catálogo (#429), que as ferramentas de hoje respondem; a lista inteira vem com a conexão ativa
const EXEMPLOS = ["1", "8", "16", "4"].map((id) => PERGUNTAS.find((pergunta) => pergunta.id === id)!.texto);

/**
 * Configurações › Conexões (front #195): ensina o que a conexão faz e como ligar no ChatGPT e no Claude, com o
 * endereço do conector para copiar, e lista as conexões da conta, cada uma de uma empresa, com revogar
 * confirmado na linha. Quando o plano não inclui a conexão (#393), avisa com o atalho para os planos,
 * esconde os passos de conectar e marca as conexões pausadas pelo plano. Quem monta (e esconde a seção quando
 * o backend está com a conexão desligada) são as Configurações.
 */
export function PainelDeConexoes({
  itens: iniciais,
  endereco,
  onFechar,
}: {
  itens: ConexaoMcp[];
  endereco: string | null;
  /** Fecha a janela das Configurações quando um link leva a outra tela. */
  onFechar?: () => void;
}) {
  const foraDoPlano = useMcpForaDoPlano();
  const [itens, setItens] = useState(iniciais);
  const [assistente, setAssistente] = useState<Assistente>("chatgpt");
  // a última cópia: o texto (o endereço ou o comando do Claude Code) e se o navegador deixou
  const [copia, setCopia] = useState<{ texto: string; ok: boolean } | null>(null);
  const copiado = copia?.ok ? copia.texto : null;
  const recusado = copia?.ok === false ? copia.texto : null;
  const enderecoMostrado = useRef<HTMLElement>(null);
  const comandoMostrado = useRef<HTMLElement>(null);
  const idRecusa = useId();
  const comando = endereco ? `claude mcp add --transport http ledgr ${endereco}` : null;
  // com uma conexão ativa, os quatro passos já foram feitos
  const conectada = itens.some((conexao) => !conexao.revogadaEm && !conexao.bloqueadaPorPlano);
  const desenhos = figuras(assistente);
  const passos: Passo[] = PASSOS[assistente].map((texto, i) => ({
    titulo: TITULOS[assistente][i],
    texto,
    figura: desenhos[i],
    feito: conectada,
  }));

  async function copiar(texto: string, mostrado: HTMLElement | null) {
    setCopia({ texto, ok: await copiarOuSelecionar(texto, mostrado) });
  }

  return (
    <div className="api-chaves conexao-guia">
      {foraDoPlano && (
        <section className="conexao-parte" aria-labelledby="conexao-fora-do-plano">
          <h3 id="conexao-fora-do-plano">Fora do seu plano</h3>
          <p className="conexao-texto">{PLANO_SEM_MCP}</p>
          <div className="cfg-form-botoes">
            <LinkDoApp href="/assinatura" className="btn btn-secondary" onClick={onFechar}>Ver planos</LinkDoApp>
          </div>
        </section>
      )}

      {!foraDoPlano && (
        <section className="conexao-parte" aria-labelledby="conexao-como-conectar">
          <h3 id="conexao-como-conectar">Como conectar</h3>
          <div className="pills segmentado" role="group" aria-label="Assistente">
            <button type="button" className="pill" aria-pressed={assistente === "chatgpt"} onClick={() => setAssistente("chatgpt")}>
              ChatGPT
            </button>
            <button type="button" className="pill" aria-pressed={assistente === "claude"} onClick={() => setAssistente("claude")}>
              Claude
            </button>
          </div>
          <GuiaDePassos rotulo={`Passos no ${NOME[assistente]}`} passos={passos} />
          {endereco && (
            <div className="conexao-endereco">
              <span className="conexao-endereco-rotulo">Endereço do conector</span>
              <code ref={enderecoMostrado}>{endereco}</code>
              <button
                type="button"
                className="btn btn-secondary"
                aria-label={copiado === endereco ? "Endereço do conector copiado" : "Copiar o endereço do conector"}
                aria-describedby={recusado === endereco ? idRecusa : undefined}
                onClick={() => copiar(endereco, enderecoMostrado.current)}
              >
                {copiado === endereco ? <span className="rotulo-troca">Copiado</span> : "Copiar"}
              </button>
            </div>
          )}
          {endereco && recusado === endereco && (
            <MensagemErro id={idRecusa}>O navegador não deixou copiar: o endereço está selecionado, use Ctrl+C.</MensagemErro>
          )}
          {assistente === "claude" && comando && (
            <details className="recolhivel">
              <summary className="recolhivel-titulo">
                <span className="conexao-texto">Usa o Claude Code, no terminal?</span>
              </summary>
              <div className="conexao-parte">
                <p className="conexao-texto">
                  Rode o comando abaixo. Depois, no Claude Code, digite <code>/mcp</code>, escolha o Ledgr e entre pelo
                  navegador. O Ledgr avisa que o pedido vem de um programa do seu computador: autorize só se foi você
                  quem rodou o comando agora.
                </p>
                <div className="conexao-endereco">
                  <span className="conexao-endereco-rotulo">Comando</span>
                  <code ref={comandoMostrado}>{comando}</code>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-label={copiado === comando ? "Comando copiado" : "Copiar o comando"}
                    aria-describedby={recusado === comando ? idRecusa : undefined}
                    onClick={() => copiar(comando, comandoMostrado.current)}
                  >
                    {copiado === comando ? <span className="rotulo-troca">Copiado</span> : "Copiar"}
                  </button>
                </div>
                {recusado === comando && (
                  <MensagemErro id={idRecusa}>O navegador não deixou copiar: o comando está selecionado, use Ctrl+C.</MensagemErro>
                )}
              </div>
            </details>
          )}
          <p className="conexao-texto conexao-texto-fraco">
            {`Os nomes e o lugar dos menus são do ${NOME[assistente]} e mudam com o plano e com o tempo. Se não achar, siga a `}
            <a
              href={enderecoExterno(DOCUMENTACAO[assistente])}
              target="_blank"
              rel="noopener noreferrer"
              className="link-animado"
            >
              {`documentação do ${NOME[assistente]}`}
            </a>
            . Só o admin e o gestor autorizam conexões.
          </p>
          <p className="conexao-texto conexao-texto-fraco">
            {"Exemplos de perguntas e o que fazer quando a conexão não funciona estão na "}
            {/* em outra aba: as Configurações ficam abertas no passo em que a pessoa parou */}
            <a href="/ajuda/conectar-ia#passo-a-passo" target="_blank" rel="noopener" className="link-animado">
              Central de ajuda
            </a>
            .
          </p>
        </section>
      )}

      {!foraDoPlano && itens.some((conexao) => !conexao.revogadaEm && !conexao.bloqueadaPorPlano) && <PerguntasSugeridas />}

      <section className="conexao-parte" aria-labelledby="conexao-suas">
        <h3 id="conexao-suas">Suas conexões</h3>
        {itens.length === 0 ? (
          <p className="cfg-valor">
            {foraDoPlano ? "Nenhuma conexão." : "Nenhuma conexão ainda. Siga os passos acima e ela aparece aqui."}
          </p>
        ) : (
          <ul className="api-lista" aria-label="Conexões">
            {itens.map((conexao) => (
              <LinhaDaConexao
                key={conexao.id}
                conexao={conexao}
                onRevogada={(revogadaEm) =>
                  setItens((atuais) => atuais.map((item) => (item.id === conexao.id ? { ...item, revogadaEm } : item)))
                }
              />
            ))}
          </ul>
        )}
      </section>

      <section className="conexao-parte" aria-labelledby="conexao-como-funciona">
        <h3 id="conexao-como-funciona">Como funciona</h3>
        <p className="conexao-texto">
          Você liga o Ledgr ao ChatGPT ou ao Claude uma vez. Depois, pergunta sobre os meses em português, e ele
          responde com os números da empresa que você escolheu. Por exemplo:
        </p>
        <ul className="conexao-exemplos">
          {EXEMPLOS.map((exemplo) => (
            <li key={exemplo}>{`“${exemplo}”`}</li>
          ))}
        </ul>
        <p className="conexao-texto conexao-texto-fraco">
          <strong>O que a IA lê</strong> · {RESUMO_DA_CONEXAO} Nunca vê
          a descrição dos lançamentos, o texto das justificativas e das ressalvas, o nome de quem usa o Ledgr ou os nomes dos arquivos. Só lê: não
          concilia, não justifica e não fecha mês. Cada conexão lê as empresas liberadas ao autorizar, o escritório tem até 10 ativas, e você
          revoga quando quiser.
        </p>
        <p className="conexao-texto conexao-texto-fraco">
          {"O que ele lê passa para a sua conta do ChatGPT ou do Claude e fica sob as regras dela, como as de guardar as conversas. Veja a "}
          <a href="/privacidade#conexao-ia" target="_blank" rel="noopener" className="link-animado">
            Política de privacidade
          </a>
          .
        </p>
      </section>
    </div>
  );
}

const EM_LISTA = new Intl.ListFormat("pt-BR", { style: "long", type: "conjunction" });

/** "Lê Dell, Natura e mais 2 · só leitura": até três nomes; com mais, dois e a conta do resto. */
export function textoDasEmpresas(nomes: string[]): string {
  if (nomes.length === 0) return "Só leitura";
  const lista = nomes.length <= 3 ? EM_LISTA.format(nomes) : `${nomes.slice(0, 2).join(", ")} e mais ${nomes.length - 2}`;
  return `Lê ${lista} · só leitura`;
}

function LinhaDaConexao({ conexao, onRevogada }: { conexao: ConexaoMcp; onRevogada: (revogadaEm: string) => void }) {
  const [confirmando, setConfirmando] = useState(false);
  // o botão usado sai da tela: abrir leva o foco ao que não revoga nada, e cancelar o devolve
  const botaoRevogar = useRef<HTMLButtonElement>(null);
  const cancelar = useRef<HTMLButtonElement>(null);
  const linha = useRef<HTMLLIElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const idErro = useId();

  async function revogar() {
    setEnviando(true);
    setErro(null);
    let resposta: Awaited<ReturnType<typeof revogarConexaoMcp>>;
    try {
      resposta = await revogarConexaoMcp(conexao.id);
    } catch {
      resposta = { ok: false, status: 0, erro: SEM_SERVIDOR };
    }
    if (!resposta.ok) {
      // o botão volta a aceitar o foco agora: com a resposta lenta, um quadro de espera chega antes do React
      flushSync(() => {
        setEnviando(false);
        setErro(resposta.erro);
      });
      cancelar.current?.focus();
      return;
    }
    setEnviando(false);
    setConfirmando(false);
    // a linha fica, agora como revogada, e é ela que diz o resultado
    linha.current?.focus();
    onRevogada(new Date().toISOString());
  }

  const pausada = !conexao.revogadaEm && conexao.bloqueadaPorPlano;

  return (
    <li ref={linha} tabIndex={-1} className="api-chave">
      <div className="api-chave-texto">
        <span className="cfg-linha-titulo">
          {conexao.cliente}
          {conexao.revogadaEm && <span className="tag">Revogada</span>}
          {pausada && <span className="tag tag-pausada">Pausada pelo plano</span>}
        </span>
        <span className="cfg-linha-descricao">{textoDasEmpresas(conexao.empresas.map((empresa) => empresa.nome))}</span>
        {/* com mais de três, o resumo esconde nomes: a lista inteira abre aqui, no toque e no teclado também */}
        {conexao.empresas.length > 3 && (
          <details className="conexao-empresas">
            <summary>{`Ver as ${conexao.empresas.length} empresas`}</summary>
            <ul>
              {conexao.empresas.map((empresa) => (
                <li key={empresa.id}>{empresa.nome}</li>
              ))}
            </ul>
          </details>
        )}
        <span className="cfg-linha-descricao">
          {[
            `Autorizada${conexao.criadaPor ? ` por ${conexao.criadaPor}` : ""} em ${formatarDataHora(conexao.criadoEm)}`,
            conexao.revogadaEm
              ? `revogada em ${formatarDataHora(conexao.revogadaEm)}`
              : conexao.ultimoUsoEm
                ? `último uso em ${formatarDataHora(conexao.ultimoUsoEm)}`
                : "ainda não usada",
          ].join(" · ")}
        </span>
        {pausada && <span className="cfg-linha-descricao">{VOLTA_COM_O_PLANO}</span>}
        {erro && <MensagemErro id={idErro}>{erro}</MensagemErro>}
      </div>
      {!conexao.revogadaEm &&
        (confirmando ? (
          <div className="cfg-form-botoes" role="group" aria-label={`Revogar ${conexao.cliente}`}>
            <span className="cfg-valor">{`O ${conexao.cliente} deixa de ler o Ledgr na hora.`}</span>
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
