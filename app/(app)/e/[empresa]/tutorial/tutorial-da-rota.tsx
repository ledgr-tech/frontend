"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ABRIR_TUTORIAL } from "@/lib/eventos";
import type { TelaDoTutorial } from "@/lib/preferencias";
import { caminhoSemEmpresa } from "@/lib/rotas";
import { usePreferencias } from "../conta";
import { sobDemanda } from "../sob-demanda";
import { telaDoCaminho } from "./tela-do-caminho";

// o cartão e os textos só baixam na primeira visita à tela ou em "Rever o tutorial"
const Tutorial = sobDemanda(() => import("./tutorial").then((modulo) => modulo.Tutorial));

/** A tela com tutorial agora, ou null: o cartão e o "Rever o tutorial" do menu Ajuda perguntam aqui. */
export function useTelaDoTutorial() {
  const tela = telaDoCaminho(caminhoSemEmpresa(usePathname()));
  // a Nova conciliação em modo reenvio (?sistemaAnterior=) é outra tarefa: quem chega ali já sabe conciliar
  const reenvio = useSearchParams()?.has("sistemaAnterior") && tela === "nova-conciliacao";
  return reenvio ? null : tela;
}

/** O tutorial da tela aberta. A `key` remonta o cartão ao trocar de tela, e o destaque da anterior sai. */
export function TutorialDaRota({ atraso, espera }: { atraso?: number; espera?: number }) {
  const tela = useTelaDoTutorial();
  return tela ? <TutorialSePreciso key={tela} tela={tela} atraso={atraso} espera={espera} /> : null;
}

function TutorialSePreciso({ tela, atraso, espera }: { tela: TelaDoTutorial; atraso?: number; espera?: number }) {
  const { carregado, tutorialDispensado } = usePreferencias();
  const [pedido, setPedido] = useState(false);
  const [falhou, setFalhou] = useState(false);
  // abrir já dispensa o tutorial da tela: o cartão que chegou fica
  const [chegou, setChegou] = useState(false);
  const precisa = pedido || (carregado && !tutorialDispensado(tela));

  useEffect(() => {
    if (chegou || falhou || !precisa) return;
    let vigente = true;
    Tutorial.preparar().then(
      () => vigente && setChegou(true),
      () => vigente && setFalhou(true),
    );
    return () => {
      vigente = false;
    };
  }, [chegou, falhou, precisa]);

  // com o cartão na tela, quem ouve o "Rever o tutorial" é ele; antes disso, o pedido também tenta de novo o download
  function pedir() {
    setPedido(true);
    setFalhou(false);
  }
  useEffect(() => {
    window.addEventListener(ABRIR_TUTORIAL, pedir);
    return () => window.removeEventListener(ABRIR_TUTORIAL, pedir);
  }, []);

  if (chegou) return <Tutorial tela={tela} atraso={atraso} espera={espera} abrirNaChegada={pedido} />;
  // na primeira visita ninguém pediu o tutorial: a falha só aparece para quem clicou
  if (!pedido || !falhou) return null;
  return (
    <div className="tutorial-envelope">
      <div className="card tutorial">
        <p role="alert">Não foi possível abrir o tutorial. Tente de novo ou recarregue a página.</p>
        <div className="dialog-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setPedido(false)}>
            Fechar
          </button>
          <button type="button" className="btn btn-secondary" onClick={pedir}>
            Tentar de novo
          </button>
        </div>
      </div>
    </div>
  );
}
