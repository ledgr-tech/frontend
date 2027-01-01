import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErroBackend } from "@/lib/backend";
import { RECUSA_DEMONSTRACAO } from "@/lib/demo";
import { PAPEL_INDISPONIVEL } from "@/lib/papel";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { criarLinkDoRelatorio, listarLinksDoRelatorio, revogarLinkDoRelatorio } from "./links";

const chamarBackend = vi.fn();
const conta = vi.fn();
const email = vi.fn();
vi.mock("@/lib/backend", async (original) => ({
  ...(await original<typeof import("@/lib/backend")>()),
  chamarBackend: (...args: unknown[]) => chamarBackend(...args),
  emailDaSessao: async () => email(),
}));
vi.mock("../../../../(auth)/acoes", () => ({
  contaDaSessao: async () => conta(),
}));

const LINK = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const ORIGEM = "https://app.exemplo.test";
const SO_QUEM_APROVA = "Só o admin ou o gestor criam e revogam o link do relatório.";
const DO_BACKEND = {
  id: LINK, prefixo: "lk_ab12", criado_por: "Ana", criado_em: "2026-09-30T13:12:00Z", expira_em: "2026-10-30T13:12:00Z",
  ultimo_acesso_em: null, acessos: 0, ativo: true,
};
const NA_TELA = {
  id: LINK, prefixo: "lk_ab12", criadoPor: "Ana", criadoEm: "2026-09-30T13:12:00Z", expiraEm: "2026-10-30T13:12:00Z",
  ultimoAcessoEm: null, acessos: 0, ativo: true,
};

beforeEach(() => {
  chamarBackend.mockReset();
  conta.mockReset().mockReturnValue({ papel: "gestor" });
  email.mockReset().mockReturnValue("gestor@exemplo.test");
  vi.stubEnv("LEDGR_CONTA_TESTE_EMAIL", "demo@exemplo.test");
});
afterEach(() => vi.unstubAllEnvs());

const criar = () => criarLinkDoRelatorio("2026-08", 30, ORIGEM);
const revogar = () => revogarLinkDoRelatorio("2026-08", LINK);
const listar = () => listarLinksDoRelatorio("2026-08");

describe("quem pode", () => {
  it.each([["listar", listar], ["criar", criar], ["revogar", revogar]])("o analista não consegue %s, e o backend nem é chamado", async (_, acao) => {
    conta.mockReturnValue({ papel: "analista" });
    expect(await acao()).toEqual({ ok: false, status: 403, erro: SO_QUEM_APROVA });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("sem conseguir ler o papel, a recusa não diz que a pessoa não pode", async () => {
    conta.mockReturnValue({ papel: "analista", indisponivel: true });
    expect(await criar()).toEqual({ ok: false, status: 503, erro: PAPEL_INDISPONIVEL });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it.each([["criar", criar], ["revogar", revogar]])("a demonstração não consegue %s", async (_, acao) => {
    email.mockReturnValue("Demo@exemplo.test");
    expect(await acao()).toEqual({ ok: false, status: 403, erro: RECUSA_DEMONSTRACAO });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("a demonstração lê a lista, que não muda nada", async () => {
    email.mockReturnValue("demo@exemplo.test");
    chamarBackend.mockResolvedValue({ itens: [DO_BACKEND] });
    expect(await listar()).toEqual({ ok: true, dados: [NA_TELA] });
  });
});

describe("o que é pedido", () => {
  it.each(["2026-13", "2026-8", "../admin", ""])("competência %j não chega ao endereço do backend", async (competencia) => {
    expect(await listarLinksDoRelatorio(competencia)).toMatchObject({ ok: false, status: 404 });
    expect(await criarLinkDoRelatorio(competencia, 30, ORIGEM)).toMatchObject({ ok: false, status: 404 });
    expect(await revogarLinkDoRelatorio(competencia, LINK)).toMatchObject({ ok: false, status: 404 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("id que não é UUID não é revogado", async () => {
    expect(await revogarLinkDoRelatorio("2026-08", "../../empresas")).toEqual({ ok: false, status: 404, erro: "Link não encontrado." });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it.each([0, 91, 1.5, NaN])("validade de %s dias é recusada", async (dias) => {
    expect(await criarLinkDoRelatorio("2026-08", dias, ORIGEM)).toEqual({ ok: false, status: 422, erro: "A validade vai de 1 a 90 dias." });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("cria com o token só no fragmento do endereço", async () => {
    chamarBackend.mockResolvedValue({ ...DO_BACKEND, token: "segredo" });
    expect(await criarLinkDoRelatorio("2026-08", 30, `${ORIGEM}/`)).toEqual({
      ok: true, dados: { link: NA_TELA, endereco: `${ORIGEM}/relatorio#segredo` },
    });
  });

  it("revoga pelo id", async () => {
    chamarBackend.mockResolvedValue(null);
    expect(await revogar()).toEqual({ ok: true, dados: null });
    expect(chamarBackend).toHaveBeenCalledExactlyOnceWith(`/fechamentos/2026-08/links/${LINK}`, { method: "DELETE" });
  });
});

describe("quando o backend recusa ou não responde", () => {
  it.each([
    { texto: "Não há fechamento ativo nesta competência.", motivo: "mes-reaberto" },
    { texto: "Link público não disponível.", motivo: "sem-rota" },
  ])("distingue o 404 de $motivo pelo texto do backend", async ({ texto, motivo }) => {
    chamarBackend.mockRejectedValue(new ErroBackend(404, texto));
    expect(await criar()).toEqual({ ok: false, status: 404, erro: texto, motivo });
    expect(chamarBackend).toHaveBeenCalledExactlyOnceWith("/fechamentos/2026-08/links", {
      method: "POST", corpo: { validade_dias: 30 },
    });
  });

  it.each([
    [401, "Sua sessão expirou. Entre de novo para continuar."],
    [403, SO_QUEM_APROVA],
    [409, "detalhe do backend"],
    [429, "Muitas tentativas seguidas. Espere um minuto e tente de novo."],
  ])("traduz o %i", async (status, erro) => {
    chamarBackend.mockRejectedValue(new ErroBackend(status, "detalhe do backend"));
    for (const acao of [listar, criar, revogar]) expect(await acao()).toEqual({ ok: false, status, erro });
  });

  it("a conta inativa fica com o texto do backend", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(403, "A conta está inativa.", [], {}, undefined, [], "conta_inativa"));
    expect(await criar()).toEqual({ ok: false, status: 403, erro: "A conta está inativa." });
  });

  it("sem resposta, nada é dado como feito", async () => {
    chamarBackend.mockRejectedValue(new Error("fetch failed"));
    for (const acao of [listar, criar, revogar]) expect(await acao()).toEqual({ ok: false, status: 0, erro: SEM_SERVIDOR });
  });
});
