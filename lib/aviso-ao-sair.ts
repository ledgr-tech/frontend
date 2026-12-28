import { useEffect } from "react";
import { useEmpresaAtiva } from "./empresa-ativa";

/**
 * O aviso do navegador ao fechar a aba ou recarregar, só enquanto há algo por salvar. O texto é do navegador, que
 * não deixa trocar. Fora de uma empresa não avisa: a demonstração da landing usa os mesmos campos do app.
 * shortcut: trocar de tela dentro do app não passa por aqui, o Safari do iPhone ignora o evento, e no Chrome um link
 * de e-mail (mailto:) também pergunta; guardar o texto no navegador se isso fizer falta.
 */
export function useAvisoAoSair(porSalvar: boolean) {
  const avisar = useEmpresaAtiva() !== null && porSalvar;
  useEffect(() => {
    if (!avisar) return;
    const perguntar = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
      // Chrome e Edge antes da 119 só perguntam com isto
      evento.returnValue = true;
    };
    window.addEventListener("beforeunload", perguntar);
    return () => window.removeEventListener("beforeunload", perguntar);
  }, [avisar]);
}
