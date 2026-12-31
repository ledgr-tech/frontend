import type { TelaDoTutorial } from "@/lib/preferencias";

// fora do roteiros.ts: a barra do topo e a ajuda perguntam isto em toda tela, e os textos do tutorial só baixam quando ele abre
/** A tela do tutorial pelo endereço; null onde não há tutorial (relatório, assinatura, 404). */
export function telaDoCaminho(caminho: string): TelaDoTutorial | null {
  const partes = caminho.split(/[?#]/)[0].split("/").filter(Boolean);
  if (partes[0] === "visao-geral") return "visao-geral";
  if (partes[0] === "dashboard") return "conciliacoes";
  if (partes[0] === "extratos") return "extratos";
  if (partes[0] === "historico") return "historico";
  if (partes[0] === "fechamentos" && partes.length === 1) return "fechamentos";
  if (partes[0] === "empresas" && partes.length === 1) return "empresas";
  if (partes[0] === "conciliacoes") {
    if (partes[1] === "nova") return "nova-conciliacao";
    if (partes.length === 2) return "comparacao";
    if (partes.length === 3) return "divergencia";
  }
  return null;
}
