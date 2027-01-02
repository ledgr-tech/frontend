"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "@/lib/link-do-app";
import { usePathname } from "next/navigation";
import { caminhoSemEmpresa } from "@/lib/rotas";
import { ArrowRight, X } from "lucide-react";
import { ABRIR_AJUDA } from "@/lib/eventos";
import { telaDoCaminho } from "../tutorial/tela-do-caminho";
import { Texto } from "../../../../(ajuda)/ajuda/blocos";
import type { PaginaDeAjuda } from "../../../../(ajuda)/ajuda/paginas";
import { idDaAjuda } from "../../../../(ajuda)/ajuda/ajuda-contextual";
import { lembrarDeOndeVeio } from "../../../../(ajuda)/ajuda/voltar";

/**
 * A ajuda da tela aberta (#171), num painel à direita que o "Ajuda desta tela" do menu abre. Não é
 * modal, como o assistente: dá para ler e mexer na tela ao mesmo tempo. A `key` da tela fecha o
 * painel ao trocar de tela, como o tutorial.
 */
export function PainelDaRota() {
  const tela = telaDoCaminho(caminhoSemEmpresa(usePathname()));
  const id = idDaAjuda(tela);
  return id ? <PainelDeAjuda key={id} id={id} /> : null;
}

/** O painel some: o foco volta ao botão que abriu o menu. */
function focarBotaoDeAjuda() {
  document.querySelector<HTMLButtonElement>(".ajd-botao")?.focus();
}

function PainelDeAjuda({ id }: { id: string }) {
  const [pagina, setPagina] = useState<PaginaDeAjuda | null>(null);
  const [falhou, setFalhou] = useState(false);
  const painel = useRef<HTMLElement>(null);
  const [aberto, setAberto] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const abrir = () => {
      setFalhou(false);
      setAberto(true);
    };
    window.addEventListener(ABRIR_AJUDA, abrir);
    return () => window.removeEventListener(ABRIR_AJUDA, abrir);
  }, []);

  useEffect(() => {
    // a falha fica até a pessoa pedir a ajuda de novo, e o pedido (`falhou` volta a falso) tenta outra vez
    if (!aberto || pagina || falhou) return;
    let vigente = true;
    import("../../../../(ajuda)/ajuda/paginas").then(
      ({ paginaDeAjuda }) => {
        if (!vigente) return;
        const artigo = paginaDeAjuda(id);
        if (artigo) setPagina(artigo);
        else setFalhou(true);
      },
      () => { if (vigente) setFalhou(true); },
    );
    return () => { vigente = false; };
  }, [aberto, falhou, id, pagina]);

  useLayoutEffect(() => {
    if (!aberto) return;
    titulo.current?.focus();
    // A barra pode ocupar duas linhas. A altura fixa deixava o X atrás dela.
    const barra = painel.current?.closest(".app-principal")?.querySelector<HTMLElement>(".app-topo");
    if (!barra) return;
    const ajustar = () => painel.current?.style.setProperty("--ajd-topo", `${barra.offsetHeight}px`);
    ajustar();
    if (typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(ajustar);
    observador.observe(barra);
    return () => observador.disconnect();
  }, [aberto]);

  // a Central abre em tela cheia; o "Voltar ao Ledgr" de lá traz de volta a esta tela
  function irParaACentral() {
    lembrarDeOndeVeio();
    setAberto(false);
  }

  function fechar() {
    setAberto(false);
    focarBotaoDeAjuda();
  }

  if (!aberto) return null;
  const nome = pagina?.titulo ?? "Ajuda desta tela";
  return (
    <section
      ref={painel}
      className="ajd-painel"
      role="dialog"
      aria-label={pagina ? `Ajuda: ${nome}` : nome}
      onKeyDown={(evento) => {
        if (evento.key !== "Escape") return;
        evento.preventDefault();
        evento.stopPropagation();
        fechar();
      }}
    >
      <div className="ajd-painel-topo">
        <Image
          src="/mascotes/mascote-explicando.png"
          alt=""
          width={52}
          height={52}
          className="tutorial-mascote"
        />
        <span className="tutorial-contagem">Ajuda · {nome}</span>
        <button
          type="button"
          className="app-icone-botao"
          aria-label="Fechar a ajuda"
          onClick={fechar}
        >
          <X size={18} aria-hidden />
        </button>
      </div>
      <div className="ajd-painel-corpo">
        <div>
          <h2 className="tutorial-titulo" ref={titulo} tabIndex={-1}>
            {nome}
          </h2>
          {pagina ? (
            <p className="ajd-painel-texto">{pagina.serve}</p>
          ) : (
            <p role="status" className="ajd-painel-texto">
              {falhou ? "Não foi possível carregar a ajuda. Abra a página completa ou tente de novo." : "Carregando ajuda…"}
            </p>
          )}
        </div>
        <ol className="ajd-painel-funcoes">
          {pagina?.funcoes.map((funcao) => (
            <li key={funcao.id}>
              <Link
                href={`/ajuda/${pagina.id}#${funcao.id}`}
                onClick={irParaACentral}
              >
                <strong>{funcao.titulo}</strong>
                <span>
                  <Texto>{funcao.faz}</Texto>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
      <div className="ajd-painel-rodape">
        <Link
          href={`/ajuda/${id}`}
          className="btn btn-primary"
          onClick={irParaACentral}
        >
          Abrir a página completa
          <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    </section>
  );
}
