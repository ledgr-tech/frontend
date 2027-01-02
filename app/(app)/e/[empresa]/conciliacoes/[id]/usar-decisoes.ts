import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Decisao, LinhaComparacao, TipoEvento } from "@/lib/mock-data";
import { useRoteador } from "@/lib/roteador";
import { chaveDaLinha } from "@/lib/rodadas";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { aprovarLote, decidirLinhas, justificarLinhas, rejeitarLote, type Falha } from "../acoes";
import type { useConciliacao } from "../usar-conciliacao";
import { aceitarValorNoBackend, pontasDoAceite } from "./aceite-do-valor";
import {
  aceitarValorEmLote,
  LIMITE_DO_LOTE,
  marcarVistoEmLote,
  type ResultadoDoLoteSequencial,
  textoDoAceiteEmLote,
  textoDoLote,
  textoDoVistoEmLote,
} from "./acoes-em-lote";
import { decididas, decidindo, lotesDeixados } from "./decididas";
import { decidir } from "./decidir";
import { situacaoDaLinha } from "./situacao";

/**
 * O que a comparação grava: a decisão de uma linha e os lotes das selecionadas. Tudo passa pela mesma trava: um lote
 * por vez, e uma gravação por vez no círculo de cada linha. As marcas de `decididas.ts` completam: o lote em curso
 * pula a linha que a pessoa decidiu no meio dele.
 *
 * A trava e as marcas são desta tela: quem sai dela para o lote em sequência antes da próxima linha, e a volta diz
 * quantas faltaram (`lotesDeixados`).
 *
 * A tela diz o que fazer com a seleção e com o foco: `aoConcluirLote` roda quando o lote gravou, com as chaves que
 * continuam selecionadas, e `aoContinuar`, quando a faixa da seleção ficou na tela.
 */
