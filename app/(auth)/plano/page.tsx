import { redirect } from "next/navigation";

/**
 * A escolha do plano que começava o teste (`POST /empresa/plano`, obsoleto desde o backend #180) saiu: ela não
 * gravava mais nada, e a conta sem plano ficava presa aqui (#636). O endereço segue valendo para quem está com
 * esta aba aberta ou o guardou.
 */
export default function PlanoPage() {
  redirect("/assinatura");
}
