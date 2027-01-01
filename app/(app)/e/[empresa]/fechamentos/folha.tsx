import type { ReactNode } from "react";
import type { DiferencaDoSaldo, SaldoDoExtrato } from "@/lib/adaptadores";
import { formatarMoeda } from "@/lib/mock-data";
import { data, SEM_SALDO, temTextoDaDiferenca } from "../saldo";
import { formatarDataBrasilia, formatarDataHora, formatarInteiro, plural } from "../dashboard/resumo";
import { textoDosLotes } from "../conciliacoes/[id]/grupos";
import type { LinhaDoRelatorio, ParDoRelatorio, RelatorioDoFechamento } from "./relatorio";
import { RolagemDaTabela } from "./rolagem-da-tabela";

/** A folha do relatório do fechamento: a da página do app (#117) e a do link público (#229). */
export function Folha({ relatorio }: { relatorio: RelatorioDoFechamento }) {
  return (
    <article className="rel-folha">
      <header className="rel-topo">
        <div>
          <div className="det-kicker">Relatório do fechamento</div>
          <h1>{relatorio.titulo}</h1>
          {relatorio.empresa && <p className="rel-empresa">{relatorio.empresa}</p>}
          {relatorio.cnpj && <p className="rel-cnpj">{`CNPJ ${relatorio.cnpj}`}</p>}
        </div>
        <div className="rel-situacao">
          <span className={`selo ${relatorio.ressalva ? "selo-atencao" : "selo-ok"}`}>{relatorio.situacao}</span>
          <p>{`Fechado em ${formatarDataHora(relatorio.fechadoEm)} por ${relatorio.fechadoPor}.`}</p>
        </div>
      </header>

      <section aria-labelledby="rel-resumo" className="rel-secao">
        <h2 id="rel-resumo">Resumo do mês</h2>
        <dl className="rel-numeros">
          <Numero rotulo="Lançamentos" valor={formatarInteiro(relatorio.total)} />
          <Numero rotulo="Conciliados" valor={formatarInteiro(relatorio.conciliadas)} />
          <Numero rotulo="Justificados" valor={formatarInteiro(relatorio.justificadas)} />
          <Numero rotulo="Pendentes" valor={formatarInteiro(relatorio.pendentes)} />
          <Numero rotulo="Linhas não lidas" valor={formatarInteiro(relatorio.linhasNaoLidas)} />
          <Numero rotulo="Valor em aberto" valor={formatarMoeda(relatorio.valorEmAberto)} />
        </dl>
        {textoDosLotes(relatorio.agrupamentos) && <p className="rel-nota">{textoDosLotes(relatorio.agrupamentos)}.</p>}
        {/* sem isto a soma não fecha: 11 lançamentos, e 5 conciliados + 3 justificados + 2 pendentes são 10 */}
        {relatorio.valoresAceitos > 0 && (
          <p className="rel-nota">
            {`${plural(relatorio.valoresAceitos, "linha", "linhas")} com o valor do banco aceito: a do banco e a do sistema do mesmo lançamento contam como 1 conciliado.`}
          </p>
        )}
        <RolagemDaTabela rotulo="Divergências por categoria">
          <table className="table rel-tabela rel-categorias" aria-label="Divergências por categoria">
            <thead>
              <tr>
                <th scope="col">Divergência</th>
                <th scope="col" className="rel-num">
                  Linhas
                </th>
              </tr>
            </thead>
            <tbody>
              {relatorio.categorias.map((categoria) => (
                <tr key={categoria.status}>
                  <td>{categoria.rotulo}</td>
                  <td className="rel-num">{formatarInteiro(categoria.quantidade)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </RolagemDaTabela>
        <p className="rel-nota">
          Números gravados no fechamento: não mudam se o mês for reaberto depois.
        </p>
      </section>

      {relatorio.ressalva && (
        <section aria-labelledby="rel-ressalva" className="rel-secao">
          <h2 id="rel-ressalva">Ressalva</h2>
          <blockquote className="fech-ressalva">
            <span>{relatorio.ressalva}</span>
          </blockquote>
        </section>
      )}

      {/* dois pares podem ter arquivos com os mesmos nomes: a posição separa as chaves */}
      {relatorio.pares.map((par, posicao) => (
        <Par key={`${posicao}-${par.arquivoBanco}-${par.arquivoSistema}`} par={par} />
      ))}

      <footer className="rel-rodape">{`Gerado pelo Ledgr em ${formatarDataHora(new Date().toISOString())}.`}</footer>
    </article>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: ReactNode }) {
  return (
    <div>
      <dt>{rotulo}</dt>
      <dd>{valor}</dd>
    </div>
  );
}

function valor(numero: number | null): string {
  return numero === null ? "—" : formatarMoeda(numero);
}

function Par({ par }: { par: ParDoRelatorio }) {
  const arquivos = `${par.arquivoBanco} × ${par.arquivoSistema}`;
  return (
    <section className="rel-secao rel-par">
      <h2>{arquivos}</h2>
      <p className="rel-nota">{`Extrato do banco × extrato do sistema · rodada ${par.rodada}`}</p>
      <SaldosDoPar par={par} />
      {par.justificadas === null || par.pendentes === null ? (
        <p role="alert" className="rel-nota">
          Não foi possível carregar as linhas deste par. Recarregue a página antes de imprimir.
        </p>
      ) : (
        <>
          {par.truncada && (
            <p role="alert" className="rel-nota">
              O par tem mais linhas do que o Ledgr consegue ler de uma vez: a lista abaixo está incompleta.
            </p>
          )}
          <h3>Justificadas</h3>
          {par.justificadas.length === 0 ? (
            <p className="rel-nota">Nenhuma linha justificada.</p>
          ) : (
            <TabelaDeLinhas rotulo="Linhas justificadas" arquivos={arquivos} linhas={par.justificadas} comJustificativa />
          )}
          {par.pendentes.length > 0 && (
            <>
              <h3>Pendentes</h3>
              <TabelaDeLinhas rotulo="Linhas pendentes" arquivos={arquivos} linhas={par.pendentes} />
            </>
          )}
        </>
      )}
    </section>
  );
}

function ValorDoSaldo({ saldo }: { saldo: SaldoDoExtrato | null }) {
  if (saldo === null) return <>{SEM_SALDO}</>;
  return (
    <>
      {formatarMoeda(saldo.final)}
      <span className="rel-quem">{`em ${data(saldo.data)}`}</span>
    </>
  );
}

/** Se os saldos batem, pela diferença que o backend calculou (a mesma regra de `DiferencaDosSaldos`). */
function SeBatem({ diferenca }: { diferenca: DiferencaDoSaldo }) {
  if (diferenca.valor === null) return <>Saldos em datas diferentes</>;
  if (diferenca.valor === 0) return <>Batem</>;
  return (
    <>
      Não batem
      <span className="rel-quem">{`Diferença de ${formatarMoeda(diferenca.valor)}`}</span>
    </>
  );
}

/**
 * Os saldos finais do banco e do sistema e se batem (#606), quando o backend os manda. Sem um dos
 * saldos a célula dele já diz que falta, e a da diferença não aparece, como na comparação.
 */
function SaldosDoPar({ par }: { par: ParDoRelatorio }) {
  if (par.saldoBanco === undefined && par.saldoSistema === undefined) return null;
  return (
    <dl className="rel-numeros rel-saldos">
      {par.saldoBanco !== undefined && <Numero rotulo="Saldo final do banco" valor={<ValorDoSaldo saldo={par.saldoBanco} />} />}
      {par.saldoSistema !== undefined && <Numero rotulo="Saldo final do sistema" valor={<ValorDoSaldo saldo={par.saldoSistema} />} />}
      {temTextoDaDiferenca(par.diferencaSaldo) && <Numero rotulo="Saldos finais" valor={<SeBatem diferenca={par.diferencaSaldo} />} />}
    </dl>
  );
}

function TabelaDeLinhas({
  rotulo,
  arquivos,
  linhas,
  comJustificativa = false,
}: {
  rotulo: string;
  /** Os dois arquivos do par: cada par tem as suas tabelas, e o nome da área que rola as separa. */
  arquivos: string;
  linhas: LinhaDoRelatorio[];
  comJustificativa?: boolean;
}) {
  return (
    <RolagemDaTabela rotulo={`${rotulo}: ${arquivos}`}>
      <table className="table rel-tabela" aria-label={rotulo}>
        <thead>
          <tr>
            <th scope="col">Data</th>
            <th scope="col">Descrição</th>
            <th scope="col" className="rel-num">
              Banco
            </th>
            <th scope="col" className="rel-num">
              Sistema
            </th>
            <th scope="col">{comJustificativa ? "Justificativa" : "Situação"}</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha, indice) => (
            <tr key={indice}>
              <td className="rel-data">{linha.data}</td>
              <td>{linha.descricao}</td>
              <td className="rel-num">{valor(linha.valorBanco)}</td>
              <td className="rel-num">{valor(linha.valorSistema)}</td>
              <td>
                {comJustificativa ? (
                  <>
                    <span>{linha.justificativa}</span>
                    {linha.decididoPor && (
                      <span className="rel-quem">
                        {`${linha.decididoPor}${linha.decididoEm ? ` · ${formatarDataBrasilia(linha.decididoEm)}` : ""}`}
                      </span>
                    )}
                  </>
                ) : (
                  linha.status
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </RolagemDaTabela>
  );
}
