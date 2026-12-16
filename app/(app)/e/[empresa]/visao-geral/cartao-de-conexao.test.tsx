import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { PLANO_SEM_MCP, VOLTA_COM_O_PLANO } from "@/lib/conexao-ia";
import type { ConexaoMcp } from "../conexoes-mcp/acoes";
import { ProvedorDaConta } from "../conta";
import { CartaoDeConexao } from "./cartao-de-conexao";

const abrirConfiguracoes = vi.fn();
vi.mock("@/lib/eventos", () => ({ abrirConfiguracoes: (secao: string) => abrirConfiguracoes(secao) }));
vi.mock("../../../../(auth)/acoes", () => ({ salvarPreferencias: async () => true }));

function conexao(parcial: Partial<ConexaoMcp> = {}): ConexaoMcp {
  return {
    id: "c1",
    cliente: "Claude",
    empresas: [{ id: "e1", nome: "Telha Certa Ltda" }],
    criadaPor: "Ana",
    criadoEm: "2026-10-22T12:00:00Z",
    ultimoUsoEm: null,
    revogadaEm: null,
    bloqueadaPorPlano: false,
    ...parcial,
  };
}

describe("CartaoDeConexao", () => {
  beforeEach(() => {
    abrirConfiguracoes.mockReset();
  });

  // com uma conexão pausada e cobrança ligada, avisa que pausou e oferece Ver planos e Ver conexões (#393)
  it("mostra o estado de conexão pausada pelo plano com atalho para planos e conexões", () => {
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada mcpLiberado={false}>
        <CartaoDeConexao itens={[conexao({ cliente: "Claude", bloqueadaPorPlano: true })]} endereco={null} />
      </ProvedorDaConta>,
    );

    const bloco = screen.getByRole("region", { name: "Conexão pausada pelo plano." });
    expect(within(bloco).getByText(VOLTA_COM_O_PLANO)).toBeInTheDocument();
    const pilula = within(bloco).getByText("Pausada");
    expect(pilula).toHaveAttribute("data-pausada", "");
    expect(bloco.querySelectorAll(".vg-conexao-logo")).toHaveLength(1);
    expect(bloco.querySelector(".vg-conexao-logo")).toHaveAttribute("data-apagado", "true");
    expect(within(bloco).getByRole("link", { name: "Ver planos" })).toHaveAttribute("href", "/assinatura");
    expect(within(bloco).getByRole("button", { name: "Ver conexões" })).toHaveClass(
      "vg-conexao-botao",
      "vg-conexao-botao-contorno",
    );
    expect(bloco).not.toHaveTextContent(/Conectado/);
  });

  // conexão revogada não entra na contagem de pausadas (#393)
  it("ignora conexão revogada na contagem de pausadas", () => {
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada mcpLiberado={false}>
        <CartaoDeConexao
          itens={[
            conexao({ id: "c1", cliente: "Claude", bloqueadaPorPlano: true }),
            conexao({
              id: "c2",
              cliente: "ChatGPT",
              revogadaEm: "2026-11-18T12:00:00Z",
              bloqueadaPorPlano: true,
            }),
          ]}
          endereco={null}
        />
      </ProvedorDaConta>,
    );

    const bloco = screen.getByRole("region", { name: "Conexão pausada pelo plano." });
    expect(within(bloco).getByText("Pausada")).toBeInTheDocument();
    expect(within(bloco).queryByText("2 pausadas")).not.toBeInTheDocument();
  });

  // com mais de uma conexão pausada, usa o título e a pílula no plural (#393)
  it("usa plural no título e na pílula quando há mais de uma conexão pausada", () => {
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada mcpLiberado={false}>
        <CartaoDeConexao
          itens={[
            conexao({ id: "c1", cliente: "Claude", bloqueadaPorPlano: true }),
            conexao({ id: "c2", cliente: "ChatGPT", bloqueadaPorPlano: true }),
          ]}
          endereco={null}
        />
      </ProvedorDaConta>,
    );

    const bloco = screen.getByRole("region", { name: "Conexões pausadas pelo plano." });
    expect(within(bloco).getByText("2 pausadas")).toHaveAttribute("data-pausada", "");
  });

  // sem conexão viva e fora do plano, mostra o aviso do plano e só Ver planos, mesmo com endereço (#393)
  it("mostra o aviso de fora do plano sem conexão viva e esconde os botões de conectar", () => {
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada mcpLiberado={false}>
        <CartaoDeConexao itens={[]} endereco="https://api.ledgr.test/mcp" />
      </ProvedorDaConta>,
    );

    const bloco = screen.getByRole("region", { name: "Conexão fora do seu plano." });
    expect(within(bloco).getByText(PLANO_SEM_MCP)).toBeInTheDocument();
    expect(within(bloco).getByRole("link", { name: "Ver planos" })).toHaveAttribute("href", "/assinatura");
    expect(within(bloco).queryByRole("button", { name: "Ver como conectar" })).not.toBeInTheDocument();
    expect(within(bloco).queryByRole("button", { name: "Copiar endereço do conector" })).not.toBeInTheDocument();
  });

  // com cobrança desligada, mcpLiberado falso mantém o convite normal de conectar (#393)
  it("mantém o convite de conectar quando a cobrança está desligada mesmo com mcpLiberado falso", () => {
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada={false} mcpLiberado={false}>
        <CartaoDeConexao itens={[]} endereco="https://api.ledgr.test/mcp" />
      </ProvedorDaConta>,
    );

    const bloco = screen.getByRole("region", { name: "Pergunte sobre o mês no ChatGPT ou no Claude." });
    expect(within(bloco).getByRole("button", { name: "Ver como conectar" })).toBeInTheDocument();
    expect(within(bloco).queryByRole("link", { name: "Ver planos" })).not.toBeInTheDocument();
  });

  // havendo conexão ativa, o cartão mostra só as ativas sem oferecer Ver planos (#393)
  it("mostra apenas a conexão ativa quando há uma ativa e outra pausada", () => {
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada>
        <CartaoDeConexao
          itens={[
            conexao({ id: "c1", cliente: "ChatGPT", bloqueadaPorPlano: false }),
            conexao({ id: "c2", cliente: "Claude", bloqueadaPorPlano: true }),
          ]}
          endereco={null}
        />
      </ProvedorDaConta>,
    );

    const bloco = screen.getByRole("region", { name: "Conectado ao ChatGPT." });
    expect(within(bloco).getByText("Ativa")).toBeInTheDocument();
    expect(within(bloco).queryByRole("link", { name: "Ver planos" })).not.toBeInTheDocument();
  });

  // pausada sem cobrança ligada esconde Ver planos e promove Ver conexões a botão principal (#393)
  it("esconde Ver planos na conexão pausada quando a cobrança está desligada", () => {
    render(<CartaoDeConexao itens={[conexao({ cliente: "Claude", bloqueadaPorPlano: true })]} endereco={null} />);

    const bloco = screen.getByRole("region", { name: "Conexão pausada pelo plano." });
    expect(within(bloco).queryByRole("link", { name: "Ver planos" })).not.toBeInTheDocument();
    const verConexoes = within(bloco).getByRole("button", { name: "Ver conexões" });
    expect(verConexoes).toHaveClass("vg-conexao-botao");
    expect(verConexoes).not.toHaveClass("vg-conexao-botao-contorno");
  });
});
