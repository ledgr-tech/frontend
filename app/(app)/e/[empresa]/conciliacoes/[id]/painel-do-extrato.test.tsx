import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Decisao, LinhaComparacao } from "@/lib/mock-data";
import type { DetalhesDaDivergencia, Explicacao, Resultado } from "../acoes";
import { PainelDoExtrato } from "./painel-do-extrato";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

const explicarDivergencia = vi.fn<(id: string) => Promise<Resultado<Explicacao>>>();
const carregarDetalhes = vi.fn<(id: string) => Promise<Resultado<DetalhesDaDivergencia>>>();
const registrarDecisao = vi.fn();
vi.mock("../acoes", () => ({
  explicarDivergencia: (id: string) => explicarDivergencia(id),
  carregarDetalhesDaDivergencia: (id: string) => carregarDetalhes(id),
  registrarDecisao: (...args: unknown[]) => registrarDecisao(...args),
}));

const DIVERGENTE: LinhaComparacao = {
  id: "6f55ff77-7794-4079-8186-ba17414abbe6",
  descricao: "DEB. FOLHA PAGTO-2C2E---04",
  data: "05/10",
  valorBanco: -178631.96,
  valorSistema: -11671.63,
  status: "divergente_valor",
  explicacao: null,
  historico: [],
};

const LIMITE = "Muitas explicações em pouco tempo. Tente de novo em 42 segundos.";

function justificada(situacao: "pendente" | "aprovada"): Decisao {
  return { tipo: "justificada", texto: "Folha lançada em duas partes.", autor: "Marina", em: "2026-11-05T14:32:00Z", rodada: 1, situacao };
}

const DICA = "Diga o que aconteceu, por exemplo: tarifa cobrada pelo banco e não lançada.";

type Props = Partial<React.ComponentProps<typeof PainelDoExtrato>>;

function montar(props: Props = {}) {
  const acoes = {
    onJustificar: vi.fn(async () => null as string | null),
    onAprovar: vi.fn(async () => null as string | null),
    onRejeitar: vi.fn(async () => null as string | null),
    onDesfazer: vi.fn(async () => null as string | null),
    onDesfazerAprovacao: vi.fn(async () => null as string | null),
    onExplicada: vi.fn(),
    onAbrirDetalhe: vi.fn(),
    onOcupar: vi.fn(),
  };
  const quadro = (extra: Props = {}) => (
    <PainelDoExtrato
      linha={DIVERGENTE}
      fixada={false}
      rodada={1}
      linhas={[DIVERGENTE]}
      real
      podeDecidir
      podeAprovar
      {...acoes}
      {...props}
      {...extra}
    />
  );
  const vista = render(quadro());
  return {
    user: userEvent.setup(),
    ...acoes,
    unmount: vista.unmount,
    rerender: (extra: Props = {}) => vista.rerender(quadro(extra)),
  };
}

