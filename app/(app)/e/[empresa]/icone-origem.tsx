"use client";

import { Database, Landmark } from "lucide-react";
import { useEmpresaAtiva } from "@/lib/empresa-ativa";
import { marcaDoBanco, marcaDoSistema, type Marca } from "@/lib/marcas";
import { TRACO_ICONE } from "./traco-icone";

export type Origem = "banco" | "sistema";

/** O sistema de gestão é um por empresa: vem da empresa ativa, e fora do app (a landing) não há nenhuma. */
export function useMarca(origem: Origem, bancoCodigo: string | null | undefined): Marca | null {
  const empresa = useEmpresaAtiva();
  return origem === "banco" ? marcaDoBanco(bancoCodigo) : marcaDoSistema(empresa?.sistemaGestao);
}

/**
 * De onde o extrato veio: a sigla do banco ou do sistema de gestão, quando se sabe qual é (`lib/marcas.ts`, que
 * também diz por que não é o logo), senão o prédio do banco ou a base de dados. Sempre ao lado de um texto que já
 * diz a origem, então o desenho fica fora do leitor de tela, que ouve o nome inteiro.
 */
export function IconeOrigem({
  origem,
  bancoCodigo,
  tamanho = 17,
}: {
  origem: Origem;
  /** O `banco_codigo` do extrato, quando a tela o tem; só vale com a origem "banco". */
  bancoCodigo?: string | null;
  tamanho?: number;
}) {
  const marca = useMarca(origem, bancoCodigo);
  if (marca) {
    return (
      <>
        <span className="icone-origem marca-origem" data-origem={origem} title={marca.nome} aria-hidden="true">
          {marca.sigla}
        </span>
        <span className="sr-only">{`${marca.nome}: `}</span>
      </>
    );
  }
  const Icone = origem === "banco" ? Landmark : Database;
  return (
    <Icone
      size={tamanho}
      // explícito, não do Shell: o ícone também aparece na landing, fora do app
      strokeWidth={TRACO_ICONE}
      aria-hidden="true"
      data-origem={origem}
      className="icone-origem"
    />
  );
}

/** O par de uma folha de conciliação para o leitor de tela: o desenho das duas folhas é aria-hidden. */
export function ParParaLeitor({ banco, bancoCodigo, sistema }: { banco: string; bancoCodigo?: string | null; sistema: string }) {
  const comMarca = (marca: Marca | null, arquivo: string) => (marca ? `${marca.nome}: ${arquivo}` : arquivo);
  const doBanco = comMarca(useMarca("banco", bancoCodigo), banco);
  const doSistema = comMarca(useMarca("sistema", null), sistema);
  return <span className="sr-only">{`${doBanco} × ${doSistema}`}</span>;
}
