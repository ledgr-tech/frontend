"use client";

import { useEffect, useRef, useState } from "react";
import { useRoteador } from "@/lib/roteador";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { situacaoDoExtrato, type ArquivoExtrato, type Resultado, type SituacaoExtrato } from "../conciliacoes/acoes";
import { formatarInteiro } from "../dashboard/resumo";
import { Barra } from "../esqueleto";

type Leitura = Resultado<SituacaoExtrato>;
export type LeitorDeMotivos = (arquivo: ArquivoExtrato, aberto: () => boolean) => Promise<Leitura | null>;

/**
 * Quem lê os motivos de um arquivo, e só quando o painel dele abre. Um por galeria, e some com ela: trocar
 * de empresa ou sair da conta começa outro. O que já veio fica preso ao próprio objeto da lista, então a
 * lista relida (`router.refresh`) também relê os motivos. Uma falha não fica guardada.
 *
 * Uma leitura por vez, como o Next já faz com as Server Actions, mas sem a fila dele: quem clicou em dez
 * arquivos espera só a leitura em curso, e a de um painel que já fechou nem sai (null).
 */
export function criarLeitorDeMotivos(): LeitorDeMotivos {
  const lidos = new WeakMap<ArquivoExtrato, Promise<Leitura>>();
  let vez: Promise<unknown> = Promise.resolve();

  return (arquivo, aberto) => {
    const guardada = lidos.get(arquivo);
    if (guardada) return guardada;
    const minha = vez.then(() => {
      if (!aberto()) return null;
      const leitura = situacaoDoExtrato(arquivo.id).catch((): Leitura => ({ ok: false, status: 0, erro: SEM_SERVIDOR }));
      lidos.set(arquivo, leitura);
      void leitura.then((resposta) => {
        if (!resposta.ok) lidos.delete(arquivo);
      });
      return leitura;
    });
    vez = minha;
    return minha;
  };
}

/** Acima disto a lista abre cortada, com o botão que mostra o resto: um CSV pode vir inteiro sem leitura. */
const LISTADAS = 50;

/** As linhas que o parser não leu: a contagem, que veio com a lista, e o motivo de cada uma, lido ao abrir. */
export function LinhasNaoLidas({ arquivo, ler }: { arquivo: ArquivoExtrato; ler: LeitorDeMotivos }) {
  const { naoLidas } = arquivo;
  const router = useRoteador();
  const titulo = useRef<HTMLHeadingElement>(null);
  const [tentativa, setTentativa] = useState(0);
  const [todas, setTodas] = useState(false);
  const [lido, setLido] = useState<{ de: ArquivoExtrato; resposta: Leitura } | null>(null);
  // a resposta de outro arquivo (ou da lista de antes) não aparece neste
  const resposta = lido?.de === arquivo ? lido.resposta : null;

  useEffect(() => {
    let aberto = true;
    void ler(arquivo, () => aberto).then((nova) => {
      if (!aberto || !nova) return;
      if (!nova.ok && nova.status === 401) router.push("/login");
      else setLido({ de: arquivo, resposta: nova });
    });
    return () => {
      aberto = false;
    };
  }, [arquivo, ler, router, tentativa]);

  // o botão apertado some: o foco vai ao título do bloco, sem tirar a tela do lugar
  const focarTitulo = () => titulo.current?.focus({ preventScroll: true });

  const erros = resposta?.ok ? resposta.dados.erros : [];
  const visiveis = todas ? erros : erros.slice(0, LISTADAS);

  return (
    <div className="extrato-nao-lidas" aria-busy={resposta === null || undefined}>
      <h4 ref={titulo} tabIndex={-1}>
        {/* recusado inteiro, o backend grava um erro só: não é uma linha que faltou ler */}
        {arquivo.situacao === "erro" && naoLidas === 1
          ? "Motivo da recusa"
          : `${formatarInteiro(naoLidas)} ${naoLidas === 1 ? "linha não lida" : "linhas não lidas"}`}
      </h4>
      {resposta === null && (
        <>
          <span className="sr-only" role="status">
            Carregando os motivos…
          </span>
          {/* uma barra por linha que vem: os botões abaixo não mudam de lugar quando os motivos chegam */}
          <ul aria-hidden="true">
            {Array.from({ length: Math.min(naoLidas, LISTADAS) }, (_, i) => (
              <li key={i}>
                <Barra largura={`${88 - ((i * 17) % 40)}%`} style={{ margin: "4px 0" }} />
              </li>
            ))}
          </ul>
        </>
      )}
      {resposta?.ok === false && (
        <p role="status" className="vg-nota">
          {/* o 403 diz o porquê (a conta inativa, o acesso que venceu); o resto é a mesma notícia */}
          {resposta.status === 403 ? resposta.erro : "Não deu para carregar os motivos."}{" "}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              focarTitulo();
              setLido(null);
              setTentativa((n) => n + 1);
            }}
          >
            Tentar de novo
          </button>
        </p>
      )}
      {visiveis.length > 0 && (
        <ul>
          {visiveis.map((erro, indice) => (
            <li key={`${erro.identificador}-${indice}`}>
              <span className="extrato-nao-lida-onde">{erro.identificador}</span>
              <span>{erro.motivo}</span>
            </li>
          ))}
        </ul>
      )}
      {visiveis.length < erros.length && (
        <button
          type="button"
          className="btn btn-secondary"
          style={{ marginTop: 12 }}
          onClick={() => {
            focarTitulo();
            setTodas(true);
          }}
        >
          {`Mostrar todas as ${formatarInteiro(erros.length)} linhas`}
        </button>
      )}
    </div>
  );
}
