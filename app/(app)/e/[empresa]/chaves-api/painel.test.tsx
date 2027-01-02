import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProvedorDaConta } from "../conta";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { quadroAntesDoReact } from "@/tests/quadro-adiantado";
import type { Resultado } from "../conciliacoes/acoes";
import type { ChaveApi, ChavesDaApi } from "./acoes";
import { PainelDeChavesApi } from "./painel";

const carregarChavesApi = vi.fn<() => Promise<Resultado<ChavesDaApi>>>();
const criarChaveApi = vi.fn<(nome: string, empresaId: string | null) => Promise<Resultado<{ chave: ChaveApi; token: string }>>>();
const revogarChaveApi = vi.fn<(id: string) => Promise<Resultado<null>>>();
vi.mock("./acoes", () => ({
  carregarChavesApi: () => carregarChavesApi(),
  criarChaveApi: (nome: string, empresaId: string | null) => criarChaveApi(nome, empresaId),
  revogarChaveApi: (id: string) => revogarChaveApi(id),
}));

const TELHA = { id: "e-telha", razaoSocial: "Telha Certa Ltda", nome: "Telha Certa", cnpj: "11222333000181" };
const OBRA = { id: "e-obra", razaoSocial: "Obra Firme Ltda", nome: "Obra Firme Ltda", cnpj: "11444777000161" };

const chave: ChaveApi = {
  id: "k1",
  nome: "Planilha do financeiro",
  prefixo: "Ab12Cd34",
  empresa: { id: TELHA.id, razaoSocial: TELHA.razaoSocial },
  criadaPor: "Ana",
  criadoEm: "2026-10-22T12:00:00Z",
  ultimoUsoEm: null,
  revogadaEm: null,
};

function abrir() {
  render(
    <ProvedorDaEmpresa ativa={TELHA} empresas={[TELHA, OBRA]}>
      <PainelDeChavesApi />
    </ProvedorDaEmpresa>,
  );
}

beforeEach(() => {
  carregarChavesApi.mockReset();
  criarChaveApi.mockReset();
  revogarChaveApi.mockReset();
  carregarChavesApi.mockResolvedValue({ ok: true, dados: { itens: [chave], endereco: "https://api.ledgr.test" } });
});

