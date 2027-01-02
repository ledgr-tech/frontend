import { onTestFinished, vi } from "vitest";

/**
 * O navegador com o servidor lento: a resposta chega fora do clique, e o quadro seguinte vem antes de o React
 * redesenhar. Sem isto, a ordem dos dois depende da velocidade da máquina, e o teste do foco passa por sorte.
 */
export function quadroAntesDoReact() {
  const quadro = vi.spyOn(window, "requestAnimationFrame").mockImplementation((rodar) => {
    rodar(performance.now());
    return 0;
  });
  onTestFinished(() => quadro.mockRestore());
}
