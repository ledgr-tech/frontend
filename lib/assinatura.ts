import { PLANOS, type Plano } from "./planos";

/**
 * O plano e o teste de 14 dias da conta, do `GET /me` (spec 2026-10-15-primeiro-uso, parte 2), e a
 * assinatura pela Stripe (backend #180, spec 2026-10-31-assinatura-pela-stripe). Sem `situacao`
 * (backend antigo) ou com valor desconhecido, a assinatura é ausente e nada bloqueia.
 */
export type PlanoId = "essencial" | "padrao" | "avancado";
export type SituacaoDaConta = "sem_plano" | "teste" | "teste_encerrado" | "ativo" | "pagamento_pendente" | "assinatura_encerrada";
export type Periodo = "mensal" | "trimestral" | "semestral" | "anual";
/** A assinatura na Stripe, o bloco `assinatura` do `/me`; `periodoAtualFim` é o dia em São Paulo. */
export type Cobranca = { status: string; plano: PlanoId; periodo: Periodo; periodoAtualFim: string | null; cancelaNoFim: boolean };
export type Assinatura = {
  situacao: SituacaoDaConta;
  plano: PlanoId | null;
  /** O último dia do teste em São Paulo (`AAAA-MM-DD`), para contar os dias. */
  testeTerminaEm: string | null;
  /** O instante em que o teste acaba: 48 h da Stripe mais 1 min de margem do backend. */
  fimDoTeste: string | null;
  cobranca: Cobranca | null;
};

const SITUACOES: SituacaoDaConta[] = ["sem_plano", "teste", "teste_encerrado", "ativo", "pagamento_pendente", "assinatura_encerrada"];
export const PERIODOS: Periodo[] = ["mensal", "trimestral", "semestral", "anual"];
export const MESES_DO_PERIODO: Record<Periodo, number> = { mensal: 1, trimestral: 3, semestral: 6, anual: 12 };
const NOMES: Record<PlanoId, string> = { essencial: "Essencial", padrao: "Padrão", avancado: "Avançado" };

let diaEmSP: Intl.DateTimeFormat | undefined;
function hojeEmSP(data: Date) {
  diaEmSP ??= new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  });
  return diaEmSP.format(data);
}

/** O dia em São Paulo de uma data (`AAAA-MM-DD`, que passa como está) ou de uma data e hora ISO; null fora disso. */
export function diaEmSaoPaulo(texto: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  if (!/^\d{4}-\d{2}-\d{2}T/.test(texto)) return null;
  const instante = new Date(texto);
  return Number.isNaN(instante.getTime()) ? null : hojeEmSP(instante);
}

const ehPlano = (valor: unknown): valor is PlanoId => typeof valor === "string" && Object.hasOwn(NOMES, valor);

function adaptarCobranca(bruto: unknown): Cobranca | null {
  if (!bruto || typeof bruto !== "object") return null;
  const { status, plano, periodo, periodo_atual_fim, cancelar_no_fim_do_periodo } = bruto as Record<string, unknown>;
  if (typeof status !== "string" || !ehPlano(plano) || !PERIODOS.includes(periodo as Periodo)) return null;
  const fim = typeof periodo_atual_fim === "string" ? diaEmSaoPaulo(periodo_atual_fim) : null;
  return { status, plano, periodo: periodo as Periodo, periodoAtualFim: fim, cancelaNoFim: cancelar_no_fim_do_periodo === true };
}

export function adaptarAssinatura(bruto: {
  situacao?: unknown;
  plano?: unknown;
  teste_termina_em?: unknown;
  assinatura?: unknown;
}): Assinatura | null {
  if (!SITUACOES.includes(bruto.situacao as SituacaoDaConta)) return null;
  const fim = typeof bruto.teste_termina_em === "string" ? bruto.teste_termina_em : null;
  const dia = fim === null ? null : diaEmSaoPaulo(fim);
  return {
    situacao: bruto.situacao as SituacaoDaConta,
    plano: ehPlano(bruto.plano) ? bruto.plano : null,
    testeTerminaEm: dia,
    // o formato antigo, só o dia, acaba à meia-noite de São Paulo (sem horário de verão desde 2019)
    fimDoTeste: dia === null ? null : dia === fim ? `${dia}T00:00:00-03:00` : fim,
    cobranca: adaptarCobranca(bruto.assinatura),
  };
}

/**
 * A cobrança está ligada (`cobranca_habilitada` do `GET /me`, backend #202). Só o `true` liga: sem o
 * campo (backend antigo) ou com `false`, nada de plano, teste ou assinatura aparece no app, e a
 * `situacao` não gera selo nem bloqueio.
 */
export const cobrancaLigada = (bruto: { cobranca_habilitada?: unknown }): boolean => bruto.cobranca_habilitada === true;

