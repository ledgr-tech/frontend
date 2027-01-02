"use client";

import { useEffect, useRef, useState } from "react";
import { useRoteador } from "@/lib/roteador";
import type { Corte, Resultado } from "./conciliacoes/acoes";
import { formatarDataBrasilia } from "./dashboard/resumo";
import { tituloDaCompetencia } from "./fechamentos/fechamento";

/**
 * "Carregar meses anteriores", em Conciliações e Fechamentos (#730). A abertura continua com a leitura de sempre; cada
 * clique relê do começo até mais longe e troca a lista inteira, então nada repete nem fica cortado entre páginas. O que
 * a releitura não traz (os fechamentos, a primeira da fila) continua sendo o da abertura.
 */
export function useMesesAnteriores<T extends { corte: Corte | null }>(
  daAbertura: T,
  ler: (alcance: number) => Promise<Resultado<Partial<T>>>,
  /** Quantas vezes mil execuções a abertura já leu; 0 quando ela lê só a primeira página. */
  alcanceDaAbertura: number,
) {
  const roteador = useRoteador();
  const [lidos, setLidos] = useState<Partial<T> | null>(null);
  const [estado, setEstado] = useState<"parada" | "lendo" | "falhou">("parada");
  // Ao atualizar a tela, a lista anterior ainda está visível, mas a releitura já ocupa o botão.
  const [aberturaLida, setAberturaLida] = useState<T | null>(null);
  const situacao = aberturaLida && aberturaLida !== daAbertura ? "lendo" : estado;
  const alcance = useRef(alcanceDaAbertura);
  // só a última leitura vale: a que foi passada para trás, ou a de quem saiu da tela, não muda nada
  const ultima = useRef(0);

  async function buscar() {
    const esta = ++ultima.current;
    const r = await ler(alcance.current).catch(() => null);
    if (esta !== ultima.current) return;
    if (r && !r.ok && r.status === 401) return roteador.push("/login");
    if (r?.ok) setLidos(r.dados);
    setAberturaLida(daAbertura);
    setEstado(r?.ok ? "parada" : "falhou");
  }

  function carregar() {
    if (situacao === "lendo") return;
    // depois de uma falha, o mesmo trecho de novo
    if (situacao === "parada") alcance.current += 1;
    setEstado("lendo");
    void buscar();
  }

  // fechar um mês ou aprovar chama router.refresh(), que só relê a abertura: o que foi carregado depois se relê aqui
  const abertura = useRef(daAbertura);
  useEffect(() => {
    if (abertura.current === daAbertura) return;
    abertura.current = daAbertura;
    if (alcance.current > alcanceDaAbertura) void buscar();
  });
  useEffect(
    () => () => {
      ultima.current += 1;
    },
    [],
  );

  return { dados: lidos ? { ...daAbertura, ...lidos } : daAbertura, situacao, carregou: lidos !== null, carregar };
}

/** Desde quando valem as contagens do topo da tela; sem corte, elas são da empresa inteira. */
export function desdeQuando(corte: Corte | null): string | false {
  if (!corte) return false;
  return corte.mesInteiro ? `desde ${tituloDaCompetencia(corte.mesInteiro).toLowerCase()}` : "lista incompleta";
}

function textoDoAviso(corte: Corte | null, situacao: "parada" | "lendo" | "falhou"): string {
  if (!corte) {
    // não falta carregar nada: o que falhou, ou recomeçou, foi a releitura
    if (situacao === "falhou") return "Não foi possível atualizar os meses carregados.";
    return situacao === "lendo" ? "Atualizando os meses carregados…" : "Todos os meses foram carregados.";
  }
  if (situacao === "falhou") return "Não foi possível carregar os meses anteriores.";
  return corte.mesInteiro
    ? `Os meses anteriores a ${tituloDaCompetencia(corte.mesInteiro).toLowerCase()} ainda não foram carregados.`
    : `Esta lista está incompleta: pode faltar o que foi conciliado até ${formatarDataBrasilia(corte.lidoAte)}.`;
}

/** O fim da lista: o que ainda não veio e o botão que traz. */
export function MesesAnteriores({
  corte,
  situacao,
  carregou,
  carregar,
}: { corte: Corte | null } & Omit<ReturnType<typeof useMesesAnteriores>, "dados">) {
  const aviso = useRef<HTMLSpanElement>(null);
  const acabou = corte === null && situacao === "parada";
  // sem mais nada a carregar o botão sai, e o foco que estava nele voltaria ao começo da página
  useEffect(() => {
    if (acabou && document.activeElement === document.body) aviso.current?.focus({ preventScroll: true });
  }, [acabou]);

  if (acabou && !carregou) return null;
  return (
    <div className="mes-aviso meses-anteriores">
      <span ref={aviso} role="status" tabIndex={-1}>
        {textoDoAviso(corte, situacao)}
      </span>
      {!acabou && (
        // aria-disabled, e não disabled: desligado, o botão perderia o foco durante a leitura
        <button type="button" className="btn btn-secondary" aria-disabled={situacao === "lendo" || undefined} onClick={carregar}>
          {situacao === "lendo" ? "Carregando…" : situacao === "falhou" ? "Tentar de novo" : "Carregar meses anteriores"}
        </button>
      )}
    </div>
  );
}
