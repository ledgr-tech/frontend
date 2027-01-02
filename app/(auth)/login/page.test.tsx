import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LoginPage from "./page";
import { SAUDACOES } from "./saudacoes";
import { entrouNoApp, voltouAoLoginSemSair } from "@/lib/sessao-vencida";
import { LIMITE_TENTATIVAS, registrarSenhaErrada } from "@/lib/tentativas";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

// quem confere a senha e abre a sessão são Server Actions; aqui elas só
// devolvem o que o servidor responderia. O bloqueio por tentativas roda de verdade.
const abrirSessao = vi.fn();
const entrarNaDemonstracao = vi.fn();
const entrarComGoogle = vi.fn();
const voltarDaIdaAoGoogle = vi.fn(async (): Promise<string | null> => null);
const manteveSessaoNaIdaAoGoogle = vi.fn(async () => true);
const entrarLigandoGoogle = vi.fn();
const emailParaLigarGoogle = vi.fn(async (): Promise<string | null> => null);
vi.mock("../acoes", () => ({
  entrar: (...args: unknown[]) => abrirSessao(...args),
  entrarLigandoGoogle: (...args: unknown[]) => entrarLigandoGoogle(...args),
  emailParaLigarGoogle: () => emailParaLigarGoogle(),
  entrarComGoogle: (...args: unknown[]) => entrarComGoogle(...args),
  entrarNaDemonstracao: (...args: unknown[]) => entrarNaDemonstracao(...args),
  voltarDaIdaAoGoogle: () => voltarDaIdaAoGoogle(),
  manteveSessaoNaIdaAoGoogle: () => manteveSessaoNaIdaAoGoogle(),
}));

const FALHA_DE_SESSAO = "Não foi possível abrir a sessão. Tente de novo em instantes.";

async function preencherEEntrar(email: string, senha: string) {
  const user = userEvent.setup();
  if (email) await user.type(screen.getByLabelText("E-mail"), email);
  if (senha) await user.type(screen.getByLabelText("Senha"), senha);
  await user.click(screen.getByRole("button", { name: "Entrar" }));
  return user;
}

