import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ArrowRight } from "lucide-react";
import { Cabecalho } from "./cabecalho";
import { Shell } from "./shell";
import { guardarPorGravar, voltouAoLoginSemSair } from "@/lib/sessao-vencida";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
}));

const sair = vi.fn(async () => {});
vi.mock("../../../(auth)/acoes", () => ({
  sair: () => sair(),
  salvarPreferencias: async () => true,
}));

vi.mock("@/lib/mock-data", () => ({
  formatarMoeda: (valor: number) =>
    valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
}));

vi.mock("./conciliacoes/acoes", () => ({
  // a mesma promessa em outra montagem: a barra lê de novo
  carregarAvisos: async () => ({ ok: true, dados: [] }),
  toleranciaDaUltimaConciliacao: async () => null,
  carregarRegras: async () => ({ ok: false, status: 404, erro: "Not Found" }),
}));

// os avisos têm teste próprio
const AVISOS = Promise.resolve({ ok: true as const, dados: [] });
const EMAIL = "financeiro@telhacerta.com.br";

describe("Shell", () => {
  beforeEach(() => {
    sair.mockClear();
  });

  it("põe o conteúdo dentro do menu lateral e da barra superior", async () => {
    render(
      <Shell avisos={AVISOS} email={EMAIL} empresa="Telha Certa Ltda" temSenha papel="admin" preferencias={null}>
        conteúdo autenticado
      </Shell>,
    );

    expect(await screen.findByText("conteúdo autenticado")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Seções do app" })).toBeInTheDocument();
    expect(screen.getByLabelText("Buscar lançamento")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Avisos 0" })).toBeInTheDocument();
  });

  it("a aba leva o nome da tela e o da empresa ativa (#714)", async () => {
    render(
      <Shell avisos={AVISOS} email={EMAIL} empresa="Telha Certa Ltda" nomeDaConta="Escritório Contábil Ltda" temSenha papel="admin" preferencias={null}>
        conteúdo
      </Shell>,
    );
    await screen.findByText("conteúdo");
    expect(document.title).toBe("Conciliações · Telha Certa Ltda");
  });

  it("marca que a pessoa estava no app, e Sair apaga o texto por gravar desta aba", async () => {
    guardarPorGravar(EMAIL, { "a#1": "Tarifa do banco." });
    const user = userEvent.setup();
    render(
      <Shell avisos={AVISOS} email={EMAIL} empresa="Telha Certa Ltda" temSenha papel="admin" preferencias={null}>
        conteúdo
      </Shell>,
    );
    expect(voltouAoLoginSemSair()).toBe(true);
    expect(sessionStorage.getItem("ledgr:por-gravar")).not.toBeNull();
    await user.click(await screen.findByRole("button", { name: /Financeiro/ }));
    await user.click(screen.getByRole("button", { name: "Sair" }));
    expect(sair).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem("ledgr:por-gravar")).toBeNull();
  });

  it("avisa quando não deu para sair, numa janela do app, e a sessão continua aberta", async () => {
    const alerta = vi.spyOn(window, "alert").mockImplementation(() => {});
    sair.mockRejectedValueOnce(new Error("Failed to fetch"));
    const user = userEvent.setup();
    render(
      <Shell avisos={AVISOS} email={EMAIL} empresa="Telha Certa Ltda" temSenha papel="admin" preferencias={null}>
        conteúdo
      </Shell>,
    );
    await user.click(await screen.findByRole("button", { name: /Financeiro/ }));
    await user.click(screen.getByRole("button", { name: "Sair" }));

    const janela = await screen.findByRole("dialog", { name: "Não foi possível sair agora" });
    expect(janela.closest(".app-shell")).not.toBeNull(); // só ali valem o tema escuro e a fonte dos títulos
    const aviso = within(janela);
    expect(aviso.getByRole("alert")).toHaveTextContent("A sua sessão continua aberta. Recarregue a página e tente de novo.");
    expect(alerta).not.toHaveBeenCalled();
    alerta.mockRestore();

    // pelo teclado: o foco já está no Fechar, e volta ao nome da conta, porque o Esc fecha também o menu do Sair
    expect(aviso.getByRole("button", { name: "Fechar" })).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Não foi possível sair agora" })).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Financeiro/ })).toHaveFocus();
  });

  it("o redirect com que a action termina não é falha: nada de aviso enquanto a página troca", async () => {
    sair.mockRejectedValueOnce(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" }));
    const user = userEvent.setup();
    render(
      <Shell avisos={AVISOS} email={EMAIL} empresa="Telha Certa Ltda" temSenha papel="admin" preferencias={null}>
        conteúdo
      </Shell>,
    );
    await user.click(await screen.findByRole("button", { name: /Financeiro/ }));
    await user.click(screen.getByRole("button", { name: "Sair" }));
    await act(async () => {});
    expect(screen.queryByRole("dialog", { name: "Não foi possível sair agora" })).not.toBeInTheDocument();
  });

  it("encerra a sessão pelo servidor", async () => {
    const user = userEvent.setup();
    render(
      <Shell avisos={AVISOS} email={EMAIL} empresa="Telha Certa Ltda" temSenha papel="admin" preferencias={null}>
        conteúdo
      </Shell>,
    );

    // o Sair mora no menu da conta, no rodapé do menu lateral
    await user.click(await screen.findByRole("button", { name: /Financeiro/ }));
    await user.click(screen.getByRole("button", { name: "Sair" }));

    // quem apaga o cookie httpOnly e redireciona é a Server Action
    expect(sair).toHaveBeenCalled();
  });

  it("puts the session's empresa at the start of every screen's header", async () => {
    render(
      <Shell avisos={AVISOS} email={EMAIL} empresa="Telha Certa Ltda" temSenha papel="admin" preferencias={null}>
        <Cabecalho titulo="Extratos" contexto={["2 arquivos"]} />
      </Shell>,
    );

    expect(await screen.findByText("Telha Certa Ltda · 2 arquivos")).toBeInTheDocument();
  });

  it("desenha os ícones do menu e das telas com o traço do guia (1,75)", async () => {
    const { container } = render(
      <Shell avisos={AVISOS} email={EMAIL} empresa="Telha Certa Ltda" temSenha papel="admin" preferencias={null}>
        <ArrowRight data-testid="icone-da-tela" />
      </Shell>,
    );

    expect(await screen.findByTestId("icone-da-tela")).toHaveAttribute("stroke-width", "1.75");
    const icones = [...container.querySelectorAll("svg.lucide")];
    expect(icones.length).toBeGreaterThan(5);
    for (const icone of icones) expect(icone).toHaveAttribute("stroke-width", "1.75");
  });

  it("o cabeçalho mostra a empresa ativa e o cartão do usuário, o nome da conta", async () => {
    render(
      <Shell avisos={AVISOS} email={EMAIL} empresa="Mercado Ltda" nomeDaConta="Escritório Contábil Ltda" temSenha papel="admin" preferencias={null}>
        <Cabecalho titulo="Extratos" contexto={[]} />
      </Shell>,
    );

    const menu = await screen.findByRole("navigation", { name: "Seções do app" });
    expect(screen.getAllByText("Mercado Ltda").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Escritório Contábil Ltda").length).toBeGreaterThan(0);
    // o nome da empresa ativa não está no cartão do usuário, que fica fora do <nav>
    expect(menu).not.toHaveTextContent("Mercado Ltda");
  });

  it("sem nomeDaConta, o cartão do usuário usa o nome da empresa, como antes", async () => {
    render(
      <Shell avisos={AVISOS} email={EMAIL} empresa="Telha Certa Ltda" temSenha papel="admin" preferencias={null}>
        conteúdo
      </Shell>,
    );

    expect((await screen.findAllByText("Telha Certa Ltda")).length).toBeGreaterThan(0);
  });
});
