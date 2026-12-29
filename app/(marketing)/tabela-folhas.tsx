import { ConteudoCartao } from "@/app/(app)/e/[empresa]/conciliacoes/[id]/cartao-lancamento";
import { estaResolvida, rotuloCurto, seloDoStatus } from "@/app/(app)/e/[empresa]/dashboard/resumo";
import { IconeOrigem } from "@/app/(app)/e/[empresa]/icone-origem";
import { DiferencaDosSaldos, SaldoDaFolha } from "@/app/(app)/e/[empresa]/saldo";
import type { LinhaExtrato } from "./comparacao";
import { DIFERENCA_DOS_SALDOS, SALDO_DO_BANCO, SALDO_DO_SISTEMA } from "./saldos-de-agosto";

function Coluna({
  folha,
  direita,
  centro,
  setas,
  children,
}: {
  folha?: "banco" | "sistema";
  direita?: boolean;
  centro?: boolean;
  setas: boolean;
  children: string;
}) {
  return (
    <th
      className={[folha && `folha-${folha}`, direita && "th-direita", centro && "th-centro"].filter(Boolean).join(" ") || undefined}
      style={direita ? { textAlign: "right" } : undefined}
    >
      {setas ? (
        <span className="th-ordena">
          {children}
          <span className="th-ordena-seta">↕</span>
        </span>
      ) : (
        children
      )}
    </th>
  );
}

/**
 * A tabela da Comparação direta do app, em duas folhas, com as linhas de agosto da landing: a tela do app
 * na janela do hero, parada, com uma linha acesa e o cartão do hover dela aberto. ("Na prática" usa a
 * comparação inteira, com o painel da direita: `JanelaDaConciliacao`.)
 *
 * As classes e os campos são os do app (app/(app)/e/[empresa]/conciliacoes/[id]/page.tsx): o status no
 * eixo entre as duas folhas, em nome curto, o que bateu sem selo, e o campo que diverge marcado dos dois
 * lados. O par é casado pela descrição, e a data de cada lado vem do extrato dele. Como no app de hoje, a
 * coluna de seleção nas divergências (#475) e os saldos de cada folha, com a diferença dos finais no eixo (#474).
 * A réplica é `inert`: as caixas só aparecem, não se marcam.
 */
