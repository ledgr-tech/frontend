import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { GuiaDePassos } from "./guia-de-passos";

describe("GuiaDePassos", () => {
  it("marca os feitos, destaca o primeiro por fazer e lê como lista numerada", () => {
    render(
      <GuiaDePassos
        rotulo="Como usar a API"
        passos={[
          { titulo: "Crie a chave", texto: "a", figura: null, feito: true },
          { titulo: "Guarde a chave", texto: "b", figura: null },
          { titulo: "Use no seu sistema", texto: "c", figura: null },
        ]}
      />,
    );
    const passos = within(screen.getByRole("list", { name: "Como usar a API" })).getAllByRole("listitem");
    expect(passos.map((p) => p.dataset.estado)).toEqual(["feito", "agora", undefined]);
    expect(passos[0]).toHaveTextContent("Crie a chave (feito)");
    expect(passos[1]).toHaveTextContent("2Guarde a chave");
  });
});
