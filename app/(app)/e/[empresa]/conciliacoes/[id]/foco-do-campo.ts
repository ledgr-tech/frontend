import { useEffect, useRef, type RefObject } from "react";
import type { Modo } from "./rascunhos";

/**
 * Abrir ou fechar um campo da linha tira da tela o botão usado, e gravar desliga o que está com o foco: nos dois, o
 * navegador o deixa no body, e o teclado recomeça do topo da página (WCAG 2.4.3). Aqui ele vai ao campo aberto (sem
 * campo, ao `data-seguro` da confirmação); ao fechar ou terminar de gravar, volta ao que foi usado, se ainda está lá, ou
 * ao botão que abriu (`data-abre`). Se a decisão tirou os dois da tela, vai ao `data-descanso`, só para quem usa o
 * teclado: com o mouse, as setas passariam a rolar o painel. Só quando caiu no body: quem foi para outro lugar fica lá.
 */
export function useFocoDoCampo(raiz: RefObject<HTMLElement | null>, modo: Modo | null, enviando: boolean) {
  // undefined até a primeira volta: o painel que volta à tela com o campo aberto não rola a página (#602)
  const antes = useRef<Modo | null | undefined>(undefined);
  const enviou = useRef(false);
  const usado = useRef<HTMLElement | null>(null);
  const peloTeclado = useRef(false);

  useEffect(() => {
    const aoFocar = ({ target }: FocusEvent) => {
      if (target instanceof HTMLElement && raiz.current?.contains(target)) usado.current = target;
    };
    const aoTeclar = () => void (peloTeclado.current = true);
    const aoApontar = () => void (peloTeclado.current = false);
    document.addEventListener("focusin", aoFocar);
    document.addEventListener("keydown", aoTeclar, true);
    document.addEventListener("pointerdown", aoApontar, true);
    return () => {
      document.removeEventListener("focusin", aoFocar);
      document.removeEventListener("keydown", aoTeclar, true);
      document.removeEventListener("pointerdown", aoApontar, true);
    };
  }, [raiz]);

  useEffect(() => {
    if (enviando) {
      enviou.current = true;
      return;
    }
    const de = antes.current;
    const gravou = enviou.current;
    antes.current = modo;
    enviou.current = false;
    if (de === modo && !gravou) return;
    const ativo = document.activeElement;
    if (ativo !== null && ativo !== document.body) return;
    const achar = (seletor: string) => raiz.current?.querySelector<HTMLElement>(seletor);
    if (modo) {
      const campo = achar("textarea") ?? achar("[data-seguro]");
      campo?.focus({ preventScroll: de === undefined });
      if (campo instanceof HTMLTextAreaElement) campo.setSelectionRange(campo.value.length, campo.value.length);
    } else if (de !== undefined) {
      const alvo =
        (usado.current && raiz.current?.contains(usado.current) ? usado.current : null) ??
        achar(`[data-abre="${de}"]`) ??
        (peloTeclado.current ? achar("[data-descanso]") : null);
      alvo?.focus({ preventScroll: true });
    }
  }, [raiz, modo, enviando]);
}
