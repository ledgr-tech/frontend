"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  COLUNAS_DO_BACKEND,
  NOME_DO_DELIMITADOR,
  debitoJaNegativo,
  gerarCsv,
  mapaCompleto,
  montarLancamentos,
  montarEmBlocos,
  normalizarData,
  reconhecerColuna,
  valorDaLinha,
  type Analise,
  type Mapa,
  type Papel,
} from "@/lib/csv-extrato";
import type { EscolhaDeColunas } from "@/lib/colunas-do-csv";
import { formatarInteiro } from "../../dashboard/resumo";
import { ListaDeProblemas } from "../lista-de-problemas";

/**
 * "Importação interrompida" e "De quais colunas o Ledgr precisa", do design.
 *
 * Aparece antes de qualquer upload, quando o CSV não está no formato que o
 * backend lê. A pessoa aponta as colunas; ao confirmar, o arquivo é reescrito
 * aqui mesmo (`lib/csv-extrato.ts`) e segue para o upload com o mesmo nome.
 *
 * `lembradas` é a escolha da última vez para o mesmo cabeçalho (`lib/colunas-do-csv.ts`): a tela abre já no
 * mapa preenchido, e nada segue sem a pessoa confirmar.
 */

type Parada = Extract<Analise, { motivo: "colunas" | "formato" }>;

const PAPEIS: { papel: Papel; rotulo: string }[] = [
  { papel: "data", rotulo: "Data" },
  { papel: "historico", rotulo: "Histórico" },
  { papel: "valor", rotulo: "Valor" },
  { papel: "ignorar", rotulo: "Ignorar" },
];

const ROTULO: Record<Papel, string> = {
  data: "Data",
  historico: "Histórico",
  valor: "Valor",
  sentido: "Débito/crédito",
  ignorar: "Ignorada",
};

const NOME_DO_PAPEL = { data: "data", historico: "histórico", valor: "valor" } as const;

const LINHAS_NA_PREVIA = 4;

