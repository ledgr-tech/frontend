import { StrictMode, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AceitarConvite } from "../aceitar-convite/formulario";
import ConfirmarEmailPage from "../confirmar-email/page";
import RedefinirSenhaPage from "../redefinir-senha/page";

// as três telas que recebem o token de um link de e-mail (`#token=`), com as Server Actions no lugar do backend
const acoes = vi.hoisted(() => ({
  aceitarConvite: vi.fn(),
  aceitarConviteComGoogle: vi.fn(),
  confirmarEmail: vi.fn(),
  consultarConvite: vi.fn(),
  redefinirSenha: vi.fn(),
  sairParaAceitarConvite: vi.fn(),
}));
vi.mock("../acoes", () => acoes);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const SEM_GOOGLE = { ligado: false, erro: null };

type Tela = {
  caminho: string;
  tela: ReactElement;
  /** Leva a tela até a chamada que manda o token, e devolve o token mandado. */
  tokenMandado: () => Promise<unknown>;
  semToken: string;
};

const TELAS: Tela[] = [
  {
    caminho: "/redefinir-senha",
    tela: <RedefinirSenhaPage />,
    tokenMandado: async () => {
      const user = userEvent.setup();
      await user.type(await screen.findByLabelText("Senha nova"), "s3nha-nova-forte");
      await user.type(screen.getByLabelText("Repita a senha nova"), "s3nha-nova-forte");
      await user.click(screen.getByRole("button", { name: "Salvar senha nova" }));
      return acoes.redefinirSenha.mock.calls[0]?.[0];
    },
    semToken: "Abra de novo o link do e-mail.",
  },
  {
    caminho: "/confirmar-email",
    tela: <ConfirmarEmailPage />,
    tokenMandado: async () => {
      await userEvent.setup().click(await screen.findByRole("button", { name: "Confirmar e-mail novo" }));
      return acoes.confirmarEmail.mock.calls[0]?.[0];
    },
    semToken: "Abra de novo o link do e-mail.",
  },
  {
    caminho: "/aceitar-convite",
    tela: <AceitarConvite conectadoComo={null} google={SEM_GOOGLE} />,
    tokenMandado: async () => {
      await screen.findByRole("heading", { name: "Entrar na Padaria Ltda" });
      return acoes.consultarConvite.mock.calls[0]?.[0];
    },
    semToken: "Abra de novo o link do e-mail.",
  },
];

function abrirLink(endereco: string) {
  window.history.replaceState(null, "", endereco);
}

const enderecoAtual = () => window.location.pathname + window.location.search + window.location.hash;

beforeEach(() => {
  vi.clearAllMocks();
  acoes.redefinirSenha.mockResolvedValue({ ok: true });
  acoes.confirmarEmail.mockResolvedValue({ ok: true, email: "ana@nova.com.br" });
  acoes.consultarConvite.mockResolvedValue({
    ok: true,
    convite: { email: "ana@x.com", razaoSocial: "Padaria Ltda", valeAte: "23/10/2026" },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  abrirLink("/");
});

describe.each(TELAS)("o token do link de e-mail em $caminho", ({ caminho, tela, tokenMandado, semToken }) => {
  it("lê só o token, decodificado, e tira o fragmento inteiro sem perder a query nem criar histórico", async () => {
    abrirLink(`${caminho}?origem=email#outro=1&token=ab%2Bc.d-e_f`);
    const entradas = window.history.length;
    render(tela);

    await waitFor(() => expect(enderecoAtual()).toBe(`${caminho}?origem=email`));
    expect(window.history.length).toBe(entradas);
    expect(await tokenMandado()).toBe("ab+c.d-e_f");
  });

  it("no StrictMode, a segunda passada do efeito não perde o token que já saiu do endereço", async () => {
    abrirLink(`${caminho}#token=tok`);
    render(<StrictMode>{tela}</StrictMode>);

    expect(await tokenMandado()).toBe("tok");
    await waitFor(() => expect(enderecoAtual()).toBe(caminho));
  });

  it.each(["#token=", "#outra-coisa", "?token=na-query"])("com %s não há token: nada é chamado e o fragmento sai", async (resto) => {
    abrirLink(caminho + resto);
    render(tela);

    expect(await screen.findByRole("heading", { name: semToken })).toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe(""));
    for (const acao of Object.values(acoes)) expect(acao).not.toHaveBeenCalled();
  });

  it("não escreve o token no console nem no armazenamento do navegador", async () => {
    const consoles = (["log", "info", "warn", "error", "debug"] as const).map((nivel) =>
      vi.spyOn(console, nivel).mockImplementation(() => {}),
    );
    abrirLink(`${caminho}#token=segredo-do-link`);
    render(tela);
    await tokenMandado();

    expect(JSON.stringify(consoles.map((espiao) => espiao.mock.calls))).not.toContain("segredo-do-link");
    expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie])).not.toContain("segredo-do-link");
  });
});

it("na volta do Google com recusa, o convite não lê o fragmento nem mexe no endereço", async () => {
  abrirLink("/aceitar-convite?google=email_diferente#token=tok");
  render(<AceitarConvite conectadoComo={null} google={{ ligado: true, erro: "email_diferente" }} />);

  expect(await screen.findByRole("heading", { name: "O convite não foi aceito." })).toBeInTheDocument();
  expect(enderecoAtual()).toBe("/aceitar-convite?google=email_diferente#token=tok");
  expect(acoes.consultarConvite).not.toHaveBeenCalled();
});
