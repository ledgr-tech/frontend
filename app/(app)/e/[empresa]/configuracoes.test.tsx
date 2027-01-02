import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Configuracoes } from "./configuracoes";
import { ProvedorDaConta } from "./conta";
import { chaveDoDono } from "@/lib/chave-do-dono";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";
import type { RegrasDaEmpresa, Resultado } from "./conciliacoes/acoes";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { saltosDeTitulo } from "@/tests/titulos";
import { quadroAntesDoReact } from "@/tests/quadro-adiantado";

// a tolerância é do backend; aqui as actions devolvem o que ele responderia
const toleranciaDaUltimaConciliacao = vi.fn<() => Promise<number | null>>();
const carregarRegras = vi.fn<() => Promise<Resultado<RegrasDaEmpresa>>>();
const salvarToleranciaDias = vi.fn<(dias: number) => Promise<Resultado<RegrasDaEmpresa>>>();
vi.mock("./conciliacoes/acoes", () => ({
  toleranciaDaUltimaConciliacao: () => toleranciaDaUltimaConciliacao(),
  carregarRegras: () => carregarRegras(),
  salvarToleranciaDias: (dias: number) => salvarToleranciaDias(dias),
}));

const REGRAS: RegrasDaEmpresa = {
  toleranciaDias: 2,
  toleranciaDiasMaximo: 5,
  atualizadoPor: "Maria Financeiro",
  atualizadoEm: "2026-10-06T12:30:00Z",
};

// a troca de senha é do backend; aqui a action devolve o que ele responderia
const trocarSenha = vi.fn();
const trocarEmail = vi.fn();
const desativarConta = vi.fn();
vi.mock("../../../(auth)/acoes", () => ({
  trocarSenha: (...args: unknown[]) => trocarSenha(...args),
  trocarEmail: (...args: unknown[]) => trocarEmail(...args),
  desativarConta: (...args: unknown[]) => desativarConta(...args),
  salvarPreferencias: async () => true,
}));

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));
// o painel das chaves tem teste próprio; aqui também conferimos que a busca preserva sua montagem
let montagensDasChaves = 0;
vi.mock("./chaves-api/painel", async () => {
  const { useEffect } = await import("react");
  return {
    PainelDeChavesApi: () => {
      useEffect(() => { montagensDasChaves += 1; }, []);
      return <p>painel das chaves</p>;
    },
  };
});
// a seção Conexões só aparece quando o backend devolve a lista; o padrão é a conexão desligada (404)
const carregarConexoesMcp = vi.fn();
vi.mock("./conexoes-mcp/acoes", () => ({ carregarConexoesMcp: () => carregarConexoesMcp() }));
vi.mock("./conexoes-mcp/painel", () => ({ PainelDeConexoes: () => <p>painel das conexões</p> }));
let montagensDaIntegracao = 0;
vi.mock("./integracao-sistema/painel", async () => {
  const { useEffect } = await import("react");
  return {
    PainelDeIntegracao: () => {
      useEffect(() => { montagensDaIntegracao += 1; }, []);
      return <p>painel da integração</p>;
    },
  };
});
beforeEach(() => {
  montagensDasChaves = 0;
  montagensDaIntegracao = 0;
  carregarConexoesMcp.mockReset();
  carregarConexoesMcp.mockResolvedValue({ ok: false, status: 404, erro: "Not Found" });
});

const EMAIL = "financeiro@telhacerta.com.br";

// o tutorial do mascote tem teste próprio; aqui ele já foi visto, salvo no teste que o abre
let TUTORIAL_JA_VISTO: { tutoriaisDispensados: "configuracoes"[]; roteiroDispensado: boolean } | null = {
  tutoriaisDispensados: ["configuracoes"],
  roteiroDispensado: false,
};

function abrir(props: Partial<Parameters<typeof Configuracoes>[0]> = {}, contaInativa = false) {
  const onFechar = vi.fn();
  const onSair = vi.fn();
  const onTema = vi.fn();
  render(
    <ProvedorDaConta preferencias={TUTORIAL_JA_VISTO} contaInativa={contaInativa}>
      <Configuracoes aberta email={EMAIL} temSenha onFechar={onFechar} onSair={onSair} onTema={onTema} {...props} />
    </ProvedorDaConta>,
  );
  return { onFechar, onSair, onTema };
}

/** O item da seção no lado esquerdo da janela. */
function secao(nome: string) {
  return screen.getByRole("button", { name: nome });
}

/** A linha inteira de uma configuração, pelo título dela. */
function linhaDe(titulo: string) {
  return screen.getByText(titulo, { selector: ".cfg-linha-titulo" }).closest("li")!;
}

