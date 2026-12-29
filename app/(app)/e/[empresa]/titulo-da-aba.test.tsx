import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";
import { TituloDaAba } from "./titulo-da-aba";

const rota = vi.hoisted(() => ({ caminho: "" }));
vi.mock("next/navigation", () => ({ usePathname: () => rota.caminho }));

function tituloEm(caminho: string, empresa = "Telha Certa", razaoSocial = "Telha Certa Materiais Ltda") {
  const ativa = { id: "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20", nome: empresa, razaoSocial, cnpj: "" };
  rota.caminho = `/e/${ativa.id}${caminho}`;
  render(
    <ProvedorDaEmpresa ativa={ativa} empresas={[ativa]}>
      <TituloDaAba empresa={empresa} />
    </ProvedorDaEmpresa>,
  );
  return document.title;
}

describe("o nome da aba (#714)", () => {
  it.each([
    ["/visao-geral", "Visão geral"],
    ["/extratos", "Extratos"],
    ["/dashboard", "Conciliações"],
    ["/fechamentos", "Fechamentos"],
    ["/historico", "Histórico"],
    ["/empresas", "Empresas"],
    ["/assinatura", "Assinatura"],
    ["/conciliacoes/nova", "Nova conciliação"],
    ["/conciliacoes/nova/ia", "Importar via IA"],
    ["/conciliacoes/nova/ia/imp-1", "Conferir a importação"],
    ["/conciliacoes/ext-1", "Comparação direta"],
    // o título da tela é a descrição do lançamento, que não vai ao nome da aba nem ao histórico do navegador
    ["/conciliacoes/ext-1/lin-2", "Detalhe do lançamento"],
  ])("%s abre como %s, com a empresa", (caminho, tela) => {
    expect(tituloEm(caminho)).toBe(`${tela} · Telha Certa`);
  });

  // é o nome do PDF que vai ao cliente: o da folha, e não o apelido que o escritório deu à empresa
  it("o relatório leva a razão social", () => {
    expect(tituloEm("/fechamentos/2026-03/relatorio")).toBe("Relatório de março de 2026 · Telha Certa Materiais Ltda");
  });

  it("um mês que não existe não derruba a tela, que segue até o 404", () => {
    expect(tituloEm("/fechamentos/abc/relatorio")).toBe("Relatório do fechamento · Telha Certa Materiais Ltda");
  });

  it("sem o nome da empresa (o GET /me falhou), fica o do Ledgr", () => {
    expect(tituloEm("/extratos", "", "")).toBe("Extratos · Ledgr");
    expect(tituloEm("/fechamentos/2026-03/relatorio", "", "")).toBe("Relatório de março de 2026 · Ledgr");
  });
});
