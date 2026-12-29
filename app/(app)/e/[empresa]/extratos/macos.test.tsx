import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { conciliar, type ArquivoExtrato } from "../conciliacoes/acoes";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";
import { Galeria } from "./macos";

vi.mock("../conciliacoes/acoes", () => ({
  conciliar: vi.fn(),
  // o painel pede os motivos das linhas não lidas ao abrir (linhas-nao-lidas.test.tsx)
  situacaoDoExtrato: vi.fn(async () => ({ ok: false, status: 503, erro: "sem o detalhe" })),
}));
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
beforeEach(() => window.history.replaceState(null, "", "/extratos"));

function arquivo(parcial: Partial<ArquivoExtrato> & Pick<ArquivoExtrato, "id" | "nome">): ArquivoExtrato {
  return {
    origem: "banco",
    situacao: "concluido",
    lancamentos: 40,
    naoLidas: 0,
    competencia: "2026-10",
    enviadoEm: "2026-10-02T13:00:00Z",
    conciliado: true,
    ...parcial,
  };
}

const rodada = (divergencias: number, justificadas = 0) => ({ com: "x", acerto: 88.1, divergencias, tomPendencias: "atencao" as const, justificadas, toleranciaDias: 2 });

// outubro: o banco e duas versões do sistema (a R1, substituída, com linha não lida); setembro fechado; agosto só o sistema
const ARQUIVOS: ArquivoExtrato[] = [
  arquivo({ id: "b-out", nome: "banco-out.ofx", resultado: "/conciliacoes/b-out", ligados: ["s-out-2", "s-out-1"], ultimaRodada: rodada(4, 1) }),
  arquivo({
    id: "s-out-2",
    nome: "erp-out-v2.csv",
    origem: "sistema",
    resultado: "/conciliacoes/b-out?sistema=s-out-2",
    rodada: { numero: 2, total: 2 },
    enviadoEm: "2026-10-04T13:00:00Z",
    ligados: ["b-out", "s-out-1"],
    ultimaRodada: rodada(4, 1),
  }),
  arquivo({
    id: "s-out-1",
    nome: "erp-out.csv",
    origem: "sistema",
    resultado: "/conciliacoes/b-out?sistema=s-out-1",
    rodada: { numero: 1, total: 2 },
    situacao: "concluido_com_erros",
    naoLidas: 1,
    ligados: ["b-out", "s-out-2"],
  }),
  arquivo({ id: "b-set", nome: "banco-set.ofx", competencia: "2026-09", resultado: "/conciliacoes/b-set", ligados: ["s-set"], ultimaRodada: rodada(0) }),
  arquivo({ id: "s-set", nome: "erp-set.csv", origem: "sistema", competencia: "2026-09", ligados: ["b-set"], ultimaRodada: rodada(0) }),
  arquivo({ id: "s-ago", nome: "erp-ago.csv", origem: "sistema", competencia: "2026-08", conciliado: false }),
  arquivo({ id: "b-ago-x", nome: "banco-ago.ofx", competencia: "2026-08", conciliado: false }),
];

it("a folha e os painéis mostram o banco do OFX; sem o código, o prédio (#629)", async () => {
  const user = userEvent.setup();
  const { container } = render(
    <Galeria
      arquivos={[
        arquivo({ id: "b-out", nome: "banco-out.ofx", bancoCodigo: "237", ligados: ["s-out"], ultimaRodada: { ...rodada(0), bancoCodigo: "237" } }),
        arquivo({ id: "s-out", nome: "erp-out.csv", origem: "sistema", ligados: ["b-out"], ultimaRodada: { ...rodada(0), bancoCodigo: "237" } }),
        arquivo({ id: "b-set", nome: "banco-set.csv", competencia: "2026-09" }),
      ]}
    />,
  );
  // as duas capas: a de outubro com a sigla, a de setembro (CSV) com o prédio
  expect([...container.querySelectorAll(".maco-capa .marca-origem")].map((selo) => selo.textContent)).toEqual(["Brad"]);
  expect(container.querySelectorAll(".maco-capa .lucide-landmark")).toHaveLength(1);
  expect(conciliacao().getByText("Banco").nextElementSibling).toHaveTextContent("Bradesco: banco-out.ofx");

  await user.click(maco(/Outubro de 2026/));
  await user.click(screen.getByRole("button", { name: /^erp-out\.csv/ }));
  const arquivoAberto = within(screen.getByRole("region", { name: "Arquivo selecionado" }));
  expect(arquivoAberto.getByText("Conciliado com").nextElementSibling).toHaveTextContent("Bradesco:");
});

