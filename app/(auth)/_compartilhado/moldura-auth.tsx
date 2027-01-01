"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";

/** Moldura das telas de acesso (login, cadastro): topo com a marca, conteúdo centralizado e rodapé. */
export function MolduraAuth({
  rotulo,
  children,
  larguraConteudo = 424,
  linhaDireitaNaBorda = false,
  depois,
}: {
  rotulo: string;
  children: ReactNode;
  /** largura do bloco central (formulário, ou formulário + mascote): as linhas laterais ficam por fora dele */
  larguraConteudo?: number;
  /** leva a linha da direita para perto da borda da tela, deixando a lateral direita livre */
  linhaDireitaNaBorda?: boolean;
  /** o que vem depois do rodapé, fora do <main>: a janela de recuperar a senha do login */
  depois?: ReactNode;
}) {
  const principal = useRef<HTMLElement>(null);
  const tituloAntes = useRef<string | null>(null);
  // A etapa nova troca a tela inteira, e o botão usado some: o foco, que caiu no body, vai ao título dela, e o leitor de
  // tela o lê (WCAG 2.4.3 e 4.1.3). O primeiro título é o da página que abriu, e quem já tem o foco num campo fica nele.
  // Os que se digitam (`data-digitando`) ficam de fora: a saudação do login não é etapa, e o cadastro leva o foco sozinho
  useEffect(() => {
    const titulo = principal.current?.querySelector<HTMLElement>("h1:not([data-digitando])");
    const texto = titulo?.textContent;
    if (!titulo || !texto) return;
    const trocou = tituloAntes.current !== null && tituloAntes.current !== texto;
    tituloAntes.current = texto;
    if (!trocou || (document.activeElement && document.activeElement !== document.body)) return;
    titulo.tabIndex = -1;
    titulo.focus();
  }, [children]);
  const folgaLinhas = larguraConteudo / 2 + 48;
  const posicaoLinhaDireita = linhaDireitaNaBorda
    ? `max(calc(50% + ${folgaLinhas}px), calc(100% - 64px))`
    : `max(75%, calc(50% + ${folgaLinhas}px))`;
  return (
    <div className="auth-moldura">
      {/* linhas verticais sutis da landing, só nas laterais e desencontradas: sempre por fora do bloco
          central e, no celular, empurradas para fora da tela para não cruzar os campos */}
      <div aria-hidden="true" className="auth-linha" style={{ top: "50%", left: `min(25%, calc(50% - ${folgaLinhas}px))` }} />
      <div aria-hidden="true" className="auth-linha" style={{ bottom: "50%", left: posicaoLinhaDireita }} />

      <header className="auth-topo">
        <div className="auth-marca">
          <Image
            src="/mascotes/logo-barras.png"
            alt="Ledgr"
            width={1237}
            height={998}
            sizes="30px"
            loading="eager"
            className="auth-marca-logo"
          />
          <span className="auth-marca-nome">Ledgr</span>
          <span className="moldura-rotulo">{rotulo}</span>
        </div>
        <Link href="/" className="login-voltar">
          ← Voltar ao site
        </Link>
      </header>

      {/* o <main> da página: sem ele, leitor de tela não tem como pular direto para o formulário */}
      <main ref={principal} className="auth-principal">{children}</main>

      <footer className="auth-rodape">
        {/* em outra aba: o que já foi digitado no formulário não se perde */}
        <a href="/termos" target="_blank" rel="noopener" className="login-link">
          Termos de uso
        </a>
        <span aria-hidden="true">·</span>
        <a href="/privacidade" target="_blank" rel="noopener" className="login-link">
          Política de privacidade
        </a>
      </footer>
      {depois}
    </div>
  );
}
