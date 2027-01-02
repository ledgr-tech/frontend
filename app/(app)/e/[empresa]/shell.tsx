"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LucideProvider } from "lucide-react";
import { sair } from "../../../(auth)/acoes";
import { MensagemErro } from "../../../(auth)/_compartilhado/mensagem-erro";
import { ehRedirectDoNext } from "@/lib/redirect-do-next";
import { entrouNoApp, esquecerPorGravar } from "@/lib/sessao-vencida";
import { AvisoDeAcesso } from "./aviso-de-acesso";
import { MenuLateral } from "./menu-lateral";
import { BarraSuperior, type LeituraDosAvisos } from "./barra-superior";
import { EmpresaDaSessao } from "./cabecalho";
import { TituloDaAba } from "./titulo-da-aba";
import { TRACO_ICONE } from "./traco-icone";
import { ProvedorDaConta } from "./conta";
import { BotaoFecharJanela, ModalDaTela } from "./empresas/modal-da-tela";
import { TutorialDaRota } from "./tutorial/tutorial-da-rota";
import { PainelDaRota } from "./ajuda/painel-de-ajuda";
import type { Preferencias } from "@/lib/preferencias";
import type { Assinatura } from "@/lib/assinatura";
import type { LimitesDaConta } from "@/lib/limites";
import type { Papel } from "@/lib/papel";

export function Shell({
  avisos,
  email,
  nome = "",
  empresa,
  nomeDaConta,
  temSenha,
  papel,
  preferencias,
  assinatura = null,
  cobrancaHabilitada = false,
  limites = null,
  guardaArquivoOriginal = false,
  integracaoSistemaHabilitada = false,
  integracaoSistemaConfigurada = false,
  contaInativa = false,
  mcpLiberado = true,
  indisponivel,
  demonstracao,
  children,
}: {
  /** Os avisos, que o layout começa a ler no servidor; a tela não espera por eles. */
  avisos: LeituraDosAvisos;
  email: string;
  /** O nome de quem está logado, do `GET /me`: diz quem aprovou uma justificativa (backend #164). */
  nome?: string;
  /** A razão social da empresa ativa: é a que as telas mostram no cabeçalho. */
  empresa: string;
  /** O nome da conta (o escritório), no cartão do usuário; sem ele, o da empresa, como antes. */
  nomeDaConta?: string;
  temSenha: boolean;
  /** O papel de quem está logado, do `GET /me`; decide o que a tela Empresas e as Configurações oferecem. */
  papel: Papel;
  /** O que a pessoa dispensou no primeiro uso, do `GET /me`; null quando ele não manda. */
  preferencias: Preferencias | null;
  /** O plano e o teste de 14 dias, do `GET /me`; null quando ele não manda. */
  assinatura?: Assinatura | null;
  /** `cobranca_habilitada` do `GET /me`: desligada, o menu e as telas escondem planos e assinatura. */
  cobrancaHabilitada?: boolean;
  /** Os limites do plano, do `GET /me`; null quando ele não manda. */
  limites?: LimitesDaConta | null;
  /** Se a conta guarda o original de cada extrato, do `GET /me` (backend #139). */
  guardaArquivoOriginal?: boolean;
  /** Se a integração com sistema de gestão está ligada no backend (`GET /me`, backend #253). */
  integracaoSistemaHabilitada?: boolean;
  /** Se a empresa ativa já configurou a integração com sistema (`GET /me`, backend #253). */
  integracaoSistemaConfigurada?: boolean;
  /** `conta_inativa` do `GET /me` (backend #214): o operador inativou a conta: a barra de cima avisa e as telas desligam as escritas. */
  contaInativa?: boolean;
  /** `mcp_liberado` do `GET /me` (backend #323): falso, Conexões e a Visão geral dizem que o plano não inclui a conexão com assistentes de IA. */
  mcpLiberado?: boolean;
  /** O `GET /me` falhou: as telas dizem isso, em vez de afirmar papel, plano ou cobrança. */
  indisponivel?: boolean;
  /** A conta de demonstração, ou uma que o `GET /me` não deixou identificar: nada da pessoa fica no navegador. */
  demonstracao?: boolean;
  children: ReactNode;
}) {
  const [naoSaiu, setNaoSaiu] = useState(false);
  useEffect(entrouNoApp, []);

  // sem rede, ou com um deploy novo no meio, a sessão continua aberta: quem clicou em Sair precisa saber
  function sairDaConta() {
    esquecerPorGravar();
    sair().catch((erro: unknown) => {
      if (!ehRedirectDoNext(erro)) setNaoSaiu(true);
    });
  }

  return (
    <EmpresaDaSessao value={empresa}>
      <TituloDaAba empresa={empresa} />
      <ProvedorDaConta
        preferencias={preferencias}
        assinatura={assinatura}
        cobrancaHabilitada={cobrancaHabilitada}
        limites={limites}
        papel={papel}
        email={email}
        nome={nome}
        temSenha={temSenha}
        guardaArquivoOriginal={guardaArquivoOriginal}
        integracaoSistemaHabilitada={integracaoSistemaHabilitada}
        integracaoSistemaConfigurada={integracaoSistemaConfigurada}
        contaInativa={contaInativa}
        mcpLiberado={mcpLiberado}
        indisponivel={indisponivel}
        demonstracao={demonstracao}
      >
        <LucideProvider strokeWidth={TRACO_ICONE}>
          {/* o primeiro Tab da tela: quem usa só o teclado pula o menu e a barra de cima */}
          <a className="pular-para-conteudo" href="#conteudo">
            Pular para o conteúdo
          </a>
          <div className="app-shell">
            <MenuLateral
              email={email}
              nome={nome}
              empresa={nomeDaConta ?? empresa}
              temSenha={temSenha}
              papel={papel}
              onSair={sairDaConta}
            />
            <main className="app-principal">
              <BarraSuperior avisosDaCarga={avisos} contaInativa={contaInativa} />
              <div id="conteudo" className="app-conteudo" tabIndex={-1}>
                <AvisoDeAcesso />
                {children}
              </div>
              <TutorialDaRota />
              <PainelDaRota />
              {/* uma janela, para aparecer também por cima da de Configurações, que tem o mesmo botão */}
              {naoSaiu && (
                <ModalDaTela titulo="Não foi possível sair agora" aoFechar={() => setNaoSaiu(false)}>
                  <MensagemErro id="nao-saiu">A sua sessão continua aberta. Recarregue a página e tente de novo.</MensagemErro>
                  <div className="dialog-actions">
                    <BotaoFecharJanela aoFechar={() => setNaoSaiu(false)} className="btn btn-secondary">
                      Fechar
                    </BotaoFecharJanela>
                  </div>
                </ModalDaTela>
              )}
            </main>
          </div>
        </LucideProvider>
      </ProvedorDaConta>
    </EmpresaDaSessao>
  );
}
