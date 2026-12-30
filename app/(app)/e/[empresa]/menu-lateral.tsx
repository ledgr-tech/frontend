"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as EventoMouse,
  type PointerEvent as EventoPonteiro,
} from "react";
import Link from "@/lib/link-do-app";
import { usePathname, useSearchParams } from "next/navigation";
import { caminhoSemEmpresa } from "@/lib/rotas";
import { iniciais as iniciaisDoNome } from "@/lib/iniciais";
import { useEmpresaAtiva } from "@/lib/empresa-ativa";
import {
  ArrowLeftRight,
  Building2,
  CalendarCheck,
  ChevronsUpDown,
  CreditCard,
  Files,
  History,
  House,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sun,
  X,
  type LucideIcon,
} from "lucide-react";
import { PainelAssistente } from "./assistente/painel";
import { SeletorDeEmpresa } from "./seletor-de-empresa";
import { MascoteNoArco, type MascoteNoApp } from "./mascote-no-arco";
import { RostoDoLedgr } from "./rosto-do-ledgr";
import { useCobranca } from "./conta";
import { gravarNoEndereco } from "./gravar-no-endereco";
import { LogoBarras } from "./logo-barras";
import { alternarMenu, menuRecolhido } from "./menu";
import { aplicarTema, temaAtual, type Tema } from "./tema";
import { ABRIR_CONFIGURACOES } from "@/lib/eventos";
import type { Papel } from "@/lib/papel";
import { CURVA_DE_SAIDA, usePresenca } from "@/lib/troca-suave";

const importarConfiguracoes = () => import("./configuracoes");

function prepararConfiguracoes() {
  // Se a rede falhar, a abertura ainda pode tentar de novo.
  void importarConfiguracoes().catch(() => undefined);
}

