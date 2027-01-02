import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ArquivoExtrato, Resultado, SituacaoExtrato } from "../conciliacoes/acoes";
import { Galeria } from "./macos";

// os motivos das linhas não lidas, lidos quando o painel do arquivo abre (Rodada 6B-1)

type Leitura = Resultado<SituacaoExtrato>;
const situacaoDoExtrato = vi.fn<(id: string) => Promise<Leitura>>();
vi.mock("../conciliacoes/acoes", () => ({
  conciliar: vi.fn(),
  situacaoDoExtrato: (id: string) => situacaoDoExtrato(id),
}));
const push = vi.fn();
const router = { push, refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, useSearchParams: () => new URLSearchParams() }));

function arquivo(id: string, naoLidas = 0): ArquivoExtrato {
  return {
    id,
    nome: `${id}.csv`,
    origem: "sistema",
    situacao: naoLidas > 0 ? "concluido_com_erros" : "concluido",
    lancamentos: 100,
    naoLidas,
    competencia: "2026-09",
    enviadoEm: "2026-09-24T16:58:00Z",
    conciliado: true,
  };
}

const lista = () => [arquivo("limpo"), arquivo("a", 1), arquivo("b", 2), arquivo("c", 1)];

function lido(id: string, quantos = 1): Leitura {
  return {
    ok: true,
    dados: {
      extrato_id: id,
      status: "concluido_com_erros",
      origem: "sistema",
      quantidade_lancamentos: 100,
      erros: Array.from({ length: quantos }, (_, i) => ({ identificador: `${14 + i}`, motivo: `motivo de ${id}` })),
    },
  };
}

/** Cada leitura fica esperando o teste responder. */
function respostasNaMao() {
  const pedidos: { id: string; responder: (leitura: Leitura) => Promise<void>; cair: () => Promise<void> }[] = [];
  situacaoDoExtrato.mockImplementation(
    (id) =>
      new Promise((resolve, reject) => {
        pedidos.push({
          id,
          responder: (leitura) => act(async () => resolve(leitura)),
          cair: () => act(async () => reject(new Error("Failed to fetch"))),
        });
      }),
  );
  return pedidos;
}

/** Escolhe a folha do arquivo; se o maço dele está fechado, abre antes (cada um aqui é um maço só dele). */
async function escolher(user: ReturnType<typeof userEvent.setup>, id: string) {
  if (!screen.queryByTitle(`${id}.csv`)) await user.click(document.getElementById(`maco-${id}`)!);
  await user.click(screen.getByTitle(`${id}.csv`).closest("button")!);
}
const painel = () => within(screen.getByRole("region", { name: "Arquivo selecionado" }));
const pedidos = () => situacaoDoExtrato.mock.calls.map(([id]) => id);

