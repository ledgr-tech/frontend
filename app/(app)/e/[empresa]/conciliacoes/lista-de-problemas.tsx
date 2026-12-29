"use client";

import { useId, useState } from "react";
import { Check, ChevronDown, Copy } from "lucide-react";
import { MensagemErro } from "../../../../(auth)/_compartilhado/mensagem-erro";
import { formatarInteiro } from "../dashboard/resumo";
import { useAvisoDeRolagem } from "./aviso-de-rolagem";

/** É o que o backend guarda por arquivo. shortcut: só o mapeamento passa disso, e aí a tela conta o resto e a cópia leva todas. */
const NA_TELA = 1000;

/** As linhas que o Ledgr não leu, todas, numa caixa que rola, e o botão que copia a lista para corrigir no arquivo. */
export function ListaDeProblemas({ origem, linhas }: {
  origem: "banco" | "sistema";
  linhas: { linha: number | string; motivo: string }[];
}) {
  const erroAoCopiar = useId();
  // o texto que foi copiado: a lista que muda depois (outra coluna apontada) volta a oferecer a cópia
  const [copiado, setCopiado] = useState("");
  const [falhou, setFalhou] = useState(false);
  const { caixa, conteudo, medir, descer, acima, abaixo } = useAvisoDeRolagem();
  const lista = linhas.map(texto).join("\n");
  const resto = linhas.length - NA_TELA;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(lista);
      setCopiado(lista);
      setFalhou(false);
    } catch {
      setFalhou(true);
    }
  }

  return (
    <div className="lista-de-problemas">
      <div className="lista-de-problemas-caixa">
        <div
          ref={caixa}
          tabIndex={acima || abaixo ? 0 : undefined}
          role="region"
          aria-label={`Linhas não lidas do extrato do ${origem}`}
          className="lista-de-problemas-rolagem"
          onScroll={medir}
          data-acima={acima || undefined}
          data-abaixo={abaixo || undefined}
        >
          <div ref={conteudo}>
            <ul className="importacao-problemas">
              {linhas.slice(0, NA_TELA).map((linha, indice) => (
                <li key={`${linha.linha}-${indice}`}>{texto(linha)}</li>
              ))}
              {resto > 0 && <li>{`e mais ${formatarInteiro(resto)}, que a cópia leva.`}</li>}
            </ul>
          </div>
        </div>
        {/* atalho do ponteiro: o teclado e o leitor de tela já rolam a caixa */}
        <button
          type="button"
          className="comp-mais"
          aria-hidden="true"
          tabIndex={-1}
          data-visivel={abaixo || undefined}
          onMouseDown={(evento) => evento.preventDefault()}
          onClick={descer}
        >
          Mais abaixo <ChevronDown size={14} aria-hidden="true" />
        </button>
      </div>
      {linhas.length > 1 && (
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void copiar()}
          aria-describedby={falhou ? erroAoCopiar : undefined}
        >
          {copiado === lista ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {copiado === lista ? <span className="rotulo-troca">Lista copiada</span> : "Copiar lista"}
          <span className="sr-only">{` do extrato do ${origem}`}</span>
        </button>
      )}
      {falhou && <MensagemErro id={erroAoCopiar}>Não foi possível copiar. Selecione a lista e copie à mão.</MensagemErro>}
    </div>
  );
}

const texto = ({ linha, motivo }: { linha: number | string; motivo: string }) => `Linha ${linha}: ${motivo}`;
