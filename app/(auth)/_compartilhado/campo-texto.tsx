"use client";

import { useEffect, useEffectEvent, useState, type ReactNode, type Ref } from "react";
import { MensagemErro } from "./mensagem-erro";
import { OlhoMascote } from "./olho-mascote";

type PropsCampoTexto = {
  id: string;
  rotulo: string;
  valor: string;
  onValor: (valor: string) => void;
  tipo?: "text" | "email" | "password";
  /** exemplo de preenchimento: só aparece com o campo em foco, quando o rótulo já subiu para a borda */
  exemplo?: string;
  /** botão com o olho do mascote para mostrar ou ocultar a senha */
  alternarSenha?: boolean;
  /** avisa quando a senha passa a ficar à mostra, ou deixa de ficar */
  aoAlternarSenha?: (visivel: boolean) => void;
  autoComplete?: string;
  inputMode?: "text" | "numeric" | "email";
  autoCapitalize?: string;
  maxLength?: number;
  disabled?: boolean;
  erro?: string;
  /** alterna entre "a" e "b" a cada erro novo para o CSS repetir o tremor */
  tremor?: "a" | "b";
  /** id do texto de apoio (children) que descreve o campo enquanto não há erro */
  ajudaId?: string;
  ref?: Ref<HTMLInputElement>;
  /** texto de apoio abaixo do campo; dá lugar à mensagem de erro quando ela existe */
  children?: ReactNode;
};

/** Campo das telas de acesso com rótulo flutuante: o nome começa dentro do campo e sobe para a borda ao focar ou preencher. */
export function CampoTexto({
  id,
  rotulo,
  valor,
  onValor,
  tipo = "text",
  exemplo,
  alternarSenha = false,
  aoAlternarSenha,
  autoComplete,
  inputMode,
  autoCapitalize,
  maxLength,
  disabled,
  erro,
  tremor,
  ajudaId,
  ref,
  children,
}: PropsCampoTexto) {
  const [verSenha, setVerSenha] = useState(false);
  const comOlho = tipo === "password" && alternarSenha;
  const erroId = `${id}-erro`;

  // O que a pessoa digitou, ou o gerenciador de senhas preencheu, antes da hidratação está no campo e não no
  // estado. Sem isto o texto some no render seguinte e o envio diz que o campo está vazio.
  const guardarPreenchido = useEffectEvent(() => {
    const preenchido = (document.getElementById(id) as HTMLInputElement | null)?.value;
    if (preenchido && !valor) onValor(preenchido);
  });
  useEffect(() => guardarPreenchido(), []);

  return (
    <div className="field">
      {/* quem treme é o bloco inteiro (input, rótulo e olho); com foco nele, o olho do mascote se projeta à frente */}
      <div className={comOlho ? "campo-flutuante login-senha-campo" : "campo-flutuante"} data-tremor={tremor}>
        <input
          ref={ref}
          id={id}
          className="input"
          type={comOlho && verSenha ? "text" : tipo}
          autoComplete={autoComplete}
          inputMode={inputMode}
          autoCapitalize={autoCapitalize}
          maxLength={maxLength}
          // um espaço quando não há exemplo: o CSS usa :placeholder-shown para saber se o campo está vazio
          placeholder={exemplo ?? " "}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? erroId : ajudaId}
          disabled={disabled}
          value={valor}
          onChange={(evento) => onValor(evento.target.value)}
          style={{ minHeight: 50, fontSize: 16, padding: comOlho ? "12px 54px 12px 18px" : "12px 18px" }}
        />
        {/* depois do input no DOM: o CSS sobe o rótulo com input:focus + label */}
        <label htmlFor={id} className="campo-flutuante-rotulo">
          {rotulo}
        </label>
        {comOlho && (
          <BotaoVerSenha
            campoId={id}
            visivel={verSenha}
            onAlternar={() => {
              setVerSenha(!verSenha);
              aoAlternarSenha?.(!verSenha);
            }}
          />
        )}
      </div>
      {erro ? <MensagemErro id={erroId}>{erro}</MensagemErro> : children}
    </div>
  );
}

/** O olho do mascote que mostra ou oculta a senha. Fica dentro de um `campo-flutuante login-senha-campo`, depois do input. */
export function BotaoVerSenha({ campoId, visivel, onAlternar }: { campoId: string; visivel: boolean; onAlternar: () => void }) {
  return (
    <button
      type="button"
      className="login-ver-senha"
      aria-controls={campoId}
      aria-pressed={visivel}
      aria-label={visivel ? "Ocultar senha" : "Mostrar senha"}
      title={visivel ? "Ocultar senha" : "Mostrar senha"}
      onClick={onAlternar}
    >
      {/* o olho mostra o que o mascote vê: fechado com a senha escondida, aberto com ela à mostra;
          o rótulo continua dizendo a ação, como pede o aria-pressed */}
      <OlhoMascote fechado={!visivel} />
    </button>
  );
}

type PropsCampoLista = Pick<PropsCampoTexto, "id" | "rotulo" | "valor" | "onValor" | "autoComplete" | "disabled" | "erro" | "tremor"> & {
  opcoes: readonly string[];
  ref?: Ref<HTMLSelectElement>;
};

/**
 * O par do `CampoTexto` para uma lista fechada (o Estado do cadastro). O `select` nunca está em
 * `:placeholder-shown`, então o CSS deixa o rótulo sempre na borda.
 */
export function CampoLista({ id, rotulo, valor, onValor, opcoes, autoComplete, disabled, erro, tremor, ref }: PropsCampoLista) {
  const erroId = `${id}-erro`;
  return (
    <div className="field">
      <div className="campo-flutuante" data-tremor={tremor}>
        <select
          ref={ref}
          id={id}
          className="input"
          autoComplete={autoComplete}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? erroId : undefined}
          disabled={disabled}
          value={valor}
          onChange={(evento) => onValor(evento.target.value)}
          style={{ minHeight: 50, fontSize: 16, padding: "12px 18px" }}
        >
          <option value="" />
          {opcoes.map((opcao) => (
            <option key={opcao} value={opcao}>
              {opcao}
            </option>
          ))}
        </select>
        <label htmlFor={id} className="campo-flutuante-rotulo">
          {rotulo}
        </label>
      </div>
      {erro && <MensagemErro id={erroId}>{erro}</MensagemErro>}
    </div>
  );
}
