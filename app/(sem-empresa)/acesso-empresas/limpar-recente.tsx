"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { COOKIE_DA_EMPRESA_RECENTE } from "@/lib/rotas";

export function AtualizarLista() {
  const router = useRouter();
  useEffect(() => {
    document.cookie = `${COOKIE_DA_EMPRESA_RECENTE}=; Path=/; Max-Age=0; SameSite=Lax`;
  }, []);
  return (
    <button className="btn btn-secondary" onClick={() => router.refresh()}>
      Atualizar lista
    </button>
  );
}
