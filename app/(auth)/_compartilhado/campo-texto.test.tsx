import { useState } from "react";
import { act, screen } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { CampoTexto } from "./campo-texto";

let raiz: Root | undefined;
let pagina: HTMLElement | undefined;
afterEach(() => {
  act(() => raiz?.unmount());
  pagina?.remove();
});

function Acesso() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  return (
    <>
      <CampoTexto id="email" rotulo="E-mail" valor={email} onValor={setEmail} />
      <CampoTexto id="senha" rotulo="Senha" tipo="password" valor={senha} onValor={setSenha} />
      <output>{`${email}|${senha}`}</output>
    </>
  );
}

it("guarda o que foi escrito ou preenchido pelo navegador antes da hidratação", async () => {
  pagina = document.body.appendChild(document.createElement("div"));
  pagina.innerHTML = renderToString(<Acesso />);
  const email = screen.getByLabelText<HTMLInputElement>("E-mail");
  email.value = "financeiro@telhacerta.com.br";

  await act(async () => {
    raiz = hydrateRoot(pagina!, <Acesso />);
  });
  await userEvent.type(screen.getByLabelText("Senha"), "abc");

  expect(email).toHaveValue("financeiro@telhacerta.com.br");
  expect(screen.getByRole("status")).toHaveTextContent("financeiro@telhacerta.com.br|abc");
});
