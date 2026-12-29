import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";
import { AvisoDeAcesso } from "./aviso-de-acesso";

const router = { refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("./conta", () => ({ usePapel: () => "analista" }));
const contaDaSessao = vi.hoisted(() => vi.fn());
vi.mock("@/app/(auth)/acoes", () => ({ contaDaSessao }));

const fim = "2026-12-22T02:59:59Z";
const hora = 3_600_000;

const sol = (expira?: string) => ({ id: "a", nome: "Sol", razaoSocial: "Sol Ltda", cnpj: "", acessoExpiraEm: expira });
/** O que o servidor diz da conta; sem nada, o mesmo que a tela já sabe. */
const conta = (mudanca = {}) => ({ papel: "analista", acessoPorEmpresa: true, acessoRestrito: true, empresas: [sol(fim)], ...mudanca });

async function voltarAAba() {
  await act(async () => { fireEvent.focus(window); });
}

function aviso(expira?: string, habilitado = true) {
  const ativa = sol(expira);
  return (
    <ProvedorDaEmpresa ativa={ativa} empresas={[ativa]} acessoPorEmpresa={habilitado} restrito={habilitado}>
      <AvisoDeAcesso />
    </ProvedorDaEmpresa>
  );
}

beforeEach(() => {
  router.refresh.mockClear();
  contaDaSessao.mockReset().mockResolvedValue(conta());
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(fim) - 49 * hora);
});

afterEach(() => {
  vi.useRealTimers();
});

it("mostra o dia de São Paulo nas últimas 48h e relê a conta no instante do corte", () => {
  render(aviso(fim));
  expect(screen.queryByRole("status")).toBeNull();
  act(() => { vi.advanceTimersByTime(hora); });
  expect(screen.getByRole("status")).toHaveTextContent("21/12/2026");
  act(() => { vi.advanceTimersByTime(48 * hora - 1); });
  expect(router.refresh).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(1); });
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

it("cancela o vencimento antigo ao passar a sem prazo e ainda verifica revogação ao voltar à aba", async () => {
  const { rerender, unmount } = render(aviso(fim));
  rerender(aviso());
  act(() => { vi.advanceTimersByTime(50 * hora); });
  expect(screen.queryByRole("status")).toBeNull();
  expect(router.refresh).not.toHaveBeenCalled();
  contaDaSessao.mockResolvedValue(conta({ empresas: [] }));
  await voltarAAba();
  expect(router.refresh).toHaveBeenCalledTimes(1);
  unmount();
  await voltarAAba();
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

// reler a tela perde a rolagem e, com o detalhe aberto sobre um filtro ou sem internet, a página inteira (#714)
it("ao voltar à aba com o mesmo acesso, não relê a tela", async () => {
  render(aviso(fim));
  await voltarAAba();
  expect(contaDaSessao).toHaveBeenCalledTimes(1);
  expect(router.refresh).not.toHaveBeenCalled();
});

it.each([
  ["o prazo", { empresas: [sol("2026-12-31T02:59:59Z")] }],
  ["a lista de empresas", { empresas: [sol(fim), { ...sol(), id: "b" }] }],
  ["a restrição", { acessoRestrito: false }],
  ["o papel", { papel: "gestor" }],
])("ao voltar à aba, relê a tela se %s mudou", async (_, mudanca) => {
  contaDaSessao.mockResolvedValue(conta(mudanca));
  render(aviso(fim));
  await voltarAAba();
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

it("sem resposta sobre a conta, deixa a tela como está e pergunta de novo na próxima volta", async () => {
  render(aviso(fim));
  contaDaSessao.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await voltarAAba();
  contaDaSessao.mockResolvedValueOnce(conta({ empresas: [], indisponivel: true }));
  await voltarAAba();
  expect(router.refresh).not.toHaveBeenCalled();
  contaDaSessao.mockResolvedValueOnce(conta({ empresas: [] }));
  await voltarAAba();
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

it("não atualiza por foco ou vencimento com a flag desligada", async () => {
  render(aviso(fim, false));
  await voltarAAba();
  expect(contaDaSessao).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(50 * hora); });
  expect(screen.queryByRole("status")).toBeNull();
  expect(router.refresh).not.toHaveBeenCalled();
});
