import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProvedorDaEmpresa, type EmpresaDaConta } from "@/lib/empresa-ativa";
import { combina, SeletorDeEmpresa, useFavoritaOtimista } from "./seletor-de-empresa";

const caminho = vi.hoisted(() => ({ atual: "/e/x/fechamentos" }));
const roteador = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => caminho.atual,
  useRouter: () => roteador,
}));

// a rede é a fronteira: por padrão o `GET /empresas` falha e a janela fica com as empresas do `GET /me`
const acoes = vi.hoisted(() => ({ carregarEmpresas: vi.fn(), marcarFavorita: vi.fn() }));
vi.mock("./empresas/acoes", () => acoes);

const A: EmpresaDaConta = { id: "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20", razaoSocial: "Padaria Ltda", nome: "Padaria Ltda", cnpj: "11222333000181" };
const B: EmpresaDaConta = { id: "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d", razaoSocial: "Mercado Ltda", nome: "Mercado Ltda", cnpj: "11444777000161" };

function montar(empresas: EmpresaDaConta[] = [A, B], ativa: EmpresaDaConta = empresas[0]) {
  return render(
    <ProvedorDaEmpresa ativa={ativa} empresas={empresas}>
      <SeletorDeEmpresa />
    </ProvedorDaEmpresa>,
  );
}

/** N empresas, "Empresa 01" a "Empresa N", cada uma com um CNPJ diferente. */
function muitas(n: number): EmpresaDaConta[] {
  return Array.from({ length: n }, (_, i) => {
    const numero = String(i + 1).padStart(2, "0");
    return { id: `00000000-0000-4000-8000-0000000000${numero}`, razaoSocial: `Empresa ${numero}`, nome: `Empresa ${numero}`, cnpj: `${numero}222333000181` };
  });
}

function janela() {
  return within(screen.getByRole("dialog", { name: "Trocar de empresa" }));
}

function nomesNaTabela() {
  return janela()
    .getAllByRole("row")
    .slice(1)
    .map((linha) => within(within(linha).getAllByRole("cell")[0]).getByRole("button").textContent);
}

beforeEach(() => {
  caminho.atual = `/e/${A.id}/fechamentos`;
  vi.clearAllMocks();
  acoes.carregarEmpresas.mockResolvedValue({ ok: false, status: 404, erro: "Not Found" });
});

afterEach(() => {
  document.cookie = "ledgr-empresa-recente=; Path=/; Max-Age=0";
});

describe("useFavoritaOtimista", () => {
  it("o clique mais novo falha e o mais antigo responde ok depois: a estrela vai ao que o backend gravou", () => {
    const { result } = renderHook(() => useFavoritaOtimista());
    const { comecar, terminar } = result.current;
    const v1 = comecar("a", false); // marca
    const v2 = comecar("a", true); // desmarca
    expect(terminar("a", v2, false, false)).toBe(false); // a desmarcação falha: volta ao confirmado
    expect(terminar("a", v1, true, true)).toBe(true); // a marcação gravou: a estrela acende
  });

  it("o mais antigo responde ok com o mais novo ainda a caminho: não mexe, e a falha do novo volta ao gravado", () => {
    const { result } = renderHook(() => useFavoritaOtimista());
    const { comecar, terminar } = result.current;
    const v1 = comecar("a", false);
    const v2 = comecar("a", true);
    expect(terminar("a", v1, true, true)).toBeNull();
    expect(terminar("a", v2, false, false)).toBe(true);
  });

  it("os dois respondem ok fora de ordem: fica o último clique", () => {
    const { result } = renderHook(() => useFavoritaOtimista());
    const { comecar, terminar } = result.current;
    const v1 = comecar("a", false);
    const v2 = comecar("a", true);
    expect(terminar("a", v2, false, true)).toBeNull();
    expect(terminar("a", v1, true, true)).toBeNull();
    const v3 = comecar("a", false);
    expect(terminar("a", v3, true, false)).toBe(false);
  });

  it("um ok antigo não muda a confirmação nem a estrela depois da falha do último clique", () => {
    const { result } = renderHook(() => useFavoritaOtimista());
    const { comecar, terminar } = result.current;
    const v1 = comecar("a", false);
    const v2 = comecar("a", true);
    const v3 = comecar("a", false);

    expect(terminar("a", v3, true, false)).toBe(false);
    expect(terminar("a", v2, false, true)).toBe(false);
    expect(terminar("a", v1, true, true)).toBeNull();
  });
});

