import { fireEvent } from "@testing-library/dom";
import { beforeEach, expect, it, vi } from "vitest";

import { brincar } from "./brincar";
import type { Mascote } from "./motor";

const reagir = vi.fn();
const mascote = { reagir, ocupado: false };
let area: HTMLElement;

beforeEach(() => {
  reagir.mockClear();
  mascote.ocupado = false;
  area = document.createElement("div");
  area.getBoundingClientRect = () => ({ top: 0, left: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON() {} });
  brincar(area, { atual: () => mascote as unknown as Mascote, desligar() {} });
});

it("answers each part of the body in its own way, and changes at every click", () => {
  for (const clientY of [10, 10, 55, 90]) fireEvent.click(area, { clientY, detail: 1 });
  expect(reagir.mock.calls.flat()).toEqual(["cutucao", "espirrar", "cocegas", "equilibrio"]);
});

it("does not interrupt an animation when the mouse just passes by", () => {
  mascote.ocupado = true;
  fireEvent.pointerEnter(area);
  expect(reagir).not.toHaveBeenCalled();
});

it("laughs when the mouse rubs back and forth", () => {
  fireEvent.pointerEnter(area, { clientX: 50 });
  reagir.mockClear();
  for (const clientX of [80, 40, 80, 40, 80]) fireEvent.pointerMove(area, { clientX });
  expect(reagir).toHaveBeenCalledWith("cocegas");
});
