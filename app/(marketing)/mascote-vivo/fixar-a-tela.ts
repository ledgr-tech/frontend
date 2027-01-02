// o que rola a página pelo teclado
const TECLAS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);
// nenhuma apresentação segura a página mais do que isto, aconteça o que acontecer
const NO_MAXIMO = 14_000;

/**
 * Leva a página até `topo` e a segura ali: roda, dedo e teclado não rolam. Solta sozinha quando a pessoa
 * aperta Esc, quando algo leva a página para outro lugar (um link do menu, a barra de rolagem, o Tab) ou no
 * limite de tempo, e aí chama `aoSoltar`. Devolve quem solta antes disso, sem chamar nada.
 */
export function fixarATela(topo: number, aoSoltar: () => void) {
  let chegou = false;
  const segurar = (evento: Event) => evento.preventDefault();
  function teclar(evento: KeyboardEvent) {
    if (evento.key === "Escape") return sair();
    const emControle = (evento.target as Element | null)?.closest?.("button, a, input, textarea, select");
    if (TECLAS.has(evento.key) && !(evento.key === " " && emControle)) evento.preventDefault();
  }
  function rolou() {
    const longe = Math.abs(window.scrollY - topo);
    if (longe < 4) chegou = true;
    else if (chegou && longe > 40) sair();
  }
  function soltar() {
    window.clearTimeout(limite);
    window.removeEventListener("wheel", segurar);
    window.removeEventListener("touchmove", segurar);
    window.removeEventListener("keydown", teclar);
    window.removeEventListener("scroll", rolou);
  }
  function sair() {
    soltar();
    aoSoltar();
  }
  const limite = window.setTimeout(sair, NO_MAXIMO);
  window.addEventListener("wheel", segurar, { passive: false });
  window.addEventListener("touchmove", segurar, { passive: false });
  window.addEventListener("keydown", teclar);
  window.addEventListener("scroll", rolou, { passive: true });
  window.scrollTo({ top: topo, behavior: "smooth" });
  rolou();
  return soltar;
}
