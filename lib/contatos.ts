/**
 * Os endereços do Ledgr, no domínio dele. O ImprovMX encaminha os três para a caixa do time (a política de
 * privacidade conta isso). Escreva um endereço só aqui: o site, o app, a Central e as páginas legais leem deste arquivo.
 */

/** O geral: rodapé do site, perguntas, Termos, Privacidade e pedidos sobre dados. */
export const CONTATO = "contato@ledgrfinance.com.br";
/** Preço, plano e limite do plano. */
export const COMERCIAL = "comercial@ledgrfinance.com.br";
/** O uso do app: ajuda, erro, conta inativa e sugestão. */
export const SUPORTE = "suporte@ledgrfinance.com.br";

export const escreverPara = (endereco: string, assunto?: string) =>
  `mailto:${endereco}${assunto ? `?subject=${encodeURIComponent(assunto)}` : ""}`;