describe("combina", () => {
  it.each(["pao quente", "PÃO", "padaria sao joao"])("ignora acento e maiúscula: %s", (termo) => {
    expect(combina({ nome: "Pão Quente", razaoSocial: "Padaria São João Ltda", cnpj: "11222333000144" }, termo)).toBe(true);
  });

  it("acha CNPJ alfanumérico pelas letras e números", () => {
    expect(combina({ razaoSocial: "X", cnpj: "AB12CD34000155" }, "ab12")).toBe(true);
  });

  it("um termo só de letras procura no nome, não nas letras do CNPJ", () => {
    expect(combina({ razaoSocial: "Mercado", cnpj: "AB12CD34000155" }, "cd")).toBe(false);
  });

  it("poucos dígitos entre letras não procuram no CNPJ", () => {
    expect(combina({ razaoSocial: "X", cnpj: "11222333000144" }, "AB12")).toBe(false);
  });

  it("não junta números de palavras diferentes num trecho de CNPJ", () => {
    expect(combina({ razaoSocial: "Mercado", cnpj: "12345000000144" }, "Posto 12 Rua 345")).toBe(false);
  });

  it.each(["cnpj 12345", "Loja 12.345"])("acha o trecho numérico do CNPJ em %s", (termo) => {
    expect(combina({ razaoSocial: "Mercado", cnpj: "12345000000144" }, termo)).toBe(true);
    expect(combina({ razaoSocial: "Mercado", cnpj: "99888777000166" }, termo)).toBe(false);
  });

  it("acha CNPJ numérico com máscara", () => {
    expect(combina({ razaoSocial: "X", cnpj: "11222333000144" }, "11.222.333")).toBe(true);
  });

  it("continua achando razão social com dígitos", () => {
    expect(combina({ razaoSocial: "Loja 12", cnpj: "99888777000166" }, "loja 12")).toBe(true);
  });

  it("acha pelo nome de exibição e também pela razão social (#472)", () => {
    const empresa = { nome: "Pão Quente", razaoSocial: "Padaria Central Ltda", cnpj: "11222333000181" };
    expect(combina(empresa, "pão")).toBe(true);
    expect(combina(empresa, "central")).toBe(true);
    expect(combina(empresa, "mercado")).toBe(false);
  });
});

