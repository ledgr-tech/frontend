import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { chaveDoDono } from "@/lib/chave-do-dono";
import {
  AvisoDeContaInativa,
  CONTA_INATIVA_SO_LEITURA,
  ProvedorDaConta,
  useContaInativa,
  useEmail,
  useIntegracaoSistema,
  useIntegracaoSistemaConfigurada,
  useIntegracaoSistemaHabilitada,
  useLimites,
  useMcpForaDoPlano,
  usePreferencias,
  useTemSenha,
} from "./conta";

const salvarPreferencias = vi.fn<(p: unknown) => Promise<boolean>>(async () => true);
vi.mock("../../../(auth)/acoes", () => ({ salvarPreferencias: (p: unknown) => salvarPreferencias(p) }));

function Sonda() {
  const p = usePreferencias();
  return (
    <div>
      <span>{p.carregado ? "carregado" : "carregando"}</span>
      <span>{p.tutorialDispensado("extratos") ? "extratos dispensado" : "extratos ativo"}</span>
      <span>{p.roteiroDispensado ? "roteiro dispensado" : "roteiro ativo"}</span>
      <span>{p.boasVindasVista ? "boas-vindas vistas" : "boas-vindas pendentes"}</span>
      <button onClick={() => p.dispensarTutorial("visao-geral")}>ver a visão geral</button>
      <button onClick={() => p.dispensarTutorial("extratos")}>dispensar tutorial</button>
      <button onClick={() => p.dispensarRoteiro()}>dispensar roteiro</button>
      <button onClick={() => p.mostrarTutoriaisDeNovo()}>mostrar de novo</button>
      <button onClick={() => { p.dispensarTutorial("extratos"); p.dispensarRoteiro(); }}>dispensar os dois</button>
    </div>
  );
}

function SondaDosLimites() {
  const limites = useLimites();
  return <span>{limites ? `empresas ${limites.empresas?.usadas}/${limites.empresas?.maximo}` : "sem limites"}</span>;
}

describe("a conta tem senha?", () => {
  it("o provedor entrega o temSenha; sem ele, e fora do provedor, é verdadeiro (a conta única antiga tinha senha)", () => {
    function Sonda() {
      return <span>{useTemSenha() ? "com senha" : "só Google"}</span>;
    }
    const { unmount } = render(
      <ProvedorDaConta preferencias={null} temSenha={false}>
        <Sonda />
      </ProvedorDaConta>,
    );
    expect(screen.getByText("só Google")).toBeInTheDocument();
    unmount();
    render(
      <ProvedorDaConta preferencias={null}>
        <Sonda />
      </ProvedorDaConta>,
    );
    expect(screen.getByText("com senha")).toBeInTheDocument();
    render(<Sonda />);
    expect(screen.getAllByText("com senha")).toHaveLength(2);
  });
});

describe("o e-mail de quem está logado", () => {
  it("o provedor o entrega; sem ele, e fora do provedor, é vazio", () => {
    function Sonda() {
      return <span>{`[${useEmail()}]`}</span>;
    }
    const { unmount } = render(
      <ProvedorDaConta preferencias={null} email="ana@x.com">
        <Sonda />
      </ProvedorDaConta>,
    );
    expect(screen.getByText("[ana@x.com]")).toBeInTheDocument();
    unmount();
    render(<Sonda />);
    expect(screen.getByText("[]")).toBeInTheDocument();
  });
});

describe("limites do plano", () => {
  it("o provedor os entrega, e sem eles (ou fora do provedor) é null", () => {
    const { unmount } = render(
      <ProvedorDaConta preferencias={null} limites={{ empresas: { usadas: 2, maximo: 3 }, usuarios: null }}>
        <SondaDosLimites />
      </ProvedorDaConta>,
    );
    expect(screen.getByText("empresas 2/3")).toBeInTheDocument();
    unmount();

    render(
      <ProvedorDaConta preferencias={null}>
        <SondaDosLimites />
      </ProvedorDaConta>,
    );
    expect(screen.getByText("sem limites")).toBeInTheDocument();
    render(<SondaDosLimites />);
    expect(screen.getAllByText("sem limites")).toHaveLength(2);
  });
});

