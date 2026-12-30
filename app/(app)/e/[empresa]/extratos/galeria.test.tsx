import { beforeEach, describe, it, expect, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ArquivoExtrato } from "../conciliacoes/acoes";
import { Painel } from "./galeria";
import { criarLeitorDeMotivos } from "./linhas-nao-lidas";
import { ProvedorDaConta } from "../conta";
import type { Papel } from "@/lib/papel";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { saltosDeTitulo } from "@/tests/titulos";

// conciliar um arquivo já enviado chama a action; aqui ela só responde como o backend
const conciliar = vi.fn();
// os motivos das linhas não lidas, que o painel pede ao abrir (linhas-nao-lidas.test.tsx)
const situacaoDoExtrato = vi.fn(async (id: string) => ({ ok: false, status: 503, erro: `sem o detalhe de ${id}` }));
vi.mock("../conciliacoes/acoes", () => ({
  conciliar: (banco: string, sistema: string) => conciliar(banco, sistema),
  situacaoDoExtrato: (id: string) => situacaoDoExtrato(id),
}));
const push = vi.fn();
const router = { push }; // o do Next é sempre o mesmo objeto
vi.mock("next/navigation", () => ({ useRouter: () => router, useSearchParams: () => new URLSearchParams() }));

function arquivo(parcial: Partial<ArquivoExtrato> & Pick<ArquivoExtrato, "id" | "nome">): ArquivoExtrato {
  return {
    origem: "banco",
    conciliadoEm: "2026-09-24T17:02:11Z",
    resultado: "/conciliacoes/b-set",
    situacao: "concluido",
    lancamentos: 4218,
    naoLidas: 0,
    competencia: "2026-09",
    enviadoEm: "2026-09-24T16:58:00Z",
    conciliado: true,
    ...parcial,
  };
}

// do envio mais recente para o mais antigo, como a action devolve
const ARQUIVOS: ArquivoExtrato[] = [
  arquivo({ id: "b-set", nome: "sicredi-setembro.ofx" }),
  arquivo({
    id: "s-set",
    nome: "erp-setembro.csv",
    origem: "sistema",
    situacao: "concluido_com_erros",
    lancamentos: 4203,
    naoLidas: 2,
  }),
  arquivo({
    id: "b-ago",
    nome: "sicredi-agosto.ofx",
    conciliadoEm: "2026-09-02T19:20:00Z",
    resultado: "/conciliacoes/b-ago",
    lancamentos: 3980,
    competencia: "2026-08",
  }),
  // enviado e ainda fora de qualquer conciliação: não tem onde abrir
  arquivo({
    id: "s-ago",
    nome: "erp-agosto.csv",
    origem: "sistema",
    conciliadoEm: undefined,
    resultado: undefined,
    conciliado: false,
    competencia: "2026-08",
  }),
];


const por = (id: string, lista = ARQUIVOS) => lista.find((a) => a.id === id)!;

/** O painel do arquivo, como a tela de Extratos o mostra ao escolher uma folha. */
function mostrar(a: ArquivoExtrato, arquivos: ArquivoExtrato[] = ARQUIVOS) {
  return render(<Painel mesesFechados={null} lerMotivos={criarLeitorDeMotivos()} arquivo={a} arquivos={arquivos} />);
}

function painel() {
  return within(screen.getByRole("region", { name: "Arquivo selecionado" }));
}