export function useDecisoes({
  conciliacao: { estado, substituir, recarregar },
  rodada,
  aoConcluirLote,
  aoContinuar,
}: {
  conciliacao: ReturnType<typeof useConciliacao>;
  rodada: number;
  aoConcluirLote: (semGravar?: string[]) => void;
  aoContinuar: () => void;
}) {
  const router = useRoteador();
  // o resultado do último lote, num role="status" sempre montado
  const [aviso, setAviso] = useState<string | null>(null);
  // a decisão que não gravou, dita acima da tabela
  const [erro, setErro] = useState<string | null>(null);
  // a rota do lote respondeu o 404 genérico (backend antes do #237): o botão some até recarregar a página
  const [loteIndisponivel, setLoteIndisponivel] = useState(false);
  // null sem lote; "" no lote de uma chamada só; nos que andam em sequência, o progresso
  const [andamento, setAndamento] = useState<string | null>(null);
  const trava = useRef({ lote: false, linhas: new Set<string>() });

  const pronta = estado.situacao === "pronta" ? estado : null;
  const conciliacao = pronta?.conciliacao ?? null;
  const real = pronta?.real ?? false;
  // relida do backend (lista de rodadas nova), a tela já mostra o que foi decidido; num lote, as marcas valem até o fim
  const leitura = pronta?.rodadas ?? null;
  useEffect(() => {
    if (!trava.current.lote) decididas.clear();
  }, [leitura]);

  const saiu = useRef(false);
  const andando = useRef<{ de: string; fim: Promise<string | null> } | null>(null);
  // no layout, e não depois da pintura: o endereço já é o da outra tela, e a próxima linha iria com a empresa dela
  useLayoutEffect(() => {
    saiu.current = false;
    return () => {
      saiu.current = true;
      if (andando.current) lotesDeixados.set(andando.current.de, andando.current.fim);
    };
  }, []);
  const destaComparacao = conciliacao && `${conciliacao.id}|${conciliacao.extratoSistemaId}`;
  useEffect(() => {
    const deixado = destaComparacao && lotesDeixados.get(destaComparacao);
    if (!deixado) return;
    let vivo = true;
    void deixado.then((texto) => {
      if (!vivo) return;
      lotesDeixados.delete(destaComparacao);
      if (texto) setAviso(texto);
    });
    return () => {
      vivo = false;
    };
  }, [destaComparacao]);

  function calar() {
    setAviso(null);
    setErro(null);
  }

  /** Troca uma linha na conciliação que estiver na tela quando a resposta chegar. */
  function trocarLinha(chave: string, troca: (linha: LinhaComparacao) => LinhaComparacao) {
    substituir((atual) => {
      if (atual.id !== conciliacao?.id || atual.extratoSistemaId !== conciliacao.extratoSistemaId) return atual;
      return { ...atual, linhas: atual.linhas.map((linha) => (chaveDaLinha(linha) === chave ? troca(linha) : linha)) };
    });
  }

  /**
   * Uma decisão fora do lote: grava, e devolve o motivo de não ter gravado, ou null. Sessão vencida vai ao login;
   * outra rodada no meio (404) ou mês fechado com a tela aberta (409) relê a tela.
   */
  async function gravar<T extends { ok: true } | Falha>(
    linhas: (LinhaComparacao | null | undefined)[],
    acao: () => Promise<T>,
    aoGravar: (resposta: Extract<T, { ok: true }>) => void,
  ): Promise<string | null> {
    // nem o aviso do lote anterior nem a falha de antes são a resposta desta decisão
    calar();
    let resposta: T;
    try {
      resposta = await decidindo(linhas, acao);
    } catch {
      // a Server Action lançou (rede caída, deploy novo no meio) em vez de devolver um Resultado
      return SEM_SERVIDOR;
    }
    if (resposta.ok) {
      aoGravar(resposta as Extract<T, { ok: true }>);
      return null;
    }
    if (resposta.status === 401) router.push("/login");
    if (resposta.status === 404 || resposta.status === 409) recarregar();
    return resposta.erro;
  }

  /** Conferir, justificar, aprovar ou desfazer numa linha, que fica na tela como voltou. */
  async function decidirLinha(linha: LinhaComparacao, tipo: TipoEvento, texto?: string): Promise<string | null> {
    if (!conciliacao) return null;
    const chave = chaveDaLinha(linha);
    return gravar([linha], () => decidir({ conciliacao, real, linha, tipo, texto }), (resposta) => {
      const gravada = resposta.conciliacao.linhas.find((atual) => chaveDaLinha(atual) === chave);
      if (!gravada) return;
      trocarLinha(chave, () => gravada);
      // a tela já mostra a linha como ficou: só o lote que começou antes ainda precisa da marca
      if (!trava.current.lote) decididas.delete(chave);
    });
  }

  /** "Aceitar valor do banco" (#607): grava no par (ou só nesta linha), relê a conciliação e anuncia no status. */
  async function aceitarValor(linha: LinhaComparacao, observacao: string): Promise<string | null> {
    if (!conciliacao) return null;
    const { id, linhas } = conciliacao;
    return gravar(
      [linha, pontasDoAceite(linha, linhas).linhaDoPar],
      () => aceitarValorNoBackend(id, linha, linhas, observacao),
      (resposta) => {
        recarregar();
        setAviso(resposta.aviso);
      },
    );
  }

  /** "Aprovar/Rejeitar as N do lote": todas as do lote que ainda aguardam, mesmo fora da tela; depois relê. */
  async function decidirOLote(linha: LinhaComparacao | null, acao: "aprovar" | "rejeitar", motivo?: string): Promise<string | null> {
    const loteId = linha?.decisao?.loteId;
    if (!conciliacao || !loteId) return null;
    return gravar(
      conciliacao.linhas.filter((outra) => outra.decisao?.loteId === loteId),
      () => (acao === "aprovar" ? aprovarLote(conciliacao.id, loteId) : rejeitarLote(conciliacao.id, loteId, motivo || undefined)),
      (resposta) => {
        recarregar();
        const n = resposta.dados.processadas;
        const verbo = acao === "aprovar" ? ["aprovada", "aprovadas"] : ["rejeitada", "rejeitadas"];
        setAviso(`${n.toLocaleString("pt-BR")} ${n === 1 ? `justificativa ${verbo[0]}` : `justificativas ${verbo[1]}`}.`);
      },
    );
  }

  /**
   * A caixa do eixo. Otimista: marca na hora e volta, com o motivo, se não gravar. `prepararFoco` roda com a linha
   * ainda como estava, e o que ela devolve, logo depois de a marca entrar na tela.
   */
  async function conferir(linha: LinhaComparacao, prepararFoco: (marcada: boolean) => () => void) {
    const chave = chaveDaLinha(linha);
    const { linhas } = trava.current;
    // o segundo clique não manda o contrário por cima
    if (linhas.has(chave)) return;
    linhas.add(chave);
    const marcada = situacaoDaLinha(linha, rodada) === "conferida";
    const otimista: Decisao | null = marcada
      ? null
      : { tipo: "conferida", texto: null, autor: "Você", em: new Date().toISOString(), rodada };
    const focar = prepararFoco(marcada);
    flushSync(() => trocarLinha(chave, (atual) => ({ ...atual, decisao: otimista })));
    focar();

    const recusa = await decidirLinha(linha, marcada ? "conferencia_desfeita" : "conferida");
    linhas.delete(chave);
    if (recusa === null) return;
    trocarLinha(chave, (atual) => ({ ...atual, decisao: linha.decisao }));
    setErro(recusa);
  }

  /** Um lote por vez, e a faixa inteira espera: o Visto passaria por cima da justificativa que ainda está gravando. */
  async function comATrava<T>(acao: () => Promise<T>): Promise<T> {
    trava.current.lote = true;
    setAndamento("");
    calar();
    try {
      if (lotesDeixados.size > 0) await Promise.all(lotesDeixados.values());
      return await acao();
    } finally {
      trava.current.lote = false;
      setAndamento(null);
    }
  }

  /** O Visto e o aceite em lote não têm rota própria: as chamadas individuais andam em sequência. */
  async function emSequencia(
    linhas: LinhaComparacao[],
    rotulo: string,
    texto: (resultado: ResultadoDoLoteSequencial) => string,
    rodar: (andamento: Pick<Parameters<typeof marcarVistoEmLote>[0], "mudou" | "parar" | "onProgresso">) => Promise<ResultadoDoLoteSequencial>,
  ) {
    if (!destaComparacao || trava.current.lote || linhas.length === 0 || linhas.length > LIMITE_DO_LOTE) return;
    const lote = comATrava(() =>
      rodar({
        mudou: (linha) => decididas.has(chaveDaLinha(linha)),
        parar: () => saiu.current,
        onProgresso: (feita, total) => setAndamento(`${rotulo}: ${feita} de ${total}`),
      }),
    );
    andando.current = { de: destaComparacao, fim: lote.then((fim) => (fim.semGravar.length > 0 ? texto(fim) : null)) };
    const resultado = await lote;
    andando.current = null;
    if (!saiu.current) {
      if (resultado.status === 401) router.push("/login");
      if (resultado.feitas > 0) aoConcluirLote(resultado.semGravar);
    }
    if (resultado.feitas > 0 || resultado.puladas > 0 || resultado.status === 404 || resultado.status === 409) recarregar();
    if (saiu.current) return;
    flushSync(() => setAviso(texto(resultado)));
    aoContinuar();
  }

  async function marcarVisto(linhas: LinhaComparacao[]) {
    if (!conciliacao) return;
    await emSequencia(linhas, "Marcando Visto", textoDoVistoEmLote, (passo) => marcarVistoEmLote({ conciliacao, real, linhas, ...passo }));
  }

  async function aceitarValores(linhas: LinhaComparacao[]) {
    if (!conciliacao) return;
    await emSequencia(linhas, "Aceitando o valor do banco", textoDoAceiteEmLote, (passo) =>
      aceitarValorEmLote({ extratoBancoId: conciliacao.id, linhas, todas: conciliacao.linhas, ...passo }),
    );
  }

  /** Aprova ou rejeita as selecionadas que aguardam; deu certo, a seleção some e a tela é lida de novo. */
  async function decidirSelecionadas(chaves: string[], acao: "aprovar" | "rejeitar", motivo?: string): Promise<string | null> {
    if (!conciliacao) return null;
    const resposta = await comATrava(() => decidirLinhas(conciliacao.id, chaves, acao, motivo));
    if (resposta.ok) {
      aoConcluirLote();
      recarregar();
      return null;
    }
    if (resposta.status === 401) router.push("/login");
    if (resposta.status === 409) recarregar();
    return resposta.erro;
  }

  async function justificarSelecionadas(linhas: LinhaComparacao[], texto: string): Promise<string | null> {
    if (!conciliacao) return null;
    const resposta = await comATrava(() => justificarLinhas(conciliacao.id, linhas.map(chaveDaLinha), texto));
    if (resposta.ok) {
      aoConcluirLote();
      recarregar();
      setAviso(textoDoLote(resposta.dados.processadas, resposta.dados.porMotivo));
      return null;
    }
    if ("indisponivel" in resposta) {
      // o formulário some junto com o botão: o texto fica no aviso do lote, uma vez. O foco estava nele (ou já
      // caiu no body, com o campo desligado no envio): vai ao "Limpar seleção", que fica
      flushSync(() => {
        setLoteIndisponivel(true);
        setAviso(resposta.erro);
      });
      aoContinuar();
      return null;
    }
    if (resposta.status === 401) router.push("/login");
    if (resposta.status === 404 || resposta.status === 409) recarregar();
    return resposta.erro;
  }

  return {
    aviso, erro, andamento, loteIndisponivel, avisar: setAviso, mostrarErro: setErro,
    trocarLinha, decidirLinha, aceitarValor, decidirOLote, conferir,
    marcarVisto, aceitarValores, decidirSelecionadas, justificarSelecionadas,
  };
}
