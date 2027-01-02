import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { chaveDoDono } from "@/lib/chave-do-dono";
import { cartaoVaiParaEsquerda, desvioDaRolagem, Tutorial } from "./tutorial";
import { ProvedorDaConta } from "../conta";
import { abrirTutorial } from "@/lib/eventos";
import { TUTORIAIS } from "./roteiros";
import { BoasVindas } from "../visao-geral/boas-vindas";
import { PREFERENCIAS_VAZIAS, TELAS_DO_TUTORIAL } from "@/lib/preferencias";
import { salvarPreferencias } from "../../../../(auth)/acoes";

vi.mock("../../../../(auth)/acoes", () => ({ salvarPreferencias: vi.fn(async () => true) }));

const esperar = () => new Promise((r) => setTimeout(r, 20));
const mascoteAtras = () => document.querySelector(".tutorial-mascote-atras")?.getAttribute("src");
const EMAIL = "ana@example.com";
const dispensadosNoNavegador = (email = EMAIL) =>
  JSON.parse(window.localStorage.getItem(chaveDoDono("ledgr:preferencias", email)) ?? "null")?.tutoriaisDispensados;

// a tela de Extratos sem o painel do arquivo: o terceiro passo do tutorial não tem alvo
const TELA = (
  <>
    <div data-tutorial="filtros">filtros</div>
    <div data-tutorial="arquivos">arquivos</div>
  </>
);

function montar(conteudo = TELA, espera?: number) {
  return render(
    <ProvedorDaConta email={EMAIL} preferencias={null}>
      {conteudo}
      <button>fora</button>
      <Tutorial tela="extratos" atraso={0} espera={espera} />
    </ProvedorDaConta>,
  );
}

