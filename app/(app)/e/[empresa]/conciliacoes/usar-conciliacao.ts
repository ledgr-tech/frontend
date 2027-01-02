"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import { useRoteador } from "@/lib/roteador";
import { pareceUuid, type Fechamento } from "@/lib/adaptadores";
import { avisarConciliacaoMudou } from "@/lib/eventos";
import { buscarConciliacao, type Conciliacao } from "@/lib/mock-data";
import type { Mudancas } from "@/lib/rodadas";
import { anexarLinhas } from "./continuar-conciliacao";
import { carregarConciliacaoEmRodadas, carregarMaisLinhas, type RodadaVista } from "./acoes";

/**
 * Carrega uma conciliação, venha ela do backend ou do mock — e diz de onde veio.
 *
 * As duas telas que mostram uma conciliação (a tabela e o detalhe de uma linha)
 * precisam da mesma decisão, então ela mora num lugar só. O id é quem decide:
 * UUID é extrato de verdade, "conc-1" é o mock que ainda alimenta a dashboard e
 * o histórico enquanto o backend não tem endpoint pra listar conciliações.
 *
 * `real` importa pra tela: as ações que gravam (fechar a conciliação, aceitar o
 * valor do banco) existem só no mock. O backend não tem endpoint pra alterar o
 * resultado da conciliação, então com dado real a tela é de leitura — melhor do
 * que um botão que parece funcionar e não persiste nada.
 */
export type EstadoConciliacao =
  | { situacao: "carregando" }
  | { situacao: "ausente" }
  /** Sem `status`, a Server Action nem respondeu. */
  /** `releitura`: a tela já estava aberta, e pode ter acabado de gravar uma decisão. */
  | { situacao: "falhou"; status?: number; releitura?: boolean }
  | {
      situacao: "pronta";
      conciliacao: Conciliacao;
      real: boolean;
      truncada: boolean;
      totalLinhas?: number;
      continuacao?: "buscando" | "falhou" | "mudou";
      /** A rodada aberta; null no mock e quando o extrato não aparece nas execuções. */
      rodada: RodadaVista | null;
      /** Todas as rodadas do extrato do banco, da primeira à mais recente; vazia no mock. */
      rodadas: RodadaVista[];
      mudancas: Mudancas | null;
      /** O mês da conciliação fechado: conferir, justificar e conciliar de novo esperam reabrir. */
      fechamento: Fechamento | null;
      fechamentoIndisponivel: boolean;
    };

/**
 * A Server Action lançou em vez de devolver um Resultado (rede caída, deploy
 * novo no meio). Não é "não encontrada". Recarrega o navegador, e não só a
 * conciliação: depois de um deploy, a página aberta chama uma action que não existe mais.
 */
export const recarregarOhNavegador = () => window.location.reload();

// #603: as telas de uma conciliação abertas juntas (o detalhe no painel e a comparação atrás) releem juntas
const CONCILIACAO_RELIDA = "ledgr:conciliacao-relida";

/**
 * `sistema` é o extrato do sistema da rodada, lido de `?sistema=` na URL; sem ele,
 * abre a rodada mais recente do extrato do banco.
 */
