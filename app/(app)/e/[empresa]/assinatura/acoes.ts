"use server";

import { unstable_cache } from "next/cache";
import { adaptarPrecos, diaEmSaoPaulo, PERIODOS, urlDeCheckoutValida, urlDoPortalValida, type Periodo, type PlanoId, type PrecoDoPlano, type SituacaoDaConta } from "@/lib/assinatura";
import { ErroBackend, chamarBackend, ehContaInativa, emailDaSessao } from "@/lib/backend";
import { RECUSA_DEMONSTRACAO, ehContaDeDemonstracao } from "@/lib/demo";
import { contaDaSessao } from "../../../../(auth)/acoes";
import { ehAdmin, recusaPorPapel } from "@/lib/papel";
import type { Falha, Resultado } from "../conciliacoes/acoes";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";

/**
 * A assinatura pela Stripe (backend #180, spec 2026-10-31-assinatura-pela-stripe). Os preços são
 * públicos e vêm do catálogo da Stripe; o checkout é só do admin e devolve a página de pagamento. Nada
 * aqui libera acesso: a situação da conta só muda pelo `GET /me`, que só muda pelo webhook.
 */

const PLANOS: PlanoId[] = ["essencial", "padrao", "avancado"];
const SO_ADMIN = "Só o administrador do escritório assina.";
const INDISPONIVEL = "A assinatura não está disponível agora. Tente de novo mais tarde.";
const PLANO_INDISPONIVEL = "Esse plano não está disponível.";
const SO_ADMIN_GERENCIA = "Só o administrador do escritório gerencia a assinatura.";
const SO_ADMIN_CODIGO = "Só o administrador do escritório usa um código de ativação.";
const CODIGO_INVALIDO = "Código inválido, expirado ou já usado.";
// o teto do backend (de 1 a 64 caracteres); o campo da tela também não passa disso
const TAMANHO_DO_CODIGO = 64;

/** A volta do checkout só precisa saber se deve reler a tela. A confirmação sempre vem da sessão. */
export async function mudouAssinatura(anterior: SituacaoDaConta): Promise<boolean> {
  const conta = await contaDaSessao();
  if (conta.indisponivel) return false;
  const atual = conta.assinatura;
  if (!conta.cobrancaHabilitada || !atual || atual.situacao !== anterior) return true;
  return (atual.situacao === "ativo" || atual.situacao === "pagamento_pendente") && atual.cobranca !== null;
}

async function pedirPrecos(opcoes: { next?: { revalidate: number }; signal?: AbortSignal } = {}): Promise<PrecoDoPlano[] | null> {
  return adaptarPrecos(await chamarBackend<unknown>("/assinatura/precos", { publica: true, ...opcoes }));
}

async function lerPrecos(opcoes: Parameters<typeof pedirPrecos>[0] = {}): Promise<PrecoDoPlano[] | null> {
  try {
    return await pedirPrecos(opcoes);
  } catch {
    return null;
  }
}

// a landing: o resultado fica 10 minutos em cache (o mesmo do backend), o "sem preços" também, porque com a
// cobrança desligada a rota responde 503, que o cache do fetch não guarda, e a landing chamaria o backend a
// cada visita; e espera no máximo 3 s, para um backend lento não segurar a página
const precosDaLanding = unstable_cache(
  () => lerPrecos({ next: { revalidate: 600 }, signal: AbortSignal.timeout(3000) }),
  ["precos-da-landing"],
  { revalidate: 600 },
);

/**
 * Null com a cobrança desligada (503), sem catálogo (502) ou com o backend fora: a landing e o bloqueio da Nova
 * conciliação só escondem o preço, sem dizer por quê. A Assinatura diz: usa `precosDaAssinatura`.
 */
export async function carregarPrecos(emCache = false): Promise<PrecoDoPlano[] | null> {
  // a Nova conciliação lê na hora; a landing, do cache
  return emCache === true ? precosDaLanding() : lerPrecos();
}

/** O `detail` em texto que o backend escreveu; null quando o ErroBackend só tem o genérico (lista do FastAPI, proxy sem corpo). */
const textoDoBackend = (erro: ErroBackend) => (/^O servidor respondeu \d+\.$/.test(erro.detalhe) ? null : erro.detalhe);

/**
 * Os preços para a tela Assinatura: null só quando a cobrança está mesmo desligada (o 503 com o texto do
 * backend, ou o 404 de um backend sem a rota) ou sem preço no catálogo. O resto é "falhou": o servidor ou a
 * Stripe fora, o limite de pedidos e o 503 com `Retry-After`, da primeira carga dos preços em andamento.
 */
export async function precosDaAssinatura(): Promise<PrecoDoPlano[] | null | "falhou"> {
  try {
    return await pedirPrecos();
  } catch (erro) {
    if (!(erro instanceof ErroBackend)) return "falhou";
    const desligada = erro.status === 503 && !erro.segundosParaTentar && textoDoBackend(erro) !== null;
    return desligada || erro.status === 404 ? null : "falhou";
  }
}

