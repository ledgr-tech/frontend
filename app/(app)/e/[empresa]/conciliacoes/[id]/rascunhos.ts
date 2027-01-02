import { useState } from "react";

/** O que se abre para decidir uma linha: os três campos de texto e a confirmação de desfazer a aprovação. */
export type Modo = "justificar" | "rejeitar" | "aceitarValor" | "desfazerAprovacao";

type Guardado = {
  /** O que está aberto na linha; continua aberto se o painel sai da tela e volta (#602). */
  aberto: Modo | null;
  textos: Partial<Record<Modo, string>>;
  /** Uma gravação desta linha saiu e a resposta não chegou: outra não sai, nem da janela nem do painel. */
  enviando: boolean;
  /** Por que a última não gravou, e em que campo; null nas que são só um botão (aprovar, desfazer). */
  erro: { modo: Modo | null; motivo: string } | null;
};

export const VAZIO: Guardado = { aberto: null, textos: {}, enviando: false, erro: null };

export type Rascunho = Guardado & {
  /** Abre, ou fecha com null. O texto fica; o motivo da falha de antes, já lido, sai. */
  abrir: (modo: Modo | null) => void;
  escrever: (modo: Modo, texto: string) => void;
  /** O "Voltar": fecha e apaga o texto daquele campo, e só o dele. */
  descartar: (modo: Modo) => void;
  /** Gravou: fecha e o texto sai. Não gravou: ficam os dois, com o motivo. Devolve o motivo, ou null. */
  gravar: (modo: Modo | null, acao: () => Promise<string | null>) => Promise<string | null>;
};

export type Rascunhos = ReturnType<typeof useRascunhos>;

/** A chave do texto do lote, que não é de linha nenhuma. */
export const DO_LOTE = "lote";

/**
 * O que está por gravar em cada linha da comparação. A janela da linha e o painel leem e escrevem a mesma cópia: fechar
 * com Esc, abrir outra linha ou trocar de largura (#602) não apaga nada. Fica só na memória desta tela (`por-gravar.ts`
 * cuida da sessão que vence). A rodada aberta entra na chave porque outra rodada, conciliação ou empresa pode ter linha
 * com a mesma chave. `recusa` é por que nada grava agora (a rodada na tela foi substituída): o texto fica à vista, e o
 * envio não sai.
 */
export function useRascunhos(rodadaAberta: string, recusa: string | null = null) {
  const [guardados, setGuardados] = useState<Record<string, Guardado>>({});
  const daRodada = `${rodadaAberta}#`;

  function da(chave: string): Rascunho {
    const id = daRodada + chave;
    const mudar = (mudanca: (atual: Guardado) => Partial<Guardado>) =>
      setGuardados((todos) => {
        const atual = todos[id] ?? VAZIO;
        return { ...todos, [id]: { ...atual, ...mudanca(atual) } };
      });
    return {
      ...(guardados[id] ?? VAZIO),
      abrir(modo) {
        if (modo || guardados[id]) mudar(() => ({ aberto: modo, erro: null }));
      },
      escrever: (modo, texto) => mudar(({ textos }) => ({ aberto: modo, textos: { ...textos, [modo]: texto } })),
      descartar: (modo) => mudar(({ textos }) => ({ aberto: null, textos: { ...textos, [modo]: "" }, erro: null })),
      async gravar(modo, acao) {
        mudar(() => ({ enviando: true, erro: null }));
        const motivo = recusa ?? (await acao());
        mudar(({ textos }) =>
          motivo === null
            ? { aberto: null, textos: modo ? { ...textos, [modo]: "" } : textos, enviando: false }
            : { enviando: false, erro: { modo, motivo } },
        );
        return motivo;
      },
    };
  }

  /** Há texto que a pessoa perderia ao sair? Desta rodada, o que `cabe` na linha; das outras, só se `outrasRodadas`. */
  function temTexto(cabe: (chave: string, modo: Modo) => boolean, outrasRodadas: boolean): boolean {
    return Object.entries(guardados).some(([id, { textos }]) =>
      (Object.keys(textos) as Modo[]).some(
        (modo) => textos[modo]?.trim() && (id.startsWith(daRodada) ? cabe(id.slice(daRodada.length), modo) : outrasRodadas),
      ),
    );
  }

  return { da, temTexto, guardados, setGuardados };
}
