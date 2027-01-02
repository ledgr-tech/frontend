/**
 * Copia o texto. Quando o navegador não deixa (sem permissão, ou numa página sem HTTPS), seleciona o elemento que o
 * mostra, para a pessoa copiar à mão, e devolve `false`: quem chama avisa.
 */
export async function copiarOuSelecionar(texto: string, mostrado: Element | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    if (mostrado) window.getSelection()?.selectAllChildren(mostrado);
    return false;
  }
}
