import { describe, expect, it } from "vitest";
import { ehRedirectDoNext } from "./redirect-do-next";

const redirect = (digest: string) => Object.assign(new Error("NEXT_REDIRECT"), { digest });

describe("ehRedirectDoNext", () => {
  it("reconhece o redirect da action, interno ou para fora do site", () => {
    expect(ehRedirectDoNext(redirect("NEXT_REDIRECT;push;/;307;"))).toBe(true);
    expect(ehRedirectDoNext(redirect("NEXT_REDIRECT;replace;/login;303;"))).toBe(true);
    expect(ehRedirectDoNext(redirect("NEXT_REDIRECT;push;https://ledgrfinance.com.br/;307;"))).toBe(true);
  });

  it("não confunde outros erros com o redirect", () => {
    expect(ehRedirectDoNext(new Error("Failed to fetch"))).toBe(false);
    expect(ehRedirectDoNext(Object.assign(new Error("x"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" }))).toBe(false);
    expect(ehRedirectDoNext(null)).toBe(false);
    expect(ehRedirectDoNext(undefined)).toBe(false);
  });
});
