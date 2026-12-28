import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Revisao } from "./revisao";
import type { Rascunho } from "../acoes";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { ProvedorDaConta } from "../../../../conta";
import { RetomarNovaVersao } from "./retomar-nova-versao";

const acoes = vi.hoisted(() => ({
  acrescentar: vi.fn(),
  carregar: vi.fn(),
  confirmar: vi.fn(),
  recuperar: vi.fn(),
  corrigir: vi.fn(),
  descartar: vi.fn(),
  remover: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  concluir: vi.fn(),
}));

vi.mock("@/lib/roteador", () => ({ useRoteador: () => ({ push: acoes.push, replace: acoes.replace }) }));
vi.mock("../acoes", () => ({
  acrescentarLinhaAoRascunho: acoes.acrescentar,
  carregarRascunho: acoes.carregar,
  confirmarImportacao: acoes.confirmar,
  recuperarExtratoConfirmado: acoes.recuperar,
  concluirNovaVersaoIa: acoes.concluir,
  corrigirLinhaDoRascunho: acoes.corrigir,
  descartarImportacao: acoes.descartar,
  removerLinhaDoRascunho: acoes.remover,
}));

const LINHA = { id: "linha-1", numero: 1, data: "2026-10-01", descricao: "Recebimento inicial", valor: "200" };
const INICIAL: Rascunho = {
  id: "importacao-1",
  total: 2,
  itens: [LINHA, { id: "linha-2", numero: 2, data: "2026-10-15", descricao: "Recebimento mantido", valor: "100" }],
  resumo: {
    quantidade: 2,
    totalEntradas: "300",
    totalSaidas: "0",
    periodoInicio: "2026-10-01",
    periodoFim: "2026-10-15",
    expiraEm: "2026-11-10T12:00:00Z",
  },
};
const ATUALIZADO: Rascunho = {
  ...INICIAL,
  total: 1,
  itens: [INICIAL.itens[1]],
  resumo: { ...INICIAL.resumo, quantidade: 1, totalEntradas: "100", periodoInicio: "2026-10-15" },
};

function confirmar() {
  return resumo().getByRole("button", { name: /^Confirmar/ });
}

function resumo() {
  return within(screen.getByRole("complementary", { name: "Resumo do rascunho" }));
}

/** O ícone só pede a confirmação na própria linha; quem apaga é o "Remover" dela. */
async function removerLinha1(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Remover linha 1" }));
  await user.click(screen.getByRole("button", { name: "Remover de vez a linha 1" }));
}

