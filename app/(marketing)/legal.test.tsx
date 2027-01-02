import { readdirSync, readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { DADOS_DA_CONEXAO } from "@/lib/conexao-ia";
import PrivacidadePage from "./privacidade/page";
import TermosPage from "./termos/page";

/** Cada arquivo que grava no navegador, e o que a Política diz dele. Um novo entra aqui e na Política. */
const GUARDADO_NO_NAVEGADOR: Record<string, RegExp> = {
  "app/(ajuda)/ajuda/voltar.ts": /a tela para onde a Central de ajuda volta/,
  "app/(app)/e/[empresa]/avisos.ts": /avisos lidos/,
  "app/(app)/e/[empresa]/densidade.ts": /densidade das tabelas/,
  "app/(app)/e/[empresa]/extratos/agrupamento.ts": /como cada lista é agrupada/,
  "app/(app)/e/[empresa]/mascote-no-arco.tsx": /o mascote já acenou/,
  "app/(app)/e/[empresa]/menu.ts": /menu recolhido/,
  "app/(app)/e/[empresa]/movimento-do-mascote.ts": /mascote parado/,
  "app/(app)/e/[empresa]/tema.ts": /tema/,
  "app/(auth)/login/saudacao.tsx": /a saudação do login/,
  "lib/colunas-do-csv.ts": /as colunas que você apontou num CSV/,
  "lib/empresa-recente.ts": /a última empresa que você abriu, por até 1 ano/,
  "app/(auth)/acoes.ts": /pelo Google, os dados dessa etapa, por até 2 horas/,
  "lib/login.ts": /pelo Google, os dados dessa etapa, por até 2 horas/,
  "lib/medidor-de-planos.ts": /o plano escolhido na página inicial/,
  "lib/novidades-vistas.ts": /Novidades/,
  "lib/preferencias.ts": /tutoriais/,
  "lib/sessao-vencida.ts": /se a sessão vence enquanto você escreve/,
  "lib/tentativas.ts": /a contagem de tentativas de entrada/,
};
// só troca o nome de chaves que já existem, apaga a da empresa ou é da demonstração, que nenhuma tela cria mais
const SEM_DADO_NOVO = [
  // a busca do painel da operação do Ledgr, que cliente nenhum abre
  "app/(admin)/admin/acoes.ts",
  "app/(sem-empresa)/acesso-empresas/limpar-recente.tsx",
  "lib/chave-do-dono.ts",
  "lib/mock-data.ts",
];

describe("Termos e Privacidade", () => {
  it("a Política diz tudo o que o código grava no navegador, e nenhum cookie que não existe", () => {
    const gravam = ["app", "lib"]
      .flatMap((pasta) => readdirSync(pasta, { recursive: true, encoding: "utf8" }).map((nome) => `${pasta}/${nome.replaceAll("\\", "/")}`))
      .filter((nome) => /\.tsx?$/.test(nome) && !nome.includes(".test."))
      .filter((nome) => /\.setItem\(|document\.cookie =|cookies\(\)\)\.set\(|\bpote\.set\(/.test(readFileSync(nome, "utf8")));
    expect(gravam.sort()).toEqual([...Object.keys(GUARDADO_NO_NAVEGADOR), ...SEM_DADO_NOVO].sort());

    render(<PrivacidadePage />);
    const politica = document.querySelector("main")!.textContent!.replace(/\s+/g, " ");
    for (const frase of Object.values(GUARDADO_NO_NAVEGADOR)) expect(politica).toMatch(frase);
    // os dois que o NextAuth grava sozinho, além do da sessão
    expect(politica).toMatch(/a página para onde o login volta e um código que protege o login/);
    expect(politica).not.toMatch(/aviso de conta inativa/);
  });

  it.each([
    ["Política de privacidade", PrivacidadePage],
    ["Termos de uso", TermosPage],
  ])("%s says it is a preliminary version under legal review, with a way to write", (titulo, Pagina) => {
    render(<Pagina />);
    expect(screen.getByRole("heading", { level: 1, name: titulo })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("Em revisão jurídica.");
    // o que depende do jurídico aparece no lugar, não escondido
    expect(screen.getAllByText("Em definição:").length).toBeGreaterThan(0);
    for (const link of screen.getAllByRole("link", { name: "contato@ledgrfinance.com.br" })) {
      expect(link).toHaveAttribute("href", "mailto:contato@ledgrfinance.com.br");
    }
  });

  it("gives the sections the anchors the site footer's LGPD and Segurança links point to", () => {
    render(<PrivacidadePage />);
    expect(screen.getByRole("heading", { name: "Seus direitos" })).toHaveAttribute("id", "direitos");
    expect(screen.getByRole("heading", { name: "Segurança" })).toHaveAttribute("id", "seguranca");
  });

  it("gives the AI connection section the anchor the Termos and the consent screen point to (#361)", () => {
    render(<PrivacidadePage />);
    expect(screen.getByRole("heading", { name: "Conexão com o ChatGPT ou o Claude" })).toHaveAttribute("id", "conexao-ia");
    for (const dado of DADOS_DA_CONEXAO) expect(screen.getByText(`${dado}.`)).toBeInTheDocument();
    expect(screen.getByText(/troca ou redefine a senha/)).toBeInTheDocument();
  });

  it("names the IP, the Vercel visit count, the answer deadlines and the ANPD (LGPD arts. 9, 18 and 19)", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText("Endereço IP:")).toBeInTheDocument();
    expect(screen.getByText("Visitas ao site e ao app:")).toBeInTheDocument();
    expect(screen.getByText(/em até 15 dias, numa declaração completa/)).toBeInTheDocument();
    expect(screen.getByText(/reclamar à Autoridade Nacional de Proteção de Dados/)).toBeInTheDocument();
    expect(screen.getByText(/opor-se a um tratamento/)).toBeInTheDocument();
  });

  it("names who handles the e-mails people send us, and for how long", () => {
    render(<PrivacidadePage />);
    expect(screen.getByText(/o ImprovMX, que recebe os e-mails enviados aos endereços do Ledgr/)).toHaveTextContent(/dono do Gmail/);
    expect(screen.getByText(/ficam 7 dias nos registros dele/)).toBeInTheDocument();
  });

  it("sends a Termos reader whose password leaked to support", () => {
    render(<TermosPage />);
    expect(screen.getByRole("link", { name: "suporte@ledgrfinance.com.br" })).toHaveAttribute("href", "mailto:suporte@ledgrfinance.com.br");
    expect(screen.getByText(/Mantenha a senha só com você/)).toHaveTextContent("ou escreva para suporte@ledgrfinance.com.br.");
  });

  it("sends the Termos reader to that section", () => {
    render(<TermosPage />);
    expect(screen.getByText(/todos os lançamentos do mês, inclusive os conciliados/)).toBeInTheDocument();
    expect(screen.queryByText(/como Assinatura, mostram dados de exemplo/)).not.toBeInTheDocument();
    const destinos = screen.getAllByRole("link", { name: "Política de privacidade" }).map((link) => link.getAttribute("href"));
    expect(destinos).toContain("/privacidade#conexao-ia");
  });
});
