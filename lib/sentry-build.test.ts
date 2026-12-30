import { afterEach, describe, expect, it, vi } from "vitest";
import { opcoesDoBuildDoSentry } from "./sentry-build";

describe("opcoesDoBuildDoSentry", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("apaga os mapas do navegador mesmo sem token, e não exige org nem projeto", () => {
    vi.stubEnv("SENTRY_AUTH_TOKEN", "");
    vi.stubEnv("SENTRY_ORG", "");
    vi.stubEnv("SENTRY_PROJECT", "");
    const opcoes = opcoesDoBuildDoSentry();
    expect(opcoes.sourcemaps.delete).toBe(true);
    expect(opcoes.authToken).toBe("");
    expect(opcoes.autoInstrument).toBe(false);
    expect(opcoes.buildTimeInstrumentation).toBe(false);
    expect(opcoes.routeManifestInjection).toBe(false);
    expect(opcoes.bundleSizeOptimizations.excludeTracing).toBe(true);
    expect(opcoes.release.inject).toBe(false);
  });

  it("lê o token, a org e o projeto do ambiente, sem gravá-los no código", () => {
    vi.stubEnv("SENTRY_AUTH_TOKEN", "token-de-teste");
    vi.stubEnv("SENTRY_ORG", "org-de-teste");
    vi.stubEnv("SENTRY_PROJECT", "projeto-de-teste");
    expect(opcoesDoBuildDoSentry()).toMatchObject({
      authToken: "token-de-teste",
      org: "org-de-teste",
      project: "projeto-de-teste",
    });
  });
});
