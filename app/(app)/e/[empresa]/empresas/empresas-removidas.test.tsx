import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EmpresaCliente } from "@/lib/adaptadores";
import { CONTA_INATIVA_SO_LEITURA, ProvedorDaConta } from "../conta";
import { ConfirmarRemocao, EmpresasRemovidas } from "./empresas-removidas";
import type { EmpresaRemovida } from "./remocao-acoes";

const removerEmpresa = vi.fn();
const carregarEmpresasRemovidas = vi.fn();
const restaurarEmpresa = vi.fn();

vi.mock("./remocao-acoes", () => ({
  removerEmpresa: (...args: unknown[]) => removerEmpresa(...args),
  carregarEmpresasRemovidas: (...args: unknown[]) => carregarEmpresasRemovidas(...args),
  restaurarEmpresa: (...args: unknown[]) => restaurarEmpresa(...args),
}));

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/e/x/empresas",
}));

const EMPRESA: EmpresaCliente = {
  id: "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  razaoSocial: "Mercado Ltda",
  nome: "Mercado Ltda",
  cnpj: "11444777000161",
  cnpjVerificado: false,
  criadaEm: "2026-10-21T19:48:16Z",
};

const REMOVIDA: EmpresaRemovida = {
  id: EMPRESA.id,
  nome: EMPRESA.nome,
  razaoSocial: EMPRESA.razaoSocial,
  cnpj: EMPRESA.cnpj,
  removidaEm: "2026-11-23T01:00:00Z",
  removidaPor: "Ana",
  apagarEm: "2026-12-23T01:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  removerEmpresa.mockReset();
  carregarEmpresasRemovidas.mockReset();
  restaurarEmpresa.mockReset();
});

describe("ConfirmarRemocao", () => {
  it("usa btn-perigo no botão de confirmar e mostra erro em role='alert' com MensagemErro", async () => {
    removerEmpresa.mockResolvedValue({
      ok: false,
      status: 409,
      erro: "A empresa principal não pode ser removida.",
    });
    const user = userEvent.setup();
    render(<ConfirmarRemocao empresa={EMPRESA} aoFechar={vi.fn()} aoRemover={vi.fn()} />);

    const dialogo = screen.getByRole("dialog", { name: "Remover empresa" });
    const confirmar = within(dialogo).getByRole("button", { name: "Confirmar remoção" });
    expect(confirmar).toHaveClass("btn", "btn-perigo");
    expect(confirmar).not.toHaveClass("btn-primary");
    expect(within(dialogo).getByRole("button", { name: "Cancelar" })).toHaveClass("btn", "btn-secondary");

    await user.click(confirmar);
    const alerta = await within(dialogo).findByRole("alert");
    expect(alerta).toHaveTextContent("A empresa principal não pode ser removida.");
    expect(alerta).toHaveClass("campo-erro");
  });
});

describe("EmpresasRemovidas", () => {
  it("conta inativa mantém a lista e desliga Restaurar", async () => {
    carregarEmpresasRemovidas.mockResolvedValue({ ok: true, dados: [REMOVIDA] });
    const aoFechar = vi.fn();
    render(
      <ProvedorDaConta preferencias={null} contaInativa>
        <EmpresasRemovidas aoFechar={aoFechar} aoRestaurar={vi.fn()} />
      </ProvedorDaConta>,
    );

    const dialogo = screen.getByRole("dialog", { name: "Empresas removidas" });
    expect(await within(dialogo).findByRole("heading", { name: REMOVIDA.nome })).toBeInTheDocument();
    expect(within(dialogo).getByRole("button", { name: `Restaurar ${REMOVIDA.nome}` })).toBeDisabled();
    expect(within(dialogo).getByRole("button", { name: "Fechar" })).toBeEnabled();
    expect(within(dialogo).getByText(CONTA_INATIVA_SO_LEITURA)).toBeInTheDocument();
  });

  it("mostra o nome da empresa como título h3 e mantém Restaurar empresa como btn-secondary", async () => {
    carregarEmpresasRemovidas.mockResolvedValue({ ok: true, dados: [REMOVIDA] });
    restaurarEmpresa.mockResolvedValue({ ok: true, dados: EMPRESA });
    const aoRestaurar = vi.fn();
    const user = userEvent.setup();

    render(<EmpresasRemovidas aoFechar={vi.fn()} aoRestaurar={aoRestaurar} />);

    const dialogo = screen.getByRole("dialog", { name: "Empresas removidas" });
    const titulo = await within(dialogo).findByRole("heading", { level: 3, name: REMOVIDA.nome });
    expect(titulo).toHaveClass("dialog-title");

    const restaurar = within(dialogo).getByRole("button", { name: `Restaurar ${REMOVIDA.nome}` });
    expect(restaurar).toHaveClass("btn", "btn-secondary");
    expect(restaurar).not.toHaveClass("btn-perigo");

    await user.click(restaurar);
    expect(restaurarEmpresa).toHaveBeenCalledExactlyOnceWith(REMOVIDA.id);
    expect(aoRestaurar).toHaveBeenCalledExactlyOnceWith(EMPRESA);
    const status = within(dialogo).getByRole("status");
    expect(status).toHaveTextContent(`${REMOVIDA.nome} foi restaurada.`);
    expect(status).toHaveClass("empresas-nota");
  });

  it("exibe erro ao carregar a lista em role='alert' com MensagemErro", async () => {
    carregarEmpresasRemovidas.mockResolvedValue({
      ok: false,
      status: 500,
      erro: "Não foi possível carregar as empresas removidas.",
    });

    render(<EmpresasRemovidas aoFechar={vi.fn()} aoRestaurar={vi.fn()} />);

    const dialogo = screen.getByRole("dialog", { name: "Empresas removidas" });
    const alerta = await within(dialogo).findByRole("alert");
    expect(alerta).toHaveTextContent("Não foi possível carregar as empresas removidas.");
    expect(alerta).toHaveClass("campo-erro");
  });
});