describe("LoginPage", () => {
  // o card "Esqueceu a senha?" é carregado sob demanda (next/dynamic); com a suíte inteira rodando,
  // a primeira compilação dele passava de 1 s e o findByRole desistia antes
  // 15 s como o testTimeout do vitest.config.ts: sob disputa de CPU esse import já passou de 5 s
  beforeAll(async () => {
    await import("./recuperar-senha");
  }, 15_000);

  beforeEach(() => {
    push.mockClear();
    abrirSessao.mockReset();
    abrirSessao.mockResolvedValue({ ok: true });
    entrarNaDemonstracao.mockReset();
    entrarNaDemonstracao.mockResolvedValue(true);
    // a action de verdade sai redirecionando para o Google: a promessa não volta
    entrarComGoogle.mockReset();
    entrarComGoogle.mockReturnValue(new Promise(() => {}));
    window.localStorage.clear();
    window.history.replaceState(null, "", "/login");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("shows a greeting from the list, the fields and the keep-session option", () => {
    render(<LoginPage />);
    expect(SAUDACOES).toContain(screen.getByRole("heading", { level: 1 }).textContent);
    expect(screen.queryByText(/Setembro está esperando/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
    expect(screen.getByLabelText("Senha")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Manter sessão ativa" })).toBeChecked();
  });

  it("shows a different greeting from the one shown on the previous visit", () => {
    window.localStorage.setItem("ledgr_login_saudacao", "0");
    render(<LoginPage />);
    const titulo = screen.getByRole("heading", { level: 1 }).textContent;
    expect(SAUDACOES).toContain(titulo);
    expect(titulo).not.toBe(SAUDACOES[0]);
    expect(window.localStorage.getItem("ledgr_login_saudacao")).toBe(String(SAUDACOES.indexOf(titulo ?? "")));
  });

  it("types the greeting, then the underline returns to its resting width", () => {
    vi.useFakeTimers();
    try {
      render(<LoginPage />);
      const titulo = screen.getByRole("heading", { level: 1 });
      const linha = screen.getByTestId("linha-saudacao");
      expect(titulo).toHaveAttribute("data-digitando", "true");
      expect(SAUDACOES).toContain(titulo.getAttribute("aria-label"));

      // dois passos: o timer de volta do traço só é agendado depois que o React processa o fim da digitação
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(titulo).toHaveAttribute("data-digitando", "false");
      expect(linha).toHaveAttribute("data-estado", "cheia");

      act(() => {
        vi.advanceTimersByTime(1000);
      });

      expect(linha).toHaveAttribute("data-estado", "repouso");
      expect(linha).toHaveStyle({ width: "68px" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows floating labels that stay visible while typing, with an example only in the e-mail field", () => {
    render(<LoginPage />);
    const rotuloEmail = screen.getByText("E-mail", { selector: "label" });
    expect(rotuloEmail).toHaveClass("campo-flutuante-rotulo");
    expect(rotuloEmail).not.toHaveClass("sr-only");
    expect(screen.getByText("Senha", { selector: "label" })).toHaveClass("campo-flutuante-rotulo");
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("placeholder", "nome@empresa.com.br");
    // placeholder de um espaço: o CSS usa :placeholder-shown para saber quando subir o rótulo
    expect(screen.getByLabelText("Senha")).toHaveAttribute("placeholder", " ");
  });

  it("toggles the password visibility", async () => {
    const user = userEvent.setup();
    render(<LoginPage />);
    const senha = screen.getByLabelText("Senha");
    expect(senha).toHaveAttribute("type", "password");

    const mostrar = screen.getByRole("button", { name: "Mostrar senha" });
    expect(mostrar).toHaveAttribute("aria-pressed", "false");
    expect(mostrar).not.toHaveTextContent(/\S/);

    await user.click(mostrar);
    expect(senha).toHaveAttribute("type", "text");

    const ocultar = screen.getByRole("button", { name: "Ocultar senha" });
    expect(ocultar).toHaveAttribute("aria-pressed", "true");
    await user.click(ocultar);
    expect(senha).toHaveAttribute("type", "password");
  });

  it("keeps the mascot eye closed while the password is hidden, and open while it is visible", async () => {
    const user = userEvent.setup();
    render(<LoginPage />);
    const olho = () => screen.getByRole("button", { name: /(Mostrar|Ocultar) senha/ }).querySelector("svg");
    expect(olho()).toHaveAttribute("data-estado", "fechado");

    await user.click(screen.getByRole("button", { name: "Mostrar senha" }));
    expect(olho()).toHaveAttribute("data-estado", "aberto");

    await user.click(screen.getByRole("button", { name: "Ocultar senha" }));
    expect(olho()).toHaveAttribute("data-estado", "fechado");
  });

  it("opens the password recovery card with the typed e-mail and returns focus when it closes", async () => {
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.type(screen.getByLabelText("E-mail"), "financeiro@telhacerta.com.br");
    const gatilho = screen.getByRole("button", { name: "Esqueci a senha" });
    await user.click(gatilho);

    const dialogo = await screen.findByRole("dialog", { name: "Esqueceu a senha?" });
    expect(within(dialogo).getByLabelText("E-mail da conta")).toHaveValue("financeiro@telhacerta.com.br");

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(gatilho).toHaveFocus();
  });

  it("offers Google as the only alternative sign-in when the demo is on", () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_DEMO_ABERTA", "1");
    render(<LoginPage />);
    // o nome fica à vista, e não só para leitor de tela
    const google = screen.getByRole("button", { name: "Entrar com Google" });
    expect(google).toHaveTextContent("Entrar com Google");
    expect(google.querySelector("svg")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Certificado digital" })).not.toBeInTheDocument();
  });

  it("hides the Google shortcut when the demo is off", () => {
    render(<LoginPage />);
    expect(screen.queryByRole("button", { name: "Entrar com Google" })).not.toBeInTheDocument();
    expect(screen.queryByText("ou")).not.toBeInTheDocument();
  });

  it("starts the demo on click, without waiting for animations or validating the empty fields", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_DEMO_ABERTA", "1");
    const resposta = Promise.withResolvers<boolean>();
    entrarNaDemonstracao.mockReturnValueOnce(resposta.promise);
    render(<LoginPage />);

    const botao = screen.getByRole("button", { name: "Entrar com Google" });
    fireEvent.click(botao);

    // a conta de teste fica no servidor: o navegador não manda credencial nenhuma
    expect(entrarNaDemonstracao).toHaveBeenCalledExactlyOnceWith(true);
    expect(abrirSessao).not.toHaveBeenCalled();
    expect(botao).toBeDisabled();
    expect(screen.getByRole("button", { name: "Entrando…" })).toBeDisabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();

    await act(async () => resposta.resolve(true));
    expect(push).toHaveBeenCalledWith("/visao-geral");
  });

  it("shows the session failure when the server refuses the demo shortcut", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_DEMO_ABERTA", "1");
    entrarNaDemonstracao.mockResolvedValue(false);
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "Entrar com Google" }));

    await waitFor(() => expect(screen.getByLabelText("Senha")).toHaveAccessibleDescription(FALHA_DE_SESSAO));
    expect(push).not.toHaveBeenCalled();
  });

  it("recovers the demo shortcut when the server can't be reached", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_DEMO_ABERTA", "1");
    entrarNaDemonstracao.mockRejectedValue(new Error("Failed to fetch"));
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "Entrar com Google" }));

    await waitFor(() => expect(screen.getByLabelText("Senha")).toHaveAccessibleDescription(FALHA_DE_SESSAO));
    expect(screen.getByRole("button", { name: "Entrar com Google" })).toBeEnabled();
  });

  // backend #73: com o Google ligado, o botão leva ao Google de verdade, e não à demonstração
  it("goes to Google when Google sign-in is on", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    vi.stubEnv("NEXT_PUBLIC_LEDGR_DEMO_ABERTA", "1");
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "Entrar com Google" }));

    expect(entrarComGoogle).toHaveBeenCalledTimes(1);
    expect(entrarNaDemonstracao).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Entrar com Google" })).toBeDisabled();
  });

  it("leva ao Google a escolha de manter a sessão", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    entrarComGoogle.mockResolvedValue(false);
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "Entrar com Google" }));
    expect(entrarComGoogle).toHaveBeenLastCalledWith(null, true);

    await user.click(screen.getByRole("checkbox", { name: "Manter sessão ativa" }));
    await user.click(screen.getByRole("button", { name: "Entrar com Google" }));
    expect(entrarComGoogle).toHaveBeenLastCalledWith(null, false);
  });

  // Next 16 rejeita a action com o redirect enquanto a página já vai ao Google: não pode piscar erro
  it("shows no error while the action redirects to Google", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    entrarComGoogle.mockRejectedValue(
      Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;https://accounts.google.com/o;307;" }),
    );
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "Entrar com Google" }));
    await act(() => new Promise((r) => setTimeout(r, 0)));

    expect(screen.queryByText("Não foi possível entrar com o Google. Tente de novo em instantes.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar com Google" })).toBeDisabled();
  });

  it("leaves Entrando… when the page comes back from the bfcache", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "Entrar com Google" }));
    expect(screen.getByRole("button", { name: "Entrar com Google" })).toBeDisabled();
    act(() => {
      window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    });

    expect(screen.getByRole("button", { name: "Entrar com Google" })).toBeEnabled();
  });

  it("shows the failure when the action redirects back to the login (Auth.js error)", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    entrarComGoogle.mockRejectedValue(
      Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;/login?error=Configuration;307;" }),
    );
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "Entrar com Google" }));

    expect(await screen.findByText("Não foi possível entrar com o Google. Tente de novo em instantes.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar com Google" })).toBeEnabled();
  });

  it("still shows the failure when the action itself fails", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    entrarComGoogle.mockRejectedValue(new Error("Failed to fetch"));
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "Entrar com Google" }));

    expect(await screen.findByText("Não foi possível entrar com o Google. Tente de novo em instantes.")).toBeInTheDocument();
  });

  it("says Google is unavailable when the server has no Google provider", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    entrarComGoogle.mockResolvedValue(false);
    const user = userEvent.setup();
    render(<LoginPage />);

    await user.click(screen.getByRole("button", { name: "Entrar com Google" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "O login pelo Google está indisponível agora. Entre com e-mail e senha.",
    );
    expect(screen.getByRole("button", { name: "Entrar com Google" })).toBeEnabled();
  });

  it("shows why Google didn't open the session and clears it from the address", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    window.history.replaceState(null, "", "/login?google=email_com_senha");
    render(<LoginPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Este e-mail já tem conta com senha. Digite a senha para conectar o Google a ela e entrar.",
    );
    expect(window.location.search).toBe("");
    expect(document.getElementById("login-senha")).toHaveFocus();
  });

  it("com o e-mail do Google que espera o vínculo, a senha liga o Google e entra (backend #218)", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    emailParaLigarGoogle.mockResolvedValueOnce("ana@telhacerta.com.br");
    entrarLigandoGoogle.mockResolvedValueOnce({ ok: false, erro: "google_em_outra_conta" });
    window.history.replaceState(null, "", "/login?google=email_com_senha");
    render(<LoginPage />);

    await waitFor(() => expect(screen.getByLabelText("E-mail")).toHaveValue("ana@telhacerta.com.br"));
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Senha"), "ledgr2026");
    await user.click(screen.getByRole("button", { name: "Conectar o Google e entrar" }));

    await waitFor(() => expect(entrarLigandoGoogle).toHaveBeenCalledWith("ana@telhacerta.com.br", "ledgr2026", true));
    expect(abrirSessao).not.toHaveBeenCalled();
    expect(await screen.findByText(/Não deu para conectar este Google/)).toBeInTheDocument();
    // recusado o vínculo, o botão não promete mais conectar o Google
    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();

    // outro e-mail no campo é o login comum, sem ligar nada
    await user.clear(screen.getByLabelText("E-mail"));
    await user.type(screen.getByLabelText("E-mail"), "outra@telhacerta.com.br");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    await waitFor(() => expect(abrirSessao).toHaveBeenCalledWith("outra@telhacerta.com.br", "ledgr2026", true));
  });

  it.each(["google=email_com_senha", "error=AccessDenied"])("na volta do Google (?%s), a caixa fica como a pessoa deixou", async (volta) => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    manteveSessaoNaIdaAoGoogle.mockResolvedValueOnce(false);
    window.history.replaceState(null, "", `/login?${volta}`);
    render(<LoginPage />);
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Manter sessão ativa" })).not.toBeChecked());
  });

  it("se o vínculo falha por um erro do servidor, o botão volta a ser o Entrar comum", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    emailParaLigarGoogle.mockResolvedValueOnce("ana@telhacerta.com.br");
    entrarLigandoGoogle.mockResolvedValueOnce({ ok: false, erro: "falha_sessao" });
    window.history.replaceState(null, "", "/login?google=email_com_senha");
    render(<LoginPage />);

    await waitFor(() => expect(screen.getByLabelText("E-mail")).toHaveValue("ana@telhacerta.com.br"));
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Senha"), "ledgr2026");
    await user.click(screen.getByRole("button", { name: "Conectar o Google e entrar" }));

    expect(await screen.findByText(/Não foi possível abrir a sessão/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();
  });

  it("o Cancelar do Google (NextAuth, ?error=) recupera o voltar que esperou no cookie", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    voltarDaIdaAoGoogle.mockResolvedValueOnce("/autorizar-conexao?pedido=Ab_12");
    window.history.replaceState(null, "", "/login?error=AccessDenied");
    try {
      render(<LoginPage />);
      await waitFor(() => expect(window.location.search).toBe("?voltar=%2Fautorizar-conexao%3Fpedido%3DAb_12"));

      await preencherEEntrar("financeiro@telhacerta.com.br", "ledgr2026");
      await waitFor(() => expect(push).toHaveBeenCalledWith("/autorizar-conexao?pedido=Ab_12"));
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });

  it("apaga o motivo do Google mas guarda o voltar da conexão: entrar com a senha ainda volta ao pedido", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    window.history.replaceState(null, "", "/login?google=email_com_senha&voltar=%2Fautorizar-conexao%3Fpedido%3DAb_12");
    try {
      render(<LoginPage />);
      await screen.findByRole("alert");
      expect(window.location.search).toBe("?voltar=%2Fautorizar-conexao%3Fpedido%3DAb_12");

      await preencherEEntrar("financeiro@telhacerta.com.br", "ledgr2026");
      await waitFor(() => expect(push).toHaveBeenCalledWith("/autorizar-conexao?pedido=Ab_12"));
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });

  // a pessoa cancelou no Google, ou o NextAuth recusou a volta: ele manda ?error=
  it("shows a generic Google failure for an unknown reason or a NextAuth error", async () => {
    window.history.replaceState(null, "", "/login?error=AccessDenied");
    render(<LoginPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível entrar com o Google. Tente de novo em instantes.",
    );
  });

  it("o erro da volta do Google não leva o foco à saudação sorteada", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    window.history.replaceState(null, "", "/login?error=AccessDenied");
    render(<LoginPage />);

    await screen.findByRole("alert");
    expect(screen.getByRole("heading", { level: 1 })).not.toHaveAccessibleName(SAUDACOES[0]);
    expect(document.body).toHaveFocus();
  });

  it("shows a generic sign-in failure for a NextAuth error that is not Google's (A-05)", async () => {
    window.history.replaceState(null, "", "/login?error=Configuration");
    render(<LoginPage />);

    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("Não foi possível entrar agora. Tente de novo em instantes.");
    expect(alerta).not.toHaveTextContent("Google");
  });

  it("only keeps the session in this tab when 'Manter sessão ativa' is unchecked", async () => {
    const user = userEvent.setup();
    render(<LoginPage />);
    await user.click(screen.getByRole("checkbox", { name: "Manter sessão ativa" }));
    await preencherEEntrar("financeiro@telhacerta.com.br", "ledgr2026");

    await waitFor(() => expect(push).toHaveBeenCalledWith("/visao-geral"));
    expect(abrirSessao).toHaveBeenCalledWith("financeiro@telhacerta.com.br", "ledgr2026", false);
  });

  it("links to the signup without promising a number of steps", () => {
    render(<LoginPage />);
    expect(screen.getByRole("link", { name: "Criar conta" })).toHaveAttribute("href", "/cadastro");
  });

  describe("error messages", () => {
    it("points out both empty fields next to each one and does not try to sign in", async () => {
      render(<LoginPage />);
      await preencherEEntrar("", "");

      const email = screen.getByLabelText("E-mail");
      const senha = screen.getByLabelText("Senha");
      expect(email).toHaveAttribute("aria-invalid", "true");
      expect(email).toHaveAccessibleDescription("Informe seu e-mail.");
      expect(senha).toHaveAttribute("aria-invalid", "true");
      expect(senha).toHaveAccessibleDescription("Informe sua senha.");
      expect(screen.getAllByRole("alert")).toHaveLength(2);
      expect(abrirSessao).not.toHaveBeenCalled();
    });

    it("flags an incomplete e-mail on the e-mail field", async () => {
      render(<LoginPage />);
      await preencherEEntrar("financeiro@telhacerta", "ledgr2026");

      const email = screen.getByLabelText("E-mail");
      expect(email).toHaveAccessibleDescription("Confira o e-mail: parece incompleto.");
      expect(screen.getByLabelText("Senha")).not.toHaveAttribute("aria-invalid");
      expect(abrirSessao).not.toHaveBeenCalled();
      expect(push).not.toHaveBeenCalled();
    });

    // o backend responde igual para e-mail sem conta e senha errada, para não contar quais e-mails existem
    it("says only that e-mail or password don't match, on the password field", async () => {
      abrirSessao.mockResolvedValue({ ok: false, erro: "credenciais_invalidas" });
      render(<LoginPage />);
      await preencherEEntrar("financeiro@telhacerta.com.br", "errada");

      const senha = screen.getByLabelText("Senha");
      await waitFor(() => expect(senha).toHaveAccessibleDescription("E-mail ou senha incorretos. Confira e tente de novo."));
      expect(abrirSessao).toHaveBeenCalledWith("financeiro@telhacerta.com.br", "errada", true);
      expect(screen.getByLabelText("E-mail")).not.toHaveAttribute("aria-invalid");
      expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
      expect(push).not.toHaveBeenCalled();
    });

    it("asks to wait when the server limits the sign-ins", async () => {
      abrirSessao.mockResolvedValue({ ok: false, erro: "muitas_tentativas" });
      render(<LoginPage />);
      await preencherEEntrar("financeiro@telhacerta.com.br", "ledgr2026");

      await waitFor(() =>
        expect(screen.getByLabelText("Senha")).toHaveAccessibleDescription(
          "Acesso pausado por segurança. Tente de novo em alguns minutos.",
        ),
      );
    });

    it("pauses the form on the wrong password that reaches the limit", async () => {
      for (let tentativa = 1; tentativa < LIMITE_TENTATIVAS; tentativa++) registrarSenhaErrada();
      abrirSessao.mockResolvedValue({ ok: false, erro: "credenciais_invalidas" });
      render(<LoginPage />);
      await preencherEEntrar("financeiro@telhacerta.com.br", "errada");

      await waitFor(() =>
        expect(screen.getByLabelText("Senha")).toHaveAccessibleDescription(
          "Acesso pausado por segurança. Tente de novo em alguns minutos.",
        ),
      );
    });

    it("does not ask the server while the form is paused", async () => {
      for (let tentativa = 1; tentativa <= LIMITE_TENTATIVAS; tentativa++) registrarSenhaErrada();
      render(<LoginPage />);
      await preencherEEntrar("financeiro@telhacerta.com.br", "ledgr2026");

      await waitFor(() =>
        expect(screen.getByLabelText("Senha")).toHaveAccessibleDescription(
          "Acesso pausado por segurança. Tente de novo em alguns minutos.",
        ),
      );
      expect(abrirSessao).not.toHaveBeenCalled();
    });

    it("blames the environment, not the person, when the server can't open the session", async () => {
      abrirSessao.mockResolvedValue({ ok: false, erro: "falha_sessao" });
      render(<LoginPage />);
      await preencherEEntrar("financeiro@telhacerta.com.br", "ledgr2026");

      await waitFor(() => expect(screen.getByLabelText("Senha")).toHaveAccessibleDescription(FALHA_DE_SESSAO));
      expect(screen.getByLabelText("E-mail")).not.toHaveAttribute("aria-invalid");
    });

    it("recovers the form when the server can't be reached", async () => {
      abrirSessao.mockRejectedValue(new Error("Failed to fetch"));
      render(<LoginPage />);
      await preencherEEntrar("financeiro@telhacerta.com.br", "ledgr2026");

      await waitFor(() => expect(screen.getByLabelText("Senha")).toHaveAccessibleDescription(FALHA_DE_SESSAO));
      expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
    });

    it("clears a field's error as soon as the person types in it", async () => {
      render(<LoginPage />);
      const user = await preencherEEntrar("", "");

      await user.type(screen.getByLabelText("E-mail"), "f");
      expect(screen.getByLabelText("E-mail")).not.toHaveAttribute("aria-invalid");
      expect(screen.getByLabelText("Senha")).toHaveAttribute("aria-invalid", "true");
    });

    it("shakes the field again on every repeated error", async () => {
      render(<LoginPage />);
      const user = await preencherEEntrar("", "");
      // quem treme é o bloco do campo (input + rótulo flutuante), para o rótulo acompanhar
      const email = screen.getByLabelText("E-mail").closest(".campo-flutuante") as HTMLElement;
      const primeiroTremor = email.getAttribute("data-tremor");
      expect(primeiroTremor).toMatch(/^(a|b)$/);

      await user.click(screen.getByRole("button", { name: "Entrar" }));
      expect(email.getAttribute("data-tremor")).toMatch(/^(a|b)$/);
      expect(email.getAttribute("data-tremor")).not.toBe(primeiroTremor);
    });
  });

  it("starts signing in on submit and ignores a second submission while waiting for the server", async () => {
    const resposta = Promise.withResolvers<{ ok: true }>();
    abrirSessao.mockReturnValueOnce(resposta.promise);
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "financeiro@telhacerta.com.br" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "ledgr2026" } });
    const botao = screen.getByRole<HTMLButtonElement>("button", { name: "Entrar" });
    fireEvent.click(botao);

    expect(abrirSessao).toHaveBeenCalledWith("financeiro@telhacerta.com.br", "ledgr2026", true);
    expect(screen.getByRole("button", { name: "Entrando…" })).toBeDisabled();
    fireEvent.submit(botao.form!);
    expect(abrirSessao).toHaveBeenCalledOnce();
    expect(push).not.toHaveBeenCalled();

    await act(async () => resposta.resolve({ ok: true }));
    expect(push).toHaveBeenCalledWith("/visao-geral");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("volta ao consentimento do pedido de conexão que mandou entrar (#195), e só a ele", async () => {
    window.history.replaceState(null, "", "/login?voltar=%2Fautorizar-conexao%3Fpedido%3DAb_12");
    try {
      render(<LoginPage />);
      await preencherEEntrar("financeiro@telhacerta.com.br", "ledgr2026");
      await waitFor(() => expect(push).toHaveBeenCalledWith("/autorizar-conexao?pedido=Ab_12"));
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });

  it("volta à tela do link que a pessoa recebeu (#714)", async () => {
    const tela = "/e/3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20/fechamentos?mes=2026-09";
    window.history.replaceState(null, "", `/login?voltar=${encodeURIComponent(tela)}`);
    render(<LoginPage />);
    await preencherEEntrar("financeiro@telhacerta.com.br", "ledgr2026");
    await waitFor(() => expect(push).toHaveBeenCalledWith(tela));
  });

  it("quem estava no app e caiu no login lê que a sessão venceu; quem chegou por um link, ou saiu, não", () => {
    const venceu = () => screen.queryByRole("heading", { level: 1, name: "Sua sessão venceu. Entre de novo." });
    const daTela = "/login?voltar=%2Fe%2F3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20%2Fextratos";
    window.history.replaceState(null, "", daTela);
    const peloLink = render(<LoginPage />);
    expect(venceu()).not.toBeInTheDocument();
    peloLink.unmount();

    entrouNoApp();
    window.history.replaceState(null, "", "/login");
    const saiu = render(<LoginPage />);
    expect(venceu()).not.toBeInTheDocument();
    saiu.unmount();

    window.history.replaceState(null, "", daTela);
    render(<LoginPage />);
    expect(venceu()).toBeInTheDocument();
    expect(voltouAoLoginSemSair()).toBe(false);
  });

  it("a demonstração não vai à empresa do link, que não é da conta dela (#714)", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_DEMO_ABERTA", "1");
    window.history.replaceState(null, "", "/login?voltar=%2Fe%2F3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20%2Fextratos");
    render(<LoginPage />);
    fireEvent.click(screen.getByRole("button", { name: "Entrar com Google" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/visao-geral"));
  });

  it("um voltar para fora do site leva à visão geral", async () => {
    window.history.replaceState(null, "", "/login?voltar=https%3A%2F%2Foutro.site");
    try {
      render(<LoginPage />);
      await preencherEEntrar("financeiro@telhacerta.com.br", "ledgr2026");
      await waitFor(() => expect(push).toHaveBeenCalledWith("/visao-geral"));
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });

  it("forgets earlier wrong passwords after signing in", async () => {
    for (let tentativa = 1; tentativa < LIMITE_TENTATIVAS; tentativa++) registrarSenhaErrada();
    render(<LoginPage />);
    await preencherEEntrar("financeiro@telhacerta.com.br", "ledgr2026");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/visao-geral"));

    // se a contagem tivesse ficado, esta seria a senha errada que bloqueia
    expect(registrarSenhaErrada()).toBe(false);
  });

  it("shows the terms and privacy links in the footer instead of the trust notes", () => {
    render(<LoginPage />);
    expect(screen.getByRole("link", { name: "Termos de uso" })).toHaveAttribute("href", "/termos");
    expect(screen.getByRole("link", { name: "Política de privacidade" })).toHaveAttribute("href", "/privacidade");
    expect(screen.getByRole("link", { name: "Política de privacidade" })).toBeInTheDocument();
    expect(screen.queryByText(/Sem credencial bancária/)).not.toBeInTheDocument();
    expect(screen.queryByText(/não movimenta dinheiro/)).not.toBeInTheDocument();
  });

  it("links back to the marketing site", () => {
    render(<LoginPage />);
    expect(screen.getByRole("link", { name: "← Voltar ao site" })).toHaveAttribute("href", "/");
  });
});
