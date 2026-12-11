import type { Metadata } from "next";
import { auth } from "@/auth";
import { ehErroConviteGoogle, googleLigado } from "@/lib/google";
import { AceitarConvite } from "./formulario";

export const metadata: Metadata = { title: "Aceitar convite · Ledgr" };

/**
 * A página do link do convite (backend #69). Pública, como todo o grupo
 * `(auth)`: quem barra quem não entrou é o `(app)/e/[empresa]/layout.tsx`. Daqui sai o que
 * o servidor sabe e o navegador não: se já há uma sessão aberta e, na volta do
 * Google com recusa (`?google=`), o motivo. O convite em si vem só do link do e-mail:
 * o cookie da ida ao Google sai na volta (#592).
 */
export default async function AceitarConvitePage({
  searchParams,
}: {
  searchParams: Promise<{ google?: string | string[] }>;
}) {
  const motivo = (await searchParams).google;
  const erro = ehErroConviteGoogle(motivo) ? motivo : null;
  const sessao = await auth();
  return <AceitarConvite conectadoComo={erro ? null : (sessao?.user?.email ?? null)} google={{ ligado: googleLigado(), erro }} />;
}
