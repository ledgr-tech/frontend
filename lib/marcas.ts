/**
 * Quem é o banco e quem é o sistema de gestão de um extrato (#629, parte 3): o código do OFX (`banco_codigo`) e o
 * texto livre da empresa (`sistema_gestao`), os dois do backend #321. Sem identificação segura, null: a tela fica no
 * ícone genérico.
 *
 * Só o nome escrito, nunca o logo: os termos de uso do Itaú exigem autorização prévia e expressa para a marca, os do
 * Nubank não a dão a quem usa o serviço, e a licença de um pacote de ícones não cobre a marca (DISCLAIMER do Simple
 * Icons). Para trocar a sigla pelo logo de uma marca falta, dela, a autorização por escrito ou um manual que permita
 * este uso, e o arquivo oficial dentro do repositório.
 */
export type Marca = { /** Curta, para o selo. */ sigla: string; nome: string };

// código COMPE sem os zeros à esquerda, conferido em 24/12/2026 na lista de participantes do STR do Banco Central:
// https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv
const BANCOS: Record<string, Marca> = {
  "1": { sigla: "BB", nome: "Banco do Brasil" },
  "4": { sigla: "BNB", nome: "Banco do Nordeste" },
  "33": { sigla: "Sant", nome: "Santander" },
  "41": { sigla: "Banri", nome: "Banrisul" },
  "70": { sigla: "BRB", nome: "BRB" },
  "77": { sigla: "Inter", nome: "Banco Inter" },
  "85": { sigla: "Ailos", nome: "Ailos" },
  "104": { sigla: "Caixa", nome: "Caixa Econômica Federal" },
  "133": { sigla: "Cresol", nome: "Cresol" },
  "136": { sigla: "Unicred", nome: "Unicred" },
  "197": { sigla: "Stone", nome: "Stone" },
  "208": { sigla: "BTG", nome: "BTG Pactual" },
  "237": { sigla: "Brad", nome: "Bradesco" },
  "260": { sigla: "Nu", nome: "Nubank" },
  "323": { sigla: "MP", nome: "Mercado Pago" },
  "336": { sigla: "C6", nome: "C6 Bank" },
  "341": { sigla: "Itaú", nome: "Itaú" },
  "403": { sigla: "Cora", nome: "Cora" },
  "422": { sigla: "Safra", nome: "Banco Safra" },
  "748": { sigla: "Sicredi", nome: "Sicredi" },
  "756": { sigla: "Sicoob", nome: "Sicoob" },
};

/**
 * O banco pelo código do arquivo. Cada banco preenche o BANKID a seu modo ("0341", "33", "001"), então os zeros à
 * esquerda não contam. Com oito dígitos o número é um ISPB, outra numeração: "00000208" é o BRB, não o BTG (208).
 */
export function marcaDoBanco(codigo: string | null | undefined): Marca | null {
  if (typeof codigo !== "string" || !/^\d+$/.test(codigo) || codigo.length === 8) return null;
  return BANCOS[codigo.replace(/^0+/, "")] ?? null;
}

const SISTEMAS: { palavras: RegExp; marca: Marca }[] = [
  { palavras: /\bomie\b/, marca: { sigla: "Omie", nome: "Omie" } },
  { palavras: /\bbling\b/, marca: { sigla: "Bling", nome: "Bling" } },
  // o Tiny passou a se chamar Olist: as duas palavras são o mesmo sistema
  { palavras: /\b(tiny|olist)\b/, marca: { sigla: "Tiny", nome: "Tiny (Olist)" } },
  { palavras: /\bconta ?azul\b/, marca: { sigla: "C. Azul", nome: "Conta Azul" } },
  { palavras: /\b(totvs|protheus)\b/, marca: { sigla: "Totvs", nome: "TOTVS" } },
  { palavras: /\bsankhya\b/, marca: { sigla: "Sankhya", nome: "Sankhya" } },
];

/**
 * O sistema de gestão pelo texto que a pessoa escreveu: o nome como palavra inteira ("ERP Omie", "omie.com.br").
 * Dois sistemas no mesmo texto, ou uma negação ("não uso Omie"), não dizem qual é.
 */
export function marcaDoSistema(texto: string | null | undefined): Marca | null {
  if (typeof texto !== "string") return null;
  // sem acento: o \b só conhece as letras ASCII
  const limpo = texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ");
  if (/\b(nao|nenhum|sem)\b/.test(limpo)) return null;
  const achados = SISTEMAS.filter(({ palavras }) => palavras.test(limpo));
  return achados.length === 1 ? achados[0].marca : null;
}
