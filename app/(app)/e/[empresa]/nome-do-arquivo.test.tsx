import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NomeDoArquivo } from "./nome-do-arquivo";

describe("NomeDoArquivo", () => {
  // mesmo em nome curto, separa nome-base e extensão para o CSS cortar só antes do ponto (#629)
  it("separa nome-base e extensão em nome curto, mantendo o nome inteiro no title e para o leitor de tela", () => {
    const { container } = render(<NomeDoArquivo nome="extrato (14).ofx" />);
    const nome = container.querySelector(".hist-arquivo-nome")!;
    expect(nome).toHaveAttribute("title", "extrato (14).ofx");
    expect(nome.querySelector(".hist-arquivo-inicio")?.textContent).toBe("extrato (14)");
    expect(nome.querySelector(".hist-arquivo-fim")?.textContent).toBe(".ofx");
    expect(nome.querySelector(".sr-only")?.textContent).toBe("extrato (14).ofx");
  });

  // o prefixo entra no início e no texto para leitor de tela, sem afetar a extensão
  it("mantém o prefixo no início e no texto para o leitor de tela", () => {
    const { container } = render(<NomeDoArquivo nome="banco-setembro.ofx" prefixo="× " />);
    const nome = container.querySelector(".hist-arquivo-nome")!;
    expect(nome).toHaveAttribute("title", "banco-setembro.ofx");
    expect(nome.querySelector(".hist-arquivo-inicio")?.textContent).toBe("× banco-setembro");
    expect(nome.querySelector(".hist-arquivo-fim")?.textContent).toBe(".ofx");
    expect(nome.querySelector(".sr-only")?.textContent).toBe("× banco-setembro.ofx");
  });

  // nome longo mantém todo o nome-base na parte que encolhe com reticência e deixa só a extensão fixa
  it("mantém o nome-base inteiro no início e só a extensão no fim em nome longo", () => {
    const base = "Extrato_Conta_Corrente_Itau_Ag_0001_CC_12345-6_Setembro_2026_versao_final_revisada";
    const longo = `${base}.csv`;
    const { container } = render(<NomeDoArquivo nome={longo} />);
    const nome = container.querySelector(".hist-arquivo-nome")!;
    expect(nome).toHaveAttribute("title", longo);
    expect(nome.querySelector(".hist-arquivo-inicio")?.textContent).toBe(base);
    expect(nome.querySelector(".hist-arquivo-fim")?.textContent).toBe(".csv");
    expect(nome.querySelector(".sr-only")?.textContent).toBe(longo);
  });

  // extensão de 4 letras (.json) também fica presa à vista
  it("reconhece extensão de quatro letras como .json", () => {
    const { container } = render(<NomeDoArquivo nome="ledgr-lancamentos.json" />);
    const nome = container.querySelector(".hist-arquivo-nome")!;
    expect(nome).toHaveAttribute("title", "ledgr-lancamentos.json");
    expect(nome.querySelector(".hist-arquivo-inicio")?.textContent).toBe("ledgr-lancamentos");
    expect(nome.querySelector(".hist-arquivo-fim")?.textContent).toBe(".json");
    expect(nome.querySelector(".sr-only")?.textContent).toBe("ledgr-lancamentos.json");
  });

  // sem extensão válida no fim (ponto com espaço depois ou nenhum ponto), não cria o trecho final
  it("não separa extensão quando o nome não termina com uma", () => {
    for (const texto of ["relatorio.final versao 2", "LEIAME"]) {
      const { container, unmount } = render(<NomeDoArquivo nome={texto} />);
      const nome = container.querySelector(".hist-arquivo-nome")!;
      expect(nome).toHaveAttribute("title", texto);
      expect(nome.querySelector(".hist-arquivo-fim")).toBeNull();
      expect(nome.querySelector(".hist-arquivo-inicio")?.textContent).toBe(texto);
      expect(nome.querySelector(".sr-only")?.textContent).toBe(texto);
      unmount();
    }
  });
});
