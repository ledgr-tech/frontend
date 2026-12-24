import type React from "react";
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";
import { IconeOrigem, ParParaLeitor } from "./icone-origem";

function naEmpresa(sistemaGestao: string | null | undefined, filho: React.ReactNode) {
  const ativa = { id: "e", razaoSocial: "Padaria", nome: "Padaria", cnpj: "", sistemaGestao };
  return render(<ProvedorDaEmpresa ativa={ativa} empresas={[ativa]}>{filho}</ProvedorDaEmpresa>);
}

describe("IconeOrigem", () => {
  it("draws a bank building for the bank statement, hidden from screen readers", () => {
    const { container } = render(<IconeOrigem origem="banco" />);
    const icone = container.querySelector("svg");
    expect(icone).toHaveAttribute("data-origem", "banco");
    expect(icone).toHaveClass("lucide-landmark");
    // o texto ao lado ("Extrato do banco") já diz a origem; o ícone só reforça
    expect(icone).toHaveAttribute("aria-hidden", "true");
  });

  it("draws a database for the management system", () => {
    const { container } = render(<IconeOrigem origem="sistema" />);
    const icone = container.querySelector("svg");
    expect(icone).toHaveAttribute("data-origem", "sistema");
    expect(icone).toHaveClass("lucide-database");
  });

  // também aparece na landing, fora do provedor de ícones do app: o traço vai explícito
  it("usa o traço do guia (1,75) mesmo fora do app", () => {
    const { container } = render(<IconeOrigem origem="banco" />);
    expect(container.querySelector("svg")).toHaveAttribute("stroke-width", "1.75");
  });

  it("com o código do banco, mostra a sigla no lugar do prédio e diz o nome no title e ao leitor de tela", () => {
    const { container } = render(<IconeOrigem origem="banco" bancoCodigo="0341" />);
    const selo = container.querySelector(".icone-origem");
    expect(selo).toHaveTextContent("Itaú");
    expect(selo).toHaveAttribute("title", "Itaú");
    expect(selo).toHaveAttribute("aria-hidden", "true");
    expect(selo).toHaveAttribute("data-origem", "banco");
    expect(container.querySelector(".sr-only")).toHaveTextContent("Itaú:");
    expect(container.querySelector("svg")).toBeNull();
  });

  it.each([null, undefined, "999"])("sem banco reconhecido (%s: CSV, extrato antigo, código desconhecido), fica o prédio", (codigo) => {
    const { container } = render(<IconeOrigem origem="banco" bancoCodigo={codigo} />);
    expect(container.querySelector("svg")).toHaveClass("lucide-landmark");
    expect(container.querySelector(".sr-only")).toBeNull();
  });

  it("o sistema de gestão vem da empresa ativa, e nunca do código do banco", () => {
    const { container } = naEmpresa("ERP Bling", <IconeOrigem origem="sistema" bancoCodigo="341" />);
    expect(container.querySelector(".icone-origem")).toHaveTextContent("Bling");
  });

  it.each([null, undefined, "planilha própria"])("sem sistema reconhecido (%s), fica a base de dados", (texto) => {
    const { container } = naEmpresa(texto, <IconeOrigem origem="sistema" />);
    expect(container.querySelector("svg")).toHaveClass("lucide-database");
  });
});

describe("ParParaLeitor", () => {
  it("diz o banco e o sistema antes de cada arquivo; sem saber, só os arquivos", () => {
    const { container, unmount } = naEmpresa("Omie", <ParParaLeitor banco="set.ofx" bancoCodigo="033" sistema="erp.csv" />);
    expect(container).toHaveTextContent("Santander: set.ofx × Omie: erp.csv");
    unmount();
    expect(naEmpresa(null, <ParParaLeitor banco="set.ofx" bancoCodigo={null} sistema="erp.csv" />).container).toHaveTextContent(/^set\.ofx × erp\.csv$/);
  });
});
