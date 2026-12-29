import { useId, type Ref } from "react";
import { caminhoDaConciliacao, caminhoDoFechamento } from "@/lib/caminhos";
import Link from "@/lib/link-do-app";
import { formatarMoeda, type Conciliacao } from "@/lib/mock-data";
import { formatarInteiro, plural } from "../../dashboard/resumo";
import type { Revisao, SaldoDaRevisao } from "./revisao";

/** Quantas linhas "Vale olhar de novo" mostra antes do "e mais N". */
const LIMITE = 5;

const reais = (centavos: number) => formatarMoeda(Math.abs(centavos) / 100);
/** O motivo aceita 1.000 caracteres: aqui basta para reconhecê-lo, e o inteiro está no detalhe da linha. */
const cortar = (texto: string) => (texto.length > 90 ? `${texto.slice(0, 90).trimEnd()}…` : texto);

/** O que a linha dos saldos diz, a diferença, e embaixo a parte dela que as linhas não explicam. */
function textoDoSaldo(saldo: SaldoDaRevisao): [string, string?, string?] {
  switch (saldo.tipo) {
    case "batem":
      return ["Saldos finais batem"];
    case "datas_diferentes":
      return ["Saldos em datas diferentes"];
    case "sem_saldo":
      return ["Saldo não informado no arquivo"];
    case "explicada":
      return ["Saldos finais", `Diferença de ${reais(saldo.diferenca)}, explicada pelas divergências`];
    case "sem_julgar":
      return ["Saldos finais", `Diferença de ${reais(saldo.diferenca)}`];
    case "com_sobra":
      return [
        "Saldos finais",
        `Diferença de ${reais(saldo.diferenca)}`,
        `${reais(saldo.sobra)} ${saldo.deAntes ? "já vinham de antes do período" : "não vêm das linhas desta conciliação"}`,
      ];
  }
}

type FiltroDaRevisao = "justificadas" | "aceitas" | "aguardando";

function oQueRever({ justificadas, aguardando, aceitas }: Revisao): [FiltroDaRevisao, string] | null {
  if (justificadas > 0) return ["justificadas", "Rever as justificadas"];
  if (aguardando > 0) return ["aguardando", "Rever as que aguardam"];
  return aceitas > 0 ? ["aceitas", "Rever os valores aceitos"] : null;
}

/** O resumo do que foi decidido, quando não sobra divergência sem decisão: convida a olhar o conjunto antes do fechamento. */
export function RevisaoDaConciliacao({
  ref,
  revisao,
  conciliacao,
  endereco,
  mes,
  onRever,
}: {
  ref?: Ref<HTMLElement>;
  revisao: Revisao;
  conciliacao: Pick<Conciliacao, "id" | "extratoSistemaId">;
  /** O recorte da tabela, que o link da linha leva junto. */
  endereco: URLSearchParams;
  /** AAAA-MM, para `/fechamentos?mes=`. */
  mes: string;
  onRever: (filtro: FiltroDaRevisao) => void;
}) {
  const idTitulo = useId();
  const idRever = useId();
  const rever = oQueRever(revisao);
  const [saldo, diferenca, sobra] = revisao.saldo ? textoDoSaldo(revisao.saldo) : [];
  const resto = revisao.paraRever.length - LIMITE;

  return (
    <section ref={ref} className="card revisao" aria-labelledby={idTitulo} tabIndex={-1}>
      <h2 id={idTitulo} className="revisao-titulo">
        {revisao.divergencias > 0 ? "Tudo decidido. Confira antes de seguir para o fechamento." : "Nenhuma divergência para decidir."}
      </h2>
      <ul className="revisao-numeros">
        {revisao.justificadas > 0 && (
          <li>
            {plural(revisao.justificadas, "justificada", "justificadas")} <strong>{formatarMoeda(revisao.valorJustificado)}</strong>
          </li>
        )}
        {revisao.motivoRepetido && (
          <li className="revisao-nota">{`“${cortar(revisao.motivoRepetido.texto)}” em ${formatarInteiro(revisao.motivoRepetido.linhas)} linhas`}</li>
        )}
        {revisao.aceitas > 0 && (
          <li>{plural(revisao.aceitas, "linha com valor do banco aceito", "linhas com valor do banco aceito")}</li>
        )}
        {revisao.aguardando > 0 && <li>{plural(revisao.aguardando, "aguarda aprovação", "aguardam aprovação")}</li>}
        {saldo && (
          <li>
            {saldo} {diferenca && <strong>{diferenca}</strong>} {sobra && <span className="revisao-nota revisao-sobra">{sobra}</span>}
          </li>
        )}
      </ul>
      {revisao.paraRever.length > 0 && (
        <div>
          <h3 id={idRever} className="revisao-subtitulo">
            Vale olhar de novo
          </h3>
          <ul className="revisao-itens" aria-labelledby={idRever}>
            {revisao.paraRever.slice(0, LIMITE).map(({ linha, duplicidade, motivoVago }) => (
              <li key={linha.id}>
                <Link href={caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId, linha.id, endereco)}>
                  {`${linha.data} · ${formatarMoeda(Math.abs(linha.valorBanco ?? linha.valorSistema ?? 0))} · “${cortar(linha.decisao?.texto ?? "")}”`}
                </Link>{" "}
                <span className="revisao-nota">
                  {[duplicidade && "possível duplicidade justificada", motivoVago && "motivo pouco claro"].filter(Boolean).join(", ")}
                </span>
              </li>
            ))}
          </ul>
          {resto > 0 && <p className="revisao-nota">{`e mais ${formatarInteiro(resto)}`}</p>}
        </div>
      )}
      <div className="fech-acoes">
        {rever && (
          <button type="button" className="btn btn-secondary" onClick={() => onRever(rever[0])}>
            {rever[1]}
          </button>
        )}
        <Link href={caminhoDoFechamento(mes)}>Ir para o fechamento</Link>
      </div>
    </section>
  );
}
