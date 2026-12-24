import { DIVERGENCIAS, type Divergencia } from "@/lib/adaptadores";
import { seloDoStatus } from "../../(app)/e/[empresa]/dashboard/resumo";
import { tituloDaCompetencia } from "../../(app)/e/[empresa]/fechamentos/fechamento";
import type { LinhaDoRelatorio, RelatorioDoFechamento } from "../../(app)/e/[empresa]/fechamentos/relatorio";
import { formatarCnpj } from "../../(auth)/cadastro/passos";

/** `POST /relatorios-publicos/consultar` (backend #175): só os campos da lista fechada do backend. */
type LinhaBaseAPI = {
  data: string;
  descricao: string;
  valor_banco: string | null;
  valor_sistema: string | null;
  situacao: Divergencia;
};

type LinhaAPI = LinhaBaseAPI & {
  justificativa: string | null;
  justificada_por: string | null;
  justificada_em: string | null;
};

/** Backend #217: a decisão do aceite vem com nomes próprios, não com os da justificativa (#684). */
type LinhaAceitaAPI = LinhaBaseAPI & {
  observacao: string | null;
  aceito_por: string;
  /** ISO 8601. */
  aceito_em: string;
};

export type RelatorioPublicoAPI = {
  empresa: { razao_social: string; cnpj: string };
  competencia: string;
  situacao: "fechado" | "fechado_com_ressalva";
  fechado_em: string;
  fechado_por: string;
  ressalva: string | null;
  resumo: {
    total: number;
    conciliadas: number;
    justificadas: number;
    pendentes: number;
    linhas_nao_lidas: number;
    valor_em_aberto: string | number;
    categorias: Partial<Record<Divergencia, number>>;
    /** Lotes conciliados por soma (backend #131); 0 nos fechamentos de antes, ausente antes dele. */
    agrupamentos?: number;
    /** Backend #217: linhas aceitas e pares (lote ou linha sozinha). Ausentes nos fechamentos de antes. */
    valores_aceitos?: number;
    valores_aceitos_pares?: number;
  };
  pares: {
    arquivo_banco: string;
    arquivo_sistema: string;
    rodada: number;
    justificadas: LinhaAPI[];
    /** Aceites do par. Ausentes no backend de antes da #217. */
    valores_aceitos?: LinhaAceitaAPI[];
    pendentes: LinhaAPI[];
    truncada: boolean;
  }[];
  link: { expira_em: string };
};

/** "2026-09-04" → "04/09/2026". */
function dataBr(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : iso;
}

const numero = (texto: string | null): number | null => (texto === null ? null : Number(texto));

function linha(item: LinhaAPI): LinhaDoRelatorio {
  return {
    data: dataBr(item.data),
    descricao: item.descricao,
    valorBanco: numero(item.valor_banco),
    valorSistema: numero(item.valor_sistema),
    status: seloDoStatus(item.situacao).rotulo,
    justificativa: item.justificativa,
    decididoPor: item.justificada_por,
    decididoEm: item.justificada_em,
  };
}

function comoJustificada(item: LinhaAceitaAPI): LinhaAPI {
  return {
    ...item,
    justificativa: `Valor do banco aceito${item.observacao ? `: ${item.observacao}` : ""}`,
    justificada_por: item.aceito_por,
    justificada_em: item.aceito_em,
  };
}

/** A ordem do backend na conciliação, que é a do relatório do app. O desempate dele pelo id não chega aqui (#690). */
function porDataEValor(a: LinhaAPI, b: LinhaAPI): number {
  return a.data.localeCompare(b.data) || Number(a.valor_banco ?? a.valor_sistema) - Number(b.valor_banco ?? b.valor_sistema);
}

/** O relatório do link no mesmo formato do da página do app, para as duas folhas serem a mesma. */
export function adaptarRelatorioPublico(r: RelatorioPublicoAPI): RelatorioDoFechamento {
  return {
    competencia: r.competencia,
    titulo: tituloDaCompetencia(r.competencia),
    empresa: r.empresa.razao_social,
    cnpj: r.empresa.cnpj ? formatarCnpj(r.empresa.cnpj) : "",
    situacao: r.situacao === "fechado_com_ressalva" ? "Fechado com ressalva" : "Fechado",
    fechadoPor: r.fechado_por,
    fechadoEm: r.fechado_em,
    ressalva: r.ressalva,
    total: r.resumo.total,
    // Cada par aceito conta 1. Somar valores_aceitos contaria as duas pontas como 2.
    conciliadas: r.resumo.conciliadas + (r.resumo.valores_aceitos_pares ?? 0),
    agrupamentos: r.resumo.agrupamentos ?? 0,
    valoresAceitos: r.resumo.valores_aceitos ?? 0,
    justificadas: r.resumo.justificadas,
    pendentes: r.resumo.pendentes,
    linhasNaoLidas: r.resumo.linhas_nao_lidas,
    valorEmAberto: Number(r.resumo.valor_em_aberto),
    categorias: DIVERGENCIAS.map((status) => ({
      status,
      rotulo: seloDoStatus(status).rotulo,
      quantidade: r.resumo.categorias[status] ?? 0,
    })),
    pares: r.pares.map((par) => ({
      arquivoBanco: par.arquivo_banco,
      arquivoSistema: par.arquivo_sistema,
      rodada: par.rodada,
      justificadas: [...par.justificadas, ...(par.valores_aceitos ?? []).map(comoJustificada)].sort(porDataEValor).map(linha),
      pendentes: par.pendentes.map(linha),
      truncada: par.truncada,
    })),
  };
}
