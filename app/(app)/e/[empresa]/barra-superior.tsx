"use client";

import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import Link from "@/lib/link-do-app";
import { useRoteador } from "@/lib/roteador";
import { caminhoDaConciliacao } from "@/lib/caminhos";
import { SeletorDeEmpresa } from "./seletor-de-empresa";
import { MenuDeAjuda } from "./ajuda/menu-de-ajuda";
import { diasRestantes, fraseCurtaDoTeste, fraseDoTeste } from "@/lib/assinatura";
import { useAssinatura } from "./conta";
import { useEmpresaAtiva } from "@/lib/empresa-ativa";
import { SUPORTE, escreverPara } from "@/lib/contatos";
import { useTeclaDeAtalho } from "@/lib/plataforma";
import { usePresenca } from "@/lib/troca-suave";
import { formatarMoeda, type LinhaComparacao } from "@/lib/mock-data";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { CONCILIACAO_MUDOU } from "@/lib/eventos";
import { idsLidos, marcarLidos, type Aviso } from "./avisos";
import { carregarAvisos, carregarVisaoGeral, type Resultado, type VisaoGeral } from "./conciliacoes/acoes";
import { buscarLancamentos, type AchadoDaBusca, type PaginaDaBusca } from "./busca/acoes";
import { data as formatarData } from "./saldo";

const MES_ABREVIADO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** A competência em uma coluna estreita da busca, por exemplo, set/2026. */
function mesDaLista(chave: string): string {
  const [ano, mes] = chave.split("-");
  return `${MES_ABREVIADO[Number(mes) - 1] ?? mes}/${ano}`;
}

type LeituraDaBusca = {
  termo: string;
  empresaId: string | undefined;
  itens: AchadoDaBusca[];
  total: number;
  proximoOffset: number;
  lendoMais: boolean;
  erro: string | null;
};

function consultarBusca(termo: string, offset = 0) {
  return buscarLancamentos(termo, offset).catch(() => ({ ok: false as const, status: 0, erro: SEM_SERVIDOR }));
}

function proximoOffset(pagina: PaginaDaBusca): number {
  // a página conta também os itens malformados descartados pela action; não volta a buscá-los
  return pagina.offset + pagina.limit;
}

const BUSCA_VAZIA = "Nada encontrado. Tente o valor sem centavos, a data (13/10) ou parte do nome do fornecedor.";

/** A demonstração filtra a descrição, a data e os dois valores da conciliação recente. */
function combina(linha: LinhaComparacao, termo: string): boolean {
  const campos = [
    linha.descricao,
    linha.data,
    linha.valorBanco === null ? "" : formatarMoeda(linha.valorBanco),
    linha.valorSistema === null ? "" : formatarMoeda(linha.valorSistema),
  ];
  return campos.some((campo) => campo.toLowerCase().includes(termo));
}

export type LeituraDosAvisos = Promise<Resultado<Aviso[]>>;

/** `null` enquanto lê. Cada leitura leva a empresa dela: a de outra empresa não aparece nesta. */
type Leitura<T> = { empresaId: string | undefined; resposta: Resultado<T> } | null;

/**
 * O roteador guarda o layout de uma empresa deixada: voltar a ela pelo navegador remonta a barra com a promessa
 * de antes. Esses avisos já são velhos, e a barra lê de novo.
 */
const jaMostradas = new WeakSet<LeituraDosAvisos>();

const semServidor = () => ({ ok: false as const, status: 0, erro: SEM_SERVIDOR });
const SEM_AVISOS: Aviso[] = [];
/** Uma sequência de decisões vira uma releitura só, depois da última: as Server Actions andam em fila. */
const CALMA_ANTES_DE_RELER_MS = 2_000;

