import type { LinhaComparacao } from "@/lib/mock-data";
import { chaveDaLinha } from "@/lib/rodadas";

export function recusaConfirmada(status: number): boolean {
  return status >= 400 && status < 500;
}

export function depoisDoDesfazerInterrompido(
  pontas: readonly LinhaComparacao[],
  relidas: readonly LinhaComparacao[] | null,
  erro: string,
): { aviso: string | null; erro: string | null } {
  // A chave acompanha o lançamento mesmo quando o id muda entre rodadas.
  const conferidas = relidas && pontas.map((ponta) => {
    const chave = chaveDaLinha(ponta);
    return relidas.find((linha) => chaveDaLinha(linha) === chave);
  });
  if (!conferidas || conferidas.some((linha) => !linha)) {
    const onde = pontas.length > 1 ? " nas duas pontas" : "";
    return {
      aviso: null,
      erro: `Não foi possível confirmar se o aceite foi desfeito${onde}. Recarregue a página e confira antes de tentar de novo.`,
    };
  }

  const restantes = pontas.filter((_, i) => conferidas[i]?.decisao?.tipo === "valor_do_banco_aceito");
  if (restantes.length === 0) {
    return { aviso: pontas.length > 1 ? "Aceite desfeito nas duas pontas." : "Aceite desfeito.", erro: null };
  }
  if (restantes.length === pontas.length) return { aviso: null, erro };

  const nomes = restantes.map((ponta) => ponta.descricaoSistema ?? ponta.descricao).join(", ");
  return {
    aviso: null,
    erro: `O aceite foi desfeito só em parte: ${nomes} continua com o valor do banco aceito. ${erro}`,
  };
}
