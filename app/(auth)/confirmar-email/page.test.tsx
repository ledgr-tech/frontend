import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ConfirmarEmailPage from "./page";

// a Server Action é a fronteira com o backend (POST /me/email/confirmar, #149)
const confirmarEmail = vi.fn();
vi.mock("../acoes", () => ({
  confirmarEmail: (...args: unknown[]) => confirmarEmail(...args),
}));

function abrirLink(caminho: string) {
  window.history.replaceState(null, "", caminho);
}

async function confirmar() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Confirmar e-mail novo" }));
}

beforeEach(() => {
  confirmarEmail.mockReset().mockResolvedValue({ ok: true, email: "ana@nova.com.br" });
  abrirLink("/confirmar-email#token=token-do-link");
});

afterEach(() => {
  vi.unstubAllGlobals();
  abrirLink("/");
});

describe("ConfirmarEmailPage", () => {
  it("lê o token, tira ele da barra e só confirma com o clique", async () => {
    render(<ConfirmarEmailPage />);

    expect(await screen.findByRole("button", { name: "Confirmar e-mail novo" })).toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe(""));
    expect(window.location.pathname).toBe("/confirmar-email");
    // o leitor de links do e-mail abre a página sozinho: abrir não pode gastar o token
    expect(confirmarEmail).not.toHaveBeenCalled();
  });

  it("confirma, mostra o e-mail novo e leva ao login", async () => {
    render(<ConfirmarEmailPage />);

    await confirmar();

    expect(confirmarEmail).toHaveBeenCalledWith("token-do-link");
    expect(await screen.findByRole("heading", { name: "E-mail trocado." })).toBeInTheDocument();
    expect(screen.getByText(/ana@nova\.com\.br/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/login");
  });

  it.each([
    ["link_invalido", "Este link não vale mais."],
    ["email_em_uso", "Este e-mail já tem uma conta."],
  ])("explica a recusa %s", async (erro, titulo) => {
    confirmarEmail.mockResolvedValue({ ok: false, erro });
    render(<ConfirmarEmailPage />);

    await confirmar();

    expect(await screen.findByRole("heading", { name: titulo })).toBeInTheDocument();
  });

  it("sem resposta da action, manda abrir o link de novo (recarregar perde o token)", async () => {
    confirmarEmail.mockRejectedValueOnce(new Error("Failed to fetch"));
    render(<ConfirmarEmailPage />);

    await confirmar();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível confirmar agora. Tente de novo em instantes. Se não der, abra de novo o link do e-mail.",
    );
  });

  it("deixa tentar de novo quando o servidor falha", async () => {
    confirmarEmail.mockResolvedValueOnce({ ok: false, erro: "falha" });
    render(<ConfirmarEmailPage />);

    await confirmar();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível confirmar agora.");

    await confirmar();
    expect(await screen.findByRole("heading", { name: "E-mail trocado." })).toBeInTheDocument();
  });

  // recarregar a página cai aqui: o token já saiu do endereço, e o link pode continuar valendo
  it("sem token no endereço, manda abrir de novo o link do e-mail", async () => {
    abrirLink("/confirmar-email");
    render(<ConfirmarEmailPage />);

    expect(await screen.findByRole("heading", { name: "Abra de novo o link do e-mail." })).toBeInTheDocument();

    // colado na mesma aba, o link só troca o fragmento: a página precisa recarregar sozinha
    const reload = vi.fn();
    vi.stubGlobal("location", { hash: "#token=token-do-link", reload });
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(reload).toHaveBeenCalledOnce();
  });
});
