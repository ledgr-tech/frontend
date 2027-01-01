import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import type { Promocao } from "../promocao";
import { PainelDePromocoes } from "./painel";

const { criarPromocao, encerrarPromocao, reler } = vi.hoisted(() => ({
  criarPromocao: vi.fn(), encerrarPromocao: vi.fn(), reler: vi.fn(),
}));
vi.mock("../acoes", () => ({ criarPromocao, encerrarPromocao }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: reler }) }));

const PROMOCAO: Promocao = {
  id: "p1", nome: "Volta às aulas", plano: "padrao", situacao: "vigente", codigo: "VOLTA20", desconto: "20%",
  operador: "Ana", criada_em: "2026-12-01T12:00:00Z", fim: "2027-02-01T02:59:59Z", encerrada_por: null,
  encerrada_em: null, exibir_nos_precos: true, resgates: 3, max_resgates: 50,
};

function abrir(itens: Promocao[] = [PROMOCAO]) {
  render(<PainelDePromocoes itens={itens} hoje="2026-12-10" limite="2027-12-10" />);
  return userEvent.setup();
}

beforeEach(() => vi.resetAllMocks());

describe("PainelDePromocoes", () => {
  it("mostra a promoção com o dia em São Paulo, os resgates e quem encerrou", () => {
    abrir([PROMOCAO, { ...PROMOCAO, id: "p2", nome: "Antiga", situacao: "encerrada", resgates: null, max_resgates: null, encerrada_por: "Bia", encerrada_em: "2026-12-05T12:00:00Z" }]);
    const [vigente, encerrada] = screen.getAllByRole("article");
    expect(vigente).toHaveTextContent("Validade até 31/01/2027");
    expect(vigente).toHaveTextContent("Resgates 3 de 50");
    expect(encerrada).toHaveTextContent("Resgates indisponíveis");
    expect(encerrada).toHaveTextContent("Encerrada por Bia");
    expect(within(encerrada).queryByRole("button", { name: "Encerrar promoção" })).not.toBeInTheDocument();
  });

  it("cria com os dados do formulário, pede os meses só quando o desconto se repete, e diz o código", async () => {
    criarPromocao.mockResolvedValue({ ok: true, dados: { ...PROMOCAO, codigo: "NOVA10" } });
    const user = abrir([]);
    expect(screen.getByText("Nenhuma promoção nesta página.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Nova promoção" }));
    await user.type(screen.getByLabelText("Nome interno"), "Nova");
    await user.type(screen.getByLabelText("Desconto"), "10");
    await user.type(screen.getByLabelText("Último dia para usar (São Paulo)"), "2027-01-31");
    expect(screen.queryByLabelText("Meses de desconto")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Duração do desconto"), "repeating");
    await user.type(screen.getByLabelText("Meses de desconto"), "3");
    await user.click(screen.getByRole("button", { name: "Criar promoção" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Promoção criada. Código NOVA10.");
    expect(Object.fromEntries(criarPromocao.mock.calls[0][0])).toMatchObject({
      nome: "Nova", desconto: "10", duracao: "repeating", meses: "3", fim: "2027-01-31",
    });
    expect(reler).toHaveBeenCalledOnce();
    expect(screen.queryByRole("heading", { name: "Nova promoção" })).not.toBeInTheDocument();
  });

  it("a recusa fica no formulário, com o que foi preenchido", async () => {
    criarPromocao.mockResolvedValue({ ok: false, status: 409, erro: "Esse código já está em uso. Escolha outro." });
    const user = abrir();
    await user.click(screen.getByRole("button", { name: "Nova promoção" }));
    await user.type(screen.getByLabelText("Nome interno"), "Nova");
    await user.type(screen.getByLabelText("Desconto"), "10");
    await user.type(screen.getByLabelText("Último dia para usar (São Paulo)"), "2027-01-31");
    await user.click(screen.getByRole("button", { name: "Criar promoção" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Esse código já está em uso.");
    expect(screen.getByLabelText("Nome interno")).toHaveValue("Nova");
    expect(reler).not.toHaveBeenCalled();
  });

  it("encerra só depois de confirmar, e diz quando o servidor não respondeu", async () => {
    encerrarPromocao.mockRejectedValueOnce(new Error("rede")).mockResolvedValueOnce({ ok: true, dados: PROMOCAO });
    const user = abrir();
    await user.click(screen.getByRole("button", { name: "Encerrar promoção" }));
    expect(screen.getByText("Encerrar VOLTA20? Quem já assinou mantém o desconto.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(encerrarPromocao).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Encerrar promoção" }));
    await user.click(screen.getByRole("button", { name: "Confirmar encerramento" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(SEM_SERVIDOR);
    expect(reler).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Confirmar encerramento" }));
    expect(await screen.findByRole("status")).toHaveTextContent("O código VOLTA20 não aceita novas adesões.");
    expect(encerrarPromocao).toHaveBeenLastCalledWith("p1");
    expect(reler).toHaveBeenCalledOnce();
  });
});
