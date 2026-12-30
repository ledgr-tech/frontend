import { OlhoMascote } from "./olho-mascote";

/**
 * O olho do mascote que mostra ou oculta a senha. Fica dentro de um `login-senha-campo`, depois do input. Em arquivo
 * próprio porque o app também usa: o build leva para ele o estilo de tudo o que o arquivo importado cita.
 */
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
