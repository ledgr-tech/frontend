import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import * as avatar from "@/lib/iniciais";
import type { Papel } from "@/lib/papel";
import type { LimitesDaConta } from "@/lib/limites";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";
import { CONTA_INATIVA_SO_LEITURA, ProvedorDaConta } from "../conta";
import { PainelDaEquipe } from "./painel-da-equipe";
import { useEquipe } from "./use-equipe";
import { TransferirAdmin } from "./transferir-admin";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { quadroAntesDoReact } from "@/tests/quadro-adiantado";

// as ações são a fronteira com o backend; aqui devolvem o que ele responderia
const carregarEquipe = vi.fn();
const convidar = vi.fn();
const reenviarConvite = vi.fn();
const cancelarConvite = vi.fn();
const removerPessoa = vi.fn();
const trocarPapel = vi.fn();
const transferirAdmin = vi.fn();
const listarAcessos = vi.fn();
const alterarAcesso = vi.fn();
vi.mock("../equipe/acoes", () => ({
  listarAcessos: (...args: unknown[]) => listarAcessos(...args),
  alterarAcesso: (...args: unknown[]) => alterarAcesso(...args),
  trocarPapel: (...args: unknown[]) => trocarPapel(...args),
  transferirAdmin: (...args: unknown[]) => transferirAdmin(...args),
  carregarEquipe: (...args: unknown[]) => carregarEquipe(...args),
  convidar: (...args: unknown[]) => convidar(...args),
  reenviarConvite: (...args: unknown[]) => reenviarConvite(...args),
  cancelarConvite: (...args: unknown[]) => cancelarConvite(...args),
  removerPessoa: (...args: unknown[]) => removerPessoa(...args),
}));
vi.mock("../../../../(auth)/acoes", () => ({ salvarPreferencias: async () => true }));

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }), usePathname: () => "/e/x/empresas" }));

const ADMIN = { id: "u1", nome: "Ana", email: "ana@x.com", papel: "admin" };
const BIA = { id: "u2", nome: "Bia", email: "bia@x.com", papel: "analista" };
const GESTOR = { id: "u3", nome: "Gil", email: "gil@x.com", papel: "gestor" };
const CONVITE = { id: "c1", email: "caio@x.com", papel: "analista", enviadoEm: "16/10/2026", valeAte: "23/10/2026" };

/** A equipe como a tela a monta: o hook que carrega e o painel que mostra, com o convite aberto. */
function Equipe({ aberto = true }: { aberto?: boolean }) {
  const equipe = useEquipe();
  const [conviteAberto, setConviteAberto] = useState(aberto);
  return <PainelDaEquipe {...equipe} conviteAberto={conviteAberto} aoFecharConvite={() => setConviteAberto(false)} />;
}

function montar(papel: Papel = "admin", email = ADMIN.email, limites: LimitesDaConta | null = null, aberto = true, temSenha = true, inativa = false, indisponivel = false) {
  return render(
    <ProvedorDaConta cobrancaHabilitada preferencias={null} limites={limites} papel={papel} email={email} temSenha={temSenha} contaInativa={inativa} indisponivel={indisponivel}>
      <Equipe aberto={aberto} />
    </ProvedorDaConta>,
  );
}

/** A linha de uma pessoa ou de um convite na tabela, pelo nome ou e-mail. */
function linhaDe(nome: string) {
  return screen.getByText(nome, { selector: ".equipe-nome" }).closest("tr")!;
}

/** Escolhe a pessoa ou o convite na lista e devolve o painel ao lado, onde ficam as ações. */
function painelDe(nome: string) {
  fireEvent.click(screen.getByText(nome, { selector: ".equipe-nome" }));
  return screen.getByRole("complementary", { name: /escolhid/ });
}

/** Pede para cancelar o convite e confirma. */
async function cancelarOConvite(user: ReturnType<typeof userEvent.setup>) {
  const cancelar = () => within(painelDe("caio@x.com")).getByRole("button", { name: "Cancelar convite" });
  await user.click(cancelar());
  await user.click(cancelar());
}

beforeEach(() => {
  vi.clearAllMocks();
  carregarEquipe.mockResolvedValue({ ok: true, dados: { pessoas: [ADMIN, BIA], convites: [CONVITE] } });
});

