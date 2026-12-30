"use client";

import { useTransition, type ReactNode } from "react";
import { SUPORTE, escreverPara } from "@/lib/contatos";
import Link from "@/lib/link-do-app";
import { useRoteador } from "@/lib/roteador";
import { TelaDeAviso } from "@/app/tela-de-aviso";

const SE_CONTINUAR = (
  <>
    Se continuar, escreva para <a href={escreverPara(SUPORTE)}>{SUPORTE}</a>.
  </>
);

/**
 * Sem status, a Server Action nem respondeu: para a pessoa, é o mesmo que o servidor fora.
 * Numa `releitura`, a tela pode ter acabado de gravar: não se afirma que nada mudou.
 */
export function causaDaFalha(status?: number, releitura = false): {
  texto: ReactNode;
  mascote: "neutro" | "tomadas" | "ampulheta" | "porta";
} {
  const nadaMudou = releitura ? "" : "Nenhum dado foi alterado. ";
  if (status === 429) {
    return { texto: `Foram muitos pedidos seguidos. Espere um minuto e tente de novo. ${nadaMudou}`.trim(), mascote: "ampulheta" };
  }
  if (status === 403) {
    return {
      texto: <>O seu acesso nesta empresa não abre esta tela. {nadaMudou}Se precisar dela, peça a um administrador.</>,
      mascote: "porta",
    };
  }
  if (status === undefined || status === 0 || status >= 500) {
    return { texto: <>O Ledgr não conseguiu falar com o servidor agora. {nadaMudou}{SE_CONTINUAR}</>, mascote: "tomadas" };
  }
  return { texto: <>O pedido não deu certo desta vez. {nadaMudou}{SE_CONTINUAR}</>, mascote: "neutro" };
}

/**
 * Uma tela inteira que não carregou, com a causa e o que fazer. Por padrão, "Tentar de novo" relê a página
 * no servidor sem recarregar o navegador; a tela que carrega no cliente passa o próprio `tentar`.
 */
export function FalhaAoCarregar({
  oQue,
  status,
  texto,
  releitura,
  tentar,
  voltar = { href: "/visao-geral", rotulo: "Ir para a visão geral" },
  nivel = "h2",
}: {
  /** "os fechamentos": completa "Não foi possível carregar". */
  oQue: string;
  status?: number;
  /** No lugar do texto da causa, quando a tela tem um melhor. */
  texto?: ReactNode;
  /** A tela já estava aberta e falhou ao reler: `aviso` é o que ela dizia ter gravado. */
  releitura?: { aviso: string | null };
  tentar?: () => void;
  /** `null` onde o link não levaria a lugar novo. */
  voltar?: { href: string; rotulo: string } | null;
  nivel?: "h1" | "h2";
}) {
  const router = useRoteador();
  const [tentando, iniciar] = useTransition();
  const causa = causaDaFalha(status, !!releitura);
  return (
    <div role="alert">
      <TelaDeAviso titulo={`Não foi possível carregar ${oQue}.`} texto={texto ?? (releitura?.aviso ? <>{releitura.aviso} {causa.texto}</> : causa.texto)} mascote={causa.mascote} nivel={nivel}>
        <button
          type="button"
          className="btn btn-primary"
          disabled={tentando}
          onClick={() => (tentar ? tentar() : iniciar(() => router.refresh()))}
        >
          {tentando ? "Tentando…" : "Tentar de novo"}
        </button>
        {voltar && (
          <Link href={voltar.href} className="btn btn-secondary">
            {voltar.rotulo}
          </Link>
        )}
      </TelaDeAviso>
    </div>
  );
}
