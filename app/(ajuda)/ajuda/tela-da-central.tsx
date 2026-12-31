"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Reveal } from "../../reveal";
import { Texto } from "./blocos";
import { Demonstracao, FiguraDaTela } from "./demonstracao";
import { VideoDaConexao } from "./video-da-conexao";
import { AbasDoPasso } from "./abas-do-passo";
import { BuscaDaCentral } from "./busca";
import type { AbaDoPasso, PaginaDeAjuda } from "./paginas";

/** Uma página na lista e nos vizinhos: só o que o link precisa. */
export type PaginaNoMenu = Pick<PaginaDeAjuda, "id" | "titulo">;

/** Até 420 px de altura e no máximo 1,5× o tamanho no app: uma figura pequena (um botão) não vira um cartaz. */
const larguraDaFigura = ({ largura, altura }: { largura: number; altura: number }) =>
  Math.round(Math.min((420 * largura) / altura, largura * 1.5));

/**
 * A Central de ajuda (#171), feita para ler: as telas à esquerda, o texto no centro e, à direita,
 * "Nesta página" com as funcionalidades da tela, que acompanha a rolagem. Anterior, próxima e o contato no fim.
 * Recebe pronta só a página aberta: não importe o `PAGINAS` aqui, que leva o texto da Central inteira ao navegador.
 */
