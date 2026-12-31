import { X } from "lucide-react";
import { RostoDoLedgr } from "../rosto-do-ledgr";

/** O topo do painel, no tom do cartão de lançamento: a chamada em ouro, o nome, fechar. */
export function TopoDoLedgr({
  status,
  onFechar,
  onNovaConversa,
}: {
  status?: string;
  onFechar: () => void;
  /** Limpa a conversa atual e recomeça pela saudação. Ausente enquanto o painel ainda lê o mês. */
  onNovaConversa?: () => void;
}) {
  return (
    <div className="asst-topo">
      {/* no celular; no computador, o do arco (mascote-no-arco.tsx) */}
      <RostoDoLedgr />
      <div className="asst-topo-texto">
        <h2 className="asst-chamada rotulo rotulo-secao">
          <span className="asst-ponto" aria-hidden="true" />
          {status ? `Assistente · ${status}` : "Assistente"}
        </h2>
        <span className="asst-nome">Fale com o Ledgr</span>
      </div>
      <div className="asst-acoes">
        {onNovaConversa && (
          <button type="button" className="asst-nova" onClick={onNovaConversa}>
            Nova conversa
          </button>
        )}
        <button type="button" className="asst-fechar" aria-label="Fechar conversa" onClick={onFechar}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
