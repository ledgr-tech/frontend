import { mesPorExtenso } from "@/lib/adaptadores";
import { aguardaAprovacao } from "@/lib/aprovacao";
import type { Conciliacao } from "@/lib/mock-data";
import type { TrechoDaConciliacao } from "./acoes";

/** A mesma ordem da leitura inicial. Nunca troque a chave de uma linha já selecionada. */
export function anexarLinhas(atual: Conciliacao, trecho: TrechoDaConciliacao): Conciliacao | null {
  if (atual.linhas.at(-1)?.id !== trecho.anterior || !trecho.linhas.length) return null;
  const ids = new Set(atual.linhas.map((linha) => linha.id));
  const chaves = new Set(atual.linhas.map((linha) => linha.chave ?? linha.id));
  const ocorrencias = new Map<string, number>();
  const linhas = atual.linhas.slice();
  for (const linha of trecho.linhas) {
    if (ids.has(linha.id)) return null;
    ids.add(linha.id);
    const base = linha.chave ?? linha.id;
    let numero = ocorrencias.get(base) ?? 1;
    let chave = base;
    while (chaves.has(chave)) chave = `${base}#${++numero}`;
    ocorrencias.set(base, numero);
    chaves.add(chave);
    linhas.push(chave === base ? linha : { ...linha, chave });
  }

  let inicio = "";
  for (const linha of linhas) {
    if (linha.camposBanco && linha.dataISO && (!inicio || linha.dataISO < inicio)) inicio = linha.dataISO;
  }
  return {
    ...atual,
    linhas,
    mes: inicio ? mesPorExtenso(inicio) : atual.mes,
    aguardandoAprovacao: trecho.aguardandoAprovacao ?? linhas.filter((linha) => aguardaAprovacao(linha.decisao)).length,
  };
}
