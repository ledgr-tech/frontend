import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { adaptarPrecos, formatarDiaCurto, type Assinatura, type PrecoDoPlano } from "@/lib/assinatura";
import type { LimitesDaConta } from "@/lib/limites";
import { lembrarPlano } from "@/lib/medidor-de-planos";
import type { Papel } from "@/lib/papel";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { saltosDeTitulo } from "@/tests/titulos";
import { ProvedorDaConta } from "../conta";
import AssinaturaPage from "./page";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/e/x/assinatura",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const precos = vi.hoisted(() => ({ atuais: null as PrecoDoPlano[] | null | "falhou" }));
const mudouAssinatura = vi.fn();
const iniciarCheckout = vi.fn();
const abrirPortal = vi.fn();
const resgatarCodigo = vi.fn();
vi.mock("./acoes", () => ({
  precosDaAssinatura: async () => precos.atuais,
  mudouAssinatura: (situacao: string) => mudouAssinatura(situacao),
  iniciarCheckout: (...args: unknown[]) => iniciarCheckout(...args),
  abrirPortal: () => abrirPortal(),
  resgatarCodigo: (codigo: string) => resgatarCodigo(codigo),
}));

// a tela só existe com a cobrança ligada (`cobranca_habilitada` do /me); os testes de baixo a ligam
const cobranca = vi.hoisted(() => ({ ligada: true, indisponivel: false }));
vi.mock("../../../../(auth)/acoes", () => ({ contaDaSessao: async () => ({ cobrancaHabilitada: cobranca.ligada, ...(cobranca.indisponivel && { indisponivel: true }) }),
}));
const redirecionarNoApp = vi.hoisted(() => vi.fn());
vi.mock("@/lib/rotas-servidor", () => ({ redirecionarNoApp: (caminho: string) => redirecionarNoApp(caminho) }));

describe("com a cobrança desligada (backend #202)", () => {
  afterEach(() => {
    cobranca.ligada = true;
  });

  it("vai para a Visão geral sem pedir os preços, que responderiam 503", async () => {
    cobranca.ligada = false;
    const carregar = vi.spyOn(await import("./acoes"), "precosDaAssinatura");

    await AssinaturaPage();

    expect(redirecionarNoApp).toHaveBeenCalledWith("/visao-geral");
    expect(carregar).not.toHaveBeenCalled();
  });
});

// o catálogo provisório do backend #180, em centavos
const CATALOGO = adaptarPrecos(
  Object.entries({
    essencial: { mensal: 14900, trimestral: 42500, semestral: 80500, anual: 152000 },
    padrao: { mensal: 29900, trimestral: 85500, semestral: 161500, anual: 305000 },
    avancado: { mensal: 59900, trimestral: 171000, semestral: 323000, anual: 610000 },
  }).flatMap(([plano, valores]) => Object.entries(valores).map(([periodo, valor_centavos]) => ({ plano, periodo, valor_centavos }))),
)!;

async function montar(
  assinatura?: Assinatura,
  { papel = "admin", limites = null, contaInativa = false }: { papel?: Papel; limites?: LimitesDaConta | null; contaInativa?: boolean } = {},
) {
  const pagina = await AssinaturaPage();
  if (!assinatura) return render(pagina);
  return render(
    <ProvedorDaConta cobrancaHabilitada preferencias={null} assinatura={assinatura} papel={papel} limites={limites} contaInativa={contaInativa}>
      {pagina}
    </ProvedorDaConta>,
  );
}

const conta = (extra: Partial<Assinatura>): Assinatura => ({
  situacao: "teste",
  plano: null,
  testeTerminaEm: null,
  fimDoTeste: null,
  cobranca: null,
  ...extra,
});

const emDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();

const assign = vi.fn();
const replaceState = vi.fn();
const localOriginal = window.location;

/** A URL da tela, com a busca da volta da Stripe; `assign` é a ida para a Stripe. */
function naUrl(busca = "") {
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...localOriginal, pathname: "/e/x/assinatura", search: busca, assign },
  });
}

beforeEach(() => {
  precos.atuais = CATALOGO;
  iniciarCheckout.mockReset();
  mudouAssinatura.mockReset().mockResolvedValue(false);
  abrirPortal.mockReset();
  resgatarCodigo.mockReset();
  assign.mockReset();
  replaceState.mockReset();
  Object.values(router).forEach((fn) => fn.mockReset());
  vi.spyOn(window.history, "replaceState").mockImplementation(replaceState);
  naUrl();
});

