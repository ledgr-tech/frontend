import { Suspense, use, useEffect, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Papel } from "@/lib/papel";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import type { ArquivoExtrato, ListaDeExtratos, Resultado } from "../conciliacoes/acoes";
import { CONTA_INATIVA_SO_LEITURA, ProvedorDaConta } from "../conta";
import { AvisoDaExclusao } from "./excluir-extrato";
import { Galeria } from "./macos";
import ExtratosPage from "./page";

const descartarExtrato = vi.fn();
const listarExtratos = vi.fn<() => Promise<Resultado<ListaDeExtratos>>>();
vi.mock("../conciliacoes/acoes", () => ({
  listarExtratos: () => listarExtratos(),
  listarMesesFechados: async () => [],
  conciliar: vi.fn(),
  situacaoDoExtrato: vi.fn(async () => ({ ok: false, status: 503, erro: "sem o detalhe" })),
  descartarExtrato: (id: string) => descartarExtrato(id),
}));
const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
  useSearchParams: () => new URLSearchParams(),
}));

function arquivo(parcial: Partial<ArquivoExtrato> & Pick<ArquivoExtrato, "id" | "nome">): ArquivoExtrato {
  return {
    origem: "banco",
    situacao: "concluido",
    lancamentos: 40,
    naoLidas: 0,
    competencia: "2026-09",
    enviadoEm: "2026-10-02T13:00:00Z",
    conciliado: true,
    ...parcial,
  };
}

const CONCILIADOS = [
  arquivo({ id: "b-set", nome: "banco-set.ofx", resultado: "/conciliacoes/b-set", ligados: ["s-set"] }),
  arquivo({ id: "s-set", nome: "erp-set.csv", origem: "sistema", ligados: ["b-set"] }),
];
const ENGANO = arquivo({ id: "s-ago", nome: "erp-ago.csv", origem: "sistema", competencia: "2026-08", conciliado: false });

function tela(arquivos: ArquivoExtrato[] = [...CONCILIADOS, ENGANO], { papel = "admin", contaInativa = false }: { papel?: Papel; contaInativa?: boolean } = {}) {
  return (
    <ProvedorDaConta preferencias={null} papel={papel} contaInativa={contaInativa}>
      <AvisoDaExclusao>
        <Galeria arquivos={arquivos} mesesFechados={[]} />
      </AvisoDaExclusao>
    </ProvedorDaConta>
  );
}

/** A tela como o Next a relê: o `refresh` troca a lista na transição de quem o chamou, e a nova demora a chegar. */
function TelaQueRele({ antes, depois }: { antes: ArquivoExtrato[]; depois: Promise<ArquivoExtrato[]> }) {
  const [relida, setRelida] = useState<Promise<ArquivoExtrato[]> | null>(null);
  useEffect(() => void refresh.mockImplementationOnce(() => setRelida(depois)), [depois]);
  return tela(relida ? use(relida) : antes);
}

const maco = (mes: RegExp) => screen.getByRole("button", { name: mes });
const doMaco = () => within(screen.getByRole("region", { name: "Conciliação selecionada" }));
const doArquivo = () => within(screen.getByRole("region", { name: "Arquivo selecionado" }));
const janela = () => within(screen.getByRole("dialog", { name: "Excluir este extrato?" }));
// a janela fecha e o foco anda quando a resposta e a releitura chegam, não no clique
const janelaFechar = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

