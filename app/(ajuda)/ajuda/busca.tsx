"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { useTeclaDeAtalho } from "@/lib/plataforma";
import { buscarNaAjuda, prepararBusca } from "./buscar";
import type { ConteudoDaAjuda } from "./conteudo";

type Paginas = ReturnType<typeof prepararBusca>;
let leitura: Promise<Paginas> | undefined;

/** O texto da Central inteira, pedido uma vez e só quando alguém usa a busca. A falha não fica guardada. */
function lerConteudo() {
  leitura ??= fetch("/ajuda/conteudo.json")
    .then(async (resposta) => {
      if (!resposta.ok) throw new Error(`/ajuda/conteudo.json: ${resposta.status}`);
      return prepararBusca(((await resposta.json()) as ConteudoDaAjuda).paginas);
    })
    .catch((erro) => {
      leitura = undefined;
      throw erro;
    });
  return leitura;
}

/**
 * A busca da Central, no desenho e com o atalho da busca do topo do app. No teclado: Ctrl K leva ao campo, as setas
 * escolhem, Enter abre (sem escolha, a primeira), Esc fecha e a seta para baixo reabre. O termo fica só na tela: não vai
 * para o endereço, o servidor nem o título da aba.
 */
export function BuscaDaCentral({ contato }: { contato: ReactNode }) {
  const [termo, setTermo] = useState("");
  const [paginas, setPaginas] = useState<Paginas | "falhou" | null>(null);
  const [aberta, setAberta] = useState(false);
  // qual resultado a seta está apontando; -1 = nenhum
  const [ativo, setAtivo] = useState(-1);
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const tecla = useTeclaDeAtalho();
  const achados = useMemo(() => (Array.isArray(paginas) ? buscarNaAjuda(paginas, termo) : []), [paginas, termo]);

  const painelAberto = aberta && termo.trim() !== "";
  const temLista = painelAberto && achados.length > 0;
  const anuncio = !painelAberto ? "" : paginas === null ? "Buscando…" : paginas === "falhou" ? "Não deu para buscar agora."
    : achados.length === 0 ? "Nada encontrado" : `${achados.length} ${achados.length === 1 ? "página encontrada" : "páginas encontradas"}`;

  // a página abre com o foco no título, depois do menu: sem o atalho, o teclado chegaria aqui só voltando link a link
  useEffect(() => {
    function aoTeclarNaPagina(evento: globalThis.KeyboardEvent) {
      if (evento.key.toLowerCase() !== "k" || !(evento.metaKey || evento.ctrlKey)) return;
      evento.preventDefault();
      campo.current?.focus();
    }
    window.addEventListener("keydown", aoTeclarNaPagina);
    return () => window.removeEventListener("keydown", aoTeclarNaPagina);
  }, []);

  function fechar() {
    setAberta(false);
    setAtivo(-1);
  }

  function ler() {
    if (Array.isArray(paginas)) return;
    setPaginas(null);
    lerConteudo().then(setPaginas, () => setPaginas("falhou"));
  }

  function aoTeclar(evento: KeyboardEvent<HTMLInputElement>) {
    if (!temLista) {
      if (evento.key !== "ArrowDown" || achados.length === 0) return;
      evento.preventDefault();
      setAberta(true);
      setAtivo(0);
    } else if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
      evento.preventDefault();
      const proximo = evento.key === "ArrowDown" ? (ativo + 1) % achados.length : (ativo <= 0 ? achados.length : ativo) - 1;
      setAtivo(proximo);
      lista.current?.children[proximo]?.scrollIntoView?.({ block: "nearest" });
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      // pelo próprio link, para o Next navegar como no clique
      (lista.current?.children[Math.max(ativo, 0)] as HTMLElement | undefined)?.click();
    }
  }

  return (
    <div
      role="search"
      className="ajd-busca"
      onKeyDown={(evento) => {
        if (evento.key !== "Escape") return;
        // o onFocus abre a busca: devolve o foco primeiro e fecha depois
        campo.current?.focus();
        fechar();
      }}
      onBlur={(evento) => {
        if (!evento.currentTarget.contains(evento.relatedTarget)) fechar();
      }}
    >
      <div className="app-busca">
        <span aria-hidden="true" className="app-busca-lupa">
          ⌕
        </span>
        <input
          ref={campo}
          type="text"
          role="combobox"
          className="input app-busca-campo"
          aria-label="Buscar na Central de ajuda"
          aria-expanded={temLista}
          aria-controls={temLista ? "ajd-busca-resultados" : undefined}
          aria-autocomplete="list"
          aria-activedescendant={temLista && ativo >= 0 ? `ajd-busca-opcao-${ativo}` : undefined}
          autoComplete="off"
          placeholder="Buscar…"
          value={termo}
          onChange={(evento) => {
            setTermo(evento.target.value);
            setAberta(true);
            setAtivo(-1);
          }}
          onFocus={() => {
            setAberta(true);
            ler();
          }}
          onClick={() => setAberta(true)}
          onKeyDown={aoTeclar}
        />
        <span aria-hidden="true" className="app-busca-atalho">
          {tecla === "⌘" ? "⌘K" : "Ctrl K"}
        </span>
      </div>

      {/* já montado antes da primeira tecla: o leitor de tela ouve também o primeiro resultado */}
      <p role="status" className="sr-only">
        {anuncio}
      </p>

      {painelAberto && (
        // sem o preventDefault, o clique tira o foco do campo e o painel fecha antes de o link receber o clique (Safari)
        <div className="app-painel app-busca-painel" onMouseDown={(evento) => evento.preventDefault()}>
          {paginas === null && <p className="app-busca-vazio">Buscando…</p>}
          {paginas === "falhou" && (
            <p className="app-busca-vazio">
              Não deu para buscar agora.{" "}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  ler();
                  campo.current?.focus();
                }}
              >
                Tentar de novo
              </button>
            </p>
          )}
          {Array.isArray(paginas) && achados.length === 0 && (
            <p className="app-busca-vazio">
              Nada encontrado. Tente outra palavra, como o nome da tela ou do botão, ou escreva para {contato}.
            </p>
          )}
          {temLista && (
            <div id="ajd-busca-resultados" role="listbox" aria-label="Páginas encontradas" ref={lista}>
              {achados.map((achado, i) => (
                <Link
                  key={achado.id}
                  id={`ajd-busca-opcao-${i}`}
                  role="option"
                  aria-selected={i === ativo}
                  data-ativo={i === ativo ? "true" : undefined}
                  tabIndex={-1}
                  prefetch={false}
                  href={`/ajuda/${achado.id}${achado.secao ? `#${achado.secao}` : ""}`}
                  className="app-busca-achado"
                  // ao mover, e não ao entrar: a lista abre ou rola embaixo do mouse parado, e a escolha é do teclado
                  onMouseMove={() => setAtivo(i)}
                  onClick={(evento) => {
                    // em outra aba: a busca e a página ficam como estão
                    if (evento.ctrlKey || evento.metaKey || evento.shiftKey) return;
                    fechar();
                    // a página já aberta não remonta, e o Next não rola de novo até uma âncora que já está no endereço
                    if (location.pathname !== `/ajuda/${achado.id}`) return;
                    const alvo = document.getElementById(achado.secao ?? "ajd-titulo");
                    alvo?.focus({ preventScroll: true });
                    alvo?.scrollIntoView?.();
                  }}
                >
                  <span className="app-busca-achado-titulo">{achado.titulo}</span>
                  <span className="app-busca-achado-detalhe">{achado.detalhe}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
