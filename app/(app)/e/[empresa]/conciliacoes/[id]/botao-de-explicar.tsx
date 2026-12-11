import { Sparkles } from "lucide-react";
import { AvisoDeContaInativa, useContaInativa } from "../../conta";

/**
 * "Explicar esta divergência", no painel da comparação e no detalhe da linha. Tem o tom do cartão da
 * explicação que ele vira (borda e fundo do acento, bem leves), e o ícone pulsa enquanto o Ledgr lê.
 */
export function BotaoDeExplicar({
  explicando,
  falhou,
  onClick,
}: {
  explicando: boolean;
  falhou: boolean;
  onClick: () => void;
}) {
  // pedir a explicação grava (POST /explicacoes): a conta inativa recusa (403 conta_inativa)
  const contaInativa = useContaInativa();
  return (
    <>
      <button
        type="button"
        className="btn btn-explicar"
        disabled={explicando || contaInativa}
        aria-busy={explicando}
        onClick={onClick}
      >
        <Sparkles size={16} aria-hidden="true" />
        {explicando ? "Explicando…" : falhou ? "Tentar de novo" : "Explicar esta divergência"}
      </button>
      <AvisoDeContaInativa />
    </>
  );
}
