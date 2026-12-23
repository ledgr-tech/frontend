import type { Reacao } from "./motor";
import type { Ligado } from "./relogio";

// cada parte dele responde de um jeito, em rodízio: a pessoa descobre coisas novas a cada clique
const PARTES: { ate: number; faz: Reacao[] }[] = [
  { ate: 0.4, faz: ["cutucao", "espirrar", "poeira"] },
  { ate: 0.64, faz: ["cocegas", "danca", "ajeitar"] },
  { ate: Infinity, faz: ["equilibrio", "escorregar"] },
];
const TUDO = PARTES.flatMap((parte) => parte.faz);
// quando o mouse chega nele, e quando para em cima dele
const AO_CHEGAR: Reacao[] = ["acenar", "duvida"];
const AO_PARAR: Reacao[] = ["cochichar", "espreguicar"];

/**
 * As brincadeiras com o mouse: passar, parar, esfregar (cócegas) e clicar, que muda conforme a parte do
 * corpo. Sem mouse, o toque vale o clique. No teclado, cada Enter mostra a próxima. Devolve o cancelamento.
 */
export function brincar(area: HTMLElement, ligado: Ligado) {
  const vezes = new Map<unknown, number>();
  let parou = 0;
  let x = 0;
  let sentido = 0;
  let viradas: number[] = [];

  const proxima = (lista: Reacao[]) => {
    const vez = vezes.get(lista) ?? 0;
    vezes.set(lista, vez + 1);
    return lista[vez % lista.length];
  };
  /** O mouse passando não interrompe o que ele já está fazendo; o clique, sim. */
  const seLivre = (lista: Reacao[]) => {
    const mascote = ligado.atual();
    if (mascote && !mascote.ocupado) mascote.reagir(proxima(lista));
  };
  const esperarParar = () => {
    window.clearTimeout(parou);
    parou = window.setTimeout(() => seLivre(AO_PARAR), 3500);
  };

  function chegar(evento: PointerEvent) {
    if (evento.pointerType === "touch") return;
    x = evento.clientX;
    sentido = 0;
    viradas = [];
    seLivre(AO_CHEGAR);
    esperarParar();
  }
  function mexer(evento: PointerEvent) {
    if (evento.pointerType === "touch") return;
    esperarParar();
    const andou = evento.clientX - x;
    if (Math.abs(andou) < 18) return;
    x = evento.clientX;
    if (Math.sign(andou) === sentido) return;
    sentido = Math.sign(andou);
    viradas = [...viradas.filter((quando) => evento.timeStamp - quando < 1200), evento.timeStamp];
    if (viradas.length < 5) return;
    viradas = [];
    ligado.atual()?.reagir("cocegas");
  }
  const sair = () => window.clearTimeout(parou);
  function clicar(evento: MouseEvent) {
    sair();
    const { top, height } = area.getBoundingClientRect();
    const altura = (evento.clientY - top) / height;
    // detail 0 é o teclado: não há parte do corpo
    const lista = evento.detail === 0 ? TUDO : PARTES.find((parte) => altura < parte.ate)!.faz;
    ligado.atual()?.reagir(proxima(lista));
  }

  area.addEventListener("pointerenter", chegar);
  area.addEventListener("pointermove", mexer);
  area.addEventListener("pointerleave", sair);
  area.addEventListener("click", clicar);
  return () => {
    sair();
    area.removeEventListener("pointerenter", chegar);
    area.removeEventListener("pointermove", mexer);
    area.removeEventListener("pointerleave", sair);
    area.removeEventListener("click", clicar);
  };
}