describe("PainelDoExtrato", () => {
  beforeEach(() => {
    carregarDetalhes.mockReset();
    carregarDetalhes.mockResolvedValue({ ok: false, status: 404, erro: "Não encontrada." });
    push.mockReset();
    explicarDivergencia.mockReset();
  });

  it("mostra a soma das selecionadas quando recebida", () => {
    montar({ soma: { quantidade: 2, banco: 100, sistema: 80, diferenca: 20 } });
    expect(screen.getByRole("region", { name: "Soma das selecionadas" })).toBeInTheDocument();
  });

  it("não mostra a soma sem a prop", () => {
    montar();
    expect(screen.queryByRole("region", { name: "Soma das selecionadas" })).not.toBeInTheDocument();
  });

  describe("navegação entre lançamentos", () => {
    it("mostra a posição e chama os caminhos anterior e próximo", async () => {
      const onAnterior = vi.fn();
      const onProxima = vi.fn();
      const { user } = montar({ fixada: true, posicao: 2, total: 4, onAnterior, onProxima });

      expect(screen.getByText("2 de 4")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Anterior" }));
      await user.click(screen.getByRole("button", { name: "Próxima" }));
      expect(onAnterior).toHaveBeenCalledOnce();
      expect(onProxima).toHaveBeenCalledOnce();
    });

    it.each([
      ["na primeira linha", 1, false, true, false],
      ["na última linha", 4, false, false, true],
      ["enquanto está ocupada", 2, true, true, true],
    ])("%s, desabilita o que não pode navegar", (_estado, posicao, ocupada, anteriorDesabilitado, proximaDesabilitada) => {
      montar({
        fixada: true,
        posicao,
        total: 4,
        ocupada,
        onAnterior: vi.fn(),
        onProxima: vi.fn(),
      });

      expect(screen.getByRole("button", { name: "Anterior" })).toHaveProperty("disabled", anteriorDesabilitado);
      expect(screen.getByRole("button", { name: "Próxima" })).toHaveProperty("disabled", proximaDesabilitada);
    });

    it("com o teclado, o foco fica no botão usado quando a linha troca; na ponta, vai ao outro", async () => {
      const user = userEvent.setup();
      const outra: LinhaComparacao = { ...DIVERGENTE, id: "lc-9", descricao: "Tarifa de cobrança" };
      const onProxima = vi.fn();
      const base = {
        fixada: true,
        total: 3,
        rodada: 1,
        linhas: [DIVERGENTE, outra],
        real: true,
        podeDecidir: true,
        podeAprovar: true,
        onAnterior: vi.fn(),
        onProxima,
        onJustificar: vi.fn(async () => null),
        onAprovar: vi.fn(async () => null),
        onRejeitar: vi.fn(async () => null),
        onDesfazer: vi.fn(async () => null),
        onDesfazerAprovacao: vi.fn(async () => null),
        onExplicada: vi.fn(),
        onAbrirDetalhe: vi.fn(),
        onOcupar: vi.fn(),
      };
      const { rerender } = render(<PainelDoExtrato {...base} linha={DIVERGENTE} posicao={1} />);

      screen.getByRole("button", { name: "Próxima" }).focus();
      await user.keyboard("{Enter}");
      expect(onProxima).toHaveBeenCalledOnce();
      rerender(<PainelDoExtrato {...base} linha={outra} posicao={2} />);
      expect(screen.getByRole("button", { name: "Próxima" })).toHaveFocus();

      await user.keyboard("{Enter}");
      rerender(<PainelDoExtrato {...base} linha={DIVERGENTE} posicao={3} />);
      expect(screen.getByRole("button", { name: "Próxima" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Anterior" })).toHaveFocus();
    });

    it("não aparece na prévia por hover nem sem os caminhos de navegação", () => {
      montar({
        fixada: false,
        posicao: 2,
        total: 4,
        onAnterior: vi.fn(),
        onProxima: vi.fn(),
      });
      expect(screen.queryByRole("group", { name: "Navegação entre lançamentos" })).not.toBeInTheDocument();
    });
  });

  describe("sem linha em foco", () => {
    it("é um molde na tela: os campos vazios, a dica e o Abrir detalhe desligado", () => {
      montar({ linha: null });
      expect(screen.getByText("Passe o mouse sobre uma linha")).toBeInTheDocument();
      expect(screen.getByText(/Clique numa linha para fixar/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Abrir detalhe" })).toBeDisabled();
      // o caminho de volta ao topo continua no pé do painel, mas o saldo saiu dele
      expect(screen.queryByText("Saldo final")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Voltar ao topo do extrato" })).toBeEnabled();
    });
  });

  describe("o pé do painel", () => {
    it("mantém o botão de voltar ao topo sem repetir o saldo", () => {
      montar({ linha: null });
      expect(screen.queryByText("Saldo inicial")).not.toBeInTheDocument();
      expect(screen.queryByText("Saldo final")).not.toBeInTheDocument();
      expect(screen.queryByText("Saldo não informado no arquivo")).not.toBeInTheDocument();
      expect(screen.queryByText(/29\/10\/2026/)).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Voltar ao topo do extrato" })).toBeEnabled();
    });

    it("Voltar ao topo leva a página ao começo", async () => {
      const rolar = vi.fn();
      window.scrollTo = rolar as unknown as typeof window.scrollTo;
      const { user } = montar({ linha: null });
      await user.click(screen.getByRole("button", { name: "Voltar ao topo do extrato" }));
      expect(rolar).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    });
  });

  describe("a linha em foco", () => {
    it("mostra o veredito, o título, os dois valores, a diferença e a descrição no sistema", () => {
      montar({ linha: { ...DIVERGENTE, descricaoSistema: "FOLHA PAGTO OUT 2C2E", dataSistema: "05/10" } });
      expect(screen.getByText("Em foco")).toBeInTheDocument();
      expect(screen.getByText("Valor diverge")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "DEB. FOLHA PAGTO-2C2E---04" })).toBeInTheDocument();
      expect(screen.getByText("Extrato do banco").parentElement).toHaveTextContent(/178\.631,96/);
      expect(screen.getByText("Extrato do sistema").parentElement).toHaveTextContent(/11\.671,63/);
      expect(screen.getByText("Diferença").nextElementSibling).toHaveTextContent(/166\.960,33/);
      expect(screen.getByText(/Descrição no sistema: FOLHA PAGTO OUT 2C2E/)).toBeInTheDocument();
    });

    it("a linha fixada diz Fixado", () => {
      montar({ fixada: true });
      expect(screen.getByText("Fixado")).toBeInTheDocument();
      expect(screen.queryByText("Em foco")).not.toBeInTheDocument();
    });

    it("a explicação da IA leva o selo neutro; a frase do motor, não", () => {
      montar({ linha: { ...DIVERGENTE, explicacao: "O banco registrou a folha inteira.", explicacaoPorIa: true } });
      expect(screen.getByText("Gerada por IA · confira antes de decidir")).toBeInTheDocument();
      expect(screen.getByText("O banco registrou a folha inteira.")).toBeInTheDocument();
    });

    it("sem o lançamento no sistema o valor diz isso, sem inventar R$ 0,00", () => {
      montar({ linha: { ...DIVERGENTE, status: "sem_correspondencia", valorSistema: null } });
      expect(screen.getByText("sem lançamento no sistema")).toBeInTheDocument();
    });

    it("Abrir detalhe chama o caminho do detalhe", async () => {
      const { user, onAbrirDetalhe } = montar();
      await user.click(screen.getByRole("button", { name: "Abrir detalhe" }));
      expect(onAbrirDetalhe).toHaveBeenCalledTimes(1);
    });
  });

  describe("a rolagem do detalhe", () => {
    it("mostra o \"Mais abaixo\" enquanto há conteúdo fora da vista, e some no fim", async () => {
      const { user } = montar();
      const detalhe = document.querySelector<HTMLElement>(".comp-detalhe")!;
      const mais = document.querySelector(".comp-mais")!;
      Object.defineProperty(detalhe, "scrollHeight", { configurable: true, value: 600 });
      Object.defineProperty(detalhe, "clientHeight", { configurable: true, value: 200 });

      fireEvent.scroll(detalhe);
      expect(mais).toHaveAttribute("data-visivel");
      expect(detalhe).toHaveAttribute("data-abaixo");
      expect(detalhe).not.toHaveAttribute("data-acima");

      await user.click(mais);
      expect(mais).not.toHaveFocus();

      detalhe.scrollTop = 400;
      fireEvent.scroll(detalhe);
      expect(mais).not.toHaveAttribute("data-visivel");
      expect(detalhe).toHaveAttribute("data-acima");
    });
  });

  describe("Explicar esta divergência", () => {
    it("sem explicação, com dado do backend, oferece o botão e o aviso de envio, e não pede sozinho", () => {
      montar();
      expect(screen.getByRole("button", { name: "Explicar esta divergência" })).toBeInTheDocument();
      expect(screen.getByText(/dados resumidos desta linha são enviados à OpenAI/)).toBeInTheDocument();
      expect(explicarDivergencia).not.toHaveBeenCalled();
    });

    it("o mock não tem o que pedir: sem o botão", () => {
      montar({ real: false });
      expect(screen.queryByRole("button", { name: "Explicar esta divergência" })).not.toBeInTheDocument();
    });

    it("pede no clique, mostra Explicando… e devolve a explicação para a linha", async () => {
      let resolver: (r: Resultado<Explicacao>) => void = () => {};
      explicarDivergencia.mockReturnValue(new Promise((ok) => (resolver = ok)));
      const { user, onExplicada, onOcupar } = montar();

      await user.click(screen.getByRole("button", { name: "Explicar esta divergência" }));
      expect(explicarDivergencia).toHaveBeenCalledWith(DIVERGENTE.id);
      expect(screen.getByRole("button", { name: "Explicando…" })).toBeDisabled();
      expect(screen.getByText("Lendo os dois extratos. Pode levar alguns segundos.")).toBeInTheDocument();
      // a linha fica fixada enquanto a explicação nasce
      expect(onOcupar).toHaveBeenLastCalledWith(true);

      const dados = { texto: "A folha está incompleta.", geradaPorIa: true, indisponibilidade: null };
      resolver({ ok: true, dados });
      await waitFor(() => expect(onExplicada).toHaveBeenCalledWith(DIVERGENTE, dados));
      // onExplicada vem antes de o painel sair de "Explicando…": o false só chega no efeito da próxima renderização
      await waitFor(() => expect(onOcupar).toHaveBeenLastCalledWith(false));
    });

    it("com os fatos do backend, mostra o texto e os detalhes no lugar do convite, sem pedir a IA", async () => {
      carregarDetalhes.mockResolvedValue({
        ok: true,
        dados: {
          texto: "No banco: -R$ 178.631,96. No sistema: -R$ 11.671,63.",
          detalhes: [{ rotulo: "Diferença de valor", valor: "R$ 166.960,33" }],
        },
      });
      montar();

      expect(await screen.findByText("No banco: -R$ 178.631,96. No sistema: -R$ 11.671,63.")).toBeInTheDocument();
      expect(screen.getByText("Diferença de valor")).toBeInTheDocument();
      expect(carregarDetalhes).toHaveBeenCalledWith(DIVERGENTE.id);
      expect(explicarDivergencia).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Explicar esta divergência" })).toBeInTheDocument();
    });

    it("a falha vira uma frase no lugar, com o botão de tentar de novo", async () => {
      explicarDivergencia.mockResolvedValue({ ok: false, status: 503, erro: "Explicações indisponíveis agora." });
      const { user } = montar();
      await user.click(screen.getByRole("button", { name: "Explicar esta divergência" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Explicações indisponíveis agora.");
      expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeEnabled();
    });

    // o 429 da explicação (#631) mostra o texto próprio do limite por minuto sem redirecionar
    it("o limite por minuto (429) mostra a mensagem da explicação, com o botão de tentar de novo", async () => {
      explicarDivergencia.mockResolvedValue({ ok: false, status: 429, erro: LIMITE });
      const { user } = montar();
      await user.click(screen.getByRole("button", { name: "Explicar esta divergência" }));

      const alerta = await screen.findByRole("alert");
      expect(alerta).toHaveTextContent(LIMITE);
      expect(alerta).not.toHaveTextContent(/Muitos envios/);
      expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeEnabled();
      expect(push).not.toHaveBeenCalled();
    });

    it("o limite diário não é erro: mostra o texto do motor e avisa que é o padrão do Ledgr", async () => {
      explicarDivergencia.mockResolvedValueOnce({
        ok: true,
        dados: { texto: "Texto do motor.", geradaPorIa: false, indisponibilidade: "limite_diario" },
      });
      const { user } = montar();
      await user.click(screen.getByRole("button", { name: "Explicar esta divergência" }));
      expect(await screen.findByText(/O limite diário de explicações automáticas acabou/)).toBeInTheDocument();
    });
  });

  describe("Justificar", () => {
    it("troca a parte de baixo pelo campo, trava a linha e só grava com o motivo", async () => {
      const { user, onJustificar, onOcupar } = montar();
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      expect(screen.getByLabelText("Justificativa")).toBeInTheDocument();
      expect(screen.getByText(/Fica no registro com o seu nome e o horário/)).toBeInTheDocument();
      expect(onOcupar).toHaveBeenLastCalledWith(true);
      // aberto o campo, o Justificar vira o envio e o Voltar solta
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      expect(screen.getByRole("alert")).toHaveTextContent("Escreva o motivo da justificativa.");
      expect(onJustificar).not.toHaveBeenCalled();

      await user.type(screen.getByLabelText("Justificativa"), "  Folha lançada em duas partes.  ");
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      expect(onJustificar).toHaveBeenCalledWith("Folha lançada em duas partes.");
      await waitFor(() => expect(screen.queryByLabelText("Justificativa")).not.toBeInTheDocument());
      await waitFor(() => expect(onOcupar).toHaveBeenLastCalledWith(false));
    });

    it("o motivo de não ter gravado fica no lugar e o texto continua no campo", async () => {
      const onJustificar = vi.fn(async () => "O mês está fechado." as string | null);
      const { user } = montar({ onJustificar });
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      await user.type(screen.getByLabelText("Justificativa"), "Juros.");
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("O mês está fechado.");
      expect(screen.getByLabelText("Justificativa")).toHaveValue("Juros.");
    });

    it("Voltar fecha o campo e solta a linha", async () => {
      const { user, onOcupar } = montar();
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      await user.click(screen.getByRole("button", { name: "Voltar" }));
      expect(screen.queryByLabelText("Justificativa")).not.toBeInTheDocument();
      expect(onOcupar).toHaveBeenLastCalledWith(false);
    });

    it("um motivo pronto preenche o campo, tira o aviso de vazio e é gravado", async () => {
      const { user, onJustificar } = montar();
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      expect(screen.getByRole("alert")).toHaveTextContent("Escreva o motivo da justificativa.");

      await user.click(screen.getByRole("button", { name: "Juros ou multa" }));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Justificativa")).toHaveFocus();
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      expect(onJustificar).toHaveBeenCalledWith("Juros ou multa por atraso");
    });

    it("ao rejeitar, os motivos prontos não aparecem: são de justificar", async () => {
      const { user } = montar({ linha: { ...DIVERGENTE, decisao: justificada("pendente") } });
      await user.click(screen.getByRole("button", { name: "Rejeitar" }));
      expect(screen.getByLabelText("Motivo da rejeição (opcional)")).toBeInTheDocument();
      expect(screen.queryByRole("group", { name: "Motivos prontos" })).not.toBeInTheDocument();
    });

    it("com a dica do motivo vago à vista, Justificar grava do mesmo jeito", async () => {
      const { user, onJustificar } = montar();
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      const campo = screen.getByLabelText("Justificativa");
      await user.type(campo, "ok");
      await screen.findByText(DICA);
      expect(campo).toHaveAccessibleDescription(DICA);
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      expect(onJustificar).toHaveBeenCalledWith("ok");
    });

    it("com erro ao gravar, o campo continua ligado à dica ainda à vista", async () => {
      const { user, onJustificar } = montar();
      onJustificar.mockResolvedValue("Não foi possível gravar.");
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      await user.type(screen.getByLabelText("Justificativa"), "ok");
      await screen.findByText(DICA);
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      await screen.findByText("Não foi possível gravar.");
      const campo = screen.getByLabelText("Justificativa");
      expect(campo).toHaveAccessibleDescription(expect.stringContaining(DICA));
      expect(campo).toHaveAccessibleDescription(expect.stringContaining("Não foi possível gravar."));
    });

    it("ao rejeitar, o motivo é opcional e não tem dica", async () => {
      const { user } = montar({
        linha: { ...DIVERGENTE, decisao: justificada("pendente") },
        rascunho: { modo: "rejeitar", texto: "ok" },
      });
      expect(screen.getByLabelText("Motivo da rejeição (opcional)")).toHaveValue("ok");
      await user.click(screen.getByLabelText("Motivo da rejeição (opcional)"));
      await new Promise((pronto) => setTimeout(pronto, 700));
      expect(screen.queryByText(DICA)).not.toBeInTheDocument();
    });

    it("não oferece justificar sem onde gravar, nem na linha que bateu", () => {
      montar({ podeDecidir: false });
      expect(screen.queryByRole("button", { name: "Justificar" })).not.toBeInTheDocument();
    });

    it("a linha que bateu só tem Abrir detalhe", () => {
      montar({ linha: { ...DIVERGENTE, status: "match_exato", explicacao: "Bateu: mesmo valor e mesma data nos dois extratos." } });
      expect(screen.queryByRole("button", { name: "Justificar" })).not.toBeInTheDocument();
      expect(screen.getByText("Bateu: mesmo valor e mesma data nos dois extratos.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Abrir detalhe" })).toBeEnabled();
    });
  });

  describe("a justificativa que espera aprovação", () => {
    const AGUARDANDO = { ...DIVERGENTE, decisao: justificada("pendente") };

    it("mostra a nota da decisão e, ao admin e ao gestor, Aprovar e Rejeitar", async () => {
      const { user, onAprovar } = montar({ linha: AGUARDANDO });
      expect(screen.getByText("Aguardando")).toBeInTheDocument();
      expect(screen.getByText(/Justificada por Marina em .* · aguardando aprovação/)).toBeInTheDocument();
      expect(screen.getByText("Folha lançada em duas partes.")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Aprovar" }));
      expect(onAprovar).toHaveBeenCalledTimes(1);
    });

    it("Rejeitar abre o motivo, opcional, e grava com ele", async () => {
      const { user, onRejeitar } = montar({ linha: AGUARDANDO });
      await user.click(screen.getByRole("button", { name: "Rejeitar" }));
      expect(screen.getByLabelText("Motivo da rejeição (opcional)")).toBeInTheDocument();
      await user.type(screen.getByLabelText("Motivo da rejeição (opcional)"), "Falta o comprovante.");
      await user.click(screen.getByRole("button", { name: "Rejeitar justificativa" }));
      expect(onRejeitar).toHaveBeenCalledWith("Falta o comprovante.");
    });

    it("o motivo da rejeição pode ir vazio", async () => {
      const { user, onRejeitar } = montar({ linha: AGUARDANDO });
      await user.click(screen.getByRole("button", { name: "Rejeitar" }));
      await user.click(screen.getByRole("button", { name: "Rejeitar justificativa" }));
      expect(onRejeitar).toHaveBeenCalledWith("");
    });

    it("o analista só vê que aguarda, sem botão de decidir", () => {
      montar({ linha: AGUARDANDO, podeAprovar: false });
      expect(screen.getByText("Aguarda a aprovação do admin ou do gestor do escritório.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Aprovar" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Rejeitar" })).not.toBeInTheDocument();
    });

    it("a aprovada por outra pessoa diz quem aprovou e quem precisa desfazer, sem botão", () => {
      const aprovada = { ...DIVERGENTE, decisao: { ...justificada("aprovada"), aprovadaPor: "Gabriela", aprovadaEm: "2026-11-05T16:05:00Z" } };
      montar({ linha: aprovada });
      expect(screen.getByText("Justificada")).toBeInTheDocument();
      expect(screen.getByText(/Aprovada por Gabriela em /)).toBeInTheDocument();
      expect(screen.getByText("Para alterar ou retirar, Gabriela precisa desfazer a aprovação.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Aprovar" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Justificar" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Desfazer/ })).not.toBeInTheDocument();
    });
  });

  // as mesmas ações de desfazer da janela da linha, que não abre onde o painel aparece (#368)
  describe("desfazer", () => {
    const APROVADA: LinhaComparacao = {
      ...DIVERGENTE,
      decisao: { ...justificada("aprovada"), aprovadaPor: "Gabriela", aprovadaEm: "2026-11-05T16:05:00Z", podeDesfazerAprovacao: true },
    };

    it("quem justificou desfaz a justificativa que espera aprovação, mesmo sem poder aprovar", async () => {
      const { user, onDesfazer } = montar({ linha: { ...DIVERGENTE, decisao: justificada("pendente") }, podeAprovar: false });
      await user.click(screen.getByRole("button", { name: "Desfazer justificativa" }));
      expect(onDesfazer).toHaveBeenCalledTimes(1);
    });

    it("a justificada que não passou por aprovação também se desfaz", async () => {
      const { user, onDesfazer } = montar({ linha: { ...DIVERGENTE, decisao: justificada("aprovada") }, podeAprovar: false });
      await user.click(screen.getByRole("button", { name: "Desfazer justificativa" }));
      expect(onDesfazer).toHaveBeenCalledTimes(1);
    });

    it("o motivo de não ter desfeito fica no painel", async () => {
      const { user } = montar({
        linha: { ...DIVERGENTE, decisao: justificada("pendente") },
        onDesfazer: vi.fn(async () => "O mês foi fechado."),
      });
      await user.click(screen.getByRole("button", { name: "Desfazer justificativa" }));
      expect(await screen.findByText("O mês foi fechado.")).toBeInTheDocument();
    });

    it("quem aprovou desfaz a aprovação, depois de confirmar", async () => {
      const { user, onDesfazerAprovacao, onDesfazer } = montar({ linha: APROVADA });
      // a aprovada não se retira direto: o backend responderia 409
      expect(screen.queryByRole("button", { name: "Desfazer justificativa" })).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Desfazer aprovação…" }));
      expect(screen.getByText(/volta a aguardar aprovação/)).toBeInTheDocument();
      expect(onDesfazerAprovacao).not.toHaveBeenCalled();
      await user.click(screen.getByRole("button", { name: "Desfazer aprovação" }));
      expect(onDesfazerAprovacao).toHaveBeenCalledTimes(1);
      expect(onDesfazer).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.getByRole("button", { name: "Desfazer aprovação…" })).toBeInTheDocument());
    });

    it("a confirmação sai se a linha deixou de ser aprovada por baixo, e o motivo fica", async () => {
      const { user } = montar({ linha: APROVADA, onDesfazerAprovacao: vi.fn(async () => "Esta aprovação já foi desfeita.") });
      await user.click(screen.getByRole("button", { name: "Desfazer aprovação…" }));
      await user.click(screen.getByRole("button", { name: "Desfazer aprovação" }));
      expect(await screen.findByText("Esta aprovação já foi desfeita.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Desfazer aprovação" })).toBeInTheDocument();
    });

    it("Voltar desiste de desfazer a aprovação", async () => {
      const { user, onDesfazerAprovacao } = montar({ linha: APROVADA });
      await user.click(screen.getByRole("button", { name: "Desfazer aprovação…" }));
      await user.click(screen.getByRole("button", { name: "Voltar" }));
      expect(onDesfazerAprovacao).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Desfazer aprovação…" })).toBeInTheDocument();
    });

    it("o analista não desfaz a aprovação, nem com o backend dizendo que quem aprovou pode", () => {
      montar({ linha: APROVADA, podeAprovar: false });
      expect(screen.queryByRole("button", { name: /Desfazer/ })).not.toBeInTheDocument();
    });

    it("com o mês fechado ou numa rodada passada, nada de desfazer", () => {
      montar({ linha: { ...DIVERGENTE, decisao: justificada("pendente") }, podeDecidir: false });
      expect(screen.queryByRole("button", { name: /Desfazer/ })).not.toBeInTheDocument();
    });
  });

  describe("o rascunho quando o painel sai da tela (#602)", () => {
    it("restaura o rascunho de justificativa com o texto, foco no campo e cursor no fim, e grava uma vez", async () => {
      const texto = "Juros de dois dias.";
      const { user, onJustificar } = montar({ rascunho: { modo: "justificar", texto } });

      const campo = screen.getByLabelText<HTMLTextAreaElement>("Justificativa");
      expect(campo).toHaveValue(texto);
      expect(campo).toHaveFocus();
      expect(campo.selectionStart).toBe(texto.length);
      expect(campo.selectionEnd).toBe(texto.length);

      await user.click(screen.getByRole("button", { name: "Justificar" }));
      expect(onJustificar).toHaveBeenCalledTimes(1);
      expect(onJustificar).toHaveBeenCalledWith(texto);
    });

    it("não abre o rascunho quando a linha não oferece Justificar", () => {
      const semDecisao = montar({
        podeDecidir: false,
        rascunho: { modo: "justificar", texto: "Juros de dois dias." },
      });
      expect(screen.queryByLabelText("Justificativa")).not.toBeInTheDocument();
      semDecisao.unmount();

      montar({
        linha: { ...DIVERGENTE, status: "match_exato" },
        rascunho: { modo: "justificar", texto: "Juros de dois dias." },
      });
      expect(screen.queryByLabelText("Justificativa")).not.toBeInTheDocument();
    });

    it("restaura o rascunho de rejeição quando a justificativa aguarda aprovação e a pessoa pode aprovar", () => {
      const texto = "Falta o comprovante.";
      montar({
        linha: { ...DIVERGENTE, decisao: justificada("pendente") },
        podeAprovar: true,
        rascunho: { modo: "rejeitar", texto },
      });

      const campo = screen.getByLabelText<HTMLTextAreaElement>("Motivo da rejeição (opcional)");
      expect(campo).toHaveValue(texto);
      expect(campo).toHaveFocus();
      expect(campo.selectionStart).toBe(texto.length);
    });

    it("não tira o foco de outro elemento da página ao restaurar o rascunho", () => {
      const fora = document.createElement("button");
      fora.textContent = "Fora do painel";
      document.body.append(fora);
      try {
        fora.focus();
        expect(fora).toHaveFocus();

        montar({ rascunho: { modo: "justificar", texto: "Juros de dois dias." } });
        expect(screen.getByLabelText("Justificativa")).toHaveValue("Juros de dois dias.");
        expect(fora).toHaveFocus();
      } finally {
        fora.remove();
      }
    });

    it("guarda o rascunho ao desmontar, envia null depois de Voltar ou sem campo aberto e não chama ao trocar o callback", async () => {
      const texto = "Juros de dois dias.";
      const guardar1 = vi.fn();
      const guardar2 = vi.fn();
      const aberto = montar({ onGuardarRascunho: guardar1 });

      await aberto.user.click(screen.getByRole("button", { name: "Justificar" }));
      await aberto.user.type(screen.getByLabelText("Justificativa"), texto);
      expect(guardar1).not.toHaveBeenCalled();

      // rerender com função nova não pode disparar o efeito de desmontagem
      aberto.rerender({ onGuardarRascunho: guardar2 });
      expect(guardar1).not.toHaveBeenCalled();
      expect(guardar2).not.toHaveBeenCalled();

      aberto.unmount();
      expect(guardar1).not.toHaveBeenCalled();
      expect(guardar2).toHaveBeenCalledTimes(1);
      expect(guardar2).toHaveBeenCalledWith(DIVERGENTE, { modo: "justificar", texto }, false);

      // depois de Voltar, desmontar descarta o rascunho
      const aposVoltar = vi.fn();
      const voltou = montar({ onGuardarRascunho: aposVoltar });
      await voltou.user.click(screen.getByRole("button", { name: "Justificar" }));
      await voltou.user.type(screen.getByLabelText("Justificativa"), "Desistido");
      await voltou.user.click(screen.getByRole("button", { name: "Voltar" }));
      voltou.unmount();
      expect(aposVoltar).toHaveBeenCalledTimes(1);
      expect(aposVoltar).toHaveBeenCalledWith(DIVERGENTE, null, false);

      // sem campo aberto, desmontar também envia null
      const semCampo = vi.fn();
      const fechado = montar({ onGuardarRascunho: semCampo });
      fechado.unmount();
      expect(semCampo).toHaveBeenCalledTimes(1);
      expect(semCampo).toHaveBeenCalledWith(DIVERGENTE, null, false);
    });

    it("sinaliza envio pendente ao guardar o rascunho se desmontar antes da resposta", async () => {
      const texto = "Juros enviados antes de estreitar.";
      const guardar = vi.fn();
      const onJustificar = vi.fn(() => new Promise<string | null>(() => {}));
      const { user, unmount } = montar({ onJustificar, onGuardarRascunho: guardar });

      await user.click(screen.getByRole("button", { name: "Justificar" }));
      await user.type(screen.getByLabelText("Justificativa"), texto);
      await user.click(screen.getByRole("button", { name: "Justificar" }));
      expect(onJustificar).toHaveBeenCalledTimes(1);

      unmount();
      expect(guardar).toHaveBeenCalledTimes(1);
      expect(guardar).toHaveBeenCalledWith(DIVERGENTE, { modo: "justificar", texto }, true);
    });

    it("aplica um rascunho que chega depois de montar e não sobrescreve um campo já aberto", async () => {
      // rascunho solto pela página após falha num envio pendente reabre o campo sem desmontar
      const semCampo = montar();
      expect(screen.queryByLabelText("Justificativa")).not.toBeInTheDocument();
      semCampo.rerender({ rascunho: { modo: "justificar", texto: "Volta depois da falha." } });
      expect(screen.getByLabelText("Justificativa")).toHaveValue("Volta depois da falha.");
      semCampo.unmount();

      // negativo: com o campo já aberto e outro texto digitado, outro rascunho não troca o texto
      const aberto = montar();
      await aberto.user.click(screen.getByRole("button", { name: "Justificar" }));
      await aberto.user.type(screen.getByLabelText("Justificativa"), "Texto novo da pessoa.");
      aberto.rerender({ rascunho: { modo: "justificar", texto: "Rascunho antigo." } });
      expect(screen.getByLabelText("Justificativa")).toHaveValue("Texto novo da pessoa.");
    });
  });
});

describe("PainelDoExtrato: o lote (#473)", () => {
  beforeEach(() => {
    carregarDetalhes.mockReset();
    carregarDetalhes.mockResolvedValue({ ok: false, status: 404, erro: "Não encontrada." });
  });

  const DO_LOTE = { ...DIVERGENTE, decisao: { ...justificada("pendente"), loteId: "l1", loteTamanho: 3 } };

  it("diz com quantas outras veio, e quem aprova aprova o lote todo", async () => {
    const onAprovarLote = vi.fn(async () => null as string | null);
    const { user } = montar({ linha: DO_LOTE, onAprovarLote });

    expect(screen.getByText("Justificada junto com outras 2 linhas")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Aprovar as 3 do lote" }));
    expect(onAprovarLote).toHaveBeenCalledTimes(1);
  });

  it("o analista lê o texto, sem o botão", () => {
    montar({ linha: DO_LOTE, podeAprovar: false, onAprovarLote: vi.fn(), onRejeitarLote: vi.fn() });
    expect(screen.getByText("Justificada junto com outras 2 linhas")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /do lote/ })).not.toBeInTheDocument();
  });

  it("com o campo de rejeição aberto, quem aprova rejeita o lote todo com o motivo digitado", async () => {
    const onRejeitarLote = vi.fn(async () => null as string | null);
    const { user } = montar({ linha: DO_LOTE, onRejeitarLote });

    await user.click(screen.getByRole("button", { name: "Rejeitar" }));
    await user.type(screen.getByLabelText("Motivo da rejeição (opcional)"), "  Falta o comprovante.  ");
    await user.click(screen.getByRole("button", { name: "Rejeitar as 3 do lote" }));

    expect(onRejeitarLote).toHaveBeenCalledWith("Falta o comprovante.");
    expect(screen.queryByLabelText("Motivo da rejeição (opcional)")).not.toBeInTheDocument();
  });

  it("erro ao rejeitar o lote aparece no painel e mantém o motivo digitado", async () => {
    const onRejeitarLote = vi.fn(async () => "Este mês está fechado.");
    const { user } = montar({ linha: DO_LOTE, onRejeitarLote });

    await user.click(screen.getByRole("button", { name: "Rejeitar" }));
    await user.type(screen.getByLabelText("Motivo da rejeição (opcional)"), "Divergente");
    await user.click(screen.getByRole("button", { name: "Rejeitar as 3 do lote" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Este mês está fechado.");
    expect(screen.getByLabelText("Motivo da rejeição (opcional)")).toHaveValue("Divergente");
  });

  it("sem lote, o campo de rejeição não mostra o botão do lote", async () => {
    const semLote = { ...DIVERGENTE, decisao: justificada("pendente") };
    const { user } = montar({ linha: semLote, onRejeitarLote: vi.fn() });
    await user.click(screen.getByRole("button", { name: "Rejeitar" }));
    expect(screen.getByRole("button", { name: "Rejeitar justificativa" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /do lote/ })).not.toBeInTheDocument();
  });

  it("com lote de 1, o campo de rejeição não mostra o botão do lote", async () => {
    const sozinha = { ...DIVERGENTE, decisao: { ...justificada("pendente"), loteId: "l1", loteTamanho: 1 } };
    const { user } = montar({ linha: sozinha, onRejeitarLote: vi.fn() });
    await user.click(screen.getByRole("button", { name: "Rejeitar" }));
    expect(screen.getByRole("button", { name: "Rejeitar justificativa" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /do lote/ })).not.toBeInTheDocument();
  });
});

describe("PainelDoExtrato: aceitar o valor do banco (#607)", () => {
  beforeEach(() => {
    carregarDetalhes.mockReset();
    carregarDetalhes.mockResolvedValue({ ok: false, status: 404, erro: "Não encontrada." });
  });

  // com dado do backend e linha "Valor diverge" sem aceite, o painel oferece o botão, abre o resumo com observação e envia ao confirmar
  it("mostra o botão, abre o formulário de resumo, envia a observação e volta ao rodapé normal", async () => {
    const onAceitarValor = vi.fn(async () => null as string | null);
    const { user } = montar({ onAceitarValor });

    await user.click(screen.getByRole("button", { name: "Aceitar valor do banco" }));
    expect(screen.getByRole("form", { name: "Aceitar o valor do banco" })).toBeInTheDocument();
    expect(screen.getByText("Aceitar o valor do banco só nesta linha")).toBeInTheDocument();
    const campo = screen.getByLabelText("Observação (opcional)");
    await user.type(campo, "QA");
    await user.click(screen.getByRole("button", { name: "Confirmar" }));

    expect(onAceitarValor).toHaveBeenCalledWith("QA");
    await waitFor(() => expect(screen.queryByLabelText("Observação (opcional)")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Aceitar valor do banco" })).toBeInTheDocument();
  });

  // quando a gravação devolve erro, a mensagem aparece no formulário e ele segue aberto para tentar de novo
  it("mostra o erro e mantém o formulário aberto quando onAceitarValor falha", async () => {
    const onAceitarValor = vi.fn(async () => "Falhou");
    const { user } = montar({ onAceitarValor });

    await user.click(screen.getByRole("button", { name: "Aceitar valor do banco" }));
    await user.type(screen.getByLabelText("Observação (opcional)"), "QA");
    await user.click(screen.getByRole("button", { name: "Confirmar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Falhou");
    expect(screen.getByLabelText("Observação (opcional)")).toHaveValue("QA");
    expect(screen.getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
  });

  // cancelar pelo Voltar fecha o formulário sem chamar onAceitarValor
  it("Voltar fecha o formulário sem gravar", async () => {
    const onAceitarValor = vi.fn(async () => null as string | null);
    const { user } = montar({ onAceitarValor });

    await user.click(screen.getByRole("button", { name: "Aceitar valor do banco" }));
    await user.click(screen.getByRole("button", { name: "Voltar" }));

    expect(onAceitarValor).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Observação (opcional)")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Aceitar valor do banco" })).toBeInTheDocument();
  });

  // no mock, sem permissão de decidir, sem callback (landing), em linha batida ou já aceita, o botão não aparece
  it("não oferece o botão fora das travas ou sem o callback", () => {
    const aceita: LinhaComparacao = {
      ...DIVERGENTE,
      decisao: {
        tipo: "valor_do_banco_aceito",
        texto: null,
        autor: "Ana",
        em: "2026-11-05T14:32:00Z",
        rodada: 1,
        situacao: "aprovada",
      },
    };
    const casos: [string, Props][] = [
      ["mock (real false)", { real: false, onAceitarValor: vi.fn() }],
      ["sem podeDecidir", { podeDecidir: false, onAceitarValor: vi.fn() }],
      ["sem onAceitarValor", {}],
      ["linha match_exato", { linha: { ...DIVERGENTE, status: "match_exato" }, onAceitarValor: vi.fn() }],
      ["linha já aceita", { linha: aceita, onAceitarValor: vi.fn() }],
    ];
    for (const [, props] of casos) {
      const { unmount } = render(
        <PainelDoExtrato
          linha={DIVERGENTE}
          fixada={false}
          rodada={1}
          linhas={[DIVERGENTE]}
          real
          podeDecidir
          podeAprovar
          onJustificar={vi.fn(async () => null)}
          onAprovar={vi.fn(async () => null)}
          onRejeitar={vi.fn(async () => null)}
          onDesfazer={vi.fn(async () => null)}
          onDesfazerAprovacao={vi.fn(async () => null)}
          onExplicada={vi.fn()}
          onAbrirDetalhe={vi.fn()}
          onOcupar={vi.fn()}
          {...props}
        />,
      );
      expect(screen.queryByRole("button", { name: "Aceitar valor do banco" })).not.toBeInTheDocument();
      unmount();
    }
  });
});
