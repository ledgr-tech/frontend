import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ImportarViaIaPage from "./page";

const mocks = vi.hoisted(() => ({
  carregarPromptIa: vi.fn(),
  redirecionar: vi.fn(),
}));

vi.mock("./acoes", () => ({
  carregarPromptIa: () => mocks.carregarPromptIa(),
}));

vi.mock("@/lib/rotas-servidor", () => ({
  redirecionarNoApp: (destino: string) => mocks.redirecionar(destino),
}));

vi.mock("./importar-via-ia", () => ({
  ImportarViaIa: () => <p>Passo a passo da importação</p>,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  useParams: () => ({}),
}));

describe("Página da importação via IA", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("quando o prompt carrega, mostra o passo a passo", async () => {
    mocks.carregarPromptIa.mockResolvedValue({
      ok: true,
      dados: { prompt: "Leia o PDF.", versaoSchema: "1", versaoPrompt: "1" },
    });

    render(await ImportarViaIaPage());

    expect(screen.getByText("Passo a passo da importação")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).not.toBeInTheDocument();
  });

  it("na falha, oferece Tentar de novo e o caminho de volta", async () => {
    mocks.carregarPromptIa.mockResolvedValue({ ok: false, status: 503, erro: "Prompt indisponível." });

    render(await ImportarViaIaPage());

    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar a importação via IA.");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voltar para Nova conciliação" })).toHaveAttribute("href", "/conciliacoes/nova");
  });

  it("sessão expirada vai ao login, em vez de um texto na tela", async () => {
    mocks.carregarPromptIa.mockResolvedValue({
      ok: false,
      status: 401,
      erro: "Sua sessão expirou. Entre de novo para continuar.",
    });
    mocks.redirecionar.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(ImportarViaIaPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirecionar).toHaveBeenCalledWith("/login");
  });

  it("backend sem a rota diz que a importação ainda não está disponível", async () => {
    mocks.carregarPromptIa.mockResolvedValue({ ok: false, status: 404, erro: "Not Found" });

    render(await ImportarViaIaPage());

    expect(screen.getByText("A importação via IA ainda não está disponível.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).not.toBeInTheDocument();
  });
});
