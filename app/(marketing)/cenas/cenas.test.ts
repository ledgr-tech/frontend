import { describe, expect, it } from "vitest";
import * as cenas from "./index";

const telas = Object.entries(cenas).filter(([nome]) => nome !== "TEXTO_DA_JUSTIFICATIVA");

// as telas do mockup de "Por dentro" são gravadas do app (gravar.mjs --landing): se uma gravação nova perder
// uma marca, o roteiro (mockup-demo.tsx) não acha o alvo do cursor e a animação trava sem erro
describe("cenas do mockup", () => {
  it("cada tela tem o que o roteiro procura", () => {
    expect(cenas.novaVazia).toContain('data-mockup="banco"');
    expect(cenas.novaBanco).toContain('data-mockup="sistema"');
    expect(cenas.novaPronta).toContain('data-mockup="conciliar"');
    expect(cenas.comparando).toMatch(/Comparando banco e sistema/);
    expect(cenas.comparacao).toContain('data-mockup="linha"');
    // o valor do banco aceito: a linha, o botão do painel e a confirmação
    expect(cenas.comparacaoFoco).toContain('data-mockup="aceitar"');
    expect(cenas.aceitando).toContain('data-mockup="confirmar"');
    expect(cenas.valorAceito).toMatch(/Valor aceito \(2\)/);
    // a tarifa, que leva a justificativa
    expect(cenas.valorAceito).toContain('data-mockup="linha"');
    expect(cenas.tarifa).toContain('data-mockup="justificar"');
    expect(cenas.justificando).toContain('data-mockup="enviar"');
    // a justificativa é digitada no lugar da marca
    expect(cenas.justificando).toContain("{{TEXTO}}");
    expect(cenas.justificando).toContain('data-mockup="contador">0 de 1.000 caracteres');
    expect(cenas.comparacaoJustificada).toMatch(/Justificadas \(1\)/);
    expect(cenas.comparacaoJustificada).toContain(cenas.TEXTO_DA_JUSTIFICATIVA);
    // o mês pronto, e depois fechado
    expect(cenas.fechamentos).toContain('data-mockup="fechar"');
    expect(cenas.mesFechado).toMatch(/Reabrir dezembro/);
  });

  it("o painel de Fechamentos cabe inteiro: sem o atalho de rolar, que numa cena parada não leva a nada", () => {
    for (const cena of [cenas.fechamentos, cenas.mesFechado]) expect(cena).not.toMatch(/data-visivel|data-abaixo/);
  });

  it("um alvo só com cada nome em cada tela: o cursor vai ao primeiro que achar", () => {
    for (const [nome, html] of telas) {
      const marcas = html.match(/data-mockup="[^"]+"/g) ?? [];
      expect(new Set(marcas).size, nome).toBe(marcas.length);
    }
  });

  it("não mostra o que a produção ainda não tem, e o simulador liga sozinho (grave com INTEGRACAO_SISTEMA_HABILITADA=0)", () => {
    for (const [nome, html] of telas) expect(html, nome).not.toMatch(/Importar de um sistema|aguardando aprovação|conciliados? por soma/i);
  });

  it("não mostra saldo do sistema, que o CSV de exemplo não traz e o simulador inventa (grave com SALDO_SISTEMA=0)", () => {
    for (const cena of [cenas.comparacaoFoco, cenas.comparacaoJustificada]) {
      expect(cena.match(/Saldo final em/g)).toHaveLength(1);
      expect(cena).not.toMatch(/saldo-diferenca/);
    }
  });

  it("o painel explica a divergência como no lançamento, com o selo da IA, e mostra o saldo do extrato", () => {
    for (const cena of [cenas.comparacaoFoco, cenas.valorAceito]) {
      expect(cena).toMatch(/Gerada por IA/);
      expect(cena).toMatch(/Os dígitos 7 e 5 parecem trocados/);
      expect(cena).toMatch(/Saldo final/);
      expect(cena).toMatch(/64\.600,00/);
    }
  });

  it("só o conteúdo das telas: sem o menu, a barra de cima, o texto de teste do backend-fake, script ou endereço do app", () => {
    for (const [, html] of telas) {
      expect(html).not.toMatch(/app-aside|app-topo|backend fake|<noscript|<script/i);
      expect(html).not.toMatch(/href="\/e\//);
    }
  });
});
