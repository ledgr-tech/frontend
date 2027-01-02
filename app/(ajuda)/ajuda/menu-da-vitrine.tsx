import {
  ArrowLeftRight,
  Building2,
  CalendarCheck,
  ChevronsUpDown,
  CreditCard,
  Files,
  History,
  House,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { LogoBarras } from "@/app/(app)/e/[empresa]/logo-barras";

// ponytail: cópia dos nomes e ícones do menu (ITENS em app/(app)/e/[empresa]/menu-lateral.tsx).
// Se o menu do app mudar, esta lista muda junto.
const MENU: [string, LucideIcon][] = [
  ["Visão geral", House],
  ["Extratos", Files],
  ["Conciliações", ArrowLeftRight],
  ["Fechamentos", CalendarCheck],
  ["Histórico", History],
  ["Empresas", Building2],
  ["Assinatura", CreditCard],
];
const ICONE = { size: 18, strokeWidth: 1.5, "aria-hidden": true } as const;

/** O menu lateral da réplica do app (`Vitrine`, na landing, fica sem ele); `ativo` é o item aceso. O mascote é o do app, parado. */
export function MenuDaVitrine({ ativo, empresa = "Sua empresa", conta = "Financeiro", iniciais = "FI" }: { ativo: string; empresa?: string; conta?: string; iniciais?: string }) {
  return (
    <div className="vitrine-menu">
      <span className="vitrine-marca">
        <LogoBarras className="app-logo" />
        Ledgr
      </span>
      <span className="vitrine-item vitrine-nova">
        <Plus {...ICONE} />
        Nova conciliação
      </span>
      <div className="vitrine-nav">
        {MENU.map(([nome, Icone]) => (
          <span key={nome} className="vitrine-item" data-ativo={nome === ativo || undefined}>
            <Icone {...ICONE} />
            {nome}
          </span>
        ))}
      </div>
      <div className="vitrine-assistente">
        <span className="app-assistente-texto">
          <span className="app-assistente-chamada">Assistente</span>
          <span className="app-assistente-titulo">Fale com o Ledgr</span>
          <span className="app-assistente-detalhe">O mês e como usar o app</span>
        </span>
        <span className="mini-mascote" data-rosto="sereno" data-parado="" aria-hidden="true" />
      </div>
      <div className="vitrine-conta">
        <span className="app-conta-iniciais">{iniciais}</span>
        <span className="vitrine-conta-texto">
          <span className="app-conta-nome">{conta}</span>
          <span className="app-conta-empresa">{empresa}</span>
        </span>
        <ChevronsUpDown {...ICONE} size={15} className="vitrine-conta-seta" />
      </div>
    </div>
  );
}
