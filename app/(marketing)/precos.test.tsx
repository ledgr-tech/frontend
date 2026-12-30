import { afterEach, describe, it, expect, vi } from "vitest";

afterEach(() => vi.unstubAllEnvs());
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MotionRoot } from "../reveal";
import { Precos } from "./precos";
import { adaptarPrecos, type PrecoDoPlano } from "@/lib/assinatura";

// o que GET /assinatura/precos traria; os números só servem de dado do teste, a landing nunca os escreve
const mensal = (plano: string, valor_centavos: number, empresas: number, usuarios: number, conciliacoes_por_mes: number) => ({
  plano,
  periodo: "mensal",
  valor_centavos,
  moeda: "brl",
  limites: { empresas, usuarios, conciliacoes_por_mes },
});
const CATALOGO = adaptarPrecos([
  mensal("essencial", 9900, 1, 2, 10),
  mensal("padrao", 29900, 10, 5, 50),
  { ...mensal("padrao", 299000, 10, 5, 50), periodo: "anual" },
  mensal("avancado", 59900, 25, 10, 125),
]);

function renderPrecos(precos: PrecoDoPlano[] | null = null) {
  return render(
    <MotionRoot>
      <Precos precos={precos} />
    </MotionRoot>,
  );
}

describe("Precos", () => {
  describe("the plans, as a guided choice", () => {
    // os passos (lib/medidor-de-planos.ts): 0=1 … 3=8, 4=10, 7=30, 9=50, 13=125, 14=150, 15=200
    const medidor = () => screen.getByRole("slider", { name: /conciliaç(ão|ões)/ });
    const folha = () => screen.getByRole("region", { name: /O seu plano é o|Vamos combinar/ });
    const arrastarPara = (passo: number) => fireEvent.change(medidor(), { target: { value: String(passo) } });

    it("asks how many reconciliations a month, and starts on the Padrão; without prices, only the free trial", () => {
      vi.stubEnv("NEXT_PUBLIC_LEDGR_COBRANCA", "1");
      renderPrecos(null);
      expect(screen.getByText(/Quantas conciliações você/)).toBeInTheDocument();
      expect(medidor()).toHaveAttribute("aria-valuetext", "30 conciliações por mês");
      expect(within(folha()).getByRole("heading", { name: "O seu plano é o Padrão." })).toBeInTheDocument();
      expect(within(folha()).getByText("14 dias grátis")).toBeInTheDocument();
      expect(within(folha()).getByText("sem cartão")).toBeInTheDocument();
      // sem a lista da API, nada de preço nem de limite escrito à mão
      expect(folha().textContent).not.toMatch(/R\$|por mês|empresa|usuário/);
    });

    it("shows the plan's monthly price and its limits when the API brings them, above the free trial", () => {
      vi.stubEnv("NEXT_PUBLIC_LEDGR_COBRANCA", "1");
      renderPrecos(CATALOGO);
      const preco = within(folha()).getByText("R$ 299,00").closest("p")!;
      expect(preco.textContent).toBe("R$ 299,00 por mês");
      expect(preco.compareDocumentPosition(within(folha()).getByText("14 dias grátis")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(within(folha()).getByText("10 empresas · 5 usuários · até 50 conciliações por mês")).toBeInTheDocument();
      arrastarPara(3);
      expect(within(folha()).getByText("R$ 99,00")).toBeInTheDocument();
      expect(within(folha()).getByText("1 empresa · 2 usuários · até 10 conciliações por mês")).toBeInTheDocument();
      expect(within(folha()).getByText("Convites para a equipe")).toBeInTheDocument();
    });

    it("ignores every period but the monthly: no annual value, discount, founder price or coupon", () => {
      renderPrecos(CATALOGO);
      expect(folha().textContent).not.toContain("2.990");
      expect(document.querySelector(".regua-mede")!.textContent).not.toMatch(/%|desconto|fundador|cupom|anual/i);
      // um plano só com outro período fica sem preço
      renderPrecos(adaptarPrecos([{ ...mensal("padrao", 299000, 10, 5, 50), periodo: "anual" }]));
      // um plano só com outro período fica sem preço e sem limites, como sem a lista
      expect(screen.getAllByRole("region", { name: /O seu plano é o Padrão/ })[1].textContent).not.toMatch(/R\$|empresas|usuários/);
    });

    it("says 'conciliação' for one, and 'ou mais' on the last step", () => {
      renderPrecos();
      arrastarPara(0);
      expect(medidor()).toHaveAttribute("aria-valuetext", "1 conciliação por mês");
      expect(document.querySelector(".regua-mede-valor > span")!.textContent).toBe("conciliação");
      arrastarPara(15);
      expect(medidor()).toHaveAttribute("aria-valuetext", "200 ou mais conciliações por mês");
    });

    it("lights the mark of the plan for the volume, on the same four marks as the ruler", () => {
      const { container } = renderPrecos();
      const marcas = () => [...container.querySelectorAll(".regua-mede-marcas span")];
      expect(marcas().map((m) => m.textContent)).toEqual(["10", "50", "125", "200+"]);
      expect(marcas().filter((m) => m.hasAttribute("data-acesa")).map((m) => m.textContent)).toEqual(["50"]);
      arrastarPara(3);
      expect(within(folha()).getByRole("heading", { name: "O seu plano é o Essencial." })).toBeInTheDocument();
      expect(marcas().filter((m) => m.hasAttribute("data-acesa")).map((m) => m.textContent)).toEqual(["10"]);
      arrastarPara(14);
      expect(marcas().filter((m) => m.hasAttribute("data-acesa")).map((m) => m.textContent)).toEqual(["200+"]);
    });

    it("over 125, the plan is agreed with the team, by e-mail, with no price even when the API has them", () => {
      renderPrecos(CATALOGO);
      arrastarPara(14);
      expect(screen.getByText("Mais de 125 por mês")).toBeInTheDocument();
      expect(within(folha()).getByRole("heading", { name: "Vamos combinar juntos." })).toBeInTheDocument();
      expect(within(folha()).getByText(/^Acima de 125 conciliações por mês, /)).toBeInTheDocument();
      expect(within(folha()).getByRole("link", { name: "Fale com a gente" }).getAttribute("href")).toMatch(/^mailto:comercial@ledgrfinance\.com\.br/);
      expect(folha().textContent).not.toContain("R$");
    });

    it("lists the ChatGPT and Claude connection without 'em breve', and keeps the assistant as coming soon", () => {
      renderPrecos();
      expect(within(folha()).getByRole("heading", { name: "O seu plano é o Padrão." })).toBeInTheDocument();
      expect(within(folha()).getByText("Conexão com o ChatGPT e o Claude").closest("li")).not.toHaveTextContent("em breve");
      arrastarPara(13);
      expect(within(folha()).getByRole("heading", { name: "O seu plano é o Avançado." })).toBeInTheDocument();
      const conexao = within(folha()).getByText("Conexão com o ChatGPT e o Claude").closest("li")!;
      expect(conexao).not.toHaveTextContent("em breve");
      expect(within(folha()).getByText("Assistente de IA no Ledgr").closest("li")).toHaveTextContent("em breve");
      arrastarPara(14);
      expect(within(folha()).getByText("Conexão com o ChatGPT e o Claude").closest("li")).not.toHaveTextContent("em breve");
      expect(within(folha()).getByText("Assistente de IA no Ledgr").closest("li")).toHaveTextContent("em breve");
      expect(folha().textContent).not.toContain("Assistente de IA e conexão");
    });

    it("starting keeps the plan for the Assinatura and goes to the signup", () => {
      sessionStorage.clear();
      renderPrecos();
      const comecar = within(folha()).getByRole("link", { name: "Começar com o Padrão" });
      expect(comecar).toHaveAttribute("href", "/cadastro");
      fireEvent.click(comecar);
      expect(sessionStorage.getItem("ledgr:plano-escolhido")).toBe("padrao");
    });
  });
});
