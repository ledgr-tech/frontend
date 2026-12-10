import type { Metadata } from "next";
import { auth } from "@/auth";
import { fonteDestaque } from "../../(marketing)/fonte-destaque";
import { Novidades } from "./novidades";

export const metadata: Metadata = { title: "Novidades do Ledgr" };

/**
 * As Novidades (`/novidades`): o que mudou no Ledgr, em edições, no layout da Central (tela cheia, com login).
 * Os dados são de `lib/novidades.ts`; o "visto" fica no navegador, por e-mail (`lib/novidades-vistas.ts`).
 */
export default async function NovidadesPage() {
  // o layout já mandou ao login quem não tem sessão: aqui o e-mail só separa o "visto" de cada pessoa
  const sessao = await auth();
  return (
    <div className={fonteDestaque.variable}>
      <Novidades email={sessao?.user?.email ?? ""} />
    </div>
  );
}
