import { ligarSentryDepois } from "@/lib/avisar-erro";

// Erros do navegador vão para o Sentry (#290); o que vai junto está em lib/sentry.ts.
ligarSentryDepois();
