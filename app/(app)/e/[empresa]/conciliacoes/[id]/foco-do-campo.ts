import { useEffect, useRef, type RefObject } from "react";
import type { Modo } from "./rascunhos";

/**
 * Abrir ou fechar um campo da linha tira da tela o botão usado, e gravar desliga o que está com o foco: nos dois, o
 * navegador o deixa no body, e o teclado recomeça do topo da página (WCAG 2.4.3). Aqui ele vai ao campo aberto (sem
 * campo, ao `data-seguro` da confirmação); ao fechar, volta ao botão que abriu (`data-abre`) ou, se a decisão o tirou
 * da tela, ao `data-descanso`. Só quando caiu no body: quem foi para outro lugar fica lá.
 */
export function useFocoDoCampo(raiz: RefObject<HTMLElement | null>, modo: Modo | null, enviando: boolean) {
  // undefined até a primeira volta: o painel que volta à tela com o campo aberto não rola a página (#602)
  const antes = useRef<Modo | null | undefined>(undefined);
  useEffect(() => {
    if (enviando) return;
    const de = antes.current;
    antes.current = modo;
    const ativo = document.activeElement;
    if (ativo !== null && ativo !== document.body) return;
    const achar = (seletor: string) => raiz.current?.querySelector<HTMLElement>(seletor);
    if (modo) {
      const campo = achar("textarea") ?? achar("[data-seguro]");
      campo?.focus({ preventScroll: de === undefined });
      if (campo instanceof HTMLTextAreaElement) campo.setSelectionRange(campo.value.length, campo.value.length);
    } else if (de !== undefined) {
      (achar(`[data-abre="${de}"]`) ?? achar("[data-descanso]"))?.focus({ preventScroll: true });
    }
  }, [raiz, modo, enviando]);
}
