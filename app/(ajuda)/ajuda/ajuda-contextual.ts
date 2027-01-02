import type { TelaDoTutorial } from "@/lib/preferencias";
import type { FuncaoDaAjuda } from "./paginas";

// O menu e a conversa precisam do destino, sem trazer os artigos da Central para cada tela.
const PAGINA_DA_TELA: Record<TelaDoTutorial, string> = {
  "visao-geral": "visao-geral",
  conciliacoes: "conciliacoes",
  "nova-conciliacao": "nova-conciliacao",
  comparacao: "comparacao",
  divergencia: "detalhe-da-linha",
  extratos: "extratos",
  historico: "historico",
  fechamentos: "fechamentos",
  empresas: "empresas",
  configuracoes: "configuracoes",
};

export function idDaAjuda(tela: TelaDoTutorial | null): string | null {
  return tela ? PAGINA_DA_TELA[tela] : null;
}

// A resposta local deve continuar disponível mesmo quando o assistente remoto estiver desligado.
export const FECHAR_O_MES: FuncaoDaAjuda = {
  id: "fechar",
  titulo: "Fechar o mês",
  faz: "Com tudo pronto, o mês fecha num clique. Com pendências, dá para fechar mesmo assim, registrando uma ressalva.",
  passos: [
    "Clique em **Fechar** seguido do nome do mês, por exemplo **Fechar agosto**.",
    "Com pendências, o botão principal vira **Revisar pendências** ou **Ver extratos**, e leva ao que falta.",
    "Para fechar com pendências, clique em **Fechar mesmo assim**, leia o aviso e escreva a ressalva no campo **Ressalva**, com até 1000 caracteres. Depois, clique em **Fechar com ressalva**, ou em **Cancelar** para desistir.",
  ],
  // no dia em que o backend ligar APROVACAO_JUSTIFICATIVAS_HABILITADA (#132), volta depois de "Fechado com ressalva":
  // "**Fechar mesmo assim** não aparece enquanto houver justificativa esperando aprovação."
  nota: "A ressalva fica registrada no fechamento, com o nome de quem fechou e o horário, e o mês aparece como **Fechado com ressalva**. Não é preciso fechar um mês para começar o seguinte. Só o administrador e o gestor fecham e reabrem o mês. Mês fechado trava a comparação: ninguém confere, justifica ou concilia de novo até reabrir.",
};
