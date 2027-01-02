import { captureException, init } from "@sentry/nextjs";
import { opcoesDoSentry } from "./sentry";

/**
 * O SDK do Sentry no navegador, num pacote à parte que só entra por `import()` (lib/avisar-erro.ts). Os nomes
 * vêm por import estático de propósito: um import() direto do pacote leva o SDK inteiro, com replay,
 * feedback e tudo o que as nossas opções não usam.
 */
init(opcoesDoSentry(process.env.NEXT_PUBLIC_VERCEL_ENV));

export { captureException };
