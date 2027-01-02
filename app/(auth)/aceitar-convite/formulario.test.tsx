import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AceitarConvite } from "./formulario";

// as Server Actions são a fronteira com o backend (/convites/*, backend #69)
const consultarConvite = vi.fn();
const aceitarConvite = vi.fn();
const sairParaAceitarConvite = vi.fn();
const aceitarConviteComGoogle = vi.fn();
vi.mock("../acoes", () => ({
  consultarConvite: (...args: unknown[]) => consultarConvite(...args),
  aceitarConvite: (...args: unknown[]) => aceitarConvite(...args),
  sairParaAceitarConvite: (...args: unknown[]) => sairParaAceitarConvite(...args),
  aceitarConviteComGoogle: (...args: unknown[]) => aceitarConviteComGoogle(...args),
}));

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

const CONVITE = { email: "ana@x.com", razaoSocial: "Padaria Ltda", valeAte: "23/10/2026" };
const SEM_GOOGLE = { ligado: false, erro: null };
const INVALIDO = "Este convite expirou ou já foi usado. Peça um novo a quem convidou.";

function abrirLink(caminho: string) {
  window.history.replaceState(null, "", caminho);
}

async function preencher(nome: string, senha: string, confirmacao = senha) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("Seu nome"), nome);
  await user.type(screen.getByLabelText("Senha"), senha);
  await user.type(screen.getByLabelText("Repita a senha"), confirmacao);
  await user.click(screen.getByRole("button", { name: "Criar conta e entrar" }));
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
  consultarConvite.mockResolvedValue({ ok: true, convite: CONVITE });
  aceitarConvite.mockResolvedValue({ ok: true, entrou: true });
  sairParaAceitarConvite.mockResolvedValue(undefined);
  // a action sai redirecionando para o Google: no navegador, a promessa não volta
  aceitarConviteComGoogle.mockReturnValue(new Promise(() => {}));
  abrirLink("/aceitar-convite#token=tok");
});

afterEach(() => {
  vi.unstubAllGlobals();
  abrirLink("/");
});

