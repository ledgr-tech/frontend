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
const Tutorial = sobDemanda(
  () => import("./tutorial").then((modulo) => modulo.Tutorial),
  () => null,
);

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
  // abrir já dispensa o tutorial da tela: o que montou fica montado
  const [montado, setMontado] = useState(false);
  if (!montado && (pedido || (carregado && !tutorialDispensado(tela)))) setMontado(true);

  // depois de montado, quem ouve o "Rever o tutorial" é o próprio cartão
  useEffect(() => {
    const pedir = () => setPedido(true);
    window.addEventListener(ABRIR_TUTORIAL, pedir);
    return () => window.removeEventListener(ABRIR_TUTORIAL, pedir);
  }, []);

  return montado ? <Tutorial tela={tela} atraso={atraso} espera={espera} abrirNaChegada={pedido} /> : null;
}