describe("Revisao da importação via IA", () => {
  it("digitar mantém o foco e não recalcula as outras linhas nem o resumo", async ({ onTestFinished }) => {
    const moeda = vi.spyOn(await import("@/lib/mock-data"), "formatarMoeda");
    onTestFinished(() => { moeda.mockRestore(); });
    const user = userEvent.setup();
    render(<Revisao inicial={INICIAL} />);
    expect(moeda).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Corrigir linha 1" }));
    const descricao = screen.getByLabelText("Descrição (linha 1)");
    moeda.mockClear();
    await user.type(descricao, " revisado");
    expect(descricao).toHaveFocus();
    expect(descricao).toHaveValue("Recebimento inicial revisado");
    expect(moeda).not.toHaveBeenCalled();
    expect(acoes.corrigir).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.click(screen.getByRole("button", { name: "Corrigir linha 1" }));
    expect(screen.getByLabelText("Descrição (linha 1)")).toHaveValue(LINHA.descricao);
  });

  it("não mistura a edição de duas linhas nem a de um lançamento novo", async () => {
    const user = userEvent.setup();
    render(<Revisao inicial={INICIAL} />);
    await user.click(screen.getByRole("button", { name: "Acrescentar linha" }));
    await user.type(screen.getByLabelText("Valor (nova linha)"), "999");
    await user.click(screen.getByRole("button", { name: "Corrigir linha 2" }));
    expect(screen.getByLabelText("Valor (linha 2)")).toHaveValue("100");
    await user.click(screen.getByRole("button", { name: "Corrigir linha 1" }));
    expect(screen.getByLabelText("Valor (linha 1)")).toHaveValue("200");
    expect(confirmar()).toBeDisabled();
  });

  beforeEach(() => {
    vi.resetAllMocks();
    acoes.carregar.mockResolvedValue({ ok: true, dados: ATUALIZADO });
    acoes.remover.mockResolvedValue({ ok: true, dados: null });
    acoes.confirmar.mockResolvedValue({ ok: true, dados: { extratoId: "extrato-1" } });
    acoes.recuperar.mockResolvedValue({ ok: true, dados: { extratoId: "e1" } });
  });

  it("com a conta inativa, desliga a edição, remoção, inclusão, confirmação e descarte", () => {
    const { unmount } = render(
      <ProvedorDaConta preferencias={null} contaInativa>
        <Revisao inicial={INICIAL} />
      </ProvedorDaConta>,
    );

    expect(screen.getByRole("button", { name: "Corrigir linha 1" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remover linha 1" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Acrescentar linha" })).toBeDisabled();
    expect(confirmar()).toBeDisabled();
    expect(resumo().getByRole("button", { name: "Descartar importação" })).toBeDisabled();
    expect(screen.getByText("Conta inativa: você pode consultar e exportar, mas não fazer alterações.")).toBeInTheDocument();

    unmount();
    render(
      <ProvedorDaConta preferencias={null} contaInativa>
        <RetomarNovaVersao
          contexto={{ banco: "banco-original", sistemaAnterior: "sistema-antigo", arquivoBanco: "banco.ofx" }}
          importacaoId={INICIAL.id}
        />
      </ProvedorDaConta>,
    );
    expect(screen.getByRole("button", { name: "Tentar conciliar novamente" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Voltar à comparação" })).toBeInTheDocument();
    expect(screen.getByText("Conta inativa: você pode consultar e exportar, mas não fazer alterações.")).toBeInTheDocument();
  });

  it.each([
    { saldoFinal: "1234.56", valor: /R\$\s*1\.234,56/ },
    { saldoFinal: "0.00", valor: /R\$\s*0,00/ },
    { saldoFinal: "-250.75", valor: /-R\$\s*250,75/ },
  ])("mostra o saldo final $saldoFinal e a data do arquivo no resumo", ({ saldoFinal, valor }) => {
    render(<Revisao inicial={{ ...INICIAL, resumo: { ...INICIAL.resumo, saldoFinal, saldoData: "2026-10-15" } }} />);
    const saldo = resumo().getByText(/Saldo final do arquivo:/);
    expect(saldo).toHaveTextContent(valor);
    expect(saldo).toHaveTextContent("em 15/10/2026");
  });

  it("com saldo final null, avisa que o arquivo não informou saldo", () => {
    render(<Revisao inicial={{ ...INICIAL, resumo: { ...INICIAL.resumo, saldoFinal: null, saldoData: null } }} />);
    expect(resumo().getByText("Saldo não informado no arquivo")).toBeVisible();
    expect(resumo().queryByText(/Saldo final do arquivo:/)).not.toBeInTheDocument();
  });

  it("sem a chave do saldo no backend, não acrescenta uma linha de saldo", () => {
    render(<Revisao inicial={INICIAL} />);
    expect(resumo().queryByText(/Saldo final do arquivo:|Saldo não informado/)).not.toBeInTheDocument();
  });

  it("relê o resumo ao remover uma linha e mantém o saldo final que veio do backend", async () => {
    const user = userEvent.setup();
    const saldo = { saldoFinal: "1234.56", saldoData: "2026-10-15" };
    acoes.carregar.mockResolvedValue({ ok: true, dados: { ...ATUALIZADO, resumo: { ...ATUALIZADO.resumo, ...saldo } } });
    render(<Revisao inicial={{ ...INICIAL, resumo: { ...INICIAL.resumo, ...saldo } }} />);

    await removerLinha1(user);

    expect(acoes.carregar).toHaveBeenCalledWith(INICIAL.id);
    expect(confirmar()).toHaveAccessibleName("Confirmar 1 lançamento");
    expect(resumo().getByText(/Saldo final do arquivo:/)).toHaveTextContent(/R\$\s*1\.234,56 em 15\/10\/2026/);
    expect(resumo().getByText(/R\$\s*100,00/)).toBeVisible();
  });

  it("aceita valor com vírgula na correção e manda o que a pessoa digitou", async () => {
    const user = userEvent.setup();
    acoes.corrigir.mockResolvedValue({ ok: true, dados: { linha: { ...LINHA, valor: "1234.56" }, resumo: { ...INICIAL.resumo, totalEntradas: "1334.56" } } });
    render(<Revisao inicial={INICIAL} />);

    await user.click(screen.getByRole("button", { name: "Corrigir linha 1" }));
    const valor = screen.getByRole("textbox", { name: "Valor (linha 1)" });
    expect(valor).toHaveAttribute("placeholder", "-120,50");
    await user.clear(valor);
    await user.type(valor, "1.234,56");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(acoes.corrigir).toHaveBeenCalledWith(INICIAL.id, LINHA.id, {
      data: LINHA.data,
      valor: "1.234,56",
      descricao: LINHA.descricao,
    });
    expect(await screen.findByText(/R\$\s*1\.234,56/)).toBeVisible();
  });

  it("impede confirmar enquanto uma correção está aberta e libera depois de salvar", async () => {
    const user = userEvent.setup();
    acoes.corrigir.mockResolvedValue({ ok: true, dados: { linha: { ...LINHA, valor: "150" }, resumo: { ...INICIAL.resumo, totalEntradas: "250" } } });
    render(<Revisao inicial={INICIAL} />);

    await user.click(screen.getByRole("button", { name: "Corrigir linha 1" }));
    await user.clear(screen.getByRole("textbox", { name: "Valor (linha 1)" }));
    await user.type(screen.getByRole("textbox", { name: "Valor (linha 1)" }), "150");
    expect(confirmar()).toBeDisabled();
    await user.click(confirmar());
    expect(acoes.confirmar).not.toHaveBeenCalled();
    expect(resumo().getByText("Salve ou cancele a edição da linha antes de confirmar a importação.")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(confirmar()).toBeEnabled();
    await user.click(confirmar());
    expect(acoes.confirmar).toHaveBeenCalledWith(INICIAL.id);
  });

  it("confirmar leva à Nova conciliação com o sistema já criado, para enviar o banco", async () => {
    const user = userEvent.setup();
    render(<Revisao inicial={INICIAL} />);

    await user.click(confirmar());

    await waitFor(() => expect(acoes.push).toHaveBeenCalledWith("/conciliacoes/nova?sistema=extrato-1"));
  });

  it.each([
    ["uma falha de rede", "erro"],
    ["o 409 de outra aba", "409"],
  ])("confirmar que lança e depois acha o extrato confirmado segue para a nova conciliação após %s", async (_nome, tipo) => {
    const user = userEvent.setup();
    if (tipo === "erro") acoes.confirmar.mockRejectedValue(new Error("rede"));
    else acoes.confirmar.mockResolvedValue({ ok: false, status: 409, erro: "A importação já foi confirmada." });
    render(<Revisao inicial={INICIAL} />);

    await user.click(confirmar());

    await waitFor(() => expect(acoes.recuperar).toHaveBeenCalledWith(INICIAL.id));
    expect(acoes.push).toHaveBeenCalledWith("/conciliacoes/nova?sistema=e1");
  });

  it.each([
    { origem: "rede", recuperacao: "resposta", erro: SEM_SERVIDOR },
    { origem: "409", recuperacao: "resposta", erro: "A importação já foi confirmada." },
    { origem: "rede", recuperacao: "rede", erro: SEM_SERVIDOR },
    { origem: "409", recuperacao: "rede", erro: "A importação já foi confirmada." },
  ])("preserva o erro de $origem se a recuperação por $recuperacao não acha o extrato", async ({ origem, recuperacao, erro }) => {
    if (origem === "rede") acoes.confirmar.mockRejectedValue(new Error("rede"));
    else acoes.confirmar.mockResolvedValue({ ok: false, status: 409, erro });
    if (recuperacao === "rede") acoes.recuperar.mockRejectedValue(new Error("rede na recuperação"));
    else acoes.recuperar.mockResolvedValue({ ok: false, status: 409, erro: "Confirme a importação antes de conciliar." });
    const user = userEvent.setup();
    render(<Revisao inicial={INICIAL} />);

    await user.click(confirmar());

    expect(await screen.findByRole("alert")).toHaveTextContent(erro);
    expect(acoes.recuperar).toHaveBeenCalledExactlyOnceWith(INICIAL.id);
    expect(acoes.push).not.toHaveBeenCalled();
    expect(confirmar()).toBeEnabled();
  });

  it("sessão expirada na recuperação vai ao login", async () => {
    acoes.confirmar.mockRejectedValue(new Error("rede"));
    acoes.recuperar.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou." });
    const user = userEvent.setup();
    render(<Revisao inicial={INICIAL} />);

    await user.click(confirmar());

    expect(acoes.push).toHaveBeenCalledExactlyOnceWith("/login");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("impede confirmar uma linha nova não salva e libera ao cancelar", async () => {
    const user = userEvent.setup();
    render(<Revisao inicial={INICIAL} />);

    await user.click(screen.getByRole("button", { name: "Acrescentar linha" }));
    await user.type(screen.getByRole("textbox", { name: "Valor (nova linha)" }), "50");
    expect(confirmar()).toBeDisabled();
    await user.click(confirmar());
    expect(acoes.confirmar).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(confirmar()).toBeEnabled();
    expect(acoes.acrescentar).not.toHaveBeenCalled();
  });

  it("mantém a confirmação bloqueada se o salvamento da correção falha", async () => {
    const user = userEvent.setup();
    acoes.corrigir.mockResolvedValue({ ok: false, erro: "O valor precisa ser um número." });
    render(<Revisao inicial={INICIAL} />);

    await user.click(screen.getByRole("button", { name: "Corrigir linha 1" }));
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("O valor precisa ser um número.");
    expect(confirmar()).toBeDisabled();
  });

  it("não deixa cancelar a correção enquanto ela está sendo salva", async () => {
    // cancelar no meio só esconderia a correção, que o backend grava mesmo assim
    const user = userEvent.setup();
    let terminar!: (resultado: unknown) => void;
    acoes.corrigir.mockReturnValue(new Promise((resolve) => (terminar = resolve)));
    render(<Revisao inicial={INICIAL} />);

    await user.click(screen.getByRole("button", { name: "Corrigir linha 1" }));
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();

    terminar({ ok: true, dados: { linha: { ...LINHA, valor: "150" }, resumo: INICIAL.resumo } });
    expect(await screen.findByText(/R\$\s*150,00/)).toBeVisible();
  });

  it("pede confirmação na própria linha antes de remover, e Manter desiste", async () => {
    const user = userEvent.setup();
    render(<Revisao inicial={INICIAL} />);

    await user.click(screen.getByRole("button", { name: "Remover linha 1" }));
    expect(acoes.remover).not.toHaveBeenCalled();
    // o ícone saiu da tela: o foco vai para o que não apaga nada, então Enter duas vezes não remove
    expect(screen.getByRole("button", { name: "Manter linha 1" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Manter linha 1" }));
    expect(acoes.remover).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Remover linha 1" })).toBeInTheDocument();
    expect(screen.getByText("Recebimento inicial")).toBeVisible();
  });

  it("relê entradas, saídas e período completos depois de excluir uma linha", async () => {
    const user = userEvent.setup();
    render(<Revisao inicial={INICIAL} />);

    await removerLinha1(user);
    expect(acoes.remover).toHaveBeenCalledWith(INICIAL.id, LINHA.id);
    expect(acoes.carregar).toHaveBeenCalledWith(INICIAL.id);
    expect(screen.queryByText("Recebimento inicial")).not.toBeInTheDocument();
    expect(resumo().getByText(/R\$\s*100,00/)).toBeVisible();
    expect(resumo().getByText("15/10/2026 a 15/10/2026")).toBeVisible();
    expect(confirmar()).toHaveAccessibleName("Confirmar 1 lançamento");
  });

  it("usa o resumo global quando há mais linhas do que as carregadas", async () => {
    // A página carregada é uma amostra: os totais vêm do servidor, não da soma dessas linhas.
    const itens = [
      { ...LINHA, valor: "-1" },
      { ...LINHA, id: "linha-2", numero: 2, data: "2026-10-02", valor: "-1" },
    ];
    const inicial = { ...INICIAL, total: 1002, itens, resumo: { ...INICIAL.resumo, quantidade: 1002, totalEntradas: "9000", totalSaidas: "4500" } };
    acoes.carregar.mockResolvedValue({ ok: true, dados: { ...inicial, total: 1001, itens: itens.slice(1), resumo: { ...inicial.resumo, quantidade: 1001, totalEntradas: "9000", totalSaidas: "4499", periodoInicio: "2026-10-02" } } });
    render(<Revisao inicial={inicial} />);

    fireEvent.click(screen.getByLabelText("Remover linha 1", { exact: true }));
    fireEvent.click(screen.getByLabelText("Remover de vez a linha 1"));
    expect(await resumo().findByText(/R\$\s*4\.499,00/)).toBeVisible();
    expect(resumo().getByText(/R\$\s*9\.000,00/)).toBeVisible();
    expect(resumo().getByText("02/10/2026 a 15/10/2026")).toBeVisible();
    expect(confirmar()).toHaveAccessibleName("Confirmar 1001 lançamentos");
  });

  it("mantém linha e resumo se a exclusão falha", async () => {
    const user = userEvent.setup();
    acoes.remover.mockResolvedValue({ ok: false, erro: "Não foi possível remover." });
    render(<Revisao inicial={INICIAL} />);

    await removerLinha1(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível remover.");
    expect(screen.getByText("Recebimento inicial")).toBeVisible();
    expect(resumo().getByText(/R\$\s*300,00/)).toBeVisible();
    expect(acoes.carregar).not.toHaveBeenCalled();
    expect(confirmar()).toBeEnabled();
  });

  it.each(["resposta", "rede"])("bloqueia confirmação e permite recuperar só o resumo após falha de %s na releitura", async (falha) => {
    const user = userEvent.setup();
    if (falha === "resposta") acoes.carregar.mockResolvedValueOnce({ ok: false, erro: "Servidor indisponível." });
    else acoes.carregar.mockRejectedValueOnce(new Error("Failed to fetch"));
    render(<Revisao inicial={INICIAL} />);

    await removerLinha1(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("A linha foi removida, mas não foi possível atualizar o resumo.");
    expect(screen.queryByText("Recebimento inicial")).not.toBeInTheDocument();
    expect(confirmar()).toBeDisabled();
    expect(resumo().queryByText(/R\$\s*300,00/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Atualizar resumo" }));
    expect(confirmar()).toBeEnabled();
    expect(resumo().getByText(/R\$\s*100,00/)).toBeVisible();
    expect(acoes.carregar).toHaveBeenCalledTimes(2);
    expect(acoes.remover).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("Revisao da nova versão", () => {
  const contexto = { banco: "banco-original", sistemaAnterior: "sistema-antigo", arquivoBanco: "banco.ofx" };

  beforeEach(() => vi.resetAllMocks());

  it("só concilia após confirmar e abre a rodada exata", async () => {
    acoes.concluir.mockResolvedValue({ ok: true, dados: { extratoId: "sistema-novo" } });
    render(<Revisao inicial={INICIAL} contexto={contexto} />);
    expect(screen.getByText(/mesmo extrato do banco \(banco\.ofx\)/)).toBeVisible();
    expect(acoes.concluir).not.toHaveBeenCalled();

    const botao = confirmar();
    fireEvent.click(botao);
    fireEvent.click(botao);

    await waitFor(() => expect(acoes.replace).toHaveBeenCalledWith("/conciliacoes/banco-original?sistema=sistema-novo"));
    expect(acoes.concluir).toHaveBeenCalledExactlyOnceWith(contexto, INICIAL.id);
    expect(acoes.confirmar).not.toHaveBeenCalled();
  });

  it("descarta o rascunho e volta à rodada de origem", async () => {
    const user = userEvent.setup();
    acoes.descartar.mockResolvedValue({ ok: true, dados: null });
    render(<Revisao inicial={INICIAL} contexto={contexto} />);
    await user.click(screen.getByRole("button", { name: "Descartar importação" }));
    await user.click(screen.getByRole("button", { name: "Descartar de vez" }));

    expect(acoes.descartar).toHaveBeenCalledWith(INICIAL.id);
    expect(acoes.concluir).not.toHaveBeenCalled();
    expect(acoes.push).toHaveBeenCalledWith("/conciliacoes/banco-original?sistema=sistema-antigo");
  });

  it("mantém o rascunho se não conseguiu confirmar", async () => {
    const user = userEvent.setup();
    acoes.concluir.mockResolvedValue({ ok: false, status: 503, erro: "Falha ao confirmar." });
    render(<Revisao inicial={INICIAL} contexto={contexto} />);
    await user.click(confirmar());
    expect(await screen.findByText("Falha ao confirmar.")).toBeVisible();
    expect(confirmar()).toBeEnabled();
    expect(screen.queryByText("Extrato do sistema confirmado")).not.toBeInTheDocument();
  });

  it("oferece retomada quando a conciliação falha depois de confirmar", async () => {
    const user = userEvent.setup();
    acoes.concluir.mockResolvedValueOnce({ ok: false, status: 503, erro: "Tente novamente.", confirmada: true })
      .mockResolvedValueOnce({ ok: true, dados: { extratoId: "sistema-novo" } });
    render(<Revisao inicial={INICIAL} contexto={contexto} />);
    await user.click(confirmar());
    expect(await screen.findByText("Tente novamente.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Tentar conciliar novamente" }));

    expect(acoes.concluir).toHaveBeenNthCalledWith(2, contexto, INICIAL.id, true);
    expect(acoes.replace).toHaveBeenCalledWith("/conciliacoes/banco-original?sistema=sistema-novo");
  });
});
