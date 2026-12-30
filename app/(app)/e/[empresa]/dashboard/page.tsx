import { redirecionarNoApp } from "@/lib/rotas-servidor";
import { carregarConciliacoes } from "../conciliacoes/acoes";
import { TelaCarregada } from "../../../../transicao-de-tela";
import { Cabecalho } from "../cabecalho";
import { FalhaAoCarregar } from "../falha-ao-carregar";
import { SemNada } from "../sem-nada";
import { Conciliacoes } from "./conciliacoes";

/**
 * Conciliações como lista de trabalho: cada extrato do banco uma vez, na rodada que vale, agrupada
 * pelo mês como folhas, com o que ainda falta decidir e a prévia da escolhida ao lado. O resumo do mês fica na visão geral,
 * o trabalho linha a linha na comparação e o que já aconteceu no histórico.
 */

export default async function DashboardPage() {
  const resposta = await carregarConciliacoes();
  if (!resposta.ok && resposta.status === 401) await redirecionarNoApp("/login");

  const temLista = resposta.ok && (resposta.dados.conciliacoes.length > 0 || resposta.dados.corte !== null);

  return (
    <TelaCarregada>
      {temLista ? (
        <Conciliacoes daAbertura={resposta.dados} />
      ) : (
        <>
          <Cabecalho titulo="Conciliações" contexto={[]} />
          {resposta.ok ? <SemConciliacoes /> : <FalhaAoCarregar oQue="suas conciliações" status={resposta.status} />}
        </>
      )}
    </TelaCarregada>
  );
}

function SemConciliacoes() {
  return <SemNada titulo="Nenhuma conciliação ainda." texto="Envie o extrato do banco e o do sistema de gestão. O Ledgr compara os dois e mostra aqui o que bateu e o que falta decidir." />;
}