describe("AceitarConvite", () => {
  it("lê o token, apaga o fragmento e mostra o convite", async () => {
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    expect(await screen.findByRole("heading", { name: "Entrar na Padaria Ltda" })).toBeInTheDocument();
    expect(screen.getByText("ana@x.com")).toBeInTheDocument();
    expect(screen.getByText("O convite vale até 23/10/2026")).toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe(""));
    expect(window.location.pathname).toBe("/aceitar-convite");
    expect(consultarConvite).toHaveBeenCalledWith("tok");
  });

  // recarregar a página cai aqui: o token já saiu do endereço, e o convite pode continuar valendo
  it("sem token manda abrir de novo o link do e-mail, sem dizer que o convite expirou", async () => {
    abrirLink("/aceitar-convite");
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    expect(await screen.findByRole("heading", { name: "Abra de novo o link do e-mail." })).toBeInTheDocument();
    expect(screen.getByText(/o endereço desta página não guarda o código do convite/)).toBeInTheDocument();
    expect(screen.queryByText(INVALIDO)).not.toBeInTheDocument();
    expect(document.querySelector('img[src*="mascote-relogio"]')).toBeNull();
    expect(screen.getByRole("link", { name: "Ir para o login" })).toHaveAttribute("href", "/login");
    expect(screen.queryByLabelText("Senha")).not.toBeInTheDocument();
    expect(consultarConvite).not.toHaveBeenCalled();
  });

  // o roteador do Next só vê a troca de endereço depois do próprio efeito, que roda por último na montagem; antes
  // disso ele guardaria o endereço com o código e o traria de volta em "Sair e continuar", que mexe nos cookies
  it("só apaga o código do endereço com a página já montada", async () => {
    const replaceState = vi.spyOn(window.history, "replaceState");
    render(<AceitarConvite conectadoComo="bia@y.com" google={SEM_GOOGLE} />);
    expect(replaceState).not.toHaveBeenCalled();

    await waitFor(() => expect(window.location.hash).toBe(""));
    replaceState.mockRestore();
  });

  it("o link colado na mesma aba, que só troca o fragmento, abre a página de novo", async () => {
    abrirLink("/aceitar-convite");
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);
    await screen.findByRole("heading", { name: "Abra de novo o link do e-mail." });

    const reload = vi.fn();
    vi.stubGlobal("location", { hash: "#token=tok", reload });
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(reload).toHaveBeenCalledOnce();
  });

  it("convite inválido não mostra formulário", async () => {
    consultarConvite.mockResolvedValue({ ok: false, erro: "convite_invalido" });
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    expect(await screen.findByText(INVALIDO)).toBeInTheDocument();
    expect(screen.queryByLabelText("Senha")).not.toBeInTheDocument();
    expect(document.querySelector('img[src*="mascote-relogio"]')).not.toBeNull();
  });

  it("um novo render depois de apagar o fragmento não perde o convite", async () => {
    const { rerender } = render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);
    expect(await screen.findByLabelText("Senha")).toBeInTheDocument();

    rerender(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    expect(screen.getByLabelText("Senha")).toBeInTheDocument();
    expect(consultarConvite).toHaveBeenCalledTimes(1);
  });

  it("valida a senha como o cadastro antes de aceitar", async () => {
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    await preencher("Ana", "curta");

    expect(await screen.findByText("A senha precisa ter pelo menos 8 caracteres.")).toBeInTheDocument();
    expect(aceitarConvite).not.toHaveBeenCalled();
  });

  it("diz a regra da senha antes do envio e marca quando ela é atendida, como no cadastro", async () => {
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);
    const senha = await screen.findByLabelText("Senha");
    expect(senha).toHaveAccessibleDescription("Pelo menos 8 caracteres");

    await userEvent.setup().type(senha, "12345678");
    expect(senha).toHaveAccessibleDescription("Pelo menos 8 caracteres (atendido)");
  });

  it.each([
    ["o nome que falta", " ", "senha-boa-1", "senha-boa-1", "Seu nome"],
    ["a senha curta", "Ana", "curta", "curta", "Senha"],
    ["a repetição que não bate", "Ana", "senha-boa-1", "outra-senha-1", "Repita a senha"],
  ])("leva o foco ao campo com erro: %s", async (_caso, nome, senha, confirmacao, campo) => {
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);
    await preencher(nome, senha, confirmacao);
    expect(screen.getByLabelText(campo)).toHaveFocus();
  });

  it.each([
    ["nome_invalido", "Seu nome"],
    ["senha_invalida", "Senha"],
  ])("leva o foco ao campo que o backend recusou (%s), com ele ligado de novo", async (erro, campo) => {
    aceitarConvite.mockResolvedValue({ ok: false, erro });
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);
    await preencher("Ana", "senha-boa-1");
    await waitFor(() => expect(screen.getByLabelText(campo)).toHaveFocus());
  });

  it("pede o nome", async () => {
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText("Senha"), "senha-boa-1");
    await user.type(screen.getByLabelText("Repita a senha"), "senha-boa-1");
    await user.click(screen.getByRole("button", { name: "Criar conta e entrar" }));

    expect(await screen.findByText("Informe seu nome.")).toBeInTheDocument();
    expect(aceitarConvite).not.toHaveBeenCalled();
  });

  it("aceita e vai para a Visão geral", async () => {
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    await preencher(" Ana ", "senha-boa-1");

    // replace: o Voltar não pode trazer de volta um convite já aceito, sem o código no endereço
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/visao-geral"));
    expect(aceitarConvite).toHaveBeenCalledWith("tok", "ana@x.com", "Ana", "senha-boa-1");
  });

  it("conta criada sem a sessão aberta vai para o login", async () => {
    aceitarConvite.mockResolvedValue({ ok: true, entrou: false });
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    await preencher("Ana", "senha-boa-1");

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });

  it("e-mail já cadastrado manda para o login", async () => {
    aceitarConvite.mockResolvedValue({ ok: false, erro: "email_cadastrado" });
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    await preencher("Ana", "senha-boa-1");

    expect(await screen.findByText("Este e-mail já tem conta no Ledgr. Entre com ela.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/login");
  });

  it("convite que venceu no caminho vira a tela de convite inválido", async () => {
    aceitarConvite.mockResolvedValue({ ok: false, erro: "convite_invalido" });
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    await preencher("Ana", "senha-boa-1");

    expect(await screen.findByText(INVALIDO)).toBeInTheDocument();
  });

  it("com a conta de quem convidou inativa (backend #156), diz isso nas duas portas do aceite", async () => {
    const INATIVA = "A conta que enviou este convite está inativa e não recebe pessoas novas agora. Fale com quem convidou.";
    aceitarConvite.mockResolvedValue({ ok: false, erro: "conta_inativa" });
    const { unmount } = render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    await preencher("Ana", "senha-boa-1");
    expect(await screen.findByText(INATIVA)).toBeInTheDocument();
    unmount();

    abrirLink("/aceitar-convite?google=conta_inativa");
    render(<AceitarConvite conectadoComo={null} google={{ ligado: true, erro: "conta_inativa" }} />);
    expect(await screen.findByText(INATIVA)).toBeInTheDocument();
    // a conta inativa não é convite vencido: sem o relógio
    expect(document.querySelector('img[src*="mascote-relogio"]')).toBeNull();
  });

  it("sem resposta da action ao abrir, manda abrir o link de novo", async () => {
    consultarConvite.mockRejectedValue(new Error("Failed to fetch"));
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    expect(await screen.findByText("Não foi possível abrir o convite agora. Abra de novo o link do e-mail.")).toBeInTheDocument();
  });

  it("sem resposta da action ao aceitar, manda abrir o link de novo (recarregar perde o token)", async () => {
    aceitarConvite.mockRejectedValue(new Error("Failed to fetch"));
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    await preencher("Ana", "senha-boa-1");

    expect(
      await screen.findByText(
        "Não foi possível agora. Tente de novo em instantes. Se não der, abra de novo o link do e-mail e preencha outra vez.",
      ),
    ).toBeInTheDocument();
  });

  it("sem resposta da action do Google, não diz que o Google está desligado", async () => {
    aceitarConviteComGoogle.mockRejectedValue(new Error("Failed to fetch"));
    const user = userEvent.setup();
    render(<AceitarConvite conectadoComo={null} google={{ ligado: true, erro: null }} />);

    await user.click(await screen.findByRole("button", { name: "Aceitar com Google" }));

    expect(
      await screen.findByText("Não foi possível agora. Tente de novo em instantes. Se não der, abra de novo o link do e-mail."),
    ).toBeInTheDocument();
  });

  it("indo ao Google (a action rejeita com o redirect do Next), não mostra erro", async () => {
    aceitarConviteComGoogle.mockRejectedValue(
      Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;https://accounts.google.com/o;307;" }),
    );
    const user = userEvent.setup();
    render(<AceitarConvite conectadoComo={null} google={{ ligado: true, erro: null }} />);

    await user.click(await screen.findByRole("button", { name: "Aceitar com Google" }));
    await act(() => new Promise((r) => setTimeout(r, 0)));

    expect(screen.queryByText(/Tente de novo em instantes/)).not.toBeInTheDocument();
    expect(screen.queryByText(/indisponível/)).not.toBeInTheDocument();
  });

  it("o falha do backend não manda abrir o link de novo", async () => {
    aceitarConvite.mockResolvedValue({ ok: false, erro: "falha" });
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    await preencher("Ana", "senha-boa-1");

    expect(await screen.findByText("Não foi possível agora. Tente de novo em instantes.")).toBeInTheDocument();
  });

  it("muitas tentativas pede para esperar", async () => {
    aceitarConvite.mockResolvedValue({ ok: false, erro: "muitas_tentativas" });
    render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);

    await preencher("Ana", "senha-boa-1");

    expect(await screen.findByText("Muitas tentativas seguidas. Espere um minuto e tente de novo.")).toBeInTheDocument();
  });

  // #592: a volta do Google com recusa não traz o convite (o cookie sai na volta); tentar de novo é pelo link do e-mail
  it("com email_diferente, diz o motivo e manda abrir o link do e-mail, sem formulário nem Google", async () => {
    abrirLink("/aceitar-convite?google=email_diferente");
    render(<AceitarConvite conectadoComo={null} google={{ ligado: true, erro: "email_diferente" }} />);

    expect(await screen.findByRole("heading", { name: "O convite não foi aceito." })).toBeInTheDocument();
    expect(
      screen.getByText("Entre no Google com o e-mail que recebeu o convite. Abra de novo o link do e-mail para tentar outra vez."),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Senha")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aceitar com Google" })).not.toBeInTheDocument();
    expect(consultarConvite).not.toHaveBeenCalled();
  });

  it("com convite_invalido, é o convite indisponível de sempre", async () => {
    render(<AceitarConvite conectadoComo={null} google={{ ligado: true, erro: "convite_invalido" }} />);

    expect(await screen.findByText(INVALIDO)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Convite indisponível." })).toBeInTheDocument();
  });

  it("com email_cadastrado, manda entrar pelo login", async () => {
    render(<AceitarConvite conectadoComo={null} google={{ ligado: true, erro: "email_cadastrado" }} />);

    expect(await screen.findByText("Este e-mail já tem conta no Ledgr. Entre com ela.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir para o login" })).toHaveAttribute("href", "/login");
  });

  it("com google_de_outra_conta, oferece senha ou outro Google pelo link do e-mail", async () => {
    render(<AceitarConvite conectadoComo={null} google={{ ligado: true, erro: "google_de_outra_conta" }} />);

    expect(
      await screen.findByText(
        "Este Google já entra no Ledgr por outra conta. Abra de novo o link do e-mail e aceite com senha ou com outro Google.",
      ),
    ).toBeInTheDocument();
  });

  it("muitas tentativas no Google usa o texto do login pelo Google e manda abrir o link de novo", async () => {
    render(<AceitarConvite conectadoComo={null} google={{ ligado: true, erro: "muitas_tentativas" }} />);

    expect(
      await screen.findByText(
        "Muitas tentativas seguidas agora. Espere um minuto e tente de novo. Para isso, abra de novo o link do e-mail.",
      ),
    ).toBeInTheDocument();
  });

  it("o botão do Google só aparece ligado", async () => {
    const { unmount } = render(<AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />);
    expect(await screen.findByLabelText("Senha")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aceitar com Google" })).not.toBeInTheDocument();
    expect(screen.queryByText("ou")).not.toBeInTheDocument();
    unmount();

    abrirLink("/aceitar-convite#token=tok");
    render(<AceitarConvite conectadoComo={null} google={{ ligado: true, erro: null }} />);
    expect(await screen.findByRole("button", { name: "Aceitar com Google" })).toBeInTheDocument();
    expect(screen.getByText("ou")).toBeInTheDocument();
  });

  it("Aceitar com Google manda o token guardado", async () => {
    const user = userEvent.setup();
    render(<AceitarConvite conectadoComo={null} google={{ ligado: true, erro: null }} />);

    await user.click(await screen.findByRole("button", { name: "Aceitar com Google" }));

    expect(aceitarConviteComGoogle).toHaveBeenCalledWith("tok");
  });

  it("conectado em outra conta pede para sair primeiro, e Sair e continuar volta ao convite", async () => {
    const user = userEvent.setup();
    render(<AceitarConvite conectadoComo="bia@y.com" google={SEM_GOOGLE} />);

    expect(
      await screen.findByText("Você está conectado como bia@y.com. Para aceitar este convite, saia primeiro."),
    ).toBeInTheDocument();
    expect(consultarConvite).not.toHaveBeenCalled();
    await waitFor(() => expect(window.location.hash).toBe(""));

    await user.click(screen.getByRole("button", { name: "Sair e continuar" }));

    expect(await screen.findByLabelText("Senha")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    expect(sairParaAceitarConvite).toHaveBeenCalledTimes(1);
    expect(consultarConvite).toHaveBeenCalledWith("tok");
  });
});
