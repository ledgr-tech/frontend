import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { podeFecharMes } from "@/lib/papel";
import { COOKIE_DA_EMPRESA_RECENTE, caminhoDoConsentimento, ehPedidoDeConexao, ehUuid } from "@/lib/rotas";
import { contaDaSessao } from "../acoes";
import { Consentimento } from "./consentimento";

export const metadata: Metadata = { title: "Autorizar conexão · Ledgr", robots: { index: false } };

/**
 * O consentimento da conexão do ChatGPT ou do Claude (backend #136, front #195). O backend manda o
 * navegador para cá com `?pedido=<id>` depois de conferir o pedido do OAuth. Precisa de sessão: sem ela,
 * vai ao login, que volta para cá com o mesmo pedido (`destinoDepoisDoLogin`).
 */
export default async function AutorizarConexaoPage({
  searchParams,
}: {
  searchParams: Promise<{ pedido?: string | string[] }>;
}) {
  const { pedido } = await searchParams;
  const id = ehPedidoDeConexao(pedido) ? pedido : null;
  const sessao = await auth();
  const login = id ? `/login?voltar=${encodeURIComponent(caminhoDoConsentimento(id))}` : "/login";
  if (!sessao?.user?.email) redirect(login);
  // a sessão que o backend já encerrou também vai ao login, e volta com o mesmo pedido
  const { papel, indisponivel, contaInativa } = await contaDaSessao(login);
  // sem o /me o papel é o menor (D2): a tela diria a um admin que ele não autoriza, e um "Recusar" gastaria o
  // pedido. Melhor a tela de erro com "Tentar de novo", como em (sem-empresa)
  if (indisponivel) throw new Error("Conta indisponível: tente de novo.");
  // a empresa aberta por último no app vem marcada; o cookie é só preferência, a tela confere que está no pedido
  const recente = (await cookies()).get(COOKIE_DA_EMPRESA_RECENTE)?.value;
  return (
    <Consentimento
      // outro pedido, outra tela: autorizar nunca vale para um pedido que não é o que está à vista
      key={id}
      pedido={id}
      email={sessao.user.email}
      podeAutorizar={podeFecharMes(papel)}
      contaInativa={contaInativa}
      empresaAtiva={recente && ehUuid(recente) ? recente : null}
    />
  );
}