describe("Tutorial", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("abre sozinho na primeira visita e destaca o alvo do passo", async () => {
    montar();
    expect(await screen.findByRole("dialog", { name: "Ache o que pede atenção." })).toBeInTheDocument();
    // o destaque entra num efeito depois do cartão: numa máquina lenta, um instante depois
    await waitFor(() => expect(screen.getByText("filtros")).toHaveAttribute("data-tutorial-ativo"));
  });

  it("só entram os passos do que está na tela, e o destaque anda com eles", async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByRole("dialog");
    expect(screen.getByText("Extratos · 1 de 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Próximo" }));
    expect(screen.getByRole("dialog", { name: "Um maço por conciliação." })).toBeInTheDocument();
    expect(screen.getByText("Extratos · 2 de 2")).toBeInTheDocument();
    expect(screen.getByText("filtros")).not.toHaveAttribute("data-tutorial-ativo");
    await waitFor(() => expect(screen.getByText("arquivos")).toHaveAttribute("data-tutorial-ativo"));
  });

  it("no último passo, Entendi fecha", async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Próximo" }));
    await user.click(screen.getByRole("button", { name: "Entendi" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each([
    { temPainel: false, podeJustificar: false, etapas: [] },
    { temPainel: true, podeJustificar: false, etapas: ["Lançamento em foco", "Fixado", "Abrir detalhe"] },
    { temPainel: true, podeJustificar: true, etapas: ["Lançamento em foco", "Fixado", "Justificar", "Abrir detalhe"] },
  ])("o tutorial da comparação acompanha o painel ($temPainel) e o botão ($podeJustificar)", async ({ temPainel, podeJustificar, etapas }) => {
    const user = userEvent.setup();
    render(
      <ProvedorDaConta preferencias={null}>
        <div data-tutorial="filtros" />
        {temPainel && (
          <aside data-tutorial="painel">
            Painel da comparação
            {podeJustificar && <button data-tutorial="justificar">Justificar</button>}
          </aside>
        )}
        <Tutorial tela="comparacao" atraso={0} />
      </ProvedorDaConta>,
    );
    await screen.findByRole("dialog", { name: "Escolha o que ver." });
    for (const nome of etapas) {
      await user.click(screen.getByRole("button", { name: "Próximo" }));
      expect(screen.getByRole("dialog", { name: nome })).toBeInTheDocument();
      const alvo = nome === "Justificar" ? screen.getByRole("button", { name: "Justificar" }) : screen.getByRole("complementary");
      await waitFor(() => expect(alvo).toHaveAttribute("data-tutorial-ativo"));
    }
    await user.click(screen.getByRole("button", { name: "Entendi" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("Esc fecha, devolve o foco e o tutorial não abre mais sozinho, nem numa sessão nova", async () => {
    const user = userEvent.setup();
    const { unmount } = montar();
    const origem = screen.getByRole("button", { name: "fora" });
    origem.focus();
    await screen.findByRole("dialog");
    const tutorialAoVoltar = vi.fn(() => screen.queryByRole("dialog"));
    origem.addEventListener("focus", tutorialAoVoltar, { once: true });
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(origem).toHaveFocus();
    expect(tutorialAoVoltar).toHaveReturnedWith(null);
    expect(document.querySelector("[data-tutorial-ativo]")).toBeNull();
    unmount();

    // abrir já conta como visto: só esta tela, sem a caixa marcada
    expect(dispensadosNoNavegador()).toEqual(["extratos"]);
    window.sessionStorage.clear();
    montar();
    await esperar();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each([false, true])("outra pessoa vê o tutorial da Visão geral na mesma aba (dispensado: %s)", async (dispensar) => {
    const user = userEvent.setup();
    const montarVisaoGeral = (email: string) => render(
      <ProvedorDaConta email={email} preferencias={{ ...PREFERENCIAS_VAZIAS, boasVindasVista: true }}>
        <div data-tutorial="estado-do-mes">Estado do mês</div>
        <Tutorial tela="visao-geral" atraso={0} />
      </ProvedorDaConta>,
    );

    const primeira = montarVisaoGeral(EMAIL.toUpperCase());
    await screen.findByRole("dialog");
    if (dispensar) await user.click(screen.getByLabelText("Não mostrar mais tutoriais"));
    await user.click(screen.getByRole("button", { name: "Pular" }));
    primeira.unmount();

    const segunda = montarVisaoGeral(EMAIL);
    await esperar();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    segunda.unmount();

    montarVisaoGeral("bia@example.com");
    expect(await screen.findByRole("dialog", { name: "O mês em um número." })).toBeInTheDocument();
  });

  it("ao trocar de e-mail com o cartão aberto, a caixa marcada fica com quem o abriu", async () => {
    const user = userEvent.setup();
    const tela = (email: string) => (
      <ProvedorDaConta email={email} preferencias={null}>
        {TELA}
        <Tutorial tela="extratos" atraso={0} />
      </ProvedorDaConta>
    );
    const { rerender, unmount } = render(tela(EMAIL));
    await screen.findByRole("dialog");
    await user.click(screen.getByLabelText("Não mostrar mais tutoriais"));

    window.localStorage.setItem(
      "ledgr:preferencias:bia@example.com",
      JSON.stringify({ tutoriaisDispensados: ["extratos"], roteiroDispensado: false }),
    );
    rerender(tela("bia@example.com"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    unmount();
    expect(dispensadosNoNavegador("bia@example.com")).toEqual(["extratos"]);
  });

  it("espera a tela carregar: abre quando o alvo aparece, já com o destaque", async () => {
    montar(<div id="vazio" />);
    await esperar();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const alvo = document.createElement("div");
    alvo.setAttribute("data-tutorial", "filtros");
    document.getElementById("vazio")!.append(alvo);
    expect(await screen.findByRole("dialog", { name: "Ache o que pede atenção." })).toBeInTheDocument();
    await waitFor(() => expect(alvo).toHaveAttribute("data-tutorial-ativo"));
  });

  it("numa tela vazia não abre sozinho nem conta como visto: espera uma visita com conteúdo", async () => {
    const { unmount } = montar(<p>Nenhum extrato carregado ainda.</p>, 30);
    await new Promise((r) => setTimeout(r, 80));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    unmount();
    montar();
    expect(await screen.findByRole("dialog", { name: "Ache o que pede atenção." })).toBeInTheDocument();
  });

  it("numa tela vazia, o ? mostra todos os passos, sem destaque", async () => {
    montar(<p>Nenhum extrato carregado ainda.</p>, 30);
    act(() => abrirTutorial());
    expect(await screen.findByRole("dialog", { name: "Ache o que pede atenção." })).toBeInTheDocument();
    expect(screen.getByText("Extratos · 1 de 3")).toBeInTheDocument();
    expect(document.querySelector(".tutorial-destaque")).not.toBeVisible();
  });

  it("o véu tem um buraco no alvo, com folga e cantos redondos, e some ao fechar", async () => {
    const user = userEvent.setup();
    montar(
      <div
        data-tutorial="filtros"
        ref={(alvo) => {
          if (alvo) {
            alvo.getBoundingClientRect = () => ({ top: 100, left: 40, width: 300, height: 50 }) as DOMRect;
          }
        }}
      />,
    );
    await screen.findByRole("dialog");
    const recorte = document.querySelector<HTMLElement>(".tutorial-destaque")!;
    await waitFor(() => expect(recorte).toBeVisible());
    const caminho = recorte.style.clipPath;
    expect(caminho).toMatch(/^path\(evenodd,\s*"/);
    const buraco = caminho.split(/[Zz]\s*(?=M)/)[1] ?? "";
    // Com folga de 8 e raio de 20, o buraco vai de (32, 92) a (348, 158).
    expect(buraco).toMatch(/^M\s*52\s+92\s*h/);
    const lados = [...buraco.matchAll(/([hv])\s*(-?\d+(?:\.\d+)?)/g)];
    expect(lados.map(([, eixo, medida]) => [eixo, Number(medida)])).toEqual([
      ["h", 276], ["v", 26], ["h", -276], ["v", -26],
    ]);
    const raios = [...buraco.matchAll(/a\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/g)];
    expect(raios.map(([, rx, ry]) => [Number(rx), Number(ry)])).toEqual([
      [20, 20], [20, 20], [20, 20], [20, 20],
    ]);
    await user.click(screen.getByRole("button", { name: "Pular" }));
    expect(document.querySelector(".tutorial-destaque")).toBeNull();
  });

  it("Esc fecha mesmo com o foco fora do cartão", async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByRole("dialog");
    screen.getByRole("button", { name: "fora" }).focus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("com a caixa marcada, nenhum tutorial abre mais sozinho, em tela nenhuma", async () => {
    const user = userEvent.setup();
    const { unmount } = montar();
    await screen.findByRole("dialog");
    await user.click(screen.getByLabelText("Não mostrar mais tutoriais"));
    await user.click(screen.getByRole("button", { name: "Pular" }));
    unmount();
    expect(dispensadosNoNavegador()).toEqual([...TELAS_DO_TUTORIAL]);
    render(
      <ProvedorDaConta email={EMAIL} preferencias={null}>
        <div data-tutorial="filtros" />
        <Tutorial tela="comparacao" atraso={0} />
      </ProvedorDaConta>,
    );
    await esperar();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("com a caixa marcada, sair da tela sem fechar o cartão também dispensa", async () => {
    const user = userEvent.setup();
    const { unmount } = montar();
    await screen.findByRole("dialog");
    await user.click(screen.getByLabelText("Não mostrar mais tutoriais"));
    unmount();
    expect(dispensadosNoNavegador()).toEqual([...TELAS_DO_TUTORIAL]);
  });

  it("o cartão fica acima do painel do detalhe da linha, senão o clique cai no fundo dele", () => {
    const css = readFileSync("app/globals.css", "utf8");
    const z = (seletor: string) => Number(css.split(`\n${seletor} {`)[1].match(/z-index: (\d+)/)![1]);
    expect(z(".tutorial-envelope")).toBeGreaterThan(z(".painel-lateral"));
    expect(z(".tutorial-destaque")).toBeGreaterThan(z(".painel-lateral"));
  });

  it("o botão ? reabre mesmo dispensado", async () => {
    window.localStorage.setItem(
      `ledgr:preferencias:${EMAIL}`,
      JSON.stringify({ tutoriaisDispensados: ["extratos"], roteiroDispensado: false }),
    );
    montar();
    await esperar();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    act(() => abrirTutorial());
    expect(await screen.findByRole("dialog", { name: "Ache o que pede atenção." })).toBeInTheDocument();
  });

  it("cada passo traz o seu mascote, atrás do cartão e fora dele", async () => {
    const user = userEvent.setup();
    montar();
    const cartao = await screen.findByRole("dialog");
    expect(cartao.querySelector("img")).toBeNull();
    expect(mascoteAtras()).toContain("mascote-dupla");
    await user.click(screen.getByRole("button", { name: "Próximo" }));
    expect(mascoteAtras()).toContain("mascote-arquivo");
  });

  it("o passo sem mascote próprio fica com o da tela", async () => {
    const [primeiro] = TUTORIAIS.extratos.passos;
    const { mascote } = primeiro;
    delete primeiro.mascote;
    try {
      montar();
      await screen.findByRole("dialog");
      expect(mascoteAtras()).toContain("mascote-arquivo");
    } finally {
      primeiro.mascote = mascote;
    }
  });

  it("com o cartão na largura toda, o alvo rola para acima do cartão e do mascote", async () => {
    const caixa = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 500, left: 0, width: 700, height: 200 } as DOMRect);
    const posicao = vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockReturnValue(-84);
    try {
      montar();
      await waitFor(() => expect(screen.getByText("filtros")).toHaveAttribute("data-tutorial-ativo"));
      // a janela do jsdom tem 768 de altura: 268 do cartão, 84 do mascote e a folga de 16
      expect(screen.getByText("filtros").style.scrollMarginBottom).toBe("368px");
    } finally {
      caixa.mockRestore();
      posicao.mockRestore();
    }
  });

  it("o cartão vai para a esquerda quando cobriria o alvo à direita", async () => {
    const caixa = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return (this.matches("[data-tutorial]")
        ? { top: 300, bottom: 700, left: 600, right: 1000, width: 400, height: 400 }
        : { top: 454, bottom: 744, left: 560, right: 1000, width: 440, height: 290 }) as DOMRect;
    });
    try {
      montar();
      await waitFor(() => expect(document.querySelector(".tutorial-envelope")).toHaveAttribute("data-lado", "esquerda"));
    } finally {
      caixa.mockRestore();
    }
  });

  describe("o lado do cartão, numa tela de 1024 por 768", () => {
    const cartao = { top: 454, width: 440, height: 290 };
    const mascote = { acima: 128, largura: 240 };

    it("sai da direita quando o alvo está embaixo do cartão", () => {
      const alvo = { top: 300, bottom: 700, left: 600, right: 1000 };
      expect(cartaoVaiParaEsquerda(alvo, cartao, mascote)).toBe(true);
    });

    it("sai da direita quando só o mascote cobre o alvo", () => {
      const alvo = { top: 340, bottom: 440, left: 800, right: 1000 };
      expect(cartaoVaiParaEsquerda(alvo, cartao, mascote)).toBe(true);
    });

    it("fica à direita quando o alvo está livre, à esquerda ou acima do mascote", () => {
      expect(cartaoVaiParaEsquerda({ top: 300, bottom: 700, left: 40, right: 440 }, cartao, mascote)).toBe(false);
      expect(cartaoVaiParaEsquerda({ top: 40, bottom: 300, left: 600, right: 1000 }, cartao, mascote)).toBe(false);
    });

    it("fica à direita quando o outro canto cobriria quase o mesmo", () => {
      expect(cartaoVaiParaEsquerda({ top: 500, bottom: 700, left: 24, right: 1000 }, cartao, mascote)).toBe(false);
      expect(cartaoVaiParaEsquerda({ top: 500, bottom: 700, left: 200, right: 1000 }, cartao, mascote)).toBe(false);
    });

    it("já à esquerda, só volta quando ali cobre o alvo: não pula de lado à toa", () => {
      expect(cartaoVaiParaEsquerda({ top: 40, bottom: 300, left: 600, right: 1000 }, cartao, mascote, true)).toBe(true);
      expect(cartaoVaiParaEsquerda({ top: 500, bottom: 700, left: 24, right: 440 }, cartao, mascote, true)).toBe(false);
    });

    it("prevê onde o alvo para, para escolher o lado antes de a página rolar", () => {
      const altura = vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(5000);
      expect(desvioDaRolagem(200, 300, 100, 700)).toBe(0);
      expect(desvioDaRolagem(900, 1000, 100, 700)).toBe(-300);
      expect(desvioDaRolagem(900, 1900, 100, 700)).toBe(-800); // não cabe: fica com o começo à vista
      expect(desvioDaRolagem(-50, 50, 100, 700)).toBe(0); // já no topo, a página não rola mais
      altura.mockRestore();
    });

    it("fica onde está com o cartão na largura toda", () => {
      const alvo = { top: 300, bottom: 700, left: 600, right: 1000 };
      expect(cartaoVaiParaEsquerda(alvo, { ...cartao, width: 700 }, mascote)).toBe(false);
    });
  });

  it("o mascote só anima para quem não pediu menos movimento", () => {
    const css = readFileSync("app/globals.css", "utf8");
    const antes = css.slice(0, css.indexOf("animation: tutorial-mascote-sobe"));
    expect(antes.slice(antes.lastIndexOf("@media"))).toContain("prefers-reduced-motion: no-preference");
    expect(css.match(/animation: tutorial-mascote-sobe/g)).toHaveLength(1);
  });

  describe("com as boas-vindas pendentes na Visão geral", () => {
    const tela = (
      <ProvedorDaConta email={EMAIL} nome="Ana" preferencias={null}>
        <div data-tutorial="estado-do-mes">Estado do mês</div>
        <BoasVindas />
        <Tutorial tela="visao-geral" atraso={0} />
      </ProvedorDaConta>
    );

    it("o tutorial não abre sozinho, nem depois de Agora não", async () => {
      const user = userEvent.setup();
      render(tela);
      await screen.findByText("Boas-vindas, Ana");
      await esperar();
      expect(document.querySelector(".tutorial")).toBeNull();
      await user.click(screen.getByRole("button", { name: "Agora não" }));
      await waitFor(() => expect(screen.queryByText("Boas-vindas, Ana")).not.toBeInTheDocument());
      await esperar();
      expect(document.querySelector(".tutorial")).toBeNull();
    });

    it("Começar abre o tutorial uma vez só", async () => {
      const user = userEvent.setup();
      render(tela);
      await user.click(await screen.findByRole("button", { name: "Começar" }));
      await waitFor(() => expect(document.querySelectorAll(".tutorial")).toHaveLength(1));
      await esperar();
      expect(document.querySelectorAll(".tutorial")).toHaveLength(1);
    });
  });

  it("desmontar com o tutorial aberto tira o destaque", async () => {
    const { unmount } = montar();
    await waitFor(() => expect(screen.getByText("filtros")).toHaveAttribute("data-tutorial-ativo"));
    unmount();
    expect(document.querySelector("[data-tutorial-ativo]")).toBeNull();
  });

  it("em Empresas, ignora alvos dentro de aba escondida com hidden", async () => {
    const user = userEvent.setup();
    const montarEmpresas = (aba: "empresas" | "equipe", email = EMAIL) =>
      render(
        <ProvedorDaConta email={email} preferencias={null}>
          <div data-tutorial="filtros">filtros</div>
          <div hidden={aba !== "empresas"}>
            <div data-tutorial="lista">lista</div>
            <aside data-tutorial="previa">previa</aside>
          </div>
          <div hidden={aba !== "equipe"}>
            <aside data-tutorial="pessoa">pessoa</aside>
          </div>
          <Tutorial tela="empresas" atraso={0} />
        </ProvedorDaConta>,
      );

    const primeira = montarEmpresas("empresas");
    expect(await screen.findByRole("dialog", { name: "Suas empresas clientes." })).toBeInTheDocument();
    expect(screen.getByText("Empresas · 1 de 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Próximo" }));
    expect(screen.getByRole("dialog", { name: "A empresa escolhida." })).toBeInTheDocument();
    expect(screen.getByText("Empresas · 2 de 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Próximo" }));
    expect(screen.getByRole("dialog", { name: "Quem trabalha com você." })).toBeInTheDocument();
    expect(screen.getByText("Empresas · 3 de 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Entendi" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    primeira.unmount();

    const segunda = montarEmpresas("equipe", "bia@example.com");
    expect(await screen.findByRole("dialog", { name: "Quem trabalha com você." })).toBeInTheDocument();
    expect(screen.getByText("Empresas · 1 de 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Próximo" }));
    expect(screen.getByRole("dialog", { name: "O que cada um pode fazer." })).toBeInTheDocument();
    expect(screen.getByText("Empresas · 2 de 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Entendi" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    segunda.unmount();
  });

  it("recusa de PATCH /me/preferencias não reabre o tutorial de Empresas ao recarregar", async () => {
    vi.mocked(salvarPreferencias).mockResolvedValueOnce(false);
    const montarEmpresas = () =>
      render(
        <ProvedorDaConta email={EMAIL} preferencias={{ tutoriaisDispensados: [], roteiroDispensado: false }}>
          <div data-tutorial="lista">lista</div>
          <aside data-tutorial="previa">previa</aside>
          <Tutorial tela="empresas" atraso={0} />
        </ProvedorDaConta>,
      );

    const primeira = montarEmpresas();
    expect(await screen.findByRole("dialog", { name: "Suas empresas clientes." })).toBeInTheDocument();
    expect(dispensadosNoNavegador()).toContain("empresas");
    primeira.unmount();

    montarEmpresas();
    await esperar();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
