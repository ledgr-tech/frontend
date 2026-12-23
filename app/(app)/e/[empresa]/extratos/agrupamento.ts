export type Agrupamento = "mes" | "ano" | "nenhum";

const TODOS: readonly Agrupamento[] = ["mes", "ano", "nenhum"];
const chave = (tela: string) => `ledgr_${tela}_agrupamento`;

/**
 * Como uma tela agrupa a lista (Extratos, Conciliações, Fechamentos), lembrado entre as visitas, como a
 * densidade das tabelas (`../densidade.ts`). Fica no navegador de quem escolheu, uma chave por tela (a de
 * Extratos é a de sempre). Sem escolha, ou com um valor que a tela não oferece, fica o padrão dela.
 */
export function agrupamentoSalvo(tela = "extratos", validos: readonly Agrupamento[] = TODOS, padrao: Agrupamento = "mes"): Agrupamento {
  if (typeof window === "undefined") return padrao;
  try {
    const salvo = window.localStorage.getItem(chave(tela));
    return validos.find((agrupamento) => agrupamento === salvo) ?? padrao;
  } catch {
    return padrao;
  }
}

export function salvarAgrupamento(agrupamento: Agrupamento, tela = "extratos"): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(chave(tela), agrupamento);
  } catch {
    // sem persistência, mas a visita atual ainda respeita a escolha
  }
}
