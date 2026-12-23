// Medimos os quadros do navegador, inclusive os que não redesenham o SVG.
// Uma queda isolada durante o carregamento não deve desligar a cena.
export function observarFluidez() {
  let anterior = 0;
  let inicio = 0;
  let atrasos = 0;
  let graves = 0;
  let janelasGraves = 0;
  let reduzida = false;

  function reiniciar() {
    anterior = inicio = atrasos = graves = janelasGraves = 0;
  }

  function quadro(agora: number) {
    const intervalo = agora - anterior;
    anterior = agora;
    if (!inicio) inicio = agora;
    else {
      if (intervalo >= 45) atrasos++;
      if (intervalo >= 65) graves++;
    }
    if (agora - inicio >= 650) {
      if (atrasos >= 4) reduzida = true;
      janelasGraves = graves >= 4 ? janelasGraves + 1 : 0;
      inicio = agora;
      atrasos = graves = 0;
    }
    if (janelasGraves >= 2) return "parar";
    return reduzida ? "reduzir" : "normal";
  }

  return { quadro, reiniciar };
}
