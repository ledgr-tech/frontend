import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErroBackend } from "@/lib/backend";
import { PLANO_SEM_MCP } from "@/lib/conexao-ia";
import type { Papel } from "@/lib/papel";
import { autorizarConexao, carregarConexoesMcp, carregarPedidoDeConexao, recusarConexao, revogarConexaoMcp } from "./acoes";

// a rede é a fronteira; ErroBackend e a tradução dos erros rodam de verdade
const chamarBackend = vi.fn();
const emailDaSessao = vi.fn();
vi.mock("@/lib/backend", async (original) => ({
  ...(await original<typeof import("@/lib/backend")>()),
  chamarBackend: (...args: unknown[]) => chamarBackend(...args),
  emailDaSessao: () => emailDaSessao(),
}));
const conta = vi.hoisted(() => ({ papel: "admin" as Papel }));
vi.mock("../../../../(auth)/acoes", () => ({ contaDaSessao: async () => ({ papel: conta.papel }) }));

const PEDIDO = "Xy_9-abcDEF";
const EMPRESA = "5c0f2a8e-1b3d-4e6f-9a7b-2c4d6e8f0a1b";
const CONEXAO = "8e1d3c5b-7a9f-4b2d-8c6e-0f1a3b5c7d9e";
const VENCIDO = "Este pedido de conexão não vale mais. Volte ao ChatGPT ou ao Claude e conecte de novo.";