describe("integração com o sistema de gestão (#253)", () => {
  it("o provedor entrega a flag e o estado da empresa ativa; sem eles ou fora do provedor, ambos são falsos", () => {
    function SondaIntegracao() {
      const habilitada = useIntegracaoSistemaHabilitada();
      const configurada = useIntegracaoSistemaConfigurada();
      const ambos = useIntegracaoSistema();
      return (
        <span>
          {`h=${habilitada};c=${configurada};j=${ambos.habilitada}/${ambos.configurada}`}
        </span>
      );
    }
    const { unmount } = render(
      <ProvedorDaConta preferencias={null} integracaoSistemaHabilitada integracaoSistemaConfigurada>
        <SondaIntegracao />
      </ProvedorDaConta>,
    );
    expect(screen.getByText("h=true;c=true;j=true/true")).toBeInTheDocument();
    unmount();

    render(
      <ProvedorDaConta preferencias={null}>
        <SondaIntegracao />
      </ProvedorDaConta>,
    );
    expect(screen.getByText("h=false;c=false;j=false/false")).toBeInTheDocument();
    render(<SondaIntegracao />);
    expect(screen.getAllByText("h=false;c=false;j=false/false")).toHaveLength(2);
  });
});

describe("conexão com assistentes de IA fora do plano (#393)", () => {
  function SondaDoMcp() {
    return <span>{useMcpForaDoPlano() ? "fora do plano" : "no plano"}</span>;
  }

  it("só com a cobrança ligada e o mcpLiberado falso a conexão está fora do plano", () => {
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada mcpLiberado={false}>
        <SondaDoMcp />
      </ProvedorDaConta>,
    );
    expect(screen.getByText("fora do plano")).toBeInTheDocument();
  });

  it("com a cobrança desligada, o mcpLiberado falso não tira a conexão do plano", () => {
    render(
      <ProvedorDaConta preferencias={null} mcpLiberado={false}>
        <SondaDoMcp />
      </ProvedorDaConta>,
    );
    expect(screen.getByText("no plano")).toBeInTheDocument();
  });

  it("com a cobrança ligada e sem o campo (backend antigo), a conexão está no plano", () => {
    render(
      <ProvedorDaConta preferencias={null} cobrancaHabilitada>
        <SondaDoMcp />
      </ProvedorDaConta>,
    );
    expect(screen.getByText("no plano")).toBeInTheDocument();
  });

  it("fora do provedor, a conexão está no plano", () => {
    render(<SondaDoMcp />);
    expect(screen.getByText("no plano")).toBeInTheDocument();
  });
});

