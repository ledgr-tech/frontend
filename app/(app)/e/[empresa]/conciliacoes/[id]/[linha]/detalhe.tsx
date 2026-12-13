"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRoteador } from "@/lib/roteador";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import Link from "@/lib/link-do-app";
import { caminhoDaConciliacao } from "@/lib/caminhos";
import { useEmpresaAtiva } from "@/lib/empresa-ativa";
import { comEmpresa } from "@/lib/rotas";
import {
  aceitarValorDoBanco,
  formatarMoeda,
  restaurarLinha,
  type LinhaComparacao,
} from "@/lib/mock-data";
import { estaResolvida, pedeDecisao, statusDaLinha } from "../../../dashboard/resumo";
import { Barra, EsqueletoTela } from "../../../esqueleto";
import { NumeroAnimado } from "../../../numero-animado";
import { FalhaAoCarregar } from "../../../falha-ao-carregar";
import { recarregarOhNavegador, useConciliacao } from "../../usar-conciliacao";
import { IconeOrigem, type Origem } from "../../../icone-origem";
import { ExplicacaoDaDivergencia } from "./explicacao";
import { DetalhesDaLinha } from "./detalhes-da-divergencia";
import { decisoesLigadas, historicoDaLinha, rotuloComDecisao, situacaoDaLinha } from "../situacao";
import { aguardaAprovacao, aprovadaDepois, estaJustificada, valorDoBancoAceito } from "@/lib/aprovacao";
import { juntoComOutras } from "../cartao-lancamento";
import { linhaDoOutroLado, parDoOutroLado } from "../par";
import { carregarConciliacaoEmRodadas, registrarDecisao } from "../../acoes";
import { depoisDoDesfazerInterrompido, recusaConfirmada } from "./desfazer-aceite";
import { AvisoDeContaInativa, useContaInativa } from "../../../conta";
import { chaveDaLinha } from "@/lib/rodadas";
import { MensagemErro } from "@/app/(auth)/_compartilhado/mensagem-erro";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { cabecalhoDoGrupo } from "../grupos";
import { Cabecalho } from "../../../cabecalho";
import { InkHover, Reveal } from "@/app/reveal";
import { SeloIa } from "../../../selo-ia";

