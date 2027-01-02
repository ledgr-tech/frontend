import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PLANO_SEM_MCP, VOLTA_COM_O_PLANO } from "@/lib/conexao-ia";
import { PAGINAS } from "../../../../(ajuda)/ajuda/paginas";
import { ProvedorDaConta } from "../conta";
import type { ConexaoMcp } from "./acoes";
import { PainelDeConexoes, textoDasEmpresas } from "./painel";
import { saltosDeTitulo } from "@/tests/titulos";
import { quadroAntesDoReact } from "@/tests/quadro-adiantado";

const revogarConexaoMcp = vi.fn();
vi.mock("./acoes", () => ({ revogarConexaoMcp: (id: string) => revogarConexaoMcp(id) }));
vi.mock("../../../../(auth)/acoes", () => ({ salvarPreferencias: async () => true }));

const conexao: ConexaoMcp = {
  id: "c1",
  cliente: "ChatGPT",
  empresas: [{ id: "e1", nome: "Telha Certa Ltda" }],
  criadaPor: "Ana",
  criadoEm: "2026-10-22T12:00:00Z",
  ultimoUsoEm: null,
  revogadaEm: null,
  bloqueadaPorPlano: false,
};

describe("PainelDeConexoes", () => {
  beforeEach(() => {
    revogarConexaoMcp.mockReset();
  });
  it("mostra o endereço do conector e cada conexão com a empresa que lê", () => {
    render(<PainelDeConexoes itens={[conexao]} endereco="https://api.ledgr.test/mcp" />);

    expect(screen.getByText("https://api.ledgr.test/mcp")).toBeInTheDocument();
    const lista = screen.getByRole("list", { name: "Conexões" });
    expect(lista).toHaveTextContent("ChatGPT");
    expect(lista).toHaveTextContent("Lê Telha Certa Ltda · só leitura");
    expect(lista).toHaveTextContent(/Autorizada por Ana em .* · ainda não usada/);
    expect(screen.getByRole("heading", { name: "Perguntas que você pode fazer" })).toBeInTheDocument();
    // a seção mora sob o h2 "Conexões" das Configurações (#734)
    expect(saltosDeTitulo(document.body, 2)).toEqual([]);
  });

  it("mostra todas as empresas de cada conexão: o resumo e, com muitas, a lista inteira num recolhível", async () => {
    const seis = ["Dell", "Natura", "Telha", "Obra", "Padaria", "Horizonte"].map((nome, i) => ({ id: `e${i}`, nome }));
    const user = userEvent.setup();
    render(<PainelDeConexoes itens={[{ ...conexao, empresas: seis }, { ...conexao, id: "c2", empresas: seis.slice(0, 2) }]} endereco={null} />);

    expect(screen.getByText("Lê Dell, Natura e mais 4 · só leitura")).toBeInTheDocument();
    expect(screen.getByText("Lê Dell e Natura · só leitura")).toBeInTheDocument();
    // só a conexão de seis ganha o recolhível
    const ver = screen.getByText("Ver as 6 empresas");
    expect(screen.getAllByText(/^Ver as/)).toHaveLength(1);
    await user.click(ver);
    const todas = within(ver.closest("details")!).getByRole("list");
    expect(within(todas).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Dell", "Natura", "Telha", "Obra", "Padaria", "Horizonte"]);
  });

  it("monta o texto das empresas para uma, duas, três e muitas, e não quebra sem nenhuma", () => {
    expect(textoDasEmpresas(["Dell"])).toBe("Lê Dell · só leitura");
    expect(textoDasEmpresas(["Dell", "Natura"])).toBe("Lê Dell e Natura · só leitura");
    expect(textoDasEmpresas(["Dell", "Natura", "Obra"])).toBe("Lê Dell, Natura e Obra · só leitura");
    expect(textoDasEmpresas(["Dell", "Natura", "Obra", "Telha"])).toBe("Lê Dell, Natura e mais 2 · só leitura");
    expect(textoDasEmpresas([])).toBe("Só leitura");
  });

  it("revoga depois de confirmar", async () => {
    revogarConexaoMcp.mockResolvedValue({ ok: true, dados: null });
    const user = userEvent.setup();
    render(<PainelDeConexoes itens={[conexao]} endereco={null} />);

    await user.click(screen.getByRole("button", { name: "Revogar" }));
    const confirmar = screen.getByRole("group", { name: "Revogar ChatGPT" });
    await user.click(within(confirmar).getByRole("button", { name: "Revogar" }));

    expect(revogarConexaoMcp).toHaveBeenCalledWith("c1");
    expect(await screen.findByText("Revogada")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Perguntas que você pode fazer" })).not.toBeInTheDocument();
  });

  it("revogar leva o foco ao botão seguro, Cancelar o devolve e o resultado fica na linha", async () => {
    revogarConexaoMcp.mockResolvedValue({ ok: true, dados: null });
    const user = userEvent.setup();
    render(<PainelDeConexoes itens={[conexao]} endereco={null} />);
    const revogar = () => screen.getByRole("button", { name: "Revogar" });

    await user.click(revogar());
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(revogar()).toHaveFocus());

    await user.click(revogar());
    await user.click(revogar());
    expect((await screen.findByText("Revogada")).closest("li")).toHaveFocus();
  });

  it("com a resposta lenta, a falha ao revogar devolve o foco ao Cancelar", async () => {
    const espera = Promise.withResolvers<object>();
    revogarConexaoMcp.mockReturnValueOnce(espera.promise);
    const user = userEvent.setup();
    render(<PainelDeConexoes itens={[conexao]} endereco={null} />);
    await user.click(screen.getByRole("button", { name: "Revogar" }));
    await user.click(screen.getByRole("button", { name: "Revogar" }));

    quadroAntesDoReact();
    await act(async () => espera.resolve({ ok: false, status: 503, erro: "Fora do ar." }));
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();
  });

  it("sem conexões, diz que não há e aponta os passos", () => {
    render(<PainelDeConexoes itens={[]} endereco={null} />);

    expect(screen.getByText("Nenhuma conexão ainda. Siga os passos acima e ela aparece aqui.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Perguntas que você pode fazer" })).not.toBeInTheDocument();
  });

  it("não sugere perguntas quando todas as conexões já foram revogadas", () => {
    render(<PainelDeConexoes itens={[{ ...conexao, revogadaEm: "2026-11-18T12:00:00Z" }]} endereco={null} />);

    expect(screen.queryByRole("heading", { name: "Perguntas que você pode fazer" })).not.toBeInTheDocument();
  });

  it("ensina a conectar, um assistente de cada vez, com o endereço para copiar", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<PainelDeConexoes itens={[]} endereco="https://api.ledgr.test/mcp" />);

    // o que ele lê e o que nunca vê vêm antes dos passos
    expect(screen.getByRole("heading", { name: "Como funciona" })).toBeInTheDocument();
    expect(screen.getByText(/Nunca vê a descrição dos lançamentos/)).toBeInTheDocument();

    // os menus são deles e mudam: cada assistente leva à sua documentação
    expect(screen.getByRole("list", { name: "Passos no ChatGPT" })).toHaveTextContent("Plugins");
    expect(screen.getByRole("link", { name: "documentação do ChatGPT" })).toHaveAttribute(
      "href",
      expect.stringContaining("https://help.openai.com/"),
    );
    await user.click(screen.getByRole("button", { name: "Claude" }));
    expect(screen.getByRole("button", { name: "Claude" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("list", { name: "Passos no Claude" })).toHaveTextContent("Adicionar conector personalizado");
    expect(screen.getByRole("link", { name: "documentação do Claude" })).toHaveAttribute(
      "href",
      expect.stringContaining("https://support.claude.com/"),
    );

        await user.click(screen.getByRole("button", { name: "Copiar o endereço do conector" }));
    expect(writeText).toHaveBeenCalledWith("https://api.ledgr.test/mcp");
    expect(screen.getByRole("button", { name: "Endereço do conector copiado" })).toBeInTheDocument();
  });

  it("leva à Política e à Central em outra aba, e o Claude Code ganha o comando pronto (#362)", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<PainelDeConexoes itens={[]} endereco="https://api.ledgr.test/mcp" />);

    expect(screen.getByRole("link", { name: "Política de privacidade" })).toHaveAttribute("href", "/privacidade#conexao-ia");
    const central = screen.getByRole("link", { name: "Central de ajuda" });
    expect(central).toHaveAttribute("href", "/ajuda/conectar-ia#passo-a-passo");
    expect(central).toHaveAttribute("target", "_blank");
    // a seção que o link abre existe: sem ela, o link cairia no alto da página
    const secoes = PAGINAS.find((pagina) => pagina.id === "configuracoes")?.funcoes.map((funcao) => funcao.id);
    expect(secoes).toContain("conexoes");

    // o comando é do Claude: com o ChatGPT escolhido, nem aparece
    expect(screen.queryByText("Usa o Claude Code, no terminal?")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Claude" }));
    await user.click(screen.getByText("Usa o Claude Code, no terminal?"));
    const comando = "claude mcp add --transport http ledgr https://api.ledgr.test/mcp";
    expect(screen.getByText(comando)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copiar o comando" }));
    expect(writeText).toHaveBeenCalledWith(comando);
  });

  it("quando o navegador não deixa copiar, avisa e deixa o texto selecionado", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockRejectedValue(new Error("negado"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<PainelDeConexoes itens={[]} endereco="https://api.ledgr.test/mcp" />);

    const copiarEndereco = screen.getByRole("button", { name: "Copiar o endereço do conector" });
    await user.click(copiarEndereco);
    const recusaDoEndereco = "O navegador não deixou copiar: o endereço está selecionado, use Ctrl+C.";
    expect(await screen.findByRole("alert")).toHaveTextContent(recusaDoEndereco);
    expect(copiarEndereco).toHaveAccessibleDescription(recusaDoEndereco);
    expect(window.getSelection()?.toString()).toBe("https://api.ledgr.test/mcp");

    // um aviso só, o da última tentativa
    await user.click(screen.getByRole("button", { name: "Claude" }));
    await user.click(screen.getByText("Usa o Claude Code, no terminal?"));
    await user.click(screen.getByRole("button", { name: "Copiar o comando" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("O navegador não deixou copiar: o comando está selecionado, use Ctrl+C.");
    expect(window.getSelection()?.toString()).toBe("claude mcp add --transport http ledgr https://api.ledgr.test/mcp");

    writeText.mockResolvedValue(undefined);
    await user.click(copiarEndereco);
    expect(screen.getByRole("button", { name: "Endereço do conector copiado" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  // conexão pausada pelo plano mostra o selo e o aviso de volta, mantém Revogar e esconde as perguntas sugeridas (#393)
  it("marca a conexão pausada pelo plano, mantém o revogar e oculta as perguntas sugeridas", () => {
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada mcpLiberado={false}>
        <PainelDeConexoes itens={[{ ...conexao, bloqueadaPorPlano: true }]} endereco="https://api.ledgr.test/mcp" />
      </ProvedorDaConta>,
    );

    const lista = screen.getByRole("list", { name: "Conexões" });
    expect(within(lista).getByText("Pausada pelo plano")).toHaveClass("tag", "tag-pausada");
    expect(within(lista).getByText(VOLTA_COM_O_PLANO)).toBeInTheDocument();
    expect(within(lista).getByRole("button", { name: "Revogar" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Perguntas que você pode fazer" })).not.toBeInTheDocument();
  });

  // revogar uma conexão pausada troca o selo para Revogada e remove o aviso de que ela volta com o plano (#393)
  it("troca o selo de pausada para revogada ao revogar a conexão", async () => {
    revogarConexaoMcp.mockResolvedValue({ ok: true, dados: null });
    const user = userEvent.setup();
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada mcpLiberado={false}>
        <PainelDeConexoes itens={[{ ...conexao, bloqueadaPorPlano: true }]} endereco={null} />
      </ProvedorDaConta>,
    );

    await user.click(screen.getByRole("button", { name: "Revogar" }));
    const confirmar = screen.getByRole("group", { name: "Revogar ChatGPT" });
    await user.click(within(confirmar).getByRole("button", { name: "Revogar" }));

    expect(revogarConexaoMcp).toHaveBeenCalledWith("c1");
    expect(await screen.findByText("Revogada")).toBeInTheDocument();
    expect(screen.queryByText("Pausada pelo plano")).not.toBeInTheDocument();
    expect(screen.queryByText(VOLTA_COM_O_PLANO)).not.toBeInTheDocument();
  });

  // fora do plano com cobrança ligada, abre a seção do plano, esconde Como conectar e simplifica a lista vazia (#393)
  it("mostra a seção Fora do seu plano, esconde Como conectar e simplifica a lista vazia", () => {
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada mcpLiberado={false}>
        <PainelDeConexoes itens={[]} endereco="https://api.ledgr.test/mcp" />
      </ProvedorDaConta>,
    );

    const secao = screen.getByRole("region", { name: "Fora do seu plano" });
    expect(within(secao).getByText(PLANO_SEM_MCP)).toBeInTheDocument();
    expect(saltosDeTitulo(document.body, 2)).toEqual([]);
    expect(within(secao).getByRole("link", { name: "Ver planos" }).getAttribute("href")).toMatch(/\/assinatura$/);
    expect(screen.queryByRole("heading", { name: "Como conectar" })).not.toBeInTheDocument();
    expect(screen.queryByText("Endereço do conector")).not.toBeInTheDocument();
    expect(screen.getByText("Nenhuma conexão.")).toBeInTheDocument();
  });

  // o painel mora no diálogo das Configurações: clicar em Ver planos fecha a janela ao navegar (#393)
  it("fecha as Configurações ao clicar em Ver planos e não quebra sem onFechar", async () => {
    const user = userEvent.setup();
    const onFechar = vi.fn();
    const { unmount } = render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada mcpLiberado={false}>
        <PainelDeConexoes itens={[]} endereco={null} onFechar={onFechar} />
      </ProvedorDaConta>,
    );

    const comFechar = screen.getByRole("link", { name: "Ver planos" });
    comFechar.addEventListener("click", (evento) => evento.preventDefault());
    await user.click(comFechar);
    expect(onFechar).toHaveBeenCalledTimes(1);

    unmount();
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada mcpLiberado={false}>
        <PainelDeConexoes itens={[]} endereco={null} />
      </ProvedorDaConta>,
    );
    const semFechar = screen.getByRole("link", { name: "Ver planos" });
    expect(semFechar.getAttribute("href")).toMatch(/\/assinatura$/);
    semFechar.addEventListener("click", (evento) => evento.preventDefault());
    await user.click(semFechar);
  });

  // com a cobrança desligada, mesmo com mcpLiberado falso nada muda no painel (#393)
  it("ignora mcpLiberado falso quando a cobrança está desligada", () => {
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada={false} mcpLiberado={false}>
        <PainelDeConexoes itens={[]} endereco="https://api.ledgr.test/mcp" />
      </ProvedorDaConta>,
    );

    expect(screen.queryByRole("heading", { name: "Fora do seu plano" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Como conectar" })).toBeInTheDocument();
    expect(screen.getByText("Nenhuma conexão ainda. Siga os passos acima e ela aparece aqui.")).toBeInTheDocument();
  });

  // conexão ativa fica sem selo e libera as perguntas; a revogada mostra apenas Revogada (#393)
  it("mantém a conexão ativa sem selo com perguntas sugeridas e a revogada só com Revogada", () => {
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada mcpLiberado>
        <PainelDeConexoes
          itens={[
            conexao,
            { ...conexao, id: "c2", cliente: "Claude", revogadaEm: "2026-11-18T12:00:00Z", bloqueadaPorPlano: true },
          ]}
          endereco="https://api.ledgr.test/mcp"
        />
      </ProvedorDaConta>,
    );

    const [ativa, revogada] = within(screen.getByRole("list", { name: "Conexões" })).getAllByRole("listitem");
    expect(ativa.querySelector(".tag")).toBeNull();
    expect(within(ativa).queryByText("Pausada pelo plano")).not.toBeInTheDocument();
    expect(within(ativa).queryByText(VOLTA_COM_O_PLANO)).not.toBeInTheDocument();
    expect(within(revogada).getByText("Revogada")).toBeInTheDocument();
    expect(within(revogada).queryByText("Pausada pelo plano")).not.toBeInTheDocument();
    expect(within(revogada).queryByText(VOLTA_COM_O_PLANO)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Perguntas que você pode fazer" })).toBeInTheDocument();
  });
});
