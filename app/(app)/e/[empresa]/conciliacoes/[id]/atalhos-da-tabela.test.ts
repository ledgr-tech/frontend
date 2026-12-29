import { describe, expect, it } from "vitest";
import { camadaModalAberta, chaveDaLinhaFocada, focoEmCampo, focarDescricaoDaLinha, passoDoAtalho } from "./atalhos-da-tabela";

function tecla(parcial: Partial<KeyboardEvent> & { key: string }): KeyboardEvent {
  return {
    defaultPrevented: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    target: document.body,
    ...parcial,
  } as KeyboardEvent;
}

describe("atalhos da tabela de comparação", () => {
  it("reconhece campo de texto, e deixa o botão de fora", () => {
    const campo = document.createElement("textarea");
    const botao = document.createElement("button");
    expect(focoEmCampo(campo)).toBe(true);
    expect(focoEmCampo(botao)).toBe(false);
    expect(focoEmCampo(document.body)).toBe(false);
  });

  it("setas e J/K andam; Enter abre só fora de botão", () => {
    expect(passoDoAtalho(tecla({ key: "ArrowDown" }))).toBe(1);
    expect(passoDoAtalho(tecla({ key: "j" }))).toBe(1);
    expect(passoDoAtalho(tecla({ key: "ArrowUp" }))).toBe(-1);
    expect(passoDoAtalho(tecla({ key: "k" }))).toBe(-1);
    expect(passoDoAtalho(tecla({ key: "Enter" }))).toBe("abrir");
    const botao = document.createElement("button");
    expect(passoDoAtalho(tecla({ key: "Enter", target: botao }))).toBeNull();
  });

  it("não dispara no campo de busca, com modificador, nem com janela aberta", () => {
    const busca = document.createElement("input");
    expect(passoDoAtalho(tecla({ key: "j", target: busca }))).toBeNull();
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
    expect(passoDoAtalho(tecla({ key: "Enter" }))).toBeNull();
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
