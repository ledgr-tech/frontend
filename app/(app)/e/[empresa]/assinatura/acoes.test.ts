import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErroBackend } from "@/lib/backend";
import { RECUSA_DEMONSTRACAO } from "@/lib/demo";
import type { Papel } from "@/lib/papel";
import { urlDeCheckoutValida, urlDoPortalValida } from "@/lib/assinatura";
import { abrirPortal, carregarPrecos, precosDaAssinatura, iniciarCheckout, mudouAssinatura, resgatarCodigo } from "./acoes";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";

// a rede é a fronteira; ErroBackend e a tradução dos erros rodam de verdade
const chamarBackend = vi.fn();
const emailDaSessao = vi.fn();
vi.mock("@/lib/backend", async (original) => ({
  ...(await original<typeof import("@/lib/backend")>()),
  chamarBackend: (...args: unknown[]) => chamarBackend(...args),
  emailDaSessao: () => emailDaSessao(),
}));
const conta = vi.hoisted(() => ({ papel: "admin" as Papel }));
const sessao = vi.hoisted(() => vi.fn());
vi.mock("../../../../(auth)/acoes", () => ({ contaDaSessao: sessao }));
// fora do Next não há cache: a função roda direto, e as opções ficam guardadas para o teste
const emCache = vi.hoisted(() => ({ opcoes: [] as unknown[] }));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown, chave: string[], opcoes: unknown) => {
    emCache.opcoes.push({ chave, opcoes });
    return fn;
  },
}));

const STRIPE = "https://checkout.stripe.com/c/pay/cs_test_123";

