import LinkDoApp from "@/lib/link-do-app";
import { redirecionarNoApp } from "@/lib/rotas-servidor";
import { TelaCarregada, TransicaoEntrePaginas } from "../../../../../../transicao-de-tela";
import { Cabecalho } from "../../../cabecalho";
import { FalhaAoCarregar } from "../../../falha-ao-carregar";
import { carregarPromptIa } from "./acoes";
import { ImportarViaIa } from "./importar-via-ia";

/**
 * Importar o relatório de lançamentos via IA (#224): o PDF do sistema de gestão cada hora vem num layout,
 * então o Ledgr dá o prompt e quem importa usa a IA que já tem (ChatGPT, Claude…). O Ledgr só recebe o JSON.
 * Extrato do banco continua em OFX ou CSV.
 */
export default async function ImportarViaIaPage() {
  const prompt = await carregarPromptIa();
  if (!prompt.ok && prompt.status === 401) await redirecionarNoApp("/login");
  return (
    <TelaCarregada className="nova-tela">
      {/* chega aqui por página inteira (#260): a transição do navegador também precisa ser pedida deste lado */}
      <TransicaoEntrePaginas />
      <Cabecalho
        titulo="Importar via IA"
        contexto={["relatório de lançamentos"]}
        acoes={
          <LinkDoApp href="/conciliacoes/nova" className="nova-link nova-voltar">
            Voltar para Nova conciliação
          </LinkDoApp>
        }
      />
      {prompt.ok ? (
        <ImportarViaIa prompt={prompt.dados} />
      ) : prompt.status === 404 ? (
        <p style={{ padding: "48px 0" }}>A importação via IA ainda não está disponível.</p>
      ) : (
        <FalhaAoCarregar oQue="a importação via IA" status={prompt.status} voltar={null} />
      )}
    </TelaCarregada>
  );
}