export function TelaDaCentral({
  pagina,
  destaques,
  telas,
  endereco,
  contato,
}: {
  pagina: PaginaDeAjuda;
  destaques: PaginaNoMenu[];
  telas: PaginaNoMenu[];
  endereco: string | null;
  /** O link do e-mail de suporte, para o fim da página e a busca sem resultado. */
  contato: ReactNode;
}) {
  // -1 nas páginas em destaque, que não têm anterior nem próxima
  const indice = telas.findIndex((tela) => tela.id === pagina.id);
  const anterior = indice > 0 ? telas[indice - 1] : undefined;
  const proxima = indice >= 0 ? telas[indice + 1] : undefined;
  // a IA escolhida no passo a passo; o vídeo da página a segue
  const [aba, setAba] = useState<AbaDoPasso["id"]>("chatgpt");
  const [ampliada, setAmpliada] = useState<{ alt: string; conteudo: ReactNode } | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);

  // o foco vai ao título ou, vindo de um link com âncora (a busca, o painel "Ajuda desta tela"), à seção, até onde o
  // Next já rola. O endereço com a âncora só muda depois da montagem. Quem já está na busca não perde o campo.
  useEffect(() => {
    const quadro = requestAnimationFrame(() => {
      if (document.activeElement?.closest(".ajd-busca")) return;
      const alvo = location.hash ? document.getElementById(location.hash.slice(1)) : titulo.current;
      alvo?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(quadro);
  }, [pagina.id]);

  return (
    <div className="ajd-central">
      <nav className="ajd-telas" aria-label="Telas do Ledgr">
        <p className="ajd-rotulo">Central de ajuda</p>
        <BuscaDaCentral contato={contato} />
        {destaques.length > 0 && (
          <>
            <p className="ajd-grupo">Destaque</p>
            <ListaDeTelas paginas={destaques} atual={pagina.id} />
            <p className="ajd-grupo">Telas</p>
          </>
        )}
        <ListaDeTelas paginas={telas} atual={pagina.id} />
      </nav>

      {/* a key reinicia a entrada do artigo a cada tela; o menu e "Nesta página" ficam parados */}
      <article
        key={pagina.id}
        className="ajd-artigo"
        aria-labelledby="ajd-titulo"
      >
        <p className="ajd-onde">{pagina.onde}</p>
        <h1 id="ajd-titulo" className="ajd-titulo" ref={titulo} tabIndex={-1}>
          {pagina.titulo}
        </h1>
        <p className="ajd-serve">{pagina.serve}</p>

        {pagina.video ? (
          <div className="ajd-video">
            <VideoDaConexao ia={aba} endereco={endereco} />
          </div>
        ) : (
        <div className="ajd-video">
          {pagina.demonstracao ? (
            <Demonstracao src={pagina.demonstracao} titulo={pagina.titulo} capa={pagina.capa} />
          ) : (
            <button
              type="button"
              className="ajd-video-capa"
              aria-label={`Ver a tela ${pagina.titulo} maior`}
              onClick={() =>
                setAmpliada({
                  alt: `A tela ${pagina.titulo}`,
                  conteudo: (
                    <Image
                      src={pagina.capa.src}
                      width={pagina.capa.largura}
                      height={pagina.capa.altura}
                      alt={`A tela ${pagina.titulo}`}
                      sizes="96vw"
                    />
                  ),
                })
              }
            >
              <Image
                src={pagina.capa.src}
                width={pagina.capa.largura}
                height={pagina.capa.altura}
                alt={`A tela ${pagina.titulo} do Ledgr, com dados de exemplo`}
                sizes="(max-width: 820px) 100vw, 680px"
                preload
              />
              <span className="ajd-video-selo">
                <i aria-hidden="true">▶</i>
                Vídeo desta tela em breve
              </span>
            </button>
          )}
          <ol className="ajd-capitulos" aria-label="Capítulos do vídeo">
            {pagina.funcoes.map((funcao, i) => (
              <li key={funcao.id}>
                <span>{i + 1}</span>
                {funcao.titulo}
              </li>
            ))}
          </ol>
        </div>
        )}

        {pagina.funcoes.map((funcao) => (
          <Reveal key={funcao.id}>
            <section
              id={funcao.id}
              className="ajd-funcao"
              tabIndex={-1}
              aria-labelledby={`ajd-${funcao.id}`}
            >
              <h2 id={`ajd-${funcao.id}`}>{funcao.titulo}</h2>
              <p>
                <Texto>{funcao.faz}</Texto>
              </p>
              {funcao.figura && (
                <button
                  type="button"
                  className="ajd-figura"
                  // a largura sai da proporção: o espaço fica reservado antes do arquivo chegar, e a rolagem
                  // até uma âncora não para no meio do caminho
                  style={{ width: `min(100%, ${larguraDaFigura(funcao.figura)}px)` }}
                  aria-label={`Ampliar a imagem de ${funcao.titulo}`}
                  onClick={() =>
                    setAmpliada({
                      alt: funcao.titulo,
                      conteudo: (
                        // grande, até 1,5× o app, sem passar da janela
                        <div
                          className="ajd-ampliada-figura"
                          style={{
                            width: `min(96vw, ${Math.round(funcao.figura!.largura * 1.5)}px, calc((94vh - 50px) * ${funcao.figura!.largura / funcao.figura!.altura}))`,
                          }}
                        >
                          <FiguraDaTela
                            src={`/ajuda/${pagina.id}--figuras.json`}
                            id={funcao.id}
                            {...funcao.figura!}
                            rotulo={funcao.titulo}
                          />
                        </div>
                      ),
                    })
                  }
                >
                  <FiguraDaTela
                    src={`/ajuda/${pagina.id}--figuras.json`}
                    id={funcao.id}
                    {...funcao.figura}
                    rotulo={`${funcao.titulo}, na tela ${pagina.titulo}`}
                  />
                </button>
              )}
              {funcao.grupos && (
                <div className="ajd-colunas ajd-grupos">
                  {funcao.grupos.map((grupo) => (
                    <div key={grupo.titulo}>
                      <strong>{grupo.titulo}</strong>
                      <ul>
                        {grupo.frases.map((frase) => (
                          <li key={frase}>
                            <span>{frase}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
              {funcao.itens && (
                <div className="ajd-colunas">
                  {funcao.itens.map((item) => (
                    <div key={item.titulo}>
                      <strong>{item.titulo}</strong>
                      <span>
                        <Texto>{item.texto}</Texto>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {funcao.abas && <AbasDoPasso abas={funcao.abas} endereco={endereco} aba={aba} onAba={setAba} />}
              {funcao.passos && funcao.sanfona && (
                <div className="ajd-sanfona">
                  {funcao.passos.map((passo) => {
                    const corte = passo.indexOf(": ");
                    return (
                      <details key={passo}>
                        <summary>
                          <Texto>{passo.slice(0, corte)}</Texto>
                        </summary>
                        <p>
                          <Texto>{passo.charAt(corte + 2).toUpperCase() + passo.slice(corte + 3)}</Texto>
                        </p>
                      </details>
                    );
                  })}
                </div>
              )}
              {funcao.passos && !funcao.sanfona && (
                <>
                  <p className="ajd-como">Como fazer</p>
                  <ol className="ajd-passos">
                    {funcao.passos.map((passo) => (
                      <li key={passo}>
                        <span>
                          <Texto>{passo}</Texto>
                        </span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
              {funcao.nota && (
                <p className="ajd-nota">
                  <Texto>{funcao.nota}</Texto>
                </p>
              )}
              {funcao.link && (
                <p>
                  <Link href={funcao.link.href} className="link-animado">
                    {funcao.link.rotulo} →
                  </Link>
                </p>
              )}
            </section>
          </Reveal>
        ))}

        <nav className="ajd-vizinhas" aria-label="Outras telas">
          {anterior && (
            <Link href={`/ajuda/${anterior.id}`} className="ajd-vizinha">
              <small>← Anterior</small>
              <strong>{anterior.titulo}</strong>
            </Link>
          )}
          {proxima && (
            <Link
              href={`/ajuda/${proxima.id}`}
              className="ajd-vizinha ajd-vizinha-proxima"
            >
              <small>Próxima →</small>
              <strong>{proxima.titulo}</strong>
            </Link>
          )}
        </nav>
        <p className="ajd-contato">
          Não achou o que procurava? Escreva para {contato}.
        </p>
      </article>

      <IndiceDaPagina key={`indice-${pagina.id}`} pagina={pagina} />

      {ampliada && (
        <Ampliada alt={ampliada.alt} onFechar={() => setAmpliada(null)}>
          {ampliada.conteudo}
        </Ampliada>
      )}
    </div>
  );
}

// A rolagem muda só o índice, sem renderizar novamente o artigo e as réplicas.
function IndiceDaPagina({ pagina }: { pagina: PaginaDeAjuda }) {
  const [atual, setAtual] = useState(pagina.funcoes[0]?.id);
  const listaDoIndice = useRef<HTMLOListElement>(null);
  const marca = useRef<HTMLSpanElement>(null);

  // "Nesta página" marca a seção que está no alto da janela
  useEffect(() => {
    if (typeof IntersectionObserver !== "function") return;
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (entrada.isIntersecting) setAtual(entrada.target.id);
        }
      },
      { rootMargin: "0px 0px -70% 0px" },
    );
    for (const funcao of pagina.funcoes) {
      const secao = document.getElementById(funcao.id);
      if (secao) observador.observe(secao);
    }
    return () => observador.disconnect();
  }, [pagina]);

  // o traço dourado de "Nesta página" desliza até a seção atual (a transição é do CSS)
  useEffect(() => {
    const link = listaDoIndice.current?.querySelector<HTMLElement>("[aria-current]");
    if (!link || !marca.current) return;
    marca.current.style.transform = `translateY(${link.offsetTop}px)`;
    marca.current.style.height = `${link.offsetHeight}px`;
  }, [atual, pagina.id]);

  return (
    <aside className="ajd-indice" aria-label="Nesta página">
      <p className="ajd-rotulo">Nesta página</p>
      <span className="ajd-indice-marca" ref={marca} aria-hidden="true" />
      <ol ref={listaDoIndice}>
        {pagina.funcoes.map((funcao) => (
          <li key={funcao.id}>
            <a
              href={`#${funcao.id}`}
              aria-current={funcao.id === atual ? "location" : undefined}
              onClick={() => setAtual(funcao.id)}
            >
              {funcao.titulo}
            </a>
          </li>
        ))}
      </ol>
    </aside>
  );
}

function ListaDeTelas({ paginas, atual }: { paginas: PaginaNoMenu[]; atual: string }) {
  return (
    <ol>
      {paginas.map((item) => (
        <li key={item.id}>
          <Link prefetch={false} href={`/ajuda/${item.id}`} className="ajd-tela" aria-current={item.id === atual ? "page" : undefined}>
            {item.titulo}
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** A imagem (ou a figura) grande, numa janela que fecha com Esc, no botão ou clicando fora. */
function Ampliada({
  alt,
  onFechar,
  children,
}: {
  alt: string;
  onFechar: () => void;
  children: ReactNode;
}) {
  const janela = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogo = janela.current;
    if (dialogo && !dialogo.open) dialogo.showModal?.();
  }, []);
  return (
    <dialog
      ref={janela}
      className="ajd-ampliada"
      aria-label={alt}
      onClose={onFechar}
      onClick={(evento) => {
        if (evento.target === evento.currentTarget) onFechar();
      }}
    >
      <button type="button" className="btn btn-secondary" onClick={onFechar}>
        Fechar
      </button>
      {children}
    </dialog>
  );
}
