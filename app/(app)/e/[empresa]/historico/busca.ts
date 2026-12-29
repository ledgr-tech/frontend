import type { Execucao } from "@/lib/adaptadores";
import { normalizarTexto } from "../conciliacoes/[id]/ordenar";

/**
 * As execuções das conciliações cujo arquivo do banco ou do sistema contém o termo, sem acento nem
 * caixa. Uma rodada que casa leva as outras da mesma conciliação, para a prévia continuar inteira.
 */
export function execucoesDoArquivo(execucoes: Execucao[], termo: string): Execucao[] {
  const busca = normalizarTexto(termo.trim());
  if (!busca) return execucoes;
  const bancos = new Set(
    execucoes
      .filter(
        (execucao) =>
          normalizarTexto(execucao.arquivoBanco).includes(busca) ||
          normalizarTexto(execucao.arquivoSistema).includes(busca),
      )
      .map((execucao) => execucao.extratoBancoId),
  );
  return execucoes.filter((execucao) => bancos.has(execucao.extratoBancoId));
}