// O tema e a conta (nome, empresa e Sair) moram no rodapé do menu lateral.
export function BarraSuperior({
  avisosDaCarga,
  contaInativa = false,
}: {
  avisosDaCarga: LeituraDosAvisos;
  contaInativa?: boolean;
}) {
  const assinatura = useAssinatura();
  const empresaId = useEmpresaAtiva()?.id;
  const diasDeTeste =
    assinatura?.situacao === "teste" && assinatura.testeTerminaEm ? diasRestantes(assinatura.testeTerminaEm, new Date()) : null;
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState<LeituraDaBusca | null>(null);
  // A sessão só muda de conta ao recarregar: basta descobrir o modo uma vez.
  const [demonstracao, setDemonstracao] = useState(false);
  const pedidoDaBusca = useRef(0);
  const pedidoDeMais = useRef<number | null>(null);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [avisosAbertos, setAvisosAbertos] = useState(false);
  const presencaDosAvisos = usePresenca(avisosAbertos);
  const [leituraDosAvisos, setLeituraDosAvisos] = useState<Leitura<Aviso[]>>(null);
  // só na demonstração: as linhas que a busca filtra aqui mesmo
  const [leituraDaDemonstracao, setLeituraDaDemonstracao] = useState<Leitura<VisaoGeral>>(null);
  const [lidos, setLidos] = useState<string[]>([]);
  const tecla = useTeclaDeAtalho();
  // qual resultado a seta está apontando; -1 = nenhum
  const [ativo, setAtivo] = useState(-1);
  const router = useRoteador();
  const buscaRef = useRef<HTMLInputElement>(null);
  const caixaBusca = useRef<HTMLDivElement>(null);
  const caixaAvisos = useRef<HTMLDivElement>(null);
  const botaoAvisos = useRef<HTMLButtonElement>(null);

  // Os avisos chegam com a página (o layout os lê no servidor) e de novo a cada `router.refresh()`. A barra vive no
  // layout e não remonta ao trocar de tela: uma decisão ou conciliação feita aqui avisa, e só os avisos são relidos.
  useEffect(() => {
    let pedido = 0;
    let calma: ReturnType<typeof setTimeout> | undefined;
    async function receber(leitura: LeituraDosAvisos) {
      const este = ++pedido;
      let resposta: Resultado<Aviso[]>;
      try {
        // `await`, e não `.catch().then()`: a promessa que vem do servidor é um thenable do React, cujo `then` não
        // devolve outra promessa
        resposta = await leitura;
      } catch {
        resposta = semServidor();
      }
      // saiu da empresa, ou outra leitura começou depois: esta já não vale
      if (este !== pedido) return;
      setLidos(idsLidos(empresaId));
      setLeituraDosAvisos({ empresaId, resposta });
    }
    function aoMudar() {
      clearTimeout(calma);
      calma = setTimeout(() => void receber(carregarAvisos()), CALMA_ANTES_DE_RELER_MS);
    }
    void receber(jaMostradas.has(avisosDaCarga) ? carregarAvisos() : avisosDaCarga);
    jaMostradas.add(avisosDaCarga);
    window.addEventListener(CONCILIACAO_MUDOU, aoMudar);
    return () => {
      pedido = -1;
      clearTimeout(calma);
      window.removeEventListener(CONCILIACAO_MUDOU, aoMudar);
    };
  }, [empresaId, avisosDaCarga]);

  // A busca usa GET /busca, salvo na demonstração, que filtra a conciliação recente no navegador.
  useEffect(() => {
    if (!demonstracao) return;
    let vivo = true;
    carregarVisaoGeral()
      .catch(semServidor)
      .then((resposta) => vivo && setLeituraDaDemonstracao({ empresaId, resposta }));
    return () => {
      vivo = false;
    };
  }, [demonstracao, empresaId]);

  const leitura = leituraDosAvisos && leituraDosAvisos.empresaId === empresaId ? leituraDosAvisos.resposta : null;
  const avisos = leitura?.ok ? leitura.dados : SEM_AVISOS;
  const daDemonstracao = leituraDaDemonstracao && leituraDaDemonstracao.empresaId === empresaId ? leituraDaDemonstracao.resposta : null;
  const visao = daDemonstracao?.ok ? daDemonstracao.dados : null;
  useEffect(() => {
    const pedido = pedidoDaBusca.current + 1;
    pedidoDaBusca.current = pedido;
    if (!termo.trim() || demonstracao) return;
    const timer = setTimeout(() => {
      setAtivo(-1);
      startTransition(async () => {
        const resposta = await consultarBusca(termo.trim());
        if (!resposta.ok && resposta.status === "demonstracao") {
          // O modo é da sessão, não do termo; só atualiza se a barra ainda está montada.
          if (buscaRef.current) setDemonstracao(true);
          return;
        }
        if (pedido !== pedidoDaBusca.current) return;
        setBusca({
          termo, empresaId, lendoMais: false,
          itens: resposta.ok ? resposta.dados.itens : [],
          total: resposta.ok ? resposta.dados.total : 0,
          proximoOffset: resposta.ok ? proximoOffset(resposta.dados) : 0,
          erro: resposta.ok ? null : resposta.erro,
        });
      });
    }, 250);
    return () => {
      clearTimeout(timer);
      // a Server Action não se cancela: uma resposta de outra empresa/termo não pode entrar
      ++pedidoDaBusca.current;
    };
  }, [termo, empresaId, demonstracao]);

  // ⌘K / Ctrl+K põe o foco na busca, como o atalho que a caixa anuncia.
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key.toLowerCase() === "k" && (evento.metaKey || evento.ctrlKey)) {
        evento.preventDefault();
        // sem rolar: na comparação a barra pode estar escondida acima da tela (topo-que-some.ts), e o foco a traz
        // de volta no lugar; o navegador rolaria a página até ela
        buscaRef.current?.focus({ preventScroll: true });
      }
      if (evento.key === "Escape") {
        // O onFocus abre a busca: devolve primeiro e fecha depois, sem reabrir o painel.
        if (caixaBusca.current?.contains(document.activeElement)) buscaRef.current?.focus();
        setBuscaAberta(false);
        setAvisosAbertos(false);
        // fechado de dentro, o foco volta ao botão em vez de cair no <body> (AC-02)
        if (caixaAvisos.current?.contains(document.activeElement)) botaoAvisos.current?.focus();
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  useEffect(() => {
    function aoClicarFora(evento: MouseEvent) {
      const alvo = evento.target as Node;
      if (!caixaBusca.current?.contains(alvo)) setBuscaAberta(false);
      if (!caixaAvisos.current?.contains(alvo)) setAvisosAbertos(false);
    }
    document.addEventListener("mousedown", aoClicarFora);
    return () => document.removeEventListener("mousedown", aoClicarFora);
  }, []);

  const atual = busca?.termo === termo && busca.empresaId === empresaId ? busca : null;
  const achados = useMemo(() => {
    if (!demonstracao) return (atual?.itens ?? []).map((item) => ({ ...item, dataFormatada: formatarData(item.data) }));
    const conciliacao = visao?.recente?.conciliacao;
    const limpo = termo.trim().toLowerCase();
    if (!conciliacao || !limpo) return [];
    return conciliacao.linhas.filter((linha) => combina(linha, limpo)).slice(0, 8).map((linha) => ({
      id: linha.id,
      href: caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId, linha.id),
      descricao: linha.descricao,
      dataFormatada: linha.data,
      valor: linha.valorBanco ?? linha.valorSistema ?? 0,
      competencia: null,
    }));
  }, [atual, demonstracao, termo, visao]);

  function verMais(evento: React.MouseEvent<HTMLButtonElement>) {
    if (demonstracao || !atual || atual.lendoMais || atual.proximoOffset >= atual.total || pedidoDeMais.current === pedidoDaBusca.current) return;
    // Antes de desabilitar (e possivelmente remover na última página), preserva o foco.
    if (document.activeElement === evento.currentTarget) buscaRef.current?.focus();
    const pedido = ++pedidoDaBusca.current;
    pedidoDeMais.current = pedido;
    setBusca({ ...atual, lendoMais: true, erro: null });
    startTransition(async () => {
      const resposta = await consultarBusca(termo.trim(), atual.proximoOffset);
      if (pedidoDeMais.current === pedido) pedidoDeMais.current = null;
      if (!resposta.ok && resposta.status === "demonstracao") {
        if (buscaRef.current) setDemonstracao(true);
        return;
      }
      if (pedido !== pedidoDaBusca.current) return;
      setBusca(resposta.ok ? {
        ...atual,
        // uma inserção entre páginas pode repetir uma linha; ela não aparece duas vezes
        itens: [...new Map([...atual.itens, ...resposta.dados.itens].map((item) => [item.id, item])).values()],
        total: resposta.dados.total,
        proximoOffset: proximoOffset(resposta.dados),
        lendoMais: false,
        erro: null,
      } : { ...atual, lendoMais: false, erro: resposta.erro });
    });
  }

  const naoLidos = avisos.filter((aviso) => !lidos.includes(aviso.id)).length;

  function lerTodos() {
    const ids = avisos.map((aviso) => aviso.id);
    marcarLidos(ids, empresaId);
    setLidos(ids);
  }

  const painelAberto = buscaAberta && termo.trim() !== "";
  const lendoBusca = painelAberto && (demonstracao ? daDemonstracao === null : atual === null);
  const erroDaBusca = demonstracao ? (daDemonstracao?.ok === false ? SEM_SERVIDOR : null) : atual?.erro;
  const textoDeVazio = demonstracao
    ? visao && !visao.recente
      ? "Ainda não há conciliação para buscar."
      : "Nada encontrado na conciliação mais recente. Tente o valor sem centavos ou parte do nome do fornecedor."
    : BUSCA_VAZIA;
  const anuncioDaBusca = !painelAberto ? "" : lendoBusca ? "Buscando…" : !demonstracao && atual?.lendoMais ? "Buscando mais…"
    : erroDaBusca ?? (achados.length > 0 ? `${achados.length} ${achados.length === 1 ? "resultado" : "resultados"}` : "Nada encontrado");

  function aoTeclarNaBusca(evento: React.KeyboardEvent<HTMLInputElement>) {
    if (!painelAberto || achados.length === 0) return;
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      setAtivo((i) => (i + 1) % achados.length);
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      setAtivo((i) => (i <= 0 ? achados.length - 1 : i - 1));
    } else if (evento.key === "Enter" && ativo >= 0 && achados[ativo]) {
      evento.preventDefault();
      const alvo = achados[ativo];
      setBuscaAberta(false);
      router.push(alvo.href);
    }
  }

  return (
    <div className="app-topo">
      <div className="app-busca-envelope" ref={caixaBusca}>
        <div className="app-busca">
          <span aria-hidden="true" className="app-busca-lupa">
            ⌕
          </span>
          <input
            ref={buscaRef}
            type="text"
            role="combobox"
            className="input app-busca-campo"
            aria-label="Buscar lançamento"
            aria-expanded={painelAberto}
            aria-controls="busca-resultados"
            aria-autocomplete="list"
            aria-activedescendant={
              painelAberto && ativo >= 0 && achados[ativo] ? `busca-opcao-${ativo}` : undefined
            }
            onKeyDown={aoTeclarNaBusca}
            placeholder="Buscar valor, fornecedor ou data…"
            value={termo}
            onChange={(evento) => {
              ++pedidoDaBusca.current;
              setTermo(evento.target.value);
              setBusca(null);
              setBuscaAberta(true);
              setAtivo(-1);
            }}
            onFocus={() => setBuscaAberta(true)}
          />
          <span aria-hidden="true" className="app-busca-atalho">
            {tecla === "⌘" ? "⌘K" : "Ctrl K"}
          </span>
        </div>

        {/* já montado antes da primeira tecla: o leitor de tela ouve também o primeiro resultado */}
        <p role="status" className="sr-only">{anuncioDaBusca}</p>

        {painelAberto && (
          <div className="app-painel app-busca-painel">
            {lendoBusca && <p className="app-busca-vazio">Buscando…</p>}
            {erroDaBusca && <p className="app-busca-vazio">{erroDaBusca}</p>}
            {!lendoBusca && !erroDaBusca && achados.length === 0 && <p className="app-busca-vazio">{textoDeVazio}</p>}
            <div id="busca-resultados" role="listbox" aria-label="Resultados da busca" aria-busy={lendoBusca || (!demonstracao && atual?.lendoMais) || undefined}>
              {achados.map((achado, i) => (
                <Link
                  key={achado.id}
                  id={`busca-opcao-${i}`}
                  role="option"
                  aria-selected={i === ativo}
                  data-ativo={i === ativo ? "true" : undefined}
                  href={achado.href}
                  className="app-busca-achado"
                  onMouseEnter={() => setAtivo(i)}
                  onClick={() => setBuscaAberta(false)}
                >
                  <span className="app-busca-achado-titulo">{achado.descricao}</span>
                  <span className="app-busca-achado-detalhe">
                    {achado.dataFormatada} · {formatarMoeda(achado.valor)}
                    {achado.competencia && <> · <span className="tag tag-outline">{mesDaLista(achado.competencia)}</span></>}
                  </span>
                </Link>
              ))}
            </div>
            {!demonstracao && atual && atual.proximoOffset < atual.total && (
              <button type="button" className="btn btn-ghost app-busca-mais" disabled={atual.lendoMais} onClick={verMais}>
                {atual.lendoMais ? "Buscando mais…" : "Ver mais"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* o teste de 14 dias (spec 2026-10-15-primeiro-uso, parte 2); sem a informação, nada. No
          celular vai a frase curta, para caber na linha do "?" e de Avisos; o leitor de tela ouve a inteira */}
      {diasDeTeste !== null && (
        <SeloDoTeste href="/assinatura" frase={fraseDoTeste(diasDeTeste)} curta={fraseCurtaDoTeste(diasDeTeste)} />
      )}
      {assinatura && assinatura.situacao in SELOS_DE_RISCO && (
        <SeloDoTeste href="/assinatura" risco {...SELOS_DE_RISCO[assinatura.situacao as keyof typeof SELOS_DE_RISCO]} />
      )}
      {/* a conta inativa (backend #156), que o GET /me diz (backend #214) */}
      {contaInativa && (
        <a
          href={escreverPara(SUPORTE, "Reativar a conta")}
          className="selo selo-risco app-teste"
          aria-label="Conta inativa · falar com o Ledgr"
        >
          <span className="app-teste-longo">Conta inativa · falar com o Ledgr</span>
          <span className="app-teste-curto" aria-hidden="true">
            Conta inativa
          </span>
        </a>
      )}

      <MenuDeAjuda />

      {/* a empresa da aba, ao lado de Avisos (#223): na barra lateral o nome cortava */}
      <SeletorDeEmpresa />

      <div className="app-avisos-envelope" ref={caixaAvisos}>
        <button
          ref={botaoAvisos}
          type="button"
          className="app-avisos-botao"
          aria-haspopup="dialog"
          aria-expanded={avisosAbertos}
          aria-controls={avisosAbertos ? "painel-avisos" : undefined}
          onClick={() => setAvisosAbertos((aberto) => !aberto)}
        >
          <span>Avisos</span>
          {/* o espaço separa "Avisos" da conta no nome que o leitor de tela lê */}
          {" "}
          {/* a conta só depois da leitura: um zero antes dela seria chute */}
          {leitura?.ok && (
            <span className={naoLidos > 0 ? "app-avisos-conta app-avisos-conta-ativa" : "app-avisos-conta"}>
              {naoLidos}
            </span>
          )}
        </button>

        {presencaDosAvisos.montado && (
          <div id="painel-avisos" role="dialog" aria-label="Avisos" className="app-painel app-avisos-painel" data-saindo={presencaDosAvisos.saindo || undefined}>
            <div className="app-avisos-topo">
              <span className="app-avisos-titulo">Avisos</span>
              {naoLidos > 0 && (
                <button type="button" className="btn btn-ghost app-avisos-ler" onClick={lerTodos}>
                  Marcar como lidos
                </button>
              )}
            </div>
            {leitura === null && <p className="app-avisos-vazio">Lendo a última conciliação…</p>}
            {leitura?.ok === false && (
              <p className="app-avisos-vazio" role="alert">
                Não foi possível ler os avisos agora.
              </p>
            )}
            {leitura?.ok && avisos.length === 0 && (
              <p className="app-avisos-vazio">
                Nenhum aviso agora.{" "}
                <span>Divergências sem decisão e linhas não lidas da última conciliação aparecem aqui.</span>
              </p>
            )}
            {avisos.map((aviso) => (
              <Link
                key={aviso.id}
                href={aviso.href}
                className="app-aviso app-aviso-link"
                data-lido={lidos.includes(aviso.id) ? "true" : undefined}
                onClick={() => setAvisosAbertos(false)}
              >
                <span className={`app-aviso-ponto app-aviso-ponto-${aviso.tom}`} aria-hidden="true" />
                <span className="app-aviso-corpo">
                  <span className="app-aviso-titulo">{aviso.titulo}</span>
                  <span className="app-aviso-texto">{aviso.texto}</span>
                  <span className="app-aviso-quando">{aviso.quando}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** O que a conta precisa resolver na Assinatura (backend #180), em tom de risco. */
const SELOS_DE_RISCO = {
  teste_encerrado: { frase: "Seu teste acabou · assinar um plano", curta: "Teste acabou" },
  assinatura_encerrada: { frase: "Assinatura encerrada · assinar de novo", curta: "Encerrada" },
  pagamento_pendente: { frase: "Pagamento pendente", curta: "Pagamento" },
};

function SeloDoTeste({ href, frase, curta, risco = false }: { href: string; frase: string; curta: string; risco?: boolean }) {
  return (
    <Link href={href} className={risco ? "selo selo-risco app-teste" : "selo app-teste"} aria-label={frase}>
      <span className="app-teste-longo">{frase}</span>
      <span className="app-teste-curto" aria-hidden="true">
        {curta}
      </span>
    </Link>
  );
}