export function useConciliacao(
  id: string,
  sistema?: string,
  empresa?: string,
): {
  estado: EstadoConciliacao;
  substituir: (conciliacao: Conciliacao | ((atual: Conciliacao) => Conciliacao)) => void;
  /** Relê esta e todas as telas montadas da mesma conciliação. */
  recarregar: () => void;
  carregarMais: () => void;
} {
  const router = useRoteador();
  const [estado, setEstado] = useState<EstadoConciliacao>({ situacao: "carregando" });
  const [vez, setVez] = useState(0);
  const pedido = useRef<symbol | null>(null);

  // O router fica numa ref, e fora das dependências: se ele trocar de
  // identidade entre renders, o efeito recarregaria a conciliação a cada render
  // — e como ele escreve estado, isso é um laço que não para. O único uso dele
  // aqui é redirecionar num 401, que não precisa reagir a mudança nenhuma.
  const irPara = useRef(router);
  useEffect(() => {
    irPara.current = router;
  });

  useEffect(() => {
    function aoReler(evento: Event) {
      if ((evento as CustomEvent<string>).detail === id) {
        setVez((atual) => atual + 1);
      }
    }
    window.addEventListener(CONCILIACAO_RELIDA, aoReler);
    return () => window.removeEventListener(CONCILIACAO_RELIDA, aoReler);
  }, [id]);

  useEffect(() => {
    if (!pareceUuid(id)) {
      const mock = buscarConciliacao(id);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEstado(
        mock
          ? {
              situacao: "pronta",
              conciliacao: mock,
              real: false,
              truncada: false,
              rodada: null,
              rodadas: [],
              mudancas: null,
              fechamento: null,
              fechamentoIndisponivel: false,
            }
          : { situacao: "ausente" },
      );
      return;
    }

    let cancelado = false;
    // A leitura principal pode manter a tela anterior montada até a resposta.
    // Nesse intervalo não se pode iniciar uma continuação com os dados antigos.
    pedido.current = Symbol();
    // "Tentar de novo" mostra que está lendo: sem isto, a mesma falha ficaria parada na tela
    setEstado((atual) => (atual.situacao === "falhou" ? { situacao: "carregando" } : atual));
    // a primeira leitura troca o esqueleto pelo conteúdo: como transição, para a TelaCarregada animar a troca
    const mostrar = (proximo: EstadoConciliacao) => (vez === 0 ? startTransition(() => setEstado(proximo)) : setEstado(proximo));
    carregarConciliacaoEmRodadas(id, sistema).then(
      (resposta) => {
        if (cancelado) return;
        pedido.current = null;
        if (!resposta.ok) {
          if (resposta.status === 401) irPara.current.push("/login");
          // só o 404 é "não existe": com o servidor fora, a conciliação continua lá
          mostrar(
            resposta.status === 404 || resposta.status === 401
              ? { situacao: "ausente" }
              : { situacao: "falhou", status: resposta.status, releitura: vez > 0 },
          );
          return;
        }
        mostrar({
          situacao: "pronta",
          conciliacao: resposta.dados.conciliacao,
          real: true,
          truncada: resposta.dados.truncada,
          ...(resposta.dados.totalLinhas && { totalLinhas: resposta.dados.totalLinhas }),
          rodada: resposta.dados.rodada,
          rodadas: resposta.dados.rodadas,
          mudancas: resposta.dados.mudancas,
          fechamento: resposta.dados.fechamento,
          fechamentoIndisponivel: resposta.dados.fechamentoIndisponivel ?? false,
        });
      },
      () => {
        if (!cancelado) mostrar({ situacao: "falhou", releitura: vez > 0 });
      },
    );
    return () => {
      cancelado = true;
      pedido.current = null;
    };
  }, [id, sistema, empresa, vez]);

  /**
   * Depois de uma ação do mock, que devolve a conciliação já atualizada. Ou uma
   * função da que estiver na tela: a resposta que chega depois de outra mudança
   * (a caixa de outra linha) mexe só na linha dela.
   */
  function substituir(conciliacao: Conciliacao | ((atual: Conciliacao) => Conciliacao)) {
    setEstado((atual) =>
      atual.situacao === "pronta"
        ? { ...atual, conciliacao: typeof conciliacao === "function" ? conciliacao(atual.conciliacao) : conciliacao }
        : atual,
    );
  }

  async function carregarMais() {
    if (
      pedido.current || estado.situacao !== "pronta" || !estado.truncada ||
      !estado.totalLinhas || estado.continuacao === "mudou" || estado.conciliacao.id !== id
    ) return;
    const { conciliacao, totalLinhas } = estado;
    const quantidade = conciliacao.linhas.length;
    const token = Symbol();
    pedido.current = token;
    setEstado((atual) => atual.situacao === "pronta" ? { ...atual, continuacao: "buscando" } : atual);
    try {
      const resposta = await carregarMaisLinhas(id, conciliacao.extratoSistemaId, quantidade, totalLinhas);
      if (pedido.current !== token) return;
      if (!resposta.ok && resposta.status === 401) irPara.current.push("/login");
      setEstado((atual) => {
        if (atual.situacao !== "pronta" || atual.continuacao !== "buscando") return atual;
        if (!resposta.ok) {
          return { ...atual, continuacao: resposta.status === 409 ? "mudou" : "falhou" };
        }
        const nova = anexarLinhas(atual.conciliacao, resposta.dados);
        if (!nova || nova.linhas.length > totalLinhas) return { ...atual, continuacao: "mudou" };
        return { ...atual, conciliacao: nova, truncada: nova.linhas.length < totalLinhas, continuacao: undefined };
      });
    } catch {
      if (pedido.current !== token) return;
      setEstado((atual) => atual.situacao === "pronta" ? { ...atual, continuacao: "falhou" } : atual);
    } finally {
      if (pedido.current === token) pedido.current = null;
    }
  }

  return {
    estado,
    substituir,
    carregarMais,
    recarregar: () => {
      window.dispatchEvent(new CustomEvent(CONCILIACAO_RELIDA, { detail: id }));
      avisarConciliacaoMudou();
    },
  };
}
