import { redirecionarNoApp } from "@/lib/rotas-servidor";
import { listarExtratos, listarMesesFechados } from "../conciliacoes/acoes";
import { formatarInteiro } from "../dashboard/resumo";
import { Reveal } from "@/app/reveal";
import { AvisoDaExclusao } from "./excluir-extrato";
import { Galeria } from "./macos";
import { TelaCarregada } from "../../../../transicao-de-tela";
import { Cabecalho } from "../cabecalho";
import { FalhaAoCarregar } from "../falha-ao-carregar";
import { SemNada } from "../sem-nada";

/**
 * Extratos, com o que o backend sabe hoje: todos os arquivos enviados (`GET /extratos`), em maços, um por
 * conciliação (macos.tsx), cada arquivo com a situação da leitura, as linhas que o parser não conseguiu ler e,
 * se já entrou numa, a conciliação.
 */

export default async function ExtratosPage() {
  // os meses fechados tiram do painel o "Enviar nova versão" (o backend recusaria com 409)
  const [resposta, mesesFechados] = await Promise.all([listarExtratos(), listarMesesFechados()]);
  if (!resposta.ok && resposta.status === 401) await redirecionarNoApp("/login");

  return (
    <TelaCarregada>
      <Cabecalho
        titulo="Extratos"
        contexto={[
          resposta.ok &&
            `${formatarInteiro(resposta.dados.total)} ${resposta.dados.total === 1 ? "arquivo" : "arquivos"}`,
        ]}
      />

      <AvisoDaExclusao>
        {!resposta.ok ? (
          <FalhaAoCarregar oQue="os extratos" status={resposta.status} />
        ) : resposta.dados.arquivos.length === 0 ? (
          <SemNada titulo="Nenhum extrato enviado ainda." texto="Envie o extrato do banco e o do sistema de gestão. Os arquivos ficam guardados aqui, mês a mês." />
        ) : (
          <div style={{ padding: "28px 0 56px", display: "flex", flexDirection: "column", gap: 20 }}>
            <Reveal>
              <Galeria arquivos={resposta.dados.arquivos} mesesFechados={mesesFechados} paresIncompletos={resposta.dados.paresIncompletos === true} />
            </Reveal>
            {/* a lista pode atingir o teto de páginas ou mudar durante a leitura */}
            {resposta.dados.arquivos.length < resposta.dados.total && (
              <p style={{ margin: 0, fontSize: "var(--texto-nota)", color: "var(--texto-apagado)" }}>
                Lista parcial. Aparecem {formatarInteiro(resposta.dados.arquivos.length)} de {formatarInteiro(resposta.dados.total)} arquivos.
              </p>
            )}
          </div>
        )}
      </AvisoDaExclusao>
    </TelaCarregada>
  );
}
