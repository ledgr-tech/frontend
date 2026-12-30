import { readdirSync } from "node:fs";
import { startTransition, use, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { Espera } from "./espera";

const caminho = vi.hoisted(() => ({ atual: "/admin/estados" }));
vi.mock("next/navigation", () => ({ usePathname: () => caminho.atual }));

// a tela pedida que ainda não chegou do servidor
const nunca = new Promise<never>(() => {});
const Pendente = () => use(nunca);

describe("Espera", () => {
  it("na troca de telas diz que está carregando, com a aba pedida já marcada", async () => {
    caminho.atual = "/admin/estados";
    await act(async () => void render(<Espera><Pendente /></Espera>));
    expect(screen.getByRole("status")).toHaveTextContent("Carregando…");
    expect(screen.getByRole("link", { name: "Estados" })).toHaveAttribute("aria-current", "page");
  });

  it("ao abrir uma conta, que não tem as abas, o esqueleto também não as mostra", async () => {
    caminho.atual = "/admin/3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
    await act(async () => void render(<Espera><Pendente /></Espera>));
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("na abertura direta não há Suspense, que abriria a resposta com 200 antes da recusa do backend", () => {
    // um limite de Suspense sairia no HTML como <!--$-->
    expect(renderToString(<Espera><p>Tela</p></Espera>)).toBe("<p>Tela</p>");
  });

  it("e a tela aberta não é remontada quando o navegador assume a página", async () => {
    const caixa = document.createElement("div");
    caixa.innerHTML = renderToString(<Espera><p>Tela</p></Espera>);
    const tela = caixa.firstChild;
    await act(async () => void hydrateRoot(caixa, <Espera><p>Tela</p></Espera>));
    expect(caixa.firstChild).toBe(tela);
  });

  it("da conta aberta pelo endereço aos pagamentos dela, que ficam no mesmo template, também há esqueleto", async () => {
    caminho.atual = "/admin/3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
    function Rota() {
      const [naConta, setNaConta] = useState(true);
      const verPagamentos = () => {
        caminho.atual += "/pagamentos";
        startTransition(() => setNaConta(false));
      };
      return (
        <>
          <button onClick={verPagamentos}>Ver todos</button>
          <Espera>{naConta ? <p>A conta</p> : <Pendente />}</Espera>
        </>
      );
    }
    const caixa = document.body.appendChild(document.createElement("div"));
    caixa.innerHTML = renderToString(<Rota />);
    await act(async () => void hydrateRoot(caixa, <Rota />));
    expect(screen.getByText("A conta")).toBeInTheDocument();
    await act(async () => screen.getByRole("button", { name: "Ver todos" }).click());
    expect(screen.getByRole("status")).toHaveTextContent("Carregando…");
    expect(screen.queryByText("A conta")).not.toBeInTheDocument();
    caixa.remove();
  });

  it("nenhuma tela do painel tem loading.tsx, que traria de volta o 200 na recusa", () => {
    expect(readdirSync("app/(admin)", { recursive: true }).filter((arquivo) => String(arquivo).endsWith("loading.tsx"))).toEqual([]);
  });
});