describe("SeletorDeEmpresa (no topo, #223)", () => {
  it("mostra a empresa ativa mesmo com uma só, num botão que abre uma janela", () => {
    montar([A]);
    const botao = screen.getByRole("button", { name: "Empresa: Padaria Ltda" });
    expect(botao).toHaveAttribute("aria-haspopup", "dialog");
    expect(botao).toHaveAttribute("aria-expanded", "false");
  });

  it("mostra o nome de exibição no botão e na tabela, ordena por ele e busca por nome e razão social (#472)", async () => {
    const user = userEvent.setup();
    const comApelido: EmpresaDaConta = { ...A, nome: "Aconchego" };
    const outra: EmpresaDaConta = { ...B, nome: "Zelo" };
    montar([outra, comApelido], comApelido);

    expect(screen.getByRole("button", { name: "Empresa: Aconchego" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Aconchego/ }));
    expect(nomesNaTabela()).toEqual(["Aconchego", "Zelo"]);

    const busca = janela().getByRole("searchbox", { name: "Buscar por razão social ou CNPJ" });
    await user.type(busca, "Padaria");
    expect(nomesNaTabela()).toEqual(["Aconchego"]);
    await user.clear(busca);
    await user.type(busca, "Zelo");
    expect(nomesNaTabela()).toEqual(["Zelo"]);
  });

  it("sem o GET /me (empresa sem nome), o botão ainda diz o que faz (#388)", () => {
    montar([{ ...A, razaoSocial: "", nome: "", cnpj: "" }]);
    expect(screen.getByRole("button", { name: "Trocar de empresa" })).toBeInTheDocument();
  });

  it("sem a situação do mês do backend, a janela não mostra a coluna vazia (#388)", async () => {
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
    expect(janela().queryByRole("columnheader", { name: /Situação/ })).not.toBeInTheDocument();
  });

  it("abre a tabela das empresas do escritório, com o CNPJ formatado e a aberta marcada", async () => {
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
    expect(nomesNaTabela()).toEqual(["Mercado Ltda", "Padaria Ltda"]);
    const padaria = janela().getByRole("button", { name: "Padaria Ltda" }).closest("tr")!;
    expect(padaria).toHaveAttribute("aria-current", "true");
    expect(within(padaria).getByText("Aberta agora")).toBeInTheDocument();
    expect(within(padaria).getAllByRole("cell")[1]).toHaveTextContent("11.222.333/0001-81");
  });

  it("trocar leva à mesma tela da outra empresa, lembra a escolha e fecha a janela", async () => {
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
    await user.click(janela().getByRole("button", { name: "Mercado Ltda" }));
    expect(roteador.push).toHaveBeenCalledWith(`/e/${B.id}/fechamentos`);
    expect(document.cookie).toContain(`ledgr-empresa-recente=${B.id}`);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("de uma tela com id (a comparação), vai à raiz da seção, porque o id não existe no outro cliente", async () => {
    caminho.atual = `/e/${A.id}/conciliacoes/7a2b9c4d-1e3f-4a5b-8c6d-9e0f1a2b3c4d`;
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
    await user.click(janela().getByRole("button", { name: "Mercado Ltda" }));
    // a comparação é da seção Conciliações, cuja raiz é o /dashboard
    expect(roteador.push).toHaveBeenCalledWith(`/e/${B.id}/dashboard`);
  });

  it("escolher a própria empresa aberta só fecha a janela", async () => {
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
    await user.click(janela().getByRole("button", { name: "Padaria Ltda" }));
    expect(roteador.push).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("Escape fecha a janela", async () => {
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("busca por razão social e por CNPJ, com ou sem pontuação", async () => {
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
    const busca = janela().getByRole("searchbox", { name: "Buscar por razão social ou CNPJ" });
    await user.type(busca, "merc");
    expect(nomesNaTabela()).toEqual(["Mercado Ltda"]);
    await user.clear(busca);
    await user.type(busca, "11.222.333");
    expect(nomesNaTabela()).toEqual(["Padaria Ltda"]);
    await user.clear(busca);
    await user.type(busca, "zzz");
    expect(janela().getByText("Nenhuma empresa encontrada.")).toBeInTheDocument();
  });

  it("ordena pela coluna clicada, e clicar de novo inverte", async () => {
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
    const empresa = janela().getByRole("columnheader", { name: /Empresa/ });
    expect(empresa).toHaveAttribute("aria-sort", "ascending");
    await user.click(within(empresa).getByRole("button"));
    expect(empresa).toHaveAttribute("aria-sort", "descending");
    expect(nomesNaTabela()).toEqual(["Padaria Ltda", "Mercado Ltda"]);
    await user.click(within(janela().getByRole("columnheader", { name: /CNPJ/ })).getByRole("button"));
    // 11.222... vem antes de 11.444...
    expect(nomesNaTabela()).toEqual(["Padaria Ltda", "Mercado Ltda"]);
  });

  it("mostra 20 por página, e a busca volta à primeira", async () => {
    const user = userEvent.setup();
    const empresas = muitas(45);
    montar(empresas);
    await user.click(screen.getByRole("button", { name: /Empresa 01/ }));
    expect(nomesNaTabela()).toHaveLength(20);
    expect(janela().getByText("1 / 3")).toBeInTheDocument();
    expect(janela().getByRole("button", { name: "Anterior" })).toBeDisabled();
    await user.click(janela().getByRole("button", { name: "Próxima" }));
    await user.click(janela().getByRole("button", { name: "Próxima" }));
    expect(nomesNaTabela()).toEqual(["Empresa 41", "Empresa 42", "Empresa 43", "Empresa 44", "Empresa 45"]);
    // um dígito só no meio de palavras é nome: o trecho de CNPJ começa em 5 dígitos
    await user.type(janela().getByRole("searchbox"), "Empresa 4");
    expect(janela().queryByRole("button", { name: "Próxima" })).not.toBeInTheDocument();
    expect(nomesNaTabela()).toHaveLength(6);
  });

  it("leva à tela Empresas pelo botão de gerenciar, e a janela fecha", async () => {
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
    const gerenciar = janela().getByRole("link", { name: "Gerenciar empresas" });
    expect(gerenciar).toHaveAttribute("href", `/e/${A.id}/empresas`);
    await user.click(gerenciar);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  describe("com o GET /empresas do backend #157", () => {
    const carregadas = (favoritaB: boolean) => [
      { ...A, cnpjVerificado: false, criadaEm: "2026-10-21T00:00:00Z", favorita: false, situacao: "em_aberto" },
      { ...B, cnpjVerificado: false, criadaEm: "2026-10-21T00:00:00Z", favorita: favoritaB, situacao: "fechado" },
    ];

    it("põe as favoritas primeiro, mesmo invertendo a ordem, e mostra a situação do mês", async () => {
      acoes.carregarEmpresas.mockResolvedValue({ ok: true, dados: carregadas(true) });
      const user = userEvent.setup();
      montar([A, B]);
      await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
      await waitFor(() => expect(janela().getByRole("button", { name: "Favorita: Mercado Ltda" })).toHaveAttribute("aria-pressed", "true"));
      expect(nomesNaTabela()).toEqual(["Mercado Ltda", "Padaria Ltda"]);
      expect(janela().getByText("Mês fechado")).toBeInTheDocument();
      expect(janela().getByText("Mês em aberto")).toBeInTheDocument();
      await user.click(within(janela().getByRole("columnheader", { name: /Empresa/ })).getByRole("button"));
      // decrescente: Padaria viria antes, mas a favorita fica no topo
      expect(nomesNaTabela()).toEqual(["Mercado Ltda", "Padaria Ltda"]);
    });

    it("a estrela favorita na hora, sobe a empresa e grava no backend", async () => {
      acoes.carregarEmpresas.mockResolvedValue({ ok: true, dados: carregadas(false) });
      acoes.marcarFavorita.mockResolvedValue({ ok: true, dados: null });
      const user = userEvent.setup();
      montar([A, B]);
      await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
      const estrela = await janela().findByRole("button", { name: "Favorita: Padaria Ltda" });
      expect(estrela).toHaveAttribute("aria-pressed", "false");
      await user.click(estrela);
      expect(acoes.marcarFavorita).toHaveBeenCalledWith(A.id, true);
      expect(janela().getByRole("button", { name: "Favorita: Padaria Ltda" })).toHaveAttribute("aria-pressed", "true");
      expect(nomesNaTabela()).toEqual(["Padaria Ltda", "Mercado Ltda"]);
    });

    it("se o backend recusa, a estrela volta e a janela diz por quê", async () => {
      acoes.carregarEmpresas.mockResolvedValue({ ok: true, dados: carregadas(false) });
      acoes.marcarFavorita.mockResolvedValue({ ok: false, status: 404, erro: "Empresa não encontrada." });
      const user = userEvent.setup();
      montar([A, B]);
      await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
      await user.click(await janela().findByRole("button", { name: "Favorita: Mercado Ltda" }));
      expect(await janela().findByRole("alert")).toHaveTextContent("Empresa não encontrada.");
      expect(janela().getByRole("button", { name: "Favorita: Mercado Ltda" })).toHaveAttribute("aria-pressed", "false");
    });

    it("depois de dois oks fora de ordem, a falha volta ao último ok", async () => {
      let primeira!: (resposta: { ok: true; dados: null }) => void;
      let segunda!: (resposta: { ok: true; dados: null }) => void;
      acoes.carregarEmpresas.mockResolvedValue({ ok: true, dados: carregadas(false) });
      acoes.marcarFavorita
        .mockReturnValueOnce(new Promise((resolve) => { primeira = resolve; }))
        .mockReturnValueOnce(new Promise((resolve) => { segunda = resolve; }))
        .mockResolvedValueOnce({ ok: false, status: 503, erro: "Não foi possível favoritar." });
      const user = userEvent.setup();
      montar([A, B]);
      await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
      const estrela = await janela().findByRole("button", { name: "Favorita: Padaria Ltda" });

      await user.click(estrela);
      await user.click(estrela);
      await act(async () => segunda({ ok: true, dados: null }));
      await act(async () => primeira({ ok: true, dados: null }));
      await user.click(estrela);

      expect(estrela).toHaveAttribute("aria-pressed", "false");
      expect(janela().getByRole("alert")).toHaveTextContent("Não foi possível favoritar.");
      expect(acoes.marcarFavorita.mock.calls).toEqual([[A.id, true], [A.id, false], [A.id, true]]);
    });

    it("sem a rota no backend (404) não há estrela, nem aviso: tentar de novo não a traria", async () => {
      const user = userEvent.setup();
      montar([A, B]);
      await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));
      await waitFor(() => expect(acoes.carregarEmpresas).toHaveBeenCalled());
      await act(async () => {});
      expect(janela().queryByRole("button", { name: /^Favorita/ })).not.toBeInTheDocument();
      expect(janela().queryByRole("button", { name: "Tentar de novo" })).not.toBeInTheDocument();
    });

    it.each([
      ["o backend falha", () => acoes.carregarEmpresas.mockResolvedValueOnce({ ok: false, status: 503, erro: "Fora do ar." })],
      ["a action nem chega ao servidor", () => acoes.carregarEmpresas.mockRejectedValueOnce(new Error("Failed to fetch"))],
    ])("%s: a janela diz o que falta, segue com as empresas e tenta de novo", async (_caso, falhar) => {
      acoes.carregarEmpresas.mockResolvedValue({ ok: true, dados: carregadas(true) });
      falhar();
      const user = userEvent.setup();
      montar([A, B]);
      await user.click(screen.getByRole("button", { name: /Padaria Ltda/ }));

      const aviso = await janela().findByText(/Não foi possível carregar as favoritas e a situação do mês/);
      expect(nomesNaTabela()).toEqual(["Mercado Ltda", "Padaria Ltda"]);

      await user.click(within(aviso).getByRole("button", { name: "Tentar de novo" }));
      expect(await janela().findByRole("button", { name: "Favorita: Mercado Ltda" })).toHaveAttribute("aria-pressed", "true");
      expect(janela().getByText("Mês fechado")).toBeInTheDocument();
      expect(janela().queryByText(/Não foi possível carregar/)).not.toBeInTheDocument();
      expect(acoes.carregarEmpresas).toHaveBeenCalledTimes(2);
    });
  });
});