/**
 * O mesmo para as páginas públicas (landing, cadastro), que não têm `GET /me`: os textos do teste
 * grátis só aparecem com `NEXT_PUBLIC_LEDGR_COBRANCA=1`. Ligar junto com a Stripe no backend.
 */
export const cobrancaNoSite = (): boolean => process.env.NEXT_PUBLIC_LEDGR_COBRANCA === "1";

/** Sem acesso a nova conciliação: o teste acabou ou a assinatura foi encerrada. O pagamento pendente segue aberto. */
export function bloqueiaConciliacao(situacao: SituacaoDaConta): boolean {
  return situacao === "teste_encerrado" || situacao === "assinatura_encerrada";
}

// A Stripe exige 48 h de antecedência para o fim do teste no checkout; o backend soma 1 min de margem
// em ANTECEDENCIA_MINIMA_DO_TRIAL de api/assinatura.py (#180). A tela soma 5 min de folga, porque
// decide pelo relógio do navegador e o backend pelo do servidor: avisar a mais não custa nada, cobrar na
// hora sem o aviso custa.
const ANTECEDENCIA_DO_TESTE_MS = (48 * 60 + 1) * 60 * 1000;
const FOLGA_DO_RELOGIO_MS = 5 * 60 * 1000;

/** Assinar agora cobra na hora: fora do teste, ou abaixo das 48 h da Stripe mais 1 min de margem do backend e a folga (o resto do teste se perde). */
export function cobrancaImediata(assinatura: Assinatura, agora: Date): boolean {
  if (assinatura.situacao !== "teste" || assinatura.fimDoTeste === null) return true;
  return new Date(assinatura.fimDoTeste).getTime() - agora.getTime() < ANTECEDENCIA_DO_TESTE_MS + FOLGA_DO_RELOGIO_MS;
}

/** `2026-12-14` → `14/12`; fora do ano corrente em São Paulo, `14/12/2027` (a renovação do anual, a virada do ano). */
export function formatarDiaCurto(dia: string, agora: Date): string {
  const [ano, mes, d] = dia.split("-");
  return ano === hojeEmSP(agora).slice(0, 4) ? `${d}/${mes}` : `${d}/${mes}/${ano}`;
}

/** Dias de calendário até o fim do teste, contados em São Paulo; nunca negativo. */
export function diasRestantes(testeTerminaEm: string, agora: Date): number {
  const [a, m, d] = testeTerminaEm.split("-").map(Number);
  const [ha, hm, hd] = hojeEmSP(agora).split("-").map(Number);
  return Math.max(0, Math.round((Date.UTC(a, m - 1, d) - Date.UTC(ha, hm - 1, hd)) / 86_400_000));
}

export function fraseDoTeste(dias: number): string {
  if (dias === 0) return "Teste grátis · último dia";
  return dias === 1 ? "Teste grátis · falta 1 dia" : `Teste grátis · faltam ${dias} dias`;
}

/** A mesma, curta, para caber ao lado do "?" e de Avisos na barra do topo do celular. */
export function fraseCurtaDoTeste(dias: number): string {
  if (dias === 0) return "Teste · último dia";
  return dias === 1 ? "Teste · 1 dia" : `Teste · ${dias} dias`;
}

/** Os três planos do teste, com a faixa de lib/planos; o preço é o da Stripe (`PrecoDoPlano`). */
export function planosDoTeste(): (Plano & { id: PlanoId })[] {
  return (Object.keys(NOMES) as PlanoId[]).map((id) => {
    const plano = PLANOS.find((p) => p.nome === NOMES[id]);
    if (!plano) throw new Error(`Plano "${NOMES[id]}" não está em lib/planos.ts`);
    return { ...plano, id };
  });
}

export const NOME_DO_PLANO = NOMES;

/** A oferta só muda a primeira cobrança indicada pela Stripe. */
function promocaoDoPreco(bruto: unknown) {
  if (!bruto || typeof bruto !== "object") return;
  const { codigo, descricao, valido_ate, valor_com_desconto_centavos: valor } = bruto as Record<string, unknown>;
  if (typeof codigo !== "string" || !codigo.trim() || typeof descricao !== "string" || !descricao.trim() ||
      typeof valor !== "number" || !Number.isSafeInteger(valor) || valor < 0 || typeof valido_ate !== "string") return;
  const dia = diaEmSaoPaulo(valido_ate);
  if (!dia || !Number.isFinite(Date.parse(valido_ate))) return;
  return { codigo, descricao, validade: dia.split("-").reverse().join("/"), fim: Date.parse(valido_ate), valor: emReais(valor) };
}