function CartaoExtrato({
  titulo,
  marca,
  marcaClasse,
  valor,
  campos,
  origem,
  diverge,
}: {
  titulo: string;
  marca: string;
  marcaClasse: string;
  valor: number | null;
  campos: { rotulo: string; valor: string }[] | undefined;
  /** O banco é a fonte da verdade; o valor do sistema é o que diverge dele. */
  origem: Origem;
  /** A linha ainda diverge: só então o valor do sistema vai na cor da divergência. */
  diverge: boolean;
}) {
  // cada cartão no tom da sua folha, como na comparação direta
  return (
    <div className={`det-cartao folha-${origem}`}>
      <div className="det-cartao-topo">
        <span className="det-cartao-titulo">
          <IconeOrigem origem={origem} />
          {titulo}
        </span>
        <span className={marcaClasse}>{marca}</span>
      </div>
      <div
        className="det-valor"
        style={origem === "sistema" && diverge ? { color: "var(--color-risco-700)" } : undefined}
      >
        {valor === null ? "—" : <NumeroAnimado valor={valor} formatar={formatarMoeda} />}
      </div>
      {campos?.map((campo) => (
        <div key={campo.rotulo} className="det-campo">
          <span style={{ color: "var(--texto-apagado)" }}>
            {campo.rotulo}
          </span>
          <span
            style={{
              fontSize: 16,
              fontWeight: 600,
              fontVariantNumeric: "tabular-nums",
              textAlign: "right",
            }}
          >
            {campo.valor}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * O detalhe de uma linha. Na página inteira (`/conciliacoes/[id]/[linha]`, link colado ou
 * recarregado) e no painel lateral sobre a comparação (`@painel/(.)[linha]`, aberto pela tabela):
 * no painel, o cabeçalho troca "Voltar para a conciliação" por anterior/próxima, fechar e
 * "Abrir em página inteira" (revisão de estilo de 15/10).
 */
export function DetalheDivergencia({ painel = false }: { painel?: boolean }) {
  const params = useParams<{ id: string; linha: string }>();
  const sistema = useSearchParams().get("sistema") || undefined;
  const { estado, substituir, recarregar } = useConciliacao(params.id, sistema);
  // retrato da linha antes da decisão; existir significa "dá para desfazer"
  const [desfazivel, setDesfazivel] = useState<LinhaComparacao | null>(null);
  // com dado do backend (backend #217): o formulário de aceitar aberto, a observação, a gravação e o que ela disse
  const [aceitando, setAceitando] = useState(false);
  const roteador = useRoteador();
  const contaInativa = useContaInativa();
  // o botão que abre o formulário some ao abri-lo: o foco vai para o campo, não cai no body
  const campoDaObservacao = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (aceitando) campoDaObservacao.current?.focus();
  }, [aceitando]);
  const [observacao, setObservacao] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const idObservacao = useId();
  const idErro = useId();

  // A linha sai da conciliação carregada, em vez de virar um segundo estado:
  // com duas cópias, uma decisão precisaria lembrar de atualizar as duas.
  const linha =
    estado.situacao === "pronta"
      ? estado.conciliacao.linhas.find((item) => item.id === params.linha)
      : undefined;

  if (estado.situacao === "carregando") {
    return (
      <EsqueletoTela>
        <div className="det-comparacao">
          {[0, 1].map((i) => (
            <div key={i} className="det-cartao" style={{ gap: 16 }}>
              <Barra largura={150} altura={17} />
              <Barra largura={190} altura={36} />
              <Barra />
              <Barra largura="64%" />
            </div>
          ))}
        </div>
      </EsqueletoTela>
    );
  }

  if (estado.situacao === "falhou") {
    return (
      <FalhaAoCarregar
        oQue="a conciliação"
        status={estado.status}
        tentar={recarregarOhNavegador}
        voltar={{ href: "/dashboard", rotulo: "Voltar para Conciliações" }}
        nivel="h1"
      />
    );
  }

  if (estado.situacao === "ausente" || linha === undefined) {
    return (
      <div style={{ padding: "76px 0", textAlign: "center" }}>
        {/* o que não foi achado, o mascote procura de lupa */}
        <Image
          src="/mascotes/mascote-lupa.png"
          alt=""
          width={977}
          height={1122}
          sizes="140px"
          style={{ width: 140, height: "auto", display: "block", margin: "0 auto 18px" }}
        />
        <h1 style={{ margin: "0 0 12px", fontSize: 30, fontWeight: 600 }}>
          Lançamento não encontrado.
        </h1>
        <Link href="/dashboard" className="btn btn-secondary">
          Voltar para Conciliações
        </Link>
      </div>
    );
  }

  const { conciliacao, real, rodada, fechamento, fechamentoIndisponivel } = estado;
  const status = statusDaLinha(linha);
  // as que ainda pedem decisão: a justificada já foi decidida e sai da conta, como no eixo da comparação
  const emAberto = conciliacao.linhas.filter(pedeDecisao);
  const justificada = estaJustificada(linha.decisao);
  // a que espera o admin ou o gestor aprovar (backend #132) ainda segura o fechamento do mês
  const aguardando = aguardaAprovacao(linha.decisao);
  // o valor do banco aceito e valendo (backend #217): resolvida por decisão, o status do motor não muda
  const aceito = valorDoBancoAceito(linha.decisao);
  const resolvida = estaResolvida(linha.status) || aceito;
  const posicao = emAberto.findIndex((item) => item.id === linha.id);
  // no painel, anda entre as que pedem decisão; de uma linha fora delas, a próxima é a primeira
  const anterior = posicao > 0 ? emAberto[posicao - 1] : null;
  const proxima = posicao === -1 ? (emAberto[0] ?? null) : (emAberto[posicao + 1] ?? null);
  // "Valor diverge" e "Data diverge" chegam com um lado só: o outro é o par que o motor quase
  // casou, achado como no balão da comparação (par.ts)
  const par = parDoOutroLado(linha, conciliacao.linhas);
  const valorBanco = par?.lado === "banco" ? par.valor : linha.valorBanco;
  const valorSistema = par?.lado === "sistema" ? par.valor : linha.valorSistema;
  const delta = valorBanco !== null && valorSistema !== null ? Math.abs(valorBanco - valorSistema) : null;

  // A decisão acontece aqui mesmo, sem navegar: assim a consequência fica visível
  // e o desfazer não precisa sobreviver a uma troca de tela.
  function aceitar() {
    const atualizada = aceitarValorDoBanco(conciliacao.id, linha!.id);
    if (!atualizada) return;
    substituir(atualizada);
    setDesfazivel(linha!);
  }

  function desfazer() {
    if (!desfazivel) return;
    const atualizada = restaurarLinha(conciliacao.id, desfazivel);
    if (atualizada) substituir(atualizada);
    setDesfazivel(null);
  }

  // Com dado do backend (backend #217) o aceite vale para o par: a ponta do banco em `chave` e a do sistema em
  // `outra_chave`, gravadas juntas. Sem par à vista, só a ponta desta linha.
  // o par do aceite é outra divergência de valor ainda sem aceite (a ponta já aceita está noutro lote) e do mesmo
  // sentido: o backend recusa crédito com débito (422); sem par assim, a linha vai sozinha
  const sentido = Math.sign(linha.valorBanco ?? linha.valorSistema ?? 0);
  const linhaDoPar = linhaDoOutroLado(
    linha,
    conciliacao.linhas.filter(
      (outra) =>
        outra === linha ||
        (outra.status === "divergente_valor" &&
          outra.decisao?.tipo !== "valor_do_banco_aceito" &&
          Math.sign(outra.valorBanco ?? outra.valorSistema ?? 0) === sentido),
    ),
  );
  const pontaDoBanco = linha.valorBanco !== null ? linha : linhaDoPar;
  const pontaDoSistema = linha.valorBanco !== null ? linhaDoPar : linha;
  const temDecisaoDoValor = linha.decisao?.tipo === "valor_do_banco_aceito";
  // as travas da comparação (`podeDecidir`): só na rodada que vale, com o mês aberto (no fechado o backend recusa,
  // 409) e com a conta ativa (na inativa, 403 conta_inativa)
  const podeMexerNoValor =
    real &&
    decisoesLigadas(conciliacao, real) &&
    !!rodada &&
    rodada.numero === rodada.total &&
    !fechamento &&
    !fechamentoIndisponivel &&
    !contaInativa;
  // aprovada por alguém (a justificativa ou o próprio aceite): o backend recusa mudar antes de quem aprovou desfazer
  const presaPelaAprovacao = aprovadaDepois(linha.decisao);
  const podeAceitar = real
    ? linha.status === "divergente_valor" && podeMexerNoValor && !temDecisaoDoValor && !presaPelaAprovacao
    : linha.valorBanco !== null && !estaResolvida(linha.status);
  // as pontas que desfazer devolve: as do mesmo lote; sem lote, só esta
  const loteDoAceite = temDecisaoDoValor ? linha.decisao?.loteId : undefined;
  const pontasAceitas = !temDecisaoDoValor
    ? []
    : loteDoAceite
      ? conciliacao.linhas.filter(
          (outra) => outra.decisao?.tipo === "valor_do_banco_aceito" && outra.decisao.loteId === loteDoAceite,
        )
      : [linha];

  /** Uma gravação por vez; a Server Action que lança (rede caída) vira a mensagem de sempre. */
  async function gravar(acao: () => Promise<string | null>) {
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    setAviso(null);
    let falha: string | null;
    try {
      falha = await acao();
    } catch {
      falha = SEM_SERVIDOR;
    }
    setEnviando(false);
    setErro(falha);
  }

  function aceitarNoBackend(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const chave = chaveDaLinha(pontaDoBanco ?? linha!);
    const outra = linhaDoPar && pontaDoSistema ? chaveDaLinha(pontaDoSistema) : undefined;
    void gravar(async () => {
      const resposta = await registrarDecisao(conciliacao.id, chave, "valor_do_banco_aceito", observacao.trim() || undefined, outra);
      if (!resposta.ok) {
        if (resposta.status === 401) roteador.push("/login");
        // a linha ou o mês mudaram depois que a tela abriu: relida, ela mostra o que vale agora
        if (resposta.status === 404 || resposta.status === 409) recarregar();
        return resposta.erro;
      }
      setAceitando(false);
      setObservacao("");
      setAviso(
        resposta.dados?.situacao === "pendente"
          ? "Valor do banco aceito. Aguarda a aprovação do admin ou do gestor."
          : "Valor do banco aceito.",
      );
      recarregar();
      return null;
    });
  }

  async function relerLinhasDoAceite() {
    try {
      const resposta = await carregarConciliacaoEmRodadas(conciliacao.id, sistema);
      return resposta.ok ? resposta.dados.conciliacao.linhas : null;
    } catch {
      return null;
    }
  }

  function desfazerNoBackend() {
    const pontas = pontasAceitas;
    void gravar(async () => {
      let desfeitas = 0;
      for (const ponta of pontas) {
        let resposta;
        try {
          resposta = await registrarDecisao(conciliacao.id, chaveDaLinha(ponta), "valor_do_banco_desfeito");
        } catch {
          resposta = { ok: false, status: 0, erro: SEM_SERVIDOR } as const;
        }
        if (!resposta.ok) {
          if (resposta.status === 401) roteador.push("/login");
          if (desfeitas === 0 && recusaConfirmada(resposta.status)) {
            recarregar();
            return resposta.erro;
          }
          // Sem resposta, só a releitura diz se o backend gravou.
          const relidas = await relerLinhasDoAceite();
          recarregar();
          const { aviso, erro } = depoisDoDesfazerInterrompido(pontas, relidas, resposta.erro);
          setAviso(aviso);
          return erro;
        }
        desfeitas++;
      }
      setAviso(pontas.length > 1 ? "Aceite desfeito nas duas pontas." : "Aceite desfeito.");
      recarregar();
      return null;
    });
  }

  return (
    <div>
      <Cabecalho
        titulo={linha.descricao}
        sobretitulo={
          <>
            {rotuloComDecisao(status.rotulo, situacaoDaLinha(linha, conciliacao.rodada ?? 1))}
            {posicao === -1
              ? null
              : ` · item ${String(posicao + 1).padStart(2, "0")} de ${emAberto.length}`}
          </>
        }
        acoes={
          <>
          {painel ? (
            <NavegacaoDoPainel
              anterior={anterior && caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId, anterior.id)}
              proxima={proxima && caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId, proxima.id)}
              paginaInteira={caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId, linha.id)}
            />
          ) : (
          <Link
            href={caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId)}
            className="btn btn-secondary"
          >
            {/* "Ignorar por ora" prometia uma decisão que nada grava: é só voltar */}
            Voltar para a conciliação
          </Link>
          )}
          {/* no mock, aceitar é na hora, quando o banco tem a linha; com dado do backend (backend #217), só em
              "Valor diverge" e com o formulário que mostra as duas linhas que vão juntas */}
          {podeAceitar && !aceitando && (
            <button type="button" className="btn btn-primary" onClick={real ? () => setAceitando(true) : aceitar}>
              Aceitar valor do banco
            </button>
          )}
          {/* aberto por cima da comparação, o aviso dela já está à vista */}
          {real && !painel && <AvisoDeContaInativa className="espia-aviso" />}
          {podeMexerNoValor && temDecisaoDoValor && presaPelaAprovacao && (
            <p className="espia-aviso">
              {`Aprovado por ${linha.decisao?.aprovadaPor}: para desfazer o aceite, quem aprovou desfaz a aprovação na comparação.`}
            </p>
          )}
          {podeMexerNoValor && temDecisaoDoValor && !presaPelaAprovacao && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={enviando}
              aria-busy={enviando || undefined}
              onClick={desfazerNoBackend}
            >
              Desfazer aceite
            </button>
          )}
          </>
        }
      />

      <div className="det-corpo">
        {real && aceitando && (
          <form className="espia-decisao" onSubmit={aceitarNoBackend} noValidate aria-label="Aceitar o valor do banco">
            <strong>{linhaDoPar ? "Aceitar o valor do banco juntando estas duas linhas" : "Aceitar o valor do banco só nesta linha"}</strong>
            <ul className="espia-aviso">
              {pontaDoBanco && (
                <li>{`Banco: ${pontaDoBanco.descricao} · ${pontaDoBanco.data} · ${formatarMoeda(pontaDoBanco.valorBanco ?? 0)}`}</li>
              )}
              {pontaDoSistema && (
                <li>
                  {`Sistema: ${pontaDoSistema.descricaoSistema ?? pontaDoSistema.descricao} · ${pontaDoSistema.dataSistema ?? pontaDoSistema.data} · ${formatarMoeda(pontaDoSistema.valorSistema ?? 0)}`}
                </li>
              )}
            </ul>
            {!linhaDoPar && <p className="espia-aviso">Sem par à vista do outro lado: só esta ponta fica com o valor aceito.</p>}
            <div className="field">
              <label htmlFor={idObservacao}>Observação (opcional)</label>
              <textarea
                id={idObservacao}
                ref={campoDaObservacao}
                className="input"
                rows={2}
                maxLength={1000}
                value={observacao}
                disabled={enviando}
                aria-describedby={erro ? idErro : undefined}
                onChange={(evento) => setObservacao(evento.target.value)}
              />
            </div>
            {erro && <MensagemErro id={idErro}>{erro}</MensagemErro>}
            <div className="cfg-form-botoes">
              <button type="submit" className="btn btn-primary" disabled={enviando} aria-busy={enviando || undefined}>
                Confirmar
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={enviando}
                onClick={() => {
                  setAceitando(false);
                  setErro(null);
                }}
              >
                Voltar
              </button>
            </div>
          </form>
        )}
        {!aceitando && erro && <MensagemErro id={idErro}>{erro}</MensagemErro>}
        {aviso && (
          <p role="status" className="vg-nota">
            {aviso}
          </p>
        )}
        <Reveal className="det-comparacao" tutorial="lados">
          <CartaoExtrato
            titulo="Extrato do banco"
            marca="Fonte da verdade"
            marcaClasse="folha-etiqueta"
            valor={valorBanco}
            campos={linha.camposBanco ?? (par?.lado === "banco" ? par.campos : undefined)}
            origem="banco"
            diverge={!resolvida}
          />
          <div className="det-delta">
            <div className="det-delta-linha" />
            <div className="det-delta-valor" data-resolvida={resolvida || undefined}>
              {/* o Δ do design vai sem símbolo de moeda; formatar o número direto evita
                  depender do espaço não-quebrável que o formato de moeda insere */}
              {/* o lote conciliado por soma (backend #131) tem uma ponta só, e está resolvido: o centro diz o lote */}
              {linha.grupo
                ? cabecalhoDoGrupo(linha.grupo)
                : delta === null
                  ? "sem par"
                  : `Δ ${delta.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            </div>
            <div className="det-delta-linha" />
          </div>
          <CartaoExtrato
            titulo="Extrato do sistema"
            marca={
              estaResolvida(linha.status)
                ? "Conciliado"
                : aceito
                  ? "Valor do banco aceito"
                  : justificada
                    ? "Justificada"
                    : aguardando
                      ? "Aguardando aprovação"
                      : "Precisa de ajuste"
            }
            marcaClasse={
              resolvida
                ? "selo selo-ok"
                : justificada
                  ? "selo"
                  : aguardando
                    ? "selo selo-atencao"
                    : "selo selo-risco"
            }
            valor={valorSistema}
            campos={linha.camposSistema ?? (par?.lado === "sistema" ? par.campos : undefined)}
            origem="sistema"
            diverge={!resolvida}
          />
        </Reveal>
        {/* justificada num lote (backend #237): a linha diz que não foi sozinha; o valor aceito, que foi com o par */}
        {(justificada || aguardando || aceito) && juntoComOutras(linha.decisao) && <p className="vg-nota">{juntoComOutras(linha.decisao)}</p>}

        {/* Com dado do backend, a linha chega com o porquê: a regra que casou ou,
            quando o backend gerar na conciliação (backend#28), a explicação da
            divergência. Sem ele, a divergência é explicada sob pedido, pelo
            POST /explicacoes; o key zera o estado ao trocar de linha. */}
        {!linha.explicacao && real && !estaResolvida(linha.status) && (
          <Reveal delay={0.08}>
            <ExplicacaoDaDivergencia
              key={linha.id}
              linhaId={linha.id}
              voltarPara={caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId)}
            />
          </Reveal>
        )}

        {linha.explicacao && (
          <Reveal delay={0.08} className="det-causa" tutorial="causa">
            <InkHover style={{ flex: "none" }}>
              <Image
                src="/mascotes/mascote-lupa.png"
                alt="Mascote Ledgr com a lupa"
                width={977}
                height={1122}
                sizes="130px"
                className="det-causa-mascote"
              />
            </InkHover>
            <div className="det-causa-corpo">
              <h6 style={{ margin: "0 0 8px" }}>
                O que provavelmente aconteceu
              </h6>
              {linha.causa && <div className="det-causa-titulo">{linha.causa}</div>}
              {/* os Termos prometem o selo em todo texto escrito pela IA */}
              {linha.explicacaoPorIa && <SeloIa />}
              <p className="det-causa-texto">{linha.explicacao}</p>
              {/* os fatos calculados pelo backend (#196), abaixo do texto da IA; só com dado do backend e divergente */}
              {real && !estaResolvida(linha.status) && <DetalhesDaLinha key={linha.id} linhaId={linha.id} />}
            </div>
          </Reveal>
        )}

        {linha.cronico && linha.cronico.length > 0 && (
          /* aberto por padrão: é a leitura que muda o que você faz a seguir */
          <Reveal delay={0.16}>
            <details className="det-cronico recolhivel" open>
              <summary className="recolhivel-titulo">
                <span>
                  <span
                    className="det-kicker"
                    style={{ display: "block", marginBottom: 6 }}
                  >
                    Crônico, não pontual
                  </span>
                  <span className="font-titulo" style={{ fontSize: 21, fontWeight: 600, lineHeight: 1.26 }}>
                    O mesmo fornecedor divergiu nos {linha.cronico.length} últimos meses.
                  </span>
                </span>
              </summary>
              <div style={{ borderTop: "1px solid var(--color-divider)" }}>
                {linha.cronico.map((mes) => (
                  <div key={mes.mes} className="det-cronico-linha">
                    <span className="det-cronico-mes">{mes.mes}</span>
                    <span className="det-cronico-num">{formatarMoeda(mes.valorBanco)}</span>
                    <span style={{ flex: "none", fontSize: "var(--texto-corpo)", color: "var(--texto-apagado)" }}>
                      contra
                    </span>
                    <span className="det-cronico-num" style={{ color: "var(--color-risco-700)" }}>
                      {formatarMoeda(mes.valorSistema)}
                    </span>
                    <span className="det-cronico-nota">
                      diferença de {formatarMoeda(Math.abs(mes.valorBanco - mes.valorSistema))} ·{" "}
                      {mes.nota}
                    </span>
                  </div>
                ))}
              </div>
            </details>
          </Reveal>
        )}

        {/* fechado por padrão: procedência é consulta, não leitura de rotina */}
        <Reveal delay={0.16}>
          <details className="recolhivel">
            <summary className="recolhivel-titulo">
              <span className="font-titulo" style={{ fontSize: 22, fontWeight: 600 }}>
                Histórico do lançamento
              </span>
            </summary>
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 130 }}>Quando</th>
                  <th>Evento</th>
                  <th style={{ width: 150, textAlign: "right" }}>Origem</th>
                </tr>
              </thead>
              <tbody>
                {/* as decisões entram depois do que veio dos extratos; conferir, desfazer e
                    conferir de novo no mesmo minuto dá eventos iguais, daí o índice na chave */}
                {historicoDaLinha(linha, conciliacao.rodada ?? 1, estado.rodada?.executadaEm).map((evento, indice) => (
                  <tr key={`${indice}-${evento.evento}`}>
                    <td className="dash-celula-fraca">{evento.quando}</td>
                    <td>{evento.evento}</td>
                    <td className="dash-celula-fraca" style={{ textAlign: "right" }}>
                      {evento.origem ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </Reveal>

        {desfazivel && (
          <div className="desfazer" role="status">
            <span className="desfazer-texto">
              Valor do banco aceito. <strong>{linha.descricao}</strong> agora está conciliado em{" "}
              {formatarMoeda(linha.valorBanco ?? 0)}.
            </span>
            <button type="button" className="btn btn-primary" onClick={desfazer}>
              Desfazer
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setDesfazivel(null)}
            >
              Pronto
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * O cabeçalho do detalhe dentro do painel: a comparação já está atrás, então "voltar" é fechar
 * (o histórico do navegador desfaz a abertura) e as setas trocam a linha no lugar, sem empilhar
 * cada uma no histórico. "Abrir em página inteira" é um link comum: a navegação inteira não é
 * interceptada e abre a página de sempre.
 */
function NavegacaoDoPainel({
  anterior,
  proxima,
  paginaInteira,
}: {
  anterior: string | null;
  proxima: string | null;
  paginaInteira: string;
}) {
  const router = useRoteador();
  const empresa = useEmpresaAtiva();
  return (
    <div className="painel-nav">
      {anterior ? (
        <Link href={anterior} replace className="btn btn-ghost painel-nav-icone" aria-label="Divergência anterior">
          <ChevronLeft size={18} aria-hidden="true" />
        </Link>
      ) : (
        <button type="button" className="btn btn-ghost painel-nav-icone" aria-label="Divergência anterior" disabled>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
      )}
      {proxima ? (
        <Link href={proxima} replace className="btn btn-ghost painel-nav-icone" aria-label="Próxima divergência">
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      ) : (
        <button type="button" className="btn btn-ghost painel-nav-icone" aria-label="Próxima divergência" disabled>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      )}
      <a href={comEmpresa(empresa?.id ?? "", paginaInteira)} className="btn btn-ghost">
        Abrir em página inteira
      </a>
      <button type="button" className="btn btn-ghost painel-nav-icone" aria-label="Fechar" onClick={() => router.back()}>
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
