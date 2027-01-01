import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RedefinirSenhaPage from "./page";

// a Server Action é a fronteira com o backend (POST /senha/redefinir, #66)
const redefinirSenha = vi.fn();
vi.mock("../acoes", () => ({
  redefinirSenha: (...args: unknown[]) => redefinirSenha(...args),
}));

function abrirLink(caminho: string) {
  window.history.replaceState(null, "", caminho);
}

async function preencher(senha: string, confirmacao = senha) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("Senha nova"), senha);
  await user.type(screen.getByLabelText("Repita a senha nova"), confirmacao);
  await user.click(screen.getByRole("button", { name: "Salvar senha nova" }));
  return user;
}

beforeEach(() => {
  redefinirSenha.mockReset().mockResolvedValue({ ok: true });
  abrirLink("/redefinir-senha#token=token-do-link");
});

afterEach(() => {
  vi.unstubAllGlobals();
  abrirLink("/");
});

describe("RedefinirSenhaPage", () => {
  it("lê o token do link e tira ele da barra de endereço", async () => {
    render(<RedefinirSenhaPage />);

    expect(await screen.findByLabelText("Senha nova")).toBeInTheDocument();
    // o primeiro título é o da página que abriu: o foco fica onde o navegador o deixou
    expect(document.body).toHaveFocus();
    await waitFor(() => expect(window.location.hash).toBe(""));
    expect(window.location.pathname).toBe("/redefinir-senha");
  });

  it("avisa, antes de salvar, que as chaves de API e as conexões são desligadas (#632)", async () => {
    render(<RedefinirSenhaPage />);

    expect(await screen.findByRole("button", { name: "Salvar senha nova" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Ao trocar a senha, as chaves de API e as conexões com o ChatGPT e o Claude que você criou são desligadas. Depois é só criar de novo.",
      ),
    ).toBeInTheDocument();
    expect(redefinirSenha).not.toHaveBeenCalled();
  });

  it("manda o token e a senha nova, e depois leva para o login", async () => {
    render(<RedefinirSenhaPage />);

    await preencher("s3nha-nova-forte");

    expect(redefinirSenha).toHaveBeenCalledWith("token-do-link", "s3nha-nova-forte");
    // o foco vai ao título da etapa nova: o botão usado saiu da tela, e o leitor de tela não diria nada
    expect(await screen.findByRole("heading", { name: "Senha redefinida." })).toHaveFocus();
    expect(screen.getByText(/aviso para o seu e-mail/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/login");
  });

  it.each([
    ["curta", "curta", "A senha precisa ter pelo menos 8 caracteres."],
    ["ç".repeat(37), "ç".repeat(37), "Senha longa demais. Use no máximo 72 caracteres."],
    ["s3nha-nova-forte", "s3nha-diferente", "A confirmação não bate com a senha nova."],
  ])("não envia quando a senha não passa na regra (%s)", async (senha, confirmacao, mensagem) => {
    render(<RedefinirSenhaPage />);

    await preencher(senha, confirmacao);

    expect(screen.getByRole("alert")).toHaveTextContent(mensagem);
    expect(redefinirSenha).not.toHaveBeenCalled();
  });

  it.each([
    ["a senha curta", "curta", "curta", "Senha nova"],
    ["a repetição que não bate", "s3nha-nova-forte", "s3nha-diferente", "Repita a senha nova"],
  ])("leva o foco ao campo com erro: %s", async (_caso, senha, confirmacao, campo) => {
    render(<RedefinirSenhaPage />);
    await preencher(senha, confirmacao);
    expect(screen.getByLabelText(campo)).toHaveFocus();
  });

  it("leva o foco à senha que o backend recusou, com o campo ligado de novo", async () => {
    redefinirSenha.mockResolvedValue({ ok: false, erro: "senha_invalida" });
    render(<RedefinirSenhaPage />);
    await preencher("s3nha-nova-forte");
    await waitFor(() => expect(screen.getByLabelText("Senha nova")).toHaveFocus());
  });

  it("explica que o link não vale mais e aponta para um novo pedido", async () => {
    redefinirSenha.mockResolvedValue({ ok: false, erro: "link_invalido" });
    render(<RedefinirSenhaPage />);

    await preencher("s3nha-nova-forte");

    expect(await screen.findByRole("heading", { name: "Este link não vale mais." })).toBeInTheDocument();
    expect(screen.getByText(/30 minutos/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pedir um novo link" })).toHaveAttribute("href", "/login");
  });

  it.each([
    ["senha_invalida", "A senha precisa ter de 8 a 72 caracteres."],
    ["muitas_tentativas", "Muitas tentativas. Espere um minuto e tente de novo."],
    ["falha", "Não foi possível salvar agora. Tente de novo em instantes."],
  ])("fica no formulário com uma mensagem quando o backend responde %s", async (erro, mensagem) => {
    redefinirSenha.mockResolvedValue({ ok: false, erro });
    render(<RedefinirSenhaPage />);

    await preencher("s3nha-nova-forte");

    expect(await screen.findByRole("alert")).toHaveTextContent(mensagem);
    expect(screen.getByRole("button", { name: "Salvar senha nova" })).toBeEnabled();
  });

  it("sem resposta da action, manda abrir o link de novo (recarregar perde o token)", async () => {
    redefinirSenha.mockRejectedValue(new Error("Failed to fetch"));
    render(<RedefinirSenhaPage />);

    await preencher("s3nha-nova-forte");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível salvar agora. Tente de novo em instantes. Se não der, abra de novo o link do e-mail.",
    );
    expect(screen.getByRole("button", { name: "Salvar senha nova" })).toBeEnabled();
  });

  // recarregar a página cai aqui: o token já saiu do endereço, e o link pode continuar valendo
  it("sem token no endereço, manda abrir de novo o link e não mostra o formulário", async () => {
    abrirLink("/redefinir-senha");
    render(<RedefinirSenhaPage />);

    expect(await screen.findByRole("heading", { name: "Abra de novo o link do e-mail." })).toBeInTheDocument();
    expect(screen.queryByLabelText("Senha nova")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir para o login" })).toHaveAttribute("href", "/login");

    // colado na mesma aba, o link só troca o fragmento: a página precisa recarregar sozinha
    const reload = vi.fn();
    vi.stubGlobal("location", { hash: "#token=token-do-link", reload });
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(reload).toHaveBeenCalledOnce();
  });
});
