import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AdminLayout from "./layout";

const { auth, redirecionarNoApp } = vi.hoisted(() => ({ auth: vi.fn(), redirecionarNoApp: vi.fn() }));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/rotas-servidor", () => ({ redirecionarNoApp }));

describe("AdminLayout", () => {
  beforeEach(() => redirecionarNoApp.mockReset());

  it("toda tela do painel tem a volta ao app", async () => {
    auth.mockResolvedValue({ user: { email: "operador@prazo.test" } });
    render(await AdminLayout({ children: <h1>Contas</h1> }));
    expect(screen.getByRole("heading", { name: "Contas" })).toBeInTheDocument();
    // sem a empresa: /visao-geral abre a última em que a pessoa esteve
    expect(screen.getByRole("link", { name: "Voltar ao Ledgr" })).toHaveAttribute("href", "/visao-geral");
    expect(redirecionarNoApp).not.toHaveBeenCalled();
  });

  it("sem sessão, pede o login e não mostra a tela", async () => {
    auth.mockResolvedValue(null);
    const { container } = render(await AdminLayout({ children: <h1>Contas</h1> }));
    expect(redirecionarNoApp).toHaveBeenCalledExactlyOnceWith("/login");
    expect(container).toBeEmptyDOMElement();
  });
});
