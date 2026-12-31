"use client";

import { useEffect, useRef, useState } from "react";
import { useRoteador } from "@/lib/roteador";
import { useEmpresaAtiva } from "@/lib/empresa-ativa";
import { carregarContextoDoAssistente } from "../conciliacoes/acoes";
import { MascoteNoArco, type MascoteNoApp } from "../mascote-no-arco";
import { sobDemanda } from "../sob-demanda";
import type { Contexto } from "./respostas";
import { TopoDoLedgr } from "./topo-do-ledgr";

// a conversa e as respostas prontas só baixam no primeiro clique em "Fale com o Ledgr"
const Conversa = sobDemanda(
  () => import("./conversa").then((modulo) => modulo.Conversa),
  ({ onFechar }, falha) => (
    <>
      <TopoDoLedgr status={falha ? undefined : "abrindo…"} onFechar={onFechar} />
      <div className="asst-painel-corpo">{falha || <p aria-busy="true">Abrindo a conversa…</p>}</div>
    </>
  ),
);

type Estado =
  | { situacao: "carregando" }
  | { situacao: "falhou" }
  | { situacao: "vazio" }
  | { situacao: "pronto"; contexto: Contexto };

/**
 * "Fale com o Ledgr" como no design: um painel que abre ao lado do cartão do
 * menu, não uma tela. Vive no menu, que é do layout: um link da conversa fecha o
 * painel, mas a conversa continua montada para quando reabrir. Lê o mesmo que a visão geral (a
 * última conciliação) ao abrir pela primeira vez e antes de responder sobre o mês.
 * Trocar de empresa relê o contexto e remonta a conversa: o histórico da anterior não fica.
 */
export function PainelAssistente({ id, aberto = true, onFechar }: { id: string; aberto?: boolean; onFechar: () => void }) {
  const router = useRoteador();
  const empresaId = useEmpresaAtiva()?.id ?? "";
  const [estado, setEstado] = useState<Estado>({ situacao: "carregando" });
  const mascote = useRef<MascoteNoApp>(null);
  const pedido = useRef(0);
  const empresaLida = useRef(empresaId);
  if (empresaLida.current !== empresaId) {
    empresaLida.current = empresaId;
    setEstado({ situacao: "carregando" });
  }

  // junto com a leitura do mês, e não depois dela; se falhar, a própria conversa diz e tenta de novo
  useEffect(() => void Conversa.preparar().catch(() => undefined), []);

  useEffect(() => {
    const atual = ++pedido.current;
    carregarContextoDoAssistente()
      .then((resposta) => {
        if (atual !== pedido.current) return;
        if (!resposta.ok && resposta.status === 401) {
          router.push("/login");
          return;
        }
        if (!resposta.ok) {
          setEstado({ situacao: "falhou" });
          return;
        }
        const contexto = resposta.dados;
        setEstado(contexto ? { situacao: "pronto", contexto } : { situacao: "vazio" });
      })
      // a Server Action lançou (rede, deploy novo no meio) em vez de devolver um Resultado
      .catch(() => atual === pedido.current && setEstado({ situacao: "falhou" }));
    return () => {
      pedido.current += 1;
    };
  }, [router, empresaId]);

  async function atualizarContexto() {
    const atual = pedido.current;
    const resposta = await carregarContextoDoAssistente();
    if (atual !== pedido.current) return resposta;
    if (resposta.ok) {
      const contexto = resposta.dados;
      setEstado(contexto ? { situacao: "pronto", contexto } : { situacao: "vazio" });
    }
    return resposta;
  }

  return (
    // não modal: dá para ler a conversa e mexer na tela ao lado ao mesmo tempo
    <section
      id={id}
      className="asst-painel"
      role="dialog"
      aria-label="Fale com o Ledgr"
      aria-hidden={!aberto || undefined}
      inert={!aberto}
      tabIndex={-1}
      onKeyDown={(evento) => {
        if (evento.key !== "Escape") return;
        evento.preventDefault();
        evento.stopPropagation();
        onFechar();
      }}
    >
      {estado.situacao === "carregando" ? (
        <>
          <TopoDoLedgr status="abrindo…" onFechar={onFechar} />
          <div className="asst-painel-corpo">
            <p aria-busy="true">Lendo a última conciliação…</p>
          </div>
        </>
      ) : (
        <Conversa
          key={empresaId}
          contexto={estado.situacao === "pronto" ? estado.contexto : null}
          semDados={estado.situacao === "falhou" ? "falhou" : "vazio"}
          aberta={aberto}
          atualizarContexto={atualizarContexto}
          onFechar={onFechar}
          mascote={mascote}
        />
      )}
      {/* fora do topo, que é trocado quando a leitura termina: ele chegaria duas vezes */}
      {aberto && <MascoteNoArco lugar="chat" mascote={mascote} />}
    </section>
  );
}
