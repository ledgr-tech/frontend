import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FormularioCadastro } from "./formulario";

const recebido = vi.fn();
vi.mock("../_compartilhado/mascote-no-cartao", () => ({
  MascoteNoCartao: (props: Record<string, unknown>) => {
    recebido(props);
    return <div data-testid="mascote" data-reacao={String(props.reacao)} data-letras={String(props.letras)} />;
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
const cadastrar = vi.fn();
const verificarCadastro = vi.fn();
vi.mock("../acoes", () => ({
  cadastrar: (...argumentos: unknown[]) => cadastrar(...argumentos),
  verificarCadastro: (...argumentos: unknown[]) => verificarCadastro(...argumentos),
}));

const LIVRES = { ok: true, emailDisponivel: true, cnpjDisponivel: true, cnpjSituacao: "nao_verificado" };
const mascote = () => screen.getByTestId("mascote");
const reacao = () => mascote().dataset.reacao;
const campo = (rotulo: string) => screen.getByLabelText(rotulo);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.clearAllMocks();
});
afterEach(() => vi.useRealTimers());

function abrir() {
  render(<FormularioCadastro />);
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}
type Usuario = ReturnType<typeof abrir>;
const continuar = (user: Usuario) => user.click(screen.getByRole("button", { name: "Continuar" }));
async function acesso(user: Usuario) {
  await user.type(campo("Seu nome"), "Ana");
  await user.type(campo("E-mail"), "ana@exemplo.com.br");
  await user.type(campo("Senha"), "conciliar2026");
}
async function empresa(user: Usuario) {
  await user.type(campo("Razão social"), "Telha Certa");
  await user.type(campo("CNPJ"), "12345678000195");
  await user.type(campo("Cidade"), "Campinas");
  await user.selectOptions(campo("Estado"), "SP");
}

describe("o mascote do cadastro", () => {
  it("acompanha o texto, tapa os olhos na senha e nunca recebe nada dela", async () => {
    const user = abrir();
    expect(reacao()).toBe("apoiar");
    expect(recebido).toHaveBeenLastCalledWith(expect.objectContaining({ surpresa: true }));
    await user.type(campo("Seu nome"), "Ana");
    expect(mascote()).toHaveAttribute("data-letras", "3");
    recebido.mockClear();
    await user.type(campo("Senha"), "conciliar2026");
    expect(reacao()).toBe("tapar");
    await user.click(screen.getByRole("button", { name: "Mostrar senha" }));
    expect(reacao()).toBe("espiar");
    expect(new Set(recebido.mock.calls.map(([props]) => JSON.stringify(props)))).toEqual(
      new Set(['{"surpresa":true,"reacao":"tapar","letras":null}', '{"surpresa":true,"reacao":"espiar","letras":null}']),
    );
  });

  it("consola no erro e para quando a pessoa corrige", async () => {
    const user = abrir();
    await user.type(campo("E-mail"), "ana@exemplo.com.br");
    await user.type(campo("Senha"), "conciliar2026");
    await continuar(user);
    expect(reacao()).toBe("consolar");
    await user.type(campo("Seu nome"), "A");
    expect(reacao()).toBe("apoiar");
  });

  it("é o mesmo do começo ao fim: joinha ao passar, espera na conferência e comemora a conta criada", async () => {
    const user = abrir();
    const desenho = mascote();
    await acesso(user);
    // a senha à mostra não acompanha a pessoa para a etapa seguinte
    await user.click(screen.getByRole("button", { name: "Mostrar senha" }));
    await continuar(user);
    expect(reacao()).toBe("entrou");
    act(() => vi.advanceTimersByTime(1500));
    expect(reacao()).toBe("apoiar");

    let responder!: (resultado: unknown) => void;
    verificarCadastro.mockReturnValue(new Promise((ok) => (responder = ok)));
    await empresa(user);
    await continuar(user);
    expect(reacao()).toBe("esperar");
    await act(async () => responder(LIVRES));
    expect(reacao()).toBe("entrou");

    cadastrar.mockResolvedValue({ ok: true, entrou: true });
    await user.type(campo("Sistema de gestão"), "Omie");
    expect(reacao()).toBe("apoiar");
    await user.click(screen.getByRole("button", { name: "Concluir cadastro" }));
    expect(reacao()).toBe("esperar");
    await act(async () => vi.advanceTimersByTime(700));
    expect(reacao()).toBe("entrou");
    expect(mascote()).toBe(desenho);
  });
});
