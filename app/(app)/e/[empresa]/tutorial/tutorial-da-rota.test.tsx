import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { abrirTutorial } from "@/lib/eventos";
import { PREFERENCIAS_VAZIAS } from "@/lib/preferencias";
import { ProvedorDaConta } from "../conta";
import { TutorialDaRota } from "./tutorial-da-rota";

let caminho = "/extratos";
let consulta = "";
vi.mock("next/navigation", () => ({
  usePathname: () => caminho,
  useSearchParams: () => new URLSearchParams(consulta),
}));
vi.mock("../../../../(auth)/acoes", () => ({ salvarPreferencias: vi.fn(async () => true) }));

describe("TutorialDaRota", () => {
  beforeEach(() => {
    consulta = "";
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("abre o tutorial da tela do endereço", async () => {
    caminho = "/extratos";
    render(
      <ProvedorDaConta preferencias={null}>
        <div data-tutorial="filtros" />
        <div data-tutorial="arquivos" />
        <div data-tutorial="painel" />
        <TutorialDaRota atraso={0} espera={0} />
      </ProvedorDaConta>,
    );
    expect(await screen.findByText("Extratos · 1 de 3")).toBeInTheDocument();
  });

  it("já visto, só abre em 'Rever o tutorial', mesmo com o código ainda por baixar", async () => {
    caminho = "/extratos";
    render(
      <ProvedorDaConta preferencias={{ ...PREFERENCIAS_VAZIAS, tutoriaisDispensados: ["extratos"] }}>
        <div data-tutorial="filtros" />
        <TutorialDaRota atraso={0} espera={0} />
      </ProvedorDaConta>,
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    act(() => abrirTutorial());
    expect(await screen.findByText("Extratos · 1 de 1")).toBeInTheDocument();
    act(() => screen.getByRole("button", { name: "Entendi" }).click());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    act(() => abrirTutorial());
    expect(screen.getByText("Extratos · 1 de 1")).toBeInTheDocument();
  });

  it("não abre nada onde não há tutorial", async () => {
    caminho = "/assinatura";
    render(
      <ProvedorDaConta preferencias={null}>
        <TutorialDaRota atraso={0} espera={0} />
      </ProvedorDaConta>,
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("não abre sozinho na Nova conciliação em modo reenvio", async () => {
    caminho = "/conciliacoes/nova";
    consulta = "banco=b&sistemaAnterior=s";
    render(
      <ProvedorDaConta preferencias={null}>
        <div data-tutorial="encaixe" />
        <div data-tutorial="conciliar" />
        <TutorialDaRota atraso={0} espera={0} />
      </ProvedorDaConta>,
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("abre na Nova conciliação sem o reenvio", async () => {
    caminho = "/conciliacoes/nova";
    render(
      <ProvedorDaConta preferencias={null}>
        <div data-tutorial="encaixe" />
        <div data-tutorial="conciliar" />
        <TutorialDaRota atraso={0} espera={0} />
      </ProvedorDaConta>,
    );
    expect(await screen.findByText(/Nova conciliação · 1 de/)).toBeInTheDocument();
  });
});
