import { describe, it, expect, vi, beforeEach } from "vitest";
import type { EmpresaDaConta } from "@/lib/empresa-ativa";
import AppLayout from "./layout";

const A = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const B = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const params = Promise.resolve({ empresa: A });
const EMPRESAS: EmpresaDaConta[] = [
  { id: A, razaoSocial: "Padaria Ltda", nome: "Padaria Ltda", cnpj: "11222333000181" },
  { id: B, razaoSocial: "Mercado Ltda", nome: "Mercadinho", cnpj: "11444777000161" },
];
/** O Shell dentro do provedor da empresa: o que o layout devolve. */
const shell = (elemento: { props: { children: { props: Record<string, unknown> } } }) => elemento.props.children.props;

const auth = vi.fn();
vi.mock("@/auth", () => ({
  auth: () => auth(),
}));

const redirect = vi.fn();
const notFound = vi.fn();
vi.mock("next/navigation", () => ({
  notFound: () => {
    notFound();
    throw new Error("NEXT_NOT_FOUND");
  },
  // o redirect do Next interrompe a renderização lançando; o mock imita isso,
  // senão o teste seguiria para um caminho que na vida real nunca roda
  redirect: (destino: string) => {
    redirect(destino);
    throw new Error("NEXT_REDIRECT");
  },
}));

const contaDaSessao = vi.fn();
vi.mock("../../../(auth)/acoes", () => ({ contaDaSessao: () => contaDaSessao() }));

const carregarAvisos = vi.fn();
vi.mock("./conciliacoes/acoes", () => ({ carregarAvisos: () => carregarAvisos() }));

vi.mock("./shell", () => ({
  Shell: ({ email, children }: { email: string; children: React.ReactNode }) => (
    <div data-email={email}>{children}</div>
  ),
}));

