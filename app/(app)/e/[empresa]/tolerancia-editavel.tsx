"use client";

import { useId, useState } from "react";
import { avisarToleranciaSalva } from "@/lib/eventos";
import { useRoteador } from "@/lib/roteador";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { salvarToleranciaDias, type RegrasDaEmpresa, type Resultado } from "./conciliacoes/acoes";
import { AvisoDeContaInativa, useContaInativa } from "./conta";

/**
 * A confirmação ao salvar repete o valor nos dois sentidos ("1 dia" sozinho soa como só para frente) e cabe
 * numa linha: que vale a partir da próxima conciliação já está escrito ao lado.
 */
function toleranciaSalva(dias: number): string {
  return `Tolerância salva: ${dias === 0 ? "mesmo dia" : `±${dias} ${dias === 1 ? "dia" : "dias"}`}`;
}

/**
 * A tolerância de data, de 0 ao máximo que o backend diz, com − e +. Salvar é por botão, que só
 * aparece com alguma mudança; "Descartar" volta ao valor salvo. Enquanto ela nunca foi salva, "Usar
 * N dias" confirma o padrão: é o que marca o passo da tolerância nos primeiros passos. Salvar relê a
 * tela (`refresh`), e a Visão geral atrás da janela vê o passo marcado.
 */
export function ToleranciaEditavel({
  regras,
  onSalvas,
}: {
  regras: RegrasDaEmpresa;
  onSalvas: (regras: RegrasDaEmpresa) => void;
}) {
  const [texto, setTexto] = useState(String(regras.toleranciaDias));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvas, setSalvas] = useState(false);
  const maximo = regras.toleranciaDiasMaximo;
  const dias = texto.trim() === "" ? Number.NaN : Number(texto);
  const valido = Number.isInteger(dias) && dias >= 0 && dias <= maximo;
  const mudou = texto !== String(regras.toleranciaDias);
  const confirmarPadrao = !mudou && !salvas && regras.atualizadoEm === null;
  const foraDoLimite = !valido && texto.trim() !== "";
  const idAviso = useId();
  const limite = `Escolha de 0 a ${maximo} dias.`;
  const roteador = useRoteador();
  const inativa = useContaInativa();

  function mudar(proximo: string) {
    setTexto(proximo);
    setErro(null);
    setSalvas(false);
  }

  async function salvar() {
    setSalvando(true);
    setErro(null);
    let resposta: Resultado<RegrasDaEmpresa>;
    try {
      resposta = await salvarToleranciaDias(dias);
    } catch {
      // a Server Action lançou (rede caída, deploy novo no meio) em vez de devolver um Resultado
      resposta = { ok: false, status: 0, erro: SEM_SERVIDOR };
    }
    setSalvando(false);
    if (resposta.ok) {
      onSalvas(resposta.dados);
      setTexto(String(resposta.dados.toleranciaDias));
      setSalvas(true);
      // a Nova conciliação, atrás da janela, mostra a tolerância e não é relida pelo refresh
      avisarToleranciaSalva(resposta.dados.toleranciaDias);
      roteador.refresh();
      return;
    }
    // o 422 é o valor fora do limite do backend: diz o limite, não "confira os campos"
    setErro(resposta.status === 422 ? limite : resposta.erro);
  }

  return (
    <div className="cfg-acao cfg-acao-numero">
      <div className="cfg-numero">
        <button
          type="button"
          className="cfg-numero-botao"
          aria-label="Um dia a menos"
          disabled={salvando || inativa || !valido || dias <= 0}
          onClick={() => mudar(String(dias - 1))}
        >
          −
        </button>
        <span className="cfg-numero-unidade" aria-hidden="true">
          ±
        </span>
        <input
          type="number"
          className="input cfg-numero-campo"
          aria-label="Tolerância de data, em dias para mais ou para menos"
          min={0}
          max={maximo}
          step={1}
          inputMode="numeric"
          value={texto}
          disabled={salvando || inativa}
          aria-invalid={foraDoLimite || undefined}
          aria-describedby={foraDoLimite || erro ? idAviso : undefined}
          onChange={(evento) => mudar(evento.target.value)}
        />
        <span className="cfg-numero-unidade">{dias === 1 ? "dia" : "dias"}</span>
        <button
          type="button"
          className="cfg-numero-botao"
          aria-label="Um dia a mais"
          disabled={salvando || inativa || !valido || dias >= maximo}
          onClick={() => mudar(String(dias + 1))}
        >
          +
        </button>
      </div>
      {/* numa linha embaixo: ao lado, eles empurrariam o − e o + para a esquerda no primeiro clique,
          e o segundo cairia fora do botão */}
      {mudou && (
        <div className="cfg-numero-botoes">
          <button type="button" className="btn btn-primary" disabled={salvando || inativa || !valido} onClick={() => void salvar()}>
            Salvar
          </button>
          <button type="button" className="btn btn-ghost" disabled={salvando} onClick={() => mudar(String(regras.toleranciaDias))}>
            Descartar
          </button>
        </div>
      )}
      {confirmarPadrao && (
        <div className="cfg-numero-botoes">
          <button type="button" className="btn btn-primary" disabled={salvando || inativa} onClick={() => void salvar()}>
            {`Usar ${dias} ${dias === 1 ? "dia" : "dias"}`}
          </button>
        </div>
      )}
      <AvisoDeContaInativa />
      {(foraDoLimite || erro) && (
        <p id={idAviso} role="alert" className="cfg-numero-aviso">
          {foraDoLimite ? limite : erro}
        </p>
      )}
      {salvas && (
        <p role="status" className="cfg-feito cfg-numero-aviso">
          {toleranciaSalva(regras.toleranciaDias)}
        </p>
      )}
    </div>
  );
}
