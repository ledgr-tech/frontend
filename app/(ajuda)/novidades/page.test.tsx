import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EDICOES, ORIGENS, contarNaoVistas, contarPedidos, dataMaisNova, filtrarPorOrigem, ordenarPorData } from "@/lib/novidades";
import { novidadesVistasEm } from "@/lib/novidades-vistas";
import { LinhaDoTempo } from "./linha-do-tempo";
import NovidadesPage from "./page";

const EMAIL = "pessoa@exemplo.com";
vi.mock("@/auth", () => ({ auth: vi.fn(async () => ({ user: { email: "pessoa@exemplo.com" } })) }));
// a fonte local só existe no build do Next
vi.mock("../../(marketing)/fonte-destaque", () => ({ fonteDestaque: { variable: "fonte-destaque" } }));

const TODAS = EDICOES.flatMap((edicao) => edicao.novidades);
const abrir = async () => render(await NovidadesPage());

beforeEach(() => window.localStorage.clear());

describe("a página de Novidades", () => {
  it("mostra a capa da edição mais nova e as edições da mais nova para a mais antiga", async () => {
    await abrir();
    const maisNova = ordenarPorData(EDICOES)[0];
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Novidades do Ledgr");
    expect(screen.getByText(maisNova.capa.frase)).toBeInTheDocument();
    // sem nada visto, tudo conta como novo
    expect(await screen.findByText(new RegExp(`Edição nº ${maisNova.numero} · .* · ${contarNaoVistas(EDICOES, null)} novas para você`))).toBeInTheDocument();

    const edicoes = screen.getAllByRole("region").filter((secao) => secao.id.startsWith("edicao-"));
    expect(edicoes.map((secao) => secao.id)).toEqual(ordenarPorData(EDICOES).map((edicao) => `edicao-${edicao.id}`));
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(TODAS.length);
  });

  it("cada nota leva à tela dela e, quando a seção existe, à Central de ajuda", async () => {
    await abrir();
    const nota = TODAS.find((n) => n.ajuda)!;
    const artigo = screen.getByRole("article", { name: nota.titulo });
    expect(within(artigo).getByRole("link", { name: `Abrir em ${nota.tela.nome}` })).toHaveAttribute("href", nota.tela.caminho);
    expect(within(artigo).getByRole("link", { name: "Como funciona, na Central de ajuda" })).toHaveAttribute("href", nota.ajuda);
    expect(within(artigo).getByText(ORIGENS[nota.origem].rotulo)).toBeInTheDocument();
  });

  it("o filtro por origem deixa só as notas dela, com a contagem no botão", async () => {
    const user = userEvent.setup();
    await abrir();
    const filtros = screen.getByRole("group", { name: "Filtrar por origem" });
    expect(within(filtros).getByRole("button", { name: /^Tudo/ })).toHaveAttribute("aria-pressed", "true");

    const correcoes = filtrarPorOrigem(TODAS, "correcao");
    const botao = within(filtros).getByRole("button", { name: `${ORIGENS.correcao.filtro} ${correcoes.length}` });
    await user.click(botao);
    expect(botao).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(
      ordenarPorData(EDICOES).flatMap((e) => filtrarPorOrigem(e.novidades, "correcao")).map((n) => n.titulo),
    );
    // uma edição sem correção diz que não tem
    expect(screen.getAllByText("Nada deste tipo nesta edição.").length).toBe(
      EDICOES.filter((e) => filtrarPorOrigem(e.novidades, "correcao").length === 0).length,
    );
  });

  it("“Marcar como visto” guarda a data mais nova e zera a capa e as bolinhas", async () => {
    const user = userEvent.setup();
    await abrir();
    expect((await screen.findAllByText("Nova para você")).length).toBe(TODAS.length);
    await user.click(screen.getByRole("button", { name: "Marcar como visto" }));
    expect(novidadesVistasEm(EMAIL)).toBe(dataMaisNova(EDICOES));
    expect(screen.queryByText("Nova para você")).not.toBeInTheDocument();
    expect(screen.getByText(/tudo em dia$/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Tudo em dia");
    expect(screen.queryByRole("button", { name: "Marcar como visto" })).not.toBeInTheDocument();
  });

  it("a linha do tempo leva a cada edição", async () => {
    await abrir();
    const linha = screen.getByRole("navigation", { name: "Edições" });
    for (const link of within(linha).getAllByRole("link")) {
      expect(document.getElementById(link.getAttribute("href")!.slice(1))).not.toBeNull();
    }
    expect(within(linha).getAllByRole("link")).toHaveLength(EDICOES.length);
  });

  it("distingue as edições do mesmo mês pelo dia e mantém a ordem por ano", () => {
    const edicoes = ["2026-12-25", "2026-12-13", "2026-12-01", "2025-11-30"].map((data) => ({
      ...EDICOES[0],
      id: data,
      data,
    }));
    render(<LinhaDoTempo edicoes={edicoes} />);
    const linha = within(screen.getByRole("navigation", { name: "Edições" }));
    const grupos = linha.getAllByRole("list");
    expect(grupos.map((grupo) => within(grupo).getAllByRole("link").map((link) => link.textContent))).toEqual([
      ["25 de dezembro", "13 de dezembro", "1 de dezembro"],
      ["30 de novembro"],
    ]);
  });

  it("o card do pedido conta os pedidos das edições e abre o e-mail", async () => {
    await abrir();
    const { pedidos, total } = contarPedidos(EDICOES);
    const card = screen.getByRole("region", { name: /O que falta no seu dia a dia/ });
    expect(card).toHaveTextContent(`${pedidos} das ${total} novidades destas edições começaram como pedido de cliente.`);
    expect(within(card).getByRole("link", { name: "Enviar uma sugestão" }).getAttribute("href")).toMatch(/^mailto:suporte@ledgrfinance\.com\.br\?subject=/);
  });
});
