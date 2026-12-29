"use client";

import dynamic from "next/dynamic";
import type { Falha } from "../../(app)/e/[empresa]/conciliacoes/acoes";

// só baixa quando algo falha: junto da tela, a abertura do painel passava do limite de e2e/desempenho.spec.ts
const FalhaAoCarregar = dynamic(() =>
  import("../../(app)/e/[empresa]/falha-ao-carregar").then((modulo) => modulo.FalhaAoCarregar),
);

/**
 * Uma tela do painel que não carregou, com o "Tentar de novo" do app. O 422 é do próprio pedido (período invertido,
 * rota que o backend ainda não tem): repetir daria a mesma recusa, então fica só o motivo.
 */
export function FalhaDoPainel({ oQue, falha, nivel }: { oQue: string; falha: Falha; nivel?: "h1" }) {
  if (falha.status === 422) return <p role="alert">{falha.erro}</p>;
  return <FalhaAoCarregar oQue={oQue} status={falha.status} texto={falha.erro} voltar={null} nivel={nivel} />;
}