function listar(itens: string[]): string {
  return itens.length <= 1 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`;
}

function explicacao(analise: Parada, origem: "banco" | "sistema"): string {
  const seguir =
    " Nada foi enviado. Aponte quais colunas têm a data, o histórico e o valor, e o Ledgr ajusta o arquivo antes de enviar.";
  if (analise.repetida) return `O arquivo do ${origem} tem mais de uma coluna “${analise.repetida}”.${seguir}`;
  const quantas = analise.tabela.colunas.length;
  if (quantas > COLUNAS_DO_BACKEND) return `O arquivo do ${origem} tem ${quantas} colunas, e o Ledgr lê até ${COLUNAS_DO_BACKEND}.${seguir}`;
  if (analise.motivo === "formato") {
    return `As colunas do arquivo do ${origem} estão lá, mas os valores, as datas ou os separadores estão num formato que o Ledgr ainda não lê direto (como 1.500,75). Nada foi enviado. Confirme as colunas e o Ledgr ajusta o arquivo antes de enviar.`;
  }
  const faltando = analise.faltando.map((papel) => NOME_DO_PAPEL[papel]);
  if (faltando.length === 0) {
    return `As colunas do arquivo do ${origem} não têm os nomes que o Ledgr lê direto.${seguir}`;
  }
  const qual =
    faltando.length === 1
      ? `uma coluna de ${faltando[0]} reconhecível`
      : `colunas de ${listar(faltando)} reconhecíveis`;
  return `O arquivo do ${origem} não tem ${qual}.${seguir}`;
}

function formatarValor(valor: string): string {
  return Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function SemColuna() {
  return <em style={{ color: "var(--color-accent-700)" }}>sem coluna</em>;
}

export function ImportacaoInterrompida({
  nome,
  origem,
  analise,
  lembradas = null,
  onPronto,
  onOutroArquivo,
}: {
  nome: string;
  origem: "banco" | "sistema";
  analise: Parada;
  lembradas?: EscolhaDeColunas | null;
  onPronto: (arquivo: File, escolha: EscolhaDeColunas) => void;
  onOutroArquivo: () => void;
}) {
  const [etapa, setEtapa] = useState<"diagnostico" | "mapa">(lembradas ? "mapa" : "diagnostico");
  const [mapa, setMapa] = useState<Mapa>(lembradas?.mapa ?? analise.mapa);
  // null até a pessoa mexer na opção: vale o que a coluna de débito sugere
  const [escolhaDoSinal, setEscolhaDoSinal] = useState<boolean | null>(lembradas?.inverterDebito ?? null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const primeiraVez = useRef(!lembradas);

  // ao trocar de etapa (ou ao abrir já no mapa) o foco vai para o título novo, para o leitor de tela anunciar
  useEffect(() => {
    if (primeiraVez.current) {
      primeiraVez.current = false;
      return;
    }
    titulo.current?.focus();
  }, [etapa]);

  const { tabela } = analise;
  const sugestaoDoSinal = useMemo(() => !debitoJaNegativo(tabela, mapa), [tabela, mapa]);
  const inverterDebito = escolhaDoSinal ?? sugestaoDoSinal;
  const linhas = tabela.linhas.length;
  const subtitulo = `${nome} · ${formatarInteiro(linhas)} ${linhas === 1 ? "linha" : "linhas"} · ${
    NOME_DO_DELIMITADOR[analise.delimitador] ?? analise.delimitador
  }`;

  const completo = mapaCompleto(mapa);
  const emBlocos = linhas > 2000;
  const calculo = useMemo(
    () => (completo && etapa === "mapa" ? { tabela, mapa, inverterDebito } : null),
    [completo, etapa, tabela, mapa, inverterDebito],
  );
  const [ultimo, setUltimo] = useState<{
    calculo: typeof calculo;
    resultado: NonNullable<Awaited<ReturnType<typeof montarEmBlocos>>>;
  } | null>(null);
  useEffect(() => {
    if (!calculo || !emBlocos) return;
    const controle = new AbortController();
    void montarEmBlocos(calculo.tabela, calculo.mapa, calculo, controle.signal).then((resultado) => {
      if (resultado && !controle.signal.aborted) setUltimo({ calculo, resultado });
    });
    return () => controle.abort();
  }, [calculo, emBlocos]);
  const imediato = useMemo(() => {
    if (!calculo || emBlocos) return null;
    const { lancamentos, problemas } = montarLancamentos(calculo.tabela, calculo.mapa, calculo);
    return { quantidade: lancamentos.length, problemas, partes: [gerarCsv(lancamentos, problemas)] };
  }, [calculo, emBlocos]);
  const resultado = ultimo?.calculo === calculo ? ultimo.resultado : imediato;
  const colunasDeValor = mapa.filter((papel) => papel === "valor").length;
  const pronto = resultado !== null && resultado.quantidade > 0;

  function definirPapel(indice: number, papel: Papel) {
    setMapa((atual) => {
      // data e histórico são de uma coluna só; valor pode repetir (débito e crédito)
      const novo = atual.map((item) =>
        (papel === "data" || papel === "historico") && item === papel ? null : item,
      );
      novo[indice] = atual[indice] === papel ? null : papel;
      return novo;
    });
  }

  function confirmar() {
    if (!resultado || !pronto) return;
    onPronto(new File(resultado.partes, nome, { type: "text/csv" }), {
      mapa,
      inverterDebito: inverterDebito === sugestaoDoSinal ? null : inverterDebito,
    });
  }

  const cabecalho = (
    <>
      <p className="rotulo rotulo-secao" style={{ margin: "0 0 6px" }}>Importação interrompida</p>
      <span style={{ fontSize: "var(--texto-corpo)", color: "var(--texto-apagado)", overflowWrap: "anywhere" }}>{subtitulo}</span>
    </>
  );

  if (etapa === "diagnostico") {
    return (
      <div className="importacao">
        <div>{cabecalho}</div>
        <div>
          <h1 ref={titulo} tabIndex={-1} className="importacao-titulo">
            Não deu para conciliar
          </h1>
          <p className="importacao-texto">{explicacao(analise, origem)}</p>
        </div>

        <div>
          <h2 id="colunas-encontradas" style={{ margin: "0 0 12px", fontSize: 20, fontWeight: 600 }}>
            Colunas encontradas no arquivo
          </h2>
          <div className="dash-tabela-rolagem" role="region" aria-labelledby="colunas-encontradas" tabIndex={0}>
            <table className="table" aria-labelledby="colunas-encontradas">
              <thead>
                <tr>
                  <th>Coluna do arquivo</th>
                  <th>Interpretada como</th>
                  <th>Primeira linha</th>
                  <th style={{ textAlign: "right" }}>Situação</th>
                </tr>
              </thead>
              <tbody>
                {tabela.colunas.map((coluna, indice) => {
                  const reconhecida = reconhecerColuna(coluna);
                  const papel = analise.mapa[indice];
                  const ambigua = reconhecida === "ambigua" && papel === null;
                  const situacao = ambigua ? "Ambígua" : papel === "ignorar" ? "Não usada" : "Reconhecida";
                  return (
                    <tr key={`${coluna}-${indice}`} data-pendente={ambigua ? "true" : undefined}>
                      <td style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{coluna}</td>
                      <td>{papel === null ? "—" : ROTULO[papel]}</td>
                      <td style={{ overflowWrap: "anywhere" }}>{tabela.linhas[0]?.[indice] ?? ""}</td>
                      <td style={{ textAlign: "right" }}>
                        <span className={ambigua ? "selo selo-atencao" : "selo"}>{situacao}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="importacao-acoes">
          <button type="button" className="btn btn-primary" onClick={() => setEtapa("mapa")}>
            Apontar as colunas
          </button>
          <button type="button" className="btn btn-secondary" onClick={onOutroArquivo}>
            Subir outro arquivo
          </button>
        </div>
      </div>
    );
  }

  const falta = (["data", "historico", "valor"] as const).find((papel) => !mapa.includes(papel));
  const aviso = falta
    ? `Falta apontar a coluna de ${NOME_DO_PAPEL[falta]}.`
    : colunasDeValor > 2
      ? "Aponte no máximo duas colunas de valor: débito e crédito."
      : colunasDeValor === 2
        ? "Débito e crédito serão unidos em uma coluna de valor."
        : null;

  const iData = mapa.indexOf("data");
  const iHistorico = mapa.indexOf("historico");
  const previa = tabela.linhas.slice(0, LINHAS_NA_PREVIA).map((celulas) => {
    const data = iData >= 0 ? normalizarData(celulas[iData] ?? "") : null;
    const valor = colunasDeValor > 0 && colunasDeValor <= 2
      ? valorDaLinha(tabela, mapa, celulas, { inverterDebito })
      : null;
    return {
      data: iData < 0 ? <SemColuna /> : data ? data.split("-").reverse().join("/") : celulas[iData],
      historico: iHistorico < 0 ? <SemColuna /> : celulas[iHistorico],
      valor: valor === null ? <SemColuna /> : "valor" in valor ? formatarValor(valor.valor) : "—",
    };
  });

  return (
    <div className="importacao">
      <div>{cabecalho}</div>
      <div>
        <h1 ref={titulo} tabIndex={-1} className="importacao-titulo">
          De quais colunas o Ledgr precisa
        </h1>
        <p className="importacao-texto">
          O Ledgr precisa de três colunas: data, histórico e valor.{" "}
          {lembradas ? (
            <>
              <strong>Elas já vêm preenchidas com a sua última escolha</strong> neste navegador para um arquivo com o
              mesmo cabeçalho. Nada foi enviado: confira e, se precisar, corrija antes de confirmar.
            </>
          ) : (
            "Reconhecemos o que deu para reconhecer sozinhos. Confirme ou corrija abaixo."
          )}
        </p>
      </div>

      <div className="importacao-mapa">
        <div>
          <h2 style={{ margin: "0 0 4px", fontSize: 20, fontWeight: 600 }}>Colunas do arquivo</h2>
          {tabela.colunas.map((coluna, indice) => {
            const papel = mapa[indice];
            return (
              <div
                key={`${coluna}-${indice}`}
                className="mapa-coluna"
                data-pendente={papel === null ? "true" : undefined}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{coluna}</div>
                  <div style={{ fontSize: "var(--texto-nota)", color: "var(--texto-apagado)", overflowWrap: "anywhere" }}>
                    {tabela.linhas[0]?.[indice] ?? ""}
                  </div>
                </div>
                <div
                  className="pills"
                  role="group"
                  aria-label={`Papel da coluna ${coluna}`}
                  style={{ justifyContent: "flex-end" }}
                >
                  {papel === "sentido" ? <span>{ROTULO.sentido}</span> : PAPEIS.map((opcao) => (
                    <button
                      key={opcao.papel}
                      type="button"
                      className="pill"
                      aria-pressed={papel === opcao.papel}
                      onClick={() => definirPapel(indice, opcao.papel)}
                    >
                      {opcao.rotulo}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}

          {colunasDeValor === 2 && (
            <label className="mapa-opcao">
              <input
                type="checkbox"
                checked={inverterDebito}
                onChange={(evento) => setEscolhaDoSinal(evento.target.checked)}
              />
              <span>
                <strong>Débito negativo, crédito positivo</strong>
                <span style={{ display: "block", fontSize: "var(--texto-nota)", color: "var(--texto-apagado)" }}>
                  Inverter o sinal dos lançamentos de débito ao unir as duas colunas.
                </span>
              </span>
            </label>
          )}
        </div>

        <div className="importacao-previa">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <h2 id="como-o-ledgr-vai-ler" style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>
              Como o Ledgr vai ler
            </h2>
            <span className={pronto ? "selo selo-ok" : "selo selo-atencao"}>
              {pronto ? "Pronto" : calculo && !resultado ? "Conferindo…" : "Incompleto"}
            </span>
          </div>
          <table className="table" aria-labelledby="como-o-ledgr-vai-ler">
            <thead>
              <tr>
                <th>Data</th>
                <th>Histórico</th>
                <th style={{ textAlign: "right" }}>Valor</th>
              </tr>
            </thead>
            <tbody>
              {previa.map((linha, i) => (
                <tr key={i}>
                  <td style={{ whiteSpace: "nowrap" }}>{linha.data}</td>
                  <td>{linha.historico}</td>
                  <td className="dash-valor-celula">{linha.valor}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
            {aviso && <p style={{ margin: 0, color: falta ? "var(--color-accent-700)" : undefined }}>{aviso}</p>}
            {calculo && !resultado && <p>Conferindo os lançamentos…</p>}
            {resultado &&
              (resultado.quantidade === 0 ? (
                <p style={{ margin: 0, color: "var(--color-accent-700)" }}>
                  Nenhuma linha dá para ler com esse mapeamento.
                </p>
              ) : (
                <p style={{ margin: 0 }}>
                  {formatarInteiro(resultado.quantidade)}{" "}
                  {resultado.quantidade === 1 ? "linha pronta" : "linhas prontas"} para conciliar.
                  {resultado.problemas.length > 0 &&
                    ` ${formatarInteiro(resultado.problemas.length)} ${
                      resultado.problemas.length === 1 ? "fica" : "ficam"
                    } de fora.`}
                </p>
              ))}
          </div>
          {/* fora da região viva: o leitor de tela anuncia a contagem, não a lista inteira */}
          {resultado && resultado.problemas.length > 0 && (
            <ListaDeProblemas origem={origem} linhas={resultado.problemas} />
          )}
        </div>
      </div>

      <div className="importacao-acoes">
        <button type="button" className="btn btn-primary" disabled={!pronto} onClick={confirmar}>
          Confirmar mapeamento
        </button>
        <button type="button" className="btn btn-secondary" onClick={onOutroArquivo}>
          Subir outro arquivo
        </button>
      </div>
    </div>
  );
}