describe("acesso por empresa", () => {
  const sol = { id: "e1", nome: "Sol", razaoSocial: "Sol Ltda", cnpj: "12345678000190" };
  const lua = { id: "e2", nome: "Lua", razaoSocial: "Lua Ltda", cnpj: "11222333000181" };
  const acesso = {
    id: "a1",
    empresa: { id: sol.id, razao_social: sol.razaoSocial, nome_exibicao: null, cnpj: sol.cnpj },
    situacao: "ativo",
    concedido_em: "2026-12-01T12:00:00Z",
    concedido_por: { nome: "Ana" },
    expira_em: "2026-12-15T12:00:00Z",
    revogado_em: null,
    revogado_por: null,
  };

  function montarComAcessos(papel: "admin" | "gestor", inativa: boolean, convite = false) {
    render(
      <ProvedorDaEmpresa ativa={sol} empresas={[sol, lua]} acessoPorEmpresa>
        <ProvedorDaConta preferencias={null} papel={papel} email={papel === "admin" ? ADMIN.email : GESTOR.email} contaInativa={inativa}>
          <Equipe aberto={convite} />
        </ProvedorDaConta>
      </ProvedorDaEmpresa>,
    );
  }

  it.each(["admin", "gestor"] as const)("na conta inativa, %s pode restringir e revogar, sem ampliar acessos", async (papel) => {
    listarAcessos.mockReset()
      .mockResolvedValueOnce({ ok: true, dados: { restrito: false, itens: [acesso] } })
      .mockResolvedValueOnce({ ok: true, dados: { restrito: true, itens: [acesso] } })
      .mockResolvedValueOnce({ ok: true, dados: { restrito: true, itens: [] } });
    alterarAcesso.mockResolvedValue({ ok: true, dados: null });
    montarComAcessos(papel, true);
    await screen.findByText("Bia", { selector: ".equipe-nome" });
    fireEvent.click(within(painelDe("Bia")).getByRole("button", { name: "Gerenciar acesso" }));
    const janela = within(screen.getByRole("dialog", { name: "Acesso de Bia" }));
    const restricao = await janela.findByLabelText("Restringir às empresas liberadas");
    expect(janela.getByText(/conta inativa/i)).toBeInTheDocument();
    expect(janela.getByText("Sol Ltda")).toBeInTheDocument();
    expect(janela.getByText("Estender")).toBeDisabled();
    fireEvent.click(janela.getByText("Conceder acesso"));
    expect(janela.getByLabelText(/Lua/)).toBeDisabled();
    expect(janela.getByText("Conceder às selecionadas")).toBeDisabled();

    fireEvent.click(restricao);
    fireEvent.click(janela.getByText("Confirmar"));
    expect(alterarAcesso).toHaveBeenCalledWith(BIA.id, { acao: "restringir", restrito: true });
    const restrita = await janela.findByRole("checkbox", { name: "Restringir às empresas liberadas", checked: true });
    expect(restrita).toBeDisabled();

    fireEvent.click(janela.getByText("Revogar"));
    fireEvent.click(janela.getByText("Confirmar"));
    expect(alterarAcesso).toHaveBeenCalledWith(BIA.id, { acao: "revogar", id: acesso.id });
    expect(await janela.findByText("Acessos ativos (0)")).toBeInTheDocument();
  });

  it("a confirmação do acesso recebe o foco, Cancelar o devolve e o resultado o recebe", async () => {
    const user = userEvent.setup();
    listarAcessos.mockResolvedValue({ ok: true, dados: { restrito: true, itens: [acesso] } });
    alterarAcesso.mockResolvedValue({ ok: true, dados: null });
    montarComAcessos("admin", false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });
    await user.click(within(painelDe("Bia")).getByRole("button", { name: "Gerenciar acesso" }));
    const janela = within(screen.getByRole("dialog", { name: "Acesso de Bia" }));

    for (const nome of ["Revogar", "Restringir às empresas liberadas"]) {
      const controle = await janela.findByText(nome);
      await user.click(controle);
      expect(janela.getByRole("button", { name: "Cancelar" })).toHaveFocus();
      await user.keyboard("{Enter}");
      await waitFor(() => expect(nome === "Revogar" ? controle : janela.getByLabelText(nome)).toHaveFocus());
    }

    await user.click(janela.getByText("Revogar"));
    await user.click(janela.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(janela.getByText("Acesso atualizado.")).toHaveFocus());
  });

  it("na conta ativa, permite ampliar acessos e exclui da busca as empresas já liberadas", async () => {
    listarAcessos.mockResolvedValue({ ok: true, dados: { restrito: true, itens: [acesso] } });
    montarComAcessos("admin", false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });
    fireEvent.click(within(painelDe("Bia")).getByRole("button", { name: "Gerenciar acesso" }));
    const janela = within(screen.getByRole("dialog", { name: "Acesso de Bia" }));
    expect(await janela.findByLabelText("Restringir às empresas liberadas")).toBeEnabled();
    expect(janela.getByText("Estender")).toBeEnabled();
    fireEvent.click(janela.getByText("Conceder acesso"));
    expect(janela.queryByLabelText(/Sol ·/)).not.toBeInTheDocument();
    fireEvent.change(janela.getByLabelText("Buscar empresas"), { target: { value: "11.222.333/0001-81" } });
    fireEvent.click(janela.getByLabelText("Lua · 11.222.333/0001-81"));
    expect(janela.getByText("Conceder às selecionadas")).toBeEnabled();
  });

  it("abrir a janela limpa o erro de antes: a lista se relê ao fechar, e ele tomaria o foco de novo", async () => {
    listarAcessos.mockResolvedValue({ ok: true, dados: { restrito: true, itens: [acesso] } });
    reenviarConvite.mockResolvedValue({ ok: false, status: 404, erro: "Este convite não está mais pendente." });
    montarComAcessos("admin", false);
    await screen.findByText("caio@x.com", { selector: ".equipe-nome" });
    fireEvent.click(within(painelDe("caio@x.com")).getByRole("button", { name: "Reenviar" }));
    await screen.findByText("Este convite não está mais pendente.");

    fireEvent.click(within(painelDe("Bia")).getByRole("button", { name: "Gerenciar acesso" }));
    expect(await screen.findByLabelText("Restringir às empresas liberadas")).toBeInTheDocument();
    expect(screen.queryByText("Este convite não está mais pendente.")).not.toBeInTheDocument();
  });

  it("no convite, busca o CNPJ com e sem máscara e mostra o número formatado", async () => {
    montarComAcessos("admin", false, true);
    fireEvent.click(await screen.findByLabelText("Só estas empresas"));
    const busca = screen.getByLabelText("Buscar empresas");
    for (const termo of ["12.345.678/0001-90", sol.cnpj]) {
      fireEvent.change(busca, { target: { value: termo } });
      expect(screen.getByLabelText("Sol · 12.345.678/0001-90")).toBeEnabled();
      expect(screen.queryByLabelText(/Lua/)).not.toBeInTheDocument();
    }
  });

  it("no convite, leva o foco ao que falta no acesso: a escolha, as empresas e os dias", async () => {
    montarComAcessos("admin", false, true);
    fireEvent.change(await screen.findByLabelText("E-mail da pessoa"), { target: { value: "dani@x.com" } });
    const enviar = () => fireEvent.submit(screen.getByRole("form", { name: "Convidar pessoa" }));

    enviar();
    expect(screen.getByLabelText("Todas as empresas")).toHaveFocus();
    expect(screen.getByRole("group", { name: "Empresas que o analista poderá acessar" })).toHaveAccessibleDescription(
      "Escolha o acesso e confira as empresas e o prazo.",
    );

    fireEvent.click(screen.getByLabelText("Só estas empresas"));
    enviar();
    expect(screen.getByLabelText("Buscar empresas")).toHaveFocus();

    fireEvent.click(screen.getByLabelText(/^Sol/));
    fireEvent.change(screen.getByLabelText("Prazo"), { target: { value: "outro" } });
    fireEvent.change(screen.getByLabelText("Dias (1 a 30)"), { target: { value: "" } });
    enviar();
    expect(screen.getByLabelText("Dias (1 a 30)")).toHaveFocus();

    // o campo dos dias continua ali depois de ir e voltar entre "todas" e "só estas"
    fireEvent.click(screen.getByLabelText("Todas as empresas"));
    fireEvent.click(screen.getByLabelText("Só estas empresas"));
    enviar();
    expect(screen.getByLabelText("Dias (1 a 30)")).toHaveFocus();
    expect(convidar).not.toHaveBeenCalled();
  });
});

