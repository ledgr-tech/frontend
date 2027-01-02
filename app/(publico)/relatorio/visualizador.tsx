"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { TelaDeAviso } from "@/app/tela-de-aviso";
import { tituloDoRelatorio } from "../../(app)/e/[empresa]/fechamentos/fechamento";
import { Folha } from "../../(app)/e/[empresa]/fechamentos/folha";
import { Imprimir } from "../../(app)/e/[empresa]/fechamentos/[competencia]/relatorio/imprimir";
import { formatarDataBrasilia } from "../../(app)/e/[empresa]/dashboard/resumo";
import { consultarRelatorioPublico, type ResultadoRelatorioPublico } from "./acoes";

// a tela de quem abriu um link que não serve (#388): a mesma do 404, com mascote, título e saída
const AVISOS = {
  // o F5 num link válido: o token já saiu da barra, e a página não sabe se o link expirou
  sem_token: {
    titulo: "Abra de novo o link que você recebeu.",
    texto: "Por segurança, o endereço desta página não guarda o código do relatório. O link está na mensagem de quem o enviou; se ele não abrir, peça um novo.",
    mascote: "lupa",
  },
  invalido: {
    titulo: "Este link não abre mais.",
    texto: "Ele expirou ou foi revogado. Peça um novo a quem enviou o relatório.",
    mascote: "lupa",
  },
  muitas_tentativas: {
    titulo: "Muitas tentativas seguidas.",
    texto: "Espere um minuto e tente de novo.",
    mascote: "neutro",
  },
  falha: {
    titulo: "Não foi possível abrir o relatório agora.",
    texto: "Tente de novo em instantes.",
    mascote: "tomadas",
  },
} as const;

type Resultado = ResultadoRelatorioPublico | { ok: false; motivo: "sem_token" };

/**
 * A página do link público do relatório (#229): `/relatorio#<token>`. O token vem no fragmento, que o
 * navegador não manda ao servidor: a página lê uma vez, tira da barra de endereço e consulta. É a mesma
 * folha do PDF, sem o menu do app.
 */
export function Visualizador() {
  const [resultado, setResultado] = useState<Resultado | null>(null);
  // "Tentar de novo" consulta outra vez com o token guardado: ele já saiu da barra, recarregar o perderia
  const [tentativa, setTentativa] = useState(0);

  // guardado na memória: o StrictMode roda o efeito duas vezes, e na segunda o fragmento já saiu da barra
  const guardado = useRef<string | null>(null);

  useEffect(() => {
    guardado.current ??= window.location.hash.slice(1);
    const token = guardado.current;
    history.replaceState(null, "", window.location.pathname);
    let vivo = true;
    // Uma segunda URL na mesma aba pode trocar só o fragmento, sem remontar a página.
    function trocarLink() {
      if (!window.location.hash) return;
      vivo = false;
      guardado.current = window.location.hash.slice(1);
      history.replaceState(null, "", window.location.pathname);
      setResultado(null);
      setTentativa((t) => t + 1);
    }
    window.addEventListener("hashchange", trocarLink);

    // O primeiro efeito descartado pelo StrictMode não deve gastar uma consulta pública.
    queueMicrotask(async () => {
      if (!vivo) return;
      try {
        const resposta: Resultado = token
          ? await consultarRelatorioPublico(token)
          : { ok: false, motivo: "sem_token" };
        if (vivo) setResultado(resposta);
      } catch {
        if (vivo) setResultado({ ok: false, motivo: "falha" });
      }
    });
    return () => {
      vivo = false;
      window.removeEventListener("hashchange", trocarLink);
    };
  }, [tentativa]);

  // o nome da aba, que o navegador dá ao PDF (#714); o React o leva ao <head> de onde ele estiver
  const titulo = (
    <title>
      {resultado?.ok
        ? `${tituloDoRelatorio(resultado.relatorio.competencia)} · ${resultado.relatorio.empresa}`
        : "Relatório do fechamento · Ledgr"}
    </title>
  );

  if (!resultado) {
    return (
      <p className="rel-pagina" aria-busy="true">
        {titulo}
        Abrindo o relatório…
      </p>
    );
  }
  if (!resultado.ok) {
    const aviso = AVISOS[resultado.motivo];
    // tentar outra vez não muda nada: o link não vale, ou não há token para consultar
    const semNovaTentativa = resultado.motivo === "invalido" || resultado.motivo === "sem_token";
    return (
      <main className="aviso-pagina">
        {titulo}
        {/* o alerta fica dentro do main, que segue sendo o marco da página */}
        <div role="alert">
          <TelaDeAviso titulo={aviso.titulo} texto={aviso.texto} mascote={aviso.mascote}>
            {!semNovaTentativa && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setResultado(null);
                  setTentativa((t) => t + 1);
                }}
              >
                Tentar de novo
              </button>
            )}
            <Link prefetch={false} href="/" className={semNovaTentativa ? "btn btn-primary" : "btn btn-secondary"}>
              Conhecer o Ledgr
            </Link>
          </TelaDeAviso>
        </div>
      </main>
    );
  }
  return (
    <div className="rel-pagina">
      {titulo}
      <div className="rel-barra">
        <span>{`Link válido até ${formatarDataBrasilia(resultado.expiraEm)}`}</span>
        <Imprimir automatico={false} />
      </div>
      <Folha relatorio={resultado.relatorio} />
    </div>
  );
}