beforeEach(() => {
  chamarBackend.mockReset();
  emailDaSessao.mockResolvedValue("ana@x.com");
  conta.papel = "admin";
  sessao.mockReset().mockImplementation(async () => ({ papel: conta.papel }));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("mudouAssinatura", () => {
  it("não pede o catálogo nem atualiza a tela enquanto a conta continua igual ou indisponível", async () => {
    sessao.mockResolvedValueOnce({ cobrancaHabilitada: true, assinatura: { situacao: "teste", cobranca: null } });
    expect(await mudouAssinatura("teste")).toBe(false);
    sessao.mockResolvedValueOnce({ indisponivel: true, cobrancaHabilitada: false });
    expect(await mudouAssinatura("teste")).toBe(false);
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("pede a releitura quando muda a situação, surge uma cobrança ou a função é desligada", async () => {
    sessao.mockResolvedValue({ cobrancaHabilitada: true, assinatura: { situacao: "pagamento_pendente", cobranca: {} } });
    expect(await mudouAssinatura("teste")).toBe(true);
    expect(await mudouAssinatura("pagamento_pendente")).toBe(true);
    sessao.mockResolvedValueOnce({ cobrancaHabilitada: false });
    expect(await mudouAssinatura("teste")).toBe(true);
  });
});

describe("carregarPrecos", () => {
  it("lê a rota pública e adapta", async () => {
    chamarBackend.mockResolvedValueOnce([{ plano: "essencial", periodo: "mensal", valor_centavos: 14900, moeda: "brl" }]);
    expect(await carregarPrecos()).toEqual([
      { plano: "essencial", periodo: "mensal", centavos: 14900, valor: "R$ 149,00", porMes: null, desconto: null, conciliacoesPorMes: null, empresas: null, usuarios: null },
    ]);
    expect(chamarBackend).toHaveBeenCalledWith("/assinatura/precos", { publica: true });
  });

  it("para a landing, guarda 10 minutos (o 'sem preços' também) e espera o backend no máximo 3 s", async () => {
    // o resultado inteiro vai para o unstable_cache, porque o cache do fetch não guarda o 503 da cobrança desligada
    expect(emCache.opcoes).toEqual([{ chave: ["precos-da-landing"], opcoes: { revalidate: 600 } }]);
    chamarBackend.mockRejectedValueOnce(new ErroBackend(503, "Cobrança indisponível."));
    expect(await carregarPrecos(true)).toBeNull();
    expect(chamarBackend).toHaveBeenCalledWith("/assinatura/precos", { publica: true, next: { revalidate: 600 }, signal: expect.any(AbortSignal) });
  });

  it("com a cobrança desligada (503) ou qualquer falha, devolve null", async () => {
    chamarBackend.mockRejectedValueOnce(new ErroBackend(503, "Cobrança indisponível."));
    expect(await carregarPrecos()).toBeNull();
    chamarBackend.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await carregarPrecos()).toBeNull();
  });
});

describe("precosDaAssinatura (#F8 da verificação de 23/12)", () => {
  it("lê os preços na hora, como o carregarPrecos", async () => {
    chamarBackend.mockResolvedValueOnce([{ plano: "essencial", periodo: "mensal", valor_centavos: 14900, moeda: "brl" }]);
    expect(await precosDaAssinatura()).toMatchObject([{ plano: "essencial", valor: "R$ 149,00" }]);
    expect(chamarBackend).toHaveBeenCalledWith("/assinatura/precos", { publica: true });
  });

  it("a cobrança desligada (503 com o texto do backend) e a rota que não existe (404) são null", async () => {
    chamarBackend.mockRejectedValueOnce(new ErroBackend(503, "Cobrança indisponível."));
    expect(await precosDaAssinatura()).toBeNull();
    chamarBackend.mockRejectedValueOnce(new ErroBackend(404, "Not Found"));
    expect(await precosDaAssinatura()).toBeNull();
  });

  it.each([
    ["o servidor fora", new TypeError("fetch failed")],
    ["a Stripe fora (502)", new ErroBackend(502, "A Stripe não respondeu.")],
    ["o limite de pedidos (429)", new ErroBackend(429, "Muitas tentativas.", [], {}, 30)],
    ["a primeira carga em andamento (503 com Retry-After)", new ErroBackend(503, "Carregando os preços.", [], {}, 2)],
    ["o proxy no lugar do backend (503 sem corpo)", new ErroBackend(503, "O servidor respondeu 503.")],
  ])("%s é falha, não cobrança desligada", async (_, erro) => {
    chamarBackend.mockRejectedValueOnce(erro);
    expect(await precosDaAssinatura()).toBe("falhou");
  });
});

describe("iniciarCheckout", () => {
  it("pede a sessão de checkout com o plano e o período e devolve a url", async () => {
    chamarBackend.mockResolvedValueOnce({ url: STRIPE });
    expect(await iniciarCheckout("padrao", "anual")).toEqual({ ok: true, dados: { url: STRIPE } });
    expect(chamarBackend).toHaveBeenCalledWith("/assinatura/checkout", { method: "POST", corpo: { plano: "padrao", periodo: "anual" } });
  });

  it("recusa plano ou período fora da lista sem chamar o backend", async () => {
    const recusa = { ok: false, status: 422, erro: "Esse plano não está disponível." };
    expect(await iniciarCheckout("volume" as never, "mensal")).toEqual(recusa);
    expect(await iniciarCheckout("padrao", "bienal" as never)).toEqual(recusa);
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("só o administrador assina, e a demonstração não assina", async () => {
    conta.papel = "gestor";
    expect(await iniciarCheckout("padrao", "mensal")).toEqual({ ok: false, status: 403, erro: "Só o administrador do escritório assina." });
    conta.papel = "admin";
    vi.stubEnv("LEDGR_CONTA_TESTE_EMAIL", "demo@ledgr.app");
    emailDaSessao.mockResolvedValue("demo@ledgr.app");
    const demo = await iniciarCheckout("padrao", "mensal");
    expect(demo).toMatchObject({ ok: false, status: 403 });
    expect(chamarBackend).not.toHaveBeenCalled();
    if (!demo.ok) expect(demo.erro).toBe(RECUSA_DEMONSTRACAO);
  });

  it.each([
    [new ErroBackend(409, "Sua conta já tem uma assinatura."), 409, "Sua conta já tem uma assinatura."],
    [new ErroBackend(503, "Cobrança desligada."), 503, "A assinatura não está disponível agora. Tente de novo mais tarde."],
    [new ErroBackend(502, "O servidor respondeu 502."), 502, "A assinatura não está disponível agora. Tente de novo mais tarde."],
    [new ErroBackend(429, "Limite.", [], {}, 120), 429, "Muitas tentativas. Tente de novo em 2 minutos."],
    [new ErroBackend(429, "Limite.", [], {}, 30), 429, "Muitas tentativas. Tente de novo em 1 minuto."],
    [new ErroBackend(401, "Sessão expirada."), 401, "Sua sessão expirou. Entre de novo para continuar."],
    [new ErroBackend(403, "Proibido."), 403, "Só o administrador do escritório assina."],
    [new ErroBackend(403, "Sua conta está inativa.", [], {}, undefined, [], "conta_inativa"), 403, "Sua conta está inativa."],
    [new ErroBackend(422, "Inválido."), 422, "Esse plano não está disponível."],
    [new TypeError("fetch failed"), 0, SEM_SERVIDOR],
  ])("traduz o erro %#", async (erro, status, texto) => {
    chamarBackend.mockRejectedValueOnce(erro);
    expect(await iniciarCheckout("padrao", "mensal")).toEqual({ ok: false, status, erro: texto });
  });

  it("não devolve uma url que não seja da Stripe", async () => {
    chamarBackend.mockResolvedValueOnce({ url: "https://evil.example/x" });
    expect(await iniciarCheckout("padrao", "mensal")).toEqual({
      ok: false,
      status: 502,
      erro: "A assinatura não está disponível agora. Tente de novo mais tarde.",
    });
  });
});

describe("urlDeCheckoutValida", () => {
  it("aceita o checkout da Stripe e, fora de produção, a volta do backend-fake", () => {
    expect(urlDeCheckoutValida(STRIPE, true)).toBe(true);
    expect(urlDeCheckoutValida("https://checkout.stripe.com.evil.example/x", true)).toBe(false);
    expect(urlDeCheckoutValida("http://checkout.stripe.com/x", true)).toBe(false);
    expect(urlDeCheckoutValida("/assinatura?checkout=sucesso", true)).toBe(false);
    expect(urlDeCheckoutValida("/assinatura?checkout=sucesso", false)).toBe(true);
    expect(urlDeCheckoutValida("//evil.example/assinatura?checkout=sucesso", false)).toBe(false);
  });
});

const INDISPONIVEL = "A assinatura não está disponível agora. Tente de novo mais tarde.";
const PORTAL = "https://billing.stripe.com/p/session/test_123";

describe("abrirPortal", () => {
  it("pede a sessão do portal, sem corpo, e devolve a url", async () => {
    chamarBackend.mockResolvedValueOnce({ url: PORTAL });
    expect(await abrirPortal()).toEqual({ ok: true, dados: { url: PORTAL } });
    expect(chamarBackend).toHaveBeenCalledWith("/assinatura/portal", { method: "POST" });
  });

  it("só o administrador gerencia, e a demonstração não abre o portal", async () => {
    conta.papel = "gestor";
    expect(await abrirPortal()).toEqual({ ok: false, status: 403, erro: "Só o administrador do escritório gerencia a assinatura." });
    conta.papel = "admin";
    vi.stubEnv("LEDGR_CONTA_TESTE_EMAIL", "demo@ledgr.app");
    emailDaSessao.mockResolvedValue("demo@ledgr.app");
    expect(await abrirPortal()).toEqual({ ok: false, status: 403, erro: RECUSA_DEMONSTRACAO });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it.each([
    [new ErroBackend(409, "Sua conta ainda não tem assinatura para gerenciar."), 409, "Sua conta ainda não tem assinatura para gerenciar."],
    [new ErroBackend(403, "Proibido."), 403, "Só o administrador do escritório gerencia a assinatura."],
    [new ErroBackend(429, "Limite.", [], {}, 60), 429, "Muitas tentativas. Tente de novo em 1 minuto."],
    [new ErroBackend(503, "Cobrança desligada."), 503, INDISPONIVEL],
    [new ErroBackend(502, "Não foi possível falar com a Stripe agora. Tente de novo em instantes."), 502, "Não foi possível falar com a Stripe agora. Tente de novo em instantes."],
    [new ErroBackend(502, "O servidor respondeu 502."), 502, INDISPONIVEL],
    [new TypeError("fetch failed"), 0, SEM_SERVIDOR],
  ])("traduz o erro %#", async (erro, status, texto) => {
    chamarBackend.mockRejectedValueOnce(erro);
    expect(await abrirPortal()).toEqual({ ok: false, status, erro: texto });
  });

  it("uma resposta estranha nunca manda a pessoa para outro site", async () => {
    for (const url of ["https://evil.example/x", "https://billing.stripe.com.evil.example/x", "//evil.example/assinatura?portal=x", 42]) {
      chamarBackend.mockResolvedValueOnce({ url });
      expect(await abrirPortal()).toEqual({ ok: false, status: 502, erro: INDISPONIVEL });
    }
  });
});

describe("urlDoPortalValida", () => {
  it("aceita o portal da Stripe e, fora de produção, a volta do backend-fake", () => {
    expect(urlDoPortalValida(PORTAL, true)).toBe(true);
    expect(urlDoPortalValida("http://billing.stripe.com/p/x", true)).toBe(false);
    expect(urlDoPortalValida(STRIPE, true)).toBe(false);
    expect(urlDoPortalValida("/assinatura?portal=voltou", true)).toBe(false);
    expect(urlDoPortalValida("/assinatura?portal=voltou", false)).toBe(true);
  });
});

describe("resgatarCodigo", () => {
  it("recorta os espaços, manda o código e devolve o plano e o último dia em São Paulo", async () => {
    chamarBackend.mockResolvedValueOnce({ plano: "avancado", situacao: "teste", teste_termina_em: "2027-03-01T02:00:00Z" });
    expect(await resgatarCodigo("  piloto-2026 \n")).toEqual({ ok: true, dados: { plano: "avancado", ate: "2027-02-28" } });
    // com o IP do navegador: a rota limita por IP, e sem ele todos dividiriam o limite da Vercel
    expect(chamarBackend).toHaveBeenCalledWith("/assinatura/codigo", { method: "POST", corpo: { codigo: "piloto-2026" }, ipDoCliente: true });
  });

  it("um plano ou uma data que não reconhece vira null, sem quebrar o aviso", async () => {
    chamarBackend.mockResolvedValueOnce({ plano: "escala", teste_termina_em: null });
    expect(await resgatarCodigo("X")).toEqual({ ok: true, dados: { plano: null, ate: null } });
  });

  it("não chama o backend com o código vazio", async () => {
    expect(await resgatarCodigo("   ")).toEqual({ ok: false, status: 422, erro: "Informe o código de ativação." });
    expect(await resgatarCodigo(undefined as never)).toMatchObject({ ok: false, status: 422 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("só o administrador usa, e a demonstração não", async () => {
    conta.papel = "analista";
    expect(await resgatarCodigo("PILOTO")).toEqual({ ok: false, status: 403, erro: "Só o administrador do escritório usa um código de ativação." });
    conta.papel = "admin";
    vi.stubEnv("LEDGR_CONTA_TESTE_EMAIL", "demo@ledgr.app");
    emailDaSessao.mockResolvedValue("demo@ledgr.app");
    expect(await resgatarCodigo("PILOTO")).toEqual({ ok: false, status: 403, erro: RECUSA_DEMONSTRACAO });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it.each([
    [new ErroBackend(422, "Código inválido, expirado ou já usado."), 422, "Código inválido, expirado ou já usado."],
    // o 422 da validação do corpo vem em lista, sem texto: o mesmo texto do código recusado
    [new ErroBackend(422, "O servidor respondeu 422.", ["codigo"]), 422, "Código inválido, expirado ou já usado."],
    [new ErroBackend(409, "O código não vale para contas que já iniciaram uma assinatura. Para usar o Ledgr, assine pela área de assinatura."), 409, "O código não vale para contas que já iniciaram uma assinatura. Para usar o Ledgr, assine pela área de assinatura."],
    [new ErroBackend(409, "Sua conta já está ativa."), 409, "Sua conta já está ativa."],
    // um 409 sem texto (um proxy no caminho) não vira "código inválido": o problema é a conta
    [new ErroBackend(409, "O servidor respondeu 409."), 409, "O servidor respondeu 409."],
    [new ErroBackend(429, "Limite.", [], {}, 120), 429, "Muitas tentativas. Tente de novo em 2 minutos."],
    [new ErroBackend(403, "Proibido."), 403, "Só o administrador do escritório usa um código de ativação."],
    [new TypeError("fetch failed"), 0, SEM_SERVIDOR],
  ])("traduz o erro %#", async (erro, status, texto) => {
    chamarBackend.mockRejectedValueOnce(erro);
    expect(await resgatarCodigo("PILOTO")).toEqual({ ok: false, status, erro: texto });
  });
});

describe("resgatarCodigo, o tamanho", () => {
  it("um código acima de 64 caracteres, o teto do backend, é recusado sem ir ao backend", async () => {
    expect(await resgatarCodigo("A".repeat(64))).toMatchObject({ ok: true });
    chamarBackend.mockClear();
    expect(await resgatarCodigo("A".repeat(65))).toEqual({ ok: false, status: 422, erro: "Código inválido, expirado ou já usado." });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});
