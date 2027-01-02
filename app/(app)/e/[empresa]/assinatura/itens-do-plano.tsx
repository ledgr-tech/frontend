import { Check } from "lucide-react";
import type { PlanoId } from "@/lib/assinatura";
import { DETALHES } from "@/lib/medidor-de-planos";

/** O que o plano inclui, sem o que é "em breve": enche a folha quando os preços da Stripe não vêm. Em `span`, porque a folha é um botão. */
export function ItensDoPlano({ plano }: { plano: PlanoId }) {
  return (
    <span className="ass-folha-itens">
      {DETALHES[plano].itens.map(([item, emBreve]) => !emBreve && (
        <span key={item}>
          <Check aria-hidden="true" />
          <span>{item}</span>
        </span>
      ))}
    </span>
  );
}
