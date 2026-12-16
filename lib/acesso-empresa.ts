export type Prazo = { prazo_dias: number } | { sem_prazo: true };
export type Selecao = { empresa_ids: string[] } & Prazo;
export type AcessoConvite = { tipo: "todas" } | ({ tipo: "empresas" } & Selecao);
export type Acesso = {
  id: string;
  empresa: { id: string; razao_social: string; nome_exibicao: string | null; cnpj: string };
  situacao: "ativo" | "expirado" | "revogado";
  concedido_em: string;
  concedido_por: { nome: string };
  expira_em: string | null;
  revogado_em: string | null;
  revogado_por: { nome: string } | null;
};
export type Acessos = { restrito: boolean; itens: Acesso[] };
export type MudancaAcesso =
  | { acao: "restringir"; restrito: boolean }
  | { acao: "conceder"; selecao: Selecao }
  | { acao: "estender"; id: string; prazo: Prazo }
  | { acao: "revogar"; id: string };

export function prazoValido(p: Prazo): boolean {
  if (!p || typeof p !== "object" || ("sem_prazo" in p && "prazo_dias" in p)) return false;
  return "sem_prazo" in p
    ? p.sem_prazo === true
    : Number.isInteger(p.prazo_dias) && p.prazo_dias >= 1 && p.prazo_dias <= 30;
}

export function soPrazo(p: Prazo): Prazo {
  return "sem_prazo" in p ? { sem_prazo: true } : { prazo_dias: p.prazo_dias };
}

export function dataDeAcesso(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
