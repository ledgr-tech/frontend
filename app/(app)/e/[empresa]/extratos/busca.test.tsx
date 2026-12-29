import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ArquivoExtrato } from "../conciliacoes/acoes";
import { Galeria } from "./macos";
import { buscarMacos, porMes } from "./macos-modelo";

vi.mock("../conciliacoes/acoes", () => ({
  conciliar: vi.fn(),
  descartarExtrato: vi.fn(),
  situacaoDoExtrato: vi.fn(async () => ({ ok: false, status: 503, erro: "sem o detalhe" })),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
beforeEach(() => {
  window.history.replaceState(null, "", "/extratos");
  window.localStorage.removeItem("ledgr_extratos_agrupamento");
});

function arquivo(parcial: Partial<ArquivoExtrato> & Pick<ArquivoExtrato, "id" | "nome" | "competencia">): ArquivoExtrato {
  return {
    origem: "banco",
    situacao: "concluido",
    lancamentos: 40,
    naoLidas: 0,
    enviadoEm: "2026-10-02T13:00:00Z",
    conciliado: true,
    ...parcial,
  };
}

// março de 2027 e outubro de 2026 completos (outubro com uma versão substituída), agosto de 2026 só com o banco
const ARQUIVOS: ArquivoExtrato[] = [
  arquivo({ id: "b-mar", nome: "Extrato Itaú 03.ofx", competencia: "2027-03", ligados: ["s-mar"] }),
  arquivo({ id: "s-mar", nome: "conta-azul-03.csv", origem: "sistema", competencia: "2027-03", ligados: ["b-mar"] }),
  arquivo({ id: "b-out", nome: "sicredi-out.ofx", competencia: "2026-10", ligados: ["s-out-2", "s-out-1"] }),
  arquivo({ id: "s-out-2", nome: "omie-novo.csv", origem: "sistema", competencia: "2026-10", rodada: { numero: 2, total: 2 }, ligados: ["b-out", "s-out-1"] }),
  arquivo({ id: "s-out-1", nome: "omie-antigo.csv", origem: "sistema", competencia: "2026-10", rodada: { numero: 1, total: 2 }, ligados: ["b-out", "s-out-2"] }),
  arquivo({ id: "b-ago", nome: "bradesco-ago.ofx", competencia: "2026-08", conciliado: false }),
];

const TODOS = ["Março de 2027", "Outubro de 2026", "Agosto de 2026"];
const tela = () => render(<Galeria arquivos={ARQUIVOS} mesesFechados={[]} />);
const campo = () => screen.getByRole("searchbox", { name: "Buscar por arquivo ou mês" });
/** Os meses dos maços à vista, na ordem da tela; o ano recolhido fica fora. */
const macos = () =>
  screen.queryAllByRole("button", { name: /^\S+ de \d{4}/ }).map((botao) => botao.querySelector(".sr-only")?.textContent?.split(":")[0]);
const pilulas = () => within(screen.getByRole("group", { name: "Filtrar extratos" }));

describe("buscarMacos", () => {
  const lista = porMes(ARQUIVOS).flatMap((mes) => mes.conciliacoes.map((c) => ({ mes, c })));
  const achados = (termo: string) => buscarMacos(lista, termo).map(({ c }) => c.chave);

  it.each([
    ["o arquivo do banco, sem acento nem caixa", "ITAU", ["b-mar"]],
    ["o arquivo do sistema", "conta-azul", ["b-mar"]],
    ["uma versão substituída", "omie-antigo", ["b-out"]],
    ["o mês, mesmo sem ele no nome dos arquivos", "março", ["b-mar"]],
    ["o ano, com espaços em volta", "  2026 ", ["b-out", "b-ago"]],
    ["nada", "santander", []],
  ])("acha pelo nome: %s", (_, termo, chaves) => {
    expect(achados(termo)).toEqual(chaves);
  });

  it("sem termo, ou só com espaços, devolve todos", () => {
    expect(achados("")).toEqual(["b-mar", "b-out", "b-ago"]);
    expect(achados("   ")).toEqual(["b-mar", "b-out", "b-ago"]);
  });
});

describe("a busca em Extratos", () => {
  it("filtra os maços e leva o painel ao que ficou, sem mudar a conta dos filtros nem o endereço", async () => {
    const user = userEvent.setup();
    tela();
    expect(macos()).toEqual(TODOS);
    const antes = pilulas().getAllByRole("button").map((botao) => botao.textContent);

    await user.type(campo(), "sicredi");

    expect(macos()).toEqual(["Outubro de 2026"]);
    expect(within(screen.getByRole("region", { name: "Conciliação selecionada" })).getByRole("heading", { name: "Outubro de 2026" })).toBeInTheDocument();
    expect(pilulas().getAllByRole("button").map((botao) => botao.textContent)).toEqual(antes);
    expect(window.location.search).toBe("");
  });

  it("combina com o filtro, e o termo fica ao trocar de filtro, só no campo", async () => {
    const user = userEvent.setup();
    tela();
    await user.click(pilulas().getByRole("button", { name: /^Incompletos/ }));
    await user.type(campo(), "outubro");
    expect(macos()).toEqual([]);
    expect(screen.getByText("Nenhum extrato em “Incompletos” bate com “outubro”.")).toBeInTheDocument();
    expect(window.location.search).toBe("?filtro=incompletos");

    await user.click(pilulas().getByRole("button", { name: /^Todos/ }));
    expect(macos()).toEqual(["Outubro de 2026"]);
    expect(campo()).toHaveValue("outubro");
    expect(window.location.search).toBe("");
  });

  it("sem resultado, diz o que procurou, tira o painel, e Limpar busca devolve a lista e o foco ao campo", async () => {
    const user = userEvent.setup();
    tela();
    await user.type(campo(), " santander ");
    expect(screen.getByText("Nenhum extrato bate com “santander”.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Conciliação selecionada" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Limpar busca" }));
    expect(campo()).toHaveValue("");
    expect(campo()).toHaveFocus();
    expect(macos()).toEqual(TODOS);
  });

  it("sem busca, o vazio do filtro continua o dele", async () => {
    const user = userEvent.setup();
    tela();
    await user.click(pilulas().getByRole("button", { name: /^Com problema/ }));
    expect(screen.getByText("Nenhum arquivo com problema na leitura.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Limpar busca" })).not.toBeInTheDocument();
  });

  it("procurar abre o ano recolhido: o resultado dentro dele não apareceria", async () => {
    const user = userEvent.setup();
    tela();
    await user.click(screen.getByRole("button", { name: "2026" }));
    expect(macos()).toEqual(["Março de 2027"]);

    await user.type(campo(), "agosto");
    expect(macos()).toEqual(["Agosto de 2026"]);
    // e o ano ainda recolhe
    await user.click(screen.getByRole("button", { name: "2026" }));
    expect(macos()).toEqual([]);
  });

  it("Esc no campo com texto limpa a busca: não fecha a faixa aberta nem tira o foco dele", async () => {
    const user = userEvent.setup();
    tela();
    await user.click(screen.getByRole("button", { name: /^Outubro de 2026/ }));
    expect(screen.getByRole("group", { name: "Arquivos de Outubro de 2026" })).toBeInTheDocument();

    await user.type(campo(), "sicredi{Escape}");
    expect(campo()).toHaveValue("");
    expect(campo()).toHaveFocus();
    expect(screen.getByRole("group", { name: "Arquivos de Outubro de 2026" })).toBeInTheDocument();

    // com o campo vazio, o Esc volta a ser da faixa
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: /^Outubro de 2026/ })).toHaveFocus();
  });
});
