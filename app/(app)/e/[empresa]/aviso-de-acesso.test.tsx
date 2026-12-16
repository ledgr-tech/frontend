import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";
import { AvisoDeAcesso } from "./aviso-de-acesso";

const router = { refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("./conta", () => ({ usePapel: () => "analista" }));

const fim = "2026-12-22T02:59:59Z";
const hora = 3_600_000;

function aviso(expira?: string, habilitado = true) {
  const ativa = { id: "a", nome: "Sol", razaoSocial: "Sol Ltda", cnpj: "", acessoExpiraEm: expira };
  return (
    <ProvedorDaEmpresa ativa={ativa} empresas={[ativa]} acessoPorEmpresa={habilitado} restrito={habilitado}>
      <AvisoDeAcesso />
    </ProvedorDaEmpresa>
  );
}

beforeEach(() => {
  router.refresh.mockClear();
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

it("cancela o vencimento antigo ao passar a sem prazo e ainda verifica revogação ao voltar à aba", () => {
  const { rerender, unmount } = render(aviso(fim));
  rerender(aviso());
  act(() => { vi.advanceTimersByTime(50 * hora); });
  expect(screen.queryByRole("status")).toBeNull();
  expect(router.refresh).not.toHaveBeenCalled();
  fireEvent.focus(window);
  expect(router.refresh).toHaveBeenCalledTimes(1);
  unmount();
  fireEvent.focus(window);
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

it("não atualiza por foco ou vencimento com a flag desligada", () => {
  render(aviso(fim, false));
  fireEvent.focus(window);
  act(() => { vi.advanceTimersByTime(50 * hora); });
  expect(screen.queryByRole("status")).toBeNull();
  expect(router.refresh).not.toHaveBeenCalled();
});
