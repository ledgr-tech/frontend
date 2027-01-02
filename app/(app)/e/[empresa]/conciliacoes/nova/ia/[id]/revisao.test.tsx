import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Revisao } from "./revisao";
import type { Rascunho } from "../acoes";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { saltosDeTitulo } from "@/tests/titulos";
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
  pagina: 1,
  porPagina: 1000,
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
  it("os títulos descem a partir do h1, que é da página (#734)", () => {
    render(<Revisao inicial={INICIAL} />);
    expect(saltosDeTitulo(document.body, 1)).toEqual([]);
  });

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
    expect(screen.getByLabelText("Valor (nova linha)")).toHaveValue("999");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.click(screen.getByRole("button", { name: "Corrigir linha 2" }));
    expect(screen.getByLabelText("Valor (linha 2)")).toHaveValue("100");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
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

    expect(acoes.carregar).toHaveBeenCalledWith(INICIAL.id, 1);
    expect(confirmar()).toHaveAccessibleName("Confirmar 1 lançamento");
    expect(resumo().getByText(/Saldo final do arquivo:/)).toHaveTextContent(/R\$\s*1\.234,56 em 15\/10\/2026/);
    expect(resumo().getByText(/R\$\s*100,00/)).toBeVisible();
  });

  it("a edição abre com o foco no primeiro campo e o valor com vírgula, e Cancelar devolve o foco", async () => {
    const user = userEvent.setup();
    render(<Revisao inicial={{ ...INICIAL, itens: [{ ...LINHA, valor: "-1234.56" }, INICIAL.itens[1]] }} />);

    await user.click(screen.getByRole("button", { name: "Corrigir linha 1" }));
    expect(screen.getByLabelText("Data (linha 1)")).toHaveFocus();
    expect(screen.getByLabelText("Valor (linha 1)")).toHaveValue("-1234,56");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("button", { name: "Corrigir linha 1" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Acrescentar linha" }));
    expect(screen.getByLabelText("Data (nova linha)")).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("button", { name: "Acrescentar linha" })).toHaveFocus();
  });

  it("salvar, remover e descartar não perdem o foco", async () => {
    const user = userEvent.setup();
    acoes.corrigir.mockResolvedValue({ ok: true, dados: { linha: LINHA, resumo: INICIAL.resumo } });
    acoes.remover.mockResolvedValue({ ok: true, dados: null });
    acoes.carregar.mockResolvedValue({ ok: true, dados: ATUALIZADO });
    render(<Revisao inicial={INICIAL} />);

    await user.click(screen.getByRole("button", { name: "Corrigir linha 1" }));
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Corrigir linha 1" })).toHaveFocus());

    await user.click(screen.getByRole("button", { name: "Remover linha 1" }));
    await user.click(screen.getByRole("button", { name: "Manter linha 1" }));
    expect(screen.getByRole("button", { name: "Remover linha 1" })).toHaveFocus();

    await removerLinha1(user);
    await waitFor(() => expect(screen.getByRole("button", { name: "Remover linha 2" })).toHaveFocus());

    await user.click(screen.getByRole("button", { name: "Descartar importação" }));
    expect(screen.getByRole("button", { name: "Voltar" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Descartar importação" })).toHaveFocus();
    expect(acoes.descartar).not.toHaveBeenCalled();
  });

  it("corrigir uma linha fecha a pergunta do descarte, e Cancelar devolve o foco à linha", async () => {
    const user = userEvent.setup();
    render(<Revisao inicial={INICIAL} />);
    await user.click(screen.getByRole("button", { name: "Descartar importação" }));
    await user.click(screen.getByRole("button", { name: "Corrigir linha 1" }));
    expect(screen.queryByRole("button", { name: "Descartar de vez" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("button", { name: "Corrigir linha 1" })).toHaveFocus();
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
    expect(screen.getByLabelText("Valor (linha 1)")).toBeDisabled();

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
    expect(acoes.carregar).toHaveBeenCalledWith(INICIAL.id, 1);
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
    expect(confirmar()).toHaveAccessibleName("Confirmar 1.001 lançamentos");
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
    // os botões das linhas seguem desligados: o foco espera no único que resolve
    await waitFor(() => expect(screen.getByRole("button", { name: "Atualizar resumo" })).toHaveFocus());
    expect(screen.queryByText("Recebimento inicial")).not.toBeInTheDocument();
    expect(confirmar()).toBeDisabled();
    expect(resumo().queryByText(/R\$\s*300,00/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Atualizar resumo" }));
    expect(confirmar()).toBeEnabled();
    expect(screen.getByRole("button", { name: "Remover linha 2" })).toHaveFocus();
    expect(resumo().getByText(/R\$\s*100,00/)).toBeVisible();
    expect(acoes.carregar).toHaveBeenCalledTimes(2);
    expect(acoes.remover).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("Revisao em páginas (#730)", () => {
  /** Um rascunho de verdade atrás das actions: página, numeração e resumo saem das mesmas linhas, como no backend. */
  function rascunhoCom(quantas: number, porPagina: number) {
    let linhas = Array.from({ length: quantas }, (_, i) => ({ id: `l-${i + 1}`, data: "2026-10-01", descricao: `Lançamento ${i + 1}`, valor: "1.00" }));
    const resumo = () => ({ ...INICIAL.resumo, quantidade: linhas.length, totalEntradas: `${linhas.length}.00` });
    const linha = (i: number) => ({ ...linhas[i], numero: i + 1 });
    const pagina = (pedida: number): Rascunho => {
      const servida = Math.max(1, Math.min(pedida, Math.ceil(linhas.length / porPagina)));
      const inicio = (servida - 1) * porPagina;
      return {
        id: INICIAL.id, pagina: servida, porPagina, total: linhas.length, resumo: resumo(),
        itens: linhas.slice(inicio, inicio + porPagina).map((_, i) => linha(inicio + i)),
      };
    };
    acoes.carregar.mockImplementation(async (_id: string, pedida = 1) => ({ ok: true, dados: pagina(pedida) }));
    acoes.corrigir.mockImplementation(async (_id: string, linhaId: string, campos: object) => {
      linhas = linhas.map((l) => (l.id === linhaId ? { ...l, ...campos } : l));
      return { ok: true, dados: { linha: linha(linhas.findIndex((l) => l.id === linhaId)), resumo: resumo() } };
    });
    acoes.remover.mockImplementation(async (_id: string, linhaId: string) => {
      linhas = linhas.filter((l) => l.id !== linhaId);
      return { ok: true, dados: null };
    });
    acoes.acrescentar.mockImplementation(async (_id: string, campos: { data: string; valor: string; descricao: string }) => {
      linhas = [...linhas, { id: "nova", ...campos }];
      return { ok: true, dados: { linha: linha(linhas.length - 1), resumo: resumo() } };
    });
    return pagina(1);
  }

  const paginas = () => within(screen.getByRole("navigation", { name: "Páginas do rascunho" }));
  const irPara = (nome: "Anterior" | "Próxima") => fireEvent.click(paginas().getByRole("button", { name: nome }));
  const linhasNaTela = () => within(screen.getByRole("table", { name: "Linhas importadas" })).getAllByRole("row").length - 1;
  /** Desligado com aria-disabled: o disabled de verdade tiraria o foco do botão no navegador. */
  function esperaDesligado(botao: HTMLElement) {
    expect(botao).toHaveAttribute("aria-disabled", "true");
    expect(botao).toBeEnabled();
  }

  beforeEach(() => {
    vi.resetAllMocks();
    acoes.confirmar.mockResolvedValue({ ok: true, dados: { extratoId: "extrato-1" } });
  });

  it("num rascunho de 1.250 linhas, a 1.250ª pode ser vista e corrigida, e a confirmação vale para todas", async () => {
    render(<Revisao inicial={rascunhoCom(1250, 1000)} />);
    expect(paginas().getByText("Linhas 1 a 1.000 de 1.250")).toBeVisible();
    expect(linhasNaTela()).toBe(1000);
    expect(screen.queryByText(/entram junto na confirmação/)).not.toBeInTheDocument();

    irPara("Próxima");

    expect(await paginas().findByText("Linhas 1.001 a 1.250 de 1.250")).toBeVisible();
    expect(acoes.carregar).toHaveBeenCalledExactlyOnceWith(INICIAL.id, 2);
    expect(linhasNaTela()).toBe(250);
    expect(screen.queryByText("Lançamento 1000")).not.toBeInTheDocument();
    esperaDesligado(paginas().getByRole("button", { name: "Próxima" }));

    fireEvent.click(screen.getByLabelText("Corrigir linha 1250"));
    fireEvent.change(screen.getByLabelText("Descrição (linha 1250)"), { target: { value: "Corrigida no fim" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText("Corrigida no fim")).toBeVisible();
    expect(acoes.corrigir).toHaveBeenCalledWith(INICIAL.id, "l-1250", expect.objectContaining({ descricao: "Corrigida no fim" }));
    // continua na página da linha corrigida, e o botão conta o rascunho inteiro
    expect(paginas().getByText("Linhas 1.001 a 1.250 de 1.250")).toBeVisible();
    expect(confirmar()).toHaveAccessibleName("Confirmar 1.250 lançamentos");
  });

  it("enquanto a página não chega, diz que está carregando, e o segundo clique não pede outra", async () => {
    const inicial = rascunhoCom(7, 3);
    render(<Revisao inicial={inicial} />);
    const servir = acoes.carregar.getMockImplementation()!;
    let chegar!: () => void;
    acoes.carregar.mockImplementationOnce((id: string, pedida: number) => new Promise((resolve) => { chegar = () => resolve(servir(id, pedida)); }));

    irPara("Próxima");
    expect(await paginas().findByText("Carregando…")).toBeVisible();
    expect(screen.getByText("Lançamento 1")).toBeVisible();
    irPara("Próxima");
    await act(async () => chegar());

    expect(paginas().getByText("Linhas 4 a 6 de 7")).toBeVisible();
    expect(acoes.carregar).toHaveBeenCalledOnce();
  });

  it("com uma página só, não mostra a paginação", () => {
    render(<Revisao inicial={rascunhoCom(3, 3)} />);
    expect(screen.queryByRole("navigation", { name: "Páginas do rascunho" })).not.toBeInTheDocument();
  });

  it.each([
    ["uma correção", "Corrigir linha 1", "Descrição (linha 1)"],
    ["uma linha nova", "Acrescentar linha", "Descrição (nova linha)"],
  ])("com %s aberta, não troca de página e diz por quê", async (_nome, abrir, campo) => {
    const user = userEvent.setup();
    render(<Revisao inicial={rascunhoCom(5, 3)} />);
    await user.click(screen.getByRole("button", { name: abrir }));
    await user.type(screen.getByLabelText(campo), " pela metade");
    const outraLinha = screen.getByRole("button", { name: "Corrigir linha 2" });
    expect(outraLinha).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remover linha 2" })).toBeDisabled();

    const proxima = paginas().getByRole("button", { name: "Próxima" });
    esperaDesligado(proxima);
    expect(proxima).toHaveAccessibleDescription("Salve ou cancele a edição da linha antes de trocar de página.");
    await user.click(proxima);
    expect(acoes.carregar).not.toHaveBeenCalled();
    expect((screen.getByLabelText(campo) as HTMLInputElement).value).toContain("pela metade");

    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(proxima).not.toHaveAttribute("aria-disabled");
    expect(outraLinha).toBeEnabled();
  });

  it("na última página o foco continua no botão, e o clique nele não pede página que não existe", async () => {
    const user = userEvent.setup();
    render(<Revisao inicial={rascunhoCom(5, 3)} />);
    const proxima = paginas().getByRole("button", { name: "Próxima" });
    esperaDesligado(paginas().getByRole("button", { name: "Anterior" }));
    await user.click(proxima);
    await screen.findByText("Lançamento 5");

    expect(proxima).toHaveFocus();
    esperaDesligado(proxima);
    await user.keyboard("{Enter}");
    expect(acoes.carregar).toHaveBeenCalledOnce();
  });

  it("com uma remoção em andamento, os botões das páginas mostram que esperam", async () => {
    render(<Revisao inicial={rascunhoCom(5, 3)} />);
    const remover = acoes.remover.getMockImplementation()!;
    let terminar!: () => void;
    acoes.remover.mockImplementationOnce((id: string, linha: string) => new Promise((resolve) => { terminar = () => resolve(remover(id, linha)); }));
    fireEvent.click(screen.getByLabelText("Remover linha 1"));
    fireEvent.click(screen.getByLabelText("Remover de vez a linha 1"));

    const proxima = paginas().getByRole("button", { name: "Próxima" });
    esperaDesligado(proxima);
    await act(async () => terminar());

    expect(await paginas().findByText("Linhas 1 a 3 de 4")).toBeVisible();
    expect(proxima).not.toHaveAttribute("aria-disabled");
  });

  it("se outra aba encurtou o rascunho para uma página, ainda dá para voltar à primeira", async () => {
    render(<Revisao inicial={rascunhoCom(5, 3)} />);
    irPara("Próxima");
    await screen.findByText("Lançamento 5");
    acoes.corrigir.mockResolvedValueOnce({ ok: true, dados: { linha: { ...LINHA, id: "l-5", numero: 2 }, resumo: { ...INICIAL.resumo, quantidade: 2 } } });
    fireEvent.click(screen.getByLabelText("Corrigir linha 5"));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(confirmar()).toHaveAccessibleName("Confirmar 2 lançamentos"));

    irPara("Anterior");
    expect(await screen.findByText("Lançamento 1")).toBeVisible();
  });

  it("acrescentar leva à página em que a linha entrou, que é a última", async () => {
    const user = userEvent.setup();
    render(<Revisao inicial={rascunhoCom(6, 3)} />);
    await user.click(screen.getByRole("button", { name: "Acrescentar linha" }));
    fireEvent.change(screen.getByLabelText("Data (nova linha)"), { target: { value: "2026-10-31" } });
    await user.type(screen.getByLabelText("Descrição (nova linha)"), "Tarifa esquecida");
    await user.type(screen.getByLabelText("Valor (nova linha)"), "-9,90");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    // seis linhas em duas páginas cheias: a sétima abre a terceira
    expect(await screen.findByText("Tarifa esquecida")).toBeVisible();
    expect(paginas().getByText("Linhas 7 a 7 de 7")).toBeVisible();
    expect(acoes.acrescentar).toHaveBeenCalledOnce();
    expect(screen.queryByLabelText("Descrição (nova linha)")).not.toBeInTheDocument();
  });

  it("se a página da linha nova não abre, diz que ela entrou, para ninguém acrescentar de novo", async () => {
    const user = userEvent.setup();
    render(<Revisao inicial={rascunhoCom(6, 3)} />);
    acoes.carregar.mockResolvedValue({ ok: false, status: 503, erro: "Fora do ar." });
    await user.click(screen.getByRole("button", { name: "Acrescentar linha" }));
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("A linha foi acrescentada no fim do rascunho, mas não foi possível abrir a página dela.");
    expect(screen.queryByLabelText("Descrição (nova linha)")).not.toBeInTheDocument();
    expect(screen.getByText("Lançamento 1")).toBeVisible();
    expect(confirmar()).toHaveAccessibleName("Confirmar 7 lançamentos");
  });

  it("excluir no meio puxa a linha seguinte para a página, sem repetir nem pular nenhuma", async () => {
    render(<Revisao inicial={rascunhoCom(5, 3)} />);
    fireEvent.click(screen.getByLabelText("Remover linha 2"));
    fireEvent.click(screen.getByLabelText("Remover de vez a linha 2"));

    expect(await screen.findByText("Lançamento 4")).toBeVisible();
    expect(screen.queryByText("Lançamento 2")).not.toBeInTheDocument();
    expect(paginas().getByText("Linhas 1 a 3 de 4")).toBeVisible();

    irPara("Próxima");
    expect(await screen.findByText("Lançamento 5")).toBeVisible();
    expect(screen.queryByText("Lançamento 4")).not.toBeInTheDocument();
  });

  it("excluir a única linha da última página volta à anterior", async () => {
    render(<Revisao inicial={rascunhoCom(7, 3)} />);
    irPara("Próxima");
    await screen.findByText("Lançamento 4");
    irPara("Próxima");
    await screen.findByText("Lançamento 7");

    fireEvent.click(screen.getByLabelText("Remover linha 7"));
    fireEvent.click(screen.getByLabelText("Remover de vez a linha 7"));

    expect(await screen.findByText("Lançamento 6")).toBeVisible();
    expect(paginas().getByText("Linhas 4 a 6 de 6")).toBeVisible();
    esperaDesligado(paginas().getByRole("button", { name: "Próxima" }));
    expect(confirmar()).toHaveAccessibleName("Confirmar 6 lançamentos");
  });

  it("a página que não abre deixa a atual na tela, com o motivo, e dá para tentar de novo", async () => {
    render(<Revisao inicial={rascunhoCom(5, 3)} />);
    acoes.carregar.mockRejectedValueOnce(new Error("rede"));
    irPara("Próxima");

    expect(await screen.findByRole("alert")).toHaveTextContent(SEM_SERVIDOR);
    expect(screen.getByText("Lançamento 1")).toBeVisible();
    expect(paginas().getByText("Linhas 1 a 3 de 5")).toBeVisible();
    expect(confirmar()).toBeEnabled();

    irPara("Próxima");
    expect(await screen.findByText("Lançamento 5")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("a remoção que esperava confirmação não passa para outra página", async () => {
    render(<Revisao inicial={rascunhoCom(5, 3)} />);
    fireEvent.click(screen.getByLabelText("Remover linha 1"));
    irPara("Próxima");
    await screen.findByText("Lançamento 5");
    irPara("Anterior");

    expect(await screen.findByText("Lançamento 1")).toBeVisible();
    expect(screen.queryByLabelText("Remover de vez a linha 1")).not.toBeInTheDocument();
    expect(acoes.remover).not.toHaveBeenCalled();
  });

  it("com a conta inativa, ainda dá para ver todas as páginas", async () => {
    render(
      <ProvedorDaConta preferencias={null} contaInativa>
        <Revisao inicial={rascunhoCom(5, 3)} />
      </ProvedorDaConta>,
    );
    irPara("Próxima");
    expect(await screen.findByText("Lançamento 5")).toBeVisible();
    expect(screen.getByRole("button", { name: "Corrigir linha 5" })).toBeDisabled();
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
