import { useSyncExternalStore } from "react";
import { menuRecolhido } from "../../menu";

/**
 * A largura mínima da janela para a comparação com painel; abaixo dela, volta o balão no hover.
 * Depende do menu lateral (248px aberto, 64px recolhido): o painel só entra quando sobram uns
 * 740px para a tabela, e as duas descrições ficam com umas 85px cada (#560). Com o limite de
 * 1100px para todos, o menu aberto deixava 473px e as descrições com uma letra.
 * O CSS da tela segue o `data-painel` que a página põe, não uma largura (`.comparacao-grade` em globals.css).
 */
export const LARGURA_DO_PAINEL = { menuAberto: 1440, menuRecolhido: 1200 } as const;
const consulta = (largura: number) => `(min-width: ${largura}px)`;

function inscrever(avisar: () => void): () => void {
  const consultas = [LARGURA_DO_PAINEL.menuAberto, LARGURA_DO_PAINEL.menuRecolhido].map((largura) =>
    window.matchMedia?.(consulta(largura)),
  );
  // um matchMedia mínimo (os testes do balão) não escuta mudanças: tudo opcional
  consultas.forEach((c) => c?.addEventListener?.("change", avisar));
  // recolher ou abrir o menu muda o espaço da tabela sem mudar a janela
  const menu = new MutationObserver(avisar);
  menu.observe(document.documentElement, { attributes: true, attributeFilter: ["data-menu"] });
  return () => {
    consultas.forEach((c) => c?.removeEventListener?.("change", avisar));
    menu.disconnect();
  };
}

function ativo(): boolean {
  const largura = menuRecolhido() ? LARGURA_DO_PAINEL.menuRecolhido : LARGURA_DO_PAINEL.menuAberto;
  return window.matchMedia?.(consulta(largura)).matches ?? false;
}

/** Se a tela tem largura para o painel. No servidor e no primeiro desenho, não: a comparação carrega no cliente. */
export function usePainelAtivo(): boolean {
  return useSyncExternalStore(inscrever, ativo, () => false);
}