describe("Motivos das linhas não lidas", () => {
  beforeEach(() => {
    situacaoDoExtrato.mockReset();
    situacaoDoExtrato.mockImplementation(async (id) => lido(id));
    push.mockReset();
  });

  it("abre a tela sem buscar motivo nenhum: o painel mostra a conciliação", async () => {
    render(<Galeria arquivos={lista()} />);
    await act(async () => {});
    expect(situacaoDoExtrato).not.toHaveBeenCalled();
  });

  it("busca só os do arquivo escolhido, entre muitos com problema", async () => {
    const user = userEvent.setup();
    render(<Galeria arquivos={Array.from({ length: 200 }, (_, i) => arquivo(`arq-${i}`, 3))} />);
    await escolher(user, "arq-0");
    expect(await painel().findByText("motivo de arq-0")).toBeInTheDocument();
    expect(pedidos()).toEqual(["arq-0"]);
  });

  it("busca ao abrir o painel, com a contagem à vista enquanto espera", async () => {
    const user = userEvent.setup();
    const respostas = respostasNaMao();
    render(<Galeria arquivos={lista()} />);

    await escolher(user, "b");
    expect(pedidos()).toEqual(["b"]);
    expect(painel().getByRole("heading", { name: "2 linhas não lidas" })).toBeInTheDocument();
    expect(painel().getByRole("status")).toHaveTextContent("Carregando os motivos…");
    expect(painel().queryByRole("listitem")).not.toBeInTheDocument();

    await respostas[0].responder(lido("b", 2));
    // o motivo repetido não some: são duas linhas
    expect(painel().getAllByRole("listitem").map((li) => li.textContent)).toEqual(["14motivo de b", "15motivo de b"]);
    expect(painel().queryByRole("status")).not.toBeInTheDocument();
  });

  it("o arquivo recusado inteiro mostra o motivo, sem dizer que só uma linha não foi lida", async () => {
    const user = userEvent.setup();
    render(<Galeria arquivos={[{ ...arquivo("ruim", 1), situacao: "erro", lancamentos: null, conciliado: false }]} />);
    await escolher(user, "ruim");
    expect(painel().getByRole("heading", { name: "Motivo da recusa" })).toBeInTheDocument();
    expect(await painel().findByText("motivo de ruim")).toBeInTheDocument();
    expect(painel().queryByText(/linha não lida/)).not.toBeInTheDocument();
  });

  it("não busca nada para o arquivo sem linha não lida", async () => {
    const user = userEvent.setup();
    render(<Galeria arquivos={[arquivo("um"), arquivo("dois")]} />);
    await escolher(user, "dois");
    expect(situacaoDoExtrato).not.toHaveBeenCalled();
    expect(painel().queryByText(/não lida/)).not.toBeInTheDocument();
  });

  it("não volta ao servidor ao reabrir um arquivo já lido", async () => {
    const user = userEvent.setup();
    render(<Galeria arquivos={lista()} />);
    await escolher(user, "a");
    await painel().findByText("motivo de a");
    await escolher(user, "limpo");
    await escolher(user, "a");
    expect(await painel().findByText("motivo de a")).toBeInTheDocument();
    expect(pedidos()).toEqual(["a"]);
  });

  it("aproveita a leitura em curso quando o painel fecha e reabre antes da resposta", async () => {
    const user = userEvent.setup();
    const respostas = respostasNaMao();
    render(<Galeria arquivos={lista()} />);
    await escolher(user, "a");
    await escolher(user, "limpo");
    await escolher(user, "a");
    await respostas[0].responder(lido("a"));
    expect(painel().getByText("motivo de a")).toBeInTheDocument();
    expect(pedidos()).toEqual(["a"]);
  });

  it("numa troca rápida, pula os arquivos que já fecharam e busca o que ficou aberto", async () => {
    const user = userEvent.setup();
    const respostas = respostasNaMao();
    render(<Galeria arquivos={lista()} />);
    await escolher(user, "a");
    await escolher(user, "b");
    await escolher(user, "c");
    expect(pedidos()).toEqual(["a"]);

    await respostas[0].responder(lido("a"));
    // a resposta atrasada do "a" não aparece no painel do "c"
    expect(painel().getByRole("heading", { name: "c.csv" })).toBeInTheDocument();
    expect(painel().queryByText("motivo de a")).not.toBeInTheDocument();
    expect(pedidos()).toEqual(["a", "c"]);

    await respostas[1].responder(lido("c"));
    expect(painel().getByText("motivo de c")).toBeInTheDocument();
  });

  it("mantém a contagem quando falha, e recupera no Tentar de novo, pelo teclado", async () => {
    const user = userEvent.setup();
    situacaoDoExtrato.mockResolvedValueOnce({ ok: false, status: 500, erro: "O servidor respondeu 500." });
    render(<Galeria arquivos={lista()} />);
    await escolher(user, "b");

    const botao = await painel().findByRole("button", { name: "Tentar de novo" });
    expect(painel().getByRole("status")).toHaveTextContent("Não deu para carregar os motivos.");
    expect(painel().getByRole("heading", { name: "2 linhas não lidas" })).toBeInTheDocument();

    botao.focus();
    await user.keyboard("{Enter}");
    expect(await painel().findByText("motivo de b")).toBeInTheDocument();
    expect(painel().getByRole("heading", { name: "2 linhas não lidas" })).toHaveFocus();
    expect(pedidos()).toEqual(["b", "b"]);
  });

  it("trata a queda da conexão como falha, e a próxima leitura segue", async () => {
    const user = userEvent.setup();
    const respostas = respostasNaMao();
    render(<Galeria arquivos={lista()} />);
    await escolher(user, "a");
    await respostas[0].cair();
    expect(painel().getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    await escolher(user, "b");
    await respostas[1].responder(lido("b"));
    expect(painel().getByText("motivo de b")).toBeInTheDocument();
  });

  it("tenta de novo sozinho ao reabrir um arquivo que falhou", async () => {
    const user = userEvent.setup();
    situacaoDoExtrato.mockResolvedValueOnce({ ok: false, status: 504, erro: "O servidor demorou para responder." });
    render(<Galeria arquivos={lista()} />);
    await escolher(user, "a");
    await painel().findByRole("button", { name: "Tentar de novo" });
    await escolher(user, "limpo");
    await escolher(user, "a");
    expect(await painel().findByText("motivo de a")).toBeInTheDocument();
  });

  it("mostra o texto do backend na recusa (conta inativa, acesso vencido)", async () => {
    const erro = "Esta conta está inativa. Fale com o Ledgr para reativar.";
    situacaoDoExtrato.mockResolvedValue({ ok: false, status: 403, erro });
    const user = userEvent.setup();
    render(<Galeria arquivos={lista()} />);
    await escolher(user, "a");
    await painel().findByRole("button", { name: "Tentar de novo" });
    expect(painel().getByRole("status")).toHaveTextContent(erro);
  });

  it("leva ao login quando a sessão expirou", async () => {
    situacaoDoExtrato.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou." });
    const user = userEvent.setup();
    render(<Galeria arquivos={lista()} />);
    await escolher(user, "a");
    await act(async () => {});
    expect(push).toHaveBeenCalledWith("/login");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("não faz nada com a resposta que chega depois de sair da tela", async () => {
    const user = userEvent.setup();
    const respostas = respostasNaMao();
    const { unmount } = render(<Galeria arquivos={lista()} />);
    await escolher(user, "a");
    await escolher(user, "b");
    unmount();
    await respostas[0].responder({ ok: false, status: 401, erro: "Sua sessão expirou." });
    expect(push).not.toHaveBeenCalled();
    expect(pedidos()).toEqual(["a"]);
  });

  it("relê os motivos quando a lista é relida do servidor", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Galeria arquivos={lista()} />);
    await escolher(user, "a");
    await painel().findByText("motivo de a");

    situacaoDoExtrato.mockImplementation(async () => lido("reprocessado"));
    rerender(<Galeria arquivos={lista()} />);
    expect(await painel().findByText("motivo de reprocessado")).toBeInTheDocument();
    expect(painel().queryByText("motivo de a")).not.toBeInTheDocument();
    expect(pedidos()).toEqual(["a", "a"]);
  });

  it("descarta a resposta da lista antiga que chega depois da releitura", async () => {
    const user = userEvent.setup();
    const respostas = respostasNaMao();
    const { rerender } = render(<Galeria arquivos={lista()} />);
    await escolher(user, "a");
    rerender(<Galeria arquivos={lista()} />);
    await respostas[0].responder(lido("antes"));
    expect(painel().queryByText("motivo de antes")).not.toBeInTheDocument();
    await respostas[1].responder(lido("depois"));
    expect(painel().getByText("motivo de depois")).toBeInTheDocument();
  });

  it("não leva os motivos de uma empresa ou sessão para outra: cada galeria começa do zero", async () => {
    const user = userEvent.setup();
    const arquivos = [arquivo("a", 1)];
    const { unmount } = render(<Galeria arquivos={arquivos} />);
    await escolher(user, "a");
    await painel().findByText("motivo de a");
    unmount();
    const respostas = respostasNaMao();
    render(<Galeria arquivos={arquivos} />);
    await escolher(user, "a");
    expect(painel().queryByText("motivo de a")).not.toBeInTheDocument();
    expect(respostas.map((r) => r.id)).toEqual(["a"]);
  });

  it("abre 50 motivos de um arquivo com muitos, e o resto num botão", async () => {
    situacaoDoExtrato.mockImplementation(async (id) => lido(id, 1200));
    const user = userEvent.setup();
    render(<Galeria arquivos={[arquivo("grande", 1200)]} />);
    await escolher(user, "grande");
    const botao = await painel().findByRole("button", { name: "Mostrar todas as 1.200 linhas" });
    expect(painel().getAllByRole("listitem")).toHaveLength(50);

    await user.click(botao);
    expect(painel().getAllByRole("listitem")).toHaveLength(1200);
    expect(painel().queryByRole("button", { name: /Mostrar todas/ })).not.toBeInTheDocument();
    expect(painel().getByRole("heading", { name: "1.200 linhas não lidas" })).toHaveFocus();
    expect(pedidos()).toEqual(["grande"]);
  });
});
