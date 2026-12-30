import { redirecionarNoApp } from "@/lib/rotas-servidor";
import { carregarFechamentos } from "../conciliacoes/acoes";
import { Fechamentos } from "./fechamentos";
import { TelaCarregada } from "../../../../transicao-de-tela";
import { Cabecalho } from "../cabecalho";
import { FalhaAoCarregar } from "../falha-ao-carregar";
import { SemNada } from "../sem-nada";

/**
 * Os fechamentos, mês a mês: cada competência com o que ainda segura o
 * fechamento (divergência sem decisão, linha que o parser não leu), o caminho
 * até lá e o fechamento em si (`/fechamentos`, backend #86): fechar, com
 * ressalva quando falta algo, e reabrir. Um mês é todos os pares de extratos
 * conciliados dele.
 *
 * Do FECHAMENTO do design (Ledgr.dc.html) ficam o "Começar outubro", a
 * comemoração do mês pronto e o "encerrado em". O parágrafo das decisões e os
 * marcos seguem fora. Do "Entregar o fechamento", o relatório para o contador:
 * o PDF do mês fechado (`[competencia]/relatorio`, #117) e o CSV de cada
 * conciliação; a planilha de ajustes e o envio por e-mail, não.
 */

export default async function FechamentosPage({
  searchParams,
}: {
  searchParams: Promise<{ [chave: string]: string | string[] | undefined }>;
}) {
  const resposta = await carregarFechamentos();
  if (!resposta.ok && resposta.status === 401) await redirecionarNoApp("/login");

  const temMeses =
    resposta.ok && (resposta.dados.pares.length > 0 || resposta.dados.corte !== null || resposta.dados.naoLidasIndisponivel);
  // ?mes=AAAA-MM: a linha das rodadas de uma conciliação chega aqui no mês dela
  const { mes } = await searchParams;

  return (
    <TelaCarregada>
      {temMeses ? (
        <Fechamentos daAbertura={resposta.dados} inicial={typeof mes === "string" ? mes : undefined} />
      ) : (
        <>
          <Cabecalho titulo="Fechamentos" contexto={[]} />
          {resposta.ok ? <SemConciliacao /> : <FalhaAoCarregar oQue="os fechamentos" status={resposta.status} />}
        </>
      )}
    </TelaCarregada>
  );
}

function SemConciliacao() {
  return <SemNada titulo="Nenhum mês para fechar ainda." texto="Um mês aparece aqui depois da primeira conciliação. Envie os dois extratos, decida as divergências e feche o mês." />;
}
