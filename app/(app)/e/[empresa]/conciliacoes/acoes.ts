/**
 * O fluxo real de conciliação, ponta a ponta, contra a API do backend:
 * sobe os dois extratos → acompanha o processamento → manda conciliar → lê o
 * resultado.
 *
 * São Server Actions porque o `Authorization: Bearer` precisa ser montado no
 * servidor (ver `lib/backend.ts`). O componente de tela chama estas funções
 * como chamaria qualquer outra, sempre por este arquivo; o código fica num
 * arquivo por assunto.
 */
export * from "./acoes-de-envio";
export * from "./acoes-de-decisao";
export * from "./acoes-de-leitura";
export type { Falha, Resultado, RegrasDaEmpresa } from "./acoes-comum";
