import { expect, it } from "vitest";
import { render } from "@testing-library/react";
import { naEmpresa, perguntaAoSair } from "@/tests/aviso-ao-sair";
import { useAvisoAoSair } from "./aviso-ao-sair";

function Campo({ porSalvar }: { porSalvar: boolean }) {
  useAvisoAoSair(porSalvar);
  return null;
}

it("pergunta só enquanto há algo por salvar", () => {
  const { rerender, unmount } = render(naEmpresa(<Campo porSalvar={false} />));
  expect(perguntaAoSair()).toBe(false);
  rerender(naEmpresa(<Campo porSalvar />));
  expect(perguntaAoSair()).toBe(true);
  rerender(naEmpresa(<Campo porSalvar={false} />));
  expect(perguntaAoSair()).toBe(false);
  rerender(naEmpresa(<Campo porSalvar />));
  unmount();
  expect(perguntaAoSair()).toBe(false);
});

it("fora de uma empresa não pergunta: a demonstração da landing usa os mesmos campos", () => {
  render(<Campo porSalvar />);
  expect(perguntaAoSair()).toBe(false);
});
