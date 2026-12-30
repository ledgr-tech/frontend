import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CadastroPage from "./page";
import { FormularioCadastro } from "./formulario";
import { PASSOS } from "./passos";
import type { ResultadoVerificacao } from "../acoes";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

// o fim do cadastro é uma Server Action (POST /register e já entra); aqui ela só
// devolve o que o servidor decidiu
const cadastrar = vi.fn();
// quem voltou do Google sem conta termina pelo POST /register/google
const cadastrarComGoogle = vi.fn();
const entrarComGoogle = vi.fn();
// ao sair do passo da empresa, e-mail e CNPJ são conferidos antes (POST /register/verificar)
const verificarCadastro = vi.fn();
vi.mock("../acoes", () => ({
  cadastrar: (...args: unknown[]) => cadastrar(...args),
  cadastrarComGoogle: (...args: unknown[]) => cadastrarComGoogle(...args),
  entrarComGoogle: (...args: unknown[]) => entrarComGoogle(...args),
  verificarCadastro: (...args: unknown[]) => verificarCadastro(...args),
}));

const LIVRES: Extract<ResultadoVerificacao, { ok: true }> = {
  ok: true,
  emailDisponivel: true,
  cnpjDisponivel: true,
  cnpjSituacao: "nao_verificado",
  razaoSocialReceita: null,
  cidadeReceita: null,
  ufReceita: null,
};

type Usuario = ReturnType<typeof userEvent.setup>;

async function preencher(user: Usuario, valores: Record<string, string>) {
  for (const [rotulo, valor] of Object.entries(valores)) {
    const campo = screen.getByLabelText(rotulo);
    // o Estado é uma lista: escolhe, em vez de digitar
    if (campo instanceof HTMLSelectElement) await user.selectOptions(campo, valor);
    else await user.type(campo, valor);
  }
}

async function continuar(user: Usuario) {
  await user.click(screen.getByRole("button", { name: "Continuar" }));
}

const ACESSO = { "Seu nome": "Ana Souza", "E-mail": "financeiro@telhacerta.com.br", Senha: "conciliar2026" };
const EMPRESA = { "Razão social": "Telha Certa Ltda", CNPJ: "12.345.678/0001-95", Cidade: "Campinas", Estado: "SP" };
const SO_A_EMPRESA = { "Razão social": "Telha Certa Ltda", CNPJ: "12.345.678/0001-95" };

function titulo() {
  return screen.getByRole("heading", { level: 1 });
}

