import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { DADOS_DA_CONEXAO } from "@/lib/conexao-ia";
import PrivacidadePage from "./privacidade/page";
import TermosPage from "./termos/page";

describe("Termos e Privacidade", () => {
  it.each([
    ["Política de privacidade", PrivacidadePage],
    ["Termos de uso", TermosPage],
  ])("%s says it is a preliminary version under legal review, with a way to write", (titulo, Pagina) => {
    render(<Pagina />);
    expect(screen.getByRole("heading", { level: 1, name: titulo })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("Em revisão jurídica.");
    // o que depende do jurídico aparece no lugar, não escondido
    expect(screen.getAllByText("Em definição:").length).toBeGreaterThan(0);
    for (const link of screen.getAllByRole("link", { name: "contato@ledgrfinance.com.br" })) {
      expect(link).toHaveAttribute("href", "mailto:contato@ledgrfinance.com.br");
    }
  });

  it("gives the sections the anchors the site footer's LGPD and Segurança links point to", () => {
    render(<PrivacidadePage />);
    expect(screen.getByRole("heading", { name: "Seus direitos" })).toHaveAttribute("id", "direitos");
    expect(screen.getByRole("heading", { name: "Segurança" })).toHaveAttribute("id", "seguranca");
  });

  it("gives the AI connection section the anchor the Termos and the consent screen point to (#361)", () => {
    render(<PrivacidadePage />);
    expect(screen.getByRole("heading", { name: "Conexão com o ChatGPT ou o Claude" })).toHaveAttribute("id", "conexao-ia");
    for (const dado of DADOS_DA_CONEXAO) expect(screen.getByText(`${dado}.`)).toBeInTheDocument();
    expect(screen.getByText(/troca ou redefine a senha/)).toBeInTheDocument();
  });

  it("names the IP, the Vercel visit count, the answer deadlines and the ANPD (LGPD arts. 9, 18 and 19)", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText("Endereço IP:")).toBeInTheDocument();
    expect(screen.getByText("Visitas ao site e ao app:")).toBeInTheDocument();
    expect(screen.getByText(/em até 15 dias, numa declaração completa/)).toBeInTheDocument();
    expect(screen.getByText(/reclamar à Autoridade Nacional de Proteção de Dados/)).toBeInTheDocument();
    expect(screen.getByText(/opor-se a um tratamento/)).toBeInTheDocument();
  });

  it("names who handles the e-mails people send us, and for how long", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/o ImprovMX, que recebe os e-mails enviados aos endereços do Ledgr/)).toHaveTextContent(/dono do Gmail/);
    expect(screen.getByText(/ficam 7 dias nos registros dele/)).toBeInTheDocument();
  });

  it("sends a Termos reader whose password leaked to support", () => {
    render(<TermosPage />);
    expect(screen.getByRole("link", { name: "suporte@ledgrfinance.com.br" })).toHaveAttribute("href", "mailto:suporte@ledgrfinance.com.br");
    expect(screen.getByText(/Mantenha a senha só com você/)).toHaveTextContent("ou escreva para suporte@ledgrfinance.com.br.");
  });

  it("sends the Termos reader to that section", () => {
    render(<TermosPage />);
    expect(screen.getByText(/todos os lançamentos do mês, inclusive os conciliados/)).toBeInTheDocument();
    expect(screen.queryByText(/como Assinatura, mostram dados de exemplo/)).not.toBeInTheDocument();
    const destinos = screen.getAllByRole("link", { name: "Política de privacidade" }).map((link) => link.getAttribute("href"));
    expect(destinos).toContain("/privacidade#conexao-ia");
  });
});
