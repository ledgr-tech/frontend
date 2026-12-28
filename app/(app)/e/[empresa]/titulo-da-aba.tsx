"use client";

import { usePathname } from "next/navigation";
import { caminhoSemEmpresa } from "@/lib/rotas";
import { tituloDoRelatorio } from "./fechamentos/fechamento";

// o nome de cada tela, o mesmo do menu
const TELAS: Record<string, string> = {
  "visao-geral": "Visão geral",
  extratos: "Extratos",
  dashboard: "Conciliações",
  fechamentos: "Fechamentos",
  historico: "Histórico",
  empresas: "Empresas",
  assinatura: "Assinatura",
};

function nomeDaTela(caminho: string): string | undefined {
  const [secao, id, parte, importacao] = caminhoSemEmpresa(caminho).split("/").filter(Boolean);
  if (secao === "fechamentos" && parte === "relatorio") return tituloDoRelatorio(id);
  if (secao !== "conciliacoes") return TELAS[secao];
  if (id !== "nova") return parte ? "Detalhe do lançamento" : "Comparação direta";
  if (parte !== "ia") return "Nova conciliação";
  return importacao ? "Conferir a importação" : "Importar via IA";
}

/**
 * O nome da aba (#714): a tela e a empresa ativa, como "Fechamentos · Telha Certa". Separa uma aba da outra, é o que
 * o Next anuncia ao leitor de tela na troca de tela, e no relatório vira o nome do PDF. Sai do endereço, e não do
 * `metadata` do Next, que pediria o `GET /me` a cada navegação (60 por minuto); por isso o layout do app o deixa nulo.
 * O detalhe não leva a descrição do lançamento: o nome da aba fica no histórico do navegador.
 */
export function TituloDaAba({ empresa }: { empresa: string }) {
  const tela = nomeDaTela(usePathname());
  return <title>{[tela, empresa || "Ledgr"].filter(Boolean).join(" · ")}</title>;
}
