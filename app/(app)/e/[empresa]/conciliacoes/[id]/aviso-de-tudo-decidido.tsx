import { useEffect, useId, useState, type Ref, type RefObject } from "react";

/** `medindo`: a última decisão acabou de ser tomada, e ainda não se sabe se o bloco está à vista. */
type Fase = "nada" | "medindo" | "fora_da_vista" | "vista";

/**
 * Quem decide a última linha costuma estar no meio da tabela, com a revisão fora da vista: a faixa no pé a oferece.
 * A página não rola sozinha. Só vale a decisão tomada nesta visita; quem abre uma conciliação já decidida vê o bloco.
 */
export function AvisoDeTudoDecidido({
  identidade,
  decidida,
  escondida,
  calado,
  alvo,
  prender,
}: {
  /** Empresa, par e rodada: mudou, a contagem da visita recomeça. */
  identidade: string;
  /** Null enquanto não dá para saber (lista parcial, mês fechado): sair daí não é uma decisão. */
  decidida: boolean | null;
  /** Com linhas selecionadas, só a faixa da seleção aparece. */
  escondida: boolean;
  /** Com a janela da linha aberta (showModal) a página é inerte: o anúncio espera ela fechar para ser lido. */
  calado: boolean;
  alvo: RefObject<HTMLElement | null>;
  prender: Ref<HTMLDivElement>;
}) {
  const [antes, setAntes] = useState({ identidade, decidida });
  const [fase, setFase] = useState<Fase>("nada");
  const idBotao = useId();
  if (antes.identidade !== identidade || antes.decidida !== decidida) {
    setAntes({ identidade, decidida });
    const agora = decidida === true && antes.decidida === false && antes.identidade === identidade;
    setFase(!agora ? "nada" : typeof IntersectionObserver === "undefined" ? "fora_da_vista" : "medindo");
  }

  const observando = fase === "medindo" || fase === "fora_da_vista";
  useEffect(() => {
    if (!observando || !alvo.current || typeof IntersectionObserver === "undefined") return;
    // as margens descontam a barra do topo e a própria faixa: atrás delas, o bloco não está à vista
    const observador = new IntersectionObserver(
      (entradas) => {
        const aVista = entradas[entradas.length - 1].isIntersecting;
        // a faixa sai com o bloco à vista: quem estava com o foco nela segue nele, sem a página pular
        if (aVista && document.activeElement?.id === idBotao) alvo.current?.focus({ preventScroll: true });
        setFase(aVista ? "vista" : "fora_da_vista");
      },
      { rootMargin: "-96px 0px -96px 0px" },
    );
    observador.observe(alvo.current);
    return () => observador.disconnect();
  }, [observando, alvo, idBotao]);

  return (
    <>
      {/* sempre montado: a região que já nasce com o texto não é anunciada */}
      <p role="status" className="sr-only">
        {fase !== "nada" && !calado && "Tudo decidido. A revisão está no topo da comparação."}
      </p>
      {fase === "fora_da_vista" && !escondida && (
        <div ref={prender} className="lote-faixa" role="region" aria-label="Revisão da conciliação">
          <span className="revisao-pronta">Tudo decidido.</span>
          <button
            id={idBotao}
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              alvo.current?.focus();
              setFase("vista");
            }}
          >
            Ver a revisão
          </button>
        </div>
      )}
    </>
  );
}
