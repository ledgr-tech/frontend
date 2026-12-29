import type { SituacaoExtrato } from "./acoes";
import { formatarInteiro } from "../dashboard/resumo";
import { ListaDeProblemas } from "./lista-de-problemas";

/**
 * O extrato que o backend leu em parte (`concluido_com_erros`): quantas linhas ficaram de fora e quais.
 * Aparece nas duas telas que param para a pessoa decidir se concilia sem elas: a nova conciliação e a
 * nova versão do extrato do sistema.
 */
export function LinhasNaoLidas({ origem, erros }: Pick<SituacaoExtrato, "origem" | "erros">) {
  return (
    <div className="linhas-nao-lidas">
      <p role="alert" className="selo selo-risco nova-versao-erro">
        {erros.length === 0
          ? `Algumas linhas do extrato do ${origem} não foram lidas.`
          : erros.length === 1
            ? `1 linha do extrato do ${origem} não foi lida.`
            : `${formatarInteiro(erros.length)} linhas do extrato do ${origem} não foram lidas.`}
      </p>
      {erros.length > 0 && (
        <ListaDeProblemas
          origem={origem}
          linhas={erros.map(({ identificador, motivo }) => ({ linha: identificador, motivo }))}
        />
      )}
    </div>
  );
}
