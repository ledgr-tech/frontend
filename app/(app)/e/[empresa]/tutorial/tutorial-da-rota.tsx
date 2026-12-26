"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { caminhoSemEmpresa } from "@/lib/rotas";
import { Tutorial } from "./tutorial";
import { telaDoCaminho } from "./roteiros";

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
  return tela ? <Tutorial key={tela} tela={tela} atraso={atraso} espera={espera} /> : null;
}
