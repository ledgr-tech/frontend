"use client";

import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { PLANOS } from "@/lib/planos";
import {
  cobrancaImediata,
  diasRestantes,
  formatarDiaCurto,
  fraseDoTeste,
  NOME_DO_PLANO,
  PERIODOS,
  planosDoTeste,
  textoDaFranquia,
  type Assinatura,
  type Periodo,
  type PlanoId,
  type PrecoDoPlano,
} from "@/lib/assinatura";
import type { Limite } from "@/lib/limites";
import { useRoteador } from "@/lib/roteador";
import { planoLembrado } from "@/lib/medidor-de-planos";
import { useAssinatura, useContaIndisponivel, useLimites, usePapel } from "../conta";
import { COMERCIAL, escreverPara } from "@/lib/contatos";
import { Cabecalho } from "../cabecalho";
import { FalhaAoCarregar } from "../falha-ao-carregar";
import { FaixaFiltros } from "../faixa-filtros";
import { CodigoDeAtivacao } from "./codigo-de-ativacao";
import { AssinaturaDeDemonstracao } from "./demonstracao";
import { ItensDoPlano } from "./itens-do-plano";
import { PainelDoPlano, POR_EXTENSO, TextoDaFranquia } from "./painel-do-plano";
import { SeletorDePeriodo } from "./seletor-de-periodo";
import { VoltaDaStripe } from "./volta-da-stripe";

const MOTIVO_ID = "assinatura-motivo";
// não o texto padrão, "Nenhum dado foi alterado": aqui se chega logo depois de pagar ou de usar um código
const SEM_RESPOSTA = "O Ledgr não conseguiu ler esses dados agora. Tente de novo em instantes.";
// o mesmo corte do .fech-area em globals.css: até aí o painel desce para baixo das folhas
const PAINEL_AO_LADO = "(min-width: 1001px)";

function ouvirFragmento(avisar: () => void) {
  window.addEventListener("hashchange", avisar);
  return () => window.removeEventListener("hashchange", avisar);
}
// o sessionStorage da própria aba não avisa quando muda, e aqui ele não muda
const semAvisos = () => () => {};

