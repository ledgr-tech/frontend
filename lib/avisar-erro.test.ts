import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ligarSentryDepois } from "./avisar-erro";

const captureException = vi.hoisted(() => vi.fn());
const carregou = vi.hoisted(() => vi.fn());
vi.mock("./sentry-navegador", () => {
  carregou();
  return { captureException };
});

let folga: () => void;
beforeEach(() => {
  vi.stubGlobal("requestIdleCallback", (fazer: () => void) => {
    folga = fazer;
    return 1;
  });
});
afterEach(() => vi.unstubAllGlobals());

const errar = (error: unknown) => window.dispatchEvent(Object.assign(new Event("error"), { error }));

it("waits for an idle browser, then reports what broke before the SDK arrived, once", async () => {
  ligarSentryDepois();
  const erro = new Error("cedo");
  errar(erro);
  window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: "promessa" }));
  expect(carregou).not.toHaveBeenCalled();

  folga();
  await vi.waitFor(() => expect(captureException).toHaveBeenCalledTimes(2));
  expect(captureException).toHaveBeenCalledWith(erro, { mechanism: { type: "onerror", handled: false } });
  expect(captureException).toHaveBeenCalledWith("promessa", { mechanism: { type: "onunhandledrejection", handled: false } });

  // daqui em diante quem ouve é o próprio SDK
  window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: "depois" }));
  expect(captureException).toHaveBeenCalledTimes(2);
});
