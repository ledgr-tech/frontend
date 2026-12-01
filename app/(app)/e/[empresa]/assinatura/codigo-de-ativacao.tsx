"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { formatarDiaCurto, NOME_DO_PLANO } from "@/lib/assinatura";
import { useRoteador } from "@/lib/roteador";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { resgatarCodigo } from "./acoes";

/**
 * "Tenho um código de ativação", das empresas piloto: o código libera um plano por um prazo. O campo só
 * aparece quando a conta ainda não assina (`podeUsar`); o aviso de sucesso fica montado mesmo depois que o
 * /me relido esconde o campo. O código vive só no campo: nada dele vai para a URL nem para o navegador.
 */
export function CodigoDeAtivacao({ podeUsar }: { podeUsar: boolean }) {
  const idCampo = useId();
  const { refresh } = useRoteador();
  const travado = useRef(false);
  const [codigo, setCodigo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [liberado, setLiberado] = useState<string | null>(null);

  async function ativar(evento: FormEvent) {
    evento.preventDefault();
    if (travado.current) return;
    travado.current = true;
    setEnviando(true);
    setErro(null);
    setLiberado(null);
    const resposta = await resgatarCodigo(codigo).catch(() => ({ ok: false as const, status: 0, erro: SEM_SERVIDOR }));
    travado.current = false;
    setEnviando(false);
    if (!resposta.ok) {
      setErro(resposta.erro);
      // 409: a conta já está ativa (outra aba, ou o webhook chegou); relê o /me
      if (resposta.status === 409) refresh();
      return;
    }
    setCodigo("");
    const { plano, ate } = resposta.dados;
    const nome = plano ? `Plano ${NOME_DO_PLANO[plano]} liberado` : "Código ativado";
    setLiberado(ate ? `${nome} até ${formatarDiaCurto(ate, new Date())}.` : `${nome}.`);
    refresh();
  }

  return (
    <>
      {podeUsar && (
        <details className="ass-codigo">
          <summary>Tenho um código de ativação</summary>
          <form className="ass-codigo-form" onSubmit={ativar}>
            <label htmlFor={idCampo}>Código de ativação</label>
            <div className="ass-codigo-linha">
              <input
                id={idCampo}
                className="input"
                value={codigo}
                onChange={(evento) => setCodigo(evento.target.value)}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={erro ? true : undefined}
                aria-describedby={erro ? `${idCampo}-erro` : undefined}
              />
              <button type="submit" className="btn btn-secondary" disabled={enviando || !codigo.trim()}>
                {enviando ? "Ativando…" : "Ativar"}
              </button>
            </div>
            {erro && (
              <p id={`${idCampo}-erro`} role="alert" className="ass-plano-erro">
                {erro}
              </p>
            )}
          </form>
        </details>
      )}
      {/* sempre montado: uma região que já nasce com o texto não é lida; aria-live e não role="status",
          que fica com a volta da Stripe, a única da tela */}
      <p aria-live="polite" className="ass-codigo-ok">
        {liberado}
      </p>
    </>
  );
}