afterEach(() => {
  Object.defineProperty(window, "location", { configurable: true, value: localOriginal });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("com o GET /me fora do ar", () => {
  // o que contaDaSessao devolve de verdade: cobrança desligada por palpite, e indisponivel
  beforeEach(() => Object.assign(cobranca, { ligada: false, indisponivel: true }));
  afterEach(() => Object.assign(cobranca, { ligada: true, indisponivel: false }));

  it("diz que não carregou, sem afirmar que a cobrança está desligada", async () => {
    render(
      <ProvedorDaConta preferencias={null} papel="analista" indisponivel>
        {await AssinaturaPage()}
      </ProvedorDaConta>,
    );
    expect(screen.getByRole("heading", { name: "Não foi possível carregar a assinatura." })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect(screen.queryByText(/não está no ar/)).not.toBeInTheDocument();
    expect(redirecionarNoApp).not.toHaveBeenCalled();
  });

  it("o plano liberado pelo código continua na tela se a releitura do /me falha", async () => {
    const user = userEvent.setup();
    resgatarCodigo.mockResolvedValue({ ok: true, dados: { plano: "padrao", ate: "2030-03-01" } });
    const pagina = await AssinaturaPage();
    const arvore = (indisponivel: boolean) => (
      <ProvedorDaConta cobrancaHabilitada preferencias={null} papel="admin" assinatura={indisponivel ? null : conta({ situacao: "sem_plano" })} indisponivel={indisponivel}>
        {pagina}
      </ProvedorDaConta>
    );
    const { rerender } = render(arvore(false));
    await user.type(screen.getByLabelText("Código de ativação"), "PILOTO-1");
    await user.click(screen.getByRole("button", { name: /Ativar/ }));
    const aviso = await screen.findByText(/Plano Padrão liberado/);

    rerender(arvore(true));
    expect(aviso).toBeInTheDocument();
    expect(screen.queryByText(/Nenhum dado foi alterado/)).not.toBeInTheDocument();
  });
});

const AVISO = "A cobrança ainda não está no ar. Nada da assinatura é alterado por aqui.";

describe("AssinaturaPage", () => {
  it("sem nada da conta, os títulos descem um nível de cada vez (#734)", async () => {
    await montar();
    expect(saltosDeTitulo()).toEqual([]);
  });

  it("sem nada da conta, só o título, os planos que existem e nenhum dado inventado (#388)", async () => {
    await montar();
    expect(screen.getByRole("heading", { level: 1, name: "Assinatura" })).toBeInTheDocument();
    const lista = screen.getByRole("list", { name: "Planos" });
    const planos = within(lista).getAllByRole("listitem");
    expect(planos.map((item) => within(item).getByRole("heading").textContent)).toEqual([
      "Essencial",
      "Padrão",
      "Avançado",
      "Volume",
    ]);
    for (const plano of planos) {
      // sem preço da Stripe, nenhum valor, nem de demonstração (#296)
      expect(plano.textContent).not.toMatch(/R\$/);
    }
    expect(within(lista).queryByText("Atual")).not.toBeInTheDocument();
    expect(screen.queryByText("Plano atual", { selector: ".dash-rotulo" })).not.toBeInTheDocument();
    expect(screen.queryByText(/renova|Escala|Sicredi|4\.218/)).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("o piloto vê o próprio plano e os limites da conta", async () => {
    await montar(conta({ situacao: "ativo", plano: "padrao" }), {
      limites: { empresas: { usadas: 3, maximo: 5 }, usuarios: { usadas: 2, maximo: null }, conciliacoes: { usadas: 7, maximo: null } },
    });
    // a franquia sem número ainda não é "sem limite" (#297)
    expect(screen.getAllByText("Sem limite no plano")).toHaveLength(1);
    expect(screen.getByText("plano Padrão")).toBeInTheDocument();
    expect(screen.getByText("Plano atual", { selector: ".dash-rotulo" })).toBeInTheDocument();
    expect(screen.getByText("De 5 no plano")).toBeInTheDocument();
    expect(screen.getByText("Sem limite no plano")).toBeInTheDocument();
    const atual = within(screen.getByRole("list", { name: "Planos" }))
      .getAllByRole("listitem")
      .find((item) => within(item).queryByText("Atual"))!;
    expect(within(atual).getByRole("heading", { name: "Padrão" })).toBeInTheDocument();
    expect(within(atual).getByRole("button", { name: "Plano atual" })).toBeDisabled();
  });

  it("says billing is not live and keeps every billing change disabled, pointing to why", async () => {
    await montar();
    expect(screen.getByRole("note")).toHaveTextContent(AVISO);

    const trocarPagamento = screen.getByRole("button", { name: "Trocar forma de pagamento" });
    expect(trocarPagamento).toBeDisabled();
    expect(trocarPagamento).toHaveAccessibleDescription(AVISO);

    const mudar = screen.getByRole("button", { name: "Mudar para Essencial" });
    expect(mudar).toBeDisabled();
    expect(mudar).toHaveAccessibleDescription(AVISO);
  });

  it("opens the cancel confirmation in the app's modal, with focus on keeping the subscription", async () => {
    const user = userEvent.setup();
    await montar();

    await user.click(screen.getByRole("button", { name: "Cancelar assinatura" }));

    // a mesma janela das outras telas: o <dialog> nativo, não uma caixa montada à mão
    const dialogo = screen.getByRole("dialog", { name: "Cancelar a assinatura desta empresa?" });
    expect(dialogo.tagName).toBe("DIALOG");
    expect(within(dialogo).getByRole("button", { name: "Manter assinatura" })).toHaveFocus();
  });

  it("says the access goes on until the end of the paid period (#232)", async () => {
    const user = userEvent.setup();
    await montar();

    await user.click(screen.getByRole("button", { name: "Cancelar assinatura" }));

    expect(
      within(screen.getByRole("dialog")).getByText(
        "Você continua com acesso a tudo até o fim do período já pago. Depois disso, o histórico continua disponível para consulta, mas nenhum extrato novo poderá ser conciliado.",
      ),
    ).toBeInTheDocument();
  });

  it("never confirms the cancellation, and says why next to the button", async () => {
    const user = userEvent.setup();
    await montar();

    await user.click(screen.getByRole("button", { name: "Cancelar assinatura" }));

    const dialogo = screen.getByRole("dialog");
    const confirmar = within(dialogo).getByRole("button", { name: "Cancelar mesmo assim" });
    expect(confirmar).toBeDisabled();
    expect(confirmar).toHaveAccessibleDescription("A cobrança ainda não está no ar: nada é cancelado por aqui.");
  });

  it("closes on Escape and hands focus back to the button that opened it", async () => {
    const user = userEvent.setup();
    await montar();
    const abrir = screen.getByRole("button", { name: "Cancelar assinatura" });

    await user.click(abrir);
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(abrir).toHaveFocus();
  });

  it("closes on Manter assinatura", async () => {
    const user = userEvent.setup();
    await montar();

    await user.click(screen.getByRole("button", { name: "Cancelar assinatura" }));
    await user.click(screen.getByRole("button", { name: "Manter assinatura" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelar assinatura" })).toHaveFocus();
  });

  it("closes when the backdrop is clicked, but not when the box inside is", async () => {
    const user = userEvent.setup();
    await montar();

    await user.click(screen.getByRole("button", { name: "Cancelar assinatura" }));
    await user.click(screen.getByText(/fim do período já pago/));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // o fundo escurecido é o próprio <dialog>
    await user.click(screen.getByRole("dialog"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  describe("pela situação da conta (backend #180)", () => {
    const planos = () => within(screen.getByRole("list", { name: "Planos" })).getAllByRole("listitem");
    const cartao = (nome: string) => planos().find((item) => item.textContent?.includes(nome))!;
    const painel = () => screen.getByRole("region", { name: "Plano escolhido" });
    const abrir = (user: ReturnType<typeof userEvent.setup>, nome: string) => user.click(within(cartao(nome)).getByRole("button"));

    it("no teste: as três folhas, os dias no cabeçalho, o Assinar no painel e o Volume para falar com a gente", async () => {
      await montar(conta({ situacao: "teste", testeTerminaEm: emDias(9.5).slice(0, 10), fimDoTeste: emDias(9.5) }));
      expect(screen.getByText(/^teste grátis · faltam \d+ dias$/)).toBeInTheDocument();
      expect(planos()).toHaveLength(3);
      expect(within(cartao("Padrão")).getByText("R$ 299,00")).toBeInTheDocument();
      // o Padrão, o mais comum, já vem aberto
      expect(within(cartao("Padrão")).getByRole("button")).toHaveAttribute("aria-pressed", "true");
      expect(within(painel()).getByRole("button", { name: "Assinar o Padrão" })).toBeEnabled();
      const volume = screen.getByRole("region", { name: "Concilia em grande volume?" });
      expect(volume).toHaveTextContent("Plano Volume · sob consulta");
      expect(within(volume).getByRole("link", { name: "Fale com a gente" })).toHaveAttribute("href", "mailto:comercial@ledgrfinance.com.br?subject=Plano%20Volume");
      // nada da demonstração
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Cancelar assinatura" })).not.toBeInTheDocument();
    });

    it("no teste, a folha aberta leva o selo com o dia do fim, e ele segue o clique", async () => {
      const user = userEvent.setup();
      const fim = emDias(9.5);
      await montar(conta({ situacao: "teste", testeTerminaEm: fim.slice(0, 10), fimDoTeste: fim }));
      // a mesma regra da tela: sem o ano quando o fim cai neste ano (em 22/12 o fim já caía em janeiro, com o ano)
      const dia = formatarDiaCurto(fim.slice(0, 10), new Date());
      expect(within(cartao("Padrão")).getByText(`Grátis até ${dia}`)).toBeInTheDocument();
      await abrir(user, "Essencial");
      expect(within(cartao("Essencial")).getByText(`Grátis até ${dia}`)).toBeInTheDocument();
      expect(within(cartao("Padrão")).queryByText(/^Grátis até/)).not.toBeInTheDocument();
      expect(within(painel()).getByRole("heading", { name: "Essencial" })).toBeInTheDocument();
    });

    it("com menos de 48 horas de teste a cobrança é na hora, então nenhum selo promete grátis", async () => {
      await montar(conta({ situacao: "teste", testeTerminaEm: emDias(1).slice(0, 10), fimDoTeste: emDias(1) }));
      expect(screen.queryByText(/^Grátis até/)).not.toBeInTheDocument();
      expect(within(painel()).getByText("É feita agora.")).toBeInTheDocument();
    });

    it("no teste e com o teste encerrado, os títulos descem um nível de cada vez (#734)", async () => {
      const { unmount } = await montar(conta({ situacao: "teste", testeTerminaEm: emDias(9.5).slice(0, 10), fimDoTeste: emDias(9.5) }));
      expect(saltosDeTitulo()).toEqual([]);
      unmount();
      await montar(conta({ situacao: "teste_encerrado" }));
      expect(saltosDeTitulo()).toEqual([]);
    });

    it("o link da tela de bloqueio já abre o plano escolhido lá", async () => {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: { ...localOriginal, pathname: "/e/x/assinatura", search: "", hash: "#plano-avancado", assign },
      });
      await montar(conta({ situacao: "teste_encerrado" }));
      expect(within(painel()).getByRole("heading", { name: "Avançado" })).toBeInTheDocument();
    });

    describe("assinando: o painel segue a folha aberta", () => {
      const cobranca = { status: "active", plano: "padrao" as const, periodo: "mensal" as const, periodoAtualFim: "2026-12-14", cancelaNoFim: false };
      const assinante = conta({ situacao: "ativo", plano: "padrao", cobranca });

      it("o seu plano abre com o pagamento, o uso e o portal da Stripe", async () => {
        await montar(assinante, { limites: { empresas: { usadas: 2, maximo: 5 }, usuarios: { usadas: 2, maximo: 3 }, conciliacoes: { usadas: 8, maximo: null } } });
        expect(within(painel()).getByRole("heading", { name: "Padrão" })).toBeInTheDocument();
        expect(painel()).toHaveTextContent("R$ 299,00 por mês, no cartão");
        expect(painel()).toHaveTextContent(/Em dia\. Renova em 14\/12/);
        expect(painel()).toHaveTextContent("2 de 5");
        expect(within(cartao("Padrão")).getByText("Seu plano")).toBeInTheDocument();
        expect(cartao("Padrão")).toHaveTextContent("8 conciliações este mês");
        // cartão, faturas e cancelamento ficam no portal da Stripe, não em e-mails para a equipe
        expect(within(painel()).getByRole("button", { name: "Gerenciar assinatura" })).toBeInTheDocument();
        expect(painel()).toHaveTextContent("Trocar de plano ou de cartão, ver faturas e cancelar.");
        expect(within(painel()).queryAllByRole("link")).toHaveLength(0);
      });

      it("com o cancelamento agendado, diz quando termina e segue pelo portal", async () => {
        await montar(conta({ situacao: "ativo", plano: "padrao", cobranca: { ...cobranca, cancelaNoFim: true } }));
        expect(painel()).toHaveTextContent(/Termina em 14\/12/);
        expect(within(painel()).getByRole("button", { name: "Gerenciar assinatura" })).toBeInTheDocument();
      });

      it("no seu plano e comparando com outro, os títulos descem um nível de cada vez (#734)", async () => {
        const user = userEvent.setup();
        await montar(assinante);
        expect(saltosDeTitulo()).toEqual([]);
        await abrir(user, "Essencial");
        expect(within(painel()).getByText("Comparando com o seu plano")).toBeInTheDocument();
        expect(saltosDeTitulo()).toEqual([]);
      });

      it("outra folha compara com o seu plano, com a diferença de um mês, e volta", async () => {
        const user = userEvent.setup();
        await montar(assinante);
        const regiao = painel().querySelector('[aria-live="polite"]')!;
        expect(regiao).toHaveTextContent(/^Padrão$/);
        await abrir(user, "Essencial");
        expect(within(painel()).getByRole("heading", { name: "Essencial" })).toBeInTheDocument();
        expect(painel()).toHaveTextContent("R$ 150,00 a menos por mês que o Padrão");
        // um caminho só para trocar: o portal, como no próprio plano
        expect(painel()).toHaveTextContent("A troca de plano é feita na Stripe");
        expect(within(painel()).getByRole("button", { name: "Gerenciar assinatura" })).toBeEnabled();
        expect(painel()).not.toHaveTextContent(/fale com a gente/i);
        // na troca, só o nome do plano é anunciado, pela região que já estava na tela
        expect(painel()).not.toHaveAttribute("aria-live");
        expect(regiao).toBeInTheDocument();
        expect(regiao).toHaveTextContent(/^Essencial$/);

        await abrir(user, "Avançado");
        expect(painel()).toHaveTextContent("R$ 300,00 a mais por mês que o Padrão");

        await user.click(screen.getByRole("button", { name: "Anual" }));
        // (6.100 - 3.050) / 12
        expect(painel()).toHaveTextContent("R$ 254,17 a mais por mês que o Padrão, os dois no anual");

        await user.click(within(painel()).getByRole("button", { name: "Voltar à sua assinatura" }));
        expect(within(painel()).getByRole("heading", { name: "Padrão" })).toBeInTheDocument();
        expect(within(painel()).queryByText(/Diferença/)).not.toBeInTheDocument();
      });

      it("avisa quando o uso do mês passa da franquia do plano aberto", async () => {
        const user = userEvent.setup();
        precos.atuais = adaptarPrecos([
          { plano: "essencial", periodo: "mensal", valor_centavos: 14900, limites: { conciliacoes_por_mes: 2 } },
          { plano: "padrao", periodo: "mensal", valor_centavos: 29900, limites: { conciliacoes_por_mes: 80 } },
        ]);
        await montar(assinante, { limites: { empresas: null, usuarios: null, conciliacoes: { usadas: 8, maximo: 80 } } });
        await abrir(user, "Essencial");
        expect(within(painel()).getByRole("note")).toHaveTextContent("Neste mês você fez 8 conciliações, e este plano inclui até 2.");
      });
    });

    it.each([
      ["teste_encerrado", "teste grátis encerrado"],
      ["assinatura_encerrada", "assinatura encerrada"],
      ["pagamento_pendente", "pagamento pendente"],
    ] as const)("%s diz a situação no cabeçalho", async (situacao, contexto) => {
      await montar(conta({ situacao }));
      expect(screen.getByText(contexto)).toBeInTheDocument();
    });

    it("com o teste ou a assinatura encerrados, lembra que o que foi feito continua", async () => {
      await montar(conta({ situacao: "assinatura_encerrada" }));
      expect(screen.getByText(/O que você já fez continua aqui/)).toBeInTheDocument();
    });

    it("com o pagamento pendente, avisa que a Stripe tenta de novo", async () => {
      const cobranca = { status: "past_due", plano: "padrao" as const, periodo: "mensal" as const, periodoAtualFim: "2026-12-14", cancelaNoFim: false };
      await montar(conta({ situacao: "pagamento_pendente", plano: "padrao", cobranca }));
      expect(screen.getByRole("alert")).toHaveTextContent("Não passou. A Stripe vai tentar de novo nos próximos dias.");
      expect(within(cartao("Padrão")).getByText("Pagamento pendente")).toBeInTheDocument();
      expect(within(painel()).getByRole("button", { name: "Gerenciar assinatura" })).toHaveClass("btn-primary");
    });

    it("assinando: o plano, o período e a renovação no cabeçalho, e só o plano atual marcado", async () => {
      // a renovação de outro ano leva o ano
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-03T12:00:00-03:00"));
      const cobranca = { status: "active", plano: "padrao" as const, periodo: "anual" as const, periodoAtualFim: "2027-10-31", cancelaNoFim: false };
      const { unmount } = await montar(conta({ situacao: "ativo", plano: "padrao", cobranca }));
      expect(screen.getByText("plano Padrão · anual · renova em 31/10/2027")).toBeInTheDocument();
      expect(within(cartao("Padrão")).getByText("Plano atual")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Assinar/ })).not.toBeInTheDocument();
      unmount();

      await montar(conta({ situacao: "ativo", plano: "padrao", cobranca: { ...cobranca, cancelaNoFim: true } }));
      expect(screen.getByText("plano Padrão · anual · termina em 31/10/2027")).toBeInTheDocument();
    });

    it("assinando no anual, o seletor e os preços começam no anual, também depois da volta da Stripe", async () => {
      const cobranca = { status: "active", plano: "padrao" as const, periodo: "anual" as const, periodoAtualFim: "2027-10-31", cancelaNoFim: false };
      const pagina = await AssinaturaPage();
      const arvore = (assinatura: Assinatura) => (
        <ProvedorDaConta cobrancaHabilitada preferencias={null} assinatura={assinatura} papel="admin">
          {pagina}
        </ProvedorDaConta>
      );
      const { rerender } = render(arvore(conta({ situacao: "teste" })));
      rerender(arvore(conta({ situacao: "ativo", plano: "padrao", cobranca })));
      expect(screen.getByRole("button", { name: "Anual" })).toHaveAttribute("aria-pressed", "true");
      expect(within(cartao("Padrão")).getByText("R$ 3.050,00")).toBeInTheDocument();
    });

    it("o período troca os preços, o valor por mês e o desconto dos três cartões", async () => {
      const user = userEvent.setup();
      await montar(conta({ situacao: "teste" }));
      expect(screen.getByRole("button", { name: "Mensal" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.queryByRole("button", { name: "Trimestral" })).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Anual" }));
      expect(within(cartao("Essencial")).getByText("R$ 1.520,00")).toBeInTheDocument();
      expect(within(cartao("Essencial")).getByText("R$ 126,67 por mês")).toBeInTheDocument();
      expect(within(cartao("Essencial")).getByText("15% a menos")).toBeInTheDocument();
      await abrir(user, "Essencial");
      expect(within(painel()).getByText("15% a menos que o mensal")).toBeInTheDocument();
      expect(within(cartao("Avançado")).getByText("R$ 6.100,00")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Ver outros períodos" }));
      await user.click(screen.getByRole("button", { name: "Semestral" }));
      expect(within(cartao("Padrão")).getByText("R$ 1.615,00")).toBeInTheDocument();
    });

    it("sem os preços da Stripe, nenhum valor, sem período, e o Assinar desligado", async () => {
      precos.atuais = null;
      await montar(conta({ situacao: "teste" }));
      expect(screen.queryByRole("button", { name: "Anual" })).not.toBeInTheDocument();
      const assinar = within(painel()).getByRole("button", { name: "Assinar o Padrão" });
      expect(assinar).toBeDisabled();
      expect(assinar).toHaveAccessibleDescription("A assinatura pelo cartão ainda não está no ar.");
      expect(painel().textContent).not.toMatch(/R\$/);
      // os de lib/planos não valem mais (#296): sem a Stripe, nenhum R$ nos planos do teste
      for (const nome of ["Essencial", "Padrão", "Avançado"]) expect(cartao(nome).textContent).not.toMatch(/R\$/);
      // com o cartão fora do ar, assinar segue sendo pela equipe, como na /plano de antes
      expect(screen.getByRole("link", { name: "Fale com a gente para assinar" })).toHaveAttribute(
        "href",
        "mailto:comercial@ledgrfinance.com.br?subject=Assinar%20um%20plano",
      );
    });

    it("quando os preços não carregam, diz que falhou e deixa tentar de novo, sem falar em cartão fora do ar", async () => {
      precos.atuais = "falhou";
      const user = userEvent.setup();
      await montar(conta({ situacao: "teste" }));
      expect(screen.getByRole("heading", { name: "Não foi possível carregar os preços dos planos." })).toBeInTheDocument();
      expect(screen.queryByText(/não está no ar/)).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Assinar/ })).not.toBeInTheDocument();
      expect(screen.queryByText(/Nenhum dado foi alterado/)).not.toBeInTheDocument();
      // o código de ativação não passa pelos preços: segue valendo
      expect(screen.getByRole("button", { name: /Ativar/ })).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
      expect(router.refresh).toHaveBeenCalled();
    });

    it("quem já assina segue com a própria assinatura na tela, e uma linha diz que os preços falharam", async () => {
      precos.atuais = "falhou";
      const user = userEvent.setup();
      await montar(conta({ situacao: "ativo", plano: "padrao", cobranca: { status: "active", plano: "padrao", periodo: "mensal", periodoAtualFim: "2026-12-14", cancelaNoFim: false } }));
      expect(screen.getByRole("button", { name: /Gerenciar assinatura/ })).toBeInTheDocument();
      expect(screen.getByText(/Não foi possível carregar os preços dos planos/)).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
      expect(router.refresh).toHaveBeenCalled();
    });

    it("um período que falta para um plano só desliga o Assinar desse plano", async () => {
      precos.atuais = CATALOGO.filter((p) => !(p.plano === "avancado" && p.periodo === "anual"));
      const user = userEvent.setup();
      await montar(conta({ situacao: "teste" }));
      await user.click(screen.getByRole("button", { name: "Anual" }));
      expect(within(cartao("Avançado")).getByText("Indisponível neste período")).toBeInTheDocument();
      expect(within(painel()).getByRole("button", { name: "Assinar o Padrão" })).toBeEnabled();
      await abrir(user, "Avançado");
      const assinar = within(painel()).getByRole("button", { name: "Assinar o Avançado" });
      expect(assinar).toBeDisabled();
      expect(assinar).toHaveAccessibleDescription("Indisponível neste período");
    });

    describe("pelo papel, com uma promoção no ar", () => {
      beforeEach(() => {
        const promocao = { codigo: "VOLTA20", descricao: "20% de desconto", valido_ate: "2099-12-31T23:59:59Z", valor_com_desconto_centavos: 23920 };
        precos.atuais = adaptarPrecos([{ plano: "padrao", periodo: "mensal", valor_centavos: 29900, promocao }]);
      });

      it("o administrador lê o código e a primeira cobrança, e assina", async () => {
        await montar(conta({ situacao: "teste_encerrado" }));
        expect(painel()).toHaveTextContent("Com o código VOLTA20");
        expect(within(painel()).getByText("Primeira cobrança")).toBeInTheDocument();
        expect(within(painel()).getByRole("button", { name: "Assinar o Padrão" })).toBeEnabled();
        expect(painel()).not.toHaveTextContent(/peça ao administrador/i);
      });

      it.each(["gestor", "analista"] as const)("o %s vê os planos e a quem pedir, sem o Assinar nem os passos de quem paga", async (papel) => {
        await montar(conta({ situacao: "teste_encerrado" }), { papel });
        expect(planos()).toHaveLength(3);
        expect(painel()).toHaveTextContent("Peça ao administrador do escritório para assinar um plano.");
        expect(painel()).not.toHaveTextContent(/VOLTA20|cobrança|é feita agora/i);
        expect(screen.queryByRole("button", { name: /^Assinar/ })).not.toBeInTheDocument();
      });
    });

    it("com o cartão fora do ar, o analista também só lê a quem pedir: falar com a equipe é com o administrador", async () => {
      precos.atuais = null;
      await montar(conta({ situacao: "teste" }), { papel: "analista" });
      expect(screen.getByRole("note")).toHaveTextContent(/^Só o administrador do escritório assina\.$/);
      expect(painel()).toHaveTextContent("Peça ao administrador do escritório para assinar um plano.");
      expect(screen.queryByRole("link", { name: "Fale com a gente para assinar" })).not.toBeInTheDocument();
    });

    it("mostra a franquia de conciliações do mês", async () => {
      await montar(conta({ situacao: "teste" }), { limites: { empresas: null, usuarios: null, conciliacoes: { usadas: 3, maximo: 20 } } });
      expect(screen.getByText("3 de 20 conciliações este mês")).toBeInTheDocument();
    });

    it("a folha de cada plano traz a franquia do backend, igual em todo período; sem número, nenhuma linha (#297)", async () => {
      precos.atuais = adaptarPrecos([
        { plano: "essencial", periodo: "mensal", valor_centavos: 14900, limites: { conciliacoes_por_mes: 30 } },
        { plano: "essencial", periodo: "anual", valor_centavos: 152000, limites: { conciliacoes_por_mes: 30 } },
        { plano: "padrao", periodo: "mensal", valor_centavos: 29900, limites: { conciliacoes_por_mes: null } },
      ]);
      await montar(conta({ situacao: "teste" }));
      expect(cartao("Essencial")).toHaveTextContent("até 30 conciliações por mês");
      expect(cartao("Padrão").textContent).not.toMatch(/conciliações|ilimitad/i);
    });

    it.each(["admin", "analista"] as const)("antes de assinar, o %s vê quantas empresas e pessoas cabem em cada plano, em todo período", async (papel) => {
      precos.atuais = adaptarPrecos(
        (["mensal", "anual"] as const).flatMap((periodo) => [
          { plano: "essencial", periodo, valor_centavos: 14900, limites: { empresas: 1, usuarios: 1, conciliacoes_por_mes: 10 } },
          { plano: "padrao", periodo, valor_centavos: 29900, limites: { empresas: 10, usuarios: 5, conciliacoes_por_mes: 50 } },
        ]),
      );
      const user = userEvent.setup();
      await montar(conta({ situacao: "teste_encerrado" }), { papel });
      expect(within(cartao("Essencial")).getByText("1 empresa · 1 pessoa")).toBeInTheDocument();
      expect(within(cartao("Padrão")).getByText("10 empresas · 5 pessoas")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Anual" }));
      expect(within(cartao("Padrão")).getByText("10 empresas · 5 pessoas")).toBeInTheDocument();
    });

    it("sem limite ou sem o dado, o cartão só mostra o número que veio, e nunca ilimitado", async () => {
      precos.atuais = adaptarPrecos([
        { plano: "essencial", periodo: "mensal", valor_centavos: 14900, limites: { empresas: 1000, usuarios: null } },
        { plano: "padrao", periodo: "mensal", valor_centavos: 29900, limites: { empresas: 0, usuarios: "5" } },
        { plano: "avancado", periodo: "mensal", valor_centavos: 59900 },
      ]);
      await montar(conta({ situacao: "teste" }));
      expect(within(cartao("Essencial")).getByText("1.000 empresas")).toBeInTheDocument();
      for (const nome of ["Padrão", "Avançado"]) expect(cartao(nome).textContent).not.toMatch(/empresa|pessoa|null|ilimitad/i);
    });

    it("quem já assina vê o próprio uso e os limites do plano no mesmo cartão", async () => {
      precos.atuais = adaptarPrecos([{ plano: "padrao", periodo: "mensal", valor_centavos: 29900, limites: { empresas: 10, usuarios: 5, conciliacoes_por_mes: 50 } }]);
      const cobranca = { status: "active", plano: "padrao" as const, periodo: "mensal" as const, periodoAtualFim: null, cancelaNoFim: false };
      await montar(conta({ situacao: "ativo", plano: "padrao", cobranca }), { limites: { empresas: null, usuarios: null, conciliacoes: { usadas: 3, maximo: 50 } } });
      expect(cartao("Padrão")).toHaveTextContent("3 de 50 conciliações este mês");
      expect(within(cartao("Padrão")).getByText("10 empresas · 5 pessoas")).toBeInTheDocument();
    });

    it("ativo sem a cobrança da Stripe (o piloto ativado à mão) segue a tela de demonstração", async () => {
      await montar(conta({ situacao: "ativo", plano: "padrao" }));
      expect(screen.getByText("Plano atual", { selector: ".dash-rotulo" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Trocar forma de pagamento" })).toBeDisabled();
    });
  });
  describe("assinar (backend #180)", () => {
    const planos = () => within(screen.getByRole("list", { name: "Planos" })).getAllByRole("listitem");
    const cartao = (nome: string) => planos().find((item) => item.textContent?.includes(nome))!;
    const painel = () => screen.getByRole("region", { name: "Plano escolhido" });
    const abrir = (user: ReturnType<typeof userEvent.setup>, nome: string) => user.click(within(cartao(nome)).getByRole("button"));
    const fimEm = (horas: number) => {
      const fim = new Date(Date.now() + horas * 3_600_000);
      return { testeTerminaEm: fim.toISOString().slice(0, 10), fimDoTeste: fim.toISOString() };
    };

    it("com mais de 48 horas de teste, diz quando paga e vai para a Stripe", async () => {
      const user = userEvent.setup();
      let abrir!: (valor: unknown) => void;
      iniciarCheckout.mockReturnValue(new Promise((r) => (abrir = r)));
      const fim = fimEm(9 * 24);
      await montar(conta({ situacao: "teste", ...fim }));
      // a partir de 23/12 o fim (9 dias) cai em janeiro, e a data vem com o ano
      expect(painel()).toHaveTextContent(`Em ${formatarDiaCurto(fim.testeTerminaEm, new Date())}, quando o teste acaba.`);

      await user.click(within(painel()).getByRole("button", { name: "Assinar o Padrão" }));
      expect(iniciarCheckout).toHaveBeenCalledWith("padrao", "mensal");
      expect(within(painel()).getByRole("button", { name: "Abrindo a Stripe…" })).toBeDisabled();
      await act(async () => abrir({ ok: true, dados: { url: "https://checkout.stripe.com/c/pay/cs_test_1" } }));
      expect(assign).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_test_1");
    });

    it("leva o período escolhido", async () => {
      const user = userEvent.setup();
      iniciarCheckout.mockResolvedValue({ ok: true, dados: { url: "https://checkout.stripe.com/x" } });
      await montar(conta({ situacao: "teste", ...fimEm(9 * 24) }));
      await user.click(screen.getByRole("button", { name: "Anual" }));
      await abrir(user, "Essencial");
      await user.click(within(painel()).getByRole("button", { name: "Assinar o Essencial" }));
      expect(iniciarCheckout).toHaveBeenCalledWith("essencial", "anual");
    });

    const SEM_TESTE = "A cobrança é feita agora.";
    it("reavalia o aviso quando o teste cruza 48 horas entre abrir a tela e clicar", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-16T12:00:00-03:00"));
      const user = userEvent.setup();
      iniciarCheckout.mockResolvedValue({ ok: true, dados: { url: "https://checkout.stripe.com/x" } });
      await montar(conta({ ...fimEm(49) }));

      vi.setSystemTime(new Date("2026-11-16T14:00:00-03:00"));
      await user.click(within(painel()).getByRole("button", { name: "Assinar o Padrão" }));

      expect(iniciarCheckout).not.toHaveBeenCalled();
      expect(within(painel()).getByRole("button", { name: "Assinar e pagar agora" })).toBeEnabled();
    });

    it.each([
      ["com menos de 48 horas de teste", () => conta({ situacao: "teste", ...fimEm(47) }), `${SEM_TESTE} Os dias de teste que sobraram não ficam para depois.`],
      // sem teste em andamento, não há dias que sobraram
      ["com o teste encerrado", () => conta({ situacao: "teste_encerrado" }), SEM_TESTE],
      ["com a assinatura encerrada", () => conta({ situacao: "assinatura_encerrada" }), SEM_TESTE],
    ])("%s, avisa que cobra agora antes de chamar", async (_, montarConta, aviso) => {
      const user = userEvent.setup();
      iniciarCheckout.mockResolvedValue({ ok: true, dados: { url: "https://checkout.stripe.com/x" } });
      await montar(montarConta());
      await user.click(within(painel()).getByRole("button", { name: "Assinar o Padrão" }));
      expect(iniciarCheckout).not.toHaveBeenCalled();
      expect(within(painel()).getByRole("alert")).toHaveTextContent(aviso);
      await user.click(within(painel()).getByRole("button", { name: "Assinar e pagar agora" }));
      expect(iniciarCheckout).toHaveBeenCalledWith("padrao", "mensal");
    });

    it("dois cliques rápidos chamam uma vez", async () => {
      iniciarCheckout.mockReturnValue(new Promise(() => {}));
      await montar(conta({ situacao: "teste", ...fimEm(9 * 24) }));
      const botao = within(painel()).getByRole("button", { name: "Assinar o Padrão" });
      act(() => {
        botao.click();
        botao.click();
      });
      expect(iniciarCheckout).toHaveBeenCalledTimes(1);
    });

    it("a recusa aparece no cartão; o 409 relê a conta", async () => {
      const user = userEvent.setup();
      iniciarCheckout.mockResolvedValue({ ok: false, status: 409, erro: "A conta já tem uma assinatura." });
      await montar(conta({ situacao: "teste", ...fimEm(9 * 24) }));
      await user.click(within(painel()).getByRole("button", { name: "Assinar o Padrão" }));
      expect(within(painel()).getByRole("alert")).toHaveTextContent("A conta já tem uma assinatura.");
      expect(router.refresh).toHaveBeenCalled();
      expect(assign).not.toHaveBeenCalled();
      expect(within(painel()).getByRole("button", { name: "Assinar o Padrão" })).toBeEnabled();
    });

    it("um 503 mostra o texto da ação, sem reler", async () => {
      const user = userEvent.setup();
      iniciarCheckout.mockResolvedValue({ ok: false, status: 503, erro: "A assinatura não está disponível agora. Tente de novo mais tarde." });
      await montar(conta({ situacao: "teste", ...fimEm(9 * 24) }));
      await user.click(within(painel()).getByRole("button", { name: "Assinar o Padrão" }));
      expect(within(painel()).getByRole("alert")).toHaveTextContent("A assinatura não está disponível agora.");
      expect(router.refresh).not.toHaveBeenCalled();
    });

    it("Assinar que rejeita mostra o erro e libera o botão", async () => {
      const user = userEvent.setup();
      iniciarCheckout.mockRejectedValueOnce(new Error("Failed to fetch"));
      await montar(conta({ situacao: "teste", ...fimEm(9 * 24) }));
      await user.click(within(painel()).getByRole("button", { name: "Assinar o Padrão" }));

      expect(await within(painel()).findByRole("alert")).toHaveTextContent(SEM_SERVIDOR);
      expect(within(painel()).getByRole("button", { name: "Assinar o Padrão" })).toBeEnabled();
    });
  });

  describe("a volta da Stripe", () => {
    const ATIVO = conta({
      situacao: "ativo",
      plano: "padrao",
      cobranca: { status: "active", plano: "padrao", periodo: "mensal", periodoAtualFim: "2026-11-30", cancelaNoFim: false },
    });

    async function voltar(busca: string, inicial: Assinatura) {
      naUrl(busca);
      const pagina = await AssinaturaPage();
      const arvore = (assinatura: Assinatura) => (
        <ProvedorDaConta cobrancaHabilitada preferencias={null} assinatura={assinatura} papel="admin">
          {pagina}
        </ProvedorDaConta>
      );
      const tela = render(arvore(inicial));
      return { trocar: (assinatura: Assinatura) => tela.rerender(arvore(assinatura)) };
    }

    const avancar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

    it("confere a cada 3 s e só relê a página quando a conta muda", async () => {
      vi.useFakeTimers();
      const { trocar } = await voltar("?checkout=sucesso", conta({ situacao: "teste" }));
      expect(screen.getByRole("status")).toHaveTextContent("Confirmando seu pagamento…");
      await avancar(3000);
      expect(replaceState).toHaveBeenCalledWith(null, "", "/e/x/assinatura");
      expect(mudouAssinatura).toHaveBeenCalledWith("teste");
      expect(router.refresh).not.toHaveBeenCalled();
      mudouAssinatura.mockResolvedValueOnce(true);
      await avancar(3000);
      expect(router.refresh).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("status")).toHaveTextContent("Confirmando seu pagamento…");

      act(() => trocar(ATIVO));
      expect(screen.getByRole("status")).toHaveTextContent("Assinatura confirmada: plano Padrão, mensal.");
      await avancar(9000);
      expect(mudouAssinatura).toHaveBeenCalledTimes(2);
    });

    it("com a aba oculta pausa e, ao voltar, confere uma vez e retoma o ritmo lento após 30 s", async () => {
      vi.useFakeTimers();
      const oculto = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
      await voltar("?checkout=sucesso", conta({ situacao: "teste" }));
      await avancar(31_000);
      expect(mudouAssinatura).not.toHaveBeenCalled();
      expect(screen.getByRole("status")).toHaveTextContent("A Stripe ainda não confirmou o pagamento.");
      oculto.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
      await avancar(14999);
      expect(mudouAssinatura).toHaveBeenCalledTimes(1);
      await avancar(1);
      expect(mudouAssinatura).toHaveBeenCalledTimes(2);
    });

    it("não sobrepõe consultas e ignora a resposta se a confirmação já chegou", async () => {
      vi.useFakeTimers();
      let resolver!: (mudou: boolean) => void;
      mudouAssinatura.mockReturnValueOnce(new Promise<boolean>((res) => { resolver = res; }));
      const { trocar } = await voltar("?checkout=sucesso", conta({ situacao: "teste" }));
      await avancar(12000);
      expect(mudouAssinatura).toHaveBeenCalledTimes(1);
      act(() => trocar(ATIVO));
      resolver(true);
      await avancar(6000);
      expect(router.refresh).not.toHaveBeenCalled();
      expect(mudouAssinatura).toHaveBeenCalledTimes(1);
    });

    it("retoma depois de falha passageira e reduz o ritmo após 30 s", async () => {
      vi.useFakeTimers();
      mudouAssinatura.mockRejectedValueOnce(new Error("rede"));
      await voltar("?checkout=sucesso", conta({ situacao: "teste" }));
      await avancar(30_000);
      expect(screen.getByRole("status")).toHaveTextContent(
        "A Stripe ainda não confirmou o pagamento. Isso pode levar alguns minutos; esta tela mostra quando confirmar.",
      );
      const vezes = mudouAssinatura.mock.calls.length;
      expect(vezes).toBe(10);
      await avancar(9000);
      expect(mudouAssinatura).toHaveBeenCalledTimes(vezes);
      await avancar(6000);
      expect(mudouAssinatura).toHaveBeenCalledTimes(vezes + 1);
    });

    it("com o pagamento pendente e a cobrança criada, também confirma", async () => {
      vi.useFakeTimers();
      await voltar("?checkout=sucesso", { ...ATIVO, situacao: "pagamento_pendente" });
      expect(screen.getByRole("status")).toHaveTextContent("Assinatura confirmada: plano Padrão, mensal.");
    });

    it("com a conta já assinando, confirma na hora", async () => {
      vi.useFakeTimers();
      await voltar("?checkout=sucesso", ATIVO);
      expect(screen.getByRole("status")).toHaveTextContent("Assinatura confirmada: plano Padrão, mensal.");
      act(() => vi.advanceTimersByTime(6000));
      expect(router.refresh).not.toHaveBeenCalled();
    });

    describe("a comemoração (#300)", () => {
      beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-11-03T12:00:00-03:00"));
      });
      const janela = () => screen.getByRole("dialog", { name: "Assinatura confirmada" });

      it("assinando no teste: o plano, a primeira cobrança no fim dele e o que o plano libera", async () => {
        await voltar("?checkout=sucesso", conta({ ...ATIVO, cobranca: { ...ATIVO.cobranca!, status: "trialing", periodoAtualFim: "2026-11-17" } }));
        expect(janela().querySelector("picture source")).toHaveAttribute("srcset", "/mascotes/app-comemorar.webp");
        // o rótulo "Assinatura confirmada", acima dele, não conta como título (#734)
        expect(within(janela()).getAllByRole("heading")[0]).toHaveTextContent("O plano Padrão é seu.");
        expect(within(janela()).getByText("Você só paga em 17/11, quando o teste acaba. Até lá, nada muda: siga conciliando como antes.")).toBeInTheDocument();
        expect(within(janela()).getByText("Primeira cobrança")).toBeInTheDocument();
        expect(within(janela()).getByText("Mensal")).toBeInTheDocument();
        expect(within(janela()).getByText("Empresas clientes, cada uma com os seus extratos")).toBeInTheDocument();
        expect(within(janela()).getByRole("link", { name: "Começar uma conciliação" })).toHaveAttribute("href", "/conciliacoes/nova");
      });

      it("fora do teste: a cobrança já foi feita, e a próxima leva o ano quando é no ano seguinte", async () => {
        await voltar("?checkout=sucesso", conta({ ...ATIVO, cobranca: { ...ATIVO.cobranca!, periodo: "anual", periodoAtualFim: "2027-11-03" } }));
        expect(within(janela()).getByText("A primeira cobrança foi feita agora. O que você já fez continua aqui.")).toBeInTheDocument();
        expect(within(janela()).getByText("Próxima cobrança")).toBeInTheDocument();
        expect(within(janela()).getByText("03/11/2027")).toBeInTheDocument();
        expect(within(janela()).getByText("Anual")).toBeInTheDocument();
      });

      it("fecha e fica a linha de sempre; recarregar não repete, porque o sucesso sai da URL", async () => {
        const user = userEvent.setup();
        await voltar("?checkout=sucesso", ATIVO);
        await user.click(within(janela()).getByRole("button", { name: "Ver a assinatura" }));
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent("Assinatura confirmada: plano Padrão, mensal.");
        await waitFor(() => expect(replaceState).toHaveBeenCalledWith(null, "", "/e/x/assinatura"));
      });

      it("o X fecha também", async () => {
        const user = userEvent.setup();
        await voltar("?checkout=sucesso", ATIVO);
        await user.click(within(janela()).getByRole("button", { name: "Fechar" }));
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      });

      it("com o pagamento pendente, não comemora", async () => {
        await voltar("?checkout=sucesso", { ...ATIVO, situacao: "pagamento_pendente" });
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      });

      it("sem a volta da Stripe, não abre", async () => {
        await voltar("", ATIVO);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      });
    });

    it("cancelado: diz que nada foi cobrado", async () => {
      await voltar("?checkout=cancelado", conta({ situacao: "teste" }));
      expect(screen.getByRole("status")).toHaveTextContent("Você voltou sem assinar. Nada foi cobrado.");
      await waitFor(() => expect(replaceState).toHaveBeenCalledWith(null, "", "/e/x/assinatura"));
    });
  });

  describe("o portal da Stripe", () => {
    const cobranca = { status: "active", plano: "padrao" as const, periodo: "mensal" as const, periodoAtualFim: "2026-12-14", cancelaNoFim: false };
    const assinante = conta({ situacao: "ativo", plano: "padrao", cobranca });
    const painel = () => screen.getByRole("region", { name: "Plano escolhido" });

    it("o admin abre o portal na mesma aba, e um segundo clique não pede outro", async () => {
      const user = userEvent.setup();
      let abrir!: (valor: unknown) => void;
      abrirPortal.mockReturnValue(new Promise((r) => (abrir = r)));
      await montar(assinante);
      await user.click(within(painel()).getByRole("button", { name: "Gerenciar assinatura" }));
      const abrindo = within(painel()).getByRole("button", { name: "Abrindo a Stripe…" });
      expect(abrindo).toBeDisabled();
      await act(async () => abrir({ ok: true, dados: { url: "https://billing.stripe.com/p/session/test_1" } }));
      expect(abrirPortal).toHaveBeenCalledTimes(1);
      expect(assign).toHaveBeenCalledWith("https://billing.stripe.com/p/session/test_1");
    });

    it("quem não é admin lê que só o administrador gerencia, sem o botão", async () => {
      await montar(assinante, { papel: "gestor" });
      expect(painel()).toHaveTextContent("Só o administrador do escritório gerencia a assinatura.");
      expect(within(painel()).queryByRole("button", { name: "Gerenciar assinatura" })).not.toBeInTheDocument();
    });

    it("sem assinatura para gerenciar (409), mostra o texto do backend e relê o /me", async () => {
      const user = userEvent.setup();
      abrirPortal.mockResolvedValue({ ok: false, status: 409, erro: "Sua conta ainda não tem assinatura para gerenciar." });
      await montar(assinante);
      await user.click(within(painel()).getByRole("button", { name: "Gerenciar assinatura" }));
      expect(within(painel()).getByRole("alert")).toHaveTextContent("Sua conta ainda não tem assinatura para gerenciar.");
      expect(router.refresh).toHaveBeenCalled();
      expect(assign).not.toHaveBeenCalled();
      expect(within(painel()).getByRole("button", { name: "Gerenciar assinatura" })).toBeEnabled();
    });
  });

  describe("o código de ativação", () => {
    const campo = () => screen.queryByText("Tenho um código de ativação");
    const cobranca = { status: "active", plano: "padrao" as const, periodo: "mensal" as const, periodoAtualFim: "2026-12-14", cancelaNoFim: false };

    it("desliga o código de ativação na conta inativa sem bloquear checkout", async () => {
      await montar(conta({ situacao: "teste" }), { contaInativa: true });

      expect(screen.queryByText("Tenho um código de ativação")).not.toBeInTheDocument();
      expect(screen.getByText(/Conta inativa: você pode consultar e exportar/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Assinar o Padrão" })).toBeEnabled();
    });

    it("a conta sem plano assina por aqui, sem falar em conciliar de novo (#636)", async () => {
      precos.atuais = CATALOGO;
      await montar(conta({ situacao: "sem_plano" }));
      expect(screen.getByRole("button", { name: "Assinar o Padrão" })).toBeEnabled();
      expect(screen.getByText("Para assinar")).toBeInTheDocument();
      expect(screen.queryByText("Para conciliar de novo")).not.toBeInTheDocument();
    });

    it("abre no plano escolhido na landing, se a conta ainda não tem um (#636)", async () => {
      precos.atuais = CATALOGO;
      lembrarPlano("avancado");
      const tela = await montar(conta({ situacao: "sem_plano" }));
      expect(screen.getByRole("button", { name: "Assinar o Avançado" })).toBeEnabled();
      tela.unmount();
      await montar(conta({ situacao: "teste", plano: "essencial" }));
      expect(screen.getByRole("button", { name: "Assinar o Essencial" })).toBeInTheDocument();
      sessionStorage.clear();
    });

    it.each(["sem_plano", "teste", "teste_encerrado"] as const)("aparece para o admin em %s, sem assinatura na Stripe", async (situacao) => {
      await montar(conta({ situacao }));
      expect(campo()).toBeInTheDocument();
    });

    // nas outras, a rota responde 409 (nota do backend #284)
    it("some com assinatura na Stripe, mesmo encerrada ou no teste, e para quem não é admin", async () => {
      const casos = [
        conta({ situacao: "ativo", plano: "padrao", cobranca }),
        conta({ situacao: "pagamento_pendente", plano: "padrao", cobranca: { ...cobranca, status: "past_due" } }),
        conta({ situacao: "assinatura_encerrada", plano: "padrao", cobranca: { ...cobranca, status: "canceled" } }),
        conta({ situacao: "assinatura_encerrada", plano: "padrao" }),
        conta({ situacao: "teste", plano: "padrao", cobranca: { ...cobranca, status: "trialing" } }),
      ];
      for (const assinatura of casos) {
        const tela = await montar(assinatura);
        expect(campo()).not.toBeInTheDocument();
        tela.unmount();
      }
      await montar(conta({ situacao: "teste" }), { papel: "gestor" });
      expect(campo()).not.toBeInTheDocument();
    });

    it("ativa o código, avisa o plano e o prazo, limpa o campo e relê o /me", async () => {
      const user = userEvent.setup();
      resgatarCodigo.mockResolvedValue({ ok: true, dados: { plano: "avancado", ate: "2030-03-01" } });
      await montar(conta({ situacao: "teste_encerrado" }));
      await user.click(screen.getByText("Tenho um código de ativação"));
      const entrada = screen.getByLabelText("Código de ativação");
      await user.type(entrada, " PILOTO-2026 ");
      await user.click(screen.getByRole("button", { name: "Ativar" }));
      expect(resgatarCodigo).toHaveBeenCalledWith(" PILOTO-2026 ");
      expect(await screen.findByText("Plano Avançado liberado até 01/03/2030.")).toBeInTheDocument();
      expect(entrada).toHaveValue("");
      expect(router.refresh).toHaveBeenCalled();
      // o código não vai para a URL
      expect(replaceState).not.toHaveBeenCalled();
    });

    it("um código recusado mostra o motivo no campo; o 409 não relê o /me, para a mensagem ficar", async () => {
      const user = userEvent.setup();
      resgatarCodigo.mockResolvedValueOnce({ ok: false, status: 422, erro: "Código inválido, expirado ou já usado." });
      await montar(conta({ situacao: "teste" }));
      await user.click(screen.getByText("Tenho um código de ativação"));
      await user.type(screen.getByLabelText("Código de ativação"), "ERRADO");
      await user.click(screen.getByRole("button", { name: "Ativar" }));
      expect(screen.getByRole("alert")).toHaveTextContent("Código inválido, expirado ou já usado.");
      expect(screen.getByLabelText("Código de ativação")).toHaveAttribute("aria-invalid", "true");
      const erro = screen.getByRole("alert");
      expect(erro).toHaveClass("campo-erro");
      expect(screen.getByLabelText("Código de ativação")).toHaveAttribute("aria-describedby", erro.id);
      expect(router.refresh).not.toHaveBeenCalled();
      resgatarCodigo.mockResolvedValueOnce({ ok: false, status: 409, erro: "Sua conta já está ativa." });
      await user.click(screen.getByRole("button", { name: "Ativar" }));
      expect(screen.getByRole("alert")).toHaveTextContent("Sua conta já está ativa.");
      expect(router.refresh).not.toHaveBeenCalled();
      expect(screen.getByText("Tenho um código de ativação")).toBeInTheDocument();
    });
    it("se o /me relido trouxer o piloto ativo sem Stripe, a tela vira a demonstração e o aviso fica", async () => {
      const user = userEvent.setup();
      resgatarCodigo.mockResolvedValue({ ok: true, dados: { plano: "avancado", ate: "2030-03-01" } });
      const pagina = await AssinaturaPage();
      const tela = (assinatura: Assinatura) => (
        <ProvedorDaConta cobrancaHabilitada preferencias={null} assinatura={assinatura} papel="admin" limites={null}>
          {pagina}
        </ProvedorDaConta>
      );
      const { rerender } = render(tela(conta({ situacao: "teste" })));
      await user.click(screen.getByText("Tenho um código de ativação"));
      await user.type(screen.getByLabelText("Código de ativação"), "PILOTO-2026");
      await user.click(screen.getByRole("button", { name: "Ativar" }));
      const aviso = await screen.findByText("Plano Avançado liberado até 01/03/2030.");
      // o refresh() trouxe a conta ativa, sem cobrança na Stripe: a tela de demonstração
      rerender(tela(conta({ situacao: "ativo", plano: "avancado" })));
      expect(screen.getByRole("note")).toHaveTextContent(AVISO);
      // o mesmo nó, não um novo: a região viva não é remontada
      expect(screen.getByText("Plano Avançado liberado até 01/03/2030.")).toBe(aviso);
    });
  });

  describe("o seletor de período segue o catálogo", () => {
    it("sem o mensal no catálogo, abre no primeiro período que veio, sem folha indisponível", async () => {
      precos.atuais = CATALOGO.filter((p) => p.periodo === "anual");
      await montar(conta({ situacao: "teste" }));
      expect(screen.queryByText("Indisponível neste período")).not.toBeInTheDocument();
      expect(screen.getAllByText("R$ 3.050,00").length).toBeGreaterThan(0);
    });

    const grupo = () => screen.queryByRole("group", { name: "Período da cobrança" });
    const so = (...periodos: string[]) => CATALOGO.filter((p) => periodos.includes(p.periodo));

    it("com só o mensal, o seletor some e as folhas mostram o mensal", async () => {
      precos.atuais = so("mensal");
      await montar(conta({ situacao: "teste" }));
      expect(grupo()).not.toBeInTheDocument();
      expect(screen.getAllByText("R$ 299,00").length).toBeGreaterThan(0);
    });

    it("com mensal e anual, só os dois, sem 'Ver outros períodos'", async () => {
      precos.atuais = so("mensal", "anual");
      await montar(conta({ situacao: "teste" }));
      expect(within(grupo()!).getAllByRole("button").map((b) => b.textContent)).toEqual(["Mensal", "Anual"]);
      expect(screen.queryByRole("button", { name: "Ver outros períodos" })).not.toBeInTheDocument();
    });

    it("com os quatro, 'Ver outros períodos' mostra o trimestral e o semestral", async () => {
      const user = userEvent.setup();
      await montar(conta({ situacao: "teste" }));
      await user.click(screen.getByRole("button", { name: "Ver outros períodos" }));
      expect(within(grupo()!).getAllByRole("button").map((b) => b.textContent)).toEqual(["Mensal", "Trimestral", "Semestral", "Anual"]);
    });

    it("quem assina num período que o catálogo não vende mais vê o mensal", async () => {
      precos.atuais = so("mensal");
      const cobranca = { status: "active", plano: "padrao" as const, periodo: "anual" as const, periodoAtualFim: "2026-12-14", cancelaNoFim: false };
      await montar(conta({ situacao: "ativo", plano: "padrao", cobranca }));
      expect(screen.queryByText("Indisponível neste período")).not.toBeInTheDocument();
    });
  });
});
