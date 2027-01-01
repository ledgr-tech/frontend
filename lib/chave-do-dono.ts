// `ledgr:<o quê>:<e-mail>`, com ou sem a empresa no fim: o formato das chaves até 30/12/2026
const COM_EMAIL = /^(ledgr:[^:]+):([^:]*@[^:]*)(?::(.+))?$/;

/** cyrb53: curto e síncrono, porque as telas leem estas chaves no meio do render. Basta para o texto não aparecer. */
export function resumo(texto: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < texto.length; i++) {
    a = Math.imul(a ^ texto.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ texto.charCodeAt(i), 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const montar = (chave: string, dono: string, resto: string[]) => [chave, resumo(dono.toLowerCase()), ...resto].join(":");

/**
 * A chave do `localStorage` com o que é de uma pessoa, sem o e-mail dela no nome. O que estava guardado com o e-mail,
 * de quem quer que seja neste navegador, muda de nome aqui, na primeira leitura; se as duas existem, a antiga é a mais
 * recente (uma aba ainda aberta na versão anterior). Chame dentro de um `try`: sem
 * armazenamento, lança.
 */
export function chaveDoDono(chave: string, dono: string, ...resto: string[]): string {
  const armazenamento = window.localStorage;
  for (const antiga of Object.keys(armazenamento)) {
    const partes = COM_EMAIL.exec(antiga);
    if (!partes) continue;
    const valor = armazenamento.getItem(antiga);
    const nova = montar(partes[1], partes[2], partes[3] ? [partes[3]] : []);
    armazenamento.removeItem(antiga); // antes de gravar: com o armazenamento cheio, é o espaço dela que a nova usa
    if (valor !== null) armazenamento.setItem(nova, valor);
  }
  return montar(chave, dono, resto);
}
