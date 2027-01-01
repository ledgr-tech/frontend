"use client";

import { useId, useRef, useState } from "react";
import { formatarMoeda, type LinhaComparacao } from "@/lib/mock-data";
import { LIMITE_DO_LOTE, resumoDoAceiteEmLote } from "./acoes-em-lote";

/** "Aceitar valor do banco" nas selecionadas: como o aceite de uma linha, mostra o que muda antes de gravar. */
export function AceitarEmLote({
  linhas,
  todas,
  desligado,
  onAceitar,
}: {
  /** As que o aceite grava (`linhasParaAceite`): o par conta uma vez. */
  linhas: LinhaComparacao[];
  /** Todas as da conciliação: o par de cada uma está numa delas. */
  todas: LinhaComparacao[];
  /** Outro lote da faixa está gravando. */
  desligado: boolean;
  onAceitar: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  const idResumo = useId();
  const quantas = linhas.length;
  const bloqueado = desligado || quantas > LIMITE_DO_LOTE;
  // outro lote começou com a pergunta aberta: ela não volta sozinha, puxando o foco, quando ele termina
  if (bloqueado && confirmando) setConfirmando(false);

  if (!confirmando) {
    return (
      <button ref={botao} type="button" className="btn btn-secondary" disabled={bloqueado} onClick={() => setConfirmando(true)}>
        {quantas === 1
          ? "Aceitar valor do banco na selecionada"
          : `Aceitar valor do banco nas ${quantas.toLocaleString("pt-BR")} selecionadas`}
      </button>
    );
  }

  const { diferenca, semPar } = resumoDoAceiteEmLote(linhas, todas);
  return (
    <div className="lote-rejeicao" role="group" aria-label="Aceitar o valor do banco nas selecionadas">
      <p id={idResumo} className="vg-nota">
        {quantas === 1 ? "O valor do banco passa a valer em 1 divergência." : `O valor do banco passa a valer em ${quantas.toLocaleString("pt-BR")} divergências.`}
        {semPar < quantas && ` As diferenças somam ${formatarMoeda(diferenca)}.`}
        {semPar > 0 && ` ${semPar.toLocaleString("pt-BR")} sem par à vista do outro lado: só esta ponta fica com o valor aceito.`}
        {" Desfazer depois é linha por linha, no detalhe."}
      </p>
      <div className="fech-acoes">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setConfirmando(false);
            onAceitar();
          }}
        >
          Confirmar
        </button>
        {/* o botão que abriu some: o foco começa no que não grava, e volta a ele no Voltar */}
        <button
          type="button"
          className="btn btn-secondary"
          autoFocus
          aria-describedby={idResumo}
          onClick={() => {
            setConfirmando(false);
            requestAnimationFrame(() => botao.current?.focus());
          }}
        >
          Voltar
        </button>
      </div>
    </div>
  );
}
