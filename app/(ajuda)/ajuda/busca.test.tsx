import { readFileSync, readdirSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SUPORTE } from "@/lib/contatos";
import { buscarNaAjuda, prepararBusca } from "./buscar";
import { CentralDeAjuda } from "./central";
import { conteudoDaAjuda } from "./conteudo";
import { PAGINAS } from "./paginas";

const CONTEUDO = conteudoDaAjuda(PAGINAS);
const CENTRAL = prepararBusca(CONTEUDO.paginas);
const buscar = (termo: string) => buscarNaAjuda(CENTRAL, termo);

describe("buscarNaAjuda", () => {
  it("acha toda página pelo próprio título, e ela vem primeiro", () => {
    for (const { id, titulo } of PAGINAS) expect(buscar(titulo)[0].id, titulo).toBe(id);
  });

  it("ignora acentos, maiúsculas, hífen e pontuação", () => {
    const esperado = buscar("conciliações");
    expect(esperado.length).toBeGreaterThan(0);
    for (const termo of ["conciliacoes", "CONCILIAÇÕES", "  Conciliacoes?  "]) expect(buscar(termo), termo).toEqual(esperado);
    expect(buscar("email")).toEqual(buscar("e-mail"));
    expect(buscar("email").length).toBeGreaterThan(0);
  });

  // um conteúdo pequeno, para não depender dos textos da Central
  const paginas = prepararBusca([
    { id: "a", titulo: "Extratos", onde: "Menu", serve: "Os arquivos.", funcoes: [
      { id: "filtrar", titulo: "Filtrar", faz: "Mostra **só** os pendentes.", passos: ["Clique em **Com pendência**."], nota: "O saldo fica no painel." },
    ] },
    { id: "b", titulo: "Fechamentos", onde: "Menu", serve: "O mês.", funcoes: [
      { id: "fechar", titulo: "Fechar o mês", faz: "Confirma o saldo." },
      { id: "reabrir", titulo: "Reabrir", faz: "Volta atrás." },
    ] },
    { id: "c", titulo: "Saldo", onde: "Menu", serve: "O saldo do banco.", funcoes: [{ id: "ver", titulo: "Ver", faz: "Mostra." }] },
    { id: "d", titulo: "Conciliações", onde: "Menu", serve: "A fila.", funcoes: [
      { id: "relatorio", titulo: "Relatório para o contador", faz: "Sai em PDF." },
      { id: "atalhos", titulo: "Abrir e procurar", faz: "Procure por mudar, senha ou outra palavra." },
    ] },
    { id: "e", titulo: "Ajustes", onde: "Menu", serve: "A sua conta.", funcoes: [
      { id: "abrir", titulo: "Procurar", faz: "Digite senha para mudar." },
      { id: "acesso", titulo: "Conta", faz: "A senha tem 8 letras.", passos: ["Digite a senha atual.", "Digite a senha nova.", "Repita a senha."], nota: "Sem a senha atual, peça outra." },
      { id: "ia", titulo: "IA", faz: "Liga e desliga." },
    ] },
  ]);

  it("procura no texto, nos passos e na nota, e abre na seção achada", () => {
    expect(buscarNaAjuda(paginas, "com pendencia")).toEqual([{ id: "a", titulo: "Extratos", secao: "filtrar", detalhe: "Filtrar" }]);
    expect(buscarNaAjuda(paginas, "reabrir")).toEqual([{ id: "b", titulo: "Fechamentos", secao: "reabrir", detalhe: "Reabrir" }]);
  });

  it("o título da página vem antes do texto das outras, e cada página sai uma vez", () => {
    expect(buscarNaAjuda(paginas, "saldo").map((achado) => achado.id)).toEqual(["c", "a", "b"]);
  });

  it("só as páginas com todas as palavras, mesmo espalhadas; se nenhuma tiver todas, as que têm mais", () => {
    const fechar = [{ id: "b", titulo: "Fechamentos", secao: "fechar", detalhe: "Fechar o mês" }];
    expect(buscarNaAjuda(paginas, "saldo atrás").map((achado) => achado.id)).toEqual(["b"]);
    expect(buscarNaAjuda(paginas, "como fechar o mês")).toEqual(fechar);
    expect(buscarNaAjuda(paginas, "fechar xadrez")).toEqual(fechar);
    expect(buscarNaAjuda(paginas, "xadrez")).toEqual([]);
  });

  it("casa pelo começo da palavra, e a inteira vem antes: “IA” não acha “conciliações”, nem “conta”, primeiro, “contador”", () => {
    expect(buscarNaAjuda(paginas, "ia").map((achado) => achado.secao)).toEqual(["ia"]);
    expect(buscarNaAjuda(paginas, "conta").map((achado) => achado.secao)).toEqual(["acesso", "relatorio"]);
  });

  it("entre as seções, fica a que mais fala do que se procura", () => {
    expect(buscarNaAjuda(paginas, "mudar a senha")[0]).toEqual({ id: "e", titulo: "Ajustes", secao: "acesso", detalhe: "Conta" });
  });

  it("o plural acha o singular, e o contrário", () => {
    for (const termo of ["relatório", "relatórios"]) expect(buscarNaAjuda(paginas, termo)[0].secao, termo).toBe("relatorio");
    for (const termo of ["conciliação", "conciliações"]) expect(buscarNaAjuda(paginas, termo)[0].id, termo).toBe("d");
  });

  it("mantém o resultado enquanto se digita o plural, inclusive antes do s final", () => {
    for (const termo of ["conciliaç", "conciliaçõ", "conciliaçõe", "conciliações"]) {
      expect(buscarNaAjuda(paginas, termo)[0]?.id, termo).toBe("d");
    }
  });

  it("sem termo, ou só com pontuação, não acha nada", () => {
    for (const termo of ["", "   ", "?!"]) expect(buscarNaAjuda(paginas, termo)).toEqual([]);
  });
});

