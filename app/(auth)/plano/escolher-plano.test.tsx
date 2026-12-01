import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EscolherPlano } from "./escolher-plano";

const escolherPlano = vi.fn();
vi.mock("../acoes", () => ({ escolherPlano: (p: string) => escolherPlano(p) }));
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const medidor = () => screen.getByRole("slider", { name: /conciliaç(ão|ões) por mês/ });
const indicado = () => screen.getByRole("region", { name: /O seu plano é o|Vamos combinar/ });
// os passos do medidor (lib/medidor-de-planos.ts): 0=1 … 3=8, 4=10, 7=30, 9=50, 13=125, 14=150, 15=200
const arrastarPara = (passo: number) => fireEvent.change(medidor(), { target: { value: String(passo) } });

describe("EscolherPlano", () => {
  beforeEach(() => {
    escolherPlano.mockReset();
    push.mockReset();
  });

  it("pergunta o volume e já indica um plano, com o teste sem cartão", () => {
    render(<EscolherPlano />);
    expect(screen.getByRole("heading", { level: 1, name: "Quantas conciliações você faz por mês?" })).toBeInTheDocument();
    expect(screen.getByText(/14 dias, sem cartão/)).toBeInTheDocument();
    // começa em 30, o Padrão
    expect(medidor()).toHaveAttribute("aria-valuetext", "30 conciliações por mês");
    expect(within(indicado()).getByRole("heading", { name: "O seu plano é o Padrão." })).toBeInTheDocument();
    // sem preço: o que vale é o da Stripe, na Assinatura (#296)
    expect(indicado().textContent).not.toMatch(/R\$/);
    expect(within(indicado()).getByText("Para escritórios")).toBeInTheDocument();
  });

  it("o plano indicado segue o volume, e acima de 125 é combinado com a equipe", () => {
    render(<EscolherPlano />);
    arrastarPara(3);
    expect(within(indicado()).getByRole("heading", { name: "O seu plano é o Essencial." })).toBeInTheDocument();
    arrastarPara(13);
    expect(within(indicado()).getByRole("heading", { name: "O seu plano é o Avançado." })).toBeInTheDocument();
    expect(within(indicado()).getByText("Assistente de IA no Ledgr")).toBeInTheDocument();
    arrastarPara(14);
    expect(screen.getByText("Mais de 125 por mês")).toBeInTheDocument();
    expect(within(indicado()).getByRole("heading", { name: "Vamos combinar juntos." })).toBeInTheDocument();
    const contato = within(indicado()).getByRole("link", { name: "Fale com a gente" });
    expect(contato.getAttribute("href")).toMatch(/^mailto:ledgrtech@gmail\.com\?subject=/);
    arrastarPara(15);
    expect(medidor()).toHaveAttribute("aria-valuetext", "200 ou mais conciliações por mês");
  });

  it('"ou escolha outro" leva o medidor até o plano', async () => {
    const user = userEvent.setup();
    render(<EscolherPlano />);
    await user.click(screen.getByRole("button", { name: "Avançado" }));
    expect(within(indicado()).getByRole("heading", { name: "O seu plano é o Avançado." })).toBeInTheDocument();
    expect(medidor()).toHaveAttribute("aria-valuetext", "125 conciliações por mês");
    await user.click(screen.getByRole("button", { name: "Volume" }));
    expect(within(indicado()).getByRole("heading", { name: "Vamos combinar juntos." })).toBeInTheDocument();
  });

  it("começar abre a Visão geral com o plano indicado", async () => {
    escolherPlano.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    render(<EscolherPlano />);
    await user.click(screen.getByRole("button", { name: "Começar com o Padrão" }));
    expect(escolherPlano).toHaveBeenCalledWith("padrao");
    expect(push).toHaveBeenCalledWith("/visao-geral");
  });

  it("redirecionando ao /login (sessão vencida), não mostra erro", async () => {
    escolherPlano.mockRejectedValue(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;/login;307;" }));
    const user = userEvent.setup();
    render(<EscolherPlano />);
    await user.click(screen.getByRole("button", { name: "Começar com o Padrão" }));
    await act(() => new Promise((r) => setTimeout(r, 0)));
    expect(escolherPlano).toHaveBeenCalledWith("padrao");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("se falhar, mostra o motivo e libera o botão", async () => {
    escolherPlano.mockResolvedValue({ ok: false, erro: "Ainda não disponível: o servidor do Ledgr ainda não tem esta função." });
    const user = userEvent.setup();
    render(<EscolherPlano />);
    arrastarPara(3);
    await user.click(screen.getByRole("button", { name: "Começar com o Essencial" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Ainda não disponível");
    expect(screen.getByRole("button", { name: "Começar com o Essencial" })).toBeEnabled();
  });
});