describe("CadastroPage", () => {
  beforeEach(() => {
    push.mockClear();
    cadastrar.mockReset();
    cadastrar.mockResolvedValue({ ok: true, entrou: true });
    verificarCadastro.mockReset();
    verificarCadastro.mockResolvedValue(LIVRES);
    cadastrarComGoogle.mockReset();
    cadastrarComGoogle.mockResolvedValue({ ok: true, entrou: true });
    entrarComGoogle.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("starts on the access step with name, e-mail and password", () => {
    render(<CadastroPage />);
    expect(titulo()).toHaveTextContent(PASSOS[0].titulo);
    expect(screen.getByLabelText("Seu nome")).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Senha")).toHaveAttribute("type", "password");
    // o mínimo da senha aparece antes do erro, logo abaixo do campo
    expect(screen.getByLabelText("Senha")).toHaveAccessibleDescription("Pelo menos 8 caracteres");
    expect(screen.getByRole("button", { name: "Mostrar senha" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Etapas do cadastro" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Voltar" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/login");
    expect(screen.queryByRole("button", { name: "Continuar com o Google" })).not.toBeInTheDocument();
  });

  it("offers Google at the start only when Google sign-in is on, and reuses the existing flow", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    entrarComGoogle.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    render(<CadastroPage />);
    await user.click(screen.getByRole("button", { name: "Continuar com o Google" }));
    expect(entrarComGoogle).toHaveBeenCalledTimes(1);
    expect(cadastrar).not.toHaveBeenCalled();
    const continuar = screen.getByRole("button", { name: "Continuar" });
    const google = screen.getByRole("button", { name: "Continuar com o Google" });
    expect(continuar).toBeDisabled();
    expect(google).toBeDisabled();
    act(() => {
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    expect(continuar).toBeEnabled();
    expect(google).toBeEnabled();
  });

  it("libera o cadastro por senha quando o Google falha e limpa o aviso ao avançar", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    entrarComGoogle.mockRejectedValueOnce(new Error("rede"));
    const user = userEvent.setup();
    render(<CadastroPage />);
    await user.click(screen.getByRole("button", { name: "Continuar com o Google" }));
    const erro = /Não foi possível entrar com o Google/;
    expect(await screen.findByText(erro)).toBeInTheDocument();
    await preencher(user, ACESSO);
    await continuar(user);
    await user.click(await screen.findByRole("button", { name: "Voltar" }));
    expect(screen.queryByText(erro)).not.toBeInTheDocument();
  });

  it("does not offer Google on the company step after the password access", async () => {
    vi.stubEnv("NEXT_PUBLIC_LEDGR_GOOGLE", "1");
    const user = userEvent.setup();
    render(<CadastroPage />);
    await preencher(user, ACESSO);
    await continuar(user);
    expect(await screen.findByLabelText("Razão social")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continuar com o Google" })).not.toBeInTheDocument();
  });

  it("types the step title, with the underline following it and then returning to its resting width", () => {
    vi.useFakeTimers();
    try {
      render(<CadastroPage />);
      const h1 = titulo();
      const linha = screen.getByTestId("linha-titulo");
      expect(h1).toHaveAttribute("data-digitando", "true");
      expect(h1).toHaveAccessibleName(PASSOS[0].titulo);

      // dois passos: o timer de volta do traço só é agendado depois que o React processa o fim da digitação
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(h1).toHaveAttribute("data-digitando", "false");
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

  it("points out empty and invalid access fields next to each one and stays on the step", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);

    await preencher(user, { "E-mail": "financeiro@", Senha: "curta" });
    await continuar(user);

    expect(screen.getByLabelText("Seu nome")).toHaveAccessibleDescription("Informe seu nome.");
    expect(screen.getByLabelText("E-mail")).toHaveAccessibleDescription("Confira o e-mail: parece incompleto.");
    expect(screen.getByLabelText("Senha")).toHaveAccessibleDescription("A senha precisa ter pelo menos 8 caracteres.");
    expect(titulo()).toHaveTextContent(PASSOS[0].titulo);
  });

  it("walks through the company and management-system steps, without the bank step", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);

    await preencher(user, ACESSO);
    await continuar(user);
    expect(titulo()).toHaveTextContent("Vamos cadastrar a empresa.");
    expect(screen.getByText("Passo 2 de 3")).toBeInTheDocument();
    expect(screen.getByText(PASSOS[1].dicaTitulo ?? "")).toBeInTheDocument();

    await preencher(user, EMPRESA);
    await continuar(user);
    expect(titulo()).toHaveTextContent("E o sistema de gestão?");
    expect(screen.getByText("Passo 3 de 3")).toBeInTheDocument();
    expect(screen.queryByText("Qual banco você vai conciliar?")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Conta corrente")).not.toBeInTheDocument();
    expect(
      screen.getByText(/o CSV exportado dele também funciona\./),
    ).toBeInTheDocument();
    // só o sistema: o e-mail de contato é o do acesso
    expect(screen.getAllByRole("textbox")).toEqual([screen.getByLabelText("Sistema de gestão")]);
    expect(screen.getByLabelText("Sistema de gestão")).toHaveAttribute("placeholder", "Omie, Bling, Tiny, outro…");
    expect(screen.getByRole("button", { name: "Concluir cadastro" })).toBeInTheDocument();
  });

  it("requires the fields of each step before moving on", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);

    await preencher(user, ACESSO);
    await continuar(user);
    await continuar(user);

    expect(titulo()).toHaveTextContent("Vamos cadastrar a empresa.");
    expect(screen.getByLabelText("Razão social")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("CNPJ")).toHaveAttribute("aria-invalid", "true");
  });

  it("marks the password requirement as met while typing", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);
    const requisito = screen.getByTestId("requisito-senha");
    expect(requisito).toHaveAttribute("data-atendido", "false");

    await user.type(screen.getByLabelText("Senha"), "conciliar");
    expect(requisito).toHaveAttribute("data-atendido", "true");
    expect(screen.getByLabelText("Senha")).toHaveAccessibleDescription("Pelo menos 8 caracteres (atendido)");
  });

  it("toggles the password visibility with the mascot eye, as in the login", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);
    const olho = () => screen.getByRole("button", { name: /(Mostrar|Ocultar) senha/ }).querySelector("svg");
    expect(olho()).toHaveAttribute("data-estado", "fechado");

    await user.click(screen.getByRole("button", { name: "Mostrar senha" }));
    expect(screen.getByLabelText("Senha")).toHaveAttribute("type", "text");
    expect(olho()).toHaveAttribute("data-estado", "aberto");

    await user.click(screen.getByRole("button", { name: "Ocultar senha" }));
    expect(screen.getByLabelText("Senha")).toHaveAttribute("type", "password");
    expect(olho()).toHaveAttribute("data-estado", "fechado");
  });

  it("asks for consent to the terms and privacy policy on the access step only", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);
    const consentimento = screen.getByText(/Ao continuar, você aceita os/);
    // em outra aba: abrir os termos no meio do cadastro não pode apagar o que foi digitado
    expect(within(consentimento).getByRole("link", { name: "Termos" })).toHaveAttribute("href", "/termos");
    expect(within(consentimento).getByRole("link", { name: "Termos" })).toHaveAttribute("target", "_blank");
    expect(within(consentimento).getByRole("link", { name: "Política de privacidade" })).toHaveAttribute(
      "href",
      "/privacidade",
    );
    expect(within(consentimento).getByRole("link", { name: "Política de privacidade" })).toBeInTheDocument();

    await preencher(user, ACESSO);
    await continuar(user);
    expect(screen.queryByText(/Ao continuar, você aceita os/)).not.toBeInTheDocument();
  });

  it("formats the CNPJ while typing and checks that it has 14 characters", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);

    await preencher(user, ACESSO);
    await continuar(user);
    await preencher(user, { "Razão social": "Telha Certa Ltda", CNPJ: "123456780001", Cidade: "Campinas", Estado: "SP" });
    expect(screen.getByLabelText("CNPJ")).toHaveValue("12.345.678/0001");
    await continuar(user);
    expect(screen.getByLabelText("CNPJ")).toHaveAccessibleDescription("O CNPJ tem 14 caracteres. Confira o número.");

    await user.type(screen.getByLabelText("CNPJ"), "95");
    expect(screen.getByLabelText("CNPJ")).toHaveValue("12.345.678/0001-95");
    await continuar(user);
    expect(titulo()).toHaveTextContent("E o sistema de gestão?");
  });

  // o mesmo cálculo do backend: sem ele, o CNPJ errado só aparecia depois dos três passos
  it("checks the CNPJ check digits on the company step", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);

    await preencher(user, ACESSO);
    await continuar(user);
    await preencher(user, { "Razão social": "Telha Certa Ltda", CNPJ: "12.345.678/0001-90" });
    await continuar(user);
    expect(screen.getByLabelText("CNPJ")).toHaveAccessibleDescription("Os dígitos do CNPJ não conferem. Confira o número.");
    expect(titulo()).toHaveTextContent(PASSOS[1].titulo);

    await user.clear(screen.getByLabelText("CNPJ"));
    await user.type(screen.getByLabelText("CNPJ"), "00000000000000");
    await continuar(user);
    expect(screen.getByLabelText("CNPJ")).toHaveAccessibleDescription("Os dígitos do CNPJ não conferem. Confira o número.");
  });

  it("accepts the alphanumeric CNPJ, with letters in upper case", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);

    await preencher(user, ACESSO);
    await continuar(user);
    await preencher(user, { "Razão social": "Telha Certa Ltda", CNPJ: "12abc34501de35", Cidade: "Campinas", Estado: "SP" });
    expect(screen.getByLabelText("CNPJ")).toHaveValue("12.ABC.345/01DE-35");
    expect(screen.getByLabelText("CNPJ")).not.toHaveAttribute("inputmode", "numeric");
    await continuar(user);
    expect(titulo()).toHaveTextContent("E o sistema de gestão?");
  });

  it("goes back to the previous step keeping what was typed", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);

    await preencher(user, ACESSO);
    await continuar(user);
    await user.click(screen.getByRole("button", { name: "Voltar" }));

    expect(titulo()).toHaveTextContent(PASSOS[0].titulo);
    expect(screen.getByLabelText("Seu nome")).toHaveValue("Ana Souza");
    expect(screen.getByLabelText("E-mail")).toHaveValue("financeiro@telhacerta.com.br");
  });

  async function concluirCadastro(user: Usuario) {
    await preencher(user, ACESSO);
    await continuar(user);
    await preencher(user, EMPRESA);
    await continuar(user);
    await user.type(screen.getByLabelText("Sistema de gestão"), "Cigam");
    await user.click(screen.getByRole("button", { name: "Concluir cadastro" }));
  }

  it("swaps the form for a status panel while the account is being created", async () => {
    cadastrar.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    render(<CadastroPage />);

    await concluirCadastro(user);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Criando sua conta…");
    expect(status).toHaveTextContent("Cadastrando a empresa Telha Certa Ltda e o seu acesso.");
    expect(titulo()).toHaveTextContent("Criando sua conta…");
    await waitFor(() => expect(titulo()).toHaveFocus());
    expect(screen.queryByRole("button", { name: "Concluir cadastro" })).not.toBeInTheDocument();
  });

  it("says the account was created while it opens the first conciliation", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);

    await concluirCadastro(user);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/visao-geral"));
    expect(screen.getByRole("status")).toHaveTextContent("Conta criada.");
    expect(screen.getByRole("status")).toHaveTextContent("Abrindo sua primeira conciliação…");
  });

  it("says the account was created when it sends to the login", async () => {
    cadastrar.mockResolvedValue({ ok: true, entrou: false });
    const user = userEvent.setup();
    render(<CadastroPage />);

    await concluirCadastro(user);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
    expect(screen.getByRole("status")).toHaveTextContent("Conta criada.");
    expect(screen.getByRole("status")).toHaveTextContent("Agora é só entrar com o seu e-mail e a senha.");
  });

  it("creates the account only once when the last step is sent twice", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);
    await preencher(user, ACESSO);
    await continuar(user);
    await preencher(user, EMPRESA);
    await continuar(user);
    await user.type(screen.getByLabelText("Sistema de gestão"), "Cigam");

    await user.keyboard("{Enter}{Enter}");

    await waitFor(() => expect(push).toHaveBeenCalledWith("/visao-geral"));
    expect(cadastrar).toHaveBeenCalledTimes(1);
  });

  it("creates the account with the typed data and opens the statement upload", async () => {
    const user = userEvent.setup();
    render(<CadastroPage />);

    await concluirCadastro(user);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/visao-geral"));
    // o sistema de gestão o backend ainda não guarda: não sai do navegador
    expect(cadastrar).toHaveBeenCalledWith({
      nome: "Ana Souza",
      email: "financeiro@telhacerta.com.br",
      senha: "conciliar2026",
      razaoSocial: "Telha Certa Ltda",
      cnpj: "12.345.678/0001-95",
      cidade: "Campinas",
      uf: "SP",
    });
  });

  it("sends to the login when the account was created but the session didn't open", async () => {
    cadastrar.mockResolvedValue({ ok: true, entrou: false });
    const user = userEvent.setup();
    render(<CadastroPage />);

    await concluirCadastro(user);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
  });

  it("goes back to the access step when the e-mail already has an account", async () => {
    cadastrar.mockResolvedValue({ ok: false, erro: "email_cadastrado" });
    const user = userEvent.setup();
    render(<CadastroPage />);

    await concluirCadastro(user);

    const email = await screen.findByLabelText("E-mail");
    expect(email).toHaveAccessibleDescription("Já existe conta com este e-mail. Entre pela tela de login.");
    // o foco muda num efeito depois que o passo aparece: numa máquina lenta (o CI), o campo surge antes dele
    await waitFor(() => expect(email).toHaveFocus());
    expect(titulo()).toHaveTextContent(PASSOS[0].titulo);
    expect(push).not.toHaveBeenCalled();
  });

  it("goes back to the company step when the CNPJ already has an account", async () => {
    cadastrar.mockResolvedValue({ ok: false, erro: "cnpj_cadastrado" });
    const user = userEvent.setup();
    render(<CadastroPage />);

    await concluirCadastro(user);

    const cnpj = await screen.findByLabelText("CNPJ");
    expect(cnpj).toHaveAccessibleDescription("Esta empresa já tem cadastro no Ledgr.");
    await waitFor(() => expect(cnpj).toHaveFocus());
    expect(screen.getByLabelText("Razão social")).toHaveValue("Telha Certa Ltda");
  });

  // backend #119: o /register confere na Receita de novo e devolve o 422 no CNPJ
  it("goes back to the CNPJ when the Receita refuses it at the end", async () => {
    cadastrar.mockResolvedValue({ ok: false, erro: "cnpj_inativo" });
    const user = userEvent.setup();
    render(<CadastroPage />);

    await concluirCadastro(user);

    const cnpj = await screen.findByLabelText("CNPJ");
    expect(cnpj).toHaveAccessibleDescription("CNPJ não está ativo na Receita Federal.");
    await waitFor(() => expect(cnpj).toHaveFocus());
  });

  it("points out every field the server refused, starting from the earliest step", async () => {
    cadastrar.mockResolvedValue({ ok: false, erro: "invalido", campos: ["razaoSocial", "email"] });
    const user = userEvent.setup();
    render(<CadastroPage />);

    await concluirCadastro(user);

    const email = await screen.findByLabelText("E-mail");
    expect(email).toHaveAccessibleDescription("Confira o e-mail: o formato não foi aceito.");
    await continuar(user);
    expect(screen.getByLabelText("Razão social")).toHaveAccessibleDescription("Confira a razão social.");
  });

  it("asks to wait, on the last step, when the server limits the signups", async () => {
    cadastrar.mockResolvedValue({ ok: false, erro: "muitas_tentativas" });
    const user = userEvent.setup();
    render(<CadastroPage />);

    await concluirCadastro(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Muitos cadastros seguidos agora. Espere um minuto e tente de novo.",
    );
    expect(screen.getByRole("button", { name: "Concluir cadastro" })).toBeEnabled();
    expect(push).not.toHaveBeenCalled();
  });

  it("keeps the backend's failure text without asking for a reload", async () => {
    cadastrar.mockResolvedValue({ ok: false, erro: "falha" });
    const user = userEvent.setup();
    render(<CadastroPage />);

    await concluirCadastro(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(/^Não foi possível concluir o cadastro\. Tente de novo em instantes\.$/);
  });

  it("recovers the form when the server can't be reached", async () => {
    cadastrar.mockRejectedValue(new Error("Failed to fetch"));
    const user = userEvent.setup();
    render(<CadastroPage />);

    await concluirCadastro(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível concluir o cadastro. Tente de novo em instantes. Se não der, recarregue a página e preencha de novo.",
    );
    expect(screen.getByRole("button", { name: "Concluir cadastro" })).toBeEnabled();
    // o formulário foi recriado: o foco volta ao botão, e não ao <body> (num efeito: waitFor, como os vizinhos)
    await waitFor(() => expect(screen.getByRole("button", { name: "Concluir cadastro" })).toHaveFocus());
  });

  // A rota recebe os dois juntos: a conferência acontece ao sair do passo da empresa, o primeiro em
  // que o CNPJ existe, e não só no fim do cadastro (#78).
  describe("checking e-mail and CNPJ before the last step", () => {
    async function ateAEmpresa(user: Usuario) {
      await preencher(user, ACESSO);
      await continuar(user);
      await preencher(user, EMPRESA);
      await continuar(user);
    }

    it("checks both when leaving the company step and moves on when they are free", async () => {
      const user = userEvent.setup();
      render(<CadastroPage />);

      await preencher(user, ACESSO);
      await continuar(user);
      // o passo de acesso não confere: o CNPJ ainda não existe
      expect(verificarCadastro).not.toHaveBeenCalled();
      await preencher(user, EMPRESA);
      await continuar(user);

      expect(verificarCadastro).toHaveBeenCalledWith({
        email: "financeiro@telhacerta.com.br",
        cnpj: "12.345.678/0001-95",
      });
      expect(await screen.findByLabelText("Sistema de gestão")).toBeInTheDocument();
      expect(cadastrar).not.toHaveBeenCalled();
    });

    it("says it is checking and holds both buttons while the answer doesn't come", async () => {
      verificarCadastro.mockReturnValue(new Promise(() => {}));
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);

      expect(screen.getByRole("button", { name: "Conferindo…" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Voltar" })).toBeDisabled();
      expect(screen.getByLabelText("CNPJ")).toBeInTheDocument();
    });

    it("editar o CNPJ durante a conferência descarta o resultado antigo e confere o novo sozinho", async () => {
      let resolver!: (valor: typeof LIVRES) => void;
      let resolverNova!: (valor: typeof LIVRES) => void;
      verificarCadastro
        .mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }))
        .mockReturnValueOnce(new Promise((resolve) => { resolverNova = resolve; }));
      const user = userEvent.setup();
      render(<CadastroPage />);

      await preencher(user, ACESSO);
      await continuar(user);
      await preencher(user, EMPRESA);
      await continuar(user);

      const cnpj = screen.getByLabelText("CNPJ");
      await user.clear(cnpj);
      await user.type(cnpj, "11.444.777/0001-61");
      await act(async () => {
        resolver({ ...LIVRES, cnpjDisponivel: false });
      });

      expect(cnpj).not.toHaveAccessibleDescription("Esta empresa já tem cadastro no Ledgr.");
      expect(verificarCadastro).toHaveBeenCalledTimes(2);
      expect(verificarCadastro).toHaveBeenLastCalledWith({ email: ACESSO["E-mail"], cnpj: "11.444.777/0001-61" });
      expect(screen.getByRole("button", { name: "Conferindo…" })).toBeDisabled();
      await act(async () => resolverNova(LIVRES));
      expect(await screen.findByLabelText("Sistema de gestão")).toBeInTheDocument();
    });

    it("não confere nem avança com o CNPJ que ficou inválido durante a espera", async () => {
      let resolver!: (valor: typeof LIVRES) => void;
      verificarCadastro.mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }));
      const user = userEvent.setup();
      render(<CadastroPage />);
      await ateAEmpresa(user);

      const cnpj = screen.getByLabelText("CNPJ");
      await user.clear(cnpj);
      await user.type(cnpj, "123");
      await act(async () => resolver(LIVRES));

      expect(cnpj).toHaveAccessibleDescription("O CNPJ tem 14 caracteres. Confira o número.");
      expect(verificarCadastro).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("button", { name: "Continuar" })).toBeEnabled();
      expect(screen.queryByLabelText("Sistema de gestão")).not.toBeInTheDocument();
    });

    it.each([
      { digitada: "Telha Certa Comércio Ltda", receita: "TELHA CERTA COMÉRCIO LTDA", oferece: false },
      { digitada: "Outro nome Ltda", receita: "TELHA CERTA LTDA", oferece: true },
    ])("compara a Receita com a razão social editada durante a conferência ($oferece)", async ({ digitada, receita, oferece }) => {
      let resolver!: (valor: typeof LIVRES) => void;
      verificarCadastro.mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }));
      const user = userEvent.setup();
      render(<CadastroPage />);
      await ateAEmpresa(user);

      const razao = screen.getByLabelText("Razão social");
      await user.clear(razao);
      await user.type(razao, digitada);
      await act(async () => resolver({ ...LIVRES, cnpjSituacao: "ativa", razaoSocialReceita: receita }));

      if (oferece) {
        expect(screen.getByRole("button", { name: `Usar a razão social da Receita: ${receita}` })).toBeVisible();
        expect(razao).toHaveValue(digitada);
      } else {
        expect(await screen.findByLabelText("Sistema de gestão")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Usar a razão social da Receita/ })).not.toBeInTheDocument();
      }
      expect(verificarCadastro).toHaveBeenCalledTimes(1);
    });

    it("goes back to the access step when the e-mail already has an account", async () => {
      verificarCadastro.mockResolvedValue({ ...LIVRES, emailDisponivel: false });
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);

      const email = await screen.findByLabelText("E-mail");
      expect(email).toHaveAccessibleDescription("Já existe conta com este e-mail. Entre pela tela de login.");
      await waitFor(() => expect(email).toHaveFocus());
      expect(titulo()).toHaveTextContent(PASSOS[0].titulo);
    });

    it("stays on the company step, on the CNPJ, when the company already has an account", async () => {
      verificarCadastro.mockResolvedValue({ ...LIVRES, cnpjDisponivel: false });
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);

      const cnpj = screen.getByLabelText("CNPJ");
      await waitFor(() => expect(cnpj).toHaveAccessibleDescription("Esta empresa já tem cadastro no Ledgr."));
      expect(cnpj).toHaveFocus();
      expect(titulo()).toHaveTextContent("Vamos cadastrar a empresa.");
    });

    it("points out the e-mail first and keeps the CNPJ warning for its step when both are taken", async () => {
      verificarCadastro.mockResolvedValue({ ok: true, emailDisponivel: false, cnpjDisponivel: false });
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);
      await user.clear(await screen.findByLabelText("E-mail"));
      await user.type(screen.getByLabelText("E-mail"), "ana@telhacerta.com.br");
      await continuar(user);

      expect(screen.getByLabelText("CNPJ")).toHaveAccessibleDescription("Esta empresa já tem cadastro no Ledgr.");
    });

    it("blocks the CNPJ the Receita doesn't know", async () => {
      verificarCadastro.mockResolvedValue({ ...LIVRES, cnpjSituacao: "nao_encontrado" });
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);

      const cnpj = screen.getByLabelText("CNPJ");
      await waitFor(() => expect(cnpj).toHaveAccessibleDescription("CNPJ não encontrado na Receita Federal."));
      expect(cnpj).toHaveFocus();

      // continuar de novo com o mesmo CNPJ confere outra vez e segue bloqueado
      await continuar(user);
      await waitFor(() => expect(verificarCadastro).toHaveBeenCalledTimes(2));
      expect(screen.queryByLabelText("Sistema de gestão")).not.toBeInTheDocument();
    });

    it("blocks the CNPJ that is not active in the Receita", async () => {
      verificarCadastro.mockResolvedValue({ ...LIVRES, cnpjSituacao: "inativa", razaoSocialReceita: "TELHA CERTA LTDA" });
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);

      const cnpj = screen.getByLabelText("CNPJ");
      await waitFor(() => expect(cnpj).toHaveAccessibleDescription("CNPJ não está ativo na Receita Federal."));
      expect(screen.queryByRole("button", { name: /Usar a razão social/ })).not.toBeInTheDocument();
    });

    it("offers the Receita's company name without replacing it, once", async () => {
      verificarCadastro.mockResolvedValue({
        ...LIVRES,
        cnpjSituacao: "ativa",
        razaoSocialReceita: "TELHA CERTA COMERCIO DE TELHAS LTDA",
      });
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);

      const sugestao = await screen.findByRole("button", {
        name: "Usar a razão social da Receita: TELHA CERTA COMERCIO DE TELHAS LTDA",
      });
      await waitFor(() => expect(sugestao).toHaveFocus());
      expect(screen.getByLabelText("Razão social")).toHaveValue("Telha Certa Ltda");

      // seguir com a razão digitada vale, sem conferir de novo
      await continuar(user);
      expect(await screen.findByLabelText("Sistema de gestão")).toBeInTheDocument();
      expect(verificarCadastro).toHaveBeenCalledTimes(1);
    });

    it("fills the company name when the suggestion is accepted", async () => {
      verificarCadastro.mockResolvedValue({
        ...LIVRES,
        cnpjSituacao: "ativa",
        razaoSocialReceita: "TELHA CERTA COMERCIO DE TELHAS LTDA",
      });
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);
      await user.click(await screen.findByRole("button", { name: /Usar a razão social da Receita/ }));

      const razao = screen.getByLabelText("Razão social");
      expect(razao).toHaveValue("TELHA CERTA COMERCIO DE TELHAS LTDA");
      expect(razao).toHaveFocus();
      expect(screen.queryByRole("button", { name: /Usar a razão social/ })).not.toBeInTheDocument();
    });

    it("doesn't offer the Receita's name when only case and punctuation differ", async () => {
      verificarCadastro.mockResolvedValue({ ...LIVRES, cnpjSituacao: "ativa", razaoSocialReceita: "TELHA CERTA LTDA." });
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);

      expect(await screen.findByLabelText("Sistema de gestão")).toBeInTheDocument();
    });

    // a consulta desligada, a BrasilAPI fora ou um backend de antes do #119: nada muda
    it("moves on with no warning when the Receita wasn't checked", async () => {
      verificarCadastro.mockResolvedValue({ ok: true, emailDisponivel: true, cnpjDisponivel: true });
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);

      expect(await screen.findByLabelText("Sistema de gestão")).toBeInTheDocument();
    });

    it("points out the field the server refused", async () => {
      verificarCadastro.mockResolvedValue({ ok: false, erro: "invalido", campos: ["email"] });
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);

      expect(await screen.findByLabelText("E-mail")).toHaveAccessibleDescription(
        "Confira o e-mail: o formato não foi aceito.",
      );
    });

    // a conferência é um adianto: o /register confere tudo de novo no fim
    it("moves on when the check can't answer", async () => {
      verificarCadastro.mockResolvedValue({ ok: false, erro: "indisponivel" });
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);

      expect(await screen.findByLabelText("Sistema de gestão")).toBeInTheDocument();
    });

    // backend #184: cidade e estado são obrigatórios na tela, mas só depois da conferência, que pode trazê-los
    describe("city and state", () => {
      async function ateAEmpresaSemLocal(user: Usuario) {
        await preencher(user, ACESSO);
        await continuar(user);
        await preencher(user, SO_A_EMPRESA);
        await continuar(user);
      }

      it("shows the state as a labelled list of the 27 states, after the CNPJ", async () => {
        const user = userEvent.setup();
        render(<CadastroPage />);
        await preencher(user, ACESSO);
        await continuar(user);

        const estado = screen.getByRole("combobox", { name: "Estado" });
        expect(within(estado).getAllByRole("option")).toHaveLength(28);
        expect(screen.getByLabelText("Cidade")).toHaveAttribute("autocomplete", "address-level2");
      });

      // a região de aviso já existe antes do texto: leitor de tela não anuncia a que acaba de aparecer
      it("keeps the notice region in the accessibility tree before it has anything to say", async () => {
        const user = userEvent.setup();
        render(<CadastroPage />);
        await preencher(user, ACESSO);
        await continuar(user);
        expect(screen.getByRole("status")).toBeEmptyDOMElement();
      });

      it("fills both from the CNPJ and stops once to let the person check them", async () => {
        verificarCadastro.mockResolvedValue({ ...LIVRES, cnpjSituacao: "ativa", cidadeReceita: "SÃO PAULO", ufReceita: "SP" });
        const user = userEvent.setup();
        render(<CadastroPage />);

        await ateAEmpresaSemLocal(user);

        expect(await screen.findByText("Preenchemos a cidade e o estado pelo CNPJ. Confira e continue.")).toBeInTheDocument();
        expect(screen.getByLabelText("Cidade")).toHaveValue("SÃO PAULO");
        expect(screen.getByLabelText("Estado")).toHaveValue("SP");
        expect(titulo()).toHaveTextContent("Vamos cadastrar a empresa.");

        await continuar(user);
        expect(await screen.findByLabelText("Sistema de gestão")).toBeInTheDocument();
      });

      it("never replaces what the person typed", async () => {
        verificarCadastro.mockResolvedValue({ ...LIVRES, cnpjSituacao: "ativa", cidadeReceita: "SÃO PAULO", ufReceita: "SP" });
        const user = userEvent.setup();
        render(<CadastroPage />);

        await ateAEmpresa(user);

        expect(await screen.findByLabelText("Sistema de gestão")).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Voltar" }));
        expect(screen.getByLabelText("Cidade")).toHaveValue("Campinas");
      });

      it("asks for both when the check can't answer", async () => {
        verificarCadastro.mockResolvedValue({ ok: false, erro: "indisponivel" });
        const user = userEvent.setup();
        render(<CadastroPage />);

        await ateAEmpresaSemLocal(user);

        expect(await screen.findByLabelText("Cidade")).toHaveAccessibleDescription("Informe a cidade.");
        expect(screen.getByLabelText("Estado")).toHaveAccessibleDescription("Escolha o estado.");
        expect(screen.getByLabelText("Cidade")).toHaveFocus();
        expect(titulo()).toHaveTextContent("Vamos cadastrar a empresa.");
      });

      it("still asks for the city after the company-name suggestion, when it was erased", async () => {
        verificarCadastro.mockResolvedValue({
          ...LIVRES,
          cnpjSituacao: "ativa",
          razaoSocialReceita: "TELHA CERTA COMERCIO DE TELHAS LTDA",
        });
        const user = userEvent.setup();
        render(<CadastroPage />);

        await ateAEmpresa(user);
        await screen.findByRole("button", { name: /Usar a razão social da Receita/ });
        await user.clear(screen.getByLabelText("Cidade"));
        await continuar(user);

        expect(screen.getByLabelText("Cidade")).toHaveAccessibleDescription("Informe a cidade.");
        expect(verificarCadastro).toHaveBeenCalledTimes(1);
        expect(titulo()).toHaveTextContent("Vamos cadastrar a empresa.");
      });

      it("refuses a one-letter city before checking", async () => {
        const user = userEvent.setup();
        render(<CadastroPage />);
        await preencher(user, ACESSO);
        await continuar(user);
        await preencher(user, { ...SO_A_EMPRESA, Cidade: "X" });
        await continuar(user);

        expect(screen.getByLabelText("Cidade")).toHaveAccessibleDescription("A cidade deve ter de 2 a 80 caracteres.");
        expect(verificarCadastro).not.toHaveBeenCalled();
      });

      it("points out the state or the city the server refused, with the screen's own text", async () => {
        cadastrar.mockResolvedValue({ ok: false, erro: "invalido", campos: ["uf"] });
        const user = userEvent.setup();
        render(<CadastroPage />);

        await concluirCadastro(user);

        const estado = await screen.findByLabelText("Estado");
        expect(estado).toHaveAccessibleDescription("Escolha um estado da lista.");
        await waitFor(() => expect(estado).toHaveFocus());

        cadastrar.mockResolvedValue({ ok: false, erro: "invalido", campos: ["cidade"] });
        await continuar(user);
        await user.type(await screen.findByLabelText("Sistema de gestão"), "{selectall}Omie");
        await user.click(screen.getByRole("button", { name: "Concluir cadastro" }));
        const cidade = await screen.findByLabelText("Cidade");
        await waitFor(() => expect(cidade).toHaveAccessibleDescription("A cidade deve ter de 2 a 80 caracteres."));
        await waitFor(() => expect(cidade).toHaveFocus());
      });
    });

    it("moves on when the action itself fails", async () => {
      verificarCadastro.mockRejectedValue(new Error("Failed to fetch"));
      const user = userEvent.setup();
      render(<CadastroPage />);

      await ateAEmpresa(user);

      expect(await screen.findByLabelText("Sistema de gestão")).toBeInTheDocument();
    });
  });

  // backend #73: quem volta do Google sem conta não cria acesso; o e-mail e o nome vêm da conta Google
  describe("finishing a Google sign-up", () => {
    const GOOGLE = { email: "ana@gmail.com", nome: "Ana Souza" };

    async function ateOFim(user: Usuario) {
      await preencher(user, EMPRESA);
      await continuar(user);
      await user.type(await screen.findByLabelText("Sistema de gestão"), "Omie");
      await user.click(screen.getByRole("button", { name: "Concluir cadastro" }));
    }

    it("starts on the company step, with the Google name to confirm and no password", () => {
      render(<FormularioCadastro google={GOOGLE} />);
      expect(titulo()).toHaveTextContent("Vamos cadastrar a empresa.");
      expect(screen.getByLabelText("Seu nome")).toHaveValue("Ana Souza");
      expect(screen.queryByLabelText("Senha")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("E-mail")).not.toBeInTheDocument();
      expect(within(screen.getByRole("list", { name: "Etapas do cadastro" })).getAllByRole("listitem")).toHaveLength(2);
    });

    it("checks the Google e-mail with the CNPJ and finishes through the Google sign-up", async () => {
      const user = userEvent.setup();
      render(<FormularioCadastro google={GOOGLE} />);

      await ateOFim(user);

      expect(verificarCadastro).toHaveBeenCalledWith({ email: "ana@gmail.com", cnpj: "12.345.678/0001-95" });
      expect(await screen.findByText(/Criando sua conta/)).toBeInTheDocument();
      await waitFor(() =>
        expect(cadastrarComGoogle).toHaveBeenCalledWith({
          nome: "Ana Souza",
          razaoSocial: "Telha Certa Ltda",
          cnpj: "12.345.678/0001-95",
          cidade: "Campinas",
          uf: "SP",
        }, "ana@gmail.com"),
      );
      expect(cadastrar).not.toHaveBeenCalled();
      await waitFor(() => expect(push).toHaveBeenCalledWith("/visao-geral"));
    });

    it("shows a taken e-mail as a general error, since the field isn't on screen", async () => {
      cadastrarComGoogle.mockResolvedValue({ ok: false, erro: "email_cadastrado" });
      const user = userEvent.setup();
      render(<FormularioCadastro google={GOOGLE} />);

      await ateOFim(user);

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Já existe conta com este e-mail. Entre pela tela de login.",
      );
    });

    it("offers Google again when its confirmation expired", async () => {
      cadastrarComGoogle.mockResolvedValue({ ok: false, erro: "google_expirado" });
      entrarComGoogle.mockRejectedValueOnce(new Error("rede"));
      const user = userEvent.setup();
      render(<FormularioCadastro google={GOOGLE} />);

      await ateOFim(user);

      expect(await screen.findByRole("alert")).toHaveTextContent("A confirmação do Google venceu.");
      await user.click(screen.getByRole("button", { name: "Entrar com o Google de novo" }));
      expect(entrarComGoogle).toHaveBeenCalledTimes(1);
      expect(await screen.findByText("Não foi possível entrar com o Google. Tente de novo em instantes.")).toBeInTheDocument();
    });
  });
});
