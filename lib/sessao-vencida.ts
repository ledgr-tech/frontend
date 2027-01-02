import { resumo } from "./chave-do-dono";

/** O evento que o `useRoteador` dispara antes de ir ao login, com a tela ainda aberta: quem tem texto por gravar o guarda. */
export const SESSAO_VENCIDA = "ledgr:sessao-vencida";

const CHAVE = "ledgr:por-gravar";

let noApp = false;

/** O app abriu nesta aba. */
export function entrouNoApp(): void {
  noApp = true;
}

/** A pessoa estava no app e caiu no login? Vale uma vez. Uma carga nova da página não sabe, e diz que não. */
export function voltouAoLoginSemSair(): boolean {
  const estava = noApp;
  noApp = false;
  return estava;
}

type Textos = Record<string, string>;

function ler(dono: string): Textos {
  const guardado = JSON.parse(sessionStorage.getItem(CHAVE) ?? "null") as { de: string; textos: Textos } | null;
  return guardado?.de === resumo(dono.toLowerCase()) ? guardado.textos : {};
}

function gravar(dono: string, textos: Textos): void {
  if (Object.keys(textos).length === 0) sessionStorage.removeItem(CHAVE);
  else sessionStorage.setItem(CHAVE, JSON.stringify({ de: resumo(dono.toLowerCase()), textos }));
}

/** Guarda nesta aba o que não está em branco. Sem `dono` (a demonstração), nada fica. */
export function guardarPorGravar(dono: string, textos: Textos): void {
  const escritos = Object.entries(textos).filter(([, texto]) => texto.trim());
  if (!dono || escritos.length === 0) return;
  try {
    gravar(dono, { ...ler(dono), ...Object.fromEntries(escritos) });
  } catch {
    // sem armazenamento, o texto se perde, e o login segue
  }
}

/** Os textos das chaves com esse começo, que saem da aba. O que outra pessoa deixou sai sem ser lido. */
export function retomarPorGravar(dono: string, comeco: string): Textos {
  if (!dono) return {};
  try {
    const todos = Object.entries(ler(dono));
    gravar(dono, Object.fromEntries(todos.filter(([chave]) => !chave.startsWith(comeco))));
    return Object.fromEntries(todos.filter(([chave]) => chave.startsWith(comeco)));
  } catch {
    return {};
  }
}

export function esquecerPorGravar(): void {
  try {
    sessionStorage.removeItem(CHAVE);
  } catch {
    // sem armazenamento, não há o que apagar
  }
}
