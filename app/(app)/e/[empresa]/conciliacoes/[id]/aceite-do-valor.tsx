import { formatarMoeda, type LinhaComparacao } from "@/lib/mock-data";
import { aprovadaDepois } from "@/lib/aprovacao";
import { chaveDaLinha } from "@/lib/rodadas";
import { linhaDoOutroLado } from "./par";
import { registrarDecisao } from "../acoes";

/** As linhas que "Aceitar valor do banco" grava juntas (backend #217): o par do outro lado e as duas pontas. */
export type PontasDoAceite = {
  linhaDoPar: LinhaComparacao | null;
  pontaDoBanco: LinhaComparacao | null;
  pontaDoSistema: LinhaComparacao | null;
};

/**
 * Com dado do backend (backend #217) o aceite vale para o par: a ponta do banco em `chave` e a do sistema em
 * `outra_chave`, gravadas juntas. Sem par à vista, só a ponta desta linha.
 */
export function pontasDoAceite(linha: LinhaComparacao, linhas: LinhaComparacao[]): PontasDoAceite {
  // o par do aceite é outra divergência de valor ainda sem aceite (a ponta já aceita está noutro lote), sem aprovação
  // de outra pessoa (o backend recusa mudar antes de quem aprovou desfazer, 409) e do mesmo
  // sentido: o backend recusa crédito com débito (422); sem par assim, a linha vai sozinha
  const sentido = Math.sign(linha.valorBanco ?? linha.valorSistema ?? 0);
  const linhaDoPar = linhaDoOutroLado(
    linha,
    linhas.filter(
      (outra) =>
        outra === linha ||
        (outra.status === "divergente_valor" &&
          outra.decisao?.tipo !== "valor_do_banco_aceito" &&
          !aprovadaDepois(outra.decisao) &&
          Math.sign(outra.valorBanco ?? outra.valorSistema ?? 0) === sentido),
    ),
  );
  const pontaDoBanco = linha.valorBanco !== null ? linha : linhaDoPar;
  const pontaDoSistema = linha.valorBanco !== null ? linhaDoPar : linha;
  return { linhaDoPar, pontaDoBanco, pontaDoSistema };
}

/**
 * Se "Aceitar valor do banco" vale com dado do backend: só em "Valor diverge", nas travas de quem pode mexer, sem
 * aceite ainda e sem aprovação de outra pessoa (o backend recusa mudar antes de quem aprovou desfazer).
 */
export function podeAceitarValor(linha: LinhaComparacao, podeMexer: boolean): boolean {
  return (
    linha.status === "divergente_valor" &&
    podeMexer &&
    linha.decisao?.tipo !== "valor_do_banco_aceito" &&
    !aprovadaDepois(linha.decisao)
  );
}

/**
 * Grava o aceite do valor do banco no par (ou só nesta linha) e diz o aviso do sucesso. Não roteia, não relê e não
 * captura exceção: quem chama trata o 401, o 404/409 e a rede caída.
 */
export async function aceitarValorNoBackend(
  extratoBancoId: string,
  linha: LinhaComparacao,
  linhas: LinhaComparacao[],
  observacao: string,
): Promise<{ ok: true; aviso: string } | { ok: false; status: number; erro: string }> {
  const { linhaDoPar, pontaDoBanco, pontaDoSistema } = pontasDoAceite(linha, linhas);
  const chave = chaveDaLinha(pontaDoBanco ?? linha);
  const outra = linhaDoPar && pontaDoSistema ? chaveDaLinha(pontaDoSistema) : undefined;
  const resposta = await registrarDecisao(extratoBancoId, chave, "valor_do_banco_aceito", observacao.trim() || undefined, outra);
  if (!resposta.ok) return { ok: false, status: resposta.status, erro: resposta.erro };
  return {
    ok: true,
    aviso:
      resposta.dados?.situacao === "pendente"
        ? "Valor do banco aceito. Aguarda a aprovação do admin ou do gestor."
        : "Valor do banco aceito.",
  };
}

/** O que o formulário de aceitar mostra antes de gravar: as linhas que vão juntas, ou o aviso de que vai só esta. */
export function ResumoDoAceite({ pontas }: { pontas: PontasDoAceite }) {
  const { linhaDoPar, pontaDoBanco, pontaDoSistema } = pontas;
  return (
    <>
      <strong>{linhaDoPar ? "Aceitar o valor do banco juntando estas duas linhas" : "Aceitar o valor do banco só nesta linha"}</strong>
      <ul className="espia-aviso">
        {pontaDoBanco && (
          <li>{`Banco: ${pontaDoBanco.descricao} · ${pontaDoBanco.data} · ${formatarMoeda(pontaDoBanco.valorBanco ?? 0)}`}</li>
        )}
        {pontaDoSistema && (
          <li>
            {`Sistema: ${pontaDoSistema.descricaoSistema ?? pontaDoSistema.descricao} · ${pontaDoSistema.dataSistema ?? pontaDoSistema.data} · ${formatarMoeda(pontaDoSistema.valorSistema ?? 0)}`}
          </li>
        )}
      </ul>
      {!linhaDoPar && <p className="espia-aviso">Sem par à vista do outro lado: só esta ponta fica com o valor aceito.</p>}
    </>
  );
}
