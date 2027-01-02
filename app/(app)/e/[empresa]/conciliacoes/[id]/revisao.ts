import type { Conciliacao, LinhaComparacao } from "@/lib/mock-data";
import { centavos, estaResolvida, valorEmAberto } from "../../dashboard/resumo";
import { normalizarTexto } from "./ordenar";
import { somarLinhas } from "./selecao";
import { situacaoDaLinha, type Situacao } from "./situacao";

const MOTIVOS_VAGOS = new Set([
  "ok", "okay", "sim", "certo", "correto", "justificado", "conferido", "visto", "feito", "teste", "nada",
]);

/** O motivo não diz o que aconteceu: "ok", "certo", ou menos de 3 letras e números. */
export function motivoPoucoClaro(texto: string): boolean {
  const limpo = normalizarTexto(texto).replace(/[^\p{L}\p{N}\s]/gu, "").trim();
  return limpo.replace(/\s/g, "").length < 3 || MOTIVOS_VAGOS.has(limpo);
}

/** Valores em centavos. */
export type SaldoDaRevisao =
  | { tipo: "batem" | "datas_diferentes" | "sem_saldo" }
  | { tipo: "explicada" | "sem_julgar"; diferenca: number }
  | { tipo: "com_sobra"; diferenca: number; sobra: number; deAntes: boolean };

/**
 * Quanto da diferença entre os saldos finais vem das linhas desta conciliação. O resto (`sobra`) é a diferença que
 * já existia antes do período, porque o backend calcula o saldo inicial como o final menos os lançamentos: por isso
 * é informação, não alerta. `null`: o backend não manda a diferença, e a tela não fala de saldo.
 */
export function saldoDaRevisao({ linhas, saldo, saldoSistema, diferencaSaldo }: Conciliacao): SaldoDaRevisao | null {
  if (!diferencaSaldo) return null;
  if (diferencaSaldo.motivo === "datas_diferentes") return { tipo: "datas_diferentes" };
  // motivo que o front não conhece chega como null: melhor calar que dizer que falta saldo no arquivo
  if (diferencaSaldo.valor === null) return diferencaSaldo.motivo ? { tipo: "sem_saldo" } : null;
  const diferenca = centavos(diferencaSaldo.valor);
  if (diferenca === 0) return { tipo: "batem" };

  const semData = linhas.some(
    (linha) => (linha.valorBanco !== null && !linha.dataISO) || (linha.valorSistema !== null && !linha.dataSistemaISO),
  );
  if (!saldo || !saldoSistema || semData) return { tipo: "sem_julgar", diferenca };

  // o saldo do arquivo é de antes do que vem depois da data dele: cada lado sai pela própria data
  const ateOSaldo = linhas.map((linha) => ({
    ...linha,
    valorBanco: linha.dataISO && linha.dataISO <= saldo.data ? linha.valorBanco : null,
    valorSistema: linha.dataSistemaISO && linha.dataSistemaISO <= saldoSistema.data ? linha.valorSistema : null,
  }));
  const sobra = diferenca - somarLinhas(ateOSaldo).diferenca;
  const deAntes = saldo.inicial !== null && saldoSistema.inicial !== null;
  // os saldos iniciais desmentem a conta: as linhas da tela não são as que o backend somou
  if (deAntes && centavos(saldo.inicial!) - centavos(saldoSistema.inicial!) !== sobra) return { tipo: "sem_julgar", diferenca };
  if (sobra === 0) {
    // um par conciliado, com um lado depois da data do saldo, também faz diferença: aí não são as divergências
    const dasDivergencias = somarLinhas(ateOSaldo.filter((linha) => !estaResolvida(linha.status))).diferenca;
    return { tipo: dasDivergencias === diferenca ? "explicada" : "sem_julgar", diferenca };
  }
  // a tela mostra os valores sem sinal: em sentidos contrários, um pareceria parte do outro
  if (Math.sign(sobra) !== Math.sign(diferenca)) return { tipo: "sem_julgar", diferenca };
  return { tipo: "com_sobra", diferenca, sobra, deAntes };
}

export type ParaRever = { linha: LinhaComparacao; duplicidade: boolean; motivoVago: boolean };

export type Revisao = {
  divergencias: number;
  justificadas: number;
  /** Em reais. */
  valorJustificado: number;
  /** O motivo que mais se repete, em pelo menos duas linhas. */
  motivoRepetido: { texto: string; linhas: number } | null;
  aceitas: number;
  aguardando: number;
  paraRever: ParaRever[];
  saldo: SaldoDaRevisao | null;
};

function motivoMaisRepetido(linhas: LinhaComparacao[]): Revisao["motivoRepetido"] {
  const motivos = new Map<string, { texto: string; linhas: number }>();
  for (const linha of linhas) {
    const texto = linha.decisao?.texto?.trim();
    if (!texto) continue;
    const chave = normalizarTexto(texto);
    const motivo = motivos.get(chave);
    if (motivo) motivo.linhas += 1;
    else motivos.set(chave, { texto, linhas: 1 });
  }
  let maior: Revisao["motivoRepetido"] = null;
  for (const motivo of motivos.values()) if (motivo.linhas > (maior?.linhas ?? 1)) maior = motivo;
  return maior;
}

/** O resumo do que foi decidido; null enquanto houver divergência sem decisão (a só conferida ainda conta como uma). */
export function montarRevisao(conciliacao: Conciliacao, rodada: number): Revisao | null {
  const divergencias = conciliacao.linhas.filter((linha) => !estaResolvida(linha.status));
  const nas = (situacao: Situacao) => divergencias.filter((linha) => situacaoDaLinha(linha, rodada) === situacao);
  if (nas("a_conferir").length > 0 || nas("conferida").length > 0) return null;

  const justificadas = nas("justificada");
  const comMotivo = divergencias.filter((linha) => linha.decisao?.tipo === "justificada");
  const paraRever = comMotivo
    .map((linha) => ({
      linha,
      duplicidade: linha.status === "duplicado",
      motivoVago: motivoPoucoClaro(linha.decisao?.texto ?? ""),
    }))
    .filter((item) => item.duplicidade || item.motivoVago)
    .sort(
      (a, b) =>
        Number(b.duplicidade) - Number(a.duplicidade) || (a.linha.dataISO ?? "").localeCompare(b.linha.dataISO ?? ""),
    );

  return {
    divergencias: divergencias.length,
    justificadas: justificadas.length,
    valorJustificado: valorEmAberto(justificadas),
    motivoRepetido: motivoMaisRepetido(comMotivo),
    aceitas: nas("aceita").length,
    aguardando: nas("aguardando").length,
    paraRever,
    saldo: saldoDaRevisao(conciliacao),
  };
}