function traduzir(erro: unknown, soAdmin = SO_ADMIN): Falha {
  if (!(erro instanceof ErroBackend)) return { ok: false, status: 0, erro: SEM_SERVIDOR };
  const { status } = erro;
  if (status === 401) return { ok: false, status, erro: "Sua sessão expirou. Entre de novo para continuar." };
  if (status === 403 && !ehContaInativa(erro)) return { ok: false, status, erro: soAdmin };
  if (status === 422) return { ok: false, status, erro: PLANO_INDISPONIVEL };
  // 502: a Stripe não respondeu ao backend (com o texto dele, quando vem); 503: a cobrança está desligada
  if (status === 502) return { ok: false, status, erro: textoDoBackend(erro) ?? INDISPONIVEL };
  if (status === 503) return { ok: false, status, erro: INDISPONIVEL };
  if (status === 429) {
    const minutos = Math.max(1, Math.ceil((erro.segundosParaTentar ?? 60) / 60));
    return { ok: false, status, erro: `Muitas tentativas. Tente de novo em ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.` };
  }
  // o 409 (já assina) chega com o texto do backend, que já explica
  return { ok: false, status, erro: erro.detalhe };
}

export async function iniciarCheckout(plano: PlanoId, periodo: Periodo): Promise<Resultado<{ url: string }>> {
  // Server Action é endpoint público: o que chega pode ser qualquer coisa
  if (!PLANOS.includes(plano) || !PERIODOS.includes(periodo)) return { ok: false, status: 422, erro: PLANO_INDISPONIVEL };
  const porPapel = recusaPorPapel(await contaDaSessao(), ehAdmin, SO_ADMIN);
  if (porPapel) return porPapel;
  if (ehContaDeDemonstracao(await emailDaSessao())) return { ok: false, status: 403, erro: RECUSA_DEMONSTRACAO };
  try {
    const { url } = await chamarBackend<{ url: string }>("/assinatura/checkout", { method: "POST", corpo: { plano, periodo } });
    if (typeof url !== "string" || !urlDeCheckoutValida(url, process.env.NODE_ENV === "production")) {
      return { ok: false, status: 502, erro: INDISPONIVEL };
    }
    return { ok: true, dados: { url } };
  } catch (erro) {
    return traduzir(erro);
  }
}

/** O portal do cliente da Stripe: trocar de plano ou de cartão, ver faturas e cancelar. Só o admin. */
export async function abrirPortal(): Promise<Resultado<{ url: string }>> {
  const porPapel = recusaPorPapel(await contaDaSessao(), ehAdmin, SO_ADMIN_GERENCIA);
  if (porPapel) return porPapel;
  if (ehContaDeDemonstracao(await emailDaSessao())) return { ok: false, status: 403, erro: RECUSA_DEMONSTRACAO };
  try {
    const { url } = await chamarBackend<{ url: string }>("/assinatura/portal", { method: "POST" });
    if (typeof url !== "string" || !urlDoPortalValida(url, process.env.NODE_ENV === "production")) {
      return { ok: false, status: 502, erro: INDISPONIVEL };
    }
    return { ok: true, dados: { url } };
  } catch (erro) {
    // o 409 (sem assinatura para gerenciar) chega com o texto do backend
    return traduzir(erro, SO_ADMIN_GERENCIA);
  }
}

/**
 * O resgate de um código de ativação (empresas piloto, backend #284, nota "integracao-do-codigo-de-ativacao"
 * do ledgr-docs): libera um plano por um prazo. O código só passa por aqui até o backend: nada dele vai para
 * log, URL ou estado guardado.
 */
export async function resgatarCodigo(codigo: string): Promise<Resultado<{ plano: PlanoId | null; ate: string | null }>> {
  // o formato é do backend, que aceita minúsculas, espaços e hífens; aqui, só o vazio e o teto de 64 dele
  const limpo = typeof codigo === "string" ? codigo.trim() : "";
  if (!limpo) return { ok: false, status: 422, erro: "Informe o código de ativação." };
  if (limpo.length > TAMANHO_DO_CODIGO) return { ok: false, status: 422, erro: CODIGO_INVALIDO };
  const porPapel = recusaPorPapel(await contaDaSessao(), ehAdmin, SO_ADMIN_CODIGO);
  if (porPapel) return porPapel;
  if (ehContaDeDemonstracao(await emailDaSessao())) return { ok: false, status: 403, erro: RECUSA_DEMONSTRACAO };
  try {
    const resposta = await chamarBackend<{ plano?: unknown; teste_termina_em?: unknown }>("/assinatura/codigo", {
      method: "POST",
      corpo: { codigo: limpo },
      // a rota limita por IP (10 por minuto): sem o IP do navegador, todos chegariam com o da Vercel
      ipDoCliente: true,
    });
    const ate = typeof resposta?.teste_termina_em === "string" ? diaEmSaoPaulo(resposta.teste_termina_em) : null;
    return { ok: true, dados: { plano: PLANOS.find((plano) => plano === resposta?.plano) ?? null, ate } };
  } catch (erro) {
    // o 409 (dois textos: a conta já ativa, ou a que já teve assinatura na Stripe) e o 422 do código recusado
    // (inválido, vencido ou usado, o mesmo texto de propósito) vão como o backend escreveu; nenhum gasta o
    // código. O 422 da validação do corpo vem em lista, sem texto: cai no mesmo do código recusado
    if (erro instanceof ErroBackend && erro.status === 422) return { ok: false, status: 422, erro: textoDoBackend(erro) ?? CODIGO_INVALIDO };
    // sem texto (um proxy no caminho), o 409 não vira "código inválido": o problema é a conta, não o código
    if (erro instanceof ErroBackend && erro.status === 409 && textoDoBackend(erro)) return { ok: false, status: 409, erro: erro.detalhe };
    return traduzir(erro, SO_ADMIN_CODIGO);
  }
}
