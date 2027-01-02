"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "@/lib/link-do-app";
import { usePathname } from "next/navigation";
import { caminhoSemEmpresa } from "@/lib/rotas";
import { BookOpen, CircleHelp, LibraryBig, Newspaper, RotateCcw } from "lucide-react";
import { abrirAjuda, abrirTutorial } from "@/lib/eventos";
import { usePresenca } from "@/lib/troca-suave";
import { telaDoCaminho } from "../tutorial/tela-do-caminho";
import { useTelaDoTutorial } from "../tutorial/tutorial-da-rota";
import { idDaAjuda } from "../../../../(ajuda)/ajuda/ajuda-contextual";
import { lembrarDeOndeVeio } from "../../../../(ajuda)/ajuda/voltar";
import { contarNaoVistas, EDICOES } from "@/lib/novidades";
import { novidadesVistasEm } from "@/lib/novidades-vistas";
import { useEmail } from "../conta";
import { TROCA_DE_SISTEMA } from "../../../../transicao-de-tela";

const ICONE = { size: 18, "aria-hidden": true } as const;

// a página de Novidades marca como visto em outra rota (este menu remonta na volta) ou em outra aba ("storage")
function ouvirOutraAba(avisar: () => void) {
  window.addEventListener("storage", avisar);
  return () => window.removeEventListener("storage", avisar);
}

/** Quantas novidades a pessoa ainda não viu. O "visto" mora no navegador: no servidor (e na hidratação), zero. */
function useNovidadesNaoVistas(): number {
  const email = useEmail();
  return useSyncExternalStore(
    ouvirOutraAba,
    () => contarNaoVistas(EDICOES, novidadesVistasEm(email)),
    () => 0,
  );
}

/**
 * O botão de ajuda da barra do topo (#171), no desenho do "Avisos" ao lado. Abre um menu com o que
 * a tela aberta tem: a ajuda dela num painel, o tutorial do mascote e, sempre, a Central de ajuda e as
 * Novidades (com o selo e a bolinha dourada enquanto houver nota não vista).
 */
export function MenuDeAjuda() {
  const [aberto, setAberto] = useState(false);
  const presenca = usePresenca(aberto);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const tela = telaDoCaminho(caminhoSemEmpresa(usePathname()));
  const temTutorial = useTelaDoTutorial() !== null;
  const pagina = idDaAjuda(tela);
  const novas = useNovidadesNaoVistas();

  useEffect(() => {
    if (!aberto) return;
    function aoClicarFora(evento: MouseEvent) {
      if (!caixa.current?.contains(evento.target as Node)) setAberto(false);
    }
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key !== "Escape") return;
      setAberto(false);
      botao.current?.focus();
    }
    document.addEventListener("mousedown", aoClicarFora);
    window.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      window.removeEventListener("keydown", aoTeclar);
    };
  }, [aberto]);

  function escolher(acao: () => void) {
    setAberto(false);
    // o item some com o menu: quem abre guarda o botão, e o foco volta a ele ao fechar
    botao.current?.focus();
    acao();
  }

  return (
    <div className="ajd-menu-envelope" ref={caixa}>
      <button
        ref={botao}
        type="button"
        className="app-avisos-botao ajd-botao"
        aria-haspopup="dialog"
        aria-expanded={aberto}
        aria-controls={aberto ? "menu-de-ajuda" : undefined}
        aria-label="Ajuda"
        onClick={() => setAberto((estava) => !estava)}
      >
        <CircleHelp {...ICONE} />
        <span className="ajd-botao-rotulo">Ajuda</span>
        {novas > 0 && <span className="ajd-botao-ponto" aria-hidden="true" />}
      </button>

      {presenca.montado && (
        <div id="menu-de-ajuda" role="dialog" aria-label="Ajuda" className="app-painel ajd-menu" data-saindo={presenca.saindo || undefined}>
          {pagina && (
            <button
              type="button"
              className="ajd-menu-item"
              onClick={() => escolher(abrirAjuda)}
            >
              <BookOpen {...ICONE} />
              <span className="ajd-menu-titulo">Ajuda desta tela</span>
              <span className="ajd-menu-detalhe">
                Os passos e o que fazer se der errado.
              </span>
            </button>
          )}
          {temTutorial && (
            <button
              type="button"
              className="ajd-menu-item"
              onClick={() => escolher(abrirTutorial)}
            >
              <RotateCcw {...ICONE} />
              <span className="ajd-menu-titulo">Rever o tutorial</span>
              <span className="ajd-menu-detalhe">
                O mascote mostra a tela de novo.
              </span>
            </button>
          )}
          <Link
            href={pagina ? `/ajuda/${pagina}` : "/ajuda"}
            className="ajd-menu-item"
            transitionTypes={[TROCA_DE_SISTEMA]}
            onClick={() => {
              lembrarDeOndeVeio();
              setAberto(false);
            }}
          >
            <LibraryBig {...ICONE} />
            <span className="ajd-menu-titulo">Central de ajuda</span>
            <span className="ajd-menu-detalhe">Todas as telas, com busca.</span>
          </Link>
          <Link
            href="/novidades"
            className="ajd-menu-item"
            transitionTypes={[TROCA_DE_SISTEMA]}
            onClick={() => {
              lembrarDeOndeVeio();
              setAberto(false);
            }}
          >
            <Newspaper {...ICONE} />
            <span className="ajd-menu-titulo">
              Novidades
              {novas > 0 && (
                <span className="selo selo-atencao ajd-menu-selo">{novas === 1 ? "1 nova" : `${novas} novas`}</span>
              )}
            </span>
            <span className="ajd-menu-detalhe">O que mudou no Ledgr.</span>
          </Link>
        </div>
      )}
    </div>
  );
}
