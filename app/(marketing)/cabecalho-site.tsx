"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import "../estilos/cabecalho.css";

const SECOES = [
  { rotulo: "O problema", href: "#problema", capitulo: "Cap. II" },
  { rotulo: "Como funciona", href: "#como", capitulo: "Cap. III" },
  { rotulo: "Com a sua IA", href: "#conexao-ia", capitulo: "Cap. IV" },
  { rotulo: "Preços", href: "#preco", capitulo: "Cap. V" },
];

// mesma largura do globals.css: a partir dela volta a navegação completa, então o menu de opções fecha
const TELA_LARGA = "(min-width: 961px)";

// A rolagem nativa pode terminar no ponto calculado antes de as seções
// adiadas ganharem altura. Só corrigir o destino do menu se a pessoa
// não retomou o controle durante o salto.
function conferirChegada(id: string) {
  const visita = new AbortController();
  const { signal } = visita;
  const cancelar = () => visita.abort();
  const conferir = () => {
    if (location.hash !== id) return cancelar();
    const secao = document.getElementById(id.slice(1));
    if (!secao) return cancelar();
    const margem = parseFloat(getComputedStyle(secao).scrollMarginTop) || 0;
    if (Math.abs(secao.getBoundingClientRect().top - margem) > 2) {
      secao.scrollIntoView({ behavior: "instant" });
    }
  };
  for (const evento of ["wheel", "touchstart", "keydown", "pointerdown", "pagehide"]) {
    window.addEventListener(evento, cancelar, { passive: true, signal });
  }
  // O primeiro scrollend pode chegar alinhado e a página se deslocar de novo
  // com a altura definitiva das seções. Conferir também esses saltos tardios,
  // por no máximo cinco segundos e somente até a próxima ação da pessoa.
  const limite = window.setTimeout(cancelar, 5000);
  let espera = 0;
  function estabilizar() {
    window.clearTimeout(espera);
    espera = window.setTimeout(conferir, 100);
  }
  signal.addEventListener("abort", () => {
    window.clearTimeout(limite);
    window.clearTimeout(espera);
  }, { once: true });
  if ("onscrollend" in document) {
    document.addEventListener("scrollend", estabilizar, { signal });
  } else {
    window.addEventListener("scroll", estabilizar, { passive: true, signal });
  }
  return cancelar;
}

const linkNavegacao = { fontSize: 15, color: "var(--color-text)", textDecoration: "none" } as const;

/**
 * As três barras do logo em SVG: no menu aberto a do meio some e as outras cruzam em X (globals.css).
 * O filtro é o grão das faixas escuras (--grao no globals.css), o mesmo ruído e a mesma matriz, só
 * dentro das barras. O ruído conta em unidades do viewBox: 2000 delas cabem nos 30px do botão, então a
 * frequência de lá (0,85 por pixel) vira 0,85 / 66,7.
 */
function BarrasLedgr() {
  return (
    <svg className="site-menu-barras" viewBox="0 0 2000 1627" aria-hidden="true">
      <filter id="ledgr-grao" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.0128" numOctaves={3} result="ruido" />
        {/* a matriz do --grao com ~45% da força: no botão pequeno o grão cheio pesava */}
        <feColorMatrix in="ruido" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  .125 0 0 0 -.035" result="grao" />
        <feComposite in="grao" in2="SourceGraphic" operator="in" result="graoNaBarra" />
        <feMerge>
          <feMergeNode in="SourceGraphic" />
          <feMergeNode in="graoNaBarra" />
        </feMerge>
      </filter>
      {/* o contorno branco do adesivo (logo-barras.png): as mesmas barras com um traço largo, que se
          fundem no vão entre elas como o recorte do adesivo; as classes fazem o contorno virar X junto */}
      <g fill="#fff" stroke="#fff" strokeWidth={220} strokeLinejoin="round">
        <rect className="barra-1" x="60" y="43" width="1162" height="463" rx="231.5" />
        <rect className="barra-2" x="76" y="560" width="1896" height="463" rx="231.5" />
        <rect className="barra-3" x="43" y="1060" width="1629" height="463" rx="231.5" />
      </g>
      <g fill="currentColor" filter="url(#ledgr-grao)">
        <rect className="barra-1" x="60" y="43" width="1162" height="463" rx="231.5" />
        <rect className="barra-2" x="76" y="560" width="1896" height="463" rx="231.5" />
        <rect className="barra-3" x="43" y="1060" width="1629" height="463" rx="231.5" />
      </g>
    </svg>
  );
}

