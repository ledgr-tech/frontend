import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InkHover } from "./efeitos-do-app";
import { MotionRoot, NumeralQueDesce, Reveal, SpotlightHover } from "./reveal";

describe("Reveal", () => {
  it("dentro do app (revelar desligado), o bloco já chega no lugar, sem esperar a viewport", () => {
    render(
      <MotionRoot revelar={false}>
        <Reveal className="bloco" tutorial="estado-do-mes">
          <span>conteúdo</span>
        </Reveal>
      </MotionRoot>,
    );

    const alvo = screen.getByText("conteúdo").parentElement as HTMLElement;
    expect(alvo).not.toHaveAttribute("data-reveal");
    expect(alvo.style.opacity).toBe("");
    // a classe e o alvo do tutorial continuam no lugar
    expect(alvo).toHaveClass("bloco");
    expect(alvo).toHaveAttribute("data-tutorial", "estado-do-mes");
  });

  it("sai de opacity 0 um pouco abaixo, sem escala, e revela quando entra na viewport", async () => {
    render(
      <MotionRoot>
        <Reveal>
          <span>conteúdo</span>
        </Reveal>
      </MotionRoot>,
    );

    const alvo = screen.getByText("conteúdo").parentElement as HTMLElement;
    // o motion 15 monta o opacity 0 como 0.001: invisível, mas já pintado
    expect(alvo).toHaveStyle({ opacity: "0.001" });
    // escala borra o texto de blocos grandes durante a entrada; o deslocamento não
    expect(alvo.style.transform).toContain("translateY(16px)");
    expect(alvo.style.transform).not.toContain("scale");
    await waitFor(() => expect(alvo).toHaveStyle({ opacity: "1" }), {
      timeout: 3000,
    });
  });

  it("revela uma vez só: quando o bloco sai da tela, continua visível", async () => {
    // o motion guarda um IntersectionObserver por página; o espião pega o dele para dizer
    // quando o bloco entra e sai da tela
    let avisar: (visivel: boolean) => void = () => {};
    const observar = vi
      .spyOn(IntersectionObserver.prototype, "observe")
      .mockImplementation(function (this: IntersectionObserver, alvo: Element) {
        const { cb } = this as unknown as { cb: IntersectionObserverCallback };
        avisar = (visivel) => cb([{ target: alvo, isIntersecting: visivel } as IntersectionObserverEntry], this);
      });
    render(
      <MotionRoot>
        <Reveal>
          <span>conteúdo</span>
        </Reveal>
      </MotionRoot>,
    );
    const alvo = screen.getByText("conteúdo").parentElement as HTMLElement;
    act(() => avisar(true));
    await waitFor(() => expect(alvo).toHaveStyle({ opacity: "1" }), { timeout: 3000 });

    act(() => avisar(false));
    await new Promise((fim) => setTimeout(fim, 900));

    expect(alvo).toHaveStyle({ opacity: "1" });
    observar.mockRestore();
  });

  it("revela também o bloco mais alto que a janela, que nunca fica 15% à vista", async () => {
    // A galeria de extratos com dezenas de arquivos passa de 14 mil px, e na janela cabem uns 4% dela.
    // O navegador só diz "visível" quando a fração à vista alcança o limite do observador: com um
    // limite em fração da altura, o bloco nunca aparecia e a tela ficava em branco.
    const FRACAO_A_VISTA = 0.04;
    const observar = vi
      .spyOn(IntersectionObserver.prototype, "observe")
      .mockImplementation(function (this: IntersectionObserver, alvo: Element) {
        const { cb, options } = this as unknown as {
          cb: IntersectionObserverCallback;
          options?: IntersectionObserverInit;
        };
        const limite = Number(options?.threshold ?? 0);
        const entrada = { target: alvo, isIntersecting: FRACAO_A_VISTA >= limite, intersectionRatio: FRACAO_A_VISTA };
        cb([entrada as IntersectionObserverEntry], this);
      });
    render(
      <MotionRoot>
        <Reveal>
          <span>galeria comprida</span>
        </Reveal>
      </MotionRoot>,
    );

    const alvo = screen.getByText("galeria comprida").parentElement as HTMLElement;
    await waitFor(() => expect(alvo).toHaveStyle({ opacity: "1" }), { timeout: 3000 });
    observar.mockRestore();
  });
});

