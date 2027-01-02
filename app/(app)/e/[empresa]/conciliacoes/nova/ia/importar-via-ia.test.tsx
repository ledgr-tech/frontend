import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ImportarViaIa } from "./importar-via-ia";
import { ProvedorDaConta } from "../../../conta";
import { naEmpresa, perguntaAoSair } from "@/tests/aviso-ao-sair";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const importarViaIa = vi.fn();
vi.mock("./acoes", () => ({ importarViaIa: (dados: FormData) => importarViaIa(dados) }));

const PROMPT = { prompt: "Leia o PDF e devolva só o JSON.", versaoSchema: "1" } as never;

function painel() {
  return screen.getByRole("complementary", { name: "Importação via IA" });
}

describe("ImportarViaIa", () => {
  beforeEach(() => {
    importarViaIa.mockReset();
    push.mockReset();
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true });
  });

  it("recusa arquivo entre 4 e 5 MB já na escolha, com o motivo ao lado do botão", async () => {
    const arquivo = new File(["{}"], "resposta.json", { type: "application/json" });
    Object.defineProperty(arquivo, "size", { value: Math.round(4.8 * 1024 * 1024) });
    const user = userEvent.setup();
    render(<ImportarViaIa prompt={PROMPT} />);

    await user.upload(screen.getByLabelText("Arquivo da IA"), arquivo);

    // sem clique nenhum: o botão não liga e o motivo está no painel, onde fica o botão
    const botao = within(painel()).getByRole("button", { name: /Importar e conferir/ });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAccessibleDescription("O arquivo passa de 4 MB. Envie um arquivo menor.");
    expect(within(painel()).getByRole("alert")).toHaveTextContent("O arquivo passa de 4 MB.");
    expect(importarViaIa).not.toHaveBeenCalled();

    // trocar por um arquivo menor libera o botão e tira o aviso
    await user.upload(screen.getByLabelText("Arquivo da IA"), new File(["{}"], "menor.json", { type: "application/json" }));
    expect(botao).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("com o arquivo da IA escolhido, o navegador pergunta antes de fechar a aba", async () => {
    const user = userEvent.setup();
    render(naEmpresa(<ImportarViaIa prompt={PROMPT} />));
    expect(perguntaAoSair()).toBe(false);
    await user.upload(screen.getByLabelText("Arquivo da IA"), new File(["{}"], "resposta.json", { type: "application/json" }));
    expect(perguntaAoSair()).toBe(true);
  });

  it("com a conta inativa, desliga a importação e mantém a leitura/cópia do prompt", () => {
    render(
      <ProvedorDaConta preferencias={null} contaInativa>
        <ImportarViaIa prompt={PROMPT} />
      </ProvedorDaConta>,
    );

    expect(screen.getByLabelText("Arquivo da IA")).toBeDisabled();
    expect(within(painel()).getByRole("button", { name: /Importar e conferir/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Copiar prompt" })).toBeEnabled();
    expect(within(painel()).getByText("Conta inativa: você pode consultar e exportar, mas não fazer alterações.")).toBeInTheDocument();
    expect(importarViaIa).not.toHaveBeenCalled();
  });

  // o app usa IA nas explicações das divergências: a frase vale só para esta importação
  it("diz que nesta importação o Ledgr não usa IA", () => {
    render(<ImportarViaIa prompt={PROMPT} />);
    expect(within(painel()).getByText(/^Nesta importação, o Ledgr não usa IA:/)).toBeInTheDocument();
  });

  it("envia arquivo de exatamente 4 MB", async () => {
    importarViaIa.mockResolvedValue({ ok: true, dados: { importacaoId: "rascunho" } });
    const arquivo = new File(["{}"], "resposta.json", { type: "application/json" });
    Object.defineProperty(arquivo, "size", { value: 4 * 1024 * 1024 });
    const user = userEvent.setup();
    render(<ImportarViaIa prompt={PROMPT} />);

    await user.upload(screen.getByLabelText("Arquivo da IA"), arquivo);
    await user.click(within(painel()).getByRole("button", { name: /Importar e conferir/ }));

    expect(importarViaIa).toHaveBeenCalledOnce();
    expect((importarViaIa.mock.calls[0][0] as FormData).get("arquivo")).toBe(arquivo);
  });

  it("depois de importar, outro clique não cria um segundo rascunho enquanto a revisão abre", async () => {
    importarViaIa.mockResolvedValue({ ok: true, dados: { importacaoId: "rascunho" } });
    const user = userEvent.setup();
    render(<ImportarViaIa prompt={PROMPT} />);
    await user.upload(screen.getByLabelText("Arquivo da IA"), new File(["{}"], "resposta.json", { type: "application/json" }));
    const formulario = painel().closest("form")!;
    fireEvent.submit(formulario);
    await vi.waitFor(() => expect(push).toHaveBeenCalledOnce());
    fireEvent.submit(formulario);
    await Promise.resolve();
    expect(importarViaIa).toHaveBeenCalledOnce();
  });

  it("quem sai da tela durante o envio não é puxado para o rascunho", async () => {
    let responder!: (r: unknown) => void;
    importarViaIa.mockReturnValue(new Promise((resolver) => (responder = resolver)));
    const user = userEvent.setup();
    const { unmount } = render(<ImportarViaIa prompt={PROMPT} />);
    await user.upload(screen.getByLabelText("Arquivo da IA"), new File(["{}"], "resposta.json", { type: "application/json" }));
    await user.click(within(painel()).getByRole("button", { name: /Importar e conferir/ }));
    unmount();
    responder({ ok: true, dados: { importacaoId: "rascunho" } });
    await new Promise((resolver) => setTimeout(resolver, 0));
    expect(push).not.toHaveBeenCalled();
  });

  it("marca os passos no painel conforme a pessoa avança", async () => {
    const user = userEvent.setup();
    render(<ImportarViaIa prompt={PROMPT} />);
    const titulo = () => within(painel()).getByRole("heading", { level: 2 });
    const feitos = () => within(painel()).getAllByRole("listitem").map((li) => li.hasAttribute("data-feito"));

    expect(titulo()).toHaveTextContent("Comece pelo prompt");
    expect(feitos()).toEqual([false, false, false]);
    expect(within(painel()).getByRole("button", { name: /Importar e conferir/ })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Copiar prompt" }));
    expect(titulo()).toHaveTextContent("Agora, a IA");
    expect(feitos()).toEqual([true, false, false]);

    await user.upload(screen.getByLabelText("Arquivo da IA"), new File(["{}"], "resposta.json", { type: "application/json" }));
    expect(titulo()).toHaveTextContent("Pronto para conferir");
    expect(feitos()).toEqual([true, true, true]);
    expect(within(painel()).getByRole("button", { name: /Importar e conferir/ })).toBeEnabled();
  });

  it("mostra a tabela de erros e diz no painel que o arquivo tem problemas", async () => {
    importarViaIa.mockResolvedValue({
      ok: false,
      status: 422,
      erro: "O arquivo não passou na conferência",
      erros: [{ lancamento: 4, caminho: "lancamentos[3].valor", mensagem: "O valor precisa ser um número." }],
      totalErros: 1,
    });
    const user = userEvent.setup();
    render(<ImportarViaIa prompt={PROMPT} />);

    await user.upload(screen.getByLabelText("Arquivo da IA"), new File(["{}"], "resposta.json", { type: "application/json" }));
    await user.click(within(painel()).getByRole("button", { name: /Importar e conferir/ }));

    const alerta = await screen.findByRole("alert");
    expect(within(alerta).getByRole("table", { name: "Erros do arquivo" })).toHaveTextContent("lancamentos[3].valor");
    expect(within(painel()).getByRole("heading", { level: 2 })).toHaveTextContent("O arquivo tem problemas");
    // o último passo só fica feito quando o arquivo passa
    expect(within(painel()).getAllByRole("listitem").at(-1)).not.toHaveAttribute("data-feito");
  });

  it("com mais erros que a lista, conta todos e diz que aparecem só os primeiros", async () => {
    importarViaIa.mockResolvedValue({
      ok: false,
      status: 422,
      erro: "O arquivo não passou na conferência",
      erros: Array.from({ length: 50 }, (_, i) => ({ lancamento: i + 1, caminho: `lancamentos[${i}].valor`, mensagem: "O valor precisa ser um número." })),
      totalErros: 1200,
    });
    const user = userEvent.setup();
    render(<ImportarViaIa prompt={PROMPT} />);

    await user.upload(screen.getByLabelText("Arquivo da IA"), new File(["{}"], "resposta.json", { type: "application/json" }));
    await user.click(within(painel()).getByRole("button", { name: /Importar e conferir/ }));

    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("1.200 erros");
    expect(alerta).toHaveTextContent("Aparecem os 50 primeiros de 1.200.");
  });

  it("com todos os erros na lista, não fala em primeiros", async () => {
    importarViaIa.mockResolvedValue({
      ok: false,
      status: 422,
      erro: "O arquivo não passou na conferência",
      erros: [{ lancamento: 4, caminho: "lancamentos[3].valor", mensagem: "O valor precisa ser um número." }],
      totalErros: 1,
    });
    const user = userEvent.setup();
    render(<ImportarViaIa prompt={PROMPT} />);

    await user.upload(screen.getByLabelText("Arquivo da IA"), new File(["{}"], "resposta.json", { type: "application/json" }));
    await user.click(within(painel()).getByRole("button", { name: /Importar e conferir/ }));

    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("1 erro");
    expect(alerta).not.toHaveTextContent("primeiros");
  });

  it("soltar dois arquivos avisa e não fica com o primeiro", () => {
    render(<ImportarViaIa prompt={PROMPT} />);
    const folha = screen.getByLabelText("Arquivo da IA").closest("label")!;

    fireEvent.drop(folha, {
      dataTransfer: {
        files: [
          new File(["{}"], "um.json", { type: "application/json" }),
          new File(["{}"], "dois.json", { type: "application/json" }),
        ],
      },
    });

    expect(within(painel()).getByRole("alert")).toHaveTextContent("Solte um arquivo por vez.");
    expect(folha).not.toHaveAttribute("data-pronto");
    expect(screen.queryByText("um.json")).not.toBeInTheDocument();
  });

  it.each([0, 504])("na falha do envio (%s), Tentar de novo reenvia o mesmo arquivo", async (status) => {
    importarViaIa
      .mockResolvedValueOnce({ ok: false, status, erro: "O Ledgr não conseguiu falar com o servidor agora.", erros: [], totalErros: 0 })
      .mockResolvedValueOnce({ ok: true, dados: { importacaoId: "rascunho" } });
    const arquivo = new File(["{}"], "resposta.json", { type: "application/json" });
    const user = userEvent.setup();
    render(<ImportarViaIa prompt={PROMPT} />);

    await user.upload(screen.getByLabelText("Arquivo da IA"), arquivo);
    await user.click(within(painel()).getByRole("button", { name: /Importar e conferir/ }));

    expect(await within(painel()).findByRole("alert")).toHaveTextContent("O Ledgr não conseguiu falar com o servidor agora.");
    expect(screen.getByText("resposta.json")).toBeInTheDocument();
    await user.click(within(painel()).getByRole("button", { name: "Tentar de novo" }));

    await vi.waitFor(() => expect(importarViaIa).toHaveBeenCalledTimes(2));
    expect((importarViaIa.mock.calls[1][0] as FormData).get("arquivo")).toBe(arquivo);
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/conciliacoes/nova/ia/rascunho"));
  });

  it("sessão expirada no envio vai ao login, sem texto de falha", async () => {
    importarViaIa.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou. Entre de novo para continuar.", erros: [], totalErros: 0 });
    const user = userEvent.setup();
    render(<ImportarViaIa prompt={PROMPT} />);

    await user.upload(screen.getByLabelText("Arquivo da IA"), new File(["{}"], "resposta.json", { type: "application/json" }));
    await user.click(within(painel()).getByRole("button", { name: /Importar e conferir/ }));

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("diz por que recusou o arquivo solto, mesmo com o grande demais ainda escolhido", async () => {
    const grande = new File(["{}"], "resposta.json", { type: "application/json" });
    Object.defineProperty(grande, "size", { value: Math.round(4.8 * 1024 * 1024) });
    const user = userEvent.setup();
    render(<ImportarViaIa prompt={PROMPT} />);

    await user.upload(screen.getByLabelText("Arquivo da IA"), grande);
    const folha = screen.getByLabelText("Arquivo da IA").closest("label")!;
    fireEvent.drop(folha, { dataTransfer: { files: [new File(["%PDF"], "relatorio.pdf", { type: "application/pdf" })] } });

    expect(within(painel()).getByRole("alert")).toHaveTextContent("O arquivo da IA precisa ser JSON ou TXT.");
    expect(within(painel()).getByRole("button", { name: /Importar e conferir/ })).toBeDisabled();
    expect(within(painel()).queryByRole("button", { name: "Tentar de novo" })).not.toBeInTheDocument();
  });

  it("aceita escolher o mesmo arquivo de novo depois de corrigir", async () => {
    importarViaIa.mockResolvedValueOnce({
      ok: false,
      status: 422,
      erro: "O arquivo não passou na conferência",
      erros: [{ lancamento: 4, caminho: "lancamentos[3].valor", mensagem: "O valor precisa ser um número." }],
      totalErros: 1,
    });
    const mesmo = new File(["{}"], "resposta.json", { type: "application/json" });
    const user = userEvent.setup();
    render(<ImportarViaIa prompt={PROMPT} />);
    const input = screen.getByLabelText("Arquivo da IA") as HTMLInputElement;

    await user.upload(input, mesmo);
    await user.click(within(painel()).getByRole("button", { name: /Importar e conferir/ }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(input.value).toBe("");

    await user.upload(input, mesmo);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(input.value).toBe("");
  });

  it("avisa embaixo do botão de copiar quando não consegue copiar o prompt", async () => {
    render(<ImportarViaIa prompt={PROMPT} />);
    // sem o userEvent, que troca a área de transferência por um dublê que nunca falha
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("negado")) }, configurable: true });

    fireEvent.click(screen.getByRole("button", { name: "Copiar prompt" }));

    const secao = screen.getByRole("region", { name: "Prompt para a IA" });
    expect(await within(secao).findByRole("alert")).toHaveTextContent("Não foi possível copiar.");
    expect(screen.getByRole("button", { name: "Copiar prompt" })).toHaveAccessibleDescription(/Não foi possível copiar/);
    expect(within(painel()).queryByRole("alert")).not.toBeInTheDocument();
  });
});
