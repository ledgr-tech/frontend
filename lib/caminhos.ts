import type { StatusLinha } from "./mock-data";

/** O filtro e a ordem da tabela no endereço da conciliação (`useFiltroNaUrl`). */
const RECORTE = ["status", "direcao", "ordem"];

/**
 * O endereço de uma conciliação na tela.
 *
 * O resultado parte do extrato do banco, mas é o par que identifica uma
 * conciliação: o mesmo extrato do banco pode ter sido conciliado com mais de um
 * arquivo do sistema, e sem o do sistema o backend devolve as linhas de todos
 * os pares misturadas. Por isso ele viaja na URL, em `?sistema=`.
 *
 * `endereco` é o da tela atual, de onde sai o recorte da tabela: a linha o leva e o devolve, e "Voltar para a
 * conciliação" cai no mesmo filtro e na mesma ordem (#714).
 */
export function caminhoDaConciliacao(
  extratoBancoId: string,
  extratoSistemaId?: string,
  linhaId?: string,
  endereco?: URLSearchParams,
): string {
  const linha = linhaId ? `/${encodeURIComponent(linhaId)}` : "";
  const busca = new URLSearchParams();
  if (extratoSistemaId) busca.set("sistema", extratoSistemaId);
  for (const nome of RECORTE) {
    const valor = endereco?.get(nome);
    if (valor) busca.set(nome, valor);
  }
  const query = busca.toString();
  return `/conciliacoes/${encodeURIComponent(extratoBancoId)}${linha}${query ? `?${query}` : ""}`;
}

/**
 * A nova versão do extrato do sistema, na tela da Nova conciliação (os ids dão o resto do contexto).
 * Fica em /conciliacoes/nova, nunca em /conciliacoes/[id]/...: o painel da linha interceptaria (#260).
 */
export function caminhoDoReenvio(extratoBancoId: string, extratoSistemaAnteriorId: string): string {
  const busca = new URLSearchParams({ banco: extratoBancoId, sistemaAnterior: extratoSistemaAnteriorId });
  return `/conciliacoes/nova?${busca}`;
}

/** Extratos já em "Com problema": os arquivos com linha que o Ledgr não leu (#714). */
export const EXTRATOS_COM_PROBLEMA = "/extratos?filtro=problema";

/** Fechamentos já aberto num mês (AAAA-MM), como a linha das rodadas leva até lá. */
export function caminhoDoFechamento(mes: string): string {
  return `/fechamentos?mes=${encodeURIComponent(mes)}`;
}

/**
 * A conciliação já no recorte de uma categoria do relatório (`?status=`): a tela
 * abre com a tabela filtrada nela.
 */
export function caminhoDaCategoria(
  extratoBancoId: string,
  extratoSistemaId: string | undefined,
  status: StatusLinha,
): string {
  const busca = new URLSearchParams();
  if (extratoSistemaId) busca.set("sistema", extratoSistemaId);
  busca.set("status", status);
  return `/conciliacoes/${encodeURIComponent(extratoBancoId)}?${busca}`;
}

/**
 * O CSV da conciliação, pela rota do servidor que chama o backend com o token
 * (`app/api/conciliacoes/[id]/exportar`). O par e a categoria escolhida no
 * relatório vão juntos, para o arquivo ter as mesmas linhas que a tela.
 *
 * A rota fica em `/api`, fora do proxy que leva a empresa da URL ao pedido, então a empresa ativa
 * (UUID) vai na query: a rota a confere e a manda ao backend (spec 2026-10-21-empresa-ativa-na-url).
 */
export function caminhoDoCsv(extratoBancoId: string, extratoSistemaId?: string, status?: string, empresa?: string): string {
  const busca = new URLSearchParams();
  if (extratoSistemaId) busca.set("sistema", extratoSistemaId);
  if (status) busca.set("status", status);
  if (empresa) busca.set("empresa", empresa);
  const query = busca.toString();
  return `/api/conciliacoes/${encodeURIComponent(extratoBancoId)}/exportar${query ? `?${query}` : ""}`;
}

/** O arquivo original de um extrato (backend #139), pela rota do servidor; a empresa ativa vai na query, como no CSV. */
export function caminhoDoOriginal(extratoId: string, empresa?: string): string {
  return `/api/extratos/${encodeURIComponent(extratoId)}/arquivo-original${empresa ? `?empresa=${empresa}` : ""}`;
}