describe("a busca da Central", () => {
  const servir = vi.fn<() => Promise<Response>>();

  beforeEach(() => {
    servir.mockReset().mockImplementation(async () => Response.json(CONTEUDO));
    vi.stubGlobal("fetch", servir);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    window.history.replaceState(null, "", "/");
  });

  /** O módulo novo a cada teste: o texto lido fica guardado nele. */
  async function abrir() {
    const { BuscaDaCentral } = await import("./busca");
    render(<BuscaDaCentral contato={<a href={`mailto:${SUPORTE}`}>{SUPORTE}</a>} />);
    return { user: userEvent.setup(), campo: screen.getByRole("combobox", { name: "Buscar na Central de ajuda" }) };
  }

  it("só pede o texto da Central quando alguém usa a busca, e uma vez", async () => {
    const { user, campo } = await abrir();
    expect(servir).not.toHaveBeenCalled();
    await user.type(campo, "extratos");
    await user.tab();
    await user.click(campo);
    expect(servir).toHaveBeenCalledExactlyOnceWith("/ajuda/conteudo.json");
  });

  it("mostra as páginas achadas, com o link para a seção, e diz quantas são", async () => {
    const { user, campo } = await abrir();
    expect(campo).toHaveAttribute("aria-expanded", "false");
    await user.type(campo, "reabrir");
    const lista = await screen.findByRole("listbox", { name: "Páginas encontradas" });
    const opcoes = within(lista).getAllByRole("option");
    expect(opcoes.map((opcao) => opcao.getAttribute("href"))).toEqual(
      buscar("reabrir").map(({ id, secao }) => `/ajuda/${id}${secao ? `#${secao}` : ""}`),
    );
    expect(campo).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("status")).toHaveTextContent(/^\d+ páginas? encontradas?$/);
  });

  it("no teclado, as setas escolhem, Enter abre o escolhido e Esc fecha", async () => {
    const { user, campo } = await abrir();
    const abertos: string[] = [];
    const aoClicar = (evento: MouseEvent) => {
      const link = (evento.target as HTMLElement).closest("a");
      if (!link) return;
      evento.preventDefault();
      abertos.push(link.id);
    };
    document.addEventListener("click", aoClicar, true);
    try {
      await user.type(campo, "conciliação");
      const opcoes = await screen.findAllByRole("option");
      expect(opcoes.length).toBeGreaterThan(2);

      await user.keyboard("{ArrowDown}{ArrowDown}");
      expect(campo).toHaveAttribute("aria-activedescendant", opcoes[1].id);
      expect(opcoes[1]).toHaveAttribute("aria-selected", "true");
      await user.keyboard("{ArrowUp}{ArrowUp}");
      expect(campo).toHaveAttribute("aria-activedescendant", opcoes.at(-1)!.id);
      await user.keyboard("{Enter}");
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

      // sem escolher, Enter abre a primeira
      await user.clear(campo);
      await user.type(campo, "conciliação{Enter}");
      expect(abertos).toEqual([opcoes.at(-1)!.id, opcoes[0].id]);

      await user.type(campo, " ");
      expect(screen.getByRole("listbox")).toBeInTheDocument();
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
      expect(campo).toHaveFocus();

      // a seta para baixo e o clique no campo reabrem, sem mudar o termo
      await user.keyboard("{ArrowDown}");
      expect(screen.getAllByRole("option")[0]).toHaveAttribute("aria-selected", "true");
      await user.keyboard("{Escape}");
      await user.click(campo);
      expect(screen.getByRole("listbox")).toBeInTheDocument();
      expect(campo).not.toHaveAttribute("aria-activedescendant");
    } finally {
      document.removeEventListener("click", aoClicar, true);
    }
  });

  it("o mouse parado onde a lista abre não escolhe; ao mover, escolhe", async () => {
    const { user, campo } = await abrir();
    await user.type(campo, "conciliação");
    const opcoes = await screen.findAllByRole("option");
    fireEvent.mouseEnter(opcoes[1]);
    expect(opcoes[1]).toHaveAttribute("aria-selected", "false");
    fireEvent.mouseMove(opcoes[1]);
    expect(opcoes[1]).toHaveAttribute("aria-selected", "true");
  });

  it("Ctrl K leva ao campo, como na busca do app", async () => {
    const { user, campo } = await abrir();
    expect(campo).not.toHaveFocus();
    await user.keyboard("{Control>}k{/Control}");
    expect(campo).toHaveFocus();
    expect(campo).toHaveValue("");
  });

  it("sair do campo com Tab fecha os resultados", async () => {
    const { user, campo } = await abrir();
    await user.type(campo, "extratos");
    await screen.findByRole("listbox");
    await user.tab();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("diz quando não acha nada e oferece o contato", async () => {
    const { user, campo } = await abrir();
    await user.type(campo, "xadrez");
    expect(await screen.findByText(/^Nada encontrado\. Tente outra palavra/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Nada encontrado");
    expect(screen.getByRole("link", { name: SUPORTE })).toHaveAttribute("href", `mailto:${SUPORTE}`);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("a falha da leitura não vira “nada encontrado”, e Tentar de novo lê outra vez", async () => {
    servir.mockImplementationOnce(async () => new Response("", { status: 503 }));
    const { user, campo } = await abrir();
    await user.type(campo, "extratos");
    const tentar = await screen.findByRole("button", { name: "Tentar de novo" });
    expect(screen.queryByText(/Nada encontrado/)).not.toBeInTheDocument();
    await user.click(tentar);
    expect(await screen.findByRole("listbox")).toBeInTheDocument();
    expect(campo).toHaveFocus();
    expect(servir).toHaveBeenCalledTimes(2);
  });

  it("o termo não vai para o endereço nem para o título da aba", async () => {
    const antes = { endereco: location.href, titulo: document.title };
    const { user, campo } = await abrir();
    await user.type(campo, "folha de pagamento");
    await waitFor(() => expect(screen.getByRole("status")).not.toBeEmptyDOMElement());
    expect({ endereco: location.href, titulo: document.title }).toEqual(antes);
    expect(servir.mock.calls.flat().join(" ")).not.toMatch(/folha|pagamento/);
    expect(campo.closest("form")).toBeNull();
  });
});

describe("as páginas da Central", () => {
  it.each(PAGINAS.map((pagina) => pagina.id))("%s tem a busca no menu e termina com o contato de suporte", (id) => {
    const { container } = render(<CentralDeAjuda id={id} />);
    const telas = screen.getByRole("navigation", { name: "Telas do Ledgr" });
    expect(within(telas).getByRole("combobox", { name: "Buscar na Central de ajuda" })).toBeInTheDocument();
    const fim = container.querySelector(".ajd-artigo")!.lastElementChild as HTMLElement;
    expect(fim).toHaveTextContent(`Não achou o que procurava? Escreva para ${SUPORTE}.`);
    expect(within(fim).getByRole("link", { name: SUPORTE })).toHaveAttribute("href", `mailto:${SUPORTE}`);
  });

  it("chegar pela âncora leva o foco à seção; sem âncora, ao título", async () => {
    const { funcoes } = PAGINAS.find((pagina) => pagina.id === "fechamentos")!;
    window.history.replaceState(null, "", `/ajuda/fechamentos#${funcoes[1].id}`);
    const { unmount } = render(<CentralDeAjuda id="fechamentos" />);
    await waitFor(() => expect(screen.getByRole("region", { name: funcoes[1].titulo })).toHaveFocus());
    unmount();
    window.history.replaceState(null, "", "/ajuda/fechamentos");
    render(<CentralDeAjuda id="fechamentos" />);
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveFocus());
    window.history.replaceState(null, "", "/");
  });

  it("o foco da chegada não tira a busca se a pessoa já está no campo", async () => {
    const quadros: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      quadros.push(cb);
      return quadros.length;
    });
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const { funcoes } = PAGINAS.find((pagina) => pagina.id === "fechamentos")!;
    window.history.replaceState(null, "", `/ajuda/fechamentos#${funcoes[0].id}`);
    try {
      render(<CentralDeAjuda id="fechamentos" />);
      const campo = screen.getByRole("combobox", { name: "Buscar na Central de ajuda" });
      campo.focus();
      expect(campo).toHaveFocus();
      for (const quadro of quadros) quadro(0);
      expect(campo).toHaveFocus();
      expect(screen.getByRole("region", { name: funcoes[0].titulo })).not.toHaveFocus();
    } finally {
      vi.unstubAllGlobals();
      window.history.replaceState(null, "", "/");
    }
  });

  it("um resultado da página já aberta rola até ele e leva o foco, mesmo com a âncora já no endereço", async () => {
    // o texto lido fica no módulo: outro teste desta página pode ter deixado a leitura pela metade
    vi.resetModules();
    // só o texto da busca: a demonstração da página também pede um arquivo
    vi.stubGlobal("fetch", async (url: string) => {
      if (url !== "/ajuda/conteudo.json") throw new Error("fora deste teste");
      return Response.json(CONTEUDO);
    });
    const { CentralDeAjuda: Central } = await import("./central");
    const rolou = vi.fn();
    Element.prototype.scrollIntoView = function () {
      rolou(this.id);
    };
    const { funcoes } = PAGINAS.find((pagina) => pagina.id === "fechamentos")!;
    window.history.replaceState(null, "", `/ajuda/fechamentos#${funcoes[0].id}`);
    try {
      const user = userEvent.setup();
      const { container } = render(<Central id="fechamentos" />);
      // a página já aberta: o foco da âncora chega no quadro seguinte
      await waitFor(() => expect(screen.getByRole("region", { name: funcoes[0].titulo })).toHaveFocus());
      const campo = screen.getByRole("combobox", { name: "Buscar na Central de ajuda" });
      await user.type(campo, funcoes[0].titulo);
      const daSecao = `#ajd-busca-resultados [href="/ajuda/fechamentos#${funcoes[0].id}"]`;
      await waitFor(() => expect(container.querySelector(daSecao)).not.toBeNull(), { timeout: 5000 });
      const opcao = container.querySelector(daSecao)!;
      opcao.addEventListener("click", (evento) => evento.preventDefault());
      // com Ctrl o resultado abre em outra aba: esta página não rola, e a lista continua aberta
      await user.keyboard("{Control>}");
      await user.click(opcao);
      await user.keyboard("{/Control}");
      expect(rolou).not.toHaveBeenCalledWith(funcoes[0].id);
      expect(campo).toHaveFocus();
      await user.click(opcao);
      expect(rolou).toHaveBeenLastCalledWith(funcoes[0].id);
      expect(screen.getByRole("region", { name: funcoes[0].titulo })).toHaveFocus();
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
      vi.unstubAllGlobals();
      window.history.replaceState(null, "", "/");
    }
  });

  it("o texto de todas as páginas não vai com a página: no navegador, paginas.ts entra só como tipo", () => {
    const codigo = (arquivo: string) => readFileSync(`app/(ajuda)/ajuda/${arquivo}`, "utf8");
    const comTexto = readdirSync("app/(ajuda)/ajuda")
      .filter((arquivo) => /(?<!\.test)\.tsx?$/.test(arquivo))
      .filter((arquivo) => /^import (?!type )[^;]*from "\.\/(paginas|conteudo)"/m.test(codigo(arquivo)));
    expect(comTexto.sort()).toEqual(["central.tsx", "page.tsx"]);
    for (const arquivo of comTexto) expect(codigo(arquivo), arquivo).not.toContain('"use client"');
  });
});
