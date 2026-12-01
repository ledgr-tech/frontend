import { describe, expect, it } from "vitest";
import { ehErroConviteGoogle, ehErroGoogle, ehIdaAoGoogle, identidadeDoIdToken } from "./google";

describe("ehIdaAoGoogle", () => {
  const redirect = (digest: string) => Object.assign(new Error("NEXT_REDIRECT"), { digest });

  it("reconhece o redirect da action para fora do site", () => {
    expect(ehIdaAoGoogle(redirect("NEXT_REDIRECT;push;https://accounts.google.com/o/oauth2;307;"))).toBe(true);
    expect(ehIdaAoGoogle(redirect("NEXT_REDIRECT;replace;http://localhost:3000/x;303;"))).toBe(true);
  });

  it("não engole o redirect interno nem outros erros", () => {
    expect(ehIdaAoGoogle(redirect("NEXT_REDIRECT;push;/login?error=Configuration;307;"))).toBe(false);
    expect(ehIdaAoGoogle(new Error("Failed to fetch"))).toBe(false);
    expect(ehIdaAoGoogle(null)).toBe(false);
    expect(ehIdaAoGoogle(undefined)).toBe(false);
  });
});

/** Um id_token com o corpo dado; a assinatura não importa aqui, quem confere é o backend. */
function idToken(claims: object): string {
  const corpo = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `eyJhbGciOiJSUzI1NiJ9.${corpo}.assinatura`;
}

describe("identidadeDoIdToken", () => {
  it("lê o e-mail e o nome, com acento, do corpo do token", () => {
    expect(identidadeDoIdToken(idToken({ email: "joao@gmail.com", name: "João Conceição" }))).toEqual({
      email: "joao@gmail.com",
      nome: "João Conceição",
    });
  });

  it("sem nome no Google, o nome fica vazio para a pessoa preencher", () => {
    expect(identidadeDoIdToken(idToken({ email: "joao@gmail.com" }))).toEqual({ email: "joao@gmail.com", nome: "" });
  });

  it("devolve null sem e-mail ou com um token que não se lê", () => {
    expect(identidadeDoIdToken(idToken({ name: "João" }))).toBeNull();
    expect(identidadeDoIdToken("nao-e-um-token")).toBeNull();
    expect(identidadeDoIdToken("a.%%%.b")).toBeNull();
  });
});

describe("ehErroGoogle", () => {
  it("google_de_outra_conta pertence só ao aceite de convite", () => {
    expect(ehErroGoogle("google_de_outra_conta")).toBe(false);
    expect(ehErroConviteGoogle("google_de_outra_conta")).toBe(true);
  });

  it("aceita só os motivos conhecidos, que vêm da URL", () => {
    expect(ehErroGoogle("email_com_senha")).toBe(true);
    expect(ehErroGoogle("toString")).toBe(false);
    expect(ehErroGoogle(null)).toBe(false);
  });
});
