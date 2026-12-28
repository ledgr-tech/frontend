import { useState } from "react";

/** O texto começado e ainda não gravado de uma linha, e o campo em que ele está. */
export type Rascunho = { modo: "justificar" | "rejeitar" | "aceitarValor"; texto: string };

/** `enviando`: a gravação saiu e a resposta não chegou; até lá o texto não se edita nem vai de novo. */
export type RascunhoGuardado = Rascunho & { enviando: boolean };

/**
 * O texto por gravar de cada linha da comparação, da janela e do painel: fechar com Esc, abrir outra linha ou
 * trocar de largura (#602) não apaga. Fica só na memória desta tela. A rodada aberta entra na chave porque outra
 * rodada, conciliação ou empresa pode ter linha com a mesma chave.
 */
export function useRascunhos(rodadaAberta: string) {
  const [guardados, setGuardados] = useState<Record<string, RascunhoGuardado | null>>({});
  const id = (chave: string) => `${rodadaAberta}|${chave}`;

  function trocar(chave: string, troca: (atual: RascunhoGuardado | null) => RascunhoGuardado | null) {
    setGuardados((todos) => {
      const atual = todos[id(chave)] ?? null;
      const novo = troca(atual);
      return novo === atual ? todos : { ...todos, [id(chave)]: novo };
    });
  }

  return {
    ler: (chave: string) => guardados[id(chave)] ?? null,
    /** Há texto guardado de alguma linha? Menos a que está com o campo na tela: dela, vale o que está no campo. */
    temTexto: (menos: string | null) =>
      Object.entries(guardados).some(([chave, guardado]) => guardado?.texto.trim() && chave !== id(menos ?? "")),
    /** O campo saiu da tela. Sem texto, apaga o de antes, menos o que está a caminho: ele volta se a gravação falhar. */
    guardar: (chave: string, rascunho: Rascunho | null, enviando: boolean) =>
      trocar(chave, (atual) => (rascunho ? { ...rascunho, enviando } : atual?.enviando ? atual : null)),
    /** A gravação falhou: o texto volta a ser editável. */
    soltar: (chave: string) => trocar(chave, (atual) => (atual?.enviando ? { ...atual, enviando: false } : atual)),
    /** Gravou: o texto já está no registro. */
    apagar: (chave: string) => trocar(chave, () => null),
  };
}
