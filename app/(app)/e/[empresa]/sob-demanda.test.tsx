import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { sobDemanda } from "./sob-demanda";

const Ola = ({ nome }: { nome: string }) => <p>{`Olá, ${nome}`}</p>;

describe("sobDemanda", () => {
  it("segura o lugar com a moldura e desenha o pedaço quando ele chega", async () => {
    const importar = vi.fn(async () => Ola);
    const Pedaco = sobDemanda(importar, (props, falha) => <section aria-label={`Lugar de ${props.nome}`}>{falha}</section>);
    expect(importar).not.toHaveBeenCalled();

    render(<Pedaco nome="Ana" />);
    expect(screen.getByRole("region", { name: "Lugar de Ana" })).toBeEmptyDOMElement();
    expect(await screen.findByText("Olá, Ana")).toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("se o download falha, diz ali mesmo e tenta de novo, sem derrubar a tela", async () => {
    const importar = vi.fn<() => Promise<typeof Ola>>().mockRejectedValueOnce(new Error("rede")).mockResolvedValue(Ola);
    const Pedaco = sobDemanda(importar);
    render(<Pedaco nome="Ana" />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar esta parte da tela.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Olá, Ana")).toBeInTheDocument();
  });

  it("preparado antes, sai pronto no primeiro desenho", async () => {
    const importar = vi.fn(async () => Ola);
    const Pedaco = sobDemanda(importar);
    await Pedaco.preparar();
    render(<Pedaco nome="Ana" />);
    expect(screen.getByText("Olá, Ana")).toBeInTheDocument();
    expect(importar).toHaveBeenCalledOnce();
  });
});
