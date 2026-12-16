import { describe, expect, it, vi } from "vitest";
import AceitarConvitePage from "./page";

vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("./formulario", () => ({ AceitarConvite: () => null }));

async function abrir(google?: string) {
  const elemento = await AceitarConvitePage({ searchParams: Promise.resolve(google === undefined ? {} : { google }) });
  return elemento.props.google as Record<string, unknown>;
}

describe("a página do convite", () => {
  it("na volta do Google passa só o motivo: o convite não vem do cookie, só do link do e-mail (#592)", async () => {
    expect(await abrir("email_diferente")).toEqual({ ligado: false, erro: "email_diferente" });
  });

  it("sem ?google=, ou com um motivo desconhecido, não há erro", async () => {
    expect((await abrir()).erro).toBeNull();
    expect((await abrir("qualquer-coisa")).erro).toBeNull();
  });
});