/** A primeira abertura carrega o módulo. Depois a janela guarda a seção e as regras da empresa. */
function ConfiguracoesSobDemanda(props: React.ComponentProps<typeof import("./configuracoes").Configuracoes>) {
  const [Janela, setJanela] = useState<typeof import("./configuracoes").Configuracoes>();
  const [falhou, setFalhou] = useState(false);
  const aviso = useRef<HTMLDialogElement>(null);
  const { aberta, onFechar } = props;

  useEffect(() => {
    if (!aberta || Janela) return;
    let vigente = true;
    const dialogo = aviso.current;
    // Na abertura rápida, evita piscar um segundo diálogo antes da janela.
    const espera = setTimeout(() => dialogo?.showModal?.(), 150);
    importarConfiguracoes().then(
      ({ Configuracoes }) => { if (vigente) setJanela(() => Configuracoes); },
      () => { if (vigente) setFalhou(true); },
    );
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [aberta, Janela]);

  if (Janela) return <Janela {...props} />;
  if (!aberta) return null;
  function fechar() {
    setFalhou(false);
    onFechar();
  }

  return (
    <dialog className="espia" ref={aviso} aria-label="Abrindo configurações" onCancel={fechar}>
      <div className="dialog">
        <p role="status" className="dialog-body">
          {falhou ? "Não foi possível carregar as configurações. Feche e tente de novo." : "Carregando configurações…"}
        </p>
        <button type="button" className="btn btn-secondary" onClick={fechar}>Fechar</button>
      </div>
    </dialog>
  );
}

type ItemMenu = {
  nome: string;
  icone: LucideIcon;
  href: string;
  /** Rotas que deixam este item aceso, além do próprio href. */
  tambem?: string[];
};

// A visão geral (home, que o design não tem) e os cinco destinos do design
// (navItens em Ledgr.dc.html), na mesma ordem. O nome de cada um é também o da aba (titulo-da-aba.tsx).
export const ITENS: ItemMenu[] = [
  { nome: "Visão geral", icone: House, href: "/visao-geral" },
  { nome: "Extratos", icone: Files, href: "/extratos" },
  { nome: "Conciliações", icone: ArrowLeftRight, href: "/dashboard", tambem: ["/conciliacoes"] },
  { nome: "Fechamentos", icone: CalendarCheck, href: "/fechamentos" },
  { nome: "Histórico", icone: History, href: "/historico" },
  { nome: "Empresas", icone: Building2, href: "/empresas" },
  { nome: "Assinatura", icone: CreditCard, href: "/assinatura" },
];

// Na cor do texto, com o traço do guia que o Shell passa a todo ícone (traco-icone.ts):
// o ícone acompanha o filete do sistema em vez de competir com o nome do item.
const ICONE = { size: 18, "aria-hidden": true } as const;

function estaAtivo(item: ItemMenu, caminho: string): boolean {
  if (caminho === item.href) return true;
  return (item.tambem ?? []).some((prefixo) => caminho.startsWith(prefixo));
}

// Recolhido, o menu abre por cima do conteúdo com o mouse parado nele: o "peek" do Notion e do
// Linear. 150 ms para não abrir com o mouse só de passagem, e 300 ms para fechar, para quem
// escorrega para fora e volta.
const ATRASO_ABRIR_MS = 150;
const ATRASO_FECHAR_MS = 300;

// A largura do menu aberto por cima anima entre a coluna de ícones e a de aberto (as duas no
// globals.css). É width, e não um recorte: os botões e o item aceso encolhem junto com o menu, e a
// coluna de ícones é o próprio menu aberto estreitado, sem troca de layout no fim (o modo ícone do
// shadcn/ui). Só o menu refaz o layout a cada quadro; ele passa por cima, e a página não se mexe.
const LARGURA_RECOLHIDO = "64px";
const LARGURA_ABERTO = "248px";
// A curva da casa (--ease-out) e as durações do guia (MV-01, MV-02): o menu é um painel e abre em
// 300 ms (--dur-painel); fecha em 200 ms (--dur-padrao), o par assimétrico do Material para o que
// entra e sai da tela.
const CURVA = CURVA_DE_SAIDA;
const DURACAO_ABRIR_MS = 300;
const DURACAO_FECHAR_MS = 200;

/** Anima só onde dá e onde a pessoa não pediu menos movimento (o jsdom não tem element.animate). */
function podeAnimar(elemento: HTMLElement | null): elemento is HTMLElement {
  if (!elemento || typeof elemento.animate !== "function") return false;
  return !(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
}

/**
 * Desliza o conteúdo da posição de antes até a nova (FLIP): a página já está no lugar novo e só o
 * transform anda, sem refazer o layout das tabelas a cada quadro.
 */
function deslizarConteudo(antes: number | undefined, duracao: number) {
  const principal = document.querySelector<HTMLElement>(".app-principal");
  if (antes === undefined || !podeAnimar(principal)) return;
  const deslocamento = antes - principal.getBoundingClientRect().left;
  if (deslocamento === 0) return;
  principal.animate({ transform: [`translateX(${deslocamento}px)`, "translateX(0)"] }, { duration: duracao, easing: CURVA });
}

export function MenuLateral({
  email,
  nome: nomeDaPessoa = "",
  empresa,
  temSenha,
  papel = "admin",
  onSair,
}: {
  email: string;
  /** O nome de quem está logado, do `GET /me`; vazio, o cartão usa o começo do e-mail. */
  nome?: string;
  /** Vazia enquanto o backend não devolve a razão social: aí o cartão mostra só o nome. */
  empresa: string;
  /** Falso na conta que só entra pelo Google: as configurações não oferecem trocar a senha. */
  temSenha: boolean;
  papel?: Papel;
  onSair: () => void;
}) {
  // o item ativo se acha pelo caminho da tela, sem o /e/<empresa>
  const caminho = caminhoSemEmpresa(usePathname());
  const cobranca = useCobranca();
  const empresaAtiva = useEmpresaAtiva();
  // null enquanto não sabemos: o tema só é legível no cliente, e chutar "claro"
  // faria o ícone trocar sozinho depois da hidratação
  const [tema, setTema] = useState<Tema | null>(null);
  const [contaAberta, setContaAberta] = useState(false);
  const conta = usePresenca(contaAberta);
  // `?configuracoes=conexoes` abre a janela na seção, que ela confere se existe. Vale na chegada: depois, a seção no
  // endereço de uma janela fechada é a que sobrou numa tela do histórico
  const secaoDoEndereco = useSearchParams().get("configuracoes");
  const [configAberta, setConfigAberta] = useState(Boolean(secaoDoEndereco));
  // a seção pedida por fora: a do endereço ou o "Definir agora" do roteiro da Visão geral
  const [secaoPedida, setSecaoPedida] = useState(secaoDoEndereco ?? undefined);
  // fechada, a janela sai do endereço: ao fechar e ao voltar a uma tela que ficou com a seção. A que o Next conhece ele
  // poria de volta, e por isso precisa saber que ela saiu
  useEffect(() => {
    if (!configAberta) gravarNoEndereco("configuracoes", null, secaoDoEndereco ? null : window.history.state);
  }, [configAberta, secaoDoEndereco]);
  const [assistente, setAssistente] = useState<"novo" | "aberto" | "fechado">("novo");
  const assistenteAberto = assistente === "aberto";
  const alternarAssistente = () => setAssistente((atual) => atual === "aberto" ? "fechado" : "aberto");
  const mascote = useRef<MascoteNoApp>(null);
  // no celular (até 900px) as seções ficam atrás do botão Menu, senão ocupam meia tela antes do conteúdo
  const [secoesAbertas, setSecoesAbertas] = useState(false);
  // no celular, ir para outra tela fecha o menu: vale também para a busca, os avisos e a ajuda, que
  // moram nele (M-01) e navegam por conta própria
  const [caminhoDoMenu, setCaminhoDoMenu] = useState(caminho);
  if (caminhoDoMenu !== caminho) {
    setCaminhoDoMenu(caminho);
    setSecoesAbertas(false);
  }
  const botaoAssistente = useRef<HTMLButtonElement>(null);
  const botaoMenuCelular = useRef<HTMLButtonElement>(null);
  const caixaConta = useRef<HTMLDivElement>(null);
  const botaoConta = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const abrir = (evento: Event) => {
      setSecaoPedida((evento as CustomEvent<{ secao: string }>).detail?.secao);
      setConfigAberta(true);
    };
    window.addEventListener(ABRIR_CONFIGURACOES, abrir);
    return () => window.removeEventListener(ABRIR_CONFIGURACOES, abrir);
  }, []);
  const botaoRecolher = useRef<HTMLButtonElement>(null);
  const botaoAbrir = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);
  // "aberto": recolhido, mas aberto por cima com o mouse; "fechando": o recorte voltando aos 64px
  const [espiar, setEspiar] = useState<"aberto" | "fechando" | null>(null);
  const [mouseDentro, setMouseDentro] = useState(false);
  const revelacao = useRef<Animation | null>(null);
  // o que foi aberto dali segura o menu aberto, mesmo com o mouse fora
  const algoAberto = contaAberta || assistenteAberto || configAberta;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTema(temaAtual());
  }, []);

  // abre por cima depois de um instante com o mouse parado no menu recolhido; deitado (até
  // 900px) ele não recolhe
  useEffect(() => {
    if (!mouseDentro || espiar !== null || !menuRecolhido()) return;
    if (window.matchMedia?.("(max-width: 900px)").matches) return;
    const timer = setTimeout(() => setEspiar("aberto"), ATRASO_ABRIR_MS);
    return () => clearTimeout(timer);
  }, [mouseDentro, espiar]);

  // e fecha um pouco depois que o mouse sai
  useEffect(() => {
    if (mouseDentro || espiar !== "aberto" || algoAberto) return;
    const timer = setTimeout(() => setEspiar(podeAnimar(menu.current) ? "fechando" : null), ATRASO_FECHAR_MS);
    return () => clearTimeout(timer);
  }, [mouseDentro, espiar, algoAberto]);

  // A largura anda antes da pintura, junto com a troca que o data-espiar faz no CSS. Interrompida no
  // meio (o mouse voltou enquanto fechava), parte de onde está, não do começo.
  useLayoutEffect(() => {
    const elemento = menu.current;
    const anterior = revelacao.current;
    const larguraAgora = anterior?.playState === "running" && elemento ? getComputedStyle(elemento).width : null;
    anterior?.cancel();
    revelacao.current = null;
    if (espiar === null || !podeAnimar(elemento)) return;
    if (espiar === "aberto") {
      revelacao.current = elemento.animate(
        { width: [larguraAgora ?? LARGURA_RECOLHIDO, LARGURA_ABERTO] },
        { duration: DURACAO_ABRIR_MS, easing: CURVA },
      );
      return;
    }
    // fechando: a largura fica parada nos 64px até o estado de recolhido entrar no lugar
    const fechar = elemento.animate(
      { width: [larguraAgora ?? LARGURA_ABERTO, LARGURA_RECOLHIDO] },
      { duration: DURACAO_FECHAR_MS, easing: CURVA, fill: "forwards" },
    );
    fechar.onfinish = () => setEspiar(null);
    revelacao.current = fechar;
  }, [espiar]);

  // só o mouse: no toque não existe "passar por cima", e o toque num ícone já é para navegar
  function aoEntrar(evento: EventoPonteiro) {
    if (evento.pointerType !== "mouse") return;
    setMouseDentro(true);
    if (espiar === "fechando") setEspiar("aberto");
  }

  function aoSair(evento: EventoPonteiro) {
    if (evento.pointerType === "mouse") setMouseDentro(false);
  }

  // Aberto por cima, ir para outra tela fecha o menu, como o peek do Notion e do Linear: aberto, ele
  // ficava sobre a tela nova enquanto ela carregava. O mouse continua em cima; só volta a abrir por
  // cima depois de sair e voltar. Ctrl+clique abre em outra aba, e aí a tela não muda.
  function aoNavegar(evento: EventoMouse) {
    setSecoesAbertas(false);
    if (!espiar || evento.ctrlKey || evento.metaKey || evento.shiftKey) return;
    setMouseDentro(false);
    setEspiar(podeAnimar(menu.current) ? "fechando" : null);
  }

  // Ctrl+B (⌘B no Mac) recolhe e abre — o atalho dos editores de código e do
  // sidebar do shadcn/ui, que é a referência de mercado para menu recolhível.
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      // sem animação: atalho de teclado troca na hora, como o Raycast e os editores
      if (evento.key.toLowerCase() === "b" && (evento.metaKey || evento.ctrlKey)) {
        evento.preventDefault();
        // recolhido com o mouse em cima, só volta a abrir por cima depois que o mouse sair e voltar
        if (alternarMenu()) setMouseDentro(false);
        setEspiar(null);
      }
      // Ctrl+, (⌘, no Mac): o atalho de preferências do Mac, do Claude e dos editores
      if (evento.key === "," && (evento.metaKey || evento.ctrlKey)) {
        evento.preventDefault();
        setContaAberta(false);
        setConfigAberta(true);
      }
      if (evento.key === "Escape") {
        setContaAberta(false);
        // fechado de dentro, o foco volta ao nome da conta em vez de cair no <body> (AC-02)
        if (caixaConta.current?.contains(document.activeElement)) botaoConta.current?.focus();
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  // O item que abriu as configurações sumiu junto com o menu da conta, então o
  // <dialog> não tem para onde devolver o foco: ele volta ao nome da conta. Roda
  // depois do efeito da janela (filho antes do pai), já com o modal fechado —
  // antes disso o resto da página está inerte e o foco não pega.
  const configJaAbriu = useRef(false);
  useEffect(() => {
    if (configAberta) {
      configJaAbriu.current = true;
      return;
    }
    if (configJaAbriu.current) botaoConta.current?.focus();
  }, [configAberta]);

  useEffect(() => {
    function aoClicarFora(evento: MouseEvent) {
      if (!caixaConta.current?.contains(evento.target as Node)) setContaAberta(false);
    }
    document.addEventListener("mousedown", aoClicarFora);
    return () => document.removeEventListener("mousedown", aoClicarFora);
  }, []);

  // Recolher e abrir são dois botões, e o CSS mostra um de cada vez pelo atributo
  // de <html>. Assim o menu já abre certo antes da hidratação, sem estado no React.
  // O botão clicado some, então o foco passa para o que apareceu no lugar.
  function alternar() {
    const antes = document.querySelector(".app-principal")?.getBoundingClientRect().left;
    const recolhido = alternarMenu();
    if (recolhido) {
      // recolhe deslizando: o menu fica por cima e encolhe até a coluna de ícones. O mouse está no
      // botão de recolher; só volta a abrir por cima depois de sair e voltar
      setMouseDentro(false);
      setEspiar(podeAnimar(menu.current) ? "fechando" : null);
    } else {
      setEspiar(null);
    }
    deslizarConteudo(antes, recolhido ? DURACAO_FECHAR_MS : DURACAO_ABRIR_MS);
    (recolhido ? botaoAbrir : botaoRecolher).current?.focus();
  }

  function alternarTema() {
    const proximo: Tema = tema === "escuro" ? "claro" : "escuro";
    aplicarTema(proximo);
    setTema(proximo);
  }

  // o rótulo diz para onde vai, não onde está — é o que o design faz
  const rotuloTema = tema === "escuro" ? "Tema claro" : "Tema escuro";
  // aberto por cima, o mesmo botão deixa o menu aberto de vez
  const rotuloAbrir = espiar ? "Fixar menu" : "Abrir menu";

  // o nome do /me ("Gabriela Gestora" → "GG", como na Equipe); sem ele, o e-mail:
  // "financeiro@telhacerta.com.br" → "Financeiro" e "FI"
  const apelido = email.split("@")[0] ?? "";
  const nomeLimpo = nomeDaPessoa.trim().replace(/\s+/g, " ");
  const nome = nomeLimpo || apelido.charAt(0).toUpperCase() + apelido.slice(1);
  const iniciais = nomeLimpo ? iniciaisDoNome(nomeLimpo) : apelido.slice(0, 2).toUpperCase();

  return (
    <aside
      ref={menu}
      className="app-aside"
      data-espiar={espiar ?? undefined}
      data-secoes={secoesAbertas ? "abertas" : undefined}
      onPointerEnter={aoEntrar}
      onPointerLeave={aoSair}
    >
      <div className="app-aside-topo">
        <span className="app-aside-marca">
          <LogoBarras className="app-logo" />
          <span>Ledgr</span>
        </span>
        <button
          ref={botaoRecolher}
          type="button"
          className="app-icone-botao app-menu-recolher app-dica"
          aria-label="Recolher menu"
          data-dica="Recolher menu · Ctrl+B"
          onClick={alternar}
        >
          <PanelLeftClose {...ICONE} />
        </button>
        {/* recolhido, o logo é o próprio botão de abrir e vira o ícone no hover; aberto por
            cima, é só o ícone, ao lado da marca, e fixa o menu aberto */}
        <button
          ref={botaoAbrir}
          type="button"
          className="app-menu-abrir app-dica"
          aria-label={rotuloAbrir}
          data-dica={`${rotuloAbrir} · Ctrl+B`}
          onClick={alternar}
        >
          <LogoBarras className="app-logo" />
          <PanelLeftOpen {...ICONE} className="app-menu-abrir-icone" />
        </button>
        {/* no celular a barra é uma só (M-01): a marca, a empresa da aba e o Menu; no desktop o seletor
            fica na barra de cima, ao lado de Avisos, e este some pelo CSS */}
        <span className="app-aside-empresa">
          <SeletorDeEmpresa />
        </span>
        <button
          type="button"
          className="app-icone-botao app-menu-celular"
          ref={botaoMenuCelular}
          aria-label="Menu"
          aria-expanded={secoesAbertas}
          aria-controls="secoes-do-app"
          onClick={() => {
            // aberto, o menu entra no fluxo da página, no topo dela: de uma tela rolada ele abriria fora da vista
            if (!secoesAbertas) window.scrollTo({ top: 0 });
            setSecoesAbertas((abertas) => !abertas);
          }}
        >
          {/* aberto, o mesmo botão fecha: o X dos menus de celular */}
          {secoesAbertas ? <X {...ICONE} /> : <Menu {...ICONE} />}
        </button>
      </div>

      <Link
        href="/conciliacoes/nova"
        className="app-nav-item app-nav-nova app-dica"
        data-dica="Nova conciliação"
        onClick={aoNavegar}
      >
        <Plus {...ICONE} />
        <span className="app-rotulo">Nova conciliação</span>
      </Link>

      <nav id="secoes-do-app" className="app-nav" aria-label="Seções do app">
        {/* sem cobrança (`cobranca_habilitada` do /me), a Assinatura some do menu */}
        {ITENS.filter((item) => cobranca || item.href !== "/assinatura").map((item) => {
          const Icone = item.icone;
          const ativo = estaAtivo(item, caminho);
          return (
            <Link
              key={item.nome}
              href={item.href}
              className="app-nav-item app-dica"
              data-dica={item.nome}
              aria-current={ativo ? "page" : undefined}
              data-ativo={ativo ? "true" : undefined}
              onClick={aoNavegar}
            >
              <Icone {...ICONE} />
              <span className="app-rotulo">{item.nome}</span>
            </Link>
          );
        })}
      </nav>

      {/* o cartão "chatbot" do APP em Ledgr.dc.html: abre a conversa num painel ao lado */}
      <div className="app-assistente-envelope">
        <button
          ref={botaoAssistente}
          type="button"
          className="app-assistente app-dica"
          data-dica="Fale com o Ledgr"
          aria-haspopup="dialog"
          aria-expanded={assistenteAberto}
          aria-controls={assistenteAberto ? "painel-assistente" : undefined}
          onClick={alternarAssistente}
          onPointerEnter={() => mascote.current?.passarOMouse(true)}
          onPointerLeave={() => mascote.current?.passarOMouse(false)}
        >
          {/* no menu recolhido, no celular e em janela baixa, no lugar do arco; com o chat aberto, ele só espia */}
          <RostoDoLedgr rosto={assistenteAberto ? "espiando" : "sereno"} />
          <span className="app-rotulo app-assistente-texto">
            <span className="app-assistente-chamada">Assistente</span>
            <span className="app-assistente-titulo">Fale com o Ledgr</span>
            <span className="app-assistente-detalhe">O mês e como usar o app</span>
          </span>
        </button>
        <MascoteNoArco lugar="barra" mascote={mascote} recolhido={assistenteAberto} aoClicar={alternarAssistente} />
        {assistente !== "novo" && (
          <PainelAssistente
            key={empresaAtiva?.id ?? ""}
            id="painel-assistente"
            aberto={assistenteAberto}
            onFechar={() => {
              setAssistente("fechado");
              botaoAssistente.current?.focus();
              if (document.activeElement !== botaoAssistente.current) botaoMenuCelular.current?.focus();
            }}
          />
        )}
      </div>

      <div className="app-aside-rodape">
        <div className="app-conta-envelope" ref={caixaConta}>
          <button
            ref={botaoConta}
            type="button"
            className="app-conta app-dica"
            data-dica={[nome, empresa].filter(Boolean).join(" · ")}
            aria-haspopup="dialog"
            aria-expanded={contaAberta}
            aria-controls={contaAberta ? "menu-conta" : undefined}
            onClick={() => setContaAberta((aberta) => !aberta)}
          >
            <span className="app-conta-iniciais" aria-hidden="true">
              {iniciais}
            </span>
            {/* o nome e a empresa cortam com reticências: inteiros ao passar o mouse (#608) */}
            <span className="app-rotulo app-conta-texto" title={[nome, empresa].filter(Boolean).join(" · ")}>
              <span className="app-conta-nome">{nome}</span>
              {empresa && <span className="app-conta-empresa">{empresa}</span>}
            </span>
            <ChevronsUpDown {...ICONE} size={15} className="app-conta-seta" />
          </button>

          {conta.montado && (
            <div id="menu-conta" role="dialog" aria-label="Conta" className="app-painel app-conta-painel" data-saindo={conta.saindo || undefined}>
              {/* quebra só no "@": o nome numa linha e o domínio na outra, nunca uma letra solta */}
              <span className="app-conta-email" title={email}>
                {email.split("@")[0]}
                {email.includes("@") && (
                  <>
                    <wbr />@{email.slice(email.indexOf("@") + 1)}
                  </>
                )}
              </span>
              <button
                type="button"
                className="app-conta-sair"
                onPointerEnter={prepararConfiguracoes}
                onFocus={prepararConfiguracoes}
                onClick={() => {
                  setContaAberta(false);
                  setConfigAberta(true);
                }}
              >
                <Settings {...ICONE} size={16} />
                Configurações
                <span className="app-conta-atalho" aria-hidden="true">
                  Ctrl ,
                </span>
              </button>
              <button
                type="button"
                className="app-conta-sair"
                onClick={() => {
                  // o menu fecha antes: se não der para sair, a janela que avisa devolve o foco ao nome da conta
                  setContaAberta(false);
                  botaoConta.current?.focus();
                  onSair();
                }}
              >
                <LogOut {...ICONE} size={16} />
                Sair
              </button>
            </div>
          )}
        </div>

        {tema !== null && (
          <button
            type="button"
            className="app-icone-botao app-dica"
            aria-label={rotuloTema}
            data-dica={rotuloTema}
            onClick={alternarTema}
          >
            {tema === "escuro" ? <Sun {...ICONE} /> : <Moon {...ICONE} />}
          </button>
        )}
      </div>

      <ConfiguracoesSobDemanda
        aberta={configAberta}
        secao={secaoPedida}
        onFechar={() => {
          setConfigAberta(false);
          setSecaoPedida(undefined);
        }}
        email={email}
        temSenha={temSenha}
        papel={papel}
        onSair={onSair}
        onTema={setTema}
      />
    </aside>
  );
}
