import { renderHook } from "@testing-library/react";
import { scroll } from "motion/react";
import { afterEach, expect, it, vi } from "vitest";
import { useProgressoDaRolagem } from "./progresso-da-rolagem";

vi.mock("motion/react", async (original) => ({
  ...(await original<typeof import("motion/react")>()),
  scroll: vi.fn(),
}));

afterEach(() => vi.unstubAllGlobals());

it("só mede a seção próxima e desliga a rolagem ao sair da landing", () => {
  let avisar!: (entradas: { isIntersecting: boolean }[]) => void;
  const desligar = vi.fn();
  vi.mocked(scroll).mockReturnValue(desligar);
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: typeof avisar) { avisar = callback; }
    observe() {}
    disconnect() {}
  });
  const alvo = { current: document.createElement("section") };
  const { unmount } = renderHook(() => useProgressoDaRolagem(alvo, "start end", "end end"));
  avisar([{ isIntersecting: false }]);
  expect(scroll).not.toHaveBeenCalled();
  avisar([{ isIntersecting: true }]);
  expect(scroll).toHaveBeenCalledWith(expect.any(Function), {
    target: alvo.current,
    offset: ["start end", "end end"],
  });
  unmount();
  expect(desligar).toHaveBeenCalledOnce();
});
