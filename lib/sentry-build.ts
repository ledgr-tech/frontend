/**
 * Opções do `withSentryConfig` (#72): o build envia os source maps ao Sentry para a pilha
 * de produção deixar de chegar minificada. Sem `SENTRY_AUTH_TOKEN` o envio é pulado e o
 * build segue (local, CI, preview). Os mapas do navegador saem de `.next/static` mesmo
 * quando o envio não acontece, para não ficarem públicos.
 *
 * Não mexe em `lib/sentry.ts`: continua sem traces, replay, cookies, corpos nem usuário.
 * `autoInstrument` e o túnel ficam desligados para o SDK não entrar no JavaScript inicial
 * (o navegador já o baixa depois do `load`, em `lib/avisar-erro.ts`).
 */
export function opcoesDoBuildDoSentry() {
  return {
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT,
    authToken: process.env.SENTRY_AUTH_TOKEN,
    silent: true,
    telemetry: false,
    sourcemaps: {
      delete: true,
    },
    bundleSizeOptimizations: {
      excludeDebugStatements: true,
      excludeTracing: true,
    },
    routeManifestInjection: false as const,
    autoInstrument: false as const,
    buildTimeInstrumentation: false,
    widenClientFileUpload: true,
    // o nome da release no cliente mudaria o hash dos chunks a cada commit e pesaria a abertura
    release: { inject: false },
  };
}
