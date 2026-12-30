"use client";

import { memo, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { usePathname } from "next/navigation";
import Link from "@/lib/link-do-app";
import { useRoteador } from "@/lib/roteador";
import { caminhoSemEmpresa } from "@/lib/rotas";
import { Sparkles, X } from "lucide-react";
import { explicarDivergencia, type Resultado } from "../conciliacoes/acoes";
import { formatarMoedaCurta } from "../dashboard/resumo";
import type { MascoteNoApp } from "../mascote-no-arco";
import { RostoDoLedgr, type RostoDoMascote } from "../rosto-do-ledgr";
import { telaDoCaminho } from "../tutorial/roteiros";
import { FECHAR_O_MES, idDaAjuda } from "../../../../(ajuda)/ajuda/ajuda-contextual";
import { useAbaVisivel } from "@/lib/use-aba-visivel";
import { lembrarDeOndeVeio } from "../../../../(ajuda)/ajuda/voltar";
import { perguntarAoAssistente, type TurnoDaConversa } from "./acoes";
import { assuntoDoMes, foraDoRoteiro, pedePassosParaFechar, responder, saudacao, sugestoes, type Contexto } from "./respostas";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";

/**
 * A conversa com o Ledgr ("chatbot" do APP em Ledgr.dc.html), dentro do painel
 * que abre do cartão do menu.
 * As perguntas sobre os números vão primeiro ao backend (#223); o roteiro da última
 * conciliação fica de reserva. Os passos para fechar e o pedido de explicação de uma
 * divergência seguem locais (a explicação usa sua própria action).
 * As respostas locais dão uma pausa curta entre os balões.
 */

type LinkDaMensagem = { href: string; rotulo: string };

type Mensagem = {
  id: number;
  de: "ledgr" | "voce";
  texto: string;
  links?: LinkDaMensagem[];
  /** Resposta do assistente do backend ou explicação gerada por IA leva o selo. */
  ia?: boolean;
  /**
   * Da conversa com o backend: só estas vão no histórico, protegido por ele antes de ir à IA.
   * As respostas do roteiro e as explicações podem trazer descrições de lançamento e ficam fora.
   */
  daCentral?: boolean;
  /** O rosto do mascote ao lado: preocupado quando não deu para responder, em dúvida quando ele não sabe. */
  rosto?: RostoDoMascote;
};

/** O que o painel tem quando não há conciliação para olhar: só as dúvidas de uso. */
export type SemDados = "vazio" | "falhou";

const CENTRAL: LinkDaMensagem = { href: "/ajuda", rotulo: "Abrir a Central de ajuda" };
const FALHA_DE_REDE = SEM_SERVIDOR;
const MAXIMO_TURNOS = 6;
const INTERVALO_DA_RESPOSTA = 420;
const agora = () => performance.now();

const SUGESTOES_DE_USO = ["Como envio o extrato do banco?", "Como convido alguém da equipe?", "Como fecho o mês?"];

function saudacaoSemDados(semDados: SemDados): string {
  return semDados === "vazio"
    ? "Ainda não há conciliação para eu olhar, mas posso explicar como usar o Ledgr: pergunte como fazer o que precisar."
    : "Não consegui ler a última conciliação agora, mas posso explicar como usar o Ledgr: pergunte como fazer o que precisar.";
}

/**
 * A resposta aparece letra a letra, como se o Ledgr digitasse. O texto inteiro entra no parágrafo de uma
 * vez, transparente: o balão nasce no tamanho final (a rolagem não pula) e a região `log` anuncia a
 * resposta uma vez só. Por cima, uma camada `aria-hidden` mostra o que já foi digitado e guarda o resto
 * num `::after` transparente, para quebrar as linhas igual. Respostas longas digitam mais rápido (~2 s).
 */
function TextoDigitado({ texto, digitar, visivel }: { texto: string; digitar: boolean; visivel: boolean }) {
  const [animar] = useState(() => digitar && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const [mostrados, setMostrados] = useState(animar ? 0 : texto.length);
  const digitando = mostrados < texto.length;

  useEffect(() => {
    if (!digitando || !visivel) return;
    const porVez = Math.max(2, Math.ceil(texto.length / 100));
    const espera = window.setTimeout(() => setMostrados((atual) => Math.min(texto.length, atual + porVez)), 18);
    return () => window.clearTimeout(espera);
  }, [digitando, mostrados, texto.length, visivel]);

  if (!animar) return <p>{texto}</p>;
  return (
    <p className="asst-digitavel" data-digitando={digitando || undefined}>
      {texto}
      {digitando && (
        <span className="asst-digitado" aria-hidden="true" data-resto={texto.slice(mostrados)}>
          {texto.slice(0, mostrados)}
        </span>
      )}
    </p>
  );
}

/** O topo do painel, no tom do cartão de lançamento: a chamada em ouro, o nome, fechar. */
export function TopoDoLedgr({
  status,
  onFechar,
  onNovaConversa,
}: {
  status?: string;
  onFechar: () => void;
  /** Limpa a conversa atual e recomeça pela saudação. Ausente enquanto o painel ainda lê o mês. */
  onNovaConversa?: () => void;
}) {
  return (
    <div className="asst-topo">
      {/* no celular; no computador, o do arco (mascote-no-arco.tsx) */}
      <RostoDoLedgr />
      <div className="asst-topo-texto">
        <h2 className="asst-chamada rotulo rotulo-secao">
          <span className="asst-ponto" aria-hidden="true" />
          {status ? `Assistente · ${status}` : "Assistente"}
        </h2>
        <span className="asst-nome">Fale com o Ledgr</span>
      </div>
      <div className="asst-acoes">
        {onNovaConversa && (
          <button type="button" className="asst-nova" onClick={onNovaConversa}>
            Nova conversa
          </button>
        )}
        <button type="button" className="asst-fechar" aria-label="Fechar conversa" onClick={onFechar}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

const Balao = memo(function Balao({ mensagem, onFechar, visivel }: {
  mensagem: Mensagem;
  onFechar: () => void;
  visivel: boolean;
}) {
  return (
    mensagem.de === "ledgr" ? (
      <div className="asst-linha" data-nova={mensagem.id > 0 || undefined}>
        <RostoDoLedgr rosto={mensagem.rosto} />
        <div className="asst-bolha asst-bolha-ledgr">
          {mensagem.ia && (
            <span className="asst-selo-ia">
              <Sparkles size={13} aria-hidden="true" />
              Gerada por IA · confira antes de decidir
            </span>
          )}
          {/* texto puro: pode vir de descrição de extrato de terceiro, nunca vira HTML */}
          <TextoDigitado texto={mensagem.texto} digitar={mensagem.id > 0} visivel={visivel} />
          {mensagem.links?.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="asst-link"
              onClick={(evento) => {
                // aberto em outra aba, a pessoa fica nesta tela: o painel continua
                if (evento.ctrlKey || evento.metaKey || evento.shiftKey) return;
                // a Central abre em tela cheia; o "Voltar ao Ledgr" de lá traz de volta a esta tela
                if (link.href.startsWith("/ajuda")) lembrarDeOndeVeio();
                // quem segue um link quer ver a tela: a conversa fica guardada para quando reabrir
                onFechar();
              }}
            >
              {link.rotulo}
            </Link>
          ))}
        </div>
      </div>
    ) : (
      <div className="asst-linha asst-linha-voce" data-nova>
        <p className="asst-bolha asst-bolha-voce">{mensagem.texto}</p>
      </div>
    )
  );
});

export function Conversa({
  contexto,
  semDados = "vazio",
  aberta = true,
  atualizarContexto,
  onFechar,
  mascote,
}: {
  /** null quando não há conciliação (ou ela não carregou): a conversa fica só com as dúvidas de uso. */
  contexto: Contexto | null;
  semDados?: SemDados;
  aberta?: boolean;
  atualizarContexto: () => Promise<Resultado<Contexto | null>>;
  onFechar: () => void;
  mascote?: RefObject<MascoteNoApp | null>;
}) {
  const router = useRoteador();
  // a página da Central da tela aberta: o assistente responde pensando nela
  const tela = idDaAjuda(telaDoCaminho(caminhoSemEmpresa(usePathname())));
  const visivel = useAbaVisivel() && aberta;
  const [mensagens, setMensagens] = useState<Mensagem[]>(() => [
    contexto
      ? { id: 0, de: "ledgr", texto: saudacao(contexto) }
      : {
          id: 0,
          de: "ledgr",
          texto: saudacaoSemDados(semDados),
          links: semDados === "vazio" ? [{ href: "/conciliacoes/nova", rotulo: "Nova conciliação" }] : undefined,
          rosto: semDados === "falhou" ? "preocupado" : undefined,
        },
  ]);
  const [texto, setTexto] = useState("");
  const [lendo, setLendo] = useState<"resposta" | "extrato" | "central" | "numeros" | null>(null);
  const proximoId = useRef(1);
  const historico = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const acompanhar = useRef(true);
  const esperaDaResposta = useRef<number | undefined>(undefined);
  // cada resposta em curso guarda a geração: Nova conversa ou troca de empresa incrementa e a antiga é ignorada
  const geracao = useRef(0);
  const esperando = lendo !== null;
  const esperava = useRef(false);
  const falhou = mensagens[mensagens.length - 1].rosto === "preocupado";

  function saudacaoInicial(): Mensagem {
    return contexto
      ? { id: 0, de: "ledgr", texto: saudacao(contexto) }
      : {
          id: 0,
          de: "ledgr",
          texto: saudacaoSemDados(semDados),
          links: semDados === "vazio" ? [{ href: "/conciliacoes/nova", rotulo: "Nova conciliação" }] : undefined,
          rosto: semDados === "falhou" ? "preocupado" : undefined,
        };
  }

  function aindaNestaConversa(inicio: number) {
    return geracao.current === inicio;
  }

  function novaConversa() {
    geracao.current += 1;
    window.clearTimeout(esperaDaResposta.current);
    proximoId.current = 1;
    acompanhar.current = true;
    setTexto("");
    setLendo(null);
    setMensagens([saudacaoInicial()]);
    campo.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    const area = historico.current;
    if (area && acompanhar.current) area.scrollTop = area.scrollHeight;
  }, [mensagens, lendo]);

  useEffect(() => () => window.clearTimeout(esperaDaResposta.current), []);

  useLayoutEffect(() => {
    if (!aberta) return;
    const destino = window.matchMedia?.("(max-width: 900px)").matches ? campo.current?.closest<HTMLElement>(".asst-painel") : campo.current;
    destino?.focus({ preventScroll: true });
  }, [aberta]);

  // O mascote do topo espera junto e depois olha para o balão que chegou.
  useEffect(() => {
    if (!aberta) return;
    if (esperando) mascote?.current?.agir("esperar", 0.2, 0.9);
    else if (esperava.current) mascote?.current?.agir(falhou ? "consolar" : "apoiar", 0.4, falhou ? 0.6 : 0.95);
    esperava.current = esperando;
  }, [aberta, esperando, falhou, mascote]);

  /** Os olhos dele vão com a ponta do texto. Ele só recebe a quantidade de letras. */
  function acompanharOTexto(letras: number) {
    if (letras) mascote?.current?.seguir(Math.min(0.9, -0.5 + letras * 0.04), 0.95);
    else mascote?.current?.seguir();
  }
  function olharPara({ offsetLeft, offsetWidth, offsetParent }: HTMLElement) {
    mascote?.current?.seguir((1.4 * (offsetLeft + offsetWidth / 2)) / (offsetParent?.clientWidth || 1) - 0.4, 0.95);
  }

  function acrescentar(mensagem: Omit<Mensagem, "id">) {
    const id = proximoId.current++;
    setMensagens((atuais) => [...atuais, { ...mensagem, id }]);
    return id;
  }

  async function explicar(maior: NonNullable<Contexto["maior"]>) {
    const inicio = geracao.current;
    setLendo("extrato");
    try {
      const resposta = await explicarDivergencia(maior.id);
      if (!aindaNestaConversa(inicio)) return;
      if (!resposta.ok && resposta.status === 401) {
        router.push("/login");
        return;
      }
      const sobre = `Sobre “${maior.descricao}” (${maior.rotulo}${maior.valor > 0 ? `, ${formatarMoedaCurta(maior.valor)}` : ""}): `;
      acrescentar(
        resposta.ok
          ? {
              de: "ledgr",
              texto: sobre + resposta.dados.texto,
              ia: resposta.dados.geradaPorIa,
              links: [{ href: maior.href, rotulo: "Abrir a linha" }],
            }
          : { de: "ledgr", texto: resposta.erro, rosto: "preocupado" },
      );
    } catch {
      if (aindaNestaConversa(inicio)) acrescentar({ de: "ledgr", texto: FALHA_DE_REDE, rosto: "preocupado" });
    } finally {
      if (aindaNestaConversa(inicio)) setLendo(null);
    }
  }

  /** Pergunta ao backend, com o roteiro de reserva apenas nas consultas sobre o mês. */
  async function perguntarAoBackend(
    pergunta: string,
    anteriores: Mensagem[],
    sobreOMes?: { assunto: NonNullable<ReturnType<typeof assuntoDoMes>>; inicio: number; idDaPergunta: number },
  ) {
    const geracaoAtual = geracao.current;
    setLendo(sobreOMes ? "numeros" : "central");
    let usarRoteiro = false;
    const historico: TurnoDaConversa[] = anteriores
      .filter((mensagem) => mensagem.daCentral)
      .slice(-MAXIMO_TURNOS)
      .map((mensagem) => ({ papel: mensagem.de === "voce" ? "usuario" : "assistente", texto: mensagem.texto }));
    try {
      const resposta = await perguntarAoAssistente(pergunta, tela, historico, sobreOMes !== undefined);
      if (!aindaNestaConversa(geracaoAtual)) return;
      if (!resposta.ok && resposta.status === 401) {
        router.push("/login");
        return;
      } else if (sobreOMes && (!resposta.ok || !resposta.dados.respondida)) {
        usarRoteiro = true;
      } else if (resposta.ok) {
        const { dados } = resposta;
        const links = dados.links.map((link) => ({ href: link.caminho, rotulo: link.titulo }));
        // sem resposta na Central, ou sem seção citada, a Central inteira é o caminho
        acrescentar({
          de: "ledgr",
          texto: dados.resposta,
          ia: true,
          daCentral: true,
          links: dados.respondida && links.length > 0 ? links : [...links, CENTRAL],
          rosto: dados.respondida ? undefined : "duvida",
        });
        return;
      } else {
        // o limite do dia tem o texto do backend; fora do ar, o que o roteiro sabe, e a Central
        acrescentar({
          de: "ledgr",
          texto:
            resposta.status === 429
              ? resposta.erro
              : contexto
                ? foraDoRoteiro(contexto)
                : "O assistente está indisponível agora. A Central de ajuda tem o passo a passo de cada tela.",
          links: [CENTRAL],
          rosto: "preocupado",
        });
      }
    } catch {
      if (!aindaNestaConversa(geracaoAtual)) return;
      if (sobreOMes) usarRoteiro = true;
      else acrescentar({ de: "ledgr", texto: FALHA_DE_REDE, links: [CENTRAL], rosto: "preocupado" });
    } finally {
      if (aindaNestaConversa(geracaoAtual)) setLendo(null);
    }
    if (!aindaNestaConversa(geracaoAtual)) return;
    if (usarRoteiro && sobreOMes) {
      // O roteiro não entra no histórico: a pergunta também sai, para não deixar
      // um turno sem resposta nem levar seus valores ao assistente de uso.
      setMensagens((atuais) => atuais.map((mensagem) =>
        mensagem.id === sobreOMes.idDaPergunta ? { ...mensagem, daCentral: false } : mensagem,
      ));
      await responderSobreOMes(pergunta, sobreOMes.assunto, sobreOMes.inicio);
    }
  }

  function mostrarResposta(mensagem: Omit<Mensagem, "id">, inicio: number) {
    const geracaoAtual = geracao.current;
    const restante = INTERVALO_DA_RESPOSTA - (agora() - inicio);
    const publicar = () => {
      if (!aindaNestaConversa(geracaoAtual)) return;
      acrescentar(mensagem);
      setLendo(null);
    };
    if (restante <= 0 || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      publicar();
      return;
    }
    setLendo("resposta");
    esperaDaResposta.current = window.setTimeout(publicar, restante);
  }

  async function responderSobreOMes(pergunta: string, assunto: NonNullable<ReturnType<typeof assuntoDoMes>>, inicio: number) {
    const geracaoAtual = geracao.current;
    setLendo("resposta");
    try {
      const atual = await atualizarContexto();
      if (!aindaNestaConversa(geracaoAtual)) return;
      if (!atual.ok) {
        if (atual.status === 401) {
          setLendo(null);
          router.push("/login");
        } else {
          mostrarResposta({ de: "ledgr", texto: saudacaoSemDados("falhou"), links: [CENTRAL], rosto: "preocupado" }, inicio);
        }
        return;
      }
      if (!atual.dados) {
        mostrarResposta({ de: "ledgr", texto: saudacaoSemDados("vazio"), links: [{ href: "/conciliacoes/nova", rotulo: "Nova conciliação" }], rosto: "duvida" }, inicio);
        return;
      }
      // com o mês recém-lido: outro mês pode ter sido conciliado com o painel aberto
      const resposta = responder(pergunta, atual.dados, assunto);
      if (resposta?.explicar && atual.dados.maior) {
        await explicar(atual.dados.maior);
      } else {
        mostrarResposta({
          de: "ledgr",
          texto: resposta?.texto ?? foraDoRoteiro(atual.dados),
          links: resposta?.link ? [resposta.link] : undefined,
          rosto: resposta && !resposta.naoSabe ? undefined : "duvida",
        }, inicio);
      }
    } catch {
      if (aindaNestaConversa(geracaoAtual)) {
        mostrarResposta({ de: "ledgr", texto: saudacaoSemDados("falhou"), links: [CENTRAL], rosto: "preocupado" }, inicio);
      }
    }
  }

  function perguntar(pergunta: string) {
    const limpa = pergunta.trim();
    if (!limpa || lendo) return;
    const passos = pedePassosParaFechar(limpa) ? FECHAR_O_MES : undefined;
    // sem conciliação não há mês para responder: "diverg" ou "fech" na pergunta repetiam a saudação em vez de ir à Central
    const assunto = !passos && contexto ? assuntoDoMes(limpa, contexto.mes) : null;
    const inicio = agora();
    acompanhar.current = true;
    const idDaPergunta = acrescentar({ de: "voce", texto: limpa, daCentral: !passos && assunto !== "explicar" });
    setTexto("");
    if (passos) {
      mostrarResposta({
        de: "ledgr",
        texto: [...(passos.passos ?? []), passos.nota].filter(Boolean).join("\n").replaceAll("**", ""),
        links: [{ href: "/ajuda/fechamentos#fechar", rotulo: passos.titulo }],
      }, inicio);
    } else if (assunto === "explicar") {
      void responderSobreOMes(limpa, assunto, inicio);
    } else {
      void perguntarAoBackend(limpa, mensagens, assunto ? { assunto, inicio, idDaPergunta } : undefined);
    }
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    perguntar(texto);
  }

  return (
    <>
      <TopoDoLedgr
        status={
          lendo === "extrato"
            ? "lendo o extrato…"
            : lendo === "numeros"
              ? "olhando os números…"
              : lendo === "central"
                ? "procurando na Central…"
                : contexto
                  ? `olhando ${contexto.mes}`
                  : undefined
        }
        onFechar={onFechar}
        onNovaConversa={novaConversa}
      />

      {/* role="log": o leitor de tela anuncia cada mensagem nova, sem roubar o foco */}
      <div
        ref={historico}
        className="asst-mensagens"
        role="log"
        aria-label="Conversa com o Ledgr"
        aria-live="polite"
        tabIndex={0}
        onScroll={({ currentTarget }) => {
          acompanhar.current = currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight <= 48;
        }}
      >
        {mensagens.map((mensagem) => (
          <Balao key={mensagem.id} mensagem={mensagem} onFechar={onFechar} visivel={visivel} />
        ))}
        {lendo && (
          <div
            className="asst-linha"
            data-nova
            role="status"
            aria-label={
              lendo === "numeros"
                ? "O Ledgr está olhando os números"
                : lendo === "central"
                  ? "O Ledgr está procurando na Central de ajuda"
                  : lendo === "extrato"
                    ? "O Ledgr está lendo o extrato"
                    : "O Ledgr está preparando a resposta"
            }
          >
            <RostoDoLedgr rosto={lendo === "numeros" || lendo === "extrato" ? "lendo" : "procurando"} />
            <span className="asst-bolha asst-digitando" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </div>
        )}
      </div>

      <div className="asst-sugestoes" role="group" aria-label="Perguntas sugeridas">
        {(contexto ? sugestoes(contexto) : SUGESTOES_DE_USO).map((sugestao) => (
          <button
            key={sugestao}
            type="button"
            className="pill"
            aria-disabled={lendo !== null || undefined}
            onClick={() => perguntar(sugestao)}
            onPointerEnter={({ currentTarget }) => olharPara(currentTarget)}
            onPointerLeave={() => acompanharOTexto(texto.length)}
            onFocus={({ currentTarget }) => currentTarget.matches(":focus-visible") && olharPara(currentTarget)}
            onBlur={() => acompanharOTexto(texto.length)}
          >
            {sugestao}
          </button>
        ))}
      </div>

      <form className="asst-campo" onSubmit={enviar}>
        <input
          ref={campo}
          type="text"
          value={texto}
          onChange={(evento) => {
            setTexto(evento.target.value);
            acompanharOTexto(evento.target.value.length);
          }}
          placeholder={contexto ? `Pergunte sobre ${contexto.mes} ou como usar o Ledgr…` : "Pergunte como fazer algo no Ledgr…"}
          maxLength={500}
          aria-label="Sua pergunta"
          autoComplete="off"
        />
        <button type="submit" className="btn btn-secondary" disabled={lendo !== null || !texto.trim()}>
          Enviar
        </button>
      </form>
    </>
  );
}