export function TabelaFolhas({
  banco,
  sistema,
  setas = false,
  destacada,
}: {
  banco: LinhaExtrato[];
  sistema: LinhaExtrato[];
  /** as setas de ordenar do cabeçalho: só na réplica, que não se clica */
  setas?: boolean;
  /** a linha acesa da réplica, com o cartão aberto */
  destacada?: string;
}) {
  return (
    <table className="table tabela-folhas folhas-com-eixo" role="table">
      {/* as larguras do app (globals.css): as folhas saem iguais dos dois lados do eixo */}
      <colgroup>
        <col className="col-selecao" />
        <col className="col-data" />
        <col />
        <col className="col-valor" />
        <col className="col-eixo" />
        <col className="col-data" />
        <col />
        <col className="col-valor" />
      </colgroup>
      <thead role="rowgroup">
        <tr role="row" className="folhas-titulos">
          <td className="folha-fora" aria-hidden="true" />
          <th colSpan={3} scope="colgroup" className="folha-banco folha-titulo">
            <span className="folha-titulo-conteudo">
              <IconeOrigem origem="banco" />
              <span className="folha-nome">Extrato do banco</span>
              <SaldoDaFolha saldo={SALDO_DO_BANCO} momento="inicial" />
            </span>
          </th>
          <td className="folha-fora" aria-hidden="true" />
          <th colSpan={3} scope="colgroup" className="folha-sistema folha-titulo">
            <span className="folha-titulo-conteudo">
              <IconeOrigem origem="sistema" />
              <span className="folha-nome">Extrato do sistema</span>
              <SaldoDaFolha saldo={SALDO_DO_SISTEMA} momento="inicial" />
            </span>
          </th>
        </tr>
        <tr role="row">
          <th className="th-selecao">
            <input type="checkbox" aria-label="Selecionar todas as divergências à vista" readOnly />
          </th>
          <Coluna folha="banco" setas={setas}>
            Data
          </Coluna>
          <Coluna folha="banco" setas={setas}>
            Descrição
          </Coluna>
          <Coluna folha="banco" direita setas={setas}>
            Banco
          </Coluna>
          <Coluna centro setas={setas}>
            Status
          </Coluna>
          {/* como no app: a data e a descrição que ordenam são as do banco */}
          <Coluna folha="sistema" setas={false}>
            Data
          </Coluna>
          <Coluna folha="sistema" setas={false}>
            Descrição
          </Coluna>
          <Coluna folha="sistema" direita setas={setas}>
            Sistema
          </Coluna>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {banco.map((b) => {
          const s = sistema.find((linha) => linha.desc === b.desc);
          const selo = seloDoStatus(b.status);
          const revisar = !estaResolvida(b.status);
          // o campo errado em vermelho, como no app: a data na "Data diverge", o valor no resto
          const campoErrado = revisar ? (b.status === "divergente_data" ? "data" : "valor") : null;
          const diverge = (campo: "valor" | "data") => (campoErrado === campo ? "true" : undefined);
          const marcar = (campo: "valor" | "data", texto: string) =>
            diverge(campo) ? <span className="marca-diverge">{texto}</span> : texto;

          return (
            // o tom do status pinta o hover: a linha acende na cor do veredito dela
            <tr key={b.desc} role="row" data-tom={selo.tom} data-destacada={b.desc === destacada || undefined}>
              <td role="cell" className="celula-selecao">
                {revisar && <input type="checkbox" aria-label={`Selecionar: ${b.data} ${b.desc}`} readOnly />}
              </td>
              <td role="cell" data-rotulo="Data" data-diverge={diverge("data")} className="dash-celula-fraca folha-banco">
                {marcar("data", b.data)}
              </td>
              <td role="cell" data-rotulo="Descrição" data-destaque="true" className="folha-banco celula-descricao">
                {b.desc}
              </td>
              <td role="cell" data-rotulo="Banco" data-diverge={diverge("valor")} className="dash-valor-celula folha-banco">
                {b.valorBanco ? marcar("valor", b.valorBanco) : "—"}
              </td>
              {/* o nome curto cabe no eixo; o inteiro fica para o leitor de tela. Todo status leva o
                  selo na cor dele, o Conciliado em verde, como no app */}
              <td role="cell" data-rotulo="Status" className="celula-status">
                <span className={`selo selo-${selo.tom}`} aria-hidden="true">
                  {rotuloCurto(b)}
                </span>
                <span className="sr-only">{selo.rotulo}</span>
                {/* o cartão sai do selo, como no app, com a seta apontando para ele (globals.css) */}
                {b.desc === destacada && (
                  <div className="cartao-lancamento cartao-no-eixo" data-lado="acima">
                    <ConteudoCartao
                      rotulo={selo.rotulo}
                      titulo={b.desc}
                      banco={b.valorBanco ? `${b.data} · ${b.valorBanco}` : "—"}
                      sistema={s?.valorSistema ? `${s.data} · ${s.valorSistema}` : "—"}
                      explicacao={b.explicacao}
                      // as explicações da demonstração são as da IA, ligada no lançamento: vêm
                      // com o selo, como no produto
                      geradaPorIa
                    />
                  </div>
                )}
              </td>
              {s ? (
                <>
                  <td role="cell" data-rotulo="Data no sistema" data-diverge={diverge("data")} className="dash-celula-fraca folha-sistema">
                    {marcar("data", s.data)}
                  </td>
                  <td role="cell" data-rotulo="Descrição no sistema" className="folha-sistema celula-descricao">
                    {s.desc}
                  </td>
                  <td role="cell" data-rotulo="Sistema" data-diverge={diverge("valor")} className="dash-valor-celula folha-sistema">
                    {s.valorSistema ? marcar("valor", s.valorSistema) : "—"}
                  </td>
                </>
              ) : (
                // uma célula só no lugar de três traços, como no app: a folha diz que falta
                <td role="cell" colSpan={3} data-rotulo="Sistema" className="folha-sistema folha-vazia">
                  <span className="folha-vazia-marca">sem lançamento no sistema</span>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
      <tfoot role="rowgroup">
        <tr role="row">
          <td role="cell" className="folha-fora" aria-hidden="true" />
          <td role="cell" colSpan={3} className="folha-banco">
            <SaldoDaFolha saldo={SALDO_DO_BANCO} momento="final" />
          </td>
          <td role="cell" className="folha-fora">
            <DiferencaDosSaldos diferenca={DIFERENCA_DOS_SALDOS} />
          </td>
          <td role="cell" colSpan={3} className="folha-sistema">
            <SaldoDaFolha saldo={SALDO_DO_SISTEMA} momento="final" />
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
