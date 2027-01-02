import { describe, expect, it } from "vitest";
import { opcoesDoSentry, semSessao, semTokenNaTrilha, semTokenNoEvento } from "./sentry";

describe("opcoesDoSentry", () => {
  it("manda só o erro: sem cookie, cabeçalho, corpo, busca do endereço, variável da pilha nem dado da IA", () => {
    // a lista inteira, e não campo a campo: uma opção nova ou trocada precisa passar por aqui
    expect(opcoesDoSentry("production").dataCollection).toEqual({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
    });
  });

  it("não mede desempenho e passa os filtros da trilha, do evento e da sessão", () => {
    expect(opcoesDoSentry("preview")).toMatchObject({
      environment: "preview",
      tracesSampleRate: 0,
      integrations: semSessao,
      beforeBreadcrumb: semTokenNaTrilha,
      beforeSend: semTokenNoEvento,
    });
  });
});

describe("semTokenNaTrilha", () => {
  it("tira o token do fragmento da navegação e das chamadas", () => {
    const passo = semTokenNaTrilha({
      category: "navigation",
      data: { from: "https://ledgr/redefinir-senha#token=segredo", to: "/redefinir-senha" },
    });
    expect(passo?.data).toEqual({ from: "https://ledgr/redefinir-senha", to: "/redefinir-senha" });
    expect(semTokenNaTrilha({ category: "fetch", data: { url: "/aceitar-convite#token=x" } })?.data?.url).toBe(
      "/aceitar-convite",
    );
  });

  it("não manda o console", () => {
    expect(semTokenNaTrilha({ category: "console", data: { arguments: ["lançamento"] } })).toBeNull();
  });

  it("do clique, diz o elemento sem o texto dele", () => {
    const message = 'tr.linha > button.circulo[aria-label="Marcar PIX "FULANO" [1] como conferida"][type="button"][title="PIX FULANO"]';
    expect(semTokenNaTrilha({ category: "ui.click", message })?.message).toBe(
      'tr.linha > button.circulo[aria-label][type="button"][title]',
    );
  });

  it("deixa o resto como está", () => {
    expect(semTokenNaTrilha({ category: "ui.click" })).toEqual({ category: "ui.click" });
  });
});

describe("semSessao", () => {
  it("tira só o aviso de sessão", () => {
    expect(semSessao([{ name: "BrowserSession" }, { name: "Breadcrumbs" }])).toEqual([{ name: "Breadcrumbs" }]);
  });
});

describe("semTokenNoEvento", () => {
  it("tira o fragmento do endereço do erro", () => {
    expect(semTokenNoEvento({ request: { url: "https://ledgr/confirmar-email#token=y" } }).request?.url).toBe(
      "https://ledgr/confirmar-email",
    );
    expect(semTokenNoEvento({})).toEqual({});
  });
});
