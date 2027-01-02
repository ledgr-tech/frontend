"use client";

import { useEffect, useId, useRef, useState } from "react";
import { caminhoDaConciliacao } from "@/lib/caminhos";
import Link from "@/lib/link-do-app";
import { useRoteador } from "@/lib/roteador";
import { MensagemErro } from "../../../../../../../(auth)/_compartilhado/mensagem-erro";
import type { Falha } from "../../../acoes";
import { AvisoDeContaInativa, useCobranca, useContaInativa } from "../../../../conta";
import { concluirNovaVersaoIa, type ContextoNovaVersaoIa } from "../acoes";
import { avisarConciliacaoMudou } from "@/lib/eventos";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";

export function RetomarNovaVersao({
  contexto,
  importacaoId,
  falhaInicial,
}: {
  contexto: ContextoNovaVersaoIa & { arquivoBanco: string };
  importacaoId: string;
  falhaInicial?: Falha;
}) {
  const { banco, sistemaAnterior, arquivoBanco } = contexto;
  const roteador = useRoteador();
  const cobranca = useCobranca();
  const inativa = useContaInativa();
  const idErro = useId();
  const [falha, setFalha] = useState(falhaInicial);
  const [ocupado, setOcupado] = useState(false);
  const trava = useRef(false);
  // quem saiu da tela durante a espera não é puxado de volta
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  async function tentar() {
    if (inativa || trava.current) return;
    trava.current = true;
    setOcupado(true);
    setFalha(undefined);
    let navegando = false;
    try {
      const r = await concluirNovaVersaoIa(contexto, importacaoId, true);
      if (r.ok) {
        avisarConciliacaoMudou();
        if (vivo.current) roteador.replace(caminhoDaConciliacao(banco, r.dados.extratoId));
        navegando = true;
      } else if (r.status === 401) {
        if (vivo.current) roteador.push("/login");
        navegando = true;
      } else {
        setFalha(r);
      }
    } catch {
      setFalha({ ok: false, status: 0, erro: SEM_SERVIDOR });
    } finally {
      if (!navegando) {
        trava.current = false;
        setOcupado(false);
      }
    }
  }

  return (
    <div className="nova-corpo">
      <section className="ia-prompt">
        <h2>Extrato do sistema confirmado</h2>
        <p className="dialog-body">Você pode usar o arquivo já confirmado para concluir a conciliação com {arquivoBanco}.</p>
        {falha && <MensagemErro id={idErro}>{falha.erro}</MensagemErro>}
        <div className="dialog-actions">
          <Link href={caminhoDaConciliacao(banco, sistemaAnterior)} className="btn btn-secondary">
            Voltar à comparação
          </Link>
          {falha?.status === 402 && cobranca && <Link href="/assinatura" className="btn btn-secondary">Ver os planos</Link>}
          <button type="button" className="btn btn-primary" onClick={tentar} disabled={ocupado || inativa} aria-busy={ocupado}>
            {ocupado ? "Conciliando…" : "Tentar conciliar novamente"}
          </button>
        </div>
        <AvisoDeContaInativa />
      </section>
    </div>
  );
}
