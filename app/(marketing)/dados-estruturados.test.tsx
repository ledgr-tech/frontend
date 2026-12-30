import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => void vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "ledgrfinance.com.br"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function dados() {
  const { DadosEstruturados } = await import("./dados-estruturados");
  const { container } = render(<DadosEstruturados />);
  const bloco = container.querySelector("script")!;
  expect(bloco.type).toBe("application/ld+json");
  return JSON.parse(bloco.textContent!) as { "@graph": Record<string, unknown>[] };
}

describe("os dados para buscadores", () => {
  it("dizem quem faz e o que é o Ledgr, no domínio do site", async () => {
    const [organizacao, produto] = (await dados())["@graph"];
    expect(organizacao).toMatchObject({ "@type": "Organization", name: "Ledgr", url: "https://ledgrfinance.com.br", logo: "https://ledgrfinance.com.br/icon.png" });
    expect(produto).toMatchObject({ "@type": "SoftwareApplication", name: "Ledgr", url: "https://ledgrfinance.com.br", publisher: { "@id": organizacao["@id"] } });
  });

  it("levam os mesmos perfis do rodapé", async () => {
    const [{ sameAs }] = (await dados())["@graph"];
    const { RedesSociais } = await import("./redes-sociais");
    render(<RedesSociais />);
    const links = within(screen.getByRole("list", { name: "Ledgr nas redes sociais" })).getAllByRole("link");
    expect(sameAs).toEqual(links.map((link) => link.getAttribute("href")));
  });

  it("não inventam preço, nota, avaliação nem registro da empresa", async () => {
    const chaves = new Set<string>();
    JSON.stringify(await dados(), (chave, valor) => (chaves.add(chave), valor));
    for (const proibida of ["offers", "price", "aggregateRating", "review", "ratingValue", "taxID", "vatID", "legalName"]) {
      expect(chaves).not.toContain(proibida);
    }
  });
});