describe("InkHover", () => {
  afterEach(() => {
    // @ts-expect-error test-only cleanup of a jsdom global that doesn't exist by default
    delete window.matchMedia;
  });

  it("orients the ink stroke along the direction the pointer moved", () => {
    const { container } = render(
      <MotionRoot>
        <InkHover>
          <span>conteúdo</span>
        </InkHover>
      </MotionRoot>,
    );
    const card = container.querySelector("div") as HTMLElement;

    fireEvent.mouseMove(card, { clientX: 0, clientY: 0 });
    fireEvent.mouseMove(card, { clientX: 40, clientY: 0 });

    const drop = card.querySelector("[data-ink-drop]") as HTMLElement;
    expect(drop.style.transform).toContain("rotate(0deg)");
  });

  it("leaves an ink drop behind once the pointer has moved far enough", () => {
    const { container } = render(
      <MotionRoot>
        <InkHover>
          <span>conteúdo</span>
        </InkHover>
      </MotionRoot>,
    );
    const card = container.querySelector("div") as HTMLElement;

    fireEvent.mouseMove(card, { clientX: 0, clientY: 0 });
    fireEvent.mouseMove(card, { clientX: 40, clientY: 0 });

    expect(card.querySelectorAll("[data-ink-drop]")).toHaveLength(1);
  });

  it("does not leave another drop for a tiny pointer movement", () => {
    const { container } = render(
      <MotionRoot>
        <InkHover>
          <span>conteúdo</span>
        </InkHover>
      </MotionRoot>,
    );
    const card = container.querySelector("div") as HTMLElement;

    fireEvent.mouseMove(card, { clientX: 0, clientY: 0 });
    fireEvent.mouseMove(card, { clientX: 40, clientY: 0 });
    fireEvent.mouseMove(card, { clientX: 44, clientY: 0 });

    expect(card.querySelectorAll("[data-ink-drop]")).toHaveLength(1);
  });

  it("removes an ink drop once its animation ends", () => {
    const { container } = render(
      <MotionRoot>
        <InkHover>
          <span>conteúdo</span>
        </InkHover>
      </MotionRoot>,
    );
    const card = container.querySelector("div") as HTMLElement;
    fireEvent.mouseMove(card, { clientX: 0, clientY: 0 });
    fireEvent.mouseMove(card, { clientX: 40, clientY: 0 });
    const drop = card.querySelector("[data-ink-drop]") as HTMLElement;

    fireEvent.animationEnd(drop);

    expect(card.querySelectorAll("[data-ink-drop]")).toHaveLength(0);
  });

  it("keeps at most twelve ink drops at once, even if their animations never end", () => {
    const { container } = render(
      <MotionRoot>
        <InkHover>
          <span>conteúdo</span>
        </InkHover>
      </MotionRoot>,
    );
    const card = container.querySelector("div") as HTMLElement;

    for (let passo = 0; passo <= 20; passo++) fireEvent.mouseMove(card, { clientX: passo * 40, clientY: 0 });

    expect(card.querySelectorAll("[data-ink-drop]")).toHaveLength(12);
  });

  it("does not carry a stroke over after the pointer leaves and re-enters", () => {
    const { container } = render(
      <MotionRoot>
        <InkHover>
          <span>conteúdo</span>
        </InkHover>
      </MotionRoot>,
    );
    const card = container.querySelector("div") as HTMLElement;
    fireEvent.mouseMove(card, { clientX: 0, clientY: 0 });
    fireEvent.mouseLeave(card);

    fireEvent.mouseMove(card, { clientX: 40, clientY: 0 });

    expect(card.querySelectorAll("[data-ink-drop]")).toHaveLength(0);
  });

  it("skips ink drops when the user prefers reduced motion", () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    const { container } = render(
      <MotionRoot>
        <InkHover>
          <span>conteúdo</span>
        </InkHover>
      </MotionRoot>,
    );
    const card = container.querySelector("div") as HTMLElement;

    fireEvent.mouseMove(card, { clientX: 0, clientY: 0 });
    fireEvent.mouseMove(card, { clientX: 40, clientY: 0 });

    expect(card.querySelectorAll("[data-ink-drop]")).toHaveLength(0);
  });

  it("uses a lighter ink tone for dark backgrounds", () => {
    const { container } = render(
      <MotionRoot>
        <InkHover tone="light">
          <span>conteúdo</span>
        </InkHover>
      </MotionRoot>,
    );
    const card = container.querySelector("div") as HTMLElement;

    fireEvent.mouseMove(card, { clientX: 0, clientY: 0 });
    fireEvent.mouseMove(card, { clientX: 40, clientY: 0 });

    const drop = card.querySelector("[data-ink-drop]") as HTMLElement;
    expect(drop.className).toContain("ink-drop-light");
  });
});

describe("SpotlightHover", () => {
  it("moves a spotlight glow to the pointer position", async () => {
    render(
      <MotionRoot>
        <SpotlightHover>
          <span>Destaque</span>
        </SpotlightHover>
      </MotionRoot>,
    );
    const card = screen.getByText("Destaque").parentElement as HTMLElement;

    fireEvent.mouseMove(card, { clientX: 30, clientY: 40 });

    await waitFor(() => expect(card.style.background).toContain("at 30px 40px"));
  });

  it("resets the spotlight off-screen when the pointer leaves", async () => {
    render(
      <MotionRoot>
        <SpotlightHover>
          <span>Destaque</span>
        </SpotlightHover>
      </MotionRoot>,
    );
    const card = screen.getByText("Destaque").parentElement as HTMLElement;
    fireEvent.mouseMove(card, { clientX: 30, clientY: 40 });
    await waitFor(() => expect(card.style.background).toContain("at 30px 40px"));

    fireEvent.mouseLeave(card);

    await waitFor(() => expect(card.style.background).toContain("at -9999px -9999px"));
  });
});

describe("NumeralQueDesce", () => {
  it("só a letra cai e gira; o tapume com o fundo da faixa fica parado no lugar", () => {
    const { container } = render(
      <MotionRoot>
        <NumeralQueDesce className="preco-num">II</NumeralQueDesce>
      </MotionRoot>,
    );
    const tapume = container.querySelector(".preco-num") as HTMLElement;
    expect(tapume).toHaveTextContent("II");
    expect(tapume.style.transform).toBe("");
    expect(tapume.style.opacity).toBe("");
    const letra = tapume.firstElementChild as HTMLElement;
    expect(letra.style.transform).toContain("rotate(-12deg)");
  });
});