/** Abre o maço do extrato enviado por engano e pede para excluí-lo. */
async function pedirParaExcluir(user: ReturnType<typeof userEvent.setup>) {
  await user.click(maco(/^Agosto de 2026/));
  await user.click(doMaco().getByRole("button", { name: "Excluir extrato" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  descartarExtrato.mockResolvedValue({ ok: true, dados: null });
});

describe("excluir um extrato que nunca foi conciliado", () => {
  it("oferece no painel do maço e no do arquivo; num conciliado, não", async () => {
    const user = userEvent.setup();
    render(tela());
    // setembro, conciliado, abre no painel
    expect(doMaco().queryByRole("button", { name: "Excluir extrato" })).not.toBeInTheDocument();
    await user.click(maco(/^Setembro de 2026/));
    await user.click(screen.getByRole("button", { name: /banco-set\.ofx/ }));
    expect(doArquivo().queryByRole("button", { name: "Excluir extrato" })).not.toBeInTheDocument();

    await user.click(maco(/^Agosto de 2026/));
    expect(doMaco().getByRole("button", { name: "Excluir extrato" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: /erp-ago\.csv/ }));
    expect(doArquivo().getByRole("button", { name: "Excluir extrato" })).toBeEnabled();
  });

  // o backend não olha o papel no DELETE /extratos/{id}: esconder de um deles seria uma regra só da tela
  it.each<Papel>(["admin", "gestor", "analista"])("o papel %s pode, como no backend", (papel) => {
    render(tela([ENGANO], { papel }));
    expect(doMaco().getByRole("button", { name: "Excluir extrato" })).toBeEnabled();
  });

  it("na conta inativa o botão fica desligado, com o motivo", () => {
    render(tela([ENGANO], { contaInativa: true }));
    expect(doMaco().getByRole("button", { name: "Excluir extrato" })).toBeDisabled();
    expect(doMaco().getByText(CONTA_INATIVA_SO_LEITURA)).toBeInTheDocument();
  });

  it.each(["pendente", "processando"] as const)("%s: ainda não oferece, porque o backend recusaria", (situacao) => {
    render(tela([{ ...ENGANO, situacao }]));
    expect(doMaco().queryByRole("button", { name: "Excluir extrato" })).not.toBeInTheDocument();
  });

  it("um arquivo rejeitado também sai", () => {
    render(tela([{ ...ENGANO, situacao: "erro", lancamentos: null }]));
    expect(doMaco().getByRole("button", { name: "Excluir extrato" })).toBeEnabled();
  });

  it("pergunta antes, diz qual arquivo e que não tem volta; Cancelar não exclui", async () => {
    const user = userEvent.setup();
    render(tela());
    await pedirParaExcluir(user);

    expect(janela().getByText("erp-ago.csv")).toBeInTheDocument();
    expect(janela().getByText(/Não dá para desfazer/)).toBeInTheDocument();
    // sem original guardado, não fala dele
    expect(janela().queryByText(/arquivo original/)).not.toBeInTheDocument();
    // um Enter distraído não apaga nada
    expect(janela().getByRole("button", { name: "Cancelar" })).toHaveFocus();

    await user.click(janela().getByRole("button", { name: "Cancelar" }));
    await janelaFechar();
    expect(descartarExtrato).not.toHaveBeenCalled();
    expect(doMaco().getByRole("button", { name: "Excluir extrato" })).toHaveFocus();
  });

  it("com o original guardado, avisa que ele também é apagado", async () => {
    const user = userEvent.setup();
    render(tela([...CONCILIADOS, { ...ENGANO, arquivoOriginal: true }]));
    await pedirParaExcluir(user);
    expect(janela().getByText(/arquivo original guardado/)).toBeInTheDocument();
  });

  it("exclui, relê a lista e diz o que saiu, com o foco na frase", async () => {
    const user = userEvent.setup();
    const { rerender } = render(tela());
    await pedirParaExcluir(user);
    await user.click(janela().getByRole("button", { name: "Excluir extrato" }));

    expect(descartarExtrato).toHaveBeenCalledExactlyOnceWith("s-ago");
    await janelaFechar();
    expect(refresh).toHaveBeenCalledTimes(1);
    const aviso = screen.getByText("erp-ago.csv foi excluído.");
    expect(aviso).toHaveAttribute("role", "status");
    await waitFor(() => expect(aviso).toHaveFocus());

    // a lista relida chega sem ele, e o painel passa ao primeiro maço
    rerender(tela(CONCILIADOS));
    expect(screen.queryByRole("button", { name: /^Agosto de 2026/ })).not.toBeInTheDocument();
    expect(doMaco().getByRole("heading", { name: "Setembro de 2026" })).toBeInTheDocument();
    expect(screen.getByText("erp-ago.csv foi excluído.")).toBeInTheDocument();
  });

  it("a janela espera a lista chegar sem ele: fechada antes, o excluído ainda estaria na tela", async () => {
    const user = userEvent.setup();
    let chegar: (lista: ArquivoExtrato[]) => void = () => {};
    const depois = new Promise<ArquivoExtrato[]>((resolve) => (chegar = resolve));
    render(
      <Suspense>
        <TelaQueRele antes={[...CONCILIADOS, ENGANO]} depois={depois} />
      </Suspense>,
    );
    await pedirParaExcluir(user);
    await user.click(janela().getByRole("button", { name: "Excluir extrato" }));

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(janela().getByRole("button", { name: "Excluindo…" })).toBeDisabled();
    expect(screen.queryByText(/foi excluído/)).not.toBeInTheDocument();

    await act(async () => chegar(CONCILIADOS));
    await janelaFechar();
    expect(screen.queryByRole("button", { name: /^Agosto de 2026/ })).not.toBeInTheDocument();
    expect(screen.getByText("erp-ago.csv foi excluído.")).toHaveFocus();
  });

  it.each<[string, Resultado<ListaDeExtratos>, string]>([
    ["era o único extrato da empresa", { ok: true, dados: { arquivos: [], total: 0 } }, "Nenhum extrato enviado ainda."],
    ["a releitura falhou", { ok: false, status: 503, erro: "Fora do ar." }, "Não foi possível carregar os extratos."],
  ])("%s: a galeria sai da tela, e o aviso fica, com o foco", async (_, relida, titulo) => {
    const user = userEvent.setup();
    listarExtratos.mockResolvedValueOnce({ ok: true, dados: { arquivos: [ENGANO], total: 1 } });
    const { rerender } = render(await ExtratosPage());
    await pedirParaExcluir(user);
    await user.click(janela().getByRole("button", { name: "Excluir extrato" }));
    await janelaFechar();

    listarExtratos.mockResolvedValueOnce(relida);
    rerender(await ExtratosPage());
    expect(screen.getByRole("heading", { name: titulo })).toBeInTheDocument();
    expect(screen.getByText("erp-ago.csv foi excluído.")).toHaveFocus();
  });

  it("enquanto exclui, a janela não fecha nem envia de novo", async () => {
    const user = userEvent.setup();
    let responder: (resposta: unknown) => void = () => {};
    descartarExtrato.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    render(tela());
    await pedirParaExcluir(user);
    await user.click(janela().getByRole("button", { name: "Excluir extrato" }));

    expect(janela().getByRole("button", { name: "Excluindo…" })).toBeDisabled();
    expect(janela().getByRole("button", { name: "Cancelar" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    responder({ ok: true, dados: null });
    await janelaFechar();
    expect(descartarExtrato).toHaveBeenCalledTimes(1);
  });

  it("se o backend recusa, o motivo fica na janela e o extrato na lista; dá para tentar de novo", async () => {
    const user = userEvent.setup();
    descartarExtrato.mockResolvedValueOnce({ ok: false, status: 503, erro: "Fora do ar." });
    render(tela());
    await pedirParaExcluir(user);
    await user.click(janela().getByRole("button", { name: "Excluir extrato" }));

    expect(await janela().findByRole("alert")).toHaveTextContent("Fora do ar.");
    expect(refresh).not.toHaveBeenCalled();
    expect(maco(/^Agosto de 2026/)).toBeInTheDocument();
    expect(screen.queryByText(/foi excluído/)).not.toBeInTheDocument();

    await user.click(janela().getByRole("button", { name: "Excluir extrato" }));
    await janelaFechar();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("sem resposta do servidor (a Server Action lança), diz isso e mantém o extrato", async () => {
    const user = userEvent.setup();
    descartarExtrato.mockRejectedValue(new Error("Failed to fetch"));
    render(tela());
    await pedirParaExcluir(user);
    await user.click(janela().getByRole("button", { name: "Excluir extrato" }));

    expect(await janela().findByRole("alert")).toHaveTextContent(SEM_SERVIDOR);
    expect(janela().getByRole("button", { name: "Excluir extrato" })).toBeEnabled();
    expect(maco(/^Agosto de 2026/)).toBeInTheDocument();
    // offline, reler a lista trocaria a tela pela página de erro do navegador
    await user.click(janela().getByRole("button", { name: "Cancelar" }));
    await janelaFechar();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("409: outra pessoa já o conciliou; mostra o motivo, e fechar a janela relê a lista", async () => {
    const user = userEvent.setup();
    const erro = "Este extrato já foi usado em uma conciliação e não pode ser descartado.";
    descartarExtrato.mockResolvedValue({ ok: false, status: 409, erro });
    render(tela());
    await pedirParaExcluir(user);
    await user.click(janela().getByRole("button", { name: "Excluir extrato" }));

    expect(await janela().findByRole("alert")).toHaveTextContent(erro);
    // antes disso a releitura tiraria a janela, com o motivo, da tela
    expect(refresh).not.toHaveBeenCalled();
    await user.click(janela().getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it("404: alguém já o excluiu; a lista é relida como se tivesse sido agora", async () => {
    const user = userEvent.setup();
    descartarExtrato.mockResolvedValue({ ok: false, status: 404, erro: "Extrato não encontrado." });
    render(tela());
    await pedirParaExcluir(user);
    await user.click(janela().getByRole("button", { name: "Excluir extrato" }));

    await janelaFechar();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("sessão vencida leva ao login", async () => {
    const user = userEvent.setup();
    descartarExtrato.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou." });
    render(tela());
    await pedirParaExcluir(user);
    await user.click(janela().getByRole("button", { name: "Excluir extrato" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(expect.stringContaining("/login")));
  });
});
