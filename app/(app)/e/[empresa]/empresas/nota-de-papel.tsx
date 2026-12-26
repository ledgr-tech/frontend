"use client";

import type { ReactNode } from "react";
import { PAPEL_INDISPONIVEL } from "@/lib/papel";
import { useRoteador } from "@/lib/roteador";
import { useContaIndisponivel } from "../conta";

/** Por que a ação não aparece: o papel ou, com o `GET /me` fora do ar, que ele não foi confirmado. */
export function NotaDePapel({ children }: { children: ReactNode }) {
  const router = useRoteador();
  const indisponivel = useContaIndisponivel();
  if (!indisponivel) return <p className="empresas-nota">{children}</p>;
  return (
    <p role="status" className="empresas-nota">
      {PAPEL_INDISPONIVEL}{" "}
      <button type="button" className="btn btn-secondary" onClick={() => router.refresh()}>
        Tentar de novo
      </button>
    </p>
  );
}
