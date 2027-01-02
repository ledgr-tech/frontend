import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";
import { EscolherEmpresas } from "./acessos";

vi.mock("../equipe/acoes", () => ({ listarAcessos: vi.fn(), alterarAcesso: vi.fn() }));

const empresas = Array.from({ length: 102 }, (_, i) => ({
  id: String(i), nome: "Loja " + i, razaoSocial: "Matriz " + i, cnpj: String(i).padStart(14, "0"),
}));

it("mantém a seleção e o prazo ao buscar no limite de 100 e exclui os acessos já ativos", async () => {
  const user = userEvent.setup();
  const mudar = vi.fn();
  const ids = empresas.slice(0, 100).map((empresa) => empresa.id);
  function lista(empresa_ids: string[]) {
    return (
      <ProvedorDaEmpresa ativa={empresas[0]} empresas={empresas}>
        <EscolherEmpresas valor={{ empresa_ids, prazo_dias: 7 }} mudar={mudar} ativas={["101"]} />
      </ProvedorDaEmpresa>
    );
  }
  const tela = render(lista(ids));
  const busca = screen.getByRole("searchbox");
  await user.type(busca, " MATRIZ 10 ");
  expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  const marcada = screen.getByRole("checkbox", { name: /Loja 10 ·/ });
  expect(marcada).toBeChecked();
  expect(screen.getByRole("checkbox", { name: /Loja 100 ·/ })).toBeDisabled();
  await user.click(marcada);
  const restantes = ids.filter((id) => id !== "10");
  expect(mudar).toHaveBeenCalledWith({ empresa_ids: restantes, prazo_dias: 7 });
  tela.rerender(lista(restantes));
  await user.click(screen.getByRole("checkbox", { name: /Loja 100 ·/ }));
  expect(mudar).toHaveBeenLastCalledWith({ empresa_ids: [...restantes, "100"], prazo_dias: 7 });
});
