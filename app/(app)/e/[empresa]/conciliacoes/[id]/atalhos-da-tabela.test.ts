import { describe, expect, it } from "vitest";
import { camadaModalAberta, chaveDaLinhaFocada, focoEmCampo, focarDescricaoDaLinha, passoDoAtalho } from "./atalhos-da-tabela";

/** A tecla com o foco num botão da tabela, a não ser que o teste diga outro lugar. */
function tecla(parcial: Partial<KeyboardEvent> & { key: string }): KeyboardEvent {
  return {
    defaultPrevented: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    target: naTabela("button"),
    ...parcial,
  } as KeyboardEvent;
}

function naTabela(elemento: string): HTMLElement {
  const celula = document.createElement("table").insertRow().insertCell();
  return celula.appendChild(document.createElement(elemento));
}

describe("atalhos da tabela de comparação", () => {
  it("reconhece campo de texto, e deixa o botão de fora", () => {
    const campo = document.createElement("textarea");
    const botao = document.createElement("button");
    expect(focoEmCampo(campo)).toBe(true);
    expect(focoEmCampo(botao)).toBe(false);
    expect(focoEmCampo(document.body)).toBe(false);
  });

  it("setas e J/K andam; o Enter é do próprio botão", () => {
    expect(passoDoAtalho(tecla({ key: "ArrowDown" }))).toBe(1);
    expect(passoDoAtalho(tecla({ key: "j" }))).toBe(1);
    expect(passoDoAtalho(tecla({ key: "ArrowUp" }))).toBe(-1);
    expect(passoDoAtalho(tecla({ key: "k" }))).toBe(-1);
    expect(passoDoAtalho(tecla({ key: "Enter" }))).toBeNull();
  });

  it("fora da tabela, a tecla é da página (WCAG 2.1.4)", () => {
    for (const target of [document.body, document.createElement("button"), window]) {
      for (const key of ["j", "K", "ArrowDown", "Enter"]) expect(passoDoAtalho(tecla({ key, target }))).toBeNull();
    }
  });

  it("não dispara num campo da tabela, com modificador, nem com janela aberta", () => {
    expect(passoDoAtalho(tecla({ key: "j", target: naTabela("input") }))).toBeNull();
    expect(passoDoAtalho(tecla({ key: "ArrowDown", ctrlKey: true }))).toBeNull();

    const dialogo = document.createElement("dialog");
    dialogo.setAttribute("open", "");
    document.body.append(dialogo);
    expect(camadaModalAberta()).toBe(true);
    expect(passoDoAtalho(tecla({ key: "j" }))).toBeNull();
    dialogo.remove();

    const painel = document.createElement("aside");
    painel.className = "painel-lateral";
    document.body.append(painel);
    expect(passoDoAtalho(tecla({ key: "j" }))).toBeNull();
    painel.remove();
  });

  it("acha a linha em foco e leva o foco à descrição", () => {
    document.body.innerHTML = `
      <table><tbody>
        <tr data-chave-linha="a"><td><button type="button" class="celula-abrir">Alfa</button></td></tr>
        <tr data-chave-linha="b"><td><button type="button" class="celula-abrir">Beta</button></td></tr>
      </tbody></table>`;
    const alfa = document.querySelector<HTMLButtonElement>(".celula-abrir")!;
    alfa.focus();
    expect(chaveDaLinhaFocada()).toBe("a");
    expect(focarDescricaoDaLinha("b")).toBe(true);
    expect(document.activeElement).toHaveTextContent("Beta");
    document.body.innerHTML = "";
  });
});
