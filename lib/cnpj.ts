// CNPJ alfanumérico (Receita Federal, a partir de julho/2026): as 12 primeiras posições aceitam letras
// e números; os 2 dígitos verificadores continuam numéricos. Os CNPJs só com números seguem valendo.
export function caracteresCnpj(valor: string): string {
  const limpo = valor.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return limpo.slice(0, 12) + limpo.slice(12).replace(/\D/g, "").slice(0, 2);
}

/** Máscara 00.000.000/0000-00; a pontuação só entra quando já existe o caractere seguinte, para o apagar funcionar. */
export function formatarCnpj(valor: string): string {
  const c = caracteresCnpj(valor);
  let formatado = c.slice(0, 2);
  if (c.length > 2) formatado += `.${c.slice(2, 5)}`;
  if (c.length > 5) formatado += `.${c.slice(5, 8)}`;
  if (c.length > 8) formatado += `/${c.slice(8, 12)}`;
  if (c.length > 12) formatado += `-${c.slice(12, 14)}`;
  return formatado;
}

// O mesmo cálculo do backend (app/core/cnpj.py), que recusa o cadastro com dígito errado: conferir
// aqui mostra o erro no passo da empresa, e não só no fim. Letra vale o código ASCII menos 48, como a
// Receita definiu para o CNPJ alfanumérico — para os números dá o próprio algarismo.
const PESOS_CNPJ = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

function digitoVerificador(base: string): string {
  const pesos = PESOS_CNPJ.slice(-base.length);
  const resto = [...base].reduce((soma, c, i) => soma + (c.charCodeAt(0) - 48) * pesos[i], 0) % 11;
  return resto < 2 ? "0" : String(11 - resto);
}

export function validarCnpj(valor: string): string | undefined {
  const c = caracteresCnpj(valor);
  if (!/^[A-Z0-9]{12}\d{2}$/.test(c)) return "O CNPJ tem 14 caracteres. Confira o número.";
  const dv1 = digitoVerificador(c.slice(0, 12));
  const dv = dv1 + digitoVerificador(c.slice(0, 12) + dv1);
  // 00.000.000/0000-00 e parecidos passam no cálculo, mas o backend recusa
  if (new Set(c).size === 1 || c.slice(12) !== dv) return "Os dígitos do CNPJ não conferem. Confira o número.";
  return undefined;
}