beforeEach(() => {
  chamarBackend.mockReset();
  emailDaSessao.mockResolvedValue("ana@x.com");
  conta.papel = "admin";
  vi.stubEnv("LEDGR_API_URL", "https://api.ledgr.test/");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("carregarPedidoDeConexao", () => {
  it("adapta o pedido para a tela", async () => {
    chamarBackend.mockResolvedValueOnce({
      cliente: "Claude",
      origem: { host: "claude.ai", loopback: false },
      escopo: "ledgr.leitura",
      descricao_escopo: "Ler o status das conciliações.",
      expira_em: "2026-10-23T13:10:00Z",
      empresas: [{ id: EMPRESA, razao_social: "Telha Certa Ltda", cnpj: "11222333000181" }],
    });

    expect(await carregarPedidoDeConexao(PEDIDO)).toEqual({
      ok: true,
      dados: {
        cliente: "Claude",
        origem: { host: "claude.ai", loopback: false },
        descricaoEscopo: "Ler o status das conciliações.",
        expiraEm: "2026-10-23T13:10:00Z",
        empresas: [{ id: EMPRESA, razaoSocial: "Telha Certa Ltda", cnpj: "11222333000181" }],
        mcpLiberado: true,
      },
    });
    expect(chamarBackend).toHaveBeenCalledWith(`/conexoes-mcp/pedidos/${PEDIDO}`);
  });

  it("o pedido de uma conta cujo plano não inclui a conexão (backend #323) chega com mcpLiberado falso", async () => {
    chamarBackend.mockResolvedValueOnce({
      cliente: "ChatGPT",
      origem: { host: "chatgpt.com", loopback: false },
      escopo: "ledgr.leitura",
      descricao_escopo: "Ler o status das conciliações.",
      expira_em: "2026-10-23T13:10:00Z",
      empresas: [{ id: EMPRESA, razao_social: "Telha Certa Ltda", cnpj: "11222333000181" }],
      mcp_liberado: false,
    });

    const resposta = await carregarPedidoDeConexao(PEDIDO);
    expect(resposta.ok && resposta.dados.mcpLiberado).toBe(false);
  });

  it("pedido vencido ou já usado (404) diz para conectar de novo", async () => {
    chamarBackend.mockRejectedValueOnce(new ErroBackend(404, "Pedido de conexão não encontrado ou expirado."));

    expect(await carregarPedidoDeConexao(PEDIDO)).toEqual({ ok: false, status: 404, erro: VENCIDO });
  });

  it("não manda ao backend um pedido fora do formato", async () => {
    expect(await carregarPedidoDeConexao("../me")).toMatchObject({ status: 404 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});

describe("autorizarConexao", () => {
  it("manda as empresas em empresa_ids e devolve o endereço de volta do cliente", async () => {
    chamarBackend.mockResolvedValueOnce({ redirecionar_para: "https://claude.ai/api/mcp/auth_callback?code=c&state=s&iss=i" });

    expect(await autorizarConexao(PEDIDO, [EMPRESA])).toEqual({
      ok: true,
      dados: { destino: "https://claude.ai/api/mcp/auth_callback?code=c&state=s&iss=i" },
    });
    expect(chamarBackend).toHaveBeenCalledWith(`/conexoes-mcp/pedidos/${PEDIDO}/aprovar`, {
      method: "POST",
      corpo: { empresa_ids: [EMPRESA] },
    });
  });

  it("manda várias empresas, sem repetir", async () => {
    const OUTRA = "9d2f1a3b-5c6e-4f70-8a91-b2c3d4e5f607";
    chamarBackend.mockResolvedValueOnce({ redirecionar_para: "https://claude.ai/cb?code=c" });

    expect(await autorizarConexao(PEDIDO, [EMPRESA, OUTRA, EMPRESA])).toMatchObject({ ok: true });
    expect(chamarBackend).toHaveBeenCalledWith(`/conexoes-mcp/pedidos/${PEDIDO}/aprovar`, {
      method: "POST",
      corpo: { empresa_ids: [EMPRESA, OUTRA] },
    });
  });

  it("não leva o navegador a um endereço que não seja http(s)", async () => {
    chamarBackend.mockResolvedValueOnce({ redirecionar_para: "javascript:alert(1)" });

    expect(await autorizarConexao(PEDIDO, [EMPRESA])).toMatchObject({ ok: false, status: 502 });
  });

  it("a empresa de outra conta ou removida (404) vira 422 com o nosso texto, para a tela pedir outra escolha", async () => {
    chamarBackend.mockRejectedValueOnce(new ErroBackend(404, "Empresa não encontrada."));

    expect(await autorizarConexao(PEDIDO, [EMPRESA])).toEqual({
      ok: false,
      status: 422,
      erro: "Uma das empresas marcadas não está mais na conta. Recarregue a página e marque de novo.",
    });
  });

  it("o limite de conexões (409) diz onde revogar uma", async () => {
    chamarBackend.mockRejectedValueOnce(new ErroBackend(409, "Limite de conexões ativas."));

    expect(await autorizarConexao(PEDIDO, [EMPRESA])).toMatchObject({ status: 409, erro: expect.stringContaining("Configurações › Conexões") });
  });

  it("o plano sem a conexão (402 plano_sem_mcp, backend #323) diz que ela vem no Padrão e no Avançado", async () => {
    chamarBackend.mockRejectedValueOnce(
      new ErroBackend(402, "O plano da sua conta não inclui a conexão com assistentes de IA.", [], {}, undefined, [], "plano_sem_mcp"),
    );

    expect(await autorizarConexao(PEDIDO, [EMPRESA])).toEqual({ ok: false, status: 402, codigo: "plano_sem_mcp", erro: PLANO_SEM_MCP });
  });

  it("um 402 sem esse código (outro limite de plano) segue com o texto do backend", async () => {
    chamarBackend.mockRejectedValueOnce(new ErroBackend(402, "O plano chegou ao limite de empresas."));

    expect(await autorizarConexao(PEDIDO, [EMPRESA])).toEqual({ ok: false, status: 402, erro: "O plano chegou ao limite de empresas." });
  });

  it("o analista e a demonstração não autorizam, sem chamar o backend", async () => {
    conta.papel = "analista";
    expect(await autorizarConexao(PEDIDO, [EMPRESA])).toMatchObject({ ok: false, status: 403 });

    conta.papel = "gestor";
    vi.stubEnv("LEDGR_CONTA_TESTE_EMAIL", "ana@x.com");
    expect(await autorizarConexao(PEDIDO, [EMPRESA])).toMatchObject({ ok: false, status: 403 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("sem empresa, ou com um id fora do formato, não chama o backend", async () => {
    expect(await autorizarConexao(PEDIDO, [])).toMatchObject({ status: 422, erro: "Marque pelo menos uma empresa para autorizar." });
    expect(await autorizarConexao(PEDIDO, [EMPRESA, "../me"])).toMatchObject({ status: 422 });
    expect(await autorizarConexao(PEDIDO, "x" as unknown as string[])).toMatchObject({ status: 422 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});

describe("recusarConexao", () => {
  it("o analista também recusa, e volta ao cliente com a recusa", async () => {
    conta.papel = "analista";
    chamarBackend.mockResolvedValueOnce({ redirecionar_para: "https://chatgpt.com/connector_platform_oauth_redirect?error=access_denied" });

    expect(await recusarConexao(PEDIDO)).toEqual({
      ok: true,
      dados: { destino: "https://chatgpt.com/connector_platform_oauth_redirect?error=access_denied" },
    });
    expect(chamarBackend).toHaveBeenCalledWith(`/conexoes-mcp/pedidos/${PEDIDO}/recusar`, { method: "POST" });
  });
});

describe("carregarConexoesMcp", () => {
  it("mostra o endereço do conector que o backend publica, e não o host por onde o app fala com ele", async () => {
    chamarBackend.mockImplementation(async (caminho: string) =>
      caminho === "/conexoes-mcp" ? { itens: [] } : { resource: "https://api.ledgrfinance.com.br/mcp", authorization_servers: ["https://api.ledgrfinance.com.br"] },
    );

    expect(await carregarConexoesMcp()).toEqual({ ok: true, dados: { itens: [], endereco: "https://api.ledgrfinance.com.br/mcp" } });
  });

  it("adapta as conexões e diz o endereço do conector", async () => {
    chamarBackend.mockResolvedValueOnce({
      itens: [
        {
          id: CONEXAO,
          cliente: "Claude",
          empresa: { id: EMPRESA, razao_social: "Telha Certa Ltda", nome_exibicao: null },
          empresas: [
            { id: EMPRESA, razao_social: "Telha Certa Ltda", nome_exibicao: null },
            { id: "9d2f1a3b-5c6e-4f70-8a91-b2c3d4e5f607", razao_social: "Obra Firme Ltda", nome_exibicao: "Obra Firme SP" },
          ],
          criada_por: "Ana",
          criado_em: "2026-10-22T12:00:00Z",
          ultimo_uso_em: null,
          revogada_em: null,
        },
      ],
    });

    expect(await carregarConexoesMcp()).toEqual({
      ok: true,
      dados: {
        itens: [
          {
            id: CONEXAO,
            cliente: "Claude",
            empresas: [
              { id: EMPRESA, nome: "Telha Certa Ltda" },
              { id: "9d2f1a3b-5c6e-4f70-8a91-b2c3d4e5f607", nome: "Obra Firme SP" },
            ],
            criadaPor: "Ana",
            criadoEm: "2026-10-22T12:00:00Z",
            ultimoUsoEm: null,
            revogadaEm: null,
            bloqueadaPorPlano: false,
          },
        ],
        endereco: "https://api.ledgr.test/mcp",
      },
    });
  });

  it("a conexão de um backend antes do #281, só com `empresa`, vira uma lista de uma", async () => {
    chamarBackend.mockImplementation(async (caminho: string) =>
      caminho === "/conexoes-mcp"
        ? { itens: [{ id: CONEXAO, cliente: "ChatGPT", empresa: { id: EMPRESA, razao_social: "Telha Certa Ltda" }, criada_por: null, criado_em: "2026-10-22T12:00:00Z", ultimo_uso_em: null, revogada_em: null }] }
        : {},
    );

    const resposta = await carregarConexoesMcp();
    expect(resposta.ok && resposta.dados.itens[0].empresas).toEqual([{ id: EMPRESA, nome: "Telha Certa Ltda" }]);
  });

  it("a conexão parada pelo plano (backend #323) chega com bloqueadaPorPlano; sem o campo, não está parada", async () => {
    const OUTRA = "4b6d8f0a-2c4e-4a6b-9d1f-3e5a7c9b1d2f";
    const conexao = { cliente: "Claude", empresas: [], criada_por: null, criado_em: "2026-10-22T12:00:00Z", ultimo_uso_em: null, revogada_em: null };
    chamarBackend.mockImplementation(async (caminho: string) =>
      caminho === "/conexoes-mcp"
        ? { itens: [{ ...conexao, id: CONEXAO, bloqueada_por_plano: true }, { ...conexao, id: OUTRA }] }
        : {},
    );

    const resposta = await carregarConexoesMcp();
    expect(resposta.ok && resposta.dados.itens.map((item) => [item.id, item.bloqueadaPorPlano])).toEqual([
      [CONEXAO, true],
      [OUTRA, false],
    ]);
  });

  it("com a conexão desligada no backend (404), o 404 chega à tela", async () => {
    chamarBackend.mockRejectedValueOnce(new ErroBackend(404, "Not Found"));

    expect(await carregarConexoesMcp()).toMatchObject({ ok: false, status: 404 });
  });

  it("o analista não lê as conexões", async () => {
    conta.papel = "analista";

    expect(await carregarConexoesMcp()).toMatchObject({ ok: false, status: 403 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});

describe("revogarConexaoMcp", () => {
  it("revoga pelo id, e não manda id sem formato", async () => {
    chamarBackend.mockResolvedValueOnce(undefined);

    expect(await revogarConexaoMcp(CONEXAO)).toEqual({ ok: true, dados: null });
    expect(chamarBackend).toHaveBeenCalledWith(`/conexoes-mcp/${CONEXAO}`, { method: "DELETE" });
    expect(await revogarConexaoMcp("../x")).toMatchObject({ status: 404 });
    expect(chamarBackend).toHaveBeenCalledTimes(1);
  });
});
