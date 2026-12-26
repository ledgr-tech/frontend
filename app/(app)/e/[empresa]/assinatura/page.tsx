import { redirecionarNoApp } from "@/lib/rotas-servidor";
import { contaDaSessao } from "../../../../(auth)/acoes";
import { TelaCarregada } from "../../../../transicao-de-tela";
import { precosDaAssinatura } from "./acoes";
import { PainelDaAssinatura } from "./painel";

/**
 * Os preços vêm da Stripe pelo backend (#180); sem eles, o painel desliga o Assinar; se a leitura falhou, diz isso.
 * Com a cobrança desligada (`cobranca_habilitada` do `GET /me`) a tela não existe: vai para a Visão geral
 * antes de pedir os preços, que respondem 503.
 */
export default async function AssinaturaPage() {
  // O layout e esta página compartilham a leitura de /me durante o mesmo render.
  // se o /me falhou, não dá para saber: a tela segue (a volta da Stripe não pode cair na Visão geral)
  const conta = await contaDaSessao();
  if (!conta.cobrancaHabilitada && !conta.indisponivel) return redirecionarNoApp("/visao-geral");
  return (
    <TelaCarregada>
      <PainelDaAssinatura precos={await precosDaAssinatura()} />
    </TelaCarregada>
  );
}
