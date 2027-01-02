"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Link from "@/lib/link-do-app";
import { ToleranciaEditavel } from "./tolerancia-editavel";
import {
  ArrowLeftRight,
  Info,
  KeyRound,
  Keyboard,
  Link2,
  PlugZap,
  Palette,
  Search,
  ShieldCheck,
  Undo2,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { desativarConta, trocarEmail, trocarSenha, type ResultadoConta } from "../../../(auth)/acoes";
import { ehRedirectDoNext } from "@/lib/redirect-do-next";
import { BotaoVerSenha } from "../../../(auth)/_compartilhado/botao-ver-senha";
import { MensagemErro } from "../../../(auth)/_compartilhado/mensagem-erro";
import { EMAIL_VALIDO, MENSAGEM_EMAIL_INCOMPLETO } from "../../../(auth)/_compartilhado/validacao";
import { SENHA_MINIMA } from "../../../(auth)/cadastro/passos";
import {
  carregarRegras,
  toleranciaDaUltimaConciliacao,
  type RegrasDaEmpresa,
  type Resultado,
} from "./conciliacoes/acoes";
import { formatarDataHora } from "./dashboard/resumo";
import { aplicarDensidade, densidadeAtual, type Densidade } from "./densidade";
import { permitirMovimentoDoMascote, useMovimentoDoMascote } from "./movimento-do-mascote";
import { alternarMenu, menuRecolhido } from "./menu";
import { aplicarTema, escolhaDeTema, seguirSistema, temaDoSistema, type EscolhaDeTema, type Tema } from "./tema";
import { useEmpresaAtiva } from "@/lib/empresa-ativa";
import { useTeclaDeAtalho } from "@/lib/plataforma";
import { podeFecharMes, type Papel } from "@/lib/papel";
import { sairComSuavidade } from "@/lib/troca-suave";
import { useCobranca, useIntegracaoSistemaHabilitada, usePreferencias } from "./conta";
import { gravarNoEndereco } from "./gravar-no-endereco";
import { CONTATO, SUPORTE, escreverPara } from "@/lib/contatos";
import { EDICOES } from "@/lib/novidades";
import { TROCA_DE_SISTEMA } from "../../../transicao-de-tela";
import { lembrarDeOndeVeio } from "../../../(ajuda)/ajuda/voltar";
import { PainelDeChavesApi } from "./chaves-api/painel";
import { carregarConexoesMcp, type ConexaoMcp } from "./conexoes-mcp/acoes";
import { PainelDeConexoes } from "./conexoes-mcp/painel";
import { PainelDeIntegracao } from "./integracao-sistema/painel";
import { Tutorial } from "./tutorial/tutorial";

/**
 * As configurações, numa janela no meio da tela (como a do Claude): seções à
 * esquerda, com busca, e o conteúdo à direita. `<dialog>` nativo com
 * `showModal()`, que já prende o foco, fecha no Esc e devolve o foco ao sair.
 *
 * Só entra o que funciona de verdade: o que é preferência deste navegador (tema,
 * densidade, menu) muda na hora; o que é do backend aparece como ele está, e só
 * ganha controle quando ele guarda: a tolerância de data é ajustada pela
 * `PUT /empresa/configuracoes` (backend #85); sem a rota, fica para leitura.
 */

/** `chave` quando o título pode se repetir (duas linhas com o mesmo título). */
type Linha = { chave?: string; titulo: string; descricao?: string; controle?: ReactNode };

type Secao = {
  id: string;
  nome: string;
  /** Título exibido no cabeçalho da seção quando difere do item curto do menu (ex.: com o nome da empresa ativa). */
  titulo?: string;
  icone: LucideIcon;
  grupo: "Configurações" | "Ledgr";
  linhas: Linha[];
  /** O que não cabe em linhas de título e controle (a lista de chaves da API), embaixo delas. */
  conteudo?: ReactNode;
};

const NOTA_TEMA: Record<EscolhaDeTema, string> = {
  claro: "Modo claro, como no papel.",
  escuro: "Modo escuro em todas as telas. Poupa a vista nos fechamentos de fim de noite.",
  sistema: "Segue o tema do seu computador, e troca junto com ele.",
};

function Segmentado<T extends string>({
  rotulo,
  opcoes,
  valor,
  onEscolher,
}: {
  rotulo: string;
  opcoes: { id: T; rotulo: string }[];
  valor: T;
  onEscolher: (valor: T) => void;
}) {
  return (
    <div className="pills segmentado" role="group" aria-label={rotulo}>
      {opcoes.map((opcao) => (
        <button
          key={opcao.id}
          type="button"
          className="pill"
          aria-pressed={valor === opcao.id}
          onClick={() => onEscolher(opcao.id)}
        >
          {opcao.rotulo}
        </button>
      ))}
    </div>
  );
}

type CampoDaConta = { id: string; rotulo: string; tipo: "email" | "password"; autoComplete: string };

/** O campo guarda se a senha está à mostra: fechar o formulário o desmonta, e ele reabre com ela escondida. */
function CampoDaAcao({ campo, id, ...input }: { campo: CampoDaConta; id: string } & ComponentProps<"input">) {
  const [visivel, setVisivel] = useState(false);
  const comOlho = campo.tipo === "password";
  return (
    <div className="field">
      <label htmlFor={id}>{campo.rotulo}</label>
      <div className={comOlho ? "login-senha-campo" : undefined}>
        <input
          {...input}
          id={id}
          className="input"
          type={visivel ? "text" : campo.tipo}
          autoComplete={campo.autoComplete}
        />
        {comOlho && <BotaoVerSenha campoId={id} visivel={visivel} onAlternar={() => setVisivel(!visivel)} />}
      </div>
    </div>
  );
}

const SENHA_ATUAL: CampoDaConta = {
  id: "senha_atual",
  rotulo: "Senha atual",
  tipo: "password",
  autoComplete: "current-password",
};

/**
 * Trocar e-mail, trocar senha, excluir a conta: um botão que abre o formulário
 * na própria linha, embaixo do texto. Tudo pede a senha atual, e o erro que
 * aparece é o do servidor (senha errada, e-mail já usado, rota que ainda não
 * existe) — nada finge que salvou.
 */
function AcaoDaConta({
  abrir,
  confirmar,
  campos,
  aviso,
  perigo = false,
  feito,
  validar,
  enviar,
  children,
}: {
  abrir: string;
  confirmar: string;
  campos: CampoDaConta[];
  aviso?: string;
  perigo?: boolean;
  /** A confirmação que fica na linha depois de salvar. */
  feito?: string;
  validar?: (valores: Record<string, string>) => string | null;
  enviar: (valores: Record<string, string>) => Promise<ResultadoConta>;
  /** O que fica ao lado do botão enquanto o formulário está fechado (o e-mail atual). */
  children?: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const botaoAbrir = useRef<HTMLButtonElement>(null);
  const erroId = useId();
  // dois formulários abertos têm o mesmo campo (a senha atual): cada um com os seus ids
  const formId = useId();
  const classeBotao = perigo ? "btn btn-perigo" : "btn btn-secondary";

  function fechar() {
    // o botão volta no lugar do formulário: o foco vai para ele, não para o <body>. Com a resposta lenta, um
    // quadro de espera chega antes do React: daí o flushSync
    flushSync(() => {
      setAberto(false);
      setValores({});
      setErro("");
    });
    botaoAbrir.current?.focus();
  }

  async function enviarFormulario(evento: FormEvent) {
    evento.preventDefault();
    const problema = campos.some((campo) => !valores[campo.id]?.trim())
      ? "Preencha todos os campos."
      : (validar?.(valores) ?? null);
    if (problema) {
      setErro(problema);
      return;
    }
    setEnviando(true);
    setErro("");
    const resultado = await enviar(valores).catch((erro: unknown): ResultadoConta | null =>
      // o redirect (desativou a conta, sessão vencida) já está saindo do app: fica em "enviando" até sair. Vale
      // porque estas actions só redirecionam para fora do layout (app) ("/", "/login"); um destino dentro dele deixaria o diálogo preso
      ehRedirectDoNext(erro)
        ? null
        : // a action nem chegou ao servidor (rede caiu, deploy novo no meio)
          { ok: false, erro: "Não foi possível salvar agora. Tente de novo em instantes ou recarregue a página." },
    );
    if (resultado === null) return;
    setEnviando(false);
    if (!resultado.ok) {
      setErro(resultado.erro);
      return;
    }
    setSalvo(true);
    fechar();
  }

  if (!aberto) {
    return (
      <div className="cfg-acao">
        {salvo && feito ? (
          <span className="cfg-feito" role="status">
            {feito}
          </span>
        ) : (
          children
        )}
        <button
          ref={botaoAbrir}
          type="button"
          className={classeBotao}
          onClick={() => {
            setSalvo(false);
            setAberto(true);
          }}
        >
          {abrir}
        </button>
      </div>
    );
  }

  return (
    <form className="cfg-form" onSubmit={enviarFormulario} noValidate aria-label={abrir}>
      {aviso && <p className="cfg-form-aviso">{aviso}</p>}
      {campos.map((campo, indice) => (
        <CampoDaAcao
          key={campo.id}
          campo={campo}
          id={`${formId}-${campo.id}`}
          // abriu porque a pessoa pediu: o foco vai para onde ela vai digitar
          autoFocus={indice === 0}
          // o erro é do formulário (senha errada, rota que não existe), não de um campo: sem borda vermelha
          aria-describedby={erro ? erroId : undefined}
          disabled={enviando}
          value={valores[campo.id] ?? ""}
          onChange={(evento) => setValores((atuais) => ({ ...atuais, [campo.id]: evento.target.value }))}
        />
      ))}
      {erro && <MensagemErro id={erroId}>{erro}</MensagemErro>}
      <div className="cfg-form-botoes">
        <button type="submit" className={perigo ? "btn btn-perigo" : "btn btn-primary"} disabled={enviando}>
          {enviando ? "Salvando…" : confirmar}
        </button>
        <button type="button" className="btn btn-secondary" onClick={fechar} disabled={enviando}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function validarSenhaNova(valores: Record<string, string>): string | null {
  const nova = valores.senha_nova;
  if (nova.length < SENHA_MINIMA) return `A senha nova precisa ter pelo menos ${SENHA_MINIMA} caracteres.`;
  // o bcrypt do backend corta em 72 bytes; acento conta 2
  if (new TextEncoder().encode(nova).length > 72) return "Senha longa demais. Use no máximo 72 caracteres.";
  if (nova !== valores.senha_confirmacao) return "A confirmação não bate com a senha nova.";
  return null;
}

/** As regras da empresa na janela: lidas na primeira vez que ela abre. */
type EstadoDasRegras =
  | { situacao: "prontas"; regras: RegrasDaEmpresa }
  /** O backend sem `GET /empresa/configuracoes`: a tolerância da última conciliação, para leitura. */
  | { situacao: "sem-rota" }
  | { situacao: "falhou" };

function estadoDasRegras(resposta: Resultado<RegrasDaEmpresa>): EstadoDasRegras {
  if (resposta.ok) return { situacao: "prontas", regras: resposta.dados };
  return resposta.status === 404 || resposta.status === 405 ? { situacao: "sem-rota" } : { situacao: "falhou" };
}

/** O que a tolerância faz, sem o limite: enquanto as regras carregam, se falharam ou com o backend sem a rota. */
const SOBRE_A_TOLERANCIA = "Até quantos dias de diferença, para mais ou para menos, dois lançamentos de mesmo valor ainda são conciliados.";

/** A frase da linha da tolerância: o que ela faz, o limite e quem mudou por último. */
function descricaoDaTolerancia(regras: RegrasDaEmpresa): string {
  const base = `Até quantos dias de diferença, para mais ou para menos, dois lançamentos de mesmo valor ainda são conciliados, de 0 a ${regras.toleranciaDiasMaximo} dias. Vale a partir da próxima conciliação.`;
  return regras.atualizadoPor && regras.atualizadoEm
    ? `${base} Alterada por ${regras.atualizadoPor} em ${formatarDataHora(regras.atualizadoEm)}.`
    : base;
}

/** As conexões com o ChatGPT e o Claude (#195): lidas na primeira vez que a janela abre. */
type EstadoDasConexoes =
  | { situacao: "prontas"; itens: ConexaoMcp[]; endereco: string | null }
  /** 404: a conexão está desligada no backend, e a seção não existe. */
  | { situacao: "carregando" | "desligada" | "falhou" };

function lerConexoes(): Promise<EstadoDasConexoes> {
  return carregarConexoesMcp().then(
    (resposta) =>
      resposta.ok ? { situacao: "prontas", ...resposta.dados } : { situacao: resposta.status === 404 ? "desligada" : "falhou" },
    () => ({ situacao: "falhou" }),
  );
}

const SOBRE_AS_CONEXOES = "Pergunte ao ChatGPT ou ao Claude sobre os meses de uma empresa, em português.";

/** O que a linha não conseguiu carregar, no lugar do controle dela. */
function NaoCarregou({ aoTentar }: { aoTentar: () => void }) {
  return (
    <div className="cfg-acao">
      <span className="cfg-valor">Não foi possível carregar agora.</span>
      <button type="button" className="btn btn-secondary" onClick={aoTentar}>
        Tentar de novo
      </button>
    </div>
  );
}

function Tecla({ children }: { children: ReactNode }) {
  return <kbd className="cfg-tecla">{children}</kbd>;
}

/** Sem acento e em minúsculas: "configuracao" acha "Configuração". */
function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function tolerancia(dias: number | null | undefined): string {
  if (dias === undefined) return "Carregando…";
  if (dias === null) return "Sem conciliação ainda";
  if (dias === 0) return "Mesmo dia";
  return `± ${dias} ${dias === 1 ? "dia" : "dias"}`;
}

export function Configuracoes({
  aberta,
  secao: secaoPedida,
  onFechar,
  email,
  temSenha,
  papel = "admin",
  onSair,
  onTema,
}: {
  aberta: boolean;
  /** A seção para abrir, quando quem abre pede uma (o roteiro da Visão geral pede "conciliacao"). */
  secao?: string;
  onFechar: () => void;
  email: string;
  /** Falso na conta que só entra pelo Google (`metodos_login` do `GET /me`): não há senha para trocar. */
  temSenha: boolean;
  /** O papel de quem está logado: decide o texto de "Desativar conta". */
  papel?: Papel;
  onSair: () => void;
  /** Avisa o menu lateral, que mostra o botão de tema com o ícone do tema atual. */
  onTema: (tema: Tema) => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const saindo = useRef(false);
  const [secaoId, setSecaoId] = useState("aparencia");
  const [busca, setBusca] = useState("");
  const [montadas, setMontadas] = useState<string[]>([]);
  const animarMascote = useMovimentoDoMascote();
  const [tema, setTema] = useState<EscolhaDeTema>("sistema");
  const [densidade, setDensidade] = useState<Densidade>("compacta");
  const [recolhido, setRecolhido] = useState(false);
  const [toleranciaDias, setToleranciaDias] = useState<number | null | undefined>(undefined);
  // undefined até a janela abrir pela primeira vez (e de novo no "Tentar de novo")
  const [regras, setRegras] = useState<EstadoDasRegras | undefined>(undefined);
  // undefined até a primeira resposta
  const [conexoes, setConexoes] = useState<EstadoDasConexoes | undefined>(undefined);
  const gerencia = podeFecharMes(papel);
  const integracaoHabilitada = useIntegracaoSistemaHabilitada();
  const empresaAtiva = useEmpresaAtiva();
  const empresaId = empresaAtiva?.id ?? "";
  const empresaDasRegras = useRef(empresaId);
  const ctrl = useTeclaDeAtalho();
  const cobranca = useCobranca();
  const { mostrarTutoriaisDeNovo } = usePreferencias();
  const [tutoriaisDeNovo, setTutoriaisDeNovo] = useState(false);
  // a edição mais nova das Novidades: a data dela é a da última atualização que o cliente viu anunciada
  const ultimaEdicao = EDICOES.reduce((maior, edicao) => (edicao.data > maior.data ? edicao : maior), EDICOES[0]);

  useEffect(() => {
    const elemento = dialogo.current;
    if (!elemento) return;
    if (aberta && !elemento.open) {
      // as preferências podem ter mudado por fora (o botão de tema, o Ctrl+B)
      setTema(escolhaDeTema());
      setDensidade(densidadeAtual());
      setRecolhido(menuRecolhido());
      // a seção pedida vale no momento em que a janela abre; depois a pessoa navega à vontade
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (secaoPedida) setSecaoId(secaoPedida);
      if (typeof elemento.showModal === "function") elemento.showModal();
      else elemento.setAttribute("open", "");
    }
    if (!aberta) {
      if (elemento.open) {
        if (typeof elemento.close === "function") elemento.close();
        else elemento.removeAttribute("open");
      }
      // a saída fica parada no último quadro (transparente): sem cancelar, a janela reabriria invisível. Vale também
      // para a que o navegador já fechou sozinho: o segundo Esc seguido não espera a saída
      elemento.getAnimations?.({ subtree: true }).forEach((animacao) => animacao.cancel());
      saindo.current = false;
    }
  }, [aberta, secaoPedida]);

  // o Esc, o × e o fundo tocam a saída antes de fechar, como nas outras janelas (ModalDaTela)
  function fecharSuave() {
    if (saindo.current) return;
    saindo.current = true;
    void Promise.all([
      sairComSuavidade(
        dialogo.current,
        [
          { opacity: 1, transform: "translateY(0) scale(1)" },
          { opacity: 0, transform: "translateY(8px) scale(0.99)" },
        ],
        140,
      ),
      sairComSuavidade(dialogo.current, [{ opacity: 1 }, { opacity: 0 }], 140, "::backdrop"),
    ]).then(onFechar);
  }

  // com a janela aberta só ela rola: a página de trás trava (globals.css, html[data-configuracoes-abertas]). O Esc
  // do <dialog> passa por onFechar, então o fechar sempre desmarca
  useEffect(() => {
    if (!aberta) return;
    const raiz = document.documentElement;
    raiz.toggleAttribute("data-configuracoes-abertas", true);
    return () => raiz.removeAttribute("data-configuracoes-abertas");
  }, [aberta]);

  // as regras são da empresa ativa: busca na primeira vez que a janela abre, e de novo se a empresa mudar
  if (empresaDasRegras.current !== empresaId) {
    empresaDasRegras.current = empresaId;
    setRegras(undefined);
    setToleranciaDias(undefined);
  }

  useEffect(() => {
    if (!aberta || regras !== undefined) return;
    const pedido = empresaId;
    carregarRegras().then(
      (resposta) => {
        if (empresaDasRegras.current !== pedido) return;
        setRegras(estadoDasRegras(resposta));
      },
      () => {
        if (empresaDasRegras.current !== pedido) return;
        setRegras({ situacao: "falhou" });
      },
    );
  }, [aberta, regras, empresaId]);

  useEffect(() => {
    if (!aberta || !gerencia || conexoes !== undefined) return;
    void lerConexoes().then(setConexoes);
  }, [aberta, gerencia, conexoes]);

  // sem a rota das configurações, a tolerância que se mostra é a da última conciliação
  useEffect(() => {
    if (regras?.situacao !== "sem-rota" || toleranciaDias !== undefined) return;
    const pedido = empresaId;
    toleranciaDaUltimaConciliacao()
      .then((dias) => {
        if (empresaDasRegras.current !== pedido) return;
        setToleranciaDias(dias);
      })
      .catch(() => {
        if (empresaDasRegras.current !== pedido) return;
        setToleranciaDias(null);
      });
  }, [regras, toleranciaDias, empresaId]);

  function escolherTema(escolha: EscolhaDeTema) {
    if (escolha === "sistema") seguirSistema();
    else aplicarTema(escolha);
    setTema(escolha);
    onTema(escolha === "sistema" ? temaDoSistema() : escolha);
  }

  function escolherDensidade(proxima: Densidade) {
    aplicarDensidade(proxima);
    setDensidade(proxima);
  }

  function escolherMenu(quer: boolean) {
    if (menuRecolhido() !== quer) alternarMenu();
    setRecolhido(quer);
  }

  const secoes: Secao[] = [
    {
      id: "conta",
      nome: "Conta",
      icone: UserRound,
      grupo: "Configurações",
      linhas: [
        temSenha
          ? {
              titulo: "E-mail",
              descricao:
                "É com ele que você entra no Ledgr. Ao trocar, mandamos um link para o e-mail novo, e a troca só vale quando você abrir esse link.",
              controle: (
                <AcaoDaConta
                  abrir="Trocar e-mail"
                  confirmar="Enviar link"
                  feito="Link enviado ao e-mail novo. Abra para confirmar."
                  campos={[
                    { id: "email_novo", rotulo: "E-mail novo", tipo: "email", autoComplete: "email" },
                    SENHA_ATUAL,
                  ]}
                  validar={(valores) => (EMAIL_VALIDO.test(valores.email_novo.trim()) ? null : MENSAGEM_EMAIL_INCOMPLETO)}
                  enviar={(valores) => trocarEmail(valores.email_novo, valores.senha_atual)}
                >
                  <span className="cfg-valor">{email}</span>
                </AcaoDaConta>
              ),
            }
          : {
              // o backend recusa a troca na conta só do Google (#149): o e-mail é o da conta Google
              titulo: "E-mail",
              descricao: "É o da sua conta Google, com a qual você entra no Ledgr.",
              controle: <span className="cfg-valor">{email}</span>,
            },
        ...(temSenha
          ? [
              {
                titulo: "Senha",
                descricao: "Troque quando quiser, e na hora se desconfiar que mais alguém sabe.",
                controle: (
                  <AcaoDaConta
                    abrir="Trocar senha"
                    confirmar="Trocar senha"
                    aviso="Ao trocar a senha, as chaves de API e as conexões com o ChatGPT e o Claude que você criou são desligadas. Depois é só criar de novo."
                    feito="Senha trocada."
                    campos={[
                      SENHA_ATUAL,
                      { id: "senha_nova", rotulo: "Senha nova", tipo: "password", autoComplete: "new-password" },
                      {
                        id: "senha_confirmacao",
                        rotulo: "Repita a senha nova",
                        tipo: "password",
                        autoComplete: "new-password",
                      },
                    ]}
                    validar={validarSenhaNova}
                    enviar={(valores) => trocarSenha(valores.senha_atual, valores.senha_nova)}
                  />
                ),
              },
            ]
          : []),
        {
          titulo: "Equipe e papéis",
          descricao: "As pessoas do escritório e o papel de cada uma.",
          controle: (
            <Link href="/empresas?aba=equipe" className="btn btn-secondary" onClick={onFechar}>
              Abrir a Equipe
            </Link>
          ),
        },
        // a cobrança está desligada em produção: sem ela, não há assinatura para mostrar
        ...(cobranca
          ? [
              {
                titulo: "Assinatura",
                descricao: "O plano da conta e o uso dele.",
                controle: (
                  <Link href="/assinatura" className="btn btn-secondary" onClick={onFechar}>
                    Ver a assinatura
                  </Link>
                ),
              },
            ]
          : []),
        {
          titulo: "Sessão",
          descricao:
            "Vale por 7 dias. Com “Manter sessão ativa” desmarcado no login, termina quando o navegador fecha.",
        },
        {
          titulo: "Sair desta conta",
          descricao: "Encerra a sessão em todos os seus aparelhos.",
          controle: (
            <button type="button" className="btn btn-secondary" onClick={onSair}>
              Sair
            </button>
          ),
        },
        {
          titulo: "Desativar conta",
          descricao: papel === "admin"
            ? "Tira o seu acesso ao Ledgr e libera o seu e-mail. Se há outras pessoas na equipe, passe antes a administração para uma delas em Empresas › Equipe (Tornar administrador)."
            : "Tira o seu acesso ao Ledgr e libera o seu e-mail. O que você conferiu e justificou continua no histórico da empresa, com o seu nome.",
          controle: (
            <AcaoDaConta
              abrir="Desativar conta"
              confirmar="Desativar minha conta"
              perigo
              aviso="Você sai na hora e não entra mais nesta conta. Os dados da empresa continuam guardados até a exclusão ser pedida."
              campos={temSenha ? [SENHA_ATUAL] : []}
              enviar={(valores) => desativarConta(temSenha ? valores.senha_atual : null)}
            />
          ),
        },
        {
          titulo: "Excluir os dados da empresa",
          descricao:
            "Apaga os extratos, as conciliações e o histórico da empresa no Ledgr. É feito a pedido, por e-mail, a partir do e-mail da conta.",
          controle: (
            <a href={escreverPara(CONTATO, "Excluir dados da empresa")} className="btn btn-secondary">
              Pedir por e-mail
            </a>
          ),
        },
      ],
    },
    {
      id: "aparencia",
      nome: "Aparência",
      icone: Palette,
      grupo: "Configurações",
      linhas: [
        {
          titulo: "Tema",
          descricao: NOTA_TEMA[tema],
          controle: (
            <Segmentado
              rotulo="Tema"
              valor={tema}
              onEscolher={escolherTema}
              opcoes={[
                { id: "claro", rotulo: "Claro" },
                { id: "escuro", rotulo: "Escuro" },
                { id: "sistema", rotulo: "Sistema" },
              ]}
            />
          ),
        },
        {
          titulo: "Densidade das tabelas",
          descricao: "Compacta deixa as linhas mais baixas, para ver mais lançamentos de uma vez.",
          controle: (
            <Segmentado
              rotulo="Densidade das tabelas"
              valor={densidade}
              onEscolher={escolherDensidade}
              opcoes={[
                { id: "padrao", rotulo: "Padrão" },
                { id: "compacta", rotulo: "Compacta" },
              ]}
            />
          ),
        },
        {
          titulo: "Mascote no app",
          descricao: "Gestos breves no menu, no chat, nas boas-vindas e na confirmação da assinatura. Respeita a redução de movimento do dispositivo.",
          controle: (
            <Segmentado
              rotulo="Mascote no app"
              valor={animarMascote ? "animado" : "parado"}
              onEscolher={(valor) => permitirMovimentoDoMascote(valor === "animado")}
              opcoes={[
                { id: "animado", rotulo: "Animado" },
                { id: "parado", rotulo: "Parado" },
              ]}
            />
          ),
        },
        {
          titulo: "Menu lateral",
          descricao: `Recolhido, o menu mostra só os ícones. Atalho: ${ctrl}+B.`,
          controle: (
            <Segmentado
              rotulo="Menu lateral"
              valor={recolhido ? "recolhido" : "aberto"}
              onEscolher={(valor) => escolherMenu(valor === "recolhido")}
              opcoes={[
                { id: "aberto", rotulo: "Aberto" },
                { id: "recolhido", rotulo: "Recolhido" },
              ]}
            />
          ),
        },
        {
          titulo: "Tutoriais",
          descricao: tutoriaisDeNovo
            ? "Pronto: o tutorial de cada tela abre de novo na próxima vez que você entrar nela."
            : "Os tutoriais do mascote abrem sozinhos uma vez em cada tela. Para revê-los, mostre de novo.",
          controle: tutoriaisDeNovo ? (
            <span className="cfg-feito" role="status">
              Feito
            </span>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                mostrarTutoriaisDeNovo();
                setTutoriaisDeNovo(true);
              }}
            >
              <Undo2 size={16} aria-hidden="true" />
              Mostrar de novo
            </button>
          ),
        },
      ],
    },
    {
      id: "conciliacao",
      nome: "Conciliação",
      icone: ArrowLeftRight,
      grupo: "Configurações",
      linhas: [
        regras?.situacao === "prontas"
          ? {
              titulo: "Tolerância de data",
              descricao: descricaoDaTolerancia(regras.regras),
              controle: (
                <ToleranciaEditavel
                  key={empresaId}
                  regras={regras.regras}
                  onSalvas={(salvas) => setRegras({ situacao: "prontas", regras: salvas })}
                />
              ),
            }
          : regras?.situacao === "falhou"
            ? {
                titulo: "Tolerância de data",
                descricao: SOBRE_A_TOLERANCIA,
                controle: <NaoCarregou aoTentar={() => { setRegras(undefined); setToleranciaDias(undefined); }} />,
              }
            : {
                titulo: "Tolerância de data",
                descricao: typeof toleranciaDias === "number" ? `${SOBRE_A_TOLERANCIA} É a da última conciliação.` : SOBRE_A_TOLERANCIA,
                // carregando as regras, ou o backend sem a rota: a da última conciliação, para leitura
                controle: (
                  <span className="cfg-valor">
                    {regras === undefined ? "Carregando…" : tolerancia(toleranciaDias)}
                  </span>
                ),
              },
        {
          titulo: "Fonte da verdade",
          descricao:
            "O extrato do banco é sempre a fonte da verdade. Toda divergência aparece como “o sistema diverge do banco”.",
          controle: <span className="cfg-valor">Extrato do banco</span>,
        },
        {
          titulo: "Explicações por IA",
          descricao:
            "São geradas ao conciliar, para cada divergência, e têm limite diário. A IA explica; quem decide é você.",
        },
      ],
    },
    // as chaves da API pública (#194) são do admin e do gestor: o analista nem vê a seção
    ...(gerencia
      ? [
          {
            id: "api",
            nome: "API",
            icone: KeyRound,
            grupo: "Configurações" as const,
            linhas: [
              {
                titulo: "Chaves da API",
                descricao:
                  "Para outro sistema ler as conciliações, as divergências e os fechamentos, sem descrição de lançamento nem justificativas. Só leitura; cada chave vale para uma empresa ou para todas.",
              },
            ],
            conteudo: <PainelDeChavesApi />,
          },
        ]
      : []),
    ...(gerencia && integracaoHabilitada
      ? [
          {
            id: "integracao",
            nome: "Integração",
            titulo: empresaAtiva ? `Integração · ${empresaAtiva.nome}` : "Integração",
            icone: Link2,
            grupo: "Configurações" as const,
            linhas: [
              {
                titulo: "Sistema de gestão",
                // ponytail: conferir a redação exata com o ADR-029 em ledgr-docs antes de ligar a flag
                descricao:
                  "O Ledgr busca o extrato do sistema apenas para o período que você escolher, usando a chave emitida pelo próprio sistema de gestão. Ele só lê os lançamentos e não altera nada no seu sistema.",
              },
            ],
            conteudo: <PainelDeIntegracao key={empresaAtiva?.id ?? ""} />,
          },
        ]
      : []),
    // enquanto não se sabe se a conexão está ligada, a seção só aparece para quem pediu por ela
    ...(gerencia && (conexoes ? conexoes.situacao !== "desligada" : secaoId === "conexoes")
      ? [
          {
            id: "conexoes",
            nome: "Conexões",
            icone: PlugZap,
            grupo: "Configurações" as const,
            linhas: [
              {
                titulo: "ChatGPT e Claude",
                ...(conexoes?.situacao === "prontas"
                  ? { descricao: `${SOBRE_AS_CONEXOES} Abaixo, o que a conexão lê e como ligar em quatro passos.` }
                  : {
                      descricao: SOBRE_AS_CONEXOES,
                      controle:
                        conexoes?.situacao === "falhou" ? (
                          <NaoCarregou
                            aoTentar={() => {
                              setConexoes({ situacao: "carregando" });
                              void lerConexoes().then(setConexoes);
                            }}
                          />
                        ) : (
                          <span className="cfg-valor">Carregando…</span>
                        ),
                    }),
              },
            ],
            conteudo: conexoes?.situacao === "prontas" && (
              <PainelDeConexoes itens={conexoes.itens} endereco={conexoes.endereco} onFechar={onFechar} />
            ),
          },
        ]
      : []),
    {
      id: "atalhos",
      nome: "Atalhos de teclado",
      icone: Keyboard,
      grupo: "Configurações",
      linhas: [
        { titulo: "Buscar valor, fornecedor ou data", controle: <span className="cfg-teclas"><Tecla>{ctrl}</Tecla><Tecla>K</Tecla></span> },
        { titulo: "Recolher ou abrir o menu", controle: <span className="cfg-teclas"><Tecla>{ctrl}</Tecla><Tecla>B</Tecla></span> },
        { titulo: "Abrir as configurações", controle: <span className="cfg-teclas"><Tecla>{ctrl}</Tecla><Tecla>,</Tecla></span> },
        {
          titulo: "Andar entre as linhas da comparação",
          descricao: "Com o foco na tabela.",
          controle: <span className="cfg-teclas"><Tecla>↓</Tecla><Tecla>↑</Tecla> ou <Tecla>J</Tecla><Tecla>K</Tecla></span>,
        },
        { titulo: "Abrir a linha da comparação", descricao: "Com o foco na linha.", controle: <span className="cfg-teclas"><Tecla>Enter</Tecla></span> },
        { titulo: "Fechar janelas e menus", controle: <span className="cfg-teclas"><Tecla>Esc</Tecla></span> },
      ],
    },
    {
      id: "privacidade",
      nome: "Privacidade",
      icone: ShieldCheck,
      grupo: "Ledgr",
      linhas: [
        {
          titulo: "Sessão protegida",
          descricao:
            "O acesso fica num cookie que a página não consegue ler, e o navegador nunca fala direto com o servidor do Ledgr: quem fala é o servidor do app.",
        },
        {
          titulo: "Explicações por IA",
          descricao:
            "Com a IA ligada, a descrição dos lançamentos divergentes vai ao provedor de IA com e-mail, CNPJ, CPF, telefone e números longos mascarados.",
        },
      ],
    },
    {
      id: "sobre",
      nome: "Sobre",
      icone: Info,
      grupo: "Ledgr",
      linhas: [
        { titulo: "Ledgr", descricao: "Conciliação do extrato do banco com o extrato do sistema." },
        {
          titulo: "Novidades",
          descricao: `Última atualização em ${new Date(`${ultimaEdicao.data}T12:00:00`).toLocaleDateString("pt-BR")}: ${ultimaEdicao.titulo.inicio} ${ultimaEdicao.titulo.destaque}.`,
          controle: (
            <Link
              href="/novidades"
              className="btn btn-secondary"
              transitionTypes={[TROCA_DE_SISTEMA]}
              onClick={() => {
                // fechar antes: tira a seção do endereço, e a volta é à tela, não à janela
                onFechar();
                lembrarDeOndeVeio();
              }}
            >
              Ver as novidades
            </Link>
          ),
        },
        {
          titulo: "Site",
          controle: (
            <Link href="/" className="btn btn-secondary" onClick={onFechar}>
              Ver o site
            </Link>
          ),
        },
        // em outra aba: quem está no meio de uma conciliação não a perde para ler
        {
          titulo: "Termos de uso",
          controle: (
            <a href="/termos" target="_blank" rel="noopener" className="btn btn-secondary">
              Ler os termos
            </a>
          ),
        },
        {
          titulo: "Política de privacidade",
          controle: (
            <a href="/privacidade" target="_blank" rel="noopener" className="btn btn-secondary">
              Ler a política
            </a>
          ),
        },
        {
          titulo: "Contato",
          controle: (
            <a href={escreverPara(SUPORTE)} className="cfg-link">
              {SUPORTE}
            </a>
          ),
        },
      ],
    },
  ];

  const termo = normalizar(busca.trim());
  const achados = termo
    ? secoes
        .map((secao) => ({
          ...secao,
          linhas: secao.linhas.filter((linha) =>
            normalizar(`${secao.nome} ${linha.titulo} ${linha.descricao ?? ""}`).includes(termo),
          ),
        }))
        .filter((secao) => secao.linhas.length > 0)
    : null;
  const secao = secoes.find((item) => item.id === secaoId) ?? secoes[0];
  const visiveis = achados ? achados.map((item) => item.id) : [secao.id];

  // cada seção tem o seu endereço (`?configuracoes=conexoes`), para mandar alguém direto a ela; só o id dela vai ali.
  // Quem abre a janela lê, e tira ao fechar (menu-lateral.tsx). Sem dependências: quando a página se relê (ao salvar a
  // tolerância, por exemplo), o Next regrava o endereço que ele conhece, sem a seção
  useEffect(() => {
    if (aberta) gravarNoEndereco("configuracoes", secao.id, window.history.state);
  });

  // no celular as abas rolam de lado, e a da seção pedida pode estar fora da vista
  useEffect(() => {
    if (!aberta) return;
    dialogo.current?.querySelector('.cfg-item[aria-current="page"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [aberta, secao.id]);

  // as seções que já apareceram nesta abertura da janela ficam montadas, só escondidas: assim a busca e a
  // troca de seção não apagam um formulário nem a chave mostrada uma vez só (#442). Fechada, a janela não
  // monta seção nenhuma; aqui só se zeram a lista e a busca para a próxima abertura
  if (aberta) {
    const novas = visiveis.filter((id) => !montadas.includes(id));
    if (novas.length > 0) setMontadas([...montadas, ...novas]);
  } else if (montadas.length > 0 || busca !== "") {
    setMontadas([]);
    setBusca("");
  }

  return (
    <dialog
      ref={dialogo}
      className="cfg"
      aria-label="Configurações"
      onCancel={(evento) => {
        // o cancel de um campo de arquivo dentro da janela também borbulha até aqui
        if (evento.target !== evento.currentTarget) return;
        evento.preventDefault();
        fecharSuave();
      }}
      onClose={onFechar}
      // o clique no fundo escuro cai no próprio <dialog>; dentro da janela, cai num filho
      onClick={(evento) => evento.target === evento.currentTarget && fecharSuave()}
    >
      {/* fechada, a janela não tem conteúdo: nada dela fica no caminho do leitor de tela */}
      {aberta && (
        <div className="cfg-moldura">
          {/* a barra de cima, de lado a lado: o nome da janela e o fechar ficam parados enquanto o resto rola */}
          <header className="cfg-topo">
            <p className="cfg-topo-titulo">Configurações</p>
            <button type="button" className="cfg-fechar" aria-label="Fechar configurações" onClick={fecharSuave}>
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <div className="cfg-janela">
            <aside className="cfg-lado">
              <label className="cfg-busca">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Procurar"
                  aria-label="Procurar nas configurações"
                  value={busca}
                  onChange={(evento) => setBusca(evento.target.value)}
                />
              </label>
              {(["Configurações", "Ledgr"] as const).map((grupo) => (
                <div key={grupo} className="cfg-grupo">
                  <p className="cfg-grupo-nome">{grupo}</p>
                  <nav aria-label={grupo}>
                    {secoes
                      .filter((item) => item.grupo === grupo)
                      .map((item) => {
                        const Icone = item.icone;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className="cfg-item"
                            aria-current={!achados && item.id === secao.id ? "page" : undefined}
                            onClick={() => {
                              setSecaoId(item.id);
                              setBusca("");
                            }}
                          >
                            <Icone size={17} aria-hidden="true" />
                            {item.nome}
                          </button>
                        );
                      })}
                  </nav>
                </div>
              ))}
            </aside>

            <div className="cfg-conteudo">

              <div className="cfg-rolagem">
                {secoes.map((item) => {
                  const abertaNestaSecao = item.id === secao.id;
                  const achado = achados?.find((resultado) => resultado.id === item.id);
                  const visivel = visiveis.includes(item.id);
                  if (!montadas.includes(item.id) && !visivel) return null;
                  return (
                    <section
                      key={item.id}
                      aria-labelledby={`cfg-secao-${item.id}`}
                      className={achados === null ? undefined : "cfg-achado"}
                      hidden={!visivel}
                    >
                      <h2 id={`cfg-secao-${item.id}`} className="cfg-titulo">
                        {item.titulo ?? item.nome}
                      </h2>
                      <Linhas linhas={item.linhas} visiveis={achado?.linhas} />
                      {item.conteudo}
                      {/* dentro da janela, para ficar na camada de cima com ela; só com ela aberta, ou o "?"
                          da barra do topo abriria este também, escondido na janela fechada */}
                      {achados === null && aberta && abertaNestaSecao && item.id === "conciliacao" && <Tutorial tela="configuracoes" />}
                    </section>
                  );
                })}
                {achados?.length === 0 && <p className="cfg-vazio">{`Nada encontrado para “${busca.trim()}”.`}</p>}
              </div>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}

/** As linhas que o tutorial do mascote destaca nas Configurações (tutorial/roteiros.ts). */
const ALVO_DA_LINHA: Record<string, string> = { "Tolerância de data": "tolerancia", "Fonte da verdade": "fonte-da-verdade" };

function Linhas({ linhas, visiveis }: { linhas: Linha[]; visiveis?: readonly Linha[] }) {
  return (
    <ul className="cfg-linhas">
      {linhas.map((linha) => (
        <li
          key={linha.chave ?? linha.titulo}
          className="cfg-linha"
          data-tutorial={ALVO_DA_LINHA[linha.titulo]}
          hidden={visiveis !== undefined && !visiveis.includes(linha)}
        >
          <div className="cfg-linha-texto">
            <span className="cfg-linha-titulo">{linha.titulo}</span>
            {linha.descricao && <span className="cfg-linha-descricao">{linha.descricao}</span>}
          </div>
          {linha.controle && <div className="cfg-linha-controle">{linha.controle}</div>}
        </li>
      ))}
    </ul>
  );
}