describe("O painel do arquivo", () => {
  it("mostra o arquivo: o nome, a origem, quando foi enviado e conciliado, e o caminho para a conciliação", () => {
    mostrar(por("b-set"));
    expect(painel().getByRole("heading", { name: "sicredi-setembro.ofx" })).toBeInTheDocument();
    expect(painel().getByText("Extrato do banco")).toBeInTheDocument();
    expect(painel().getByText("24/09/2026 14:02")).toBeInTheDocument();
    expect(painel().getByRole("link", { name: "Ver conciliação" })).toHaveAttribute("href", "/conciliacoes/b-set");
    expect(painel().getByRole("link", { name: "Ver conciliação" })).toHaveClass("btn-primary");
  });

  it("diz quando foi enviado, e não oferece conciliação para o que nunca entrou numa", () => {
    mostrar(por("s-ago"));
    expect(painel().getByText("Enviado em")).toBeInTheDocument();
    expect(painel().getByText("24/09/2026 13:58")).toBeInTheDocument();
    expect(painel().queryByText("Última conciliação")).not.toBeInTheDocument();
    expect(painel().queryByRole("link")).not.toBeInTheDocument();
  });

  it("conta as linhas não lidas mesmo quando o detalhe delas não carregou", async () => {
    mostrar(arquivo({ id: "s-set", nome: "erp-setembro.csv", situacao: "concluido_com_erros", naoLidas: 3 }));
    expect(await painel().findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect(painel().getByText("3 linhas não lidas")).toBeInTheDocument();
    expect(painel().queryByRole("listitem")).not.toBeInTheDocument();
  });

  // a rodada substituída não é o caminho principal: em botão secundário, para ninguém abrir a velha achando que vale
  it("chama a versão anterior do que ela é, e abre a rodada dela num botão secundário", () => {
    mostrar(
      arquivo({ id: "s-v1", nome: "erp-setembro.csv", origem: "sistema", resultado: "/conciliacoes/b-set?sistema=s-v1", rodada: { numero: 1, total: 2 } }),
    );
    expect(painel().getByText("Arquivo · versão anterior · rodada 1")).toBeInTheDocument();
    expect(painel().getByText("1 de 2")).toBeInTheDocument();
    const rodada = painel().getByRole("link", { name: "Ver a rodada 1" });
    expect(rodada).toHaveAttribute("href", "/conciliacoes/b-set?sistema=s-v1");
    expect(rodada).toHaveClass("btn-secondary");
  });

  it("mostra o saldo final e a data do extrato do banco, e o aviso quando o arquivo não traz (#118)", () => {
    const campo = (rotulo: string) => painel().queryByText(rotulo)?.nextElementSibling?.textContent?.replace(/ /g, " ");
    const { unmount } = mostrar(arquivo({ id: "b-set", nome: "sicredi-setembro.ofx", saldo: { inicial: 750.25, final: -1000, data: "2026-09-10" } }));
    expect(campo("Saldo final")).toBe("-R$ 1.000,00");
    expect(campo("Data do saldo")).toBe("10/09/2026");
    unmount();

    const segundo = mostrar(arquivo({ id: "b-ago", nome: "sicredi-agosto.ofx", competencia: "2026-08", saldo: null }));
    expect(campo("Saldo final")).toBe("Não informado no arquivo");
    expect(painel().queryByText("Data do saldo")).not.toBeInTheDocument();
    segundo.unmount();

    // sem os campos no backend, e no extrato do sistema, o painel não fala de saldo
    const terceiro = mostrar(arquivo({ id: "b-jul", nome: "sicredi-julho.ofx", competencia: "2026-07" }));
    expect(painel().queryByText("Saldo final")).not.toBeInTheDocument();
    terceiro.unmount();
    mostrar(arquivo({ id: "s-set", nome: "erp-setembro.csv", origem: "sistema", saldo: null }));
    expect(painel().queryByText("Saldo final")).not.toBeInTheDocument();
  });

  it("resume a conciliação do arquivo: quanto o motor conciliou, o que pede decisão, o par e o período", () => {
    mostrar(
      arquivo({
        id: "b-set",
        nome: "sicredi-setembro.ofx",
        periodo: { inicio: "2026-09-01", fim: "2026-09-30" },
        ultimaRodada: { com: "erp-setembro.csv", acerto: 85.4, divergencias: 3, tomPendencias: "atencao", justificadas: 1, toleranciaDias: 2 },
      }),
    );
    // a taxa é só do motor, sem o valor do banco aceito: o nome diz isso (#734)
    expect(painel().getByText("85,4%")).toHaveTextContent(/^85,4% conciliado automaticamente$/);
    expect(painel().getByText(/2 pendências · 1 justificada/)).toBeInTheDocument();
    expect(painel().getByText("Período").nextSibling).toHaveTextContent("01/09/2026 a 30/09/2026");
    expect(painel().getByText("Conciliado com").nextSibling).toHaveTextContent("erp-setembro.csv");
    expect(painel().getByText("Tolerância usada").nextSibling).toHaveTextContent("± 2 dias");
  });

  it("diz que nada está pendente quando todas as divergências foram justificadas", () => {
    mostrar(arquivo({ id: "b-set", nome: "sicredi-setembro.ofx", ultimaRodada: { com: "erp-setembro.csv", acerto: 90, divergencias: 2, tomPendencias: "atencao", justificadas: 2, toleranciaDias: 0 } }));
    expect(painel().getByText(/Nenhuma pendência · 2 justificadas/)).toBeInTheDocument();
    expect(painel().getByText("Tolerância usada").nextSibling).toHaveTextContent("Mesmo dia");
  });

  it("não conta como pendência as linhas com o valor do banco aceito, como a mesa de fechamentos (backend #217)", () => {
    mostrar(arquivo({ id: "b-set", nome: "sicredi-setembro.ofx", ultimaRodada: { com: "erp-setembro.csv", acerto: 80, divergencias: 5, tomPendencias: "risco", justificadas: 1, valoresAceitos: 2, toleranciaDias: 0 } }));
    expect(painel().getByText(/^2 pendências · 1 justificada/)).toBeInTheDocument();
  });

  it("sem o resumo da rodada, não inventa resultado nem par", () => {
    mostrar(por("b-set"));
    expect(painel().queryByText(/conciliado automaticamente/)).not.toBeInTheDocument();
    expect(painel().queryByText("Conciliado com")).not.toBeInTheDocument();
  });

  // o painel vem depois do ano da lista, que é h2: o arquivo é outro h2, e o que está dentro dele, h3
  it.each([["com linhas não lidas", "s-set"], ["ainda sem conciliação", "s-ago"]])("%s, os títulos descem um nível de cada vez (#734)", async (_caso, id) => {
    mostrar(por(id));
    expect(await painel().findAllByRole("heading")).toHaveLength(2);
    expect(saltosDeTitulo(document.body, 1)).toEqual([]);
  });

  it("não mostra o id interno do arquivo", () => {
    mostrar(por("b-set"));
    expect(painel().queryByText("Identificador")).not.toBeInTheDocument();
  });

  it("põe o caminho de volta antes do título e o aviso depois do nome", () => {
    render(<Painel mesesFechados={null} lerMotivos={criarLeitorDeMotivos()} arquivo={por("b-set")} arquivos={ARQUIVOS} antes={<button type="button">Voltar</button>} aviso={<p>Substituída</p>} />);
    const regiao = screen.getByRole("region", { name: "Arquivo selecionado" });
    const ordem = [...regiao.querySelectorAll("button, h2, p")].map((el) => el.textContent);
    expect(ordem.indexOf("Voltar")).toBeLessThan(ordem.findIndex((t) => t?.startsWith("Arquivo ·")));
    expect(ordem.indexOf("Substituída")).toBeGreaterThan(ordem.indexOf("sicredi-setembro.ofx"));
  });

  describe("um arquivo que nunca entrou numa conciliação", () => {
    beforeEach(() => {
      conciliar.mockReset();
      push.mockReset();
    });

    it("oferece conciliar com um arquivo do outro lado, o do mesmo mês primeiro", async () => {
      const user = userEvent.setup();
      conciliar.mockResolvedValue({ ok: true, dados: {} });
      mostrar(por("s-ago"));

      const escolha = painel().getByRole("combobox", { name: "Com o extrato do banco" });
      // o do mesmo mês já vem escolhido
      expect(escolha).toHaveValue("b-ago");
      await user.click(painel().getByRole("button", { name: "Conciliar" }));

      // o banco é sempre o primeiro, seja qual for o arquivo aberto
      expect(conciliar).toHaveBeenCalledWith("b-ago", "s-ago");
      expect(push).toHaveBeenCalledWith("/conciliacoes/b-ago?sistema=s-ago");
    });

    describe("a mesma conferência da Nova conciliação antes de conciliar", () => {
      const AGOSTO = { inicio: "2026-08-01", fim: "2026-08-31" };
      const SETEMBRO = { inicio: "2026-09-01", fim: "2026-09-30" };
      const sistema = (parcial: Partial<ArquivoExtrato> = {}) => ({ ...por("s-ago"), periodo: AGOSTO, ...parcial });
      const banco = (parcial: Partial<ArquivoExtrato> = {}) => ({ ...por("b-set"), periodo: SETEMBRO, ...parcial });
      const abrir = (doSistema: ArquivoExtrato, doBanco: ArquivoExtrato) => mostrar(doSistema, [doBanco, doSistema]);

      it("sem nenhum dia em comum, para e mostra os dois períodos; Voltar não concilia", async () => {
        const user = userEvent.setup();
        conciliar.mockResolvedValue({ ok: true, dados: {} });
        abrir(sistema(), banco());
        await user.click(painel().getByRole("button", { name: "Conciliar" }));

        const janela = screen.getByRole("dialog", { name: "Os extratos são de períodos diferentes" });
        expect(janela).toHaveTextContent("Os períodos não têm nenhum dia em comum. Isso pode gerar divergências na conciliação.");
        expect(janela).toHaveTextContent("Banco: 01/09/2026 a 30/09/2026. Sistema: 01/08/2026 a 31/08/2026.");
        expect(janela).not.toHaveTextContent("linhas válidas");
        // um Enter a mais não concilia sem a pessoa ler
        expect(within(janela).getByRole("button", { name: "Voltar" })).toHaveFocus();
        await user.click(within(janela).getByRole("button", { name: "Voltar" }));
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(conciliar).not.toHaveBeenCalled();

        await user.click(painel().getByRole("button", { name: "Conciliar" }));
        await user.click(screen.getByRole("button", { name: "Conciliar mesmo assim" }));
        expect(conciliar).toHaveBeenCalledTimes(1);
        expect(conciliar).toHaveBeenCalledWith("b-set", "s-ago");
        expect(push).toHaveBeenCalledWith("/conciliacoes/b-set?sistema=s-ago");
      });

      it("com linhas não lidas de um dos lados, diz de qual e quantas antes de seguir só com as válidas", async () => {
        const user = userEvent.setup();
        conciliar.mockResolvedValue({ ok: true, dados: {} });
        abrir(sistema(), banco({ periodo: AGOSTO, situacao: "concluido_com_erros", naoLidas: 3 }));
        await user.click(painel().getByRole("button", { name: "Conciliar" }));

        const janela = screen.getByRole("dialog", { name: "Nem todas as linhas foram lidas" });
        expect(janela).toHaveTextContent("Extrato do banco: 3 linhas não lidas.");
        expect(janela).not.toHaveTextContent("Extrato do sistema");
        expect(janela).toHaveTextContent("A conciliação usará somente as linhas válidas.");
        expect(conciliar).not.toHaveBeenCalled();
        await user.click(within(janela).getByRole("button", { name: "Continuar com linhas válidas" }));
        expect(conciliar).toHaveBeenCalledWith("b-set", "s-ago");
      });

      it("com os dois problemas, diz os dois na mesma janela", async () => {
        const user = userEvent.setup();
        abrir(sistema({ situacao: "concluido_com_erros", naoLidas: 1 }), banco());
        await user.click(painel().getByRole("button", { name: "Conciliar" }));

        const janela = screen.getByRole("dialog", { name: "Os extratos são de períodos diferentes" });
        expect(janela).toHaveTextContent("Banco: 01/09/2026 a 30/09/2026.");
        expect(janela).toHaveTextContent("Extrato do sistema: 1 linha não lida.");
        expect(within(janela).getByRole("button", { name: "Conciliar mesmo assim" })).toBeInTheDocument();
      });

      it("com períodos que se cruzam e tudo lido, concilia direto", async () => {
        const user = userEvent.setup();
        conciliar.mockResolvedValue({ ok: true, dados: {} });
        abrir(sistema(), banco({ periodo: { inicio: "2026-08-31", fim: "2026-09-30" } }));
        await user.click(painel().getByRole("button", { name: "Conciliar" }));
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(conciliar).toHaveBeenCalledTimes(1);
      });

      it("o motivo da recusa aparece no painel, com a janela já fechada", async () => {
        const user = userEvent.setup();
        conciliar.mockResolvedValue({ ok: false, status: 409, erro: "O mês de setembro está fechado." });
        abrir(sistema(), banco());
        await user.click(painel().getByRole("button", { name: "Conciliar" }));
        await user.click(screen.getByRole("button", { name: "Conciliar mesmo assim" }));
        expect(await painel().findByRole("alert")).toHaveTextContent("O mês de setembro está fechado.");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      });
    });

    it("as opções para conciliar chegam todas, na ordem: o mesmo mês, depois a ordem de chegada", () => {
      const doBanco = ["2026-07", "2026-08", "2026-07", "2026-08"].map((competencia, i) => arquivo({ id: `b-${i}`, nome: `banco-${i}.ofx`, competencia }));
      const novo = arquivo({ id: "s-novo", nome: "erp-novo.csv", origem: "sistema", conciliado: false, resultado: undefined, competencia: "2026-08" });
      mostrar(novo, [...doBanco, novo]);

      const escolha = painel().getByRole("combobox", { name: "Com o extrato do banco" });
      expect(within(escolha).getAllByRole("option").map((opcao) => (opcao as HTMLOptionElement).value)).toEqual(["b-1", "b-3", "b-0", "b-2"]);
      expect(escolha).toHaveValue("b-1");
    });

    it("teste acabado (402): diz o motivo e leva aos planos", async () => {
      const user = userEvent.setup();
      conciliar.mockResolvedValue({ ok: false, status: 402, erro: "O teste acabou. Escolha um plano para conciliar." });
      render(
        <ProvedorDaConta cobrancaHabilitada preferencias={null}>
          <Painel mesesFechados={null} lerMotivos={criarLeitorDeMotivos()} arquivo={por("s-ago")} arquivos={ARQUIVOS} />
        </ProvedorDaConta>,
      );
      await user.click(painel().getByRole("button", { name: "Conciliar" }));

      expect(painel().getByRole("alert")).toHaveTextContent("O teste acabou. Escolha um plano para conciliar.");
      expect(painel().getByRole("link", { name: "Ver os planos" })).toHaveAttribute("href", "/assinatura");
    });

    it("402 com a cobrança desligada: diz o motivo, sem o caminho para os planos", async () => {
      const user = userEvent.setup();
      conciliar.mockResolvedValue({ ok: false, status: 402, erro: "Limite de conciliações do mês atingido." });
      mostrar(por("s-ago"));
      await user.click(painel().getByRole("button", { name: "Conciliar" }));

      expect(painel().getByRole("alert")).toHaveTextContent("Limite de conciliações do mês atingido.");
      expect(painel().queryByRole("link", { name: "Ver os planos" })).not.toBeInTheDocument();
    });

    it("diz o motivo quando o backend recusa", async () => {
      const user = userEvent.setup();
      conciliar.mockResolvedValue({ ok: false, status: 409, erro: "O mês de agosto está fechado." });
      mostrar(por("s-ago"));
      await user.click(painel().getByRole("button", { name: "Conciliar" }));

      expect(painel().getByRole("alert")).toHaveTextContent("O mês de agosto está fechado.");
      expect(push).not.toHaveBeenCalled();
    });

    it("não oferece nada num arquivo já conciliado", () => {
      mostrar(por("b-set"));
      expect(painel().queryByRole("button", { name: "Conciliar" })).not.toBeInTheDocument();
    });

    it("solta o botão e avisa quando a Server Action lança por queda de rede", async () => {
      const user = userEvent.setup();
      conciliar.mockRejectedValueOnce(new Error("Failed to fetch")).mockResolvedValueOnce({ ok: true, dados: {} });
      mostrar(por("s-ago"));

      await user.click(painel().getByRole("button", { name: "Conciliar" }));

      expect(await painel().findByRole("alert")).toHaveTextContent(SEM_SERVIDOR);
      const botao = painel().getByRole("button", { name: "Conciliar" });
      expect(botao).toBeEnabled();

      await user.click(botao);
      expect(conciliar).toHaveBeenCalledTimes(2);
      expect(push).toHaveBeenCalledWith("/conciliacoes/b-ago?sistema=s-ago");
    });

    it("trava um segundo clique síncrono antes do próximo render", () => {
      conciliar.mockReturnValue(new Promise(() => {}));
      mostrar(por("s-ago"));

      const botao = painel().getByRole("button", { name: "Conciliar" });
      act(() => {
        botao.click();
        botao.click();
      });

      expect(conciliar).toHaveBeenCalledTimes(1);
    });
  });

  describe("o arquivo original (#174, backend #139)", () => {
    const fetchOriginal = vi.fn();
    beforeEach(() => {
      fetchOriginal.mockReset();
      vi.stubGlobal("fetch", fetchOriginal);
      URL.createObjectURL = vi.fn(() => "blob:original");
      URL.revokeObjectURL = vi.fn();
    });

    function comConta(a: ArquivoExtrato, { papel = "admin", guarda = true }: { papel?: Papel; guarda?: boolean } = {}) {
      return render(
        <ProvedorDaConta cobrancaHabilitada preferencias={null} papel={papel} guardaArquivoOriginal={guarda}>
          <Painel mesesFechados={null} lerMotivos={criarLeitorDeMotivos()} arquivo={a} arquivos={[a]} />
        </ProvedorDaConta>,
      );
    }

    it("com a flag desligada (os dois campos false), não mostra nada", () => {
      comConta(arquivo({ id: "b-set", nome: "sicredi-setembro.ofx", arquivoOriginal: false }), { guarda: false });
      expect(painel().queryByText("Arquivo original")).not.toBeInTheDocument();
      expect(painel().queryByRole("button", { name: "Baixar original" })).not.toBeInTheDocument();
    });

    it("avisa quando a conta guarda o original e este envio não ficou guardado", () => {
      comConta(arquivo({ id: "b-set", nome: "sicredi-setembro.ofx", arquivoOriginal: false }));
      expect(painel().getByText("Não guardado neste envio")).toBeInTheDocument();
      expect(painel().queryByRole("button", { name: "Baixar original" })).not.toBeInTheDocument();
    });

    it("o analista vê que está guardado, mas não baixa", () => {
      comConta(arquivo({ id: "b-set", nome: "sicredi-setembro.ofx", arquivoOriginal: true }), { papel: "analista" });
      expect(painel().getByText("Guardado")).toBeInTheDocument();
      expect(painel().queryByRole("button", { name: "Baixar original" })).not.toBeInTheDocument();
    });

    it("o gestor baixa com o nome do envio, e o erro do servidor aparece no painel", async () => {
      const user = userEvent.setup();
      comConta(arquivo({ id: "b-set", nome: "sicredi-setembro.ofx", arquivoOriginal: true }), { papel: "gestor" });

      fetchOriginal.mockResolvedValueOnce(new Response(new Blob(["OFX"])));
      await user.click(painel().getByRole("button", { name: "Baixar original" }));
      expect(fetchOriginal).toHaveBeenCalledWith("/api/extratos/b-set/arquivo-original");
      expect(URL.createObjectURL).toHaveBeenCalled();

      fetchOriginal.mockResolvedValueOnce(Response.json({ erro: "Muitos downloads seguidos." }, { status: 429 }));
      await user.click(painel().getByRole("button", { name: "Baixar original" }));
      expect(await painel().findByRole("alert")).toHaveTextContent("Muitos downloads seguidos.");
    });
  });
});