describe("a equipe", () => {
  it("trocar de Ana para Bia não recalcula as iniciais de Gil", async () => {
    carregarEquipe.mockResolvedValueOnce({ ok: true, dados: { pessoas: [ADMIN, BIA, GESTOR], convites: [] } });
    const iniciais = vi.spyOn(avatar, "iniciais");
    try {
      montar("admin", ADMIN.email, null, false);
      await screen.findByText("Gil", { selector: ".equipe-nome" });
      expect(iniciais).toHaveBeenCalledWith("Gil");
      iniciais.mockClear();
      expect(painelDe("Bia")).toHaveTextContent("Bia");
      expect(iniciais).not.toHaveBeenCalledWith("Gil");
    } finally {
      iniciais.mockRestore();
    }
  });

  it("conta inativa desliga convite, cancelamento e troca de papel; remoção de pessoa segue liberada", async () => {
    const tela = montar("admin", ADMIN.email, null, true, true, true);

    expect(await screen.findByText("Bia", { selector: ".equipe-nome" })).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail da pessoa")).toBeDisabled();
    expect(await screen.findByRole("button", { name: "Enviar convite" })).toBeDisabled();
    expect(screen.getByText(CONTA_INATIVA_SO_LEITURA)).toBeInTheDocument();

    const cancelar = within(painelDe("caio@x.com")).getByRole("button", { name: "Cancelar convite" });
    expect(cancelar).toBeDisabled();
    expect(within(painelDe("caio@x.com")).getByRole("button", { name: "Reenviar" })).toBeDisabled();
    const papel = within(painelDe("Bia")).getByRole("button", { name: "Papel de Bia" });
    expect(papel).toHaveAttribute("aria-disabled", "true");
    await userEvent.setup().click(papel);
    expect(screen.queryByRole("menu", { name: "Papel de Bia" })).not.toBeInTheDocument();
    expect(within(painelDe("Bia")).getByRole("button", { name: "Remover" })).toBeEnabled();

    tela.unmount();
    render(
      <ProvedorDaConta preferencias={null} contaInativa>
        <TransferirAdmin
          pessoa={{ id: BIA.id, nome: BIA.nome }}
          aoConcluir={vi.fn()}
          aoFechar={vi.fn()}
          aoRecusar={vi.fn()}
          aoSairDaSessao={vi.fn()}
          aoDivergir={vi.fn()}
        />
      </ProvedorDaConta>,
    );
    expect(screen.getByLabelText("Senha atual")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Transferir administração" })).toBeDisabled();
    expect(screen.getByText(CONTA_INATIVA_SO_LEITURA)).toBeInTheDocument();
  });

  it("enquanto carrega, diz que está carregando", () => {
    carregarEquipe.mockReturnValue(new Promise(() => {}));
    montar();
    expect(screen.getByText("Carregando a equipe…")).toBeInTheDocument();
  });

  it("o admin vê as pessoas, os pendentes, Cancelar e Remover", async () => {
    montar();

    expect(await screen.findByText("Bia", { selector: ".equipe-nome" })).toBeInTheDocument();
    expect(carregarEquipe).toHaveBeenCalledWith("admin");
    // a própria pessoa e o administrador não têm Remover; a Bia tem
    expect(within(painelDe("Ana")).queryByRole("button", { name: "Remover" })).not.toBeInTheDocument();
    expect(within(painelDe("Bia")).getByRole("button", { name: "Remover" })).toBeInTheDocument();
    expect(within(painelDe("Ana")).getByText("você")).toBeInTheDocument();
    expect(within(painelDe("Ana")).getByText("Administrador")).toBeInTheDocument();
    expect(within(linhaDe("Bia")).getByText("Analista")).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail da pessoa")).toBeInTheDocument();
    expect(screen.getByText("Convites pendentes")).toBeInTheDocument();
    expect(screen.getByText("Analista · Enviado em 16/10/2026 · vale até 23/10/2026")).toBeInTheDocument();
    expect(within(painelDe("caio@x.com")).getByRole("button", { name: "Cancelar convite" })).toBeInTheDocument();
  });

  it("com o GET /me fora do ar, não atribui a falta do convite ao papel", async () => {
    carregarEquipe.mockResolvedValue({ ok: true, dados: { pessoas: [ADMIN, BIA], convites: null } });
    montar("analista", BIA.email, null, true, true, false, true);

    expect(await screen.findByText("Ana", { selector: ".equipe-nome" })).toBeInTheDocument();
    expect(screen.queryByText(/Só o administrador e o gestor convidam/)).not.toBeInTheDocument();
    expect(screen.getByText(/Não deu para confirmar o seu papel agora/)).toBeInTheDocument();
  });

  it("quando o papel volta, relê a equipe: os convites que o analista não vê não ficam de fora", async () => {
    carregarEquipe.mockImplementation(async (papel: Papel) => ({
      ok: true,
      dados: { pessoas: [ADMIN, BIA], convites: papel === "analista" ? null : [CONVITE] },
    }));
    const arvore = (papel: Papel, indisponivel: boolean) => (
      <ProvedorDaConta preferencias={null} papel={papel} email={ADMIN.email} indisponivel={indisponivel}>
        <Equipe aberto={false} />
      </ProvedorDaConta>
    );
    const { rerender } = render(arvore("analista", true));
    expect(await screen.findByText("Ana", { selector: ".equipe-nome" })).toBeInTheDocument();
    expect(screen.queryByText(CONVITE.email)).not.toBeInTheDocument();

    rerender(arvore("admin", false));
    expect((await screen.findAllByText(CONVITE.email)).length).toBeGreaterThan(0);
  });

  it("o analista vê só a lista e a frase", async () => {
    carregarEquipe.mockResolvedValue({ ok: true, dados: { pessoas: [ADMIN, BIA], convites: null } });
    montar("analista", BIA.email);

    expect(await screen.findByText("Ana", { selector: ".equipe-nome" })).toBeInTheDocument();
    expect(carregarEquipe).toHaveBeenCalledWith("analista");
    expect(screen.queryByRole("button", { name: "Remover" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("E-mail da pessoa")).not.toBeInTheDocument();
    expect(screen.getByText("Só o administrador e o gestor convidam pessoas; só o administrador remove.")).toBeInTheDocument();
    expect(within(painelDe("Bia")).getByText("você")).toBeInTheDocument();
  });

  it("o gestor convida e cancela convite, mas não remove ninguém, e só oferece o papel de analista", async () => {
    carregarEquipe.mockResolvedValue({ ok: true, dados: { pessoas: [ADMIN, GESTOR, BIA], convites: [CONVITE] } });
    montar("gestor", GESTOR.email);

    expect(await screen.findByText("Bia", { selector: ".equipe-nome" })).toBeInTheDocument();
    expect(carregarEquipe).toHaveBeenCalledWith("gestor");
    expect(screen.queryByRole("button", { name: "Remover" })).not.toBeInTheDocument();
    expect(within(painelDe("Gil")).getByText("Gestor")).toBeInTheDocument();
    expect(within(painelDe("caio@x.com")).getByRole("button", { name: "Cancelar convite" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Gestor/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Analista/ })).toBeDisabled();
  });

  it("gestor não vê Cancelar convite num convite de gestor", async () => {
    const conviteGestor = { ...CONVITE, id: "c-gestor", papel: "gestor" as const };
    carregarEquipe.mockResolvedValue({ ok: true, dados: { pessoas: [ADMIN, GESTOR, BIA], convites: [conviteGestor] } });
    montar("gestor", GESTOR.email);

    expect(await screen.findByText("caio@x.com", { selector: ".equipe-nome" })).toBeInTheDocument();
    expect(within(painelDe("caio@x.com")).queryByRole("button", { name: "Cancelar convite" })).not.toBeInTheDocument();
  });

  it("o convite explica cada papel; o admin escolhe entre gestor e analista, e o padrão é o de menos poder", async () => {
    const user = userEvent.setup();
    convidar.mockResolvedValue({ ok: true, dados: { id: "c3", email: "eva@x.com", papel: "gestor", enviadoEm: "16/10/2026", valeAte: "23/10/2026" } });
    montar();

    const gestor = await screen.findByRole("button", { name: /^Gestor/ });
    const analista = screen.getByRole("button", { name: /^Analista/ });
    expect(gestor).toHaveTextContent("Cadastra empresas, convida analistas, fecha o mês e aprova justificativas.");
    expect(analista).toHaveTextContent("Concilia e justifica divergências. Não fecha o mês nem convida.");
    expect(analista).toHaveAttribute("aria-pressed", "true");
    expect(gestor).toHaveAttribute("aria-pressed", "false");

    await user.click(gestor);
    await user.type(screen.getByLabelText("E-mail da pessoa"), "eva@x.com");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));

    expect(convidar).toHaveBeenCalledWith("eva@x.com", "gestor");
    expect(await screen.findByText("eva@x.com", { selector: ".equipe-nome" })).toBeInTheDocument();
  });

  it("o convite abre numa janela modal que se fecha pelo botão Fechar", async () => {
    const user = userEvent.setup();
    montar();

    const janela = await screen.findByRole("dialog", { name: "Convidar pessoa" });
    expect(within(janela).getByLabelText("E-mail da pessoa")).toBeInTheDocument();
    await user.click(within(janela).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("o painel do convite só aparece quando a tela o abre", async () => {
    montar("admin", ADMIN.email, null, false);

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    expect(screen.queryByLabelText("E-mail da pessoa")).not.toBeInTheDocument();
  });

  it("confirma a remoção no painel e tira a pessoa da lista", async () => {
    const user = userEvent.setup();
    removerPessoa.mockResolvedValue({ ok: true, dados: null });
    montar();

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    await user.click(within(painelDe("Bia")).getByRole("button", { name: "Remover" }));
    const linha = screen.getByRole("complementary", { name: "Pessoa escolhida" });
    expect(
      within(linha).getByText(
        "Bia perde o acesso na hora. As chaves de API e as conexões com o ChatGPT e o Claude que criou param de funcionar, e os convites pendentes que mandou são cancelados. As decisões que registrou continuam no histórico com o nome da pessoa.",
      ),
    ).toBeInTheDocument();
    expect(removerPessoa).not.toHaveBeenCalled();
    await user.click(within(linha).getByRole("button", { name: "Remover" }));

    await waitFor(() => expect(screen.queryByText("Bia", { selector: ".equipe-nome" })).not.toBeInTheDocument());
    expect(removerPessoa).toHaveBeenCalledTimes(1);
    expect(removerPessoa).toHaveBeenCalledWith("u2");
  });

  it("desistir da remoção volta a linha como estava", async () => {
    const user = userEvent.setup();
    montar();

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    await user.click(within(painelDe("Bia")).getByRole("button", { name: "Remover" }));
    await user.click(within(painelDe("Bia")).getByRole("button", { name: "Cancelar" }));

    expect(within(painelDe("Bia")).getByRole("button", { name: "Remover" })).toBeInTheDocument();
    expect(removerPessoa).not.toHaveBeenCalled();
  });

  it("trava os botões enquanto a ação roda", async () => {
    const user = userEvent.setup();
    removerPessoa.mockReturnValue(new Promise(() => {}));
    convidar.mockReturnValue(new Promise(() => {}));
    montar();

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    await user.click(within(painelDe("Bia")).getByRole("button", { name: "Remover" }));
    const confirmar = within(painelDe("Bia")).getByRole("button", { name: "Remover" });
    await user.click(confirmar);
    await user.click(confirmar);
    expect(removerPessoa).toHaveBeenCalledTimes(1);
    expect(confirmar).toBeDisabled();

    await user.type(screen.getByLabelText("E-mail da pessoa"), "dani@x.com");
    const enviar = screen.getByRole("button", { name: "Enviar convite" });
    await user.click(enviar);
    await user.click(enviar);
    expect(convidar).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Enviando…" })).toBeDisabled();
  });

  it("convidar põe o convite no topo dos pendentes e mostra o retorno", async () => {
    const user = userEvent.setup();
    convidar.mockResolvedValue({ ok: true, dados: { id: "c2", email: "dani@x.com", papel: "analista", enviadoEm: "16/10/2026", valeAte: "23/10/2026" } });
    montar();

    await user.type(await screen.findByLabelText("E-mail da pessoa"), "dani@x.com");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Convite enviado para dani@x.com. O link vale até 23/10/2026.");
    expect(screen.getByLabelText("E-mail da pessoa")).toHaveValue("");
    const titulos = screen.getAllByText(/@x\.com$/, { selector: ".equipe-nome" }).map((no) => no.textContent);
    expect(titulos.filter((t) => t === "dani@x.com" || t === "caio@x.com")).toEqual(["dani@x.com", "caio@x.com"]);
  });

  it("reenviar para o mesmo e-mail, mesmo mudando maiúsculas, substitui o convite antigo", async () => {
    const user = userEvent.setup();
    convidar.mockResolvedValue({ ok: true, dados: { id: "c9", email: "CAIO@x.com", papel: "gestor", enviadoEm: "17/10/2026", valeAte: "24/10/2026" } });
    montar();

    await user.type(await screen.findByLabelText("E-mail da pessoa"), "CAIO@x.com");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));

    await screen.findByRole("status");
    const pendentes = screen.getByRole("table", { name: "Convites pendentes" });
    expect(within(pendentes).getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText("1 convite")).toBeInTheDocument();
    expect(within(pendentes).getByText(/vale até 24\/10\/2026/)).toBeInTheDocument();
  });

  it("mostra o erro do convite e mantém o e-mail digitado", async () => {
    const user = userEvent.setup();
    convidar.mockResolvedValue({ ok: false, status: 409, erro: "Este e-mail já tem conta no Ledgr." });
    montar();

    await user.type(await screen.findByLabelText("E-mail da pessoa"), "bia@x.com");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Este e-mail já tem conta no Ledgr.");
    const campo = screen.getByLabelText("E-mail da pessoa");
    expect(campo).toHaveValue("bia@x.com");
    expect(campo).toHaveFocus();
    expect(campo).toBeInvalid();
  });

  it.each([
    { status: 503, erro: "O envio de convites está indisponível no momento." },
    { status: 409, campo: "acesso", erro: "O acesso por empresa está desativado. Não enviamos o convite." },
  ])("a falha que não é do e-mail ($status) não marca o campo", async (falha) => {
    const user = userEvent.setup();
    convidar.mockResolvedValue({ ok: false, ...falha });
    montar();

    await user.type(await screen.findByLabelText("E-mail da pessoa"), "dani@x.com");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(falha.erro);
    expect(screen.getByLabelText("E-mail da pessoa")).toBeValid();
  });

  it("e-mail incompleto não chama a ação", async () => {
    const user = userEvent.setup();
    montar();

    await user.type(await screen.findByLabelText("E-mail da pessoa"), "dani@");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Confira o e-mail: parece incompleto.");
    expect(convidar).not.toHaveBeenCalled();
    // o erro fica junto do campo: o foco sobe para ele, e no celular o fim do formulário sai da tela
    const campo = screen.getByLabelText("E-mail da pessoa");
    expect(campo).toHaveFocus();
    expect(campo).toHaveAccessibleDescription("Confira o e-mail: parece incompleto.");
    expect(campo.closest(".field")).toContainElement(screen.getByRole("alert"));
  });

  describe("reenviar um convite pendente", () => {
    const NOVO = { ...CONVITE, id: "c2", enviadoEm: "28/12/2026", valeAte: "04/01/2027" };
    const comConvite = (convite: object) =>
      carregarEquipe.mockResolvedValue({ ok: true, dados: { pessoas: [ADMIN, BIA], convites: [convite] } });
    const reenviar = async () => {
      await screen.findByText("caio@x.com", { selector: ".equipe-nome" });
      const botao = within(painelDe("caio@x.com")).getByRole("button", { name: "Reenviar" });
      await userEvent.setup().click(botao);
      return botao;
    };
    // o resultado fica ao lado do botão: no celular, e numa equipe grande, o topo da lista está fora da vista
    const painelDoConvite = () => within(screen.getByRole("complementary", { name: "Convite escolhido" }));

    it("manda outro no lugar do antigo e diz até quando o link novo vale", async () => {
      reenviarConvite.mockResolvedValue({ ok: true, dados: NOVO });
      montar("admin", ADMIN.email, null, false);
      await reenviar();

      // só o id: o papel e o acesso são os que o convite tem no backend
      expect(reenviarConvite).toHaveBeenCalledExactlyOnceWith("c1");
      expect(await painelDoConvite().findByRole("status")).toHaveTextContent(
        "Convite reenviado. O link novo vale até 04/01/2027, e o anterior deixou de funcionar.",
      );
      expect(screen.getAllByText("caio@x.com", { selector: ".equipe-nome" })).toHaveLength(1);
      // o painel continua no convite, agora com as datas do novo
      expect(screen.getByRole("complementary", { name: "Convite escolhido" })).toHaveTextContent("28/12/2026");
      expect(refresh).toHaveBeenCalled();
      expect(within(painelDe("Bia")).queryByRole("status")).not.toBeInTheDocument();
    });

    it("o convite que outra pessoa já cancelou sai da lista, e o foco vai ao aviso no topo", async () => {
      montar("admin", ADMIN.email, null, false);
      reenviarConvite.mockResolvedValue({ ok: false, status: 404, erro: "Este convite não está mais pendente." });
      await screen.findByText("caio@x.com", { selector: ".equipe-nome" });
      carregarEquipe.mockResolvedValue({ ok: true, dados: { pessoas: [ADMIN, BIA], convites: [] } });
      await reenviar();
      const aviso = await screen.findByRole("alert");
      expect(aviso).toHaveTextContent("Este convite não está mais pendente.");
      await waitFor(() => expect(screen.queryByText("caio@x.com", { selector: ".equipe-nome" })).not.toBeInTheDocument());
      // o botão que tinha o foco sumiu com o convite, e no celular o topo está fora da vista
      expect(aviso.parentElement).toHaveFocus();
    });

    it("se o backend recusa, diz por quê, e o convite de antes continua valendo", async () => {
      reenviarConvite.mockResolvedValue({ ok: false, status: 429, erro: "Limite de convites por hora atingido. Tente de novo em 12 minutos." });
      montar("admin", ADMIN.email, null, false);
      await reenviar();
      expect(await painelDoConvite().findByRole("alert")).toHaveTextContent("Limite de convites por hora atingido. Tente de novo em 12 minutos.");
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(screen.getByRole("complementary", { name: "Convite escolhido" })).toHaveTextContent("16/10/2026");
    });

    it("trava os dois botões enquanto envia, e o aviso some na ação seguinte", async () => {
      let responder!: (resposta: object) => void;
      reenviarConvite.mockReturnValueOnce(new Promise((resolve) => { responder = resolve; }));
      cancelarConvite.mockResolvedValue({ ok: false, status: 503, erro: "Fora do ar." });
      montar("admin", ADMIN.email, null, false);
      expect(await reenviar()).toBeDisabled();
      const cancelar = screen.getByRole("button", { name: "Cancelar convite" });
      expect(cancelar).toBeDisabled();

      await act(async () => responder({ ok: true, dados: NOVO }));
      expect(painelDoConvite().getByRole("status")).toHaveTextContent("Convite reenviado");
      fireEvent.click(cancelar);
      fireEvent.click(screen.getByRole("button", { name: "Cancelar convite" }));
      expect(await painelDoConvite().findByRole("alert")).toHaveTextContent("Fora do ar.");
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it.each([
      ["o gestor não reenvia convite de gestor", "gestor" as const, { ...CONVITE, papel: "gestor" }],
      ["sem saber o papel do convite, não há o que reenviar", "admin" as const, { ...CONVITE, papel: null }],
    ])("%s", async (_caso, papel, convite) => {
      comConvite(convite);
      montar(papel, papel === "admin" ? ADMIN.email : GESTOR.email, null, false);
      await screen.findByText("caio@x.com", { selector: ".equipe-nome" });
      expect(within(painelDe("caio@x.com")).queryByRole("button", { name: "Reenviar" })).not.toBeInTheDocument();
    });
  });

  it("cancelar um convite tira ele dos pendentes", async () => {
    const user = userEvent.setup();
    cancelarConvite.mockResolvedValue({ ok: true, dados: null });
    montar();

    await screen.findByText("caio@x.com", { selector: ".equipe-nome" });
    await cancelarOConvite(user);

    await waitFor(() => expect(screen.queryByText("caio@x.com", { selector: ".equipe-nome" })).not.toBeInTheDocument());
    expect(cancelarConvite).toHaveBeenCalledWith("c1");
    expect(screen.queryByText("Convites pendentes")).not.toBeInTheDocument();
  });

  it("Cancelar convite pede confirmação, com o foco no botão seguro, e Voltar devolve o foco", async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByText("caio@x.com", { selector: ".equipe-nome" });
    const convite = painelDe("caio@x.com");

    await user.click(within(convite).getByRole("button", { name: "Cancelar convite" }));
    expect(within(convite).getByRole("button", { name: "Voltar" })).toHaveFocus();
    expect(within(convite).getByRole("button", { name: "Voltar" })).toHaveAccessibleDescription("O link do convite deixa de funcionar na hora.");
    expect(cancelarConvite).not.toHaveBeenCalled();

    await user.keyboard("{Enter}");
    await waitFor(() => expect(within(convite).getByRole("button", { name: "Cancelar convite" })).toHaveFocus());
    expect(within(convite).queryByRole("button", { name: "Voltar" })).not.toBeInTheDocument();
  });

  it("Remover leva o foco ao botão seguro e, depois, ao título de quem o painel passa a mostrar", async () => {
    const user = userEvent.setup();
    removerPessoa.mockResolvedValueOnce({ ok: false, status: 503, erro: "Fora do ar." }).mockResolvedValueOnce({ ok: true, dados: null });
    montar();
    await screen.findByText("Bia", { selector: ".equipe-nome" });
    const bia = painelDe("Bia");
    const remover = () => within(bia).getByRole("button", { name: "Remover" });

    await user.click(remover());
    expect(within(bia).getByRole("button", { name: "Cancelar" })).toHaveFocus();
    expect(within(bia).getByRole("button", { name: "Cancelar" })).toHaveAccessibleDescription(/^Bia perde o acesso na hora\./);
    await user.keyboard("{Enter}");
    await waitFor(() => expect(remover()).toHaveFocus());

    // a falha mantém a pessoa: o foco volta ao botão
    await user.click(remover());
    await user.click(remover());
    expect(await within(bia).findByRole("alert")).toHaveTextContent("Fora do ar.");
    await waitFor(() => expect(remover()).toHaveFocus());

    await user.click(remover());
    await user.click(remover());
    await waitFor(() => expect(screen.getByRole("heading", { level: 2, name: /Ana/ })).toHaveFocus());
  });

  it.each([
    ["cancelar convite leva ao título de quem o painel passa a mostrar", "caio@x.com", "Cancelar convite", cancelarConvite, { ok: true, dados: null }, /Ana/],
    ["remover com falha volta ao botão", "Bia", "Remover", removerPessoa, { ok: false, status: 503, erro: "Fora do ar." }, null],
  ])("com a resposta lenta, %s", async (_caso, nome, rotulo, acao, resposta, titulo) => {
    const espera = Promise.withResolvers<object>();
    acao.mockReturnValueOnce(espera.promise);
    const user = userEvent.setup();
    montar();
    await screen.findByText(nome, { selector: ".equipe-nome" });
    const painel = within(painelDe(nome));
    await user.click(painel.getByRole("button", { name: rotulo }));
    await user.click(painel.getByRole("button", { name: rotulo }));

    quadroAntesDoReact();
    await act(async () => espera.resolve(resposta));
    expect(titulo ? screen.getByRole("heading", { level: 2, name: titulo }) : painel.getByRole("button", { name: rotulo })).toHaveFocus();
  });

  it("quem escolhe outra linha enquanto a remoção anda não perde o foco para ela", async () => {
    const user = userEvent.setup();
    const resposta = Promise.withResolvers<object>();
    removerPessoa.mockReturnValueOnce(resposta.promise);
    montar();
    await screen.findByText("Bia", { selector: ".equipe-nome" });
    const bia = painelDe("Bia");
    await user.click(within(bia).getByRole("button", { name: "Remover" }));
    await user.click(within(bia).getByRole("button", { name: "Remover" }));

    const convite = screen.getByText("caio@x.com", { selector: ".equipe-nome *, .equipe-nome" }).closest("button")!;
    await user.click(convite);
    await act(async () => resposta.resolve({ ok: true, dados: null }));
    await waitFor(() => expect(screen.queryByText("Bia", { selector: ".equipe-nome" })).not.toBeInTheDocument());
    await new Promise(requestAnimationFrame);
    expect(convite).toHaveFocus();
  });

  it("a troca entre pessoa e convite é anunciada na mesma região", async () => {
    montar();
    await screen.findByText("Bia", { selector: ".equipe-nome" });
    const regiao = document.querySelector('.sr-only[aria-live="polite"]')!;
    painelDe("Bia");
    expect(regiao).toHaveTextContent("Bia");
    painelDe("caio@x.com");
    expect(regiao).toHaveTextContent("caio@x.com");
    expect(regiao).toBeInTheDocument();
  });

  it("404 ao carregar diz que ainda não está disponível, sem controles", async () => {
    carregarEquipe.mockResolvedValue({ ok: false, status: 404, erro: "Not Found" });
    montar();

    expect(await screen.findByText("A equipe ainda não está disponível.")).toBeInTheDocument();
    expect(screen.queryByLabelText("E-mail da pessoa")).not.toBeInTheDocument();
  });

  it("falha ao carregar oferece Tentar de novo, que carrega outra vez", async () => {
    const user = userEvent.setup();
    carregarEquipe.mockResolvedValueOnce({ ok: false, status: 500, erro: "x" });
    montar();

    expect(await screen.findByText("Não foi possível carregar a equipe.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }));

    expect(await screen.findByText("Bia", { selector: ".equipe-nome" })).toBeInTheDocument();
    expect(carregarEquipe).toHaveBeenCalledTimes(2);
  });

  it("403 numa ação avisa e carrega a equipe de novo", async () => {
    const user = userEvent.setup();
    cancelarConvite.mockResolvedValue({ ok: false, status: 403, erro: "Só o administrador pode fazer isso." });
    montar();

    await screen.findByText("caio@x.com", { selector: ".equipe-nome" });
    await cancelarOConvite(user);

    expect(await screen.findByRole("alert")).toHaveTextContent("Só o administrador pode fazer isso.");
    await waitFor(() => expect(carregarEquipe).toHaveBeenCalledTimes(2));
  });

  it("403 no convite mostra o texto no painel, fecha o modal e relê a equipe e o papel", async () => {
    const user = userEvent.setup();
    convidar.mockResolvedValue({ ok: false, status: 403, erro: "Seu papel no escritório não permite convidar." });
    montar("gestor", GESTOR.email);

    await user.type(await screen.findByLabelText("E-mail da pessoa"), "eva@x.com");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(carregarEquipe).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("alert")).toHaveTextContent("Seu papel no escritório não permite convidar.");
    expect(screen.queryByRole("dialog", { name: "Convidar pessoa" })).not.toBeInTheDocument();
  });

  it("o texto do 403 no convite continua à vista depois de o gestor virar analista", async () => {
    const erro = "Seu papel no escritório não permite convidar.";
    convidar.mockResolvedValue({ ok: false, status: 403, erro });
    carregarEquipe
      .mockResolvedValueOnce({ ok: true, dados: { pessoas: [ADMIN, GESTOR, BIA], convites: [CONVITE] } })
      .mockResolvedValue({ ok: true, dados: { pessoas: [ADMIN, { ...GESTOR, papel: "analista" }, BIA], convites: null } });
    const user = userEvent.setup();
    const tela = montar("gestor", GESTOR.email);
    await user.type(await screen.findByLabelText("E-mail da pessoa"), "eva@x.com");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));
    await waitFor(() => expect(carregarEquipe).toHaveBeenCalledTimes(2));

    tela.rerender(
      <ProvedorDaConta cobrancaHabilitada preferencias={null} limites={null} papel="analista" email={GESTOR.email} temSenha>
        <Equipe />
      </ProvedorDaConta>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(erro);
    expect(screen.queryByRole("dialog", { name: "Convidar pessoa" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("E-mail da pessoa")).not.toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("401 em qualquer ação vai para o login, sem erro preso na tela", async () => {
    const user = userEvent.setup();
    removerPessoa.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou. Entre de novo para continuar." });
    montar();

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    await user.click(within(painelDe("Bia")).getByRole("button", { name: "Remover" }));
    await user.click(within(painelDe("Bia")).getByRole("button", { name: "Remover" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
  });

  it("a falha ao remover aparece no painel da pessoa e some quando se pede a remoção de novo", async () => {
    const user = userEvent.setup();
    removerPessoa.mockResolvedValue({ ok: false, status: 503, erro: "Fora do ar." });
    montar("admin", ADMIN.email, null, false);

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    const painel = within(painelDe("Bia"));
    await user.click(painel.getByRole("button", { name: "Remover" }));
    await user.click(painel.getByRole("button", { name: "Remover" }));

    expect(await painel.findByRole("alert")).toHaveTextContent("Fora do ar.");
    await user.click(painel.getByRole("button", { name: "Remover" }));
    expect(painel.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("404 ao remover relê a equipe", async () => {
    const user = userEvent.setup();
    removerPessoa.mockResolvedValue({ ok: false, status: 404, erro: "Essa pessoa não está mais no escritório." });
    montar();

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    await user.click(within(painelDe("Bia")).getByRole("button", { name: "Remover" }));
    await user.click(within(painelDe("Bia")).getByRole("button", { name: "Remover" }));

    await waitFor(() => expect(carregarEquipe).toHaveBeenCalledTimes(2));
  });
});

describe("a faixa do plano para pessoas", () => {
  const COM = (usadas: number, maximo: number | null): LimitesDaConta => ({ empresas: null, usuarios: { usadas, maximo } });

  it("mostra quanto a conta usa e avisa quando falta pouco", async () => {
    montar("admin", ADMIN.email, COM(2, 3));

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    expect(screen.getByText("2 de 3 pessoas")).toBeInTheDocument();
    expect(screen.getByText("Falta 1 pessoa para o limite do plano.")).toBeInTheDocument();
  });

  it("com folga, diz que os convites pendentes contam", async () => {
    montar("admin", ADMIN.email, COM(1, 5));

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    expect(screen.getByText("1 de 5 pessoas")).toBeInTheDocument();
    expect(screen.getByText("Os convites pendentes contam.")).toBeInTheDocument();
  });

  it("no limite, avisa e deixa o convite ligado: reenviar para o mesmo e-mail não ocupa outra vaga", async () => {
    montar("admin", ADMIN.email, COM(3, 3));

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    expect(screen.getByText(/chegou ao limite de 3 pessoas/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver planos" })).toBeInTheDocument();
    const janela = await screen.findByRole("dialog", { name: "Convidar pessoa" });
    expect(within(janela).getByRole("button", { name: "Enviar convite" })).toBeEnabled();
  });

  it("convidar, cancelar e remover relêem a página, para a faixa e a barra não ficarem velhas; o erro não", async () => {
    const user = userEvent.setup();
    convidar.mockResolvedValueOnce({ ok: true, dados: { id: "c9", email: "eva@x.com", papel: "analista", enviadoEm: "16/10/2026", valeAte: "23/10/2026" } });
    cancelarConvite.mockResolvedValueOnce({ ok: true, dados: null });
    removerPessoa.mockResolvedValueOnce({ ok: true, dados: null });
    montar("admin", ADMIN.email, COM(3, 5));
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.type(screen.getByLabelText("E-mail da pessoa"), "eva@x.com");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));

    await cancelarOConvite(user);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));

    await user.click(within(painelDe("Bia")).getByRole("button", { name: "Remover" }));
    await user.click(within(painelDe("Bia")).getByRole("button", { name: "Remover" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(3));

    convidar.mockResolvedValueOnce({ ok: false, status: 409, erro: "Este e-mail já tem conta no Ledgr." });
    await user.type(screen.getByLabelText("E-mail da pessoa"), "ana@x.com");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));
    await screen.findByRole("alert");
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it("sem máximo não há faixa: a contagem já está no título da lista", async () => {
    montar("admin", ADMIN.email, COM(5, null));
    await screen.findByText("Bia", { selector: ".equipe-nome" });
    expect(document.querySelector(".faixa-plano")).toBeNull();
  });

  it("sem os limites do /me, não há faixa", async () => {
    montar("admin", ADMIN.email, null);
    await screen.findByText("Bia", { selector: ".equipe-nome" });
    expect(document.querySelector(".faixa-plano")).toBeNull();
  });

  it("quem só vê a lista (o analista) não recebe a faixa", async () => {
    montar("analista", BIA.email, COM(3, 3));

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    expect(document.querySelector(".faixa-plano")).toBeNull();
  });

  it("o 402 do backend ao convidar mostra o texto dele", async () => {
    const user = userEvent.setup();
    convidar.mockResolvedValue({ ok: false, status: 402, erro: "O plano permite até 3 pessoas." });
    montar("admin", ADMIN.email, COM(1, 3));

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    await user.type(screen.getByLabelText("E-mail da pessoa"), "novo@x.com");
    await user.click(screen.getByRole("button", { name: "Enviar convite" }));

    expect(await screen.findByText("O plano permite até 3 pessoas.")).toBeInTheDocument();
  });

  it.each<[number, number, string]>([
    [1, 5, "1 de 5 pessoas"],
    [1, 1, "1 de 1 pessoa"],
    [2, 1, "2 de 1 pessoa"],
    [2, 5, "2 de 5 pessoas"],
  ])("%s usadas, máximo %s: a contagem concorda (#512)", async (usadas, maximo, texto) => {
    montar("admin", ADMIN.email, COM(usadas, maximo));

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    expect(document.querySelector(".faixa-plano strong")?.textContent).toBe(texto);
  });

  it("com máximo 1, o plural não aparece (#512)", async () => {
    montar("admin", ADMIN.email, COM(1, 1));

    await screen.findByText("Bia", { selector: ".equipe-nome" });
    expect(screen.queryByText("1 de 1 pessoas")).not.toBeInTheDocument();
  });
});

describe("o menu de papel", () => {
  const botaoDe = (nome: string) => within(painelDe(nome)).queryByRole("button", { name: new RegExp(`^Papel de ${nome}`) });
  const COM_GIL = { ok: true, dados: { pessoas: [ADMIN, GESTOR, BIA], convites: [] } };

  beforeEach(() => {
    carregarEquipe.mockResolvedValue(COM_GIL);
  });

  it("o admin tem o menu na linha da Bia e do Gil, e não na própria nem na de outro admin", async () => {
    carregarEquipe.mockResolvedValue({ ok: true, dados: { pessoas: [ADMIN, GESTOR, BIA, { id: "u4", nome: "Duda", email: "duda@x.com", papel: "admin" }], convites: [] } });
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    expect(botaoDe("Bia")).toBeInTheDocument();
    expect(botaoDe("Gil")).toBeInTheDocument();
    expect(botaoDe("Ana")).not.toBeInTheDocument();
    expect(botaoDe("Duda")).not.toBeInTheDocument();
    expect(within(painelDe("Ana")).getByText("Administrador")).toBeInTheDocument();
  });

  it.each<[Papel, string]>([
    ["gestor", GESTOR.email],
    ["analista", BIA.email],
  ])("o %s só vê a etiqueta do papel, sem menu", async (papel, email) => {
    montar(papel, email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    expect(screen.queryByRole("button", { name: /^Papel de/ })).not.toBeInTheDocument();
    expect(within(painelDe("Bia")).getByText("Analista")).toBeInTheDocument();
  });

  it("o menu abre com Gestor e Analista explicados, o atual marcado, e Tornar administrador depois de um filete", async () => {
    const user = userEvent.setup();
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);

    const menu = screen.getByRole("menu", { name: "Papel de Bia" });
    const gestor = within(menu).getByRole("menuitemradio", { name: /^Gestor/ });
    const analista = within(menu).getByRole("menuitemradio", { name: /^Analista/ });
    expect(gestor).toHaveTextContent("Cadastra empresas, convida analistas, fecha o mês e aprova justificativas.");
    expect(analista).toHaveTextContent("Concilia e justifica divergências. Não fecha o mês nem convida.");
    expect(analista).toHaveAttribute("aria-checked", "true");
    expect(gestor).toHaveAttribute("aria-checked", "false");
    expect(within(menu).getByRole("separator")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: /^Tornar administrador/ })).toBeInTheDocument();
    expect(botaoDe("Bia")).toHaveAttribute("aria-expanded", "true");
  });

  it("escolher o papel que a pessoa já tem fecha o menu e não chama o backend", async () => {
    const user = userEvent.setup();
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);
    await user.click(screen.getByRole("menuitemradio", { name: /^Analista/ }));

    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(trocarPapel).not.toHaveBeenCalled();
  });

  it("escolher outro papel chama a ação, mostra Salvando… na linha, troca a etiqueta e relê a página", async () => {
    const user = userEvent.setup();
    let concluir: (resposta: unknown) => void = () => {};
    trocarPapel.mockReturnValue(new Promise((resolve) => (concluir = resolve)));
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);
    await user.click(screen.getByRole("menuitemradio", { name: /^Gestor/ }));

    expect(trocarPapel).toHaveBeenCalledWith("u2", "gestor");
    expect(within(painelDe("Bia")).getByText("Salvando…")).toBeInTheDocument();
    expect(botaoDe("Bia")).toHaveAttribute("aria-disabled", "true");
    expect(botaoDe("Bia")).toHaveFocus();

    await waitFor(async () => {
      concluir({ ok: true, dados: { ...BIA, papel: "gestor" } });
    });
    await waitFor(() => expect(within(linhaDe("Bia")).getByText("Gestor")).toBeInTheDocument());
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("o erro do backend aparece na linha e o papel não muda", async () => {
    const user = userEvent.setup();
    trocarPapel.mockResolvedValue({ ok: false, status: 409, erro: "O admin só muda de papel pela transferência." });
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);
    await user.click(screen.getByRole("menuitemradio", { name: /^Gestor/ }));

    expect(await within(painelDe("Bia")).findByRole("alert")).toHaveTextContent("O admin só muda de papel pela transferência.");
    expect(within(linhaDe("Bia")).getByText("Analista")).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("o 403 relê a equipe e o papel de quem está logado (router.refresh), para os controles sumirem", async () => {
    const user = userEvent.setup();
    trocarPapel.mockResolvedValue({ ok: false, status: 403, erro: "Seu papel no escritório não permite fazer isso." });
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);
    await user.click(screen.getByRole("menuitemradio", { name: /^Gestor/ }));

    await waitFor(() => expect(carregarEquipe).toHaveBeenCalledTimes(2));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("o 404 relê a equipe e a mensagem continua visível no topo, mesmo sem a linha da pessoa", async () => {
    const user = userEvent.setup();
    trocarPapel.mockResolvedValue({ ok: false, status: 404, erro: "Essa pessoa não está mais no escritório." });
    carregarEquipe
      .mockResolvedValueOnce({ ok: true, dados: { pessoas: [ADMIN, BIA], convites: [CONVITE] } })
      .mockResolvedValueOnce({ ok: true, dados: { pessoas: [ADMIN], convites: [CONVITE] } });
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);
    await user.click(screen.getByRole("menuitemradio", { name: /^Gestor/ }));

    await waitFor(() => expect(carregarEquipe).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText("Bia", { selector: ".equipe-nome" })).not.toBeInTheDocument());
    expect(screen.getByText("Essa pessoa não está mais no escritório.")).toBeInTheDocument();
  });

  it("sessão vencida leva ao login, sem erro preso na linha", async () => {
    const user = userEvent.setup();
    trocarPapel.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou. Entre de novo para continuar." });
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);
    await user.click(screen.getByRole("menuitemradio", { name: /^Gestor/ }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
    expect(within(painelDe("Bia")).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("Esc e um clique fora fecham o menu; Esc devolve o foco ao botão", async () => {
    const user = userEvent.setup();
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(botaoDe("Bia")).toHaveFocus();

    await user.click(botaoDe("Bia")!);
    await user.click(document.body);
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });

  it("o foco entra no papel atual e as setas andam pelos itens", async () => {
    const user = userEvent.setup();
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);
    expect(screen.getByRole("menuitemradio", { name: /^Analista/ })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: /^Tornar administrador/ })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitemradio", { name: /^Gestor/ })).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(screen.getByRole("menuitem", { name: /^Tornar administrador/ })).toHaveFocus();
  });

  it("Tab fecha o menu e Home/End vão ao primeiro e ao último item", async () => {
    const user = userEvent.setup();
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);
    await user.keyboard("{End}");
    expect(screen.getByRole("menuitem", { name: /^Tornar administrador/ })).toHaveFocus();
    await user.keyboard("{Home}");
    expect(screen.getByRole("menuitemradio", { name: /^Gestor/ })).toHaveFocus();
    await user.keyboard("{Tab}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });

  it("escolher um papel devolve o foco ao botão, que não se desliga de verdade enquanto salva", async () => {
    const user = userEvent.setup();
    trocarPapel.mockReturnValue(new Promise(() => {}));
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);
    await user.click(screen.getByRole("menuitemradio", { name: /^Gestor/ }));

    expect(botaoDe("Bia")).toHaveFocus();
    expect(botaoDe("Bia")).not.toBeDisabled();
  });

  it("Tornar administrador… devolve o foco ao botão, para onde a janela volta ao fechar", async () => {
    const user = userEvent.setup();
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);
    const foco = vi.spyOn(botaoDe("Bia")!, "focus");
    await user.click(screen.getByRole("menuitem", { name: /^Tornar administrador/ }));

    expect(foco).toHaveBeenCalled();
  });

  it("só um menu fica aberto por vez", async () => {
    const user = userEvent.setup();
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Bia", { selector: ".equipe-nome" });

    await user.click(botaoDe("Bia")!);
    await user.click(botaoDe("Gil")!);

    expect(screen.getAllByRole("menu")).toHaveLength(1);
    expect(screen.getByRole("menu", { name: "Papel de Gil" })).toBeInTheDocument();
  });

  it("no painel de um gestor, o admin vê o aviso de rebaixamento antes e depois de abrir o menu", async () => {
    const user = userEvent.setup();
    const aviso =
      "Se Gil virar Analista, as chaves de API e as conexões com o ChatGPT e o Claude que criou param de funcionar, e os convites pendentes que mandou são cancelados.";
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Gil", { selector: ".equipe-nome" });

    const painel = painelDe("Gil");
    expect(within(painel).getByText(aviso)).toBeInTheDocument();
    expect(trocarPapel).not.toHaveBeenCalled();

    await user.click(within(painel).getByRole("button", { name: /^Papel de Gil/ }));
    expect(screen.getByRole("menu", { name: "Papel de Gil" })).toBeInTheDocument();
    expect(within(painel).getByText(aviso)).toBeInTheDocument();
    expect(trocarPapel).not.toHaveBeenCalled();
  });

  it("só o admin vê o aviso de rebaixamento no painel de um gestor, e o menu não repete o texto", async () => {
    const user = userEvent.setup();
    const tela = montar("admin", ADMIN.email, null, false);
    await screen.findByText("Gil", { selector: ".equipe-nome" });

    expect(painelDe("Bia")).not.toHaveTextContent("chaves de API");
    expect(painelDe("Ana")).not.toHaveTextContent("chaves de API");

    await user.click(botaoDe("Gil")!);
    const menuGil = screen.getByRole("menu", { name: "Papel de Gil" });
    const opcoesGil = [
      ...within(menuGil).getAllByRole("menuitemradio"),
      ...within(menuGil).getAllByRole("menuitem"),
    ];
    expect(opcoesGil).toHaveLength(3);
    for (const opcao of opcoesGil) {
      expect(opcao).not.toHaveTextContent("chaves de API");
    }

    tela.unmount();
    montar("gestor", GESTOR.email, null, false);
    await screen.findByText("Gil", { selector: ".equipe-nome" });
    expect(painelDe("Gil")).not.toHaveTextContent("chaves de API");
  });

  it("ao pedir remoção de um gestor, o aviso de rebaixamento cede lugar ao da remoção e volta ao cancelar", async () => {
    const user = userEvent.setup();
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Gil", { selector: ".equipe-nome" });

    const painel = painelDe("Gil");
    expect(within(painel).getByText(/Se Gil virar Analista/)).toBeInTheDocument();

    await user.click(within(painel).getByRole("button", { name: "Remover" }));
    expect(within(painel).queryByText(/Se Gil virar Analista/)).not.toBeInTheDocument();
    expect(
      within(painel).getByText(
        "Gil perde o acesso na hora. As chaves de API e as conexões com o ChatGPT e o Claude que criou param de funcionar, e os convites pendentes que mandou são cancelados. As decisões que registrou continuam no histórico com o nome da pessoa.",
      ),
    ).toBeInTheDocument();

    await user.click(within(painel).getByRole("button", { name: "Cancelar" }));
    expect(within(painel).getByText(/Se Gil virar Analista/)).toBeInTheDocument();
  });

  it("escolher Analista no menu de um gestor chama a troca na hora, sem confirmação no meio", async () => {
    const user = userEvent.setup();
    trocarPapel.mockResolvedValue({ ok: true, dados: { ...GESTOR, papel: "analista" } });
    montar("admin", ADMIN.email, null, false);
    await screen.findByText("Gil", { selector: ".equipe-nome" });

    await user.click(botaoDe("Gil")!);
    await user.click(screen.getByRole("menuitemradio", { name: /^Analista/ }));

    expect(trocarPapel).toHaveBeenCalledTimes(1);
    expect(trocarPapel).toHaveBeenCalledWith("u3", "analista");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(within(linhaDe("Gil")).getByText("Analista")).toBeInTheDocument());
    expect(painelDe("Gil")).not.toHaveTextContent("chaves de API");
  });
});

describe("a transferência da administração", () => {
  const PESSOAS_DEPOIS = [
    { ...ADMIN, papel: "gestor" },
    { ...BIA, papel: "admin" },
  ];

  /** Abre a janela pelo menu de papel da Bia. */
  async function abrirJanela(temSenha = true) {
    const user = userEvent.setup();
    montar("admin", ADMIN.email, null, false, temSenha);
    await screen.findByText("Bia", { selector: ".equipe-nome" });
    await user.click(within(painelDe("Bia")).getByRole("button", { name: /^Papel de Bia/ }));
    await user.click(screen.getByRole("menuitem", { name: /^Tornar administrador/ }));
    return { user, janela: screen.getByRole("dialog", { name: "Transferir administração" }) };
  }

  it("abre uma janela modal que avisa o que muda, e o menu fecha", async () => {
    const { janela } = await abrirJanela();

    expect(janela).toHaveClass("espia", "modal-suave");
    expect(
      within(janela).getByText("Bia passa a ser o administrador do escritório e você passa a ser Gestor. Só o novo administrador pode desfazer isso."),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });

  it("a janela não fala em chaves de API, conexões nem convites", async () => {
    const { janela } = await abrirJanela();

    expect(janela).not.toHaveTextContent(/chaves de API/i);
    expect(janela).not.toHaveTextContent(/conexões/i);
    expect(janela).not.toHaveTextContent(/convites/i);
  });

  it("na conta com senha, a senha é obrigatória e vai ao backend", async () => {
    transferirAdmin.mockResolvedValue({ ok: true, dados: PESSOAS_DEPOIS });
    const { user, janela } = await abrirJanela();

    await user.click(within(janela).getByRole("button", { name: "Transferir administração" }));
    expect(within(janela).getByText("Digite a sua senha atual.")).toBeInTheDocument();
    expect(transferirAdmin).not.toHaveBeenCalled();

    await user.type(within(janela).getByLabelText("Senha atual"), "segredo");
    await user.click(within(janela).getByRole("button", { name: "Transferir administração" }));

    expect(transferirAdmin).toHaveBeenCalledWith("u2", "segredo");
  });

  it("na conta só do Google não há campo de senha e a ação recebe null", async () => {
    transferirAdmin.mockResolvedValue({ ok: true, dados: PESSOAS_DEPOIS });
    const { user, janela } = await abrirJanela(false);

    expect(within(janela).queryByLabelText("Senha atual")).not.toBeInTheDocument();
    await user.click(within(janela).getByRole("button", { name: "Transferir administração" }));

    expect(transferirAdmin).toHaveBeenCalledWith("u2", null);
  });

  it("a senha errada (400) aparece sob o campo e a janela continua aberta", async () => {
    transferirAdmin.mockResolvedValue({ ok: false, status: 400, erro: "Senha atual incorreta." });
    const { user, janela } = await abrirJanela();

    await user.type(within(janela).getByLabelText("Senha atual"), "errada");
    await user.click(within(janela).getByRole("button", { name: "Transferir administração" }));

    const mensagem = await within(janela).findByText("Senha atual incorreta.");
    expect(within(janela).getByLabelText("Senha atual")).toHaveAttribute("aria-describedby", mensagem.closest("[role=alert]")!.id);
    expect(screen.getByRole("dialog", { name: "Transferir administração" })).toBeInTheDocument();
  });

  it.each([
    [409, "Entre de novo com o Google para confirmar."],
    [409, "O papel de admin já foi transferido."],
    [429, "Muitas tentativas. Tente de novo em 1 minuto."],
    [0, SEM_SERVIDOR],
  ])("o erro %s (%s) aparece na janela, que continua aberta", async (status, erro) => {
    transferirAdmin.mockResolvedValue({ ok: false, status, erro });
    const { user, janela } = await abrirJanela(false);

    await user.click(within(janela).getByRole("button", { name: "Transferir administração" }));

    expect(await within(janela).findByRole("alert")).toHaveTextContent(erro);
  });

  it("um 409 também relê o papel de quem transfere (router.refresh), com a mensagem na janela", async () => {
    transferirAdmin.mockResolvedValue({ ok: false, status: 409, erro: "O papel de admin já foi transferido." });
    const { user, janela } = await abrirJanela(false);

    await user.click(within(janela).getByRole("button", { name: "Transferir administração" }));

    expect(await within(janela).findByRole("alert")).toHaveTextContent("O papel de admin já foi transferido.");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("dois envios no mesmo instante chamam a ação uma vez só; o botão diz Transferindo… e fica desligado", async () => {
    let concluir: (resposta: unknown) => void = () => {};
    transferirAdmin.mockReturnValue(new Promise((resolve) => (concluir = resolve)));
    const { user, janela } = await abrirJanela();
    await user.type(within(janela).getByLabelText("Senha atual"), "segredo");
    const form = within(janela).getByRole("form", { name: "Transferir administração" }) as HTMLFormElement;

    act(() => {
      form.requestSubmit();
      form.requestSubmit();
    });

    expect(transferirAdmin).toHaveBeenCalledTimes(1);
    expect(within(janela).getByRole("button", { name: "Transferindo…" })).toBeDisabled();
    await act(async () => concluir({ ok: true, dados: PESSOAS_DEPOIS }));
  });

  it("concluir fecha a janela, troca a lista, relê a página e avisa quem é o administrador agora", async () => {
    transferirAdmin.mockResolvedValue({ ok: true, dados: PESSOAS_DEPOIS });
    const { user, janela } = await abrirJanela();

    await user.type(within(janela).getByLabelText("Senha atual"), "segredo");
    await user.click(within(janela).getByRole("button", { name: "Transferir administração" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByRole("status")).toHaveTextContent("Bia agora é o administrador do escritório. Você é Gestor.");
    expect(within(painelDe("Bia")).getByText("Administrador")).toBeInTheDocument();
    expect(within(painelDe("Ana")).getByText("Gestor")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("Esc, Cancelar e um clique no fundo fecham a janela sem chamar a ação", async () => {
    const { user } = await abrirJanela();
    const abrirDeNovo = async () => {
      await user.click(within(painelDe("Bia")).getByRole("button", { name: /^Papel de Bia/ }));
      await user.click(screen.getByRole("menuitem", { name: /^Tornar administrador/ }));
    };

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await abrirDeNovo();
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await abrirDeNovo();
    await user.click(screen.getByRole("dialog"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(transferirAdmin).not.toHaveBeenCalled();
  });

  it("sessão vencida leva ao login", async () => {
    transferirAdmin.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou. Entre de novo para continuar." });
    const { user, janela } = await abrirJanela(false);

    await user.click(within(janela).getByRole("button", { name: "Transferir administração" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
  });

  it.each([
    [403, "Seu papel no escritório não permite fazer isso."],
    [404, "Essa pessoa não está mais no escritório."],
  ])("o %s fecha a janela, mostra o erro na aba e relê a equipe", async (status, erro) => {
    transferirAdmin.mockResolvedValue({ ok: false, status, erro });
    const { user, janela } = await abrirJanela(false);

    await user.click(within(janela).getByRole("button", { name: "Transferir administração" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("alert")).toHaveTextContent(erro);
    await waitFor(() => expect(carregarEquipe).toHaveBeenCalledTimes(2));
  });
});
