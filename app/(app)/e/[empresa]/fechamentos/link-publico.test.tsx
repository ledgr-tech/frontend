import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";
import { ProvedorDaConta } from "../conta";
import { LinkPublico } from "./link-publico";

const listar = vi.fn();
const criar = vi.fn();
const revogar = vi.fn();
const refresh = vi.fn();
vi.mock("./links", () => ({
  listarLinksDoRelatorio: (c: string) => listar(c),
  criarLinkDoRelatorio: (c: string, dias: number, origem: string) => criar(c, dias, origem),
  revogarLinkDoRelatorio: (c: string, id: string) => revogar(c, id),
}));
vi.mock("@/lib/roteador", () => ({
  useRoteador: () => ({ refresh }),
}));

const LINK = { id: "11111111-1111-4111-8111-111111111111", prefixo: "k3Fq9aZx", criadoPor: "Maria", criadoEm: "2026-10-20T12:00:00Z", expiraEm: "2026-11-19T12:00:00Z", ultimoAcessoEm: "2026-10-22T09:10:00Z", acessos: 3, ativo: true };

describe("LinkPublico", () => {
  beforeEach(() => {
    listar.mockReset().mockResolvedValue({ ok: true, dados: [LINK] });
    criar.mockReset();
    revogar.mockReset();
    refresh.mockReset();
  });

  it("lista os links ativos com validade e acessos", async () => {
    render(<LinkPublico competencia="2026-08" />);
    const tabela = await screen.findByRole("table", { name: "Links ativos" });
    expect(tabela).toHaveTextContent("k3Fq9aZx…");
    expect(tabela).toHaveTextContent("19/11/2026");
    expect(tabela).toHaveTextContent("último acesso em 22/10/2026");
  });

  it.each([
    ["resposta 503", () => Promise.resolve({ ok: false, status: 503, erro: "Fora do ar." })],
    ["sem conexão", () => Promise.reject(new Error("rede"))],
  ])("lista que falhou (%s) não some: avisa e tenta de novo", async (_, falha) => {
    listar.mockImplementationOnce(falha);
    render(<LinkPublico competencia="2026-08" />);
    expect(await screen.findByRole("status")).toHaveTextContent("Não foi possível carregar o link para o cliente.");
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByRole("table", { name: "Links ativos" })).toBeInTheDocument();
    // o botão focado saiu da tela: o foco vai ao cartão, não ao começo da página
    expect(screen.getByRole("group", { name: "Link para o cliente" })).toHaveFocus();
  });

  it("enquanto tenta de novo, espera a resposta; se falhar outra vez, avisa de novo e o foco fica no botão", async () => {
    const falha = { ok: false, status: 503, erro: "Fora do ar." };
    let responder: (resposta: unknown) => void = () => {};
    listar.mockResolvedValueOnce(falha).mockReturnValueOnce(new Promise((ok) => { responder = ok; }));
    render(<LinkPublico competencia="2026-08" />);
    const botao = await screen.findByRole("button", { name: "Tentar de novo" });
    await userEvent.click(botao);
    await userEvent.click(botao);
    expect(listar).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status")).toHaveTextContent("Carregando…");
    await act(async () => responder(falha));
    expect(screen.getByRole("status")).toHaveTextContent("Não foi possível carregar o link para o cliente.");
    expect(botao).toHaveFocus();
  });

  it("no celular, a lista rola dentro do cartão e o botão de copiar desce de linha", async () => {
    criar.mockResolvedValue({ ok: true, dados: { link: LINK, endereco: "https://app.exemplo/relatorio#abc" } });
    render(<LinkPublico competencia="2026-08" />);
    expect((await screen.findByRole("table", { name: "Links ativos" })).parentElement).toHaveClass("fech-link-lista");
    await userEvent.click(screen.getByRole("button", { name: "Gerar link" }));
    expect((await screen.findByRole("button", { name: "Copiar link" })).parentElement).toHaveStyle({ flexWrap: "wrap" });
  });

  it("não gera link público na conta inativa, mas mantém a revogação liberada", async () => {
    render(
      <ProvedorDaConta preferencias={null} contaInativa>
        <LinkPublico competencia="2026-08" />
      </ProvedorDaConta>,
    );

    expect(await screen.findByRole("button", { name: "Gerar link" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Revogar o link k3Fq9aZx" })).toBeEnabled();
  });

  it("gera o link com a validade escolhida e mostra o endereço uma vez", async () => {
    criar.mockResolvedValue({ ok: true, dados: { link: { ...LINK, id: "22222222-2222-4222-8222-222222222222", prefixo: "Zp81LmQe", acessos: 0, ultimoAcessoEm: null }, endereco: "https://app.exemplo/relatorio#abc" } });
    const user = userEvent.setup();
    render(<LinkPublico competencia="2026-08" />);
    await user.click(await screen.findByRole("button", { name: "90 dias" }));
    await user.click(screen.getByRole("button", { name: "Gerar link" }));
    expect(criar).toHaveBeenCalledWith("2026-08", 90, window.location.origin);
    expect(await screen.findByLabelText("Link público do relatório")).toHaveValue("https://app.exemplo/relatorio#abc");
    expect(screen.getByRole("table", { name: "Links ativos" })).toHaveTextContent("Zp81LmQe…");
  });

  it("mostra o endereço na caixa da chave da API, sem estilo próprio", async () => {
    criar.mockResolvedValue({ ok: true, dados: { link: { ...LINK, id: "22222222-2222-4222-8222-222222222222", prefixo: "Zp81LmQe", acessos: 0, ultimoAcessoEm: null }, endereco: "https://app.exemplo/relatorio#abc" } });
    const user = userEvent.setup();
    render(<LinkPublico competencia="2026-08" />);
    await user.click(await screen.findByRole("button", { name: "Gerar link" }));
    const caixa = (await screen.findByLabelText("Link público do relatório")).closest('[role="status"]') as HTMLElement;
    expect(caixa).toHaveClass("api-token");
    expect(caixa).not.toHaveAttribute("style");
    expect(caixa).toHaveTextContent("Este endereço não aparece de novo: copie agora.");
    expect(within(caixa).getByRole("button", { name: "Copiar link" })).toBeInTheDocument();
  });

  describe("Copiar mensagem para o cliente", () => {
    // o apelido é do escritório: o cliente só conhece a razão social, a mesma do relatório que ele abre
    const EMPRESA = { id: "33333333-3333-4333-8333-333333333333", razaoSocial: "Telha Certa Ltda", nome: "Telha (cobrar honorários)", cnpj: "12.345.678/0001-90" };
    const copiarMensagem = () => screen.getByRole("button", { name: /^(Copiar mensagem para o cliente|Mensagem copiada)$/ });
    const copiarLink = () => screen.getByRole("button", { name: /^(Copiar link|Link copiado)$/ });

    async function comLinkGerado(empresa?: typeof EMPRESA) {
      criar.mockResolvedValue({ ok: true, dados: { link: { ...LINK, id: "22222222-2222-4222-8222-222222222222", expiraEm: "2026-11-21T02:12:00Z" }, endereco: "https://app.exemplo/relatorio#abc" } });
      const user = userEvent.setup();
      const cartao = <LinkPublico competencia="2026-08" />;
      render(empresa ? <ProvedorDaEmpresa ativa={empresa} empresas={[empresa]}>{cartao}</ProvedorDaEmpresa> : cartao);
      await user.click(await screen.findByRole("button", { name: "Gerar link" }));
      await screen.findByLabelText("Link público do relatório");
      return user;
    }

    it("leva o mês, a razão social, o link e a validade, e nada mais", async () => {
      const user = await comLinkGerado(EMPRESA);
      await user.click(copiarMensagem());
      expect(await navigator.clipboard.readText()).toBe(
        [
          "Olá! O relatório da conciliação bancária de agosto de 2026 da empresa Telha Certa Ltda está pronto.",
          "",
          "Abra pelo link, sem conta nem senha:",
          "https://app.exemplo/relatorio#abc",
          "",
          // o link vence na hora em que foi gerado, não no fim do dia; a hora é a de Brasília
          "O link é válido até 20/11/2026 às 23:12.",
        ].join("\n"),
      );
    });

    it.each([
      ["Maria de Souza 12345678909", "Maria de Souza"],
      ["Maria de Souza - 123.456.789-09", "Maria de Souza"],
      // um CNPJ não é o CPF de ninguém: fica inteiro
      ["Telha Certa Ltda 12345678000190", "Telha Certa Ltda 12345678000190"],
    ])("o CPF que a razão social de alguns MEIs traz no fim não vai na mensagem (%s)", async (razaoSocial, nome) => {
      const user = await comLinkGerado({ ...EMPRESA, razaoSocial });
      await user.click(copiarMensagem());
      expect(await navigator.clipboard.readText()).toContain(` da empresa ${nome} está pronto.\n`);
    });

    it("sem saber a empresa, a mensagem sai sem o nome", async () => {
      const user = await comLinkGerado();
      await user.click(copiarMensagem());
      expect(await navigator.clipboard.readText()).toMatch(/^Olá! O relatório da conciliação bancária de agosto de 2026 está pronto\.\n/);
    });

    it("diz o que foi copiado por último, dentro da região que o leitor de tela anuncia", async () => {
      const user = await comLinkGerado(EMPRESA);
      await user.click(copiarMensagem());
      expect(within(copiarMensagem().closest('[role="status"]') as HTMLElement).getByText("Mensagem copiada")).toBeInTheDocument();
      expect(copiarLink()).toHaveTextContent("Copiar link");

      await user.click(copiarLink());
      expect(await navigator.clipboard.readText()).toBe("https://app.exemplo/relatorio#abc");
      expect(copiarLink()).toHaveTextContent("Link copiado");
      expect(copiarMensagem()).toHaveTextContent("Copiar mensagem para o cliente");
    });

    it("se o navegador não deixar copiar, avisa; copiar depois tira o aviso", async () => {
      const user = await comLinkGerado(EMPRESA);
      vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("negado"));
      await user.click(copiarMensagem());
      expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível copiar. Selecione o endereço e copie à mão.");
      expect(copiarMensagem()).toHaveTextContent("Copiar mensagem para o cliente");

      await user.click(copiarMensagem());
      expect(copiarMensagem()).toHaveTextContent("Mensagem copiada");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  it("revoga só depois da confirmação", async () => {
    revogar.mockResolvedValue({ ok: true, dados: null });
    const user = userEvent.setup();
    render(<LinkPublico competencia="2026-08" />);
    await user.click(await screen.findByRole("button", { name: "Revogar o link k3Fq9aZx" }));
    expect(revogar).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirmar revogação" }));
    expect(revogar).toHaveBeenCalledWith("2026-08", LINK.id);
    expect(screen.queryByRole("table", { name: "Links ativos" })).not.toBeInTheDocument();
  });

  it("revogar outro link mantém o endereço recém-criado", async () => {
    const B = { ...LINK, id: "22222222-2222-4222-8222-222222222222", prefixo: "Zp81LmQe", acessos: 0, ultimoAcessoEm: null };
    criar.mockResolvedValue({ ok: true, dados: { link: B, endereco: "https://x/r/B" } });
    revogar.mockResolvedValue({ ok: true, dados: null });
    const user = userEvent.setup();
    render(<LinkPublico competencia="2026-08" />);

    await user.click(await screen.findByRole("button", { name: "Gerar link" }));
    expect(await screen.findByLabelText("Link público do relatório")).toHaveValue("https://x/r/B");

    await user.click(screen.getByRole("button", { name: "Revogar o link k3Fq9aZx" }));
    await user.click(screen.getByRole("button", { name: "Confirmar revogação" }));

    expect(screen.getByLabelText("Link público do relatório")).toHaveValue("https://x/r/B");

    await user.click(screen.getByRole("button", { name: "Revogar o link Zp81LmQe" }));
    await user.click(screen.getByRole("button", { name: "Confirmar revogação" }));
    expect(screen.queryByLabelText("Link público do relatório")).not.toBeInTheDocument();
  });

  it("404 de mês reaberto mostra o texto e relê a tela", async () => {
    criar.mockResolvedValue({
      ok: false,
      status: 404,
      erro: "Não há fechamento ativo nesta competência.",
      motivo: "mes-reaberto",
    });
    const user = userEvent.setup();
    render(<LinkPublico competencia="2026-08" />);

    await user.click(await screen.findByRole("button", { name: "Gerar link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não há fechamento ativo nesta competência.");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("404 da flag mostra o texto do backend e avisa a mesa", async () => {
    criar.mockResolvedValue({ ok: false, status: 404, erro: "Link público não disponível.", motivo: "sem-rota" });
    const aoFicarSemCriacao = vi.fn();
    const user = userEvent.setup();
    render(<LinkPublico competencia="2026-08" aoFicarSemCriacao={aoFicarSemCriacao} />);

    await user.click(await screen.findByRole("button", { name: "Gerar link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Link público não disponível.");
    expect(aoFicarSemCriacao).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("entrega à mesa o texto do mês reaberto antes de reler a tela", async () => {
    const erro = "Não há fechamento ativo nesta competência.";
    criar.mockResolvedValue({ ok: false, status: 404, erro, motivo: "mes-reaberto" });
    const aoMesReaberto = vi.fn();
    refresh.mockImplementation(() => expect(aoMesReaberto).toHaveBeenCalledExactlyOnceWith(erro));
    const user = userEvent.setup();
    render(<LinkPublico competencia="2026-08" aoMesReaberto={aoMesReaberto} />);

    await user.click(await screen.findByRole("button", { name: "Gerar link" }));

    expect(aoMesReaberto).toHaveBeenCalledExactlyOnceWith(erro);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("sem criação, outro mês sem links não mostra o cartão", async () => {
    listar.mockResolvedValue({ ok: true, dados: [] });
    const { container } = render(<LinkPublico competencia="2026-09" semCriacao />);
    await vi.waitFor(() => expect(listar).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("sem criação, os links ativos ficam para revogar, sem Gerar link", async () => {
    render(<LinkPublico competencia="2026-09" semCriacao />);

    expect(await screen.findByRole("button", { name: "Revogar o link k3Fq9aZx" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Gerar link" })).not.toBeInTheDocument();
  });

  it.each([401, 403, 404])("some quando a lista responde %s, sem oferecer uma tentativa que não adianta", async (status) => {
    listar.mockResolvedValue({ ok: false, status, erro: "Recusado" });
    const { container } = render(<LinkPublico competencia="2026-08" />);
    // a resposta chega ao estado antes de conferir: "carregando" também não mostra nada
    await act(async () => { await listar.mock.results[0].value; });
    expect(container).toBeEmptyDOMElement();
  });
});
