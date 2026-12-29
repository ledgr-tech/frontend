"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRoteador } from "@/lib/roteador";
import { usePapel } from "../conta";
import { carregarEquipe, type Equipe } from "../equipe/acoes";

export type EstadoDaEquipe = Equipe | "carregando" | "sem-rota" | "falhou";

/** Carrega a equipe ao montar; `recarregar` volta a "carregando" e busca de novo. */
export function useEquipe(): {
  estado: EstadoDaEquipe;
  recarregar: () => void;
  aplicar: (depois: (equipe: Equipe) => Equipe) => void;
} {
  const papel = usePapel();
  const router = useRoteador();
  // undefined até a primeira busca (e de novo no "Tentar de novo")
  const [estado, setEstado] = useState<EstadoDaEquipe | undefined>(undefined);

  // só a última busca vale: a de antes, que responde depois, traria a lista velha
  const busca = useRef(0);
  const carregar = useCallback(() => {
    const esta = ++busca.current;
    carregarEquipe(papel).then(
      (resposta) => {
        if (esta !== busca.current) return;
        if (resposta.ok) setEstado(resposta.dados);
        else if (resposta.status === 401) router.push("/login");
        else setEstado(resposta.status === 404 ? "sem-rota" : "falhou");
      },
      () => {
        if (esta === busca.current) setEstado("falhou");
      },
    );
  }, [papel, router]);

  useEffect(() => {
    if (estado !== undefined) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEstado("carregando");
    carregar();
  }, [estado, carregar]);

  // o papel que voltou depois de uma falha do /me, ou mudou por fora: a lista lida como analista não traz os convites
  const papelLido = useRef(papel);
  useEffect(() => {
    if (papelLido.current === papel) return;
    papelLido.current = papel;
    carregar();
  }, [papel, carregar]);

  const recarregar = useCallback(() => setEstado(undefined), []);
  const aplicar = useCallback((depois: (equipe: Equipe) => Equipe) => {
    setEstado((atual) => (typeof atual === "object" ? depois(atual) : atual));
  }, []);

  return { estado: estado ?? "carregando", recarregar, aplicar };
}