describe("AppLayout", () => {
  beforeEach(() => {
    auth.mockReset();
    redirect.mockClear();
    notFound.mockClear();
    carregarAvisos.mockReset().mockResolvedValue({ ok: true, dados: [] });
    contaDaSessao.mockReset();
    contaDaSessao.mockResolvedValue({ empresa: "", temSenha: true, empresas: [], preferencias: null, assinatura: null });
  });

  it("quando a empresa deixa de aparecer para o analista restrito, abre a seleção sem usar o fallback legado", async () => {
    auth.mockResolvedValue({ user: { email: "analista@prazo.test" } });
    for (const empresas of [[], EMPRESAS.filter(e => e.id !== A)]) {
      contaDaSessao.mockResolvedValue({ empresas, acessoRestrito: true });
      await expect(AppLayout({ children: "conteúdo", params })).rejects.toThrow("NEXT_REDIRECT");
      expect(redirect).toHaveBeenCalledWith("/acesso-empresas");
      expect(notFound).not.toHaveBeenCalled();
    }
  });

  it("a conta inativa vem do GET /me (backend #214): o shell avisa desde a entrada (#594)", async () => {
    auth.mockResolvedValue({ user: { email: "financeiro@telhacerta.com.br" } });
    expect(shell(await AppLayout({ children: "conteúdo", params })).contaInativa).toBe(false);

    contaDaSessao.mockResolvedValue({ empresa: "", temSenha: true, empresas: [], preferencias: null, assinatura: null, contaInativa: true });
    expect(shell(await AppLayout({ children: "conteúdo", params })).contaInativa).toBe(true);
  });

  it("começa a ler os avisos sem esperar o GET /me e entrega a promessa ao shell, sem esperar por ela", async () => {
    auth.mockResolvedValue({ user: { email: "financeiro@telhacerta.com.br" } });
    let responder!: (conta: unknown) => void;
    contaDaSessao.mockReturnValue(new Promise((resolver) => { responder = resolver; }));
    const pendente = new Promise(() => {});
    carregarAvisos.mockReturnValue({ catch: () => pendente });

    const tela = AppLayout({ children: "conteúdo", params });
    await vi.waitFor(() => expect(contaDaSessao).toHaveBeenCalled());
    expect(carregarAvisos).toHaveBeenCalledOnce();
    responder({ empresa: "", temSenha: true, empresas: [], preferencias: null, assinatura: null });
    expect(shell(await tela).avisos).toBe(pendente);
  });

  it("avisos que lançam viram falha de leitura, não uma promessa rejeitada", async () => {
    auth.mockResolvedValue({ user: { email: "financeiro@telhacerta.com.br" } });
    carregarAvisos.mockRejectedValue(new Error("caiu"));
    await expect(shell(await AppLayout({ children: "conteúdo", params })).avisos).resolves.toMatchObject({ ok: false });
  });

  it("sem sessão ou com a empresa inválida, não lê aviso nenhum", async () => {
    auth.mockResolvedValue(null);
    await expect(AppLayout({ children: "conteúdo", params })).rejects.toThrow("NEXT_REDIRECT");
    auth.mockResolvedValue({ user: { email: "a@b.com" } });
    await expect(AppLayout({ children: "conteúdo", params: Promise.resolve({ empresa: "xyz" }) })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(carregarAvisos).not.toHaveBeenCalled();
  });

  it("o mcp_liberado do GET /me chega ao shell (#393); sem o campo, liberado", async () => {
    auth.mockResolvedValue({ user: { email: "financeiro@telhacerta.com.br" } });
    expect(shell(await AppLayout({ children: "conteúdo", params })).mcpLiberado).toBe(true);

    contaDaSessao.mockResolvedValue({ empresa: "", temSenha: true, empresas: [], preferencias: null, assinatura: null, mcpLiberado: false });
    expect(shell(await AppLayout({ children: "conteúdo", params })).mcpLiberado).toBe(false);

    contaDaSessao.mockResolvedValue({ empresa: "", temSenha: true, empresas: [], preferencias: null, assinatura: null, mcpLiberado: true });
    expect(shell(await AppLayout({ children: "conteúdo", params })).mcpLiberado).toBe(true);
  });

  it("o GET /me que falhou chega ao shell como indisponível", async () => {
    auth.mockResolvedValue({ user: { email: "financeiro@telhacerta.com.br" } });
    expect(shell(await AppLayout({ children: "conteúdo", params })).indisponivel).toBe(false);

    contaDaSessao.mockResolvedValue({ empresa: "", temSenha: true, papel: "analista", empresas: [], preferencias: null, assinatura: null, indisponivel: true });
    expect(shell(await AppLayout({ children: "conteúdo", params })).indisponivel).toBe(true);
  });

  it("a conta de demonstração chega ao shell; sem o GET /me não dá para saber, e vale como se fosse (#730)", async () => {
    auth.mockResolvedValue({ user: { email: "financeiro@telhacerta.com.br" } });
    const conta = { empresa: "", temSenha: true, empresas: [], preferencias: null, assinatura: null };
    for (const [doMe, esperado] of [[{}, false], [{ demonstracao: true }, true], [{ indisponivel: true }, true]] as const) {
      contaDaSessao.mockResolvedValue({ ...conta, ...doMe });
      expect(shell(await AppLayout({ children: "conteúdo", params })).demonstracao).toBe(esperado);
    }
  });

  it("manda para o login quando não há sessão", async () => {
    auth.mockResolvedValue(null);
    // a checagem é no servidor: a página protegida nem chega a ser montada
    await expect(AppLayout({ children: "conteúdo", params })).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/login");
  });

  it("manda para o login quando a sessão veio sem e-mail", async () => {
    auth.mockResolvedValue({ user: {} });
    await expect(AppLayout({ children: "conteúdo", params })).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/login");
  });

  it("entrega o e-mail da sessão para o shell", async () => {
    auth.mockResolvedValue({ user: { email: "financeiro@telhacerta.com.br" } });
    const elemento = await AppLayout({ children: "conteúdo", params });
    expect(redirect).not.toHaveBeenCalled();
    expect(shell(elemento).email).toBe("financeiro@telhacerta.com.br");
  });

  it("entrega as preferências da conta para o shell, null quando o /me não manda", async () => {
    auth.mockResolvedValue({ user: { email: "financeiro@telhacerta.com.br" } });
    const elemento = await AppLayout({ children: "conteúdo", params });
    expect(shell(elemento).preferencias).toBeNull();
  });

  it("entrega ao shell o papel da pessoa", async () => {
    auth.mockResolvedValue({ user: { email: "financeiro@telhacerta.com.br" } });
    contaDaSessao.mockResolvedValue({
      empresa: "Telha Certa Ltda",
      temSenha: true,
      papel: "gestor",
      empresas: [],
      preferencias: null,
      assinatura: null,
    });
    const elemento = await AppLayout({ children: "conteúdo", params });
    expect(shell(elemento).papel).toBe("gestor");
  });

  it("entrega ao shell os limites do plano, null quando o /me não manda", async () => {
    auth.mockResolvedValue({ user: { email: "financeiro@telhacerta.com.br" } });
    const limites = { empresas: { usadas: 2, maximo: 3 }, usuarios: null };
    contaDaSessao.mockResolvedValue({
      empresa: "Telha Certa Ltda",
      temSenha: true,
      papel: "admin",
      empresas: [],
      preferencias: null,
      assinatura: null,
      limites,
    });
    expect(shell(await AppLayout({ children: "conteúdo", params })).limites).toEqual(limites);

    contaDaSessao.mockResolvedValue({ empresa: "", temSenha: true, empresas: [], preferencias: null, assinatura: null, limites: null });
    expect(shell(await AppLayout({ children: "conteúdo", params })).limites).toBeNull();
  });

  // ia para /plano, que não grava nada desde o backend #311, e voltava para cá em laço (#636)
  it("conta sem plano entra: é na Assinatura, dentro do app, que ela assina ou usa o código", async () => {
    auth.mockResolvedValue({ user: { email: "financeiro@telhacerta.com.br" } });
    contaDaSessao.mockResolvedValue({
      empresa: "Telha Certa Ltda",
      temSenha: true,
      empresas: [],
      preferencias: null,
      assinatura: { situacao: "sem_plano", plano: null, testeTerminaEm: null },
    });
    const elemento = await AppLayout({ children: "conteúdo", params });
    expect(redirect).not.toHaveBeenCalled();
    expect(shell(elemento).assinatura).toMatchObject({ situacao: "sem_plano" });
  });

  it("em teste ou sem a informação, entra normalmente", async () => {
    auth.mockResolvedValue({ user: { email: "financeiro@telhacerta.com.br" } });
    contaDaSessao.mockResolvedValue({
      empresa: "Telha Certa Ltda",
      temSenha: true,
      empresas: [],
      preferencias: null,
      assinatura: { situacao: "teste", plano: "padrao", testeTerminaEm: "2026-10-29" },
    });
    await AppLayout({ children: "conteúdo", params });
    expect(redirect).not.toHaveBeenCalled();
  });

  describe("a empresa da URL (#169)", () => {
    const sessao = { user: { email: "financeiro@telhacerta.com.br" } };
    const conta = (empresas: typeof EMPRESAS | []) => ({
      empresa: "Escritório Contábil Ltda",
      temSenha: true,
      papel: "admin",
      empresas,
      preferencias: null,
      assinatura: null,
    });

    it("um segmento que não é UUID dá 404, sem nem falar com o backend", async () => {
      auth.mockResolvedValue(sessao);
      await expect(AppLayout({ children: "x", params: Promise.resolve({ empresa: "abc" }) })).rejects.toThrow("NEXT_NOT_FOUND");
      expect(contaDaSessao).not.toHaveBeenCalled();
    });

    it("um UUID que não é de empresa da conta dá 404", async () => {
      auth.mockResolvedValue(sessao);
      contaDaSessao.mockResolvedValue(conta(EMPRESAS));
      await expect(AppLayout({ children: "x", params: Promise.resolve({ empresa: "5a5a5a5a-1b2c-4d3e-8f4a-0b1c2d3e4f5a" }) })).rejects.toThrow(
        "NEXT_NOT_FOUND",
      );
    });

    it("sem a lista de empresas (backend anterior ao #133, ou o /me fora do ar), aceita o UUID e segue", async () => {
      auth.mockResolvedValue(sessao);
      contaDaSessao.mockResolvedValue(conta([]));
      const elemento = await AppLayout({ children: "x", params });
      expect(notFound).not.toHaveBeenCalled();
      expect(elemento.props.ativa).toEqual({ id: A, razaoSocial: "Escritório Contábil Ltda", nome: "Escritório Contábil Ltda", cnpj: "" });
      expect(elemento.props.empresas).toEqual([elemento.props.ativa]);
    });

    it("com a empresa da conta, entrega a ativa e as demais ao provedor, e os nomes ao shell", async () => {
      auth.mockResolvedValue(sessao);
      contaDaSessao.mockResolvedValue(conta(EMPRESAS));
      const elemento = await AppLayout({ children: "x", params: Promise.resolve({ empresa: B }) });
      expect(elemento.props.ativa).toEqual(EMPRESAS[1]);
      expect(elemento.props.empresas).toEqual(EMPRESAS);
      // o cabeçalho das telas mostra o nome da empresa ativa (de exibição, quando há); o cartão do usuário, a conta (o escritório)
      expect(shell(elemento).empresa).toBe("Mercadinho");
      expect(shell(elemento).nomeDaConta).toBe("Escritório Contábil Ltda");
    });

    it("sem sessão, o login vem antes de qualquer conferência da empresa", async () => {
      auth.mockResolvedValue(null);
      await expect(AppLayout({ children: "x", params: Promise.resolve({ empresa: "abc" }) })).rejects.toThrow("NEXT_REDIRECT");
      expect(notFound).not.toHaveBeenCalled();
    });

    it("entrega a flag e o estado da integração com o sistema da empresa ativa ao shell", async () => {
      auth.mockResolvedValue(sessao);
      contaDaSessao.mockResolvedValue({
        ...conta([
          { ...EMPRESAS[0], integracaoSistemaConfigurada: true },
          { ...EMPRESAS[1], integracaoSistemaConfigurada: false },
        ]),
        integracaoSistemaHabilitada: true,
      });

      const elA = await AppLayout({ children: "x", params: Promise.resolve({ empresa: A }) });
      expect(shell(elA).integracaoSistemaHabilitada).toBe(true);
      expect(shell(elA).integracaoSistemaConfigurada).toBe(true);

      const elB = await AppLayout({ children: "x", params: Promise.resolve({ empresa: B }) });
      expect(shell(elB).integracaoSistemaHabilitada).toBe(true);
      expect(shell(elB).integracaoSistemaConfigurada).toBe(false);

      // flag desligada força configurada para false mesmo se a empresa vier true
      contaDaSessao.mockResolvedValue({
        ...conta([{ ...EMPRESAS[0], integracaoSistemaConfigurada: true }]),
        integracaoSistemaHabilitada: false,
      });
      const elOff = await AppLayout({ children: "x", params: Promise.resolve({ empresa: A }) });
      expect(shell(elOff).integracaoSistemaHabilitada).toBe(false);
      expect(shell(elOff).integracaoSistemaConfigurada).toBe(false);
    });
  });
});
