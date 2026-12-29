/**
 * Atalhos da tabela de comparação: setas e J/K andam entre as linhas, Enter abre.
 * Não disparam com o foco num campo, nem com uma janela ou o painel da linha abertos.
 */

const CAMPOS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/** O foco está num campo em que a tecla é texto, não atalho. */
export function focoEmCampo(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return false;
  if (alvo.isContentEditable) return true;
  if (CAMPOS.has(alvo.tagName)) return true;
  return Boolean(alvo.closest("input, textarea, select, [contenteditable='true']"));
}

/** Uma janela modal, o painel da linha ou outro diálogo está aberto: os atalhos da tabela esperam. */
export function camadaModalAberta(): boolean {
  return Boolean(document.querySelector("dialog[open], .painel-lateral, [aria-modal='true']"));
}

export type PassoDoAtalho = -1 | 1 | "abrir";

/**
 * O passo pedido pela tecla, ou null se o atalho não vale neste evento.
 * `abrir` é o Enter fora de um botão ou link: nesses, o próprio controle já abre.
 */
export function passoDoAtalho(evento: KeyboardEvent): PassoDoAtalho | null {
  if (evento.defaultPrevented || evento.altKey || evento.ctrlKey || evento.metaKey) return null;
  if (focoEmCampo(evento.target) || camadaModalAberta()) return null;
  if (evento.key === "ArrowDown" || evento.key === "j" || evento.key === "J") return 1;
  if (evento.key === "ArrowUp" || evento.key === "k" || evento.key === "K") return -1;
  if (evento.key === "Enter") {
    const alvo = evento.target;
    if (alvo instanceof HTMLElement && alvo.closest("button, a, summary")) return null;
    return "abrir";
  }
  return null;
}

/** A linha da tabela que contém o foco, pela chave em `data-chave-linha`. */
export function chaveDaLinhaFocada(): string | null {
  const ativo = document.activeElement;
  if (!(ativo instanceof Element)) return null;
  const linha = ativo.closest<HTMLElement>("[data-chave-linha]");
  return linha?.dataset.chaveLinha ?? null;
}

/** Leva o foco ao botão da descrição da linha, o mesmo que o Tab já alcança. */
export function focarDescricaoDaLinha(chave: string): boolean {
  const linha = Array.from(document.querySelectorAll<HTMLElement>("[data-chave-linha]")).find(
    (elemento) => elemento.dataset.chaveLinha === chave,
  );
  const botao = linha?.querySelector<HTMLElement>(".celula-abrir");
  if (!botao) return false;
  botao.focus();
  return true;
}
