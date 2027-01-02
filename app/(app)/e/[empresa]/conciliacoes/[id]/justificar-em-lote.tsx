"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useAvisoAoSair } from "@/lib/aviso-ao-sair";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { ContadorDoLimite, DicaDoMotivo, MotivosProntos } from "./dica-do-motivo";
import type { Rascunho } from "./rascunhos";

const VAZIO = "Escreva o motivo da justificativa.";

/**
 * Justificar de uma vez as linhas selecionadas na comparação, com um texto só (backend #237, front #473),
 * no molde do `DecisaoEmLote`. `onJustificar` devolve o motivo de não ter gravado, ou null.
 */
export function JustificarEmLote({
  quantidade,
  jaJustificadas,
  limite = 500,
  desligado = false,
  rascunho,
  onJustificar,
}: {
  quantidade: number;
  /** As selecionadas que já têm justificativa (valendo ou aguardando aprovação): a nova substitui. */
  jaJustificadas: number;
  limite?: number;
  /** Um lote da faixa está gravando: o botão espera, e o formulário já aberto também. */
  desligado?: boolean;
  /** Onde fica o texto: com a tela, e não com a faixa, que some quando a seleção esvazia. */
  rascunho: Pick<Rascunho, "textos" | "escrever" | "descartar">;
  onJustificar: (texto: string) => Promise<string | null>;
}) {
  const [aberto, setAberto] = useState(false);
  const texto = rascunho.textos.justificar ?? "";
  useAvisoAoSair(aberto && texto.trim() !== "");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // um envio por vez: o segundo clique antes do primeiro voltar não manda outro lote
  const travado = useRef(false);
  const idTexto = useId();
  const idNota = useId();
  const idDica = useId();
  const idContador = useId();
  const campo = useRef<HTMLTextAreaElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const cancelou = useRef(false);
  // o botão que abriu some: o foco vai ao campo, e volta ao botão no Cancelar, senão cairia no body
  // (depois de justificar, quem cuida do foco é a tela, que esvazia a seleção)
  useEffect(() => {
    if (aberto) campo.current?.focus();
    else if (cancelou.current) {
      cancelou.current = false;
      botao.current?.focus();
    }
  }, [aberto]);
  const acimaDoLimite = quantidade > limite;
  const rotulo = quantidade === 1 ? "Justificar a linha selecionada" : `Justificar as ${quantidade.toLocaleString("pt-BR")} linhas selecionadas`;

  async function enviar() {
    if (travado.current || acimaDoLimite || desligado) return;
    const motivo = texto.trim();
    if (!motivo) {
      setErro(VAZIO);
      return;
    }
    travado.current = true;
    setEnviando(true);
    setErro(null);
    let falha: string | null;
    try {
      falha = await onJustificar(motivo);
    } catch {
      // a Server Action lançou (rede caída, deploy novo no meio) em vez de devolver um Resultado
      falha = SEM_SERVIDOR;
    }
    travado.current = false;
    setEnviando(false);
    setErro(falha);
    if (falha === null) {
      setAberto(false);
      rascunho.descartar("justificar");
    }
  }

  return (
    <>
      {acimaDoLimite && (
        <p className="vg-nota">{`Selecione no máximo ${limite.toLocaleString("pt-BR")} linhas para justificar de uma vez.`}</p>
      )}
      {aberto ? (
        <form
          className="lote-justificativa"
          noValidate
          onSubmit={(evento) => {
            evento.preventDefault();
            void enviar();
          }}
        >
          <div className="field">
            <label htmlFor={idTexto}>Motivo da justificativa</label>
            <MotivosProntos campo={idTexto} desligado={enviando} />
            <textarea
              id={idTexto}
              ref={campo}
              className="input"
              rows={2}
              maxLength={1000}
              required
              aria-describedby={`${idDica} ${idContador} ${idNota}`}
              value={texto}
              disabled={enviando}
              onChange={(evento) => {
                rascunho.escrever("justificar", evento.target.value);
                if (evento.target.value.trim()) setErro((atual) => (atual === VAZIO ? null : atual));
              }}
            />
          </div>
          <ContadorDoLimite id={idContador} texto={texto} />
          <DicaDoMotivo id={idDica} texto={texto} />
          <p id={idNota} className="vg-nota">
            Fica no registro com o seu nome e o horário. Desfazer depois gera um novo registro.
            {jaJustificadas > 0 &&
              ` ${jaJustificadas === 1 ? "1 das selecionadas já tem" : `${jaJustificadas.toLocaleString("pt-BR")} das selecionadas já têm`} justificativa; a nova substitui a de antes, menos onde a justificativa já foi aprovada por quem aprova.`}
          </p>
          <div className="fech-acoes">
            <button type="submit" className="btn btn-primary" disabled={enviando || acimaDoLimite || desligado} aria-busy={enviando || undefined}>
              Justificar
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={enviando}
              onClick={() => {
                cancelou.current = true;
                setAberto(false);
                setErro(null);
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <div className="fech-acoes">
          <button ref={botao} type="button" className="btn btn-secondary" disabled={acimaDoLimite || desligado} onClick={() => setAberto(true)}>
            {rotulo}
          </button>
        </div>
      )}
      {erro && (
        <p role="alert" className="selo selo-risco fech-erro">
          {erro}
        </p>
      )}
    </>
  );
}
