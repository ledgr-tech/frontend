"use client";

import { useEffect, useState } from "react";
import { useAcessoRestrito, useAcessoPorEmpresa, useEmpresaAtiva, useEmpresasDaConta } from "@/lib/empresa-ativa";
import { dataDeAcesso } from "@/lib/acesso-empresa";
import { useRoteador } from "@/lib/roteador";
import { contaDaSessao } from "../../../(auth)/acoes";
import { usePapel } from "./conta";

const DOIS_DIAS = 48 * 60 * 60 * 1000;

export function AvisoDeAcesso() {
  const restrito = useAcessoRestrito();
  const habilitado = useAcessoPorEmpresa();
  const papel = usePapel();
  const fim = useEmpresaAtiva()?.acessoExpiraEm;
  const router = useRoteador();
  const [agora, marcar] = useState(() => Date.now());
  const conhecido = JSON.stringify([papel, restrito, useEmpresasDaConta()]);
  useEffect(() => {
    if (!habilitado || papel !== "analista") return;
    const atualizar = () => router.refresh();
    // só relê a tela se o acesso mudou: a releitura leva a rolagem ao topo e, sem internet ou com o detalhe aberto
    // sobre um filtro, recarrega a página e perde o que estava por gravar (#714)
    async function conferirAcesso() {
      const conta = await contaDaSessao().catch(() => null);
      if (!conta || conta.indisponivel) return;
      if (JSON.stringify([conta.papel, conta.acessoRestrito, conta.empresas]) !== conhecido) atualizar();
    }
    window.addEventListener("focus", conferirAcesso);
    let timer: ReturnType<typeof setTimeout>;
    function conferir() {
      const resta = Date.parse(fim ?? "") - Date.now();
      if (!Number.isFinite(resta)) return;
      if (resta <= 0) return atualizar();
      marcar(Date.now());
      timer = setTimeout(conferir, Math.min(2_000_000_000, resta > DOIS_DIAS ? resta - DOIS_DIAS : resta));
    }
    conferir();
    return () => {
      window.removeEventListener("focus", conferirAcesso);
      clearTimeout(timer);
    };
  }, [habilitado, papel, fim, conhecido, router]);
  if (!restrito || !fim || !Number.isFinite(Date.parse(fim)) || Date.parse(fim) - agora > DOIS_DIAS) return null;
  return (
    <p role="status" className="empresas-nota">
      Seu acesso a esta empresa termina em {dataDeAcesso(fim)}. Se precisar de mais tempo, fale com o gestor.
    </p>
  );
}