describe("ProvedorDaConta", () => {
  beforeEach(() => {
    window.localStorage.clear();
    salvarPreferencias.mockClear();
  });

  it("junta o que veio da conta com o navegador", async () => {
    window.localStorage.setItem(
      "ledgr:preferencias:ana@example.com",
      JSON.stringify({ tutoriaisDispensados: ["extratos"], roteiroDispensado: false }),
    );
    render(
      <ProvedorDaConta email="ana@example.com" preferencias={{ tutoriaisDispensados: [], roteiroDispensado: true }}>
        <Sonda />
      </ProvedorDaConta>,
    );
    await waitFor(() => expect(screen.getByText("carregado")).toBeInTheDocument());
    expect(screen.getByText("extratos dispensado")).toBeInTheDocument();
    expect(screen.getByText("roteiro dispensado")).toBeInTheDocument();
  });

  it("dispensar guarda no navegador e manda para a conta, uma vez", async () => {
    render(
      <ProvedorDaConta email="ana@example.com" preferencias={null}>
        <Sonda />
      </ProvedorDaConta>,
    );
    await waitFor(() => expect(screen.getByText("carregado")).toBeInTheDocument());
    await act(async () => screen.getByText("dispensar tutorial").click());
    expect(screen.getByText("extratos dispensado")).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(chaveDoDono("ledgr:preferencias", "ana@example.com"))!).tutoriaisDispensados).toEqual(["extratos"]);
    expect(salvarPreferencias).toHaveBeenCalledTimes(1);
    expect(salvarPreferencias).toHaveBeenCalledWith({ tutoriaisDispensados: ["extratos"], roteiroDispensado: false, boasVindasVista: false });

    await act(async () => screen.getByText("dispensar roteiro").click());
    expect(screen.getByText("roteiro dispensado")).toBeInTheDocument();
    expect(salvarPreferencias).toHaveBeenLastCalledWith({ tutoriaisDispensados: ["extratos"], roteiroDispensado: true, boasVindasVista: false });
  });

  it("duas gravações seguidas, antes do próximo render, somam: a segunda não apaga a primeira", async () => {
    render(
      <ProvedorDaConta email="ana@example.com" preferencias={null}>
        <Sonda />
      </ProvedorDaConta>,
    );
    await waitFor(() => expect(screen.getByText("carregado")).toBeInTheDocument());
    await act(async () => screen.getByText("dispensar os dois").click());
    expect(screen.getByText("extratos dispensado")).toBeInTheDocument();
    expect(screen.getByText("roteiro dispensado")).toBeInTheDocument();
    expect(salvarPreferencias).toHaveBeenLastCalledWith({ tutoriaisDispensados: ["extratos"], roteiroDispensado: true, boasVindasVista: false });
  });

  it("o tutorial de outra tela não esconde as boas-vindas; o da Visão geral, sim", async () => {
    render(
      <ProvedorDaConta email="ana@example.com" preferencias={null}>
        <Sonda />
      </ProvedorDaConta>,
    );
    await waitFor(() => expect(screen.getByText("carregado")).toBeInTheDocument());
    await act(async () => screen.getByText("dispensar tutorial").click());
    expect(screen.getByText("boas-vindas pendentes")).toBeInTheDocument();
    await act(async () => screen.getByText("ver a visão geral").click());
    expect(screen.getByText("boas-vindas vistas")).toBeInTheDocument();
  });

  it("ao trocar o e-mail, carrega somente as preferências da pessoa que entrou", async () => {
    const sonda = (email: string) => (
      <ProvedorDaConta email={email} preferencias={null}>
        <Sonda />
      </ProvedorDaConta>
    );
    const { rerender } = render(sonda("ana@example.com"));
    await act(async () => screen.getByText("dispensar tutorial").click());
    await act(async () => screen.getByText("dispensar roteiro").click());

    rerender(sonda("bia@example.com"));
    expect(screen.getByText("extratos ativo")).toBeInTheDocument();
    expect(screen.getByText("roteiro ativo")).toBeInTheDocument();

    rerender(sonda("ana@example.com"));
    expect(screen.getByText("extratos dispensado")).toBeInTheDocument();
    expect(screen.getByText("roteiro dispensado")).toBeInTheDocument();
  });
});

describe("a conta inativa (backend #214)", () => {
  function Escrita() {
    const inativa = useContaInativa();
    return (
      <>
        <button type="button" disabled={inativa}>
          Salvar
        </button>
        <AvisoDeContaInativa />
      </>
    );
  }

  it("desliga a escrita e explica com o texto da conta, nunca o do papel", () => {
    render(
      <ProvedorDaConta preferencias={null} contaInativa>
        <Escrita />
      </ProvedorDaConta>,
    );
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    expect(screen.getByText(CONTA_INATIVA_SO_LEITURA)).toBeInTheDocument();
  });

  it("sem o campo, e fora do provedor, a conta está ativa: nada muda", () => {
    const { unmount } = render(
      <ProvedorDaConta preferencias={null}>
        <Escrita />
      </ProvedorDaConta>,
    );
    expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled();
    expect(screen.queryByText(CONTA_INATIVA_SO_LEITURA)).not.toBeInTheDocument();
    unmount();
    render(<Escrita />);
    expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled();
  });
});

describe("mostrar os tutoriais de novo (Configurações › Aparência)", () => {
  it("o tutorial volta, a lista velha do GET /me não o devolve, e as boas-vindas não reabrem", async () => {
    window.localStorage.clear();
    render(
      <ProvedorDaConta preferencias={{ tutoriaisDispensados: ["extratos", "visao-geral"], roteiroDispensado: false }} email="ana@x.com">
        <Sonda />
      </ProvedorDaConta>,
    );
    await waitFor(() => expect(screen.getByText("carregado")).toBeInTheDocument());
    expect(screen.getByText("extratos dispensado")).toBeInTheDocument();
    act(() => screen.getByRole("button", { name: "mostrar de novo" }).click());
    // o GET /me desta carga ainda traz "extratos": somado, desfaria o que a pessoa pediu
    expect(screen.getByText("extratos ativo")).toBeInTheDocument();
    expect(screen.getByText("boas-vindas vistas")).toBeInTheDocument();
    expect(salvarPreferencias).toHaveBeenLastCalledWith(expect.objectContaining({ tutoriaisDispensados: [], boasVindasVista: true }));
  });
});
