import { isValidElement, type ReactElement, type ReactNode } from "react";
import { expect, it, vi } from "vitest";

const carregarPrecos = vi.hoisted(() => vi.fn());
vi.mock("@/app/(app)/e/[empresa]/assinatura/acoes", () => ({ carregarPrecos }));
vi.mock("./fonte-destaque", () => ({ fonteDestaque: { variable: "" } }));

import LandingPage from "./page";
import { Precos } from "./precos";

function achar(no: ReactNode): ReactElement<{ precos: unknown }> | undefined {
  if (Array.isArray(no)) return no.map(achar).find(Boolean);
  if (!isValidElement<{ children?: ReactNode; precos: unknown }>(no)) return undefined;
  return no.type === Precos ? no : achar(no.props.children);
}

it("puts the prices in the page when they are at hand", async () => {
  carregarPrecos.mockResolvedValue([]);
  expect(achar(await LandingPage())?.props.precos).toEqual([]);
});

it("does not hold the page for a slow backend: the plans get the promise", async () => {
  const nunca = new Promise(() => {});
  carregarPrecos.mockReturnValue(nunca);
  expect(achar(await LandingPage())?.props.precos).toBe(nunca);
});
