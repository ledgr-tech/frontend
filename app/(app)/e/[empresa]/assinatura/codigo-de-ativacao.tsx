"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { formatarDiaCurto, NOME_DO_PLANO } from "@/lib/assinatura";
import { useRoteador } from "@/lib/roteador";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { MensagemErro } from "../../../../(auth)/_compartilhado/mensagem-erro";
import { resgatarCodigo } from "./acoes";
import { AvisoDeContaInativa, useContaInativa } from "../conta";

/**
 * "Tenho um código de ativação", das empresas piloto: o código libera um plano por um prazo. Quem mostra o
 * campo é o painel (admin; sem plano, em teste ou com o teste encerrado, sem assinatura na Stripe), e o aviso vai para ele
 * (`aoLiberar`), porque o /me relido pode esconder este campo, ou a tela inteira. O código vive só no campo:
 * nada dele vai para a URL nem para o navegador.
 */
export function CodigoDeAtivacao({ aoLiberar }: { aoLiberar: (aviso: string | null) => void }) {
  const inativa = useContaInativa();
  const idCampo = useId();
  const { refresh } = useRoteador();
  const travado = useRef(false);
  const [codigo, setCodigo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function ativar(evento: FormEvent) {
    evento.preventDefault();
    if (travado.current) return;
    travado.current = true;
    setEnviando(true);
    setErro(null);
    aoLiberar(null);
    const resposta = await resgatarCodigo(codigo).catch(() => ({ ok: false as const, status: 0, erro: SEM_SERVIDOR }));
    travado.current = false;
    setEnviando(false);
    if (!resposta.ok) {
      setErro(resposta.erro);
      // 403: o papel mudou em outra aba, relê o /me. O 409 não relê: o /me novo esconderia o campo, e a
      // mensagem do backend junto com ele, antes de a pessoa ler
      if (resposta.status === 403) refresh();
      return;
    }
    setCodigo("");
    const { plano, ate } = resposta.dados;
    const nome = plano ? `Plano ${NOME_DO_PLANO[plano]} liberado` : "Código ativado";
    aoLiberar(ate ? `${nome} até ${formatarDiaCurto(ate, new Date())}.` : `${nome}.`);
    refresh();
  }

  // resgatar grava (POST /assinatura/codigo): a conta inativa recusa, e o código não a reativa
  if (inativa) return <AvisoDeContaInativa />;
  return (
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
            maxLength={64}
            spellCheck={false}
            aria-invalid={erro ? true : undefined}
            aria-describedby={erro ? `${idCampo}-erro` : undefined}
          />
          <button type="submit" className="btn btn-secondary" disabled={enviando || !codigo.trim()}>
            {enviando ? "Ativando…" : "Ativar"}
          </button>
        </div>
        {erro && <MensagemErro id={`${idCampo}-erro`}>{erro}</MensagemErro>}
      </form>
    </details>
  );
}
