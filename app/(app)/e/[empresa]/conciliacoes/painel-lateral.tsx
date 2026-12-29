"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useRoteador } from "@/lib/roteador";
import { sairComSuavidade } from "@/lib/troca-suave";
import { useAvisoDeRolagem } from "./aviso-de-rolagem";

const FOCAVEIS =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

function definirInerte(el: HTMLElement, valor: boolean) {
  el.inert = valor;
  if (valor) el.setAttribute("inert", "");
  else el.removeAttribute("inert");
}

/** Os controles do painel que o Tab alcança, na ordem da tela. */
function focaveisDoPainel(raiz: HTMLElement): HTMLElement[] {
  return [...raiz.querySelectorAll<HTMLElement>(FOCAVEIS)].filter(
    (el) => el.tabIndex !== -1 && !el.closest("[inert]") && el.getAttribute("aria-hidden") !== "true",
  );
}

/**
 * O painel à direita, sobre a tela de onde ele abriu (revisão de estilo de 15/10): a pessoa nunca
 * sai da comparação. Aberto por navegação (rota interceptada, `@painel`), então fechar é voltar no
 * histórico: Esc, o fundo e o X do conteúdo fazem o mesmo `router.back()`, e o botão voltar do
 * navegador também fecha. O fundo escurece pouco, para a comparação continuar legível atrás.
 * Rola sem barra, como o detalhe do painel da comparação: a borda esfuma e o "Mais abaixo" diz que há mais.
 * Enquanto está aberto, o fundo fica inerte e o Tab não sai do painel; ao fechar, o foco volta a quem o abriu.
 */
export function PainelLateral({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  const router = useRoteador();
  const painel = useRef<HTMLElement>(null);
  const fundo = useRef<HTMLDivElement>(null);
  const saindo = useRef(false);
  const disparador = useRef<HTMLElement | null>(null);
  const { caixa, conteudo, medir, descer, acima, abaixo } = useAvisoDeRolagem();

  // Esc e o fundo tocam a saída (160ms: o painel desliza 24px e some, o fundo clareia) antes do `back()`;
  // o botão voltar do navegador continua instantâneo
  function fechar() {
    if (saindo.current) return;
    saindo.current = true;
    void Promise.all([
      sairComSuavidade(
        painel.current,
        [
          { opacity: 1, transform: "translateX(0)" },
          { opacity: 0, transform: "translateX(24px)" },
        ],
        160,
      ),
      sairComSuavidade(fundo.current, [{ opacity: 1 }, { opacity: 0 }], 160),
    ]).then(() => router.back());
  }
  const fecharRef = useRef(fechar);
  useEffect(() => {
    fecharRef.current = fechar;
  });

  useEffect(() => {
    // quem abriu o painel: o foco volta para cá ao fechar, se o botão ainda estiver na página
    disparador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // o foco entra na caixa que rola, para as setas e o Page Down rolarem o painel desde o início
    caixa.current?.focus();

    const painelEl = painel.current;
    const fundoEl = fundo.current;
    const inertes: { el: HTMLElement; antes: boolean }[] = [];
    // sobe até o body: a comparação, o menu e a barra de cima ficam inertes; o fundo continua clicável
    let ramo: HTMLElement | null = painelEl;
    while (ramo && ramo !== document.body) {
      const pai: HTMLElement | null = ramo.parentElement;
      if (!pai) break;
      for (const filho of Array.from(pai.children)) {
        if (!(filho instanceof HTMLElement) || filho === ramo || filho === fundoEl) continue;
        inertes.push({ el: filho, antes: filho.inert });
        definirInerte(filho, true);
      }
      ramo = pai;
    }

    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") {
        fecharRef.current();
        return;
      }
      if (evento.key !== "Tab" || !painel.current) return;
      const lista = focaveisDoPainel(painel.current);
      if (lista.length === 0) {
        evento.preventDefault();
        caixa.current?.focus();
        return;
      }
      const primeiro = lista[0];
      const ultimo = lista[lista.length - 1];
      const ativo = document.activeElement;
      const dentro = ativo instanceof Node && painel.current.contains(ativo);
      // a caixa que rola tem tabIndex -1: o primeiro Tab a partir dela entra no primeiro controle
      if (evento.shiftKey && (!dentro || ativo === primeiro || ativo === caixa.current)) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && (!dentro || ativo === ultimo || ativo === caixa.current)) {
        evento.preventDefault();
        primeiro.focus();
      }
    }
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      for (const { el, antes } of inertes) definirInerte(el, antes);
      const alvo = disparador.current;
      disparador.current = null;
      if (alvo && document.contains(alvo)) alvo.focus({ preventScroll: true });
    };
  }, [caixa]);

  return (
    <>
      <div ref={fundo} className="painel-fundo" data-testid="painel-fundo" aria-hidden="true" onClick={fechar} />
      <aside ref={painel} role="dialog" aria-modal="true" aria-label={rotulo} className="painel-lateral">
        <div
          ref={caixa}
          tabIndex={-1}
          className="painel-rolagem"
          onScroll={medir}
          data-acima={acima || undefined}
          data-abaixo={abaixo || undefined}
        >
          <div ref={conteudo}>{children}</div>
        </div>
        {/* atalho do ponteiro: o teclado e o leitor de tela já rolam a caixa */}
        <button
          type="button"
          className="comp-mais"
          aria-hidden="true"
          tabIndex={-1}
          data-visivel={abaixo || undefined}
          onMouseDown={(evento) => evento.preventDefault()}
          onClick={descer}
        >
          Mais abaixo <ChevronDown size={14} aria-hidden="true" />
        </button>
      </aside>
    </>
  );
}