const maco = (mes: RegExp) => screen.getByRole("button", { name: mes });
const conciliacao = () => within(screen.getByRole("region", { name: "Conciliação selecionada" }));
const arquivoNoPainel = () => within(screen.getByRole("region", { name: "Arquivo selecionado" }));
const faixa = (mes: string) => within(screen.getByRole("group", { name: `Arquivos de ${mes}` }));

function tela(mesesFechados: string[] | null = ["2026-09"]) {
  window.localStorage.removeItem("ledgr_extratos_agrupamento");
  return render(<Galeria arquivos={ARQUIVOS} mesesFechados={mesesFechados} />);
}

describe("Extratos em maços", () => {
  it.each([true, false])("a versão substituída fica só para consulta se faltar a atual (paresIncompletos=%s)", async (paresIncompletos) => {
    const user = userEvent.setup();
    render(<Galeria arquivos={[ARQUIVOS[0], ARQUIVOS[2]]} mesesFechados={[]} paresIncompletos={paresIncompletos} />);
    await user.click(maco(/^Outubro de 2026/));
    expect(conciliacao().getByText("Não carregado")).toBeInTheDocument();
    expect(conciliacao().queryByRole("link", { name: /Enviar nova versão/ })).not.toBeInTheDocument();
    expect(conciliacao().queryByText(/enviadas/)).not.toBeInTheDocument();
    const abertas = faixa("Outubro de 2026");
    expect(abertas.queryByText("Em uso")).not.toBeInTheDocument();
    await user.click(abertas.getByRole("button", { name: /erp-out\.csv/ }));
    expect(arquivoNoPainel().getByRole("link", { name: "Ver a rodada 1" })).toHaveAttribute("href", ARQUIVOS[2].resultado);
    expect(arquivoNoPainel().getByText(/versão em uso não foi carregada/i)).toBeInTheDocument();
  });

  it("conta os maços atrás de cada filtro", () => {
    tela();
    const filtros = within(screen.getByRole("group", { name: "Filtrar extratos" }));
    expect(filtros.getAllByRole("button").map((b) => b.textContent)).toEqual(["Todos (4)", "Com pendência (1)", "Com problema (0)", "Incompletos (2)"]);
  });

  it("dá a cada maço um nome e o selo do que importa: pendências, mês fechado, o lado que falta", () => {
    tela();
    expect(maco(/^Outubro de 2026: banco e sistema, 3 arquivos/)).toHaveTextContent("3 pendências");
    // a linha não lida da R1 substituída não acende o maço
    expect(maco(/^Outubro de 2026/)).not.toHaveTextContent("não lidas");
    expect(maco(/^Setembro de 2026/)).toHaveTextContent("Mês fechado");
    expect(maco(/^Agosto de 2026, erp-ago: só o sistema/)).toHaveTextContent("Falta o banco");
  });

  it("abre no painel a conciliação do primeiro maço, com abrir e enviar nova versão no mês aberto", () => {
    tela();
    expect(conciliacao().getByRole("heading", { name: "Outubro de 2026" })).toBeInTheDocument();
    expect(conciliacao().getByRole("link", { name: /Abrir a conciliação/ })).toHaveAttribute("href", "/conciliacoes/b-out");
    expect(conciliacao().getByRole("link", { name: /Enviar nova versão do sistema/ })).toHaveAttribute(
      "href",
      "/conciliacoes/nova?banco=b-out&sistemaAnterior=s-out-2",
    );
  });

  it("no mês fechado não oferece nova versão: leva a Fechamentos para reabrir", async () => {
    const user = userEvent.setup();
    tela();
    await user.click(maco(/^Setembro de 2026/));
    expect(conciliacao().queryByRole("link", { name: /Enviar nova versão/ })).not.toBeInTheDocument();
    expect(conciliacao().getByText(/Mês fechado: para enviar nova versão/)).toBeInTheDocument();
    expect(conciliacao().getByRole("link", { name: "Fechamentos" })).toHaveAttribute("href", "/fechamentos?mes=2026-09");
  });

  it("sem saber quais meses estão fechados, nunca supõe aberto (#457)", () => {
    tela(null);
    expect(conciliacao().queryByRole("link", { name: /Enviar nova versão/ })).not.toBeInTheDocument();
    expect(conciliacao().getByText(/Não deu para saber se o mês está fechado/)).toBeInTheDocument();
  });

  it("espalha o maço em linha do tempo: o banco, e as versões do sistema da primeira à em uso", async () => {
    const user = userEvent.setup();
    tela();
    await user.click(maco(/^Outubro de 2026/));
    expect(maco(/^Outubro de 2026/)).toHaveAttribute("aria-expanded", "true");

    const folhas = faixa("Outubro de 2026").getAllByRole("button");
    expect(folhas.map((f) => f.querySelector(".extrato-folha-titulo")?.textContent)).toEqual(["Banco", "Sistema · R1", "Sistema · R2"]);
    expect(within(folhas[2]).getByText("Em uso")).toBeInTheDocument();
    expect(within(folhas[1]).getByText("Com linhas não lidas")).toBeInTheDocument();
    expect(within(folhas[1]).getByText("R1 · 02/10")).toBeInTheDocument();
  });

  it("a versão substituída diz por quem, leva à em uso, e o caminho volta à conciliação sem fechar a faixa", async () => {
    const user = userEvent.setup();
    tela();
    await user.click(maco(/^Outubro de 2026/));
    await user.click(faixa("Outubro de 2026").getByRole("button", { name: /erp-out\.csv/ }));

    expect(arquivoNoPainel().getByText("Substituída pela R2 em 04/10. A conciliação usa a R2.")).toBeInTheDocument();
    await user.click(arquivoNoPainel().getByRole("button", { name: /Ver a versão em uso/ }));
    expect(arquivoNoPainel().getByRole("heading", { name: "erp-out-v2.csv" })).toBeInTheDocument();

    await user.click(arquivoNoPainel().getByRole("button", { name: /Conciliação de outubro/ }));
    expect(conciliacao().getByRole("heading", { name: "Outubro de 2026" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Arquivos de Outubro de 2026" })).toBeInTheDocument();
  });

  it("com o painel num arquivo, o clique no maço só volta o painel; fecha a faixa no seguinte", async () => {
    const user = userEvent.setup();
    tela();
    await user.click(maco(/^Outubro de 2026/));
    await user.click(faixa("Outubro de 2026").getByRole("button", { name: /banco-out\.ofx/ }));
    await user.click(maco(/^Outubro de 2026/));
    expect(conciliacao().getByRole("heading", { name: "Outubro de 2026" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Arquivos de Outubro de 2026" })).toBeInTheDocument();

    await user.click(maco(/^Outubro de 2026/));
    await waitFor(() => expect(screen.queryByRole("group", { name: "Arquivos de Outubro de 2026" })).not.toBeInTheDocument());
  });

  it("Esc fecha a faixa e devolve o foco ao maço", async () => {
    const user = userEvent.setup();
    tela();
    await user.click(maco(/^Outubro de 2026/));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("group", { name: "Arquivos de Outubro de 2026" })).not.toBeInTheDocument());
    expect(maco(/^Outubro de 2026/)).toHaveFocus();
  });

  it("Esc fecha a faixa mesmo com o foco fora dela (o botão do painel saiu da tela)", async () => {
    const user = userEvent.setup();
    tela();
    await user.click(maco(/^Outubro de 2026/));
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("group", { name: "Arquivos de Outubro de 2026" })).not.toBeInTheDocument());
  });

  it("o clique duplo no maço abre a conciliação", async () => {
    push.mockReset();
    const user = userEvent.setup();
    tela();
    await user.dblClick(maco(/^Outubro de 2026/));
    expect(push).toHaveBeenCalledWith("/conciliacoes/b-out");
  });

  it("o maço incompleto oferece conciliar o arquivo que existe", async () => {
    const user = userEvent.setup();
    tela();
    await user.click(maco(/^Agosto de 2026, erp-ago: só o sistema/));
    expect(conciliacao().queryByRole("link", { name: /Abrir a conciliação/ })).not.toBeInTheDocument();
    expect(conciliacao().getByRole("combobox", { name: "Com o extrato do banco" })).toBeInTheDocument();
  });

  it("dois maços no mesmo mês mostram o nome do banco na capa", () => {
    tela();
    const capas = [...document.querySelectorAll(".maco-capa .mes-folha-ano")].map((e) => e.textContent);
    expect(capas).toContain("banco-ago");
  });

  it("agrupa por ano, e sem agrupar tira o título do ano", async () => {
    const user = userEvent.setup();
    tela();
    expect(screen.getByRole("heading", { level: 2, name: "2026" })).toBeInTheDocument();
    await user.click(within(screen.getByRole("group", { name: "Agrupar por" })).getByRole("button", { name: "Nenhum" }));
    expect(screen.queryByRole("heading", { level: 2, name: "2026" })).not.toBeInTheDocument();
    window.localStorage.removeItem("ledgr_extratos_agrupamento");
  });

  it("o título do ano conta maços, inclusive os que não têm conciliação, e acompanha o filtro (#701)", async () => {
    const user = userEvent.setup();
    const { container } = tela();
    const meta = () => container.querySelector(".grupo-meta");
    expect(meta()).toHaveTextContent(/^4 maços$/);
    await user.click(screen.getByRole("button", { name: "Incompletos (2)" }));
    expect(meta()).toHaveTextContent(/^2 maços$/);
    await user.click(screen.getByRole("button", { name: "Com pendência (1)" }));
    expect(meta()).toHaveTextContent(/^1 maço$/);
  });

  it("abre no filtro do endereço, e a escolha vai para lá (#714)", async () => {
    window.history.replaceState(null, "", "/extratos?filtro=problema");
    tela();
    expect(screen.getByRole("button", { name: "Com problema (0)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Nenhum arquivo com problema na leitura.")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Incompletos (2)" }));
    expect(window.location.search).toBe("?filtro=incompletos");
  });

  it("filtra o que pede decisão, e explica um filtro vazio", async () => {
    const user = userEvent.setup();
    tela();
    await user.click(screen.getByRole("button", { name: "Com pendência (1)" }));
    expect(screen.getAllByRole("button", { name: /^\w+ de 2026:/ })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Com problema (0)" }));
    expect(screen.getByText("Nenhum arquivo com problema na leitura.")).toBeInTheDocument();
  });

  describe("sem as conciliações lidas (paresIncompletos, F9)", () => {
    // /execucoes fora: nenhum arquivo traz `ligados` nem a rodada, e cada um vira um maço de um lado só
    const semRodadas = ARQUIVOS.map((a) => ({ ...a, ligados: undefined, ultimaRodada: undefined, rodada: undefined }));
    const falhou = () => {
      window.localStorage.removeItem("ledgr_extratos_agrupamento");
      return render(<Galeria arquivos={semRodadas} mesesFechados={["2026-09"]} paresIncompletos />);
    };

    it("não conta maços: sem as conciliações cada arquivo é um, e a versão substituída volta a contar", () => {
      falhou();
      const filtros = within(screen.getByRole("group", { name: "Filtrar extratos" }));
      expect(filtros.getAllByRole("button").map((b) => b.textContent)).toEqual(["Todos", "Com pendência", "Com problema", "Incompletos"]);
      // com o teto de arquivos os pares vieram, e dois arquivos fazem um maço: "7 arquivos" seria falso
      expect(screen.getByText("7 maços")).toBeInTheDocument();
      expect(screen.queryByText(/\d conciliaç/)).not.toBeInTheDocument();
    });

    it("o aviso serve às duas causas: conciliações que falharam ou arquivos além do teto", () => {
      falhou();
      expect(screen.getByRole("status")).toHaveTextContent(/^Nem tudo carregou: alguns arquivos podem aparecer sem o par\./);
    });

    it("não diz que falta nem que não foi enviado o lado que só não carregou", async () => {
      const { container } = falhou();
      expect(conciliacao().getByText("banco-out.ofx")).toBeInTheDocument();
      expect(conciliacao().getByText("Não carregado")).toBeInTheDocument();
      expect(container.querySelector("[data-falta]")).toBeNull();
      await userEvent.setup().click(screen.getAllByRole("button", { name: /^Outubro de 2026/ })[0]);
      expect(container.textContent).not.toMatch(/falta|não enviado|só o banco|só o sistema/i);
    });

    it("o arquivo que não entrou em conciliação nenhuma aparece como não conciliado, não como par que não carregou", async () => {
      falhou();
      await userEvent.setup().click(screen.getByRole("button", { name: /^Agosto de 2026, erp-ago/ }));
      expect(conciliacao().getByRole("heading", { name: "Conciliação · não conciliado" })).toBeInTheDocument();
      expect(conciliacao().getByText("Não conciliado")).toBeInTheDocument();
      expect(conciliacao().queryByText("Não carregado")).not.toBeInTheDocument();
    });

    it("o filtro vazio não afirma que não há pendência", async () => {
      falhou();
      await userEvent.setup().click(screen.getByRole("button", { name: "Com pendência" }));
      expect(screen.queryByText("Nenhuma conciliação com pendência em mês aberto.")).not.toBeInTheDocument();
      expect(screen.getByText("Nem tudo carregou: não dá para dizer quais têm pendência.")).toBeInTheDocument();
    });
  });
});

it("arquivo sem par num mês fechado: o painel diz que conciliar pede reabrir o mês", async () => {
  window.localStorage.removeItem("ledgr_extratos_agrupamento");
  render(<Galeria arquivos={ARQUIVOS} mesesFechados={["2026-08"]} />);
  await userEvent.setup().click(screen.getByRole("button", { name: /^Agosto de 2026, erp-ago/ }));
  expect(conciliacao().getByText(/Mês fechado: para conciliar, reabra em/)).toBeInTheDocument();
});

describe("o aviso de reabrir segue o banco que vai para a conciliação (#701)", () => {
  const AVISO = /Mês fechado: para conciliar, reabra em/;
  const seletor = () => conciliacao().getByRole("combobox", { name: "Com o extrato do banco" });

  it("some ao escolher um banco de mês aberto, e volta com o do mês fechado", async () => {
    const user = userEvent.setup();
    tela(["2026-08"]);
    await user.click(maco(/^Agosto de 2026, erp-ago/));
    expect(seletor()).toHaveValue("b-ago-x");
    expect(conciliacao().getByText(AVISO)).toBeInTheDocument();

    await user.selectOptions(seletor(), "b-set");
    expect(conciliacao().queryByText(AVISO)).not.toBeInTheDocument();
    expect(conciliacao().queryByRole("link", { name: "Fechamentos" })).not.toBeInTheDocument();

    await user.selectOptions(seletor(), "b-ago-x");
    expect(conciliacao().getByRole("link", { name: "Fechamentos" })).toHaveAttribute("href", "/fechamentos?mes=2026-08");
  });

  it("aparece ao trocar um banco de mês aberto por um de mês fechado, com o link para o mês do banco", async () => {
    const user = userEvent.setup();
    tela(["2026-09"]);
    await user.click(maco(/^Agosto de 2026, erp-ago/));
    expect(conciliacao().queryByText(AVISO)).not.toBeInTheDocument();
    await user.selectOptions(seletor(), "b-set");
    expect(conciliacao().getByText(AVISO)).toBeInTheDocument();
    expect(conciliacao().getByRole("link", { name: "Fechamentos" })).toHaveAttribute("href", "/fechamentos?mes=2026-09");
  });

  it("no maço que só tem o banco, trocar o sistema não muda o mês", async () => {
    const user = userEvent.setup();
    tela(["2026-08"]);
    await user.click(maco(/^Agosto de 2026, banco-ago/));
    await user.selectOptions(conciliacao().getByRole("combobox", { name: "Com o extrato do sistema" }), "s-set");
    expect(conciliacao().getByRole("link", { name: "Fechamentos" })).toHaveAttribute("href", "/fechamentos?mes=2026-08");
  });

  it("vale também com o arquivo aberto no painel", async () => {
    const user = userEvent.setup();
    tela(["2026-08"]);
    await user.click(maco(/^Agosto de 2026, erp-ago/));
    await user.click(faixa("Agosto de 2026").getByRole("button", { name: /erp-ago\.csv/ }));
    expect(arquivoNoPainel().getByText(AVISO)).toBeInTheDocument();
    await user.selectOptions(arquivoNoPainel().getByRole("combobox", { name: "Com o extrato do banco" }), "b-set");
    expect(arquivoNoPainel().queryByText(AVISO)).not.toBeInTheDocument();
  });

  it("segue no maço de um extrato rejeitado, que não tem o que conciliar", () => {
    const rejeitado = arquivo({ id: "b-ruim", nome: "ruim.ofx", competencia: "2026-08", situacao: "erro", conciliado: false });
    render(<Galeria arquivos={[rejeitado]} mesesFechados={["2026-08"]} />);
    expect(conciliacao().queryByRole("combobox")).not.toBeInTheDocument();
    expect(conciliacao().getByText(AVISO)).toBeInTheDocument();
  });

  it("aparece também sem nenhum extrato do outro lado para escolher", () => {
    const so = arquivo({ id: "s-so", nome: "erp.csv", origem: "sistema", competencia: "2026-08", conciliado: false });
    render(<Galeria arquivos={[so]} mesesFechados={["2026-08"]} />);
    expect(conciliacao().getByText("Envie um extrato do banco para conciliar este.")).toBeInTheDocument();
    expect(conciliacao().getByText(AVISO)).toBeInTheDocument();
  });

  it("os bancos que só chegam no Tentar de novo: vale o que está à vista, no aviso e no envio", async () => {
    const user = userEvent.setup();
    const so = arquivo({ id: "s-so", nome: "erp.csv", origem: "sistema", competencia: "2026-08", conciliado: false });
    const banco = arquivo({ id: "b-novo", nome: "banco.ofx", competencia: "2026-07", conciliado: false });
    const { rerender } = render(<Galeria arquivos={[so]} mesesFechados={["2026-08"]} paresIncompletos />);
    rerender(<Galeria arquivos={[so, banco]} mesesFechados={["2026-08"]} />);
    expect(seletor()).toHaveValue("b-novo");
    expect(conciliacao().queryByText(AVISO)).not.toBeInTheDocument();
    vi.mocked(conciliar).mockResolvedValueOnce({ ok: false, status: 503, erro: "fora do ar" });
    await user.click(conciliacao().getByRole("button", { name: "Conciliar" }));
    expect(conciliar).toHaveBeenLastCalledWith("b-novo", "s-so");
  });

  it("sem saber quais meses estão fechados, não afirma que está", async () => {
    const user = userEvent.setup();
    tela(null);
    await user.click(maco(/^Agosto de 2026, erp-ago/));
    await user.selectOptions(seletor(), "b-set");
    expect(conciliacao().queryByText(AVISO)).not.toBeInTheDocument();
  });
});

describe("o mesmo extrato do sistema com dois bancos (#681)", () => {
  const nada = { conciliadoEm: "2026-10-02T10:00:00Z", rodada: { numero: 1, total: 1 } };
  const arquivos = [
    arquivo({ id: "bb", nome: "bb.ofx", resultado: "/conciliacoes/bb", ligados: ["erp"], bancoCodigo: "001", ultimaRodada: rodada(0) }),
    arquivo({ id: "itau", nome: "itau.ofx", resultado: "/conciliacoes/itau", ligados: ["erp"], bancoCodigo: "341", ultimaRodada: rodada(7) }),
    arquivo({
      id: "erp",
      nome: "erp.csv",
      origem: "sistema",
      situacao: "concluido",
      ultimaRodada: rodada(0),
      porBanco: {
        bb: { ...nada, resultado: "/conciliacoes/bb?sistema=erp", ultimaRodada: { ...rodada(0), com: "bb.ofx", bancoCodigo: "001" } },
        itau: { ...nada, resultado: "/conciliacoes/itau?sistema=erp", ultimaRodada: { ...rodada(7), com: "itau.ofx", bancoCodigo: "341" } },
      },
    }),
  ];

  it("o maço e o arquivo aberto nele mostram a rodada do seu banco, e o caminho volta ao mesmo maço", async () => {
    const user = userEvent.setup();
    render(<Galeria arquivos={arquivos} mesesFechados={[]} />);
    expect(maco(/^Outubro de 2026, itau/)).toHaveTextContent("7 pendências");
    expect(maco(/^Outubro de 2026, bb/)).toHaveTextContent("Conciliado");

    await user.click(maco(/^Outubro de 2026, itau/));
    expect(conciliacao().getByText("7 pendências")).toBeInTheDocument();
    await user.click(faixa("Outubro de 2026").getByRole("button", { name: /erp\.csv/ }));
    expect(arquivoNoPainel().getByText("7 pendências")).toBeInTheDocument();
    expect(arquivoNoPainel().getByText("itau.ofx")).toBeInTheDocument();
    expect(arquivoNoPainel().getByRole("link", { name: /Ver conciliação/ })).toHaveAttribute("href", "/conciliacoes/itau?sistema=erp");

    await user.click(arquivoNoPainel().getByRole("button", { name: /Conciliação de outubro/ }));
    expect(conciliacao().getByText("itau.ofx")).toBeInTheDocument();
  });

  it("o maço diz também o sistema de gestão ao leitor de tela", () => {
    const ativa = { id: "e", razaoSocial: "Padaria", nome: "Padaria", cnpj: "", sistemaGestao: "Omie" };
    render(<ProvedorDaEmpresa ativa={ativa} empresas={[ativa]}><Galeria arquivos={arquivos} mesesFechados={[]} /></ProvedorDaEmpresa>);
    expect(maco(/^Outubro de 2026, itau: banco \(Itaú\) e sistema \(Omie\), 2 arquivos/)).toBeInTheDocument();
  });

  it("cada maço diz o seu banco, também para o leitor de tela e no arquivo do sistema", async () => {
    const user = userEvent.setup();
    render(<Galeria arquivos={arquivos} mesesFechados={[]} />);
    expect(maco(/^Outubro de 2026, itau: banco \(Itaú\) e sistema, 2 arquivos/)).toBeInTheDocument();
    await user.click(maco(/^Outubro de 2026, bb: banco \(Banco do Brasil\) e sistema, 2 arquivos/));
    await user.click(faixa("Outubro de 2026").getByRole("button", { name: /erp\.csv/ }));
    expect(arquivoNoPainel().getByText("BB")).toBeInTheDocument();
    expect(arquivoNoPainel().queryByText("Itaú")).not.toBeInTheDocument();
  });

  it("a folha clicada é a do maço da faixa, mesmo depois de um filtro levar o painel a outro maço", async () => {
    const user = userEvent.setup();
    render(<Galeria arquivos={arquivos} mesesFechados={[]} />);
    await user.click(maco(/^Outubro de 2026, bb/));
    await user.click(faixa("Outubro de 2026").getByRole("button", { name: /erp\.csv/ }));
    // o bb some, e o painel passa ao mesmo arquivo no maço do itau; a faixa do bb segue aberta
    await user.click(screen.getByRole("button", { name: /^Com pendência/ }));
    await user.click(arquivoNoPainel().getByRole("button", { name: /Conciliação de outubro/ }));
    await user.click(screen.getByRole("button", { name: /^Todos/ }));

    await user.click(faixa("Outubro de 2026").getByRole("button", { name: /erp\.csv/ }));
    expect(arquivoNoPainel().getByText("bb.ofx")).toBeInTheDocument();
    expect(arquivoNoPainel().getByText("Nenhuma pendência")).toBeInTheDocument();
  });
});
