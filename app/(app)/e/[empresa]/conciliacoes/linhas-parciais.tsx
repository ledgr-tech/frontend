import { formatarInteiro } from "../dashboard/resumo";
import type { EstadoConciliacao } from "./usar-conciliacao";

export function LinhasParciais({
  estado, carregarMais, recarregar, detalhe = false,
}: {
  estado: Extract<EstadoConciliacao, { situacao: "pronta" }>;
  carregarMais: () => void;
  recarregar: () => void;
  /** "aceite": falta a outra ponta do valor aceito. */
  detalhe?: boolean | "aceite";
}) {
  const { totalLinhas, continuacao, conciliacao } = estado;
  const reler = !totalLinhas || continuacao === "mudou";
  const quantidade = formatarInteiro(conciliacao.linhas.length);
  return (
    <div className="mes-aviso">
      <span role="status">
        {reler
          ? "A lista mudou durante a leitura. Recarregue a conciliação para conferir todas as linhas. "
          : `${quantidade} de ${formatarInteiro(totalLinhas)} linhas carregadas. `}
        {detalhe === "aceite"
          ? "O aceite vale para duas linhas e a outra ainda não foi carregada. Carregue mais linhas para desfazer. "
          : detalhe
          ? "Este lançamento pode estar nas próximas linhas. "
          : "Busca, filtros, ordenação, grupos e somas consideram apenas as linhas carregadas. "}
        {continuacao === "falhou" && "Não foi possível carregar as próximas linhas. "}
      </span>
      <button
        type="button"
        className="btn btn-secondary"
        disabled={continuacao === "buscando"}
        onClick={reler ? recarregar : carregarMais}
      >
        {reler ? "Recarregar conciliação" : continuacao === "buscando" ? "Carregando…" :
          continuacao === "falhou" ? "Tentar de novo" : "Carregar mais linhas"}
      </button>
    </div>
  );
}