describe("PainelDeChavesApi", () => {
  it("lista as chaves com o prefixo, o escopo e o uso, e liga a documentação", async () => {
    abrir();

    const lista = await screen.findByRole("list", { name: "Chaves da API" });
    expect(within(lista).getByText("Planilha do financeiro")).toBeInTheDocument();
    expect(within(lista).getByText("ledgr_Ab12Cd34…")).toBeInTheDocument();
    expect(lista).toHaveTextContent("Telha Certa Ltda");
    expect(lista).toHaveTextContent(/Criada por Ana em .* · nunca usada/);
    expect(screen.getByRole("link", { name: "OpenAPI" })).toHaveAttribute("href", "https://api.ledgr.test/v1/openapi.json");
    expect(screen.getByRole("link", { name: "llms.txt" })).toHaveAttribute("href", "https://api.ledgr.test/llms.txt");
  });

  it("desliga a criação de chaves na conta inativa e mantém a revogação liberada", async () => {
    render(
      <ProvedorDaConta preferencias={null} contaInativa>
        <ProvedorDaEmpresa ativa={TELHA} empresas={[TELHA, OBRA]}>
          <PainelDeChavesApi />
        </ProvedorDaEmpresa>
      </ProvedorDaConta>,
    );

    expect(await screen.findByRole("button", { name: "Criar chave" })).toBeDisabled();
    expect(screen.getByText(/Conta inativa: você pode consultar e exportar/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revogar" })).toBeEnabled();
  });

  it("cria a chave da empresa ativa por padrão e mostra o token uma vez só", async () => {
    criarChaveApi.mockResolvedValue({
      ok: true,
      dados: { chave: { ...chave, id: "k2", nome: "Power BI" }, token: "ledgr_novo-token" },
    });
    const user = userEvent.setup();
    abrir();

    await user.click(await screen.findByRole("button", { name: "Criar chave" }));
    const escopo = screen.getByLabelText("Empresas que a chave lê");
    expect(escopo).toHaveValue(TELHA.id);
    expect(within(escopo).getByRole("option", { name: "Telha Certa" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Nome"), "Power BI");
    await user.click(screen.getByRole("button", { name: "Criar chave" }));

    expect(criarChaveApi).toHaveBeenCalledWith("Power BI", TELHA.id);
    const aviso = screen.getByRole("status");
    expect(aviso).toHaveTextContent("Chave “Power BI” criada");
    expect(within(aviso).getByText("ledgr_novo-token")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Chaves da API" })).getAllByRole("listitem")).toHaveLength(2);

    await user.click(within(aviso).getByRole("button", { name: "Já guardei" }));
    expect(screen.queryByText("ledgr_novo-token")).not.toBeInTheDocument();
  });

  it("sem permissão de copiar, deixa a chave selecionada e diz para usar Ctrl+C", async () => {
    criarChaveApi.mockResolvedValue({ ok: true, dados: { chave, token: "ledgr_t" } });
    const user = userEvent.setup();
    abrir();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("negado")) },
    });

    await user.click(await screen.findByRole("button", { name: "Criar chave" }));
    await user.type(screen.getByLabelText("Nome"), "Planilha");
    await user.click(screen.getByRole("button", { name: "Criar chave" }));
    await user.click(screen.getByRole("button", { name: "Copiar chave" }));

    expect(await screen.findByText(/use Ctrl\+C/)).toBeInTheDocument();
    expect(window.getSelection()?.toString()).toBe("ledgr_t");
  });

  it("todas as empresas do escritório vai sem empresa", async () => {
    criarChaveApi.mockResolvedValue({ ok: true, dados: { chave: { ...chave, empresa: null }, token: "ledgr_t" } });
    const user = userEvent.setup();
    abrir();

    await user.click(await screen.findByRole("button", { name: "Criar chave" }));
    await user.type(screen.getByLabelText("Nome"), "Integração");
    await user.selectOptions(screen.getByLabelText("Empresas que a chave lê"), "Todas as empresas do escritório");
    await user.click(screen.getByRole("button", { name: "Criar chave" }));

    expect(criarChaveApi).toHaveBeenCalledWith("Integração", null);
  });

  it("sem nome não chama o servidor, e o erro do servidor fica no formulário", async () => {
    criarChaveApi.mockResolvedValue({ ok: false, status: 409, erro: "Sua conta já tem 10 chaves ativas. Revogue uma antes de criar outra." });
    const user = userEvent.setup();
    abrir();

    await user.click(await screen.findByRole("button", { name: "Criar chave" }));
    await user.click(screen.getByRole("button", { name: "Criar chave" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Dê um nome à chave");
    expect(criarChaveApi).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Nome"), "Mais uma");
    await user.click(screen.getByRole("button", { name: "Criar chave" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("10 chaves ativas");
  });

  it.each([
    ["o backend recusa", () => carregarChavesApi.mockResolvedValueOnce({ ok: false, status: 503, erro: "Fora do ar." }), "Fora do ar."],
    ["a action nem chega ao servidor", () => carregarChavesApi.mockRejectedValueOnce(new Error("Failed to fetch")), SEM_SERVIDOR],
  ])("%s: diz por que as chaves não carregaram e tenta de novo", async (_caso, falhar, texto) => {
    falhar();
    const user = userEvent.setup();
    abrir();

    expect(await screen.findByRole("alert")).toHaveTextContent(texto);
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }));

    expect(await screen.findByRole("list", { name: "Chaves da API" })).toHaveTextContent("Planilha do financeiro");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(carregarChavesApi).toHaveBeenCalledTimes(2);
  });

  it("as revogadas ficam recolhidas, e abrem para consultar", async () => {
    const revogada = (id: string, nome: string) => ({ ...chave, id, nome, revogadaEm: "2026-11-02T12:00:00Z" });
    carregarChavesApi.mockResolvedValue({
      ok: true,
      dados: { itens: [revogada("k8", "BI antigo"), chave, revogada("k9", "Script de teste")], endereco: null },
    });
    const user = userEvent.setup();
    abrir();

    const ativas = await screen.findByRole("list", { name: "Chaves da API" });
    expect(within(ativas).getAllByRole("listitem")).toHaveLength(1);
    const resumo = screen.getByText("2 chaves revogadas");
    expect(screen.getByText("BI antigo")).not.toBeVisible();

    await user.click(resumo);
    const lista = within(screen.getByRole("list", { name: "Chaves revogadas" })).getAllByRole("listitem");
    expect(lista).toHaveLength(2);
    expect(lista[0]).toBeVisible();
    expect(lista[0]).toHaveTextContent(/BI antigo.*revogada em 02\/11\/2026/);
  });

  it("só com chaves revogadas, não diz que nunca houve uma", async () => {
    carregarChavesApi.mockResolvedValue({
      ok: true,
      dados: { itens: [{ ...chave, revogadaEm: "2026-11-02T12:00:00Z" }], endereco: null },
    });
    abrir();
    expect(await screen.findByText(/^Nenhuma chave ativa\./)).toBeInTheDocument();
    expect(screen.getByText("1 chave revogada")).toBeInTheDocument();
  });

  it("revoga depois de confirmar, avisa, e a chave vai para as revogadas", async () => {
    revogarChaveApi.mockResolvedValue({ ok: true, dados: null });
    const user = userEvent.setup();
    abrir();

    await user.click(await screen.findByRole("button", { name: "Revogar" }));
    const confirmar = screen.getByRole("group", { name: "Revogar Planilha do financeiro" });
    expect(confirmar).toHaveTextContent("perde o acesso na hora");
    await user.click(within(confirmar).getByRole("button", { name: "Revogar" }));

    expect(revogarChaveApi).toHaveBeenCalledWith("k1");
    expect(await screen.findByRole("status")).toHaveTextContent("Chave “Planilha do financeiro” revogada.");
    expect(within(screen.getByText("1 chave revogada").closest("details")!).getByText("Revogada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Revogar" })).not.toBeInTheDocument();
  });

  it("criar e revogar não perdem o foco", async () => {
    criarChaveApi.mockResolvedValueOnce({ ok: false, status: 503, erro: "Fora do ar." }).mockResolvedValueOnce({
      ok: true,
      dados: { chave: { ...chave, id: "k2", nome: "Power BI" }, token: "ledgr_novo-token" },
    });
    revogarChaveApi.mockResolvedValueOnce({ ok: false, status: 503, erro: "Fora do ar." }).mockResolvedValueOnce({ ok: true, dados: null });
    const user = userEvent.setup();
    abrir();
    const criar = () => screen.getByRole("button", { name: "Criar chave" });

    await user.click(await screen.findByRole("button", { name: "Criar chave" }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(criar()).toHaveFocus());

    await user.click(criar());
    await user.type(screen.getByLabelText("Nome"), "Power BI");
    await user.click(criar());
    await waitFor(() => expect(screen.getByLabelText("Nome")).toHaveFocus());
    await user.click(criar());
    expect(await screen.findByRole("button", { name: "Copiar chave" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Já guardei" }));
    await waitFor(() => expect(criar()).toHaveFocus());

    const linha = within(screen.getByText("Planilha do financeiro").closest("li")!);
    await user.click(linha.getByRole("button", { name: "Revogar" }));
    expect(linha.getByRole("button", { name: "Cancelar" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(linha.getByRole("button", { name: "Revogar" })).toHaveFocus());

    await user.click(linha.getByRole("button", { name: "Revogar" }));
    await user.click(linha.getByRole("button", { name: "Revogar" }));
    await waitFor(() => expect(linha.getByRole("button", { name: "Cancelar" })).toHaveFocus());
    await user.click(linha.getByRole("button", { name: "Revogar" }));
    await waitFor(() => expect(screen.getByText("Chave “Planilha do financeiro” revogada.")).toHaveFocus());
  });

  it("com a resposta lenta, a falha devolve o foco ao nome, ao criar, e ao Cancelar, ao revogar", async () => {
    const criacao = Promise.withResolvers<Resultado<{ chave: ChaveApi; token: string }>>();
    const revogacao = Promise.withResolvers<Resultado<null>>();
    criarChaveApi.mockReturnValueOnce(criacao.promise);
    revogarChaveApi.mockReturnValueOnce(revogacao.promise);
    const user = userEvent.setup();
    abrir();
    await user.click(await screen.findByRole("button", { name: "Criar chave" }));
    await user.type(screen.getByLabelText("Nome"), "Power BI");
    await user.click(screen.getByRole("button", { name: "Criar chave" }));
    const linha = within(screen.getByText("Planilha do financeiro").closest("li")!);

    quadroAntesDoReact();
    await act(async () => criacao.resolve({ ok: false, status: 503, erro: "Fora do ar." }));
    expect(screen.getByLabelText("Nome")).toHaveFocus();

    await user.click(linha.getByRole("button", { name: "Revogar" }));
    await user.click(linha.getByRole("button", { name: "Revogar" }));
    await act(async () => revogacao.resolve({ ok: false, status: 503, erro: "Fora do ar." }));
    expect(linha.getByRole("button", { name: "Cancelar" })).toHaveFocus();
  });

  it("depois da décima chave, o foco vai ao motivo de não dar para criar outra", async () => {
    carregarChavesApi.mockResolvedValue({
      ok: true,
      dados: { itens: Array.from({ length: 9 }, (_, i) => ({ ...chave, id: `n${i}` })), endereco: null },
    });
    criarChaveApi.mockResolvedValue({ ok: true, dados: { chave: { ...chave, id: "k10", nome: "Power BI" }, token: "ledgr_novo-token" } });
    const user = userEvent.setup();
    abrir();
    await user.click(await screen.findByRole("button", { name: "Criar chave" }));
    await user.type(screen.getByLabelText("Nome"), "Power BI");
    await user.click(screen.getByRole("button", { name: "Criar chave" }));
    await user.click(await screen.findByRole("button", { name: "Já guardei" }));
    await waitFor(() => expect(screen.getByText(/já tem 10 chaves ativas/)).toHaveFocus());
  });

  it("com 10 ativas o botão de criar desliga e diz por quê", async () => {
    carregarChavesApi.mockResolvedValue({
      ok: true,
      dados: { itens: Array.from({ length: 10 }, (_, i) => ({ ...chave, id: `k${i}` })), endereco: null },
    });
    abrir();

    expect(await screen.findByRole("button", { name: "Criar chave" })).toBeDisabled();
    expect(screen.getByText(/já tem 10 chaves ativas/)).toBeInTheDocument();
  });

  it("um backend sem a rota (404) diz que a API ainda não está disponível", async () => {
    carregarChavesApi.mockResolvedValue({ ok: false, status: 404, erro: "Not Found" });
    abrir();

    expect(await screen.findByText("A API pública ainda não está disponível nesta conta.")).toBeInTheDocument();
  });

  it("a segunda chave criada começa sem 'Copiada'", async () => {
    criarChaveApi
      .mockResolvedValueOnce({ ok: true, dados: { chave: { ...chave, id: "k2", nome: "Chave A" }, token: "ledgr_a" } })
      .mockResolvedValueOnce({ ok: true, dados: { chave: { ...chave, id: "k3", nome: "Chave B" }, token: "ledgr_b" } });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.resolve() },
    });
    const user = userEvent.setup();
    abrir();

    await user.click(await screen.findByRole("button", { name: "Criar chave" }));
    await user.type(screen.getByLabelText("Nome"), "Chave A");
    await user.click(screen.getByRole("button", { name: "Criar chave" }));
    await user.click(screen.getByRole("button", { name: "Copiar chave" }));
    expect(await screen.findByRole("button", { name: "Copiada" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Criar chave" }));
    await user.type(screen.getByLabelText("Nome"), "Chave B");
    await user.click(screen.getByRole("button", { name: "Criar chave" }));

    expect(screen.getByRole("button", { name: "Copiar chave" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copiada" })).not.toBeInTheDocument();
  });

  it("revogar duas chaves seguidas deixa as duas revogadas", async () => {
    let resolverPrimeira!: (valor: Resultado<null>) => void;
    let resolverSegunda!: (valor: Resultado<null>) => void;
    const primeira = new Promise<Resultado<null>>((resolve) => { resolverPrimeira = resolve; });
    const segunda = new Promise<Resultado<null>>((resolve) => { resolverSegunda = resolve; });
    carregarChavesApi.mockResolvedValue({
      ok: true,
      dados: {
        itens: [
          { ...chave, id: "k1", nome: "Chave 1" },
          { ...chave, id: "k2", nome: "Chave 2" },
        ],
        endereco: null,
      },
    });
    revogarChaveApi.mockReturnValueOnce(primeira).mockReturnValueOnce(segunda);
    const user = userEvent.setup();
    abrir();

    const linhas = within(await screen.findByRole("list", { name: "Chaves da API" })).getAllByRole("listitem");
    await user.click(within(linhas[0]).getByRole("button", { name: "Revogar" }));
    await user.click(within(linhas[0]).getByRole("button", { name: "Revogar" }));
    await user.click(within(linhas[1]).getByRole("button", { name: "Revogar" }));
    await user.click(within(linhas[1]).getByRole("button", { name: "Revogar" }));

    resolverSegunda({ ok: true, dados: null });
    await Promise.resolve();
    resolverPrimeira({ ok: true, dados: null });

    expect((await screen.findAllByText("Revogada"))).toHaveLength(2);
  });
});
