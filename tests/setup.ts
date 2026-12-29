import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// o next/font/local só existe compilado pelo Next (fora dele, a função só lança erro): nos testes,
// cada fonte vira só o nome da classe e da variável CSS, tirado da própria variável
vi.mock("next/font/local", () => ({
  default: ({ variable = "--fonte" }: { variable?: string }) => {
    const nome = variable.replace(/^--/, "");
    return {
      className: `fonte-${nome}`,
      variable: `fonte-${nome}-variavel`,
      style: { fontFamily: nome },
    };
  },
}));

afterEach(() => {
  cleanup();
});

// jsdom não implementa IntersectionObserver; motion usa para whileInView.
// Como no navegador, o useInView do Motion 15 recebe o aviso só depois de observe() retornar.
if (!("IntersectionObserver" in globalThis)) {
  globalThis.IntersectionObserver = class {
    private alvos = new Set<Element>();
    readonly root = null;
    readonly rootMargin = "";
    readonly thresholds: readonly number[] = [];
    // as opções ficam guardadas para um teste poder simular o limite (threshold) de verdade
    constructor(
      private cb: IntersectionObserverCallback,
      readonly options?: IntersectionObserverInit,
    ) {}
    observe(el: Element) {
      this.alvos.add(el);
      queueMicrotask(() => {
        if (!this.alvos.has(el)) return;
        this.cb(
          [{ target: el, isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        );
      });
    }
    unobserve(el: Element) {
      this.alvos.delete(el);
    }
    disconnect() {
      this.alvos.clear();
    }
    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  } as unknown as typeof IntersectionObserver;
}
