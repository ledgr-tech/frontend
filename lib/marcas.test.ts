import { describe, expect, it } from "vitest";
import { marcaDoBanco, marcaDoSistema } from "./marcas";

describe("marcaDoBanco", () => {
  it.each([
    ["341", "Itaú"],
    ["237", "Bradesco"],
    ["001", "Banco do Brasil"],
    ["104", "Caixa Econômica Federal"],
    ["033", "Santander"],
    ["260", "Nubank"],
    ["077", "Banco Inter"],
    ["756", "Sicoob"],
    ["748", "Sicredi"],
    ["208", "BTG Pactual"],
  ])("%s é %s", (codigo, nome) => expect(marcaDoBanco(codigo)?.nome).toBe(nome));

  it.each([
    ["1", "Banco do Brasil"],
    ["33", "Santander"],
    ["0341", "Itaú"],
    ["0000000341", "Itaú"],
  ])("zeros a mais ou a menos não mudam o banco: %s é %s", (codigo, nome) => expect(marcaDoBanco(codigo)?.nome).toBe(nome));

  it("oito dígitos são um ISPB, outra numeração: 00000208 é o BRB, não o BTG", () => {
    expect(marcaDoBanco("00000208")).toBeNull();
    expect(marcaDoBanco("00000001")).toBeNull();
  });

  it.each(["999", "3410", "0", "000", "", "Itaú", "34 1", "constructor", null, undefined])("%s fica sem marca", (codigo) =>
    expect(marcaDoBanco(codigo)).toBeNull(),
  );
});

describe("marcaDoSistema", () => {
  it.each([
    ["Omie", "Omie"],
    ["  ERP OMIE ", "Omie"],
    ["omie.com.br", "Omie"],
    ["Bling!", "Bling"],
    ["Tiny ERP", "Tiny (Olist)"],
    ["Olist Tiny", "Tiny (Olist)"],
    ["Conta Azul", "Conta Azul"],
    ["ContaAzul Pro", "Conta Azul"],
    ["conta  azul", "Conta Azul"],
    ["TOTVS Protheus", "TOTVS"],
  ])("%s é %s", (texto, nome) => expect(marcaDoSistema(texto)?.nome).toBe(nome));

  it.each([
    "Planilha",
    "outro",
    "Homie",
    "Tinyurl",
    "Blingueiro",
    "conta corrente azul",
    "não uso Omie",
    "Sem sistema (era Bling)",
    "Omie e Bling",
    "",
    "   ",
    null,
    undefined,
  ])("%s fica sem marca", (texto) => expect(marcaDoSistema(texto)).toBeNull());
});