/** O desconto do período é calculado contra o mensal, separado da promoção. */
export type PrecoDoPlano = {
  promocao?: ReturnType<typeof promocaoDoPreco>;
  plano: PlanoId;
  periodo: Periodo;
  centavos: number;
  valor: string;
  /** O equivalente por mês; null no mensal. */
  porMes: string | null;
  desconto: number | null;
  /** A franquia do plano (backend #183), igual nos quatro períodos; null é "sem valor para mostrar", nunca "ilimitado". */
  conciliacoesPorMes: number | null;
  /** Quantas empresas e quantas pessoas o plano tem, com a mesma regra da franquia. */
  empresas: number | null;
  usuarios: number | null;
};

/** Inteiro positivo, ou null: null é "não mostrar", nunca "ilimitado". */
const limite = (valor: unknown) => (typeof valor === "number" && Number.isInteger(valor) && valor > 0 ? valor : null);

let reais: Intl.NumberFormat | undefined;
export function emReais(centavos: number) {
  reais ??= new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  return reais.format(centavos / 100).replace(/\u00a0/g, " ");
}

/** A lista de `GET /assinatura/precos` (backend #180); null sem nenhum preço válido. */
export function adaptarPrecos(bruto: unknown): PrecoDoPlano[] | null {
  if (!Array.isArray(bruto)) return null;
  const validos = bruto.filter(
    (item): item is {
      plano: PlanoId;
      periodo: Periodo;
      valor_centavos: number;
      promocao?: unknown;
      limites?: { conciliacoes_por_mes?: unknown; empresas?: unknown; usuarios?: unknown };
    } =>
      !!item &&
      ehPlano(item.plano) &&
      PERIODOS.includes(item.periodo) &&
      Number.isInteger(item.valor_centavos) &&
      item.valor_centavos > 0,
  );
  if (validos.length === 0) return null;
  return validos.map(({ plano, periodo, valor_centavos: centavos, limites, promocao }) => {
    const meses = MESES_DO_PERIODO[periodo];
    const mensal = validos.find((item) => item.plano === plano && item.periodo === "mensal")?.valor_centavos;
    const desconto = mensal && meses > 1 ? Math.round((1 - centavos / (mensal * meses)) * 100) : 0;
    return {
      plano,
      periodo,
      centavos,
      valor: emReais(centavos),
      promocao: promocaoDoPreco(promocao),
      porMes: meses > 1 ? emReais(Math.round(centavos / meses)) : null,
      desconto: desconto > 0 ? desconto : null,
      conciliacoesPorMes: limite(limites?.conciliacoes_por_mes),
      empresas: limite(limites?.empresas),
      usuarios: limite(limites?.usuarios),
    };
  });
}

/** A linha dos limites na folha do plano da landing ("1 empresa · 2 usuários · até 10 conciliações por mês"); null sem nenhum número. */
export function textoDosLimites(precos: PrecoDoPlano[] | null, plano: PlanoId): string | null {
  const preco = precos?.find((p) => p.plano === plano);
  if (!preco) return null;
  const { empresas, usuarios } = preco;
  const partes = [
    empresas !== null && `${empresas.toLocaleString("pt-BR")} ${empresas === 1 ? "empresa" : "empresas"}`,
    usuarios !== null && `${usuarios.toLocaleString("pt-BR")} ${usuarios === 1 ? "usuário" : "usuários"}`,
    textoDaFranquia(precos, plano),
  ].filter(Boolean);
  return partes.length > 0 ? partes.join(" · ") : null;
}

/** A linha da franquia no cartão do plano, de qualquer período dele; null sem número (as variáveis do backend vazias). */
export function textoDaFranquia(precos: PrecoDoPlano[] | null, plano: PlanoId): string | null {
  const franquia = precos?.find((p) => p.plano === plano)?.conciliacoesPorMes ?? null;
  if (franquia === null) return null;
  return `até ${franquia.toLocaleString("pt-BR")} ${franquia === 1 ? "conciliação" : "conciliações"} por mês`;
}

/**
 * Só redireciona para o checkout da Stripe; fora de produção, também para a volta que o backend-fake
 * devolve (`/assinatura?checkout=...`). Uma resposta estranha nunca manda a pessoa para outro site.
 */
export function urlDeCheckoutValida(url: string, producao: boolean): boolean {
  if (url.startsWith("https://checkout.stripe.com/")) return true;
  return !producao && url.startsWith("/assinatura?checkout=");
}

/** O mesmo para o portal do cliente da Stripe; fora de produção, também uma volta relativa (`/assinatura?portal=...`), como no checkout. */
export function urlDoPortalValida(url: string, producao: boolean): boolean {
  if (url.startsWith("https://billing.stripe.com/")) return true;
  return !producao && url.startsWith("/assinatura?portal=");
}
