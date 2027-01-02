import { Cabecalho } from "@/app/(app)/e/[empresa]/cabecalho";
import { Relatorio } from "@/app/(app)/e/[empresa]/conciliacoes/[id]/relatorio";
import type { Divergencia } from "@/lib/adaptadores";
import type { LinhaComparacao } from "@/lib/mock-data";
import type { LinhaExtrato } from "./comparacao";
import { JanelaEmEscala } from "./janela-em-escala";
import { TabelaFolhas } from "./tabela-folhas";

/**
 * A tela inteira do app numa janela, como o arc.net mostra o navegador: a
 * "Comparação direta" de agosto de uma empresa genérica ("Sua empresa"), com a
 * linha do fluxo de "Por dentro" em destaque e o cartão do hover do app aberto
 * sobre ela, como se o mouse estivesse ali.
 *
 * O conteúdo usa as classes e os componentes do app (Cabecalho, Relatorio, a
 * tabela em duas folhas, os selos). O menu e a barra de cima não: as regras do
 * app para celular e para o menu recolhido (que o script do <html> liga em
 * qualquer página, a partir do localStorage) reescreveriam a réplica. Por isso
 * eles têm classes próprias (`vitrine-*`), no mesmo desenho.
 *
 * É desenhada numa largura de desktop e encolhe inteira para caber, como uma
 * imagem: `zoom` na escala da janela (`janela-em-escala.tsx`, a única parte que
 * roda no navegador).
 *
 * Sem "use client" de propósito: é uma tela parada. Renderizada no navegador, levava junto o
 * Relatorio e, por ele, `lib/adaptadores`, que na época montava um Intl.DateTimeFormat ao carregar:
 * com a CPU 4× mais lenta isso sozinho custava ~100 ms da hidratação (rodada 12A do plano de desempenho).
 */

// sem o menu lateral, a tela do app tem a largura da área principal
const LARGURA = 1048;
const EMPRESA = "Sua empresa";

// As 157 linhas de agosto que pedem revisão, por categoria: o mesmo mês do topo da página.
const PENDENTES: Record<Divergencia, number> = {
  divergente_valor: 41,
  duplicado: 12,
  divergente_data: 58,
  sem_correspondencia: 39,
  tarifa_bancaria: 7,
};

/** Linhas de exemplo com valores variados, para o relatório calcular o que fica em aberto. */
function linhasDe(status: Divergencia, quantidade: number): LinhaComparacao[] {
  return Array.from({ length: quantidade }, (_, i) => {
    const valor = 180 + ((i * 137) % 2400);
    const [banco, sistema] =
      status === "divergente_valor"
        ? [valor, valor - (12 + (i % 9) * 7)]
        : status === "divergente_data"
          ? [valor, valor]
          : status === "tarifa_bancaria"
            ? [9.9 + (i % 4) * 12.5, null]
            : [valor, null];
    return {
      id: `${status}-${i}`,
      descricao: "",
      data: "",
      valorBanco: banco,
      valorSistema: sistema,
      status,
      explicacao: null,
      historico: [],
    };
  });
}

const LINHAS = (Object.entries(PENDENTES) as [Divergencia, number][]).flatMap(([status, quantidade]) =>
  linhasDe(status, quantidade),
);

export function Vitrine({
  banco,
  sistema,
  destaque,
}: {
  banco: LinhaExtrato[];
  sistema: LinhaExtrato[];
  /** a descrição da linha que fica acesa na tabela */
  destaque: string;
}) {
  return (
    <figure className="vitrine vitrine-compacta">
      {/* vitrine: fora do foco, do clique e do leitor de tela; quem descreve é a legenda */}
      <JanelaEmEscala base={LARGURA}>
        <div className="vitrine-barra" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="vitrine-app" style={{ width: LARGURA }}>
          <div className="vitrine-principal">
            <div className="vitrine-topo">
              <div className="app-busca vitrine-busca">
                <span className="app-busca-lupa">⌕</span>
                <span className="vitrine-busca-texto">Buscar valor, fornecedor ou data…</span>
                <span className="app-busca-atalho">Ctrl K</span>
              </div>
              <span className="app-avisos-botao">
                <span style={{ fontFamily: "var(--font-heading)", fontSize: 15 }}>Avisos</span>
              </span>
            </div>

            <div className="vitrine-conteudo">
              <Cabecalho titulo="Comparação direta" contexto={[EMPRESA, "competência agosto/2026", "4.218 lançamentos"]} />
              <div className="vitrine-tela">
                <Relatorio linhas={LINHAS} ativa={null} onEscolher={null} />
                <div className="tabela-ferramentas">
                  <div className="pills segmentado">
                    <button type="button" className="pill" aria-pressed="true">
                      Todos (4.218)
                    </button>
                    <button type="button" className="pill" aria-pressed="false">
                      Só revisão (157)
                    </button>
                  </div>
                </div>
                {/* a mesma tabela da demonstração de "O problema", parada, com a linha do fluxo
                    acesa e o cartão dela aberto, como se o mouse estivesse ali */}
                <TabelaFolhas banco={banco} sistema={sistema} setas destacada={destaque} />
              </div>
            </div>
          </div>
        </div>
      </JanelaEmEscala>
      <figcaption className="sr-only">
        A tela Comparação direta do Ledgr com uma conciliação de agosto. Em cima ficam as divergências por
        categoria; embaixo, o extrato do banco ao lado do extrato do sistema, com a linha “{destaque}” acesa e
        o cartão dela aberto com o motivo da diferença.
      </figcaption>
    </figure>
  );
}
