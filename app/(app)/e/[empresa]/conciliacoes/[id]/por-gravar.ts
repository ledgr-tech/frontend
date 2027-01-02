import { useEffect, useEffectEvent } from "react";
import { SESSAO_VENCIDA, guardarPorGravar, retomarPorGravar } from "@/lib/sessao-vencida";
import { useDemonstracao, useEmail } from "../../conta";
import { VAZIO, type Modo, type Rascunhos } from "./rascunhos";

/**
 * Se a sessão vence com a comparação aberta, os textos dela ficam nesta aba até a mesma pessoa entrar e voltar à mesma
 * rodada. Mora na página, e não no `useRascunhos`, que a demonstração da página inicial também usa.
 */
export function usePorGravar(rodadaAberta: string, { guardados, setGuardados }: Pick<Rascunhos, "guardados" | "setGuardados">) {
  const email = useEmail();
  const dono = useDemonstracao() ? "" : email;
  const guardar = useEffectEvent(() =>
    guardarPorGravar(
      dono,
      Object.fromEntries(
        Object.entries(guardados).flatMap(([id, { textos }]) => Object.entries(textos).map(([modo, texto]) => [`${id}#${modo}`, texto])),
      ),
    ),
  );
  useEffect(() => {
    const aoVencer = () => guardar();
    window.addEventListener(SESSAO_VENCIDA, aoVencer);
    return () => window.removeEventListener(SESSAO_VENCIDA, aoVencer);
  }, []);
  useEffect(() => {
    if (!rodadaAberta) return;
    const voltaram = Object.entries(retomarPorGravar(dono, `${rodadaAberta}#`));
    if (voltaram.length === 0) return;
    setGuardados((todos) => {
      const novos = { ...todos };
      for (const [chave, texto] of voltaram) {
        const corte = chave.lastIndexOf("#");
        const id = chave.slice(0, corte);
        const modo = chave.slice(corte + 1) as Modo;
        novos[id] = { ...VAZIO, aberto: modo, textos: { ...novos[id]?.textos, [modo]: texto } };
      }
      return novos;
    });
  }, [dono, rodadaAberta, setGuardados]);
}
