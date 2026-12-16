import { diaEmSaoPaulo, NOME_DO_PLANO, type PlanoId } from "@/lib/assinatura";

export type Promocao = {
  id: string;
  nome: string;
  plano: PlanoId;
  situacao: "vigente" | "expirada" | "encerrada";
  codigo: string;
  desconto: string;
  operador: string;
  criada_em: string;
  fim: string;
  encerrada_por: string | null;
  encerrada_em: string | null;
  exibir_nos_precos: boolean;
  resgates: number | null;
  max_resgates: number | null;
};

export function datasDaPromocao(agora: Date) {
  const hoje = diaEmSaoPaulo(agora.toISOString())!;
  const fim = new Date(hoje);
  if (fim.getUTCMonth() === 1 && fim.getUTCDate() === 29) fim.setUTCDate(28);
  fim.setUTCFullYear(fim.getUTCFullYear() + 1);
  return { hoje, limite: fim.toISOString().slice(0, 10) };
}

export function dadosDaPromocao(form: FormData, agora: Date) {
  const ler = (campo: string) => String(form.get(campo) ?? "").trim();
  const nome = ler("nome");
  const plano = ler("plano");
  const codigo = ler("codigo").toUpperCase();
  const fim = ler("fim");
  const duracao = ler("duracao");
  const meses = Number(ler("meses"));
  const max = ler("max_resgates");
  const tipo = ler("tipo");
  const desconto = ler("desconto").replace(",", ".");
  const centesimos = Math.round(Number(desconto) * 100);
  const { hoje, limite } = datasDaPromocao(agora);

  if (!nome || nome.length > 100 || !Object.hasOwn(NOME_DO_PLANO, plano)) return "Confira o nome e o plano.";
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(fim) ||
    fim < hoje ||
    fim > limite ||
    !Number.isFinite(Date.parse(fim)) ||
    new Date(fim).toISOString().slice(0, 10) !== fim
  )
    return "Escolha uma data válida entre hoje e daqui a um ano.";
  if (codigo && !/^[A-Z0-9-]{4,30}$/.test(codigo)) return "Use de 4 a 30 letras, números ou hífens no código.";
  if (max && (!/^\d+$/.test(max) || Number(max) < 1 || Number(max) > 1000000))
    return "Informe de 1 a 1.000.000 de resgates.";
  if (
    !["once", "repeating", "forever"].includes(duracao) ||
    (duracao === "repeating" && (!Number.isInteger(meses) || meses < 1 || meses > 36))
  )
    return "Escolha uma duração válida. Para vários meses, informe de 1 a 36.";
  if (
    !["percentual", "reais"].includes(tipo) ||
    !/^\d+(\.\d{1,2})?$/.test(desconto) ||
    centesimos < 1 ||
    centesimos > (tipo === "reais" ? 99999999 : 10000)
  )
    return "Confira o desconto. Use até 100% ou R$ 999.999,99, com no máximo duas casas decimais.";

  return {
    nome,
    plano,
    fim,
    duracao,
    exibir_nos_precos: form.get("exibir") === "on",
    ...(codigo && { codigo }),
    ...(max && { max_resgates: Number(max) }),
    ...(duracao === "repeating" && { duracao_em_meses: meses }),
    ...(tipo === "reais" ? { amount_off: centesimos } : { percent_off: centesimos / 100 }),
  };
}
