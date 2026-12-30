"use client";

import { startTransition, useMemo, useLayoutEffect, useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { type LinhaComparacao } from "@/lib/mock-data";
import { chaveDaLinha } from "@/lib/rodadas";
import {
  buscarLinhas,
  filtrarDirecao,
  filtrarLinhas,
  ordenarLinhas,
  type Direcao,
  type Filtro,
  type Ordem,
} from "./ordenar";
import { situacaoDaLinha } from "./situacao";
import { contarGrupos, juntarGrupos, montarLotes } from "./grupos";
import { type CartaoAberto } from "./cartao-lancamento";
import { larguraDoValor } from "./largura";
import { limparSelecao, podeSelecionar, somarLinhas } from "./selecao";

// A busca, a ordenação, a soma e a seleção continuam sobre a lista inteira.
// Acrescentar blocos mantém as linhas anteriores no DOM, inclusive o foco de teclado.
export const TAMANHO_DO_BLOCO = 200;
// O bloco entra em trechos: o clique num filtro só espera o primeiro, que já enche a tela, e os outros vêm em
// transições, que o próximo clique interrompe. Com as 200 linhas de uma vez, um computador lento travava ~0,9 s.
const TRECHO = 50;

export function useBlocosDaTabela(ordenadas: LinhaComparacao[], vista: string) {
  // Uma decisão atualiza as linhas sem mudar a vista. Não desmontar o trecho em que o usuário trabalha.
  const corpo = useRef<HTMLTableSectionElement>(null);
  const [janela, setJanela] = useState({ vista, limite: TRECHO, alvo: TAMANHO_DO_BLOCO });
  const proximoBloco = useRef<HTMLButtonElement>(null);
  const focarNova = useRef<number | null>(null);
  if (janela.vista !== vista) {
    setJanela({ vista, limite: TRECHO, alvo: TAMANHO_DO_BLOCO });
  }
  const { limite, alvo } = janela;
  const enchendo = limite < Math.min(alvo, ordenadas.length);
  useEffect(() => {
    if (!enchendo) return;
    startTransition(() => setJanela((atual) =>
      atual.vista === vista ? { ...atual, limite: Math.min(atual.alvo, atual.limite + TRECHO) } : atual));
  }, [enchendo, limite, vista]);
  const montadas = useMemo(() => {
    let fim = limite;
    if (fim >= ordenadas.length) return ordenadas;
    // Não cortar um lote entre a ponta única e os seus membros.
    const grupo = ordenadas[fim - 1].grupoId;
    if (grupo) while (ordenadas[fim]?.grupoId === grupo) fim++;
    return ordenadas.slice(0, fim);
  }, [ordenadas, limite]);
  const quantas = enchendo ? Math.min(alvo, ordenadas.length) : montadas.length;

  const revelar = useCallback((indice: number) => {
    if (indice < montadas.length) return;
    // a linha pedida entra já (o painel rola até ela); o resto do bloco vem em trechos
    setJanela({ vista, limite: Math.min(indice, ordenadas.length - 1) + 1, alvo: indice + TAMANHO_DO_BLOCO });
  }, [montadas.length, ordenadas.length, vista]);

  useEffect(() => {
    const botao = proximoBloco.current;
    if (enchendo || !botao || typeof IntersectionObserver === "undefined") return;
    let ativo = true;
    const observador = new IntersectionObserver(([entrada]) => {
      if (ativo && entrada.isIntersecting && document.activeElement !== botao) revelar(montadas.length);
    }, { rootMargin: "800px 0px" });
    observador.observe(botao);
    return () => {
      ativo = false;
      observador.disconnect();
    };
  }, [enchendo, revelar, montadas.length]);

  useLayoutEffect(() => {
    const indice = focarNova.current;
    if (indice === null) return;
    focarNova.current = null;
    const novas = corpo.current?.rows;
    if (!novas) return;
    for (let i = indice; i < novas.length; i++) {
      const controle = novas[i].querySelector<HTMLElement>("input:enabled, button:enabled, a[href]");
      if (controle) {
        controle.focus();
        break;
      }
    }
  }, [montadas]);

  function mostrarMais() {
    // com o bloco ainda enchendo, o botão já conta as 200: monta o que falta antes de medir onde começam as novas
    if (enchendo) flushSync(() => setJanela({ vista, limite: alvo, alvo }));
    // Um lote recolhido ocupa menos linhas no DOM que no resultado.
    focarNova.current = corpo.current?.rows.length ?? null;
    revelar(quantas);
  }

  return { montadas, quantas, corpo, proximoBloco, mostrarMais, revelar };
}

/** Mantém os cálculos independentes de foco, painel e abertura do cartão. */
export function useLinhas(
  linhas: LinhaComparacao[], rodada: number, filtro: Filtro, termo: string, direcao: Direcao,
  ocultar: boolean, ordem: Ordem, selecionadas: ReadonlySet<string>,
) {
  const dados = useMemo(() => {
    const emRevisao = filtrarLinhas(linhas, "revisao", rodada);
    const justificadas = filtrarLinhas(linhas, "justificadas", rodada);
    const aceitas = filtrarLinhas(linhas, "aceitas", rodada);
    const conferidas = emRevisao.filter((linha) => situacaoDaLinha(linha, rodada) === "conferida").length;
    const aguardando = emRevisao.filter((linha) => situacaoDaLinha(linha, rodada) === "aguardando").length;
    const porChave = new Map(linhas.map((linha) => [chaveDaLinha(linha), linha]));
    return { emRevisao, justificadas, aceitas, conferidas, aguardando, larguraValor: larguraDoValor(linhas), agrupamentos: contarGrupos(linhas), porChave };
  }, [linhas, rodada]);

  const ocultarAtivo = ocultar && dados.conferidas > 0;
  const porFiltro = useMemo(() => filtrarLinhas(linhas, filtro, rodada), [linhas, filtro, rodada]);
  const porBusca = useMemo(() => buscarLinhas(porFiltro, termo), [porFiltro, termo]);
  const porDirecao = useMemo(() => filtrarDirecao(porBusca, direcao), [porBusca, direcao]);
  const visiveis = useMemo(() => ocultarAtivo
    ? porDirecao.filter((linha) => situacaoDaLinha(linha, rodada) !== "conferida")
    : porDirecao, [ocultarAtivo, porDirecao, rodada]);

  const vista = useMemo(() => {
    const ordenadas = juntarGrupos(ordenarLinhas(visiveis, ordem));
    const indices = new Map(ordenadas.map((linha, i) => [chaveDaLinha(linha), i]));
    const selecionaveisAVista = ordenadas.filter(podeSelecionar).map(chaveDaLinha);
    return { ordenadas, indices, selecionaveisAVista, lotes: montarLotes(ordenadas) };
  }, [visiveis, ordem]);

  // A seleção inclui linhas fora do filtro. Mantém a ordem do extrato nas somas e nos lotes.
  const marcacao = useMemo(() => {
    const chavesSelecionadas = selecionadas.size ? limparSelecao(selecionadas, linhas) : [];
    const valendo = new Set(chavesSelecionadas);
    const marcadas = valendo.size ? linhas.filter((linha) => valendo.has(chaveDaLinha(linha))) : [];
    const paraAprovar = marcadas.filter((linha) => situacaoDaLinha(linha, rodada) === "aguardando").map(chaveDaLinha);
    const paraJustificar = marcadas.filter((linha) => linha.decisao?.tipo !== "valor_do_banco_aceito");
    const quantidadeJustificadas = paraJustificar.filter((linha) => linha.decisao?.tipo === "justificada").length;
    return { chavesSelecionadas, valendo, soma: somarLinhas(marcadas), paraAprovar, paraJustificar, quantidadeJustificadas };
  }, [linhas, rodada, selecionadas]);

  const todasSelecionadas = useMemo(() => vista.selecionaveisAVista.length > 0 &&
    vista.selecionaveisAVista.every((chave) => marcacao.valendo.has(chave)), [vista, marcacao]);
  return {
    ...dados, ...vista, ...marcacao, todasSelecionadas, ocultarAtivo,
    ocultouTodas: ocultarAtivo && porDirecao.length > 0 && visiveis.length === 0,
    vazioPorDirecao: direcao !== "todas" && porBusca.length > 0 && porDirecao.length === 0,
  };
}

export type AcoesDaTabela = {
  setCartao: React.Dispatch<React.SetStateAction<CartaoAberto | null>>;
  setChaveAberta: (chave: string) => void;
  setLotesFechados: React.Dispatch<React.SetStateAction<Set<string>>>;
  cancelarFechamento: () => void;
  agendarFechamento: (fechar: () => void) => void;
  ponteiroEm: React.RefObject<number>;
  conferir: (linha: LinhaComparacao) => Promise<void>;
  alternarSelecao: (chave: string) => void;
  focar: (linha: LinhaComparacao) => void;
  fixar: (linha: LinhaComparacao) => void;
  detalhe: (id: string) => void;
};

export function useAcoesDaTabela(acoes: AcoesDaTabela) {
  const atuais = useRef(acoes);
  useLayoutEffect(() => {
    atuais.current = acoes;
  });
  return atuais;
}