/**
 * Cabeçalho do site. Em telas largas, marca à esquerda e navegação completa; no celular e no tablet,
 * a marca (as barras do logo) vai para a direita e abre um menu de opções, com o convite ao lado.
 */
export function CabecalhoSite({ foraDaLanding = false }: { foraDaLanding?: boolean }) {
  const inicio = foraDaLanding ? "/" : "";
  const [aberto, setAberto] = useState(false);
  const cabecalho = useRef<HTMLElement>(null);
  const botao = useRef<HTMLElement>(null);
  const opcoes = useRef<HTMLDetailsElement>(null);
  const menuId = useId();
  // No começo da página a barra é transparente e se mistura ao hero; depois de 40px ganha fundo e filete.
  // Um marcador a 40px do topo diz quando a página saiu do começo. Nada de ouvir a rolagem: ler
  // window.scrollY no evento forçava o navegador a recalcular o layout a cada quadro (mais de meio
  // segundo de CPU numa rolagem da página inteira, medido em 03/11).
  const [noTopo, setNoTopo] = useState(true);
  const sentinela = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const marcador = sentinela.current;
    if (!marcador || typeof IntersectionObserver === "undefined") return;
    const observador = new IntersectionObserver(([entrada]) => setNoTopo(entrada.isIntersecting));
    observador.observe(marcador);
    return () => observador.disconnect();
  }, []);

  function fechar() {
    if (opcoes.current) opcoes.current.open = false;
    setAberto(false);
  }

  const vincularMenu = useCallback((menu: HTMLDetailsElement | null) => {
    opcoes.current = menu;
    // Um toque pode ter ocorrido antes de o React começar a ouvir o toggle.
    if (!menu?.open) return;
    // Se o link já levou a uma seção, liberar o conteúdo atrás do menu.
    if (document.querySelector(".landing :target")) menu.open = false;
    setAberto(menu.open);
  }, []);

  useEffect(() => {
    // O navegador abre o details antes de disparar toggle. Escape e toque
    // fora já precisam funcionar nesse intervalo, mesmo sem novo render.
    const menu = opcoes.current;
    if (!menu) return;

    function tecla(evento: KeyboardEvent) {
      if (evento.key !== "Escape" || !menu?.open) return;
      fechar();
      botao.current?.focus();
    }
    function toqueFora(evento: PointerEvent) {
      if (menu?.open && !cabecalho.current?.contains(evento.target as Node)) fechar();
    }
    const telaLarga = typeof window.matchMedia === "function" ? window.matchMedia(TELA_LARGA) : null;
    function mudouLargura() {
      if (telaLarga?.matches && menu?.open) fechar();
    }

    document.addEventListener("keydown", tecla);
    document.addEventListener("pointerdown", toqueFora);
    telaLarga?.addEventListener?.("change", mudouLargura);
    return () => {
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("pointerdown", toqueFora);
      telaLarga?.removeEventListener?.("change", mudouLargura);
    };
  }, []);

  const cancelarSalto = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelarSalto.current?.(), []);
  // o Link para a mesma página só troca o endereço (tira o #secao), sem rolar; a subida é
  // suave pelo scroll-behavior do html, e instantânea com movimento reduzido
  const voltarAoInicio = () => {
    fechar();
    if (!foraDaLanding) window.scrollTo({ top: 0 });
  };

  return (
    <>
    <span ref={sentinela} className="site-sentinela" aria-hidden="true" />
    <header
      ref={cabecalho}
      className="site-cabecalho"
      data-no-topo={noTopo && !aberto ? "" : undefined}
      style={{
        position: "sticky",
        top: 0,
        // acima dos cartões de hover da página (z-index 20): empatado, o cartão vinha depois no
        // HTML e passava por cima do cabeçalho
        zIndex: 30,
        background: "color-mix(in srgb, var(--color-bg) 92%, transparent)",
        backdropFilter: "blur(6px)",
        borderBottom: "1px solid var(--color-divider)",
      }}
    >
      <div
        className="site-cabecalho-conteudo"
        style={{
          maxWidth: 1600,
          margin: "0 auto",
          padding: "20px clamp(20px, 4.2vw, 56px)",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px 32px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          {/* a marca leva ao início, como em qualquer site */}
          <Link
            href="/"
            aria-label="Ledgr, voltar ao início"
            onClick={voltarAoInicio}
            style={{ display: "flex", alignItems: "center", gap: 12, color: "inherit", textDecoration: "none" }}
          >
            <Image
              className="site-logo-marca"
              src="/mascotes/logo-barras.png"
              alt=""
              width={1237}
              height={998}
              sizes="32px"
              loading="eager"
              style={{ height: 26, width: "auto" }}
            />
            <span style={{ fontFamily: "var(--font-heading)", fontSize: 23, fontWeight: 600 }}>Ledgr</span>
          </Link>
          <span
            className="site-slogan"
            style={{
              paddingLeft: 12,
              borderLeft: "1px solid var(--color-divider)",
              fontSize: 12,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              whiteSpace: "nowrap",
              color: "color-mix(in srgb, var(--color-text) 68%, transparent)",
            }}
          >
            Conciliação bancária
          </span>
        </div>

        <nav
          aria-label="Navegação principal"
          className="site-nav"
          style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 28px" }}
        >
          {SECOES.map((secao) => (
            // o traço dourado do "Esqueci a senha" do login, sem o filete cinza: a linha só aparece no
            // hover. A cor do texto continua a do cabeçalho
            <a key={secao.href} href={inicio + secao.href} className="link-animado sem-filete" style={linkNavegacao}>
              {secao.rotulo}
            </a>
          ))}
          <Link href="/login" className="btn btn-ghost">
            Entrar
          </Link>
          <Link href="/cadastro" className="btn btn-primary">
            Começar agora
          </Link>
        </nav>

        {/* em tela estreita a navegação some, e o convite fica à mão na barra */}
        <Link href="/cadastro" className="btn btn-primary site-convite">
          Começar agora
        </Link>

        {/* A abertura nativa funciona desde o HTML. O único atributo que pode mudar
            antes da hidratação é open. O React lê a escolha, sem sobrescrevê-la. */}
        <details
          ref={vincularMenu}
          className="site-opcoes"
          suppressHydrationWarning
          onToggle={(evento) => setAberto(evento.currentTarget.open)}
        >
          <summary
            ref={botao}
            role="button"
            className="site-menu-botao"
            aria-label={aberto ? "Fechar menu" : "Abrir menu"}
            aria-expanded={aberto}
            aria-controls={menuId}
          >
            <BarrasLedgr />
          </summary>
          <div id={menuId} className="site-menu">
            <nav aria-label="Menu do site">
              <ul>
                {SECOES.map((secao) => (
                  <li key={secao.href}>
                    <a
                      href={inicio + secao.href}
                      className="site-menu-link"
                      onClick={(evento) => {
                        fechar();
                        cancelarSalto.current?.();
                        if (!foraDaLanding && !evento.ctrlKey && !evento.metaKey && !evento.shiftKey && !evento.altKey) {
                          cancelarSalto.current = conferirChegada(secao.href);
                        }
                      }}
                    >
                      {secao.rotulo}
                      <span className="site-menu-cap" aria-hidden="true">
                        {secao.capitulo}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
              <div className="site-menu-acoes">
                <Link href="/login" className="btn btn-secondary" onClick={fechar}>
                  Entrar
                </Link>
                <Link href="/cadastro" className="btn btn-primary" onClick={fechar}>
                  Começar agora
                </Link>
              </div>
            </nav>
          </div>
        </details>
      </div>
    </header>
    </>
  );
}