describe("Configuracoes", () => {
  beforeEach(() => {
    toleranciaDaUltimaConciliacao.mockReset();
    trocarSenha.mockReset().mockResolvedValue({ ok: true });
    trocarEmail.mockReset().mockResolvedValue({ ok: true });
    toleranciaDaUltimaConciliacao.mockResolvedValue(2);
    carregarRegras.mockReset().mockResolvedValue({ ok: true, dados: REGRAS });
    salvarToleranciaDias.mockReset();
    window.localStorage.clear();
    delete document.documentElement.dataset.tema;
    delete document.documentElement.dataset.densidade;
    delete document.documentElement.dataset.menu;
  });

  it("opens as a window in the middle of the screen, on the appearance section", () => {
    abrir();
    const janela = screen.getByRole("dialog", { name: "Configurações" });
    expect(janela).toHaveAttribute("open");
    expect(within(janela).getByRole("heading", { name: "Aparência" })).toBeInTheDocument();
    expect(within(janela).getByRole("button", { name: "Aparência" })).toHaveAttribute("aria-current", "page");
  });

  // Conexões, a única seção com títulos dentro, é conferida no teste do painel dela
  it("nas seções que toda conta vê, o título é o h2 da janela (#734)", async () => {
    const user = userEvent.setup();
    abrir();
    const janela = screen.getByRole("dialog", { name: "Configurações" });
    for (const nome of ["Conta", "Aparência", "Conciliação", "Atalhos de teclado", "Privacidade", "Sobre"]) {
      await user.click(secao(nome));
      expect(within(janela).getByRole("heading", { level: 2, name: nome })).toBeInTheDocument();
      expect(saltosDeTitulo(janela, 1), nome).toEqual([]);
    }
  });

  it("o navegador fecha no meio da saída (dois Esc seguidos): ao reabrir, a janela aparece e volta a fechar", async () => {
    const user = userEvent.setup();
    const cancelar = vi.fn();
    const janela = (aberta: boolean, onFechar: () => void) => (
      <ProvedorDaConta preferencias={TUTORIAL_JA_VISTO}>
        <Configuracoes aberta={aberta} email={EMAIL} temSenha onFechar={onFechar} onSair={vi.fn()} onTema={vi.fn()} />
      </ProvedorDaConta>
    );
    const onFechar = vi.fn();
    const { rerender } = render(janela(true, onFechar));
    const dialogo = screen.getByRole<HTMLDialogElement>("dialog", { name: "Configurações" });
    // a saída não chega ao fim: o segundo Esc fecha antes
    dialogo.animate = vi.fn(() => ({ finished: new Promise(() => {}) })) as unknown as typeof dialogo.animate;
    dialogo.getAnimations = () => [{ cancel: cancelar } as unknown as Animation];
    fireEvent(dialogo, new Event("cancel", { cancelable: true }));
    expect(dialogo.animate).toHaveBeenCalledTimes(2);
    dialogo.removeAttribute("open");
    fireEvent(dialogo, new Event("close"));
    expect(onFechar).toHaveBeenCalledTimes(1);

    cancelar.mockClear();
    rerender(janela(false, onFechar));
    expect(cancelar).toHaveBeenCalled();
    rerender(janela(true, onFechar));
    expect(dialogo).toHaveAttribute("open");
    await user.click(within(dialogo).getByRole("button", { name: "Fechar configurações" }));
    expect(dialogo.animate).toHaveBeenCalledTimes(4);
  });

  it("has nothing inside while closed", () => {
    abrir({ aberta: false });
    expect(screen.queryByRole("button", { name: "Sair" })).not.toBeInTheDocument();
  });

  it("switches the theme, and following the system forgets the choice", async () => {
    const user = userEvent.setup();
    const { onTema } = abrir();

    await user.click(screen.getByRole("button", { name: "Escuro" }));
    expect(document.documentElement.dataset.tema).toBe("escuro");
    expect(window.localStorage.getItem("ledgr_tema")).toBe("escuro");
    expect(onTema).toHaveBeenLastCalledWith("escuro");

    await user.click(screen.getByRole("button", { name: "Sistema" }));
    expect(document.documentElement.dataset.tema).toBeUndefined();
    expect(window.localStorage.getItem("ledgr_tema")).toBeNull();
    expect(screen.getByRole("button", { name: "Sistema" })).toHaveAttribute("aria-pressed", "true");
  });

  it("permite deixar o mascote parado neste navegador e voltar a animá-lo", async () => {
    const user = userEvent.setup();
    abrir();
    const opcoes = within(screen.getByRole("group", { name: "Mascote no app" }));
    const parado = opcoes.getByRole("button", { name: "Parado" });
    const animado = opcoes.getByRole("button", { name: "Animado" });
    expect(animado).toHaveAttribute("aria-pressed", "true");
    await user.click(parado);
    expect(parado).toHaveAttribute("aria-pressed", "true");
    expect(localStorage.getItem("ledgr_mascote_estatico")).toBe("1");
    await user.click(animado);
    expect(localStorage.getItem("ledgr_mascote_estatico")).toBeNull();
  });

  it("changes the table density and the side menu on the spot", async () => {
    const user = userEvent.setup();
    abrir();

    // a compacta é o padrão de quem nunca escolheu
    expect(screen.getByRole("button", { name: "Compacta" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Padrão" }));
    expect(document.documentElement.dataset.densidade).toBe("padrao");

    await user.click(screen.getByRole("button", { name: "Recolhido" }));
    expect(document.documentElement.dataset.menu).toBe("recolhido");
    await user.click(screen.getByRole("button", { name: "Aberto" }));
    expect(document.documentElement.dataset.menu).toBe("aberto");
  });

  describe("the date tolerance", () => {
    /** O campo da tolerância, na linha dela. */
    async function campo() {
      return screen.findByRole("spinbutton", { name: "Tolerância de data, em dias para mais ou para menos" });
    }

    it("desliga a tolerância na conta inativa sem bloquear senha ou pedido por e-mail", async () => {
      const user = userEvent.setup();
      abrir({}, true);
      await user.click(secao("Conciliação"));
      expect(await campo()).toBeDisabled();
      const tolerancia = linhaDe("Tolerância de data");
      expect(within(tolerancia).getByRole("button", { name: "Um dia a mais" })).toBeDisabled();
      expect(within(tolerancia).getByText(/Conta inativa: você pode consultar e exportar/)).toBeInTheDocument();

      await user.click(secao("Conta"));
      expect(screen.getByRole("button", { name: "Trocar senha" })).toBeEnabled();
      expect(within(linhaDe("Excluir os dados da empresa")).getByRole("link", { name: "Pedir por e-mail" })).toBeInTheDocument();
    });

    it("na primeira visita à seção, o mascote explica a tolerância e a destaca", async () => {
      TUTORIAL_JA_VISTO = null;
      try {
        const user = userEvent.setup();
        abrir();
        await user.click(secao("Conciliação"));
        expect(await screen.findByText("Configurações · 1 de 2", {}, { timeout: 2000 })).toBeInTheDocument();
        // o destaque entra num efeito depois do cartão: numa máquina lenta, um instante depois
        await waitFor(() => expect(linhaDe("Tolerância de data")).toHaveAttribute("data-tutorial-ativo"));
      } finally {
        TUTORIAL_JA_VISTO = { tutoriaisDispensados: ["configuracoes"], roteiroDispensado: false };
      }
    });

    it("digitar na busca fecha o tutorial e limpar não o reabre", async () => {
      TUTORIAL_JA_VISTO = null;
      try {
        const user = userEvent.setup();
        abrir();
        await user.click(secao("Conciliação"));
        expect(await screen.findByText("Configurações · 1 de 2", {}, { timeout: 2000 })).toBeVisible();

        const busca = screen.getByRole("searchbox", { name: "Procurar nas configurações" });
        await user.type(busca, "tolerancia");
        expect(screen.queryByText("Configurações · 1 de 2")).not.toBeInTheDocument();
        await user.clear(busca);
        // o cartão abre 600 ms depois de montar: espera mais que isso para afirmar que ele não volta
        await expect(screen.findByText("Configurações · 1 de 2", {}, { timeout: 1000 })).rejects.toThrow();
      } finally {
        TUTORIAL_JA_VISTO = { tutoriaisDispensados: ["configuracoes"], roteiroDispensado: false };
      }
    });

    it("shows the tolerance the next conciliation will use, its limit and who changed it last", async () => {
      const user = userEvent.setup();
      abrir();

      await user.click(secao("Conciliação"));
      expect(await campo()).toHaveValue(2);
      const linha = linhaDe("Tolerância de data");
      expect(linha).toHaveTextContent("para mais ou para menos");
      expect(linha).toHaveTextContent("de 0 a 5 dias");
      expect(linha).toHaveTextContent("Alterada por Maria Financeiro em 06/10/2026 09:30.");
      // nada a salvar enquanto não muda
      expect(within(linha).queryByRole("button", { name: "Salvar" })).not.toBeInTheDocument();
    });

    it("changes it with − and +, within the limit the backend gives, and saves it", async () => {
      salvarToleranciaDias.mockResolvedValue({ ok: true, dados: { ...REGRAS, toleranciaDias: 4, atualizadoPor: "Ana" } });
      const user = userEvent.setup();
      abrir();
      await user.click(secao("Conciliação"));
      await campo();
      const linha = linhaDe("Tolerância de data");

      await user.click(within(linha).getByRole("button", { name: "Um dia a mais" }));
      await user.click(within(linha).getByRole("button", { name: "Um dia a mais" }));
      expect(await campo()).toHaveValue(4);
      await user.click(within(linha).getByRole("button", { name: "Salvar" }));

      expect(salvarToleranciaDias).toHaveBeenCalledWith(4);
      expect(await within(linha).findByRole("status")).toHaveTextContent("Tolerância salva: ±4 dias");
      expect(linha).toHaveTextContent("Alterada por Ana");
      expect(within(linha).queryByRole("button", { name: "Salvar" })).not.toBeInTheDocument();
    });

    it("confirms the default with Usar 2 dias while it was never saved, and re-reads the screen", async () => {
      carregarRegras.mockResolvedValue({ ok: true, dados: { ...REGRAS, atualizadoPor: null, atualizadoEm: null } });
      salvarToleranciaDias.mockResolvedValue({ ok: true, dados: { ...REGRAS, atualizadoPor: "Ana" } });
      refresh.mockClear();
      const user = userEvent.setup();
      abrir();
      await user.click(secao("Conciliação"));
      await campo();
      const linha = linhaDe("Tolerância de data");

      // sem mudar nada, quem concorda com os 2 dias tem como confirmar (é o que marca o passo 2)
      await user.click(within(linha).getByRole("button", { name: "Usar 2 dias" }));

      expect(salvarToleranciaDias).toHaveBeenCalledWith(2);
      expect(await within(linha).findByRole("status")).toHaveTextContent("Tolerância salva");
      expect(within(linha).queryByRole("button", { name: "Usar 2 dias" })).not.toBeInTheDocument();
      expect(refresh).toHaveBeenCalled();
    });

    it("stops at the limits", async () => {
      carregarRegras.mockResolvedValue({ ok: true, dados: { ...REGRAS, toleranciaDias: 5 } });
      const user = userEvent.setup();
      abrir();
      await user.click(secao("Conciliação"));
      await campo();
      const linha = linhaDe("Tolerância de data");

      expect(within(linha).getByRole("button", { name: "Um dia a mais" })).toBeDisabled();
      await user.clear(await campo());
      await user.type(await campo(), "9");
      expect(within(linha).getByRole("button", { name: "Salvar" })).toBeDisabled();
      expect(within(linha).getByRole("alert")).toHaveTextContent("Escolha de 0 a 5 dias.");
      expect(await campo()).toBeInvalid();
      expect(await campo()).toHaveAccessibleDescription("Escolha de 0 a 5 dias.");

      await user.clear(await campo());
      await user.type(await campo(), "3");
      expect(await campo()).toBeValid();
      expect(await campo()).not.toHaveAttribute("aria-describedby");
    });

    it("discards a change that was not saved", async () => {
      const user = userEvent.setup();
      abrir();
      await user.click(secao("Conciliação"));
      await campo();
      const linha = linhaDe("Tolerância de data");

      await user.click(within(linha).getByRole("button", { name: "Um dia a menos" }));
      await user.click(within(linha).getByRole("button", { name: "Descartar" }));

      expect(await campo()).toHaveValue(2);
      expect(salvarToleranciaDias).not.toHaveBeenCalled();
    });

    it("says the limit when the backend refuses the value", async () => {
      salvarToleranciaDias.mockResolvedValue({ ok: false, status: 422, erro: "Confira os campos." });
      const user = userEvent.setup();
      abrir();
      await user.click(secao("Conciliação"));
      await campo();
      const linha = linhaDe("Tolerância de data");

      await user.click(within(linha).getByRole("button", { name: "Um dia a mais" }));
      await user.click(within(linha).getByRole("button", { name: "Salvar" }));

      expect(await within(linha).findByRole("alert")).toHaveTextContent("Escolha de 0 a 5 dias.");
    });

    it("offers to try again when the settings could not be loaded", async () => {
      carregarRegras.mockResolvedValueOnce({ ok: false, status: 0, erro: SEM_SERVIDOR });
      const user = userEvent.setup();
      abrir();
      await user.click(secao("Conciliação"));

      const linha = linhaDe("Tolerância de data");
      expect(await within(linha).findByText("Não foi possível carregar agora.")).toBeInTheDocument();
      await user.click(within(linha).getByRole("button", { name: "Tentar de novo" }));
      expect(await campo()).toHaveValue(2);
    });

    it("keeps the last conciliation's tolerance, read only, while the backend has no route for the settings", async () => {
      carregarRegras.mockResolvedValue({ ok: false, status: 404, erro: "Not Found" });
      const user = userEvent.setup();
      abrir();

      await user.click(secao("Conciliação"));
      const linha = (await screen.findByText("± 2 dias")).closest("li")!;
      expect(within(linha).getByText("Tolerância de data")).toBeInTheDocument();
      expect(linha).toHaveTextContent("dois lançamentos de mesmo valor ainda são conciliados. É a da última conciliação.");
      expect(linha).not.toHaveTextContent(/backend/);
      expect(within(linha).queryByRole("button")).not.toBeInTheDocument();
      expect(within(linha).queryByRole("spinbutton")).not.toBeInTheDocument();
    });

    it("enquanto carrega, explica a tolerância sem falar do backend nem dizer de onde vem o número", async () => {
      carregarRegras.mockReturnValue(new Promise(() => {}));
      const user = userEvent.setup();
      abrir();

      await user.click(secao("Conciliação"));
      const linha = linhaDe("Tolerância de data");
      expect(within(linha).getByText("Carregando…")).toBeInTheDocument();
      expect(linha).toHaveTextContent("dois lançamentos de mesmo valor ainda são conciliados.");
      expect(linha).not.toHaveTextContent(/backend|última conciliação/);
    });

    it("says when there is no conciliation to read the tolerance from, without the route", async () => {
      carregarRegras.mockResolvedValue({ ok: false, status: 404, erro: "Not Found" });
      toleranciaDaUltimaConciliacao.mockResolvedValue(null);
      const user = userEvent.setup();
      abrir();

      await user.click(secao("Conciliação"));
      expect(await screen.findByText("Sem conciliação ainda")).toBeInTheDocument();
      expect(linhaDe("Tolerância de data")).not.toHaveTextContent("última conciliação");
    });

    it("troca de empresa: relê as regras da empresa ativa, sem ficar com as da anterior", async () => {
      const empresaA = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", razaoSocial: "Empresa A", nome: "Empresa A", cnpj: "" };
      const empresaB = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", razaoSocial: "Empresa B", nome: "Empresa B", cnpj: "" };
      carregarRegras
        .mockResolvedValueOnce({ ok: true, dados: { ...REGRAS, toleranciaDias: 2 } })
        .mockResolvedValueOnce({ ok: true, dados: { ...REGRAS, toleranciaDias: 5 } });
      const user = userEvent.setup();
      const janela = (empresa: typeof empresaA) => (
        <ProvedorDaEmpresa ativa={empresa} empresas={[empresaA, empresaB]}>
          <ProvedorDaConta preferencias={TUTORIAL_JA_VISTO}>
            <Configuracoes aberta email={EMAIL} temSenha onFechar={vi.fn()} onSair={vi.fn()} onTema={vi.fn()} />
          </ProvedorDaConta>
        </ProvedorDaEmpresa>
      );
      const { rerender } = render(janela(empresaA));
      await user.click(secao("Conciliação"));
      expect(await campo()).toHaveValue(2);

      rerender(janela(empresaB));
      await user.click(secao("Conciliação"));
      expect(await campo()).toHaveValue(5);
      expect(carregarRegras).toHaveBeenCalledTimes(2);
    });

    it("ignora as regras da empresa anterior se a leitura chega depois da troca", async () => {
      const empresaA = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", razaoSocial: "Empresa A", nome: "Empresa A", cnpj: "" };
      const empresaB = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", razaoSocial: "Empresa B", nome: "Empresa B", cnpj: "" };
      let responderA: (valor: Resultado<RegrasDaEmpresa>) => void = () => {};
      carregarRegras
        .mockImplementationOnce(() => new Promise((ok) => (responderA = ok)))
        .mockResolvedValueOnce({ ok: true, dados: { ...REGRAS, toleranciaDias: 4 } });
      const user = userEvent.setup();
      const janela = (empresa: typeof empresaA) => (
        <ProvedorDaEmpresa ativa={empresa} empresas={[empresaA, empresaB]}>
          <ProvedorDaConta preferencias={TUTORIAL_JA_VISTO}>
            <Configuracoes aberta email={EMAIL} temSenha onFechar={vi.fn()} onSair={vi.fn()} onTema={vi.fn()} />
          </ProvedorDaConta>
        </ProvedorDaEmpresa>
      );
      const { rerender } = render(janela(empresaA));
      await user.click(secao("Conciliação"));
      expect(linhaDe("Tolerância de data")).toHaveTextContent("Carregando…");

      rerender(janela(empresaB));
      await user.click(secao("Conciliação"));
      expect(await campo()).toHaveValue(4);

      await act(async () => responderA({ ok: true, dados: { ...REGRAS, toleranciaDias: 1 } }));
      expect(await campo()).toHaveValue(4);
    });
  });

  it("shows the account email and signs out from there", async () => {
    const user = userEvent.setup();
    const { onSair } = abrir();

    await user.click(secao("Conta"));
    expect(screen.getByText(EMAIL)).toBeInTheDocument();
    // o POST /logout derruba todos os aparelhos da pessoa (backend #200)
    expect(linhaDe("Sair desta conta")).toHaveTextContent("Encerra a sessão em todos os seus aparelhos.");
    await user.click(screen.getByRole("button", { name: "Sair" }));
    expect(onSair).toHaveBeenCalled();
  });

  it("changes the password only when the new one is typed twice the same", async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(secao("Conta"));
    await user.click(screen.getByRole("button", { name: "Trocar senha" }));

    const formulario = screen.getByRole("form", { name: "Trocar senha" });
    await user.type(within(formulario).getByLabelText("Senha atual"), "s3nha-velha");
    await user.type(within(formulario).getByLabelText("Senha nova"), "s3nha-nova");
    await user.type(within(formulario).getByLabelText("Repita a senha nova"), "s3nha-nov");
    await user.click(within(formulario).getByRole("button", { name: "Trocar senha" }));
    expect(screen.getByRole("alert")).toHaveTextContent("A confirmação não bate com a senha nova.");
    expect(trocarSenha).not.toHaveBeenCalled();

    await user.type(within(formulario).getByLabelText("Repita a senha nova"), "a");
    await user.click(within(formulario).getByRole("button", { name: "Trocar senha" }));
    expect(trocarSenha).toHaveBeenCalledWith("s3nha-velha", "s3nha-nova");
    expect(await screen.findByRole("status")).toHaveTextContent("Senha trocada.");
    expect(screen.queryByRole("form", { name: "Trocar senha" })).not.toBeInTheDocument();
  });

  it("com a resposta lenta, trocar a senha devolve o foco ao botão que abriu o formulário", async () => {
    const espera = Promise.withResolvers<object>();
    trocarSenha.mockReturnValueOnce(espera.promise);
    const user = userEvent.setup();
    abrir();
    await user.click(secao("Conta"));
    await user.click(screen.getByRole("button", { name: "Trocar senha" }));
    const formulario = within(screen.getByRole("form", { name: "Trocar senha" }));
    await user.type(formulario.getByLabelText("Senha atual"), "s3nha-velha");
    await user.type(formulario.getByLabelText("Senha nova"), "s3nha-nova");
    await user.type(formulario.getByLabelText("Repita a senha nova"), "s3nha-nova");
    await user.click(formulario.getByRole("button", { name: "Trocar senha" }));

    quadroAntesDoReact();
    await act(async () => espera.resolve({ ok: true }));
    expect(screen.getByRole("button", { name: "Trocar senha" })).toHaveFocus();
  });

  it("cada senha tem o botão de mostrar e ocultar, como no cadastro", async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(secao("Conta"));
    await user.click(screen.getByRole("button", { name: "Trocar senha" }));

    const formulario = within(screen.getByRole("form", { name: "Trocar senha" }));
    const nova = formulario.getByLabelText("Senha nova");
    await user.type(nova, "s3nha-nova");
    const botoes = formulario.getAllByRole("button", { name: "Mostrar senha" });
    expect(botoes.map((botao) => botao.getAttribute("aria-controls"))).toEqual(
      ["Senha atual", "Senha nova", "Repita a senha nova"].map((rotulo) => formulario.getByLabelText(rotulo).id),
    );

    await user.click(botoes[1]);
    expect(nova).toHaveAttribute("type", "text");
    expect(nova).toHaveValue("s3nha-nova");
    expect(formulario.getByLabelText("Senha atual")).toHaveAttribute("type", "password");
    expect(botoes[1]).toHaveAccessibleName("Ocultar senha");
    expect(botoes[1]).toHaveAttribute("aria-pressed", "true");

    await user.click(botoes[1]);
    expect(nova).toHaveAttribute("type", "password");
  });

  it("fechado com a senha à mostra, o formulário reabre com ela escondida, e o e-mail não tem o botão", async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(secao("Conta"));
    const abrirTroca = () => user.click(screen.getByRole("button", { name: "Trocar e-mail" }));
    const formulario = () => within(screen.getByRole("form", { name: "Trocar e-mail" }));

    await abrirTroca();
    await user.click(formulario().getByRole("button", { name: "Mostrar senha" }));
    expect(formulario().getByLabelText("Senha atual")).toHaveAttribute("type", "text");
    await user.click(formulario().getByRole("button", { name: "Cancelar" }));

    await abrirTroca();
    expect(formulario().getByLabelText("Senha atual")).toHaveAttribute("type", "password");
    expect(formulario().getByLabelText("E-mail novo")).toHaveAttribute("type", "email");
  });

  it("warns before changing the password that API keys and AI connections will be turned off", async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(secao("Conta"));
    await user.click(screen.getByRole("button", { name: "Trocar senha" }));

    const formulario = screen.getByRole("form", { name: "Trocar senha" });
    expect(
      within(formulario).getByText(
        "Ao trocar a senha, as chaves de API e as conexões com o ChatGPT e o Claude que você criou são desligadas. Depois é só criar de novo.",
      ),
    ).toBeInTheDocument();
    expect(trocarSenha).not.toHaveBeenCalled();
  });

  it("does not mention API keys in the change email or deactivate account forms", async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(secao("Conta"));

    await user.click(screen.getByRole("button", { name: "Trocar e-mail" }));
    expect(screen.getByRole("form", { name: "Trocar e-mail" })).not.toHaveTextContent("chaves de API");

    await user.click(screen.getByRole("button", { name: "Desativar conta" }));
    const desativar = screen.getByRole("form", { name: "Desativar conta" });
    expect(desativar).toHaveTextContent("Você sai na hora");
    expect(desativar).not.toHaveTextContent("chaves de API");
  });

  it("asks for a reload when the account action never reaches the server", async () => {
    trocarSenha.mockRejectedValueOnce(new Error("Failed to fetch"));
    const user = userEvent.setup();
    abrir();
    await user.click(secao("Conta"));
    await user.click(screen.getByRole("button", { name: "Trocar senha" }));

    const formulario = screen.getByRole("form", { name: "Trocar senha" });
    await user.type(within(formulario).getByLabelText("Senha atual"), "s3nha-velha");
    await user.type(within(formulario).getByLabelText("Senha nova"), "s3nha-nova");
    await user.type(within(formulario).getByLabelText("Repita a senha nova"), "s3nha-nova");
    await user.click(within(formulario).getByRole("button", { name: "Trocar senha" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível salvar agora. Tente de novo em instantes ou recarregue a página.",
    );
  });

  it("has no password to change on an account that signs in only with Google", async () => {
    const user = userEvent.setup();
    abrir({ temSenha: false });
    await user.click(secao("Conta"));

    expect(screen.getByText(EMAIL)).toBeInTheDocument();
    expect(screen.queryByText("Senha", { selector: ".cfg-linha-titulo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Trocar senha" })).not.toBeInTheDocument();
  });

  it("asks to change the email with the password, and says the link went to the new one", async () => {
    trocarEmail.mockResolvedValueOnce({ ok: false, erro: "E-mail já cadastrado." });
    const user = userEvent.setup();
    abrir();
    await user.click(secao("Conta"));
    await user.click(screen.getByRole("button", { name: "Trocar e-mail" }));

    const formulario = screen.getByRole("form", { name: "Trocar e-mail" });
    await user.type(within(formulario).getByLabelText("E-mail novo"), "ana@nova");
    await user.type(within(formulario).getByLabelText("Senha atual"), "s3nha");
    await user.click(within(formulario).getByRole("button", { name: "Enviar link" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Confira o e-mail: parece incompleto.");
    expect(trocarEmail).not.toHaveBeenCalled();

    await user.type(within(formulario).getByLabelText("E-mail novo"), ".com.br");
    await user.click(within(formulario).getByRole("button", { name: "Enviar link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail já cadastrado.");

    await user.click(within(formulario).getByRole("button", { name: "Enviar link" }));
    expect(trocarEmail).toHaveBeenLastCalledWith("ana@nova.com.br", "s3nha");
    expect(await screen.findByRole("status")).toHaveTextContent("Link enviado ao e-mail novo. Abra para confirmar.");
  });

  it("has no email change on an account that signs in only with Google", async () => {
    const user = userEvent.setup();
    abrir({ temSenha: false });
    await user.click(secao("Conta"));

    expect(within(linhaDe("E-mail")).getByText(/conta Google/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Trocar e-mail" })).not.toBeInTheDocument();
  });

  it("deactivates the account with the current password, and shows what the backend refuses", async () => {
    desativarConta.mockReset();
    desativarConta.mockResolvedValueOnce({
      ok: false,
      erro: "Transfira o papel de admin antes de desativar a sua conta.",
    });
    const user = userEvent.setup();
    abrir();
    await user.click(secao("Conta"));

    expect(within(linhaDe("Desativar conta")).getByText(/passe antes a administração/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Desativar conta" }));
    const formulario = screen.getByRole("form", { name: "Desativar conta" });
    expect(formulario).toHaveTextContent("Os dados da empresa continuam guardados até a exclusão ser pedida.");
    await user.type(within(formulario).getByLabelText("Senha atual"), "s3nha");
    await user.click(within(formulario).getByRole("button", { name: "Desativar minha conta" }));

    expect(desativarConta).toHaveBeenCalledWith("s3nha");
    expect(formulario).toHaveTextContent("Transfira o papel de admin antes de desativar a sua conta.");
  });

  // Next 16: a action que sai com signOut/redirect rejeita com o redirect enquanto a página troca
  it("shows no error while a successful deactivation redirects away", async () => {
    desativarConta.mockReset();
    desativarConta.mockRejectedValue(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;/;307;" }));
    const user = userEvent.setup();
    abrir();
    await user.click(secao("Conta"));

    await user.click(screen.getByRole("button", { name: "Desativar conta" }));
    const formulario = screen.getByRole("form", { name: "Desativar conta" });
    await user.type(within(formulario).getByLabelText("Senha atual"), "s3nha");
    await user.click(within(formulario).getByRole("button", { name: "Desativar minha conta" }));
    await act(() => new Promise((r) => setTimeout(r, 0)));

    expect(desativarConta).toHaveBeenCalledWith("s3nha");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(formulario).not.toHaveTextContent("Não foi possível salvar agora");
    expect(within(formulario).getByRole("button", { name: "Salvando…" })).toBeDisabled();
  });

  it("a Google-only account deactivates without a password field", async () => {
    desativarConta.mockReset();
    desativarConta.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    abrir({ temSenha: false });
    await user.click(secao("Conta"));

    await user.click(screen.getByRole("button", { name: "Desativar conta" }));
    const formulario = screen.getByRole("form", { name: "Desativar conta" });
    expect(within(formulario).queryByLabelText("Senha atual")).not.toBeInTheDocument();
    await user.click(within(formulario).getByRole("button", { name: "Desativar minha conta" }));
    expect(desativarConta).toHaveBeenCalledWith(null);
  });

  it("sends deleting the company's data to support by e-mail, as the privacy policy says", async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(secao("Conta"));

    const linha = linhaDe("Excluir os dados da empresa");
    expect(within(linha).getByRole("link", { name: "Pedir por e-mail" })).toHaveAttribute(
      "href",
      "mailto:contato@ledgrfinance.com.br?subject=Excluir%20dados%20da%20empresa",
    );
    expect(within(linha).getByText(/a partir do e-mail da conta/)).toBeInTheDocument();
  });

  it("lists the keyboard shortcuts that exist", async () => {
    const user = userEvent.setup();
    abrir();

    await user.click(secao("Atalhos de teclado"));
    expect(screen.getByText("Buscar valor, fornecedor ou data")).toBeInTheDocument();
    expect(screen.getByText("Abrir as configurações")).toBeInTheDocument();
    expect(screen.getByText("Andar entre as linhas da comparação")).toBeInTheDocument();
  });

  it("searches every section, ignoring accents, and says when nothing matches", async () => {
    const user = userEvent.setup();
    abrir();

    await user.type(screen.getByRole("searchbox", { name: "Procurar nas configurações" }), "tolerancia");
    expect(screen.getByRole("heading", { name: "Conciliação" })).toBeInTheDocument();
    expect(screen.getByText("Tolerância de data")).toBeInTheDocument();
    expect(screen.getByText("Densidade das tabelas")).not.toBeVisible();

    await user.clear(screen.getByRole("searchbox"));
    await user.type(screen.getByRole("searchbox"), "xyz");
    expect(screen.getByText("Nada encontrado para “xyz”.")).toBeInTheDocument();
  });

  it("procurar e limpar a busca não remonta a seção aberta", async () => {
    const user = userEvent.setup();
    abrir({ papel: "admin" });
    await user.click(secao("API"));
    expect(montagensDasChaves).toBe(1);

    const busca = screen.getByRole("searchbox", { name: "Procurar nas configurações" });
    await user.type(busca, "zzz");
    expect(screen.getByText("Nada encontrado para “zzz”.")).toBeInTheDocument();

    await user.clear(busca);
    expect(screen.getByText("painel das chaves")).toBeVisible();
    expect(montagensDasChaves).toBe(1);

    await user.type(busca, "chaves");
    expect(screen.getByText("painel das chaves")).toBeVisible();
    expect(montagensDasChaves).toBe(1);
  });

  it("o painel aberto num resultado da busca não desmonta ao mudar ou limpar a busca", async () => {
    const user = userEvent.setup();
    abrir({ papel: "admin" });
    const busca = screen.getByRole("searchbox", { name: "Procurar nas configurações" });

    await user.type(busca, "chave");
    expect(montagensDasChaves).toBe(1);
    await user.type(busca, "z");
    expect(montagensDasChaves).toBe(1);
    await user.clear(busca);
    expect(montagensDasChaves).toBe(1);
    await user.click(secao("API"));
    expect(screen.getByText("painel das chaves")).toBeVisible();
    expect(montagensDasChaves).toBe(1);
  });

  it("as linhas que a busca esconde não perdem o que foi digitado", async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(secao("Conta"));
    await user.click(screen.getByRole("button", { name: "Trocar senha" }));
    const formulario = screen.getByRole("form", { name: "Trocar senha" });
    const campo = within(formulario).getByLabelText("Senha nova");
    await user.type(campo, "rascunho-de-teste");

    const busca = screen.getByRole("searchbox", { name: "Procurar nas configurações" });
    await user.type(busca, "sessao");
    expect(campo).not.toBeVisible();
    await user.clear(busca);

    const formularioPreservado = screen.getByRole("form", { name: "Trocar senha" });
    expect(formularioPreservado).toBeVisible();
    expect(within(formularioPreservado).getByLabelText("Senha nova")).toHaveValue("rascunho-de-teste");
  });

  it("fechar a janela zera a busca", async () => {
    const user = userEvent.setup();
    const props = { email: EMAIL, temSenha: true, onFechar: vi.fn(), onSair: vi.fn(), onTema: vi.fn() };
    function janela(aberta: boolean, secao?: string) {
      return (
        <ProvedorDaConta preferencias={TUTORIAL_JA_VISTO}>
          <Configuracoes {...props} aberta={aberta} secao={secao} />
        </ProvedorDaConta>
      );
    }
    const { rerender } = render(janela(true));
    await user.type(screen.getByRole("searchbox", { name: "Procurar nas configurações" }), "zzz");
    expect(screen.getByText("Nada encontrado para “zzz”.")).toBeVisible();

    rerender(janela(false));
    rerender(janela(true, "conciliacao"));

    expect(screen.getByRole("heading", { name: "Conciliação" })).toBeVisible();
    expect(screen.queryByText(/Nada encontrado/)).not.toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Procurar nas configurações" })).toHaveValue("");
  });

  it("lists Conta, Aparência and the rest: the team moved to the Empresas screen", () => {
    abrir();
    const nomes = within(screen.getByRole("navigation", { name: "Configurações" }))
      .getAllByRole("button")
      .map((botao) => botao.textContent);
    expect(nomes.slice(0, 2)).toEqual(["Conta", "Aparência"]);
    expect(nomes).not.toContain("Equipe");
  });

  it("does not find the invite line any more when searching", async () => {
    const user = userEvent.setup();
    abrir({ papel: "analista" });

    await user.type(screen.getByRole("searchbox", { name: "Procurar nas configurações" }), "convid");
    expect(screen.queryByText("Convidar pessoa")).not.toBeInTheDocument();
  });

  it("tells the admin to hand over the administration before deactivating the account", async () => {
    const user = userEvent.setup();
    abrir({ papel: "admin" });

    await user.click(secao("Conta"));
    expect(screen.getByText(/passe antes a administração para uma delas em Empresas › Equipe/)).toBeInTheDocument();
  });

  it("closes from the close button", async () => {
    const user = userEvent.setup();
    const { onFechar } = abrir();

    await user.click(screen.getByRole("button", { name: "Fechar configurações" }));
    expect(onFechar).toHaveBeenCalled();
  });

  it.each(["admin", "gestor"] as const)("o %s vê a seção API, com as chaves", async (papel) => {
    const user = userEvent.setup();
    abrir({ papel });

    await user.click(secao("API"));
    expect(screen.getByRole("heading", { name: "API" })).toBeInTheDocument();
    expect(screen.getByText("painel das chaves")).toBeInTheDocument();
  });

  it("o analista não vê a seção API", () => {
    abrir({ papel: "analista" });

    expect(screen.queryByRole("button", { name: "API" })).not.toBeInTheDocument();
  });

  it("com a conexão ligada no backend, o admin e o gestor veem a seção Conexões", async () => {
    carregarConexoesMcp.mockResolvedValue({ ok: true, dados: { itens: [], endereco: "https://api.ledgr.test/mcp" } });
    const user = userEvent.setup();
    abrir({ papel: "gestor" });

    await user.click(await screen.findByRole("button", { name: "Conexões" }));
    expect(screen.getByText("painel das conexões")).toBeInTheDocument();
  });

  it("mostra o conteúdo de API e de Conexões também nos resultados da busca", async () => {
    carregarConexoesMcp.mockResolvedValue({ ok: true, dados: { itens: [], endereco: "https://api.ledgr.test/mcp" } });
    const user = userEvent.setup();
    abrir({ papel: "admin" });
    await screen.findByRole("button", { name: "Conexões" });

    const busca = screen.getByRole("searchbox", { name: "Procurar nas configurações" });
    await user.type(busca, "chaves");
    expect(screen.getByText("painel das chaves")).toBeInTheDocument();

    await user.clear(busca);
    await user.type(busca, "chatgpt");
    expect(screen.getByText("painel das conexões")).toBeInTheDocument();
  });

  it("com a conexão desligada (404), não há seção Conexões", async () => {
    abrir({ papel: "admin" });

    await waitFor(() => expect(carregarConexoesMcp).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Conexões" })).not.toBeInTheDocument();
  });

  describe("quando as conexões não carregam", () => {
    const LISTA = { ok: true, dados: { itens: [], endereco: "https://api.ledgr.test/mcp" } };

    it.each([
      ["o backend recusa", () => carregarConexoesMcp.mockResolvedValueOnce({ ok: false, status: 503, erro: "Fora do ar." })],
      ["a action nem chega ao servidor", () => carregarConexoesMcp.mockRejectedValueOnce(new Error("Failed to fetch"))],
    ])("%s: a seção continua no menu, diz que não carregou e tenta de novo", async (_caso, falhar) => {
      carregarConexoesMcp.mockResolvedValue(LISTA);
      falhar();
      const user = userEvent.setup();
      abrir();

      await user.click(await screen.findByRole("button", { name: "Conexões" }));
      const linha = linhaDe("ChatGPT e Claude");
      expect(within(linha).getByText("Não foi possível carregar agora.")).toBeInTheDocument();
      // sem a lista não há passo a passo embaixo
      expect(linha).not.toHaveTextContent("Abaixo");
      expect(screen.queryByText("painel das conexões")).not.toBeInTheDocument();

      await user.click(within(linha).getByRole("button", { name: "Tentar de novo" }));
      expect(await screen.findByText("painel das conexões")).toBeInTheDocument();
      expect(carregarConexoesMcp).toHaveBeenCalledTimes(2);
    });

    it("tentando de novo pela busca, a linha fica no lugar em Carregando…", async () => {
      carregarConexoesMcp.mockResolvedValueOnce({ ok: false, status: 0, erro: SEM_SERVIDOR }).mockReturnValue(new Promise(() => {}));
      const user = userEvent.setup();
      abrir();
      await screen.findByRole("button", { name: "Conexões" });

      await user.type(screen.getByRole("searchbox", { name: "Procurar nas configurações" }), "chatgpt");
      await user.click(within(linhaDe("ChatGPT e Claude")).getByRole("button", { name: "Tentar de novo" }));
      expect(linhaDe("ChatGPT e Claude")).toHaveTextContent("Carregando…");
    });

    it("pedida antes de carregar, a seção abre em Carregando… em vez de cair em outra", async () => {
      carregarConexoesMcp.mockReturnValue(new Promise(() => {}));
      abrir({ secao: "conexoes" });

      expect(await screen.findByRole("heading", { name: "Conexões" })).toBeInTheDocument();
      expect(linhaDe("ChatGPT e Claude")).toHaveTextContent("Carregando…");
    });
  });

  it("o analista não pergunta pelas conexões", () => {
    abrir({ papel: "analista" });

    expect(carregarConexoesMcp).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Conexões" })).not.toBeInTheDocument();
  });

  it("com a flag de integração desligada, a seção Integração não aparece nem monta o painel", () => {
    abrir({ papel: "admin" });

    expect(screen.queryByRole("button", { name: "Integração" })).not.toBeInTheDocument();
    expect(montagensDaIntegracao).toBe(0);
  });

  it.each(["admin", "gestor"] as const)("com a flag ligada, o %s vê a seção Integração com o nome da empresa ativa no título", async (papel) => {
    const user = userEvent.setup();
    const empresa = { id: "e1", razaoSocial: "Telha Certa Ltda", nome: "Telha Certa", cnpj: "12345678000195" };
    render(
      <ProvedorDaEmpresa ativa={empresa} empresas={[empresa]}>
        <ProvedorDaConta preferencias={TUTORIAL_JA_VISTO} integracaoSistemaHabilitada>
          <Configuracoes aberta email={EMAIL} temSenha papel={papel} onFechar={vi.fn()} onSair={vi.fn()} onTema={vi.fn()} />
        </ProvedorDaConta>
      </ProvedorDaEmpresa>,
    );

    await user.click(secao("Integração"));
    expect(screen.getByRole("heading", { name: "Integração · Telha Certa" })).toBeInTheDocument();
    expect(screen.getByText(/busca o extrato do sistema apenas para o período/i)).toBeInTheDocument();
    expect(screen.getByText("painel da integração")).toBeInTheDocument();
  });

  it("mesmo com a flag ligada, o analista não vê a seção Integração", () => {
    render(
      <ProvedorDaConta preferencias={TUTORIAL_JA_VISTO} integracaoSistemaHabilitada>
        <Configuracoes aberta email={EMAIL} temSenha papel="analista" onFechar={vi.fn()} onSair={vi.fn()} onTema={vi.fn()} />
      </ProvedorDaConta>,
    );

    expect(screen.queryByRole("button", { name: "Integração" })).not.toBeInTheDocument();
    expect(montagensDaIntegracao).toBe(0);
  });
});

describe("Configurações: tutoriais, novidades, equipe e assinatura (22/12)", () => {
  it("mostra os tutoriais de novo: zera os vistos desta pessoa, e o da tela volta a abrir", async () => {
    const user = userEvent.setup();
    window.localStorage.clear();
    render(
      <ProvedorDaConta preferencias={{ tutoriaisDispensados: ["configuracoes", "extratos"], roteiroDispensado: false }} email={EMAIL}>
        <Configuracoes aberta email={EMAIL} temSenha onFechar={vi.fn()} onSair={vi.fn()} onTema={vi.fn()} />
      </ProvedorDaConta>,
    );
    await user.click(secao("Aparência"));
    await user.click(within(linhaDe("Tutoriais")).getByRole("button", { name: "Mostrar de novo" }));

    expect(within(linhaDe("Tutoriais")).getByRole("status")).toHaveTextContent("Feito");
    const guardadas = JSON.parse(window.localStorage.getItem(chaveDoDono("ledgr:preferencias", EMAIL))!);
    expect(guardadas.tutoriaisDispensados).toEqual([]);
    // quem está nas Configurações já passou pela Visão geral: as boas-vindas não abrem por cima
    expect(guardadas.boasVindasVista).toBe(true);
  });

  it("Sobre leva às Novidades com a data da última edição", async () => {
    const user = userEvent.setup();
    const { onFechar } = abrir();
    await user.click(secao("Sobre"));
    expect(linhaDe("Novidades")).toHaveTextContent(/Última atualização em \d{2}\/\d{2}\/\d{4}/);
    const link = within(linhaDe("Novidades")).getByRole("link", { name: "Ver as novidades" });
    expect(link).toHaveAttribute("href", "/novidades");
    await user.click(link);
    expect(onFechar).toHaveBeenCalled();
  });

  it("Sobre leva aos Termos de uso e à Política de privacidade, em outra aba", async () => {
    const user = userEvent.setup();
    const { onFechar } = abrir();
    await user.click(secao("Sobre"));

    const termos = within(linhaDe("Termos de uso")).getByRole("link", { name: "Ler os termos" });
    const politica = within(linhaDe("Política de privacidade")).getByRole("link", { name: "Ler a política" });
    expect(termos).toHaveAttribute("href", "/termos");
    expect(politica).toHaveAttribute("href", "/privacidade");
    for (const link of [termos, politica]) expect(link).toHaveAttribute("target", "_blank");
    expect(onFechar).not.toHaveBeenCalled();
  });

  it("Conta leva à Equipe, e à Assinatura só com a cobrança ligada", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <ProvedorDaConta preferencias={TUTORIAL_JA_VISTO}>
        <Configuracoes aberta email={EMAIL} temSenha onFechar={vi.fn()} onSair={vi.fn()} onTema={vi.fn()} />
      </ProvedorDaConta>,
    );
    await user.click(secao("Conta"));
    expect(within(linhaDe("Equipe e papéis")).getByRole("link", { name: "Abrir a Equipe" })).toHaveAttribute("href", "/empresas?aba=equipe");
    expect(screen.queryByText("Assinatura", { selector: ".cfg-linha-titulo" })).not.toBeInTheDocument();
    unmount();

    render(
      <ProvedorDaConta preferencias={TUTORIAL_JA_VISTO} cobrancaHabilitada>
        <Configuracoes aberta email={EMAIL} temSenha onFechar={vi.fn()} onSair={vi.fn()} onTema={vi.fn()} />
      </ProvedorDaConta>,
    );
    await user.click(secao("Conta"));
    expect(within(linhaDe("Assinatura")).getByRole("link", { name: "Ver a assinatura" })).toHaveAttribute("href", "/assinatura");
  });
});

describe("Configurações: o endereço da seção aberta", () => {
  beforeEach(() => window.history.replaceState(null, "", "/e/x/extratos?filtro=problema"));
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("acompanha a seção, sem mexer no resto do endereço nem criar um passo no histórico", async () => {
    const user = userEvent.setup();
    const passos = window.history.length;
    abrir();
    expect(window.location.search).toBe("?filtro=problema&configuracoes=aparencia");

    await user.click(secao("Atalhos de teclado"));
    expect(window.location.search).toBe("?filtro=problema&configuracoes=atalhos");
    expect(window.history.length).toBe(passos);
  });

  it("volta ao endereço quando uma releitura da página faz o Next regravá-lo sem ela", () => {
    const janela = () => (
      <ProvedorDaConta preferencias={TUTORIAL_JA_VISTO}>
        <Configuracoes aberta email={EMAIL} temSenha onFechar={vi.fn()} onSair={vi.fn()} onTema={vi.fn()} />
      </ProvedorDaConta>
    );
    const { rerender } = render(janela());
    window.history.replaceState(null, "", "/e/x/extratos?filtro=problema");
    rerender(janela());
    expect(window.location.search).toBe("?filtro=problema&configuracoes=aparencia");
  });

  it("traz à vista a aba da seção pedida: no celular, as abas rolam de lado", async () => {
    // o jsdom não tem o método, e o resto da suíte conta com isso
    const rolar = (Element.prototype.scrollIntoView = vi.fn());
    onTestFinished(() => void Reflect.deleteProperty(Element.prototype, "scrollIntoView"));
    abrir({ secao: "atalhos" });
    const aba = await screen.findByRole("button", { name: "Atalhos de teclado", current: "page" });
    expect(rolar.mock.contexts.at(-1)).toBe(aba);
  });

  it("uma seção que a pessoa não tem abre a primeira, e o endereço diz a que abriu", async () => {
    abrir({ papel: "analista", secao: "api" });
    expect(await screen.findByRole("heading", { name: "Conta" })).toBeInTheDocument();
    expect(window.location.search).toBe("?filtro=problema&configuracoes=conta");
  });

  it("das Novidades a volta é à tela de antes, sem a janela", async () => {
    const user = userEvent.setup();
    // quem fecha tira a seção do endereço (menu-lateral.tsx)
    abrir({ secao: "sobre", onFechar: () => window.history.replaceState(null, "", "/e/x/extratos?filtro=problema") });
    await user.click(await screen.findByRole("link", { name: "Ver as novidades" }));
    expect(sessionStorage.getItem("ledgr:voltar-da-ajuda")).toBe("/e/x/extratos?filtro=problema");
  });
});
