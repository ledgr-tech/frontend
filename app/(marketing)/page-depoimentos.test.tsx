import { describe, it, expect, vi, afterEach } from "vitest";
import { render, within } from "@testing-library/react";
import type { Depoimento } from "@/lib/depoimentos";
import LandingPage from "./page";

// o que a landing mostra (os reais, ou os de exemplo fora da produção) é trocado aqui por uma lista
// de teste, para a landing ser conferida com e sem depoimentos
const lista = vi.hoisted(() => ({ depoimentos: [] as Depoimento[] }));
vi.mock("@/lib/depoimentos", () => ({
  depoimentosDaLanding: () => lista.depoimentos,
}));
// a janela de "Na prática" usa o painel da comparação do app, que pede o roteador
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/app/(app)/e/[empresa]/assinatura/acoes", () => ({ carregarPrecos: async () => null }));

const UM: Depoimento = {
  citacao: "O fechamento que levava a semana inteira agora cabe numa tarde.",
  nome: "Ana Souza",
  cargo: "Responsável financeira",
  empresa: "Comércio Exemplo",
};

const idsDasSecoes = (container: HTMLElement) => [...container.querySelectorAll("main > section[id]")].map((secao) => secao.id);

describe("LandingPage with testimonials", () => {
  afterEach(() => {
    lista.depoimentos = [];
  });

  it("puts the testimonials right after the golden rule, where the design export had them", async () => {
    lista.depoimentos = [UM];
    const { container } = render(await LandingPage());
    const ids = idsDasSecoes(container);
    expect(ids.slice(ids.indexOf("regra"), ids.indexOf("regra") + 3)).toEqual(["regra", "depoimentos", "para-quem"]);
    expect(within(container.querySelector("footer")!).getByRole("link", { name: "Avaliações" })).toHaveAttribute("href", "#depoimentos");
  });

  it("keeps the bands alternating: the dark band takes the golden rule's paper wave, and Para quem takes its dark one", async () => {
    lista.depoimentos = [UM];
    render(await LandingPage());
    expect(document.getElementById("depoimentos")).toHaveClass("onda", "onda-papel");
    expect(document.getElementById("para-quem")).toHaveClass("onda", "onda-escura");
    expect(document.getElementById("para-quem")).toHaveAttribute("style", expect.stringContaining("var(--color-surface)"));
    expect(document.getElementById("perguntas")).toHaveClass("onda", "onda-escura");
    expect(document.getElementById("perguntas")).not.toHaveClass("onda-papel");
  });

  it("leaves the page as before while there are no testimonials", async () => {
    const { container } = render(await LandingPage());
    expect(idsDasSecoes(container)).not.toContain("depoimentos");
    expect(within(container.querySelector("footer")!).queryByRole("link", { name: "Avaliações" })).toBeNull();
    expect(document.getElementById("para-quem")).toHaveClass("onda", "onda-papel");
    expect(document.getElementById("para-quem")).toHaveAttribute("style", expect.stringContaining("var(--color-surface)"));
    expect(document.getElementById("perguntas")).toHaveClass("onda", "onda-escura");
    expect(document.getElementById("perguntas")).toHaveAttribute("style", expect.stringContaining("var(--color-bg)"));
    expect(document.querySelector("footer")).toHaveClass("onda", "onda-papel");
  });
});
