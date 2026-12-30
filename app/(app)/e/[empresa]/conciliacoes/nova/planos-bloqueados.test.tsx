import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type { PrecoDoPlano, SituacaoDaConta } from "@/lib/assinatura";
import type { Papel } from "@/lib/papel";
import { ProvedorDaConta } from "../../conta";
import { PlanosBloqueados } from "./planos-bloqueados";

vi.mock("../../../../../(auth)/acoes", () => ({ salvarPreferencias: async () => true }));

const PRECOS: PrecoDoPlano[] = [
  { plano: "padrao", periodo: "mensal", centavos: 29900, valor: "R$ 299,00", porMes: null, desconto: null, conciliacoesPorMes: 50, empresas: 10, usuarios: 5 },
];

function montar(papel: Papel, situacao: SituacaoDaConta, motivo?: string) {
  render(
    <ProvedorDaConta cobrancaHabilitada preferencias={null} papel={papel}>
      <PlanosBloqueados situacao={situacao} motivo={motivo} precos={PRECOS} />
    </ProvedorDaConta>,
  );
  return screen.getByRole("region");
}

describe("PlanosBloqueados pelo papel", () => {
  it("o administrador assina: um botão por plano e o texto do backend", () => {
    const tela = montar("admin", "teste_encerrado", "Seu período de teste acabou. Escolha um plano para fazer novas conciliações.");
    expect(within(tela).getAllByRole("link", { name: /^Assinar o / }).map((link) => link.getAttribute("href"))).toEqual([
      "/assinatura#plano-essencial",
      "/assinatura#plano-padrao",
      "/assinatura#plano-avancado",
    ]);
    expect(tela).toHaveTextContent("Seu período de teste acabou. Escolha um plano para fazer novas conciliações.");
    expect(tela).not.toHaveTextContent(/peça ao administrador/i);
  });

  it.each(["analista", "gestor"] as const)("o %s lê a quem pedir, sem Assinar e sem ser mandado escolher um plano", (papel) => {
    const tela = montar(papel, "teste_encerrado", "Seu período de teste acabou. Escolha um plano para fazer novas conciliações.");
    expect(within(tela).queryByRole("link", { name: /Assinar/ })).not.toBeInTheDocument();
    expect(tela).toHaveTextContent("Para fazer novas conciliações, peça ao administrador do escritório para assinar um plano.");
    expect(tela).not.toHaveTextContent(/escolha um plano/i);
    // o preço continua, para quem for pedir, e o resto do app segue aberto
    expect(tela).toHaveTextContent("R$ 299,00 /mês · até 50 conciliações por mês");
    expect(within(tela).getByRole("link", { name: "Ver minhas conciliações" })).toHaveAttribute("href", "/dashboard");
  });

  it("no limite do mês, o analista lê quando a franquia recomeça e a quem pedir um plano maior", () => {
    const tela = montar("analista", "ativo", "Sua conta chegou ao limite de conciliações do mês no plano. Troque de plano para conciliar mais extratos.");
    expect(tela).toHaveTextContent("A franquia recomeça no dia 1º. Para conciliar antes, peça ao administrador do escritório um plano maior.");
    expect(tela).not.toHaveTextContent(/troque de plano|assinar/i);
  });
});