/** O plano do fragmento do endereço; no servidor, que não o recebe, nenhum. */
function usePlanoDoLink(): PlanoId | null {
  const plano = useSyncExternalStore(ouvirFragmento, () => /^#plano-(\w+)$/.exec(window.location.hash ?? "")?.[1] ?? null, () => null);
  return plano && Object.hasOwn(NOME_DO_PLANO, plano) ? (plano as PlanoId) : null;
}

function contexto(assinatura: Assinatura): string[] {
  const { situacao, testeTerminaEm, cobranca } = assinatura;
  if (situacao === "teste") {
    return [testeTerminaEm ? fraseDoTeste(diasRestantes(testeTerminaEm, new Date())).toLowerCase() : "teste grátis"];
  }
  if (situacao === "ativo" && cobranca) {
    const fim = cobranca.periodoAtualFim && `${cobranca.cancelaNoFim ? "termina" : "renova"} em ${formatarDiaCurto(cobranca.periodoAtualFim, new Date())}`;
    return [`plano ${NOME_DO_PLANO[cobranca.plano]}`, cobranca.periodo, fim].filter((parte): parte is string => !!parte);
  }
  const textos = { sem_plano: "sem plano", teste_encerrado: "teste grátis encerrado", assinatura_encerrada: "assinatura encerrada", pagamento_pendente: "pagamento pendente" };
  return [textos[situacao as keyof typeof textos] ?? ""];
}

/**
 * "10 empresas · 5 pessoas", de qualquer período do plano; cada parte só com número, porque null é "não mostrar",
 * nunca "ilimitado". A `textoDosLimites` da landing traz junto a franquia, que aqui tem linha própria.
 */
function quantosCabem(precos: PrecoDoPlano[] | null, plano: PlanoId): string {
  const { empresas = null, usuarios = null } = precos?.find((p) => p.plano === plano) ?? {};
  return [
    empresas !== null && `${empresas.toLocaleString("pt-BR")}\u00a0${empresas === 1 ? "empresa" : "empresas"}`,
    usuarios !== null && `${usuarios.toLocaleString("pt-BR")}\u00a0${usuarios === 1 ? "pessoa" : "pessoas"}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * A Assinatura pela situação do `GET /me` (backend #180), no desenho da mesa de Fechamentos: os planos em
 * folhas com o preço da Stripe no período escolhido e, ao lado, o painel do plano aberto (a sua
 * assinatura, a comparação com outro plano ou o Assinar). O Volume, sem preço de tabela, é um cartão
 * abaixo das folhas. Sem a situação, ou `ativo` sem cobrança na Stripe (o piloto ativado à mão), segue a
 * tela de demonstração.
 */
export function PainelDaAssinatura({ precos: lidos }: { precos: PrecoDoPlano[] | null | "falhou" }) {
  const falhou = lidos === "falhou";
  const precos = lidos === "falhou" ? null : lidos;
  const router = useRoteador();
  const indisponivel = useContaIndisponivel();
  const assinatura = useAssinatura();
  const papel = usePapel();
  const limites = useLimites();
  // sem escolha, o período da assinatura (que chega depois da volta da Stripe), ou o mensal
  const [escolhido, setPeriodo] = useState<Periodo | null>(null);
  const [aberto, setAberto] = useState<PlanoId | null>(null);
  // nada anima ao abrir a tela, só o que a pessoa mudou
  const [mudou, setMudou] = useState(false);
  const painel = useRef<HTMLElement>(null);
  // o "Plano X liberado até…" do código de ativação mora aqui, no mesmo lugar nas duas telas: se o /me relido
  // trouxer a conta `ativo` sem Stripe (um piloto), a tela vira a de demonstração e o aviso continua; sempre
  // montado, porque uma região que já nasce com o texto não é lida
  const [liberado, setLiberado] = useState<string | null>(null);
  const aviso = (
    <p aria-live="polite" className="ass-codigo-ok">
      {liberado}
    </p>
  );

  // a tela de bloqueio manda para /assinatura#plano-padrao: abre direto o plano que a pessoa escolheu lá
  const planoDoLink = usePlanoDoLink();
  // a conta ainda sem plano abre no que a pessoa escolheu na landing, antes do cadastro
  const daLanding = useSyncExternalStore(semAvisos, planoLembrado, () => null);

  // sem o /me não se sabe nem se há cobrança: a demonstração diria que ela não está no ar
  if (indisponivel) {
    return (
      <>
        {aviso}
        <div>
          <Cabecalho titulo="Assinatura" />
          <FalhaAoCarregar oQue="a assinatura" texto={SEM_RESPOSTA} />
        </div>
      </>
    );
  }

  if (!assinatura || (assinatura.situacao === "ativo" && !assinatura.cobranca)) {
    return (
      <>
        {aviso}
        <AssinaturaDeDemonstracao />
      </>
    );
  }

  const { situacao, cobranca, plano: planoDaConta, testeTerminaEm } = assinatura;
  const periodos = [...new Set((precos ?? []).map((p) => p.periodo))];
  // o padrão é o mensal; sem ele no catálogo, o primeiro período que vier, para nenhuma folha ficar indisponível
  const primeiro = periodos.includes("mensal") || periodos.length === 0 ? "mensal" : PERIODOS.find((p) => periodos.includes(p))!;
  // o da assinatura só se o catálogo ainda o vende
  const periodo = escolhido ?? (cobranca && periodos.includes(cobranca.periodo) ? cobranca.periodo : primeiro);
  const assinando = situacao === "ativo" || situacao === "pagamento_pendente";
  // o código de ativação só vale sem assinatura na Stripe, nem encerrada (backend #284; nas outras, a rota dá 409)
  const usaCodigo = !cobranca && (situacao === "sem_plano" || situacao === "teste" || situacao === "teste_encerrado");
  const planoAtual = assinando ? (cobranca?.plano ?? planoDaConta) : null;
  const planoAberto = aberto ?? planoDoLink ?? planoAtual ?? planoDaConta ?? daLanding ?? "padrao";
  const motivo = papel !== "admin" ? "Só o administrador do escritório assina." : !precos ? "A assinatura pelo cartão ainda não está no ar." : null;
  const doPeriodo = (plano: PlanoId) => precos?.find((p) => p.plano === plano && p.periodo === periodo);
  const volume = PLANOS.find((p) => p.contato)!;
  // "Grátis até": só no teste que ainda não cobra na hora (48 h da Stripe mais 1 min de margem do backend; `cobrancaImediata`)
  const gratisAte = situacao === "teste" && testeTerminaEm && !cobrancaImediata(assinatura, new Date()) ? formatarDiaCurto(testeTerminaEm, new Date()) : null;

  // só o admin, e só na conta sem plano, em teste ou com o teste encerrado, sem assinatura na Stripe
  const codigo = papel === "admin" && usaCodigo && <CodigoDeAtivacao aoLiberar={setLiberado} />;

  // sem preço não há o que assinar: a falha ocupa o lugar dos planos (o código de ativação não depende deles);
  // quem já assina segue vendo a assinatura
  if (falhou && !assinando) {
    return (
      <>
        {aviso}
        <div>
          <Cabecalho titulo="Assinatura" contexto={contexto(assinatura)} />
          <div className="extratos-corpo ass-mesa-corpo">
            <VoltaDaStripe />
            <FalhaAoCarregar oQue="os preços dos planos" texto={SEM_RESPOSTA} />
            {codigo}
          </div>
        </div>
      </>
    );
  }

  function abrir(plano: PlanoId) {
    setMudou(true);
    setAberto(plano);
    // com o painel abaixo das folhas, escolher sem ver o que mudou não diria nada
    if (!window.matchMedia?.(PAINEL_AO_LADO).matches) painel.current?.scrollIntoView?.({ block: "start" });
  }

  function mudarPeriodo(novo: Periodo) {
    setMudou(true);
    setPeriodo(novo);
  }

  return (
    <>
    {aviso}
    <div>
      <Cabecalho titulo="Assinatura" contexto={contexto(assinatura)} />

      <div className="extratos-corpo ass-mesa-corpo">
        <VoltaDaStripe />
        {!assinando && motivo && (
          <p role="note" className="aviso-demonstracao">
            <span id={MOTIVO_ID}>{motivo}</span>
            {/* com o cartão fora do ar, assinar segue sendo pela equipe, como era na /plano */}
            {!precos && papel === "admin" && (
              <>
                {" "}
                <a href={escreverPara(COMERCIAL, "Assinar um plano")}>Fale com a gente para assinar</a>
              </>
            )}
          </p>
        )}

        {falhou && (
          <p role="status" className="mes-aviso">
            Não foi possível carregar os preços dos planos.{" "}
            <button type="button" className="btn btn-secondary" onClick={() => router.refresh()}>
              Tentar de novo
            </button>
          </p>
        )}

        {/* só os períodos do catálogo; com um só (o mensal, hoje), o seletor some */}
        {periodos.length > 1 && (
          <FaixaFiltros>
            <SeletorDePeriodo periodo={periodo} disponiveis={periodos} onMudar={mudarPeriodo} />
          </FaixaFiltros>
        )}

        <div className="extratos-area fech-area ass-mesa" data-mudou={mudou || undefined}>
          <div className="grupos">
            <section className="grupo" aria-labelledby="assinatura-planos">
              <div className="grupo-topo">
                <h2 id="assinatura-planos" className="grupo-titulo">
                  Planos
                </h2>
                <span className="grupo-meta">3 planos</span>
              </div>
              <div className="grupo-corpo">
                <ul className="extratos-grade ass-folhas" data-longo={periodo !== "mensal" || undefined} aria-labelledby="assinatura-planos">
                  {planosDoTeste().map((plano) => (
                    <FolhaDoPlano
                      key={plano.id}
                      id={plano.id}
                      nome={plano.nome}
                      preco={doPeriodo(plano.id)}
                      periodo={periodo}
                      comPrecos={precos !== null}
                      franquia={textoDaFranquia(precos, plano.id)}
                      cabem={quantosCabem(precos, plano.id)}
                      uso={plano.id === planoAtual ? (limites?.conciliacoes ?? null) : null}
                      seu={plano.id === planoAtual}
                      pendente={situacao === "pagamento_pendente"}
                      aberta={plano.id === planoAberto}
                      gratisAte={plano.id === planoAberto ? gratisAte : null}
                      aoAbrir={() => abrir(plano.id)}
                    />
                  ))}
                </ul>
              </div>
            </section>

            <section className="nova-ia-card ass-volume" aria-labelledby="assinatura-volume">
              <Image className="nova-ia-mascote ass-volume-mascote" src="/mascotes/mascote-maleta.png" alt="" width={778} height={720} sizes="160px" />
              <div className="ass-volume-texto">
                <span className="rotulo">Plano {volume.nome} · sob consulta</span>
                <h3 id="assinatura-volume" className="font-titulo">
                  Concilia em grande volume?
                </h3>
                <p>
                  Para <b>indústria e multi-banco</b>. A equipe monta o plano com você.
                </p>
              </div>
              <a href={escreverPara(COMERCIAL, `Plano ${volume.nome}`)} className="btn btn-secondary">
                Fale com a gente <ArrowRight aria-hidden="true" />
              </a>
            </section>

            {codigo}
          </div>

          <PainelDoPlano
            ref={painel}
            assinatura={assinatura}
            plano={planoAberto}
            planoAtual={planoAtual}
            periodo={periodo}
            precos={precos}
            limites={limites}
            motivoId={motivo ? MOTIVO_ID : doPeriodo(planoAberto) ? null : `assinatura-indisponivel-${planoAberto}`}
            aoVoltar={planoAtual ? () => abrir(planoAtual) : undefined}
          />
        </div>
      </div>
    </div>
    </>
  );
}

/** Uma folha da mesa, com o mesmo desenho nos três planos; na sua, o meio é o uso do mês. */
function FolhaDoPlano({
  id,
  nome,
  preco,
  periodo,
  comPrecos,
  franquia,
  cabem,
  uso,
  seu,
  pendente,
  aberta,
  gratisAte,
  aoAbrir,
}: {
  id: PlanoId;
  nome: string;
  preco: PrecoDoPlano | undefined;
  periodo: Periodo;
  comPrecos: boolean;
  franquia: string | null;
  cabem: string;
  uso: Limite | null;
  seu: boolean;
  pendente: boolean;
  aberta: boolean;
  gratisAte: string | null;
  aoAbrir: () => void;
}) {
  return (
    // o id é o destino do "Assinar o X" da tela de bloqueio (/assinatura#plano-padrao)
    <li id={`plano-${id}`}>
      <button type="button" className="extrato-cartao" data-tom={seu ? (pendente ? "risco" : "ok") : undefined} aria-pressed={aberta} onClick={aoAbrir}>
        <span className="extrato-folha mes-folha ass-folha">
          <span className="extrato-folha-titulo">{seu ? "Seu plano" : "Plano"}</span>
          <span className="mes-folha-nome">{nome}</span>
          {(franquia || uso || (comPrecos && !cabem)) && <MeioDaFolha franquia={franquia} uso={uso} />}
          {cabem && <span className="ass-folha-meio">{cabem}</span>}
          {!comPrecos && <ItensDoPlano plano={id} />}
          {/* sem os preços da Stripe, nenhum valor: os de lib/planos não valem (#296) */}
          {comPrecos && (
            <span className="ass-folha-pe">
              {preco ? (
                <>
                  {/* a chave troca junto com o valor, e o valor novo chega com um fade */}
                  <span key={preco.valor} className="mes-folha-taxa ass-folha-preco">
                    {preco.valor}
                  </span>
                  <span className="mes-folha-rotulo">{POR_EXTENSO[periodo]}</span>
                  {preco.porMes && <span className="mes-folha-rotulo">{preco.porMes} por mês</span>}
                  {preco.desconto && <span className="ass-folha-desconto">{preco.desconto}% a menos</span>}
                </>
              ) : (
                <span id={`assinatura-indisponivel-${id}`} className="mes-folha-rotulo">
                  Indisponível neste período
                </span>
              )}
            </span>
          )}
          {gratisAte && <span className="ass-folha-selo">Grátis até {gratisAte}</span>}
        </span>
        {seu && <span className={pendente ? "selo selo-risco" : "selo selo-ok"}>{pendente ? "Pagamento pendente" : "Plano atual"}</span>}
      </button>
    </li>
  );
}

function MeioDaFolha({ franquia, uso }: { franquia: string | null; uso: Limite | null }) {
  if (uso) {
    return (
      <>
        <span className="ass-folha-meio">
          <b>{uso.maximo === null ? uso.usadas : `${uso.usadas} de ${uso.maximo}`}</b> {uso.maximo === null && uso.usadas === 1 ? "conciliação" : "conciliações"} este mês
        </span>
        {uso.maximo !== null && (
          <span className="vg-progresso">
            <span className="vg-progresso-feito" style={{ "--feito": `${uso.maximo === 0 ? 100 : Math.min(100, Math.max(3, Math.round((uso.usadas / uso.maximo) * 100)))}%` } as CSSProperties} />
          </span>
        )}
      </>
    );
  }
  if (franquia) {
    return (
      <span className="ass-folha-meio">
        <TextoDaFranquia texto={franquia} />
      </span>
    );
  }
  // sem número no backend: as linhas do papel, como nas folhas de Conciliações
  return (
    <span className="conc-folha-linhas ass-folha-linhas" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}
