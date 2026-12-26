import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BarraDaAjuda } from "./barra-da-ajuda";

let caminho = "/novidades";
const push = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => caminho, useRouter: () => ({ push }) }));

describe("BarraDaAjuda", () => {
  afterEach(() => {
    caminho = "/novidades";
    push.mockClear();
    sessionStorage.clear();
  });

  it("em /novidades, Novidades é a aberta", () => {
    render(<BarraDaAjuda />);
    expect(screen.getByRole("link", { name: "Novidades" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Central de ajuda" })).not.toHaveAttribute("aria-current");
  });

  it("numa página da Central, a Central é a aberta", () => {
    caminho = "/ajuda/extratos";
    render(<BarraDaAjuda />);
    expect(screen.getByRole("link", { name: "Central de ajuda" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Novidades" })).toHaveAttribute("href", "/novidades");
    expect(screen.getByRole("link", { name: "Novidades" })).not.toHaveAttribute("aria-current");
  });

  it('"Voltar ao Ledgr" leva à tela de onde a pessoa veio', async () => {
    sessionStorage.setItem("ledgr:voltar-da-ajuda", "/e/123/extratos");
    const user = userEvent.setup();
    render(<BarraDaAjuda />);
    await user.click(screen.getByRole("link", { name: "Voltar ao Ledgr" }));
    // com o tipo da troca de sistema: o app volta esmaecendo em vez de aparecer a seco
    expect(push).toHaveBeenCalledWith("/e/123/extratos", { transitionTypes: ["sistema"] });
  });
});
