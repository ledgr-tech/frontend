/**
 * Valor digitado na revisão da importação → decimal com ponto, o formato que o backend já aceita.
 * Entra o ponto (`120.50`, `-45.90`) e o formato brasileiro (`1234,56`, `1.234,56`, `-45,90`).
 * Com vírgula, o ponto só agrupa milhar; sem vírgula, o ponto é o decimal. `1,234.56` fica de fora:
 * não dá para saber se a vírgula é milhar ou centavo.
 */
export function valorParaOBackend(bruto: string): string | null {
  const texto = bruto.trim().replace(/\s/g, "");
  if (!texto) return null;

  let negativo = false;
  let corpo = texto;
  if (corpo.startsWith("-") || corpo.startsWith("+")) {
    negativo = corpo.startsWith("-");
    corpo = corpo.slice(1);
  }
  if (!corpo) return null;

  let normalizado: string;
  if (corpo.includes(",")) {
    if ((corpo.match(/,/g) ?? []).length !== 1) return null;
    const [inteiroBruto, decimal] = corpo.split(",");
    if (!decimal || !/^\d+$/.test(decimal)) return null;
    if (inteiroBruto.includes(".")) {
      if (!/^\d{1,3}(\.\d{3})+$/.test(inteiroBruto)) return null;
    } else if (inteiroBruto !== "" && !/^\d+$/.test(inteiroBruto)) {
      return null;
    }
    const inteiro = inteiroBruto === "" ? "0" : inteiroBruto.replace(/\./g, "");
    if (!/^\d+$/.test(inteiro)) return null;
    normalizado = `${inteiro}.${decimal}`;
  } else {
    if (!/^\d+(\.\d+)?$/.test(corpo)) return null;
    normalizado = corpo;
  }

  return negativo ? `-${normalizado}` : normalizado;
}

export const VALOR_INVALIDO = "O valor precisa ser um número. Use vírgula ou ponto nos centavos.";
