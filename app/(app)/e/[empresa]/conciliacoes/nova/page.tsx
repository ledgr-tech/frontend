"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import LinkDoApp from "@/lib/link-do-app";
import { useSearchParams } from "next/navigation";
import { useRoteador } from "@/lib/roteador";
import { TransicaoEntrePaginas } from "../../../../../transicao-de-tela";
import { useEmpresaAtiva, useEmpresasDaConta } from "@/lib/empresa-ativa";
import { ArrowRight, Check, Link2, Scale, ShieldCheck } from "lucide-react";
import { useAvisoAoSair } from "@/lib/aviso-ao-sair";
import { caminhoDaConciliacao } from "@/lib/caminhos";
import { abrirConfiguracoes, avisarConciliacaoMudou, avisarMascote, TOLERANCIA_SALVA } from "@/lib/eventos";
import { comEmpresa, ehUuid } from "@/lib/rotas";
import { extratoGrandeDemais, TAMANHO_MAXIMO_UPLOAD_BYTES } from "@/lib/limite-de-upload";
import { colunasLembradas, lembrarColunas, type EscolhaDeColunas } from "@/lib/colunas-do-csv";
import {
  carregarContextoDoReenvio,
  carregarRegras,
  conciliar,
  descartarExtrato,
  type ContextoDoReenvio,
  type Falha,
  type Resultado,
  type SituacaoExtrato,
  verificarNovaVersao,
} from "../acoes";
import {
  aguardarProcessamento,
  conferirCsv,
  DEMORA_PROCESSAMENTO,
  type EnvioConfirmado,
  ERRO_SEM_RESPOSTA,
  marcarEtapa,
  motivoDaRecusa,
  mesmoArquivo,
  segurarEtapa,
  enviarSeNecessario,
  type Enviados,
  type Etapa,
  type Origem,
  type Pendente,
} from "../envio";
import { CartaoDaIaNoReenvio, ImportacaoInterrompida, ImportarDoSistema, PlanosBloqueados } from "./pedacos";
import { LinhasNaoLidas } from "../linhas-nao-lidas";
import {
  AvisoDeContaInativa,
  useAssinatura,
  useCobranca,
  useContaInativa,
  useDemonstracao,
  useEmail,
  useIntegracaoSistemaHabilitada,
} from "../../conta";
import { bloqueiaConciliacao, type PrecoDoPlano } from "@/lib/assinatura";
import { carregarPrecos } from "../../assinatura/acoes";
import { Cabecalho } from "../../cabecalho";
import { FalhaAoCarregar } from "../../falha-ao-carregar";
import { tituloDaCompetencia } from "../../fechamentos/fechamento";
import { periodosSemDiaEmComum } from "../../saldo";
import { FolhaDeExtrato } from "../folha-de-extrato";
import { Palco } from "../palco";
import { importarViaIa, type FalhaDaImportacao } from "./ia/acoes";
import { ErrosImportacaoIa } from "./ia/erros-importacao-ia";
import { Guia, type Passo } from "./guia";

export default function NovaConciliacaoPage() {
  const parametros = useSearchParams();
  // outro par na mesma rota (?banco=&sistemaAnterior=) é outra tela: sem a key, o contexto e os arquivos
  // do par anterior ficariam valendo até a leitura do novo terminar
  const empresa = useEmpresaAtiva();
  const chave = JSON.stringify([empresa?.id, parametros?.get("banco"), parametros?.get("sistemaAnterior"), parametros?.get("sistema")]);
  return <NovaConciliacao key={chave} />;
}

function NovaConciliacao() {
  const router = useRoteador();
  // a importação via IA confirmada leva para cá com o id do extrato do sistema já criado (?sistema=):
  // a folha do sistema vem pronta e só falta o banco
  const parametros = useSearchParams();
  const idDaIa = parametros?.get("sistema") ?? null;
  // a nova versão do extrato do sistema chega com o banco e o sistema anterior (?banco=&sistemaAnterior=);
  // o resto do contexto vem do servidor por esses ids. Um deles inválido cai na Nova conciliação normal.
  const bancoDoReenvio = parametros?.get("banco") ?? null;
  const anteriorDoReenvio = parametros?.get("sistemaAnterior") ?? null;
  const emReenvio =
    bancoDoReenvio !== null && anteriorDoReenvio !== null && ehUuid(bancoDoReenvio) && ehUuid(anteriorDoReenvio);
  const sistemaDaIa = !emReenvio && idDaIa !== null && ehUuid(idDaIa) ? idDaIa : null;
  const [arquivoBanco, setArquivoBanco] = useState<File | null>(null);
  const [arquivoSistema, setArquivoSistema] = useState<File | null>(null);
  const [etapa, setEtapa] = useState<Etapa>("ocioso");
  const [erro, setErro] = useState<string | null>(null);
  // PDF na folha do envio padrão: o recado aponta Importar via IA, e o outro lado já escolhido fica
  const [pdfRecusado, setPdfRecusado] = useState(false);
  // o JSON do reenvio que o backend recusou (422), com os erros por lançamento
  const [erroIa, setErroIa] = useState<FalhaDaImportacao | null>(null);
  // o contexto do reenvio: null enquanto carrega; a falha vira a tela de falha, com "Tentar de novo"
  const [contexto, setContexto] = useState<Resultado<ContextoDoReenvio> | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const assinatura = useAssinatura();
  const cobranca = useCobranca();
  const inativa = useContaInativa();
  const empresaAtiva = useEmpresaAtiva();
  const empresas = useEmpresasDaConta();
  // o backend recusou a conciliação pelo plano (402): o texto dele vai no lugar do envio
  const [recusa, setRecusa] = useState<string | null>(null);
  const [precos, setPrecos] = useState<PrecoDoPlano[] | null>(null);
  const [pendente, setPendente] = useState<(Pendente & { lembradas: EscolhaDeColunas | null }) | null>(null);
  const integracaoHabilitada = useIntegracaoSistemaHabilitada();
  // a conta de demonstração é de todo visitante: sem dono, as colunas do CSV não são guardadas nem lidas
  const email = useEmail();
  const dono = useDemonstracao() ? "" : email;
  // os dois extratos estão lidos, mas algum veio em parte ou eles não têm nenhum dia em comum (`periodos`,
  // #676): a conciliação espera a pessoa decidir.
  // `enviados` são os que esta tentativa subiu (nunca o banco mantido da nova versão nem o sistema da IA)
  const [parcial, setParcial] = useState<{
    banco: string;
    sistema: string;
    enviados: string[];
    lidosEmParte: SituacaoExtrato[];
    periodos: Record<Origem, string> | null;
  } | null>(null);
  // a tolerância que esta conciliação vai usar; sem resposta (404, erro), a linha não aparece
  const [toleranciaDias, setToleranciaDias] = useState<number | null>(null);
  // depois do primeiro envio, as folhas só voltam quando o envio falha: aí elas sobem com fade, em vez
  // de trocar de supetão com o palco (na chegada à tela, quem anima é a troca de telas)
  const [jaEnviou, setJaEnviou] = useState(false);
  // para o laço de consulta se a pessoa sair da tela no meio do processamento
  const vivo = useRef(true);
  // trava também os cliques que chegam antes do próximo render: o envio sobe arquivos e não tem volta
  const emAndamento = useRef(false);
  const enviados = useRef<Enviados>({});
  const conferidos = useRef(new WeakSet<File>());
  // quando a etapa do palco começou: cada uma fica um mínimo na tela (segurarEtapa)
  const inicioDaEtapa = useRef(0);

  /** Devolve false se a pessoa saiu da tela durante a espera: aí nada mais sobe nem concilia. */
  async function passarPara(proxima: Etapa) {
    await segurarEtapa(inicioDaEtapa);
    if (!vivo.current) return false;
    marcarEtapa(inicioDaEtapa);
    setEtapa(proxima);
    return true;
  }

  useEffect(() => {
    vivo.current = true;
    void carregarRegras()
      .then((regras) => {
        if (vivo.current && regras.ok) setToleranciaDias(regras.dados.toleranciaDias);
      })
      .catch(() => {});
    // "Mudar" abre Configurações por cima desta tela: o que se salva lá aparece aqui
    const aoSalvar = (evento: Event) => setToleranciaDias((evento as CustomEvent<number>).detail);
    window.addEventListener(TOLERANCIA_SALVA, aoSalvar);
    return () => {
      vivo.current = false;
      window.removeEventListener(TOLERANCIA_SALVA, aoSalvar);
    };
  }, []);

  useEffect(() => {
    if (!emReenvio) return;
    // baixa junto com a leitura do extrato, para o cartão não empurrar a tela depois dela
    void CartaoDaIaNoReenvio.preparar().catch(() => undefined);
    let viva = true;
    carregarContextoDoReenvio(bancoDoReenvio, anteriorDoReenvio)
      .then((lido) => viva && setContexto(lido))
      .catch(() => viva && setContexto({ ok: false, status: 0, erro: ERRO_SEM_RESPOSTA }));
    return () => {
      viva = false;
    };
  }, [emReenvio, bancoDoReenvio, anteriorDoReenvio, tentativa]);

  // sessão expirada ao ler o contexto: de volta ao login, como nos envios
  const sessaoExpirada = contexto !== null && !contexto.ok && contexto.status === 401;
  useEffect(() => {
    if (sessaoExpirada) router.push("/login");
  }, [sessaoExpirada, router]);

  // o contexto lido, com os ids que o pediram
  const reenvio =
    emReenvio && contexto?.ok ? { banco: bancoDoReenvio, sistemaAnterior: anteriorDoReenvio, ...contexto.dados } : null;

  function escolher(origem: Origem, arquivo: File) {
    setErro(null);
    setErroIa(null);
    setPdfRecusado(false);
    delete enviados.current[origem];
    if (origem === "banco") setArquivoBanco(arquivo);
    else setArquivoSistema(arquivo);
  }

  function recusarPdf() {
    setErro(null);
    setErroIa(null);
    setPdfRecusado(true);
  }

  function falhar(falha: Falha) {
    // 401 é sessão expirada: de volta pro login, em vez de um erro na tela
    if (falha.status === 401) {
      router.push("/login");
      return;
    }
    setEtapa("ocioso");
    setErro(falha.erro);
  }

  /**
   * O CSV passa pelas regras do backend antes de subir. Devolve true se pode
   * subir como está; senão abre a importação interrompida ou mostra o erro.
   */
  async function conferir(arquivo: File, origem: Origem): Promise<boolean> {
    if (conferidos.current.has(arquivo)) return true;
    const conferido = await conferirCsv(arquivo, origem);
    if (!vivo.current) return false;
    if (conferido.pronto) {
      conferidos.current.add(arquivo);
      return true;
    }
    if ("erro" in conferido) setErro(conferido.erro);
    else {
      const lembradas = await colunasLembradas(dono, empresaAtiva?.id ?? "", conferido.pendente.analise);
      if (vivo.current) setPendente({ ...conferido.pendente, lembradas });
    }
    return false;
  }

  async function conciliarExtratos(banco = arquivoBanco, sistema = arquivoSistema) {
    // no reenvio o banco não sobe: ele já está no Ledgr
    if (emAndamento.current || (!banco && !reenvio) || (!sistema && !sistemaDaIa)) return;
    if (banco && sistema && mesmoArquivo(banco, sistema)) {
      setErro(ARQUIVOS_IGUAIS);
      return;
    }

    const grande = [banco, sistema].find((arquivo) => arquivo && arquivo.size > TAMANHO_MAXIMO_UPLOAD_BYTES);
    if (grande) {
      // sem isso, o arquivo inteiro sobe só pra requisição ser recusada no caminho
      setErro(extratoGrandeDemais(grande.name));
      return;
    }

    emAndamento.current = true;
    setErro(null);
    setErroIa(null);
    setJaEnviou(true);
    marcarEtapa(inicioDaEtapa);
    setEtapa("conferindo");

    try {
      // rodada que já passou ou mês fechado: recusa antes de subir qualquer arquivo, CSV ou JSON
      if (reenvio && sistema) {
        const alvo = await verificarNovaVersao(reenvio.banco, reenvio.sistemaAnterior);
        if (!vivo.current) return;
        if (!alvo.ok) return falhar(alvo);
      }
      // o JSON do sistema vira rascunho para conferir antes de entrar (#347); só o reenvio o aceita
      if (reenvio && sistema && /\.json$/i.test(sistema.name)) {
        await revisarJson(sistema, reenvio);
        return;
      }
      // nada sobe antes de os dois estarem prontos: extrato órfão no backend não tem volta
      if ((banco && !(await conferir(banco, "banco"))) || (sistema && !(await conferir(sistema, "sistema")))) {
        setEtapa("ocioso");
        return;
      }
      if (!(await passarPara("enviando"))) return;
      await enviarEConciliar(banco, sistema);
    } catch {
      setEtapa("ocioso");
      setErro(ERRO_SEM_RESPOSTA);
    } finally {
      emAndamento.current = false;
    }
  }

  async function revisarJson(escolhido: File, origem: { banco: string; sistemaAnterior: string }) {
    if (!(await passarPara("enviando"))) return;
    const dados = new FormData();
    dados.append("arquivo", escolhido);
    const resultado = await importarViaIa(dados);
    if (!vivo.current) return;
    if (!resultado.ok) {
      if (resultado.erros.length && resultado.status !== 401) {
        setErroIa(resultado);
        setEtapa("ocioso");
        return;
      }
      return falhar(resultado);
    }
    // o palco fica até a tela de conferência abrir
    await segurarEtapa(inicioDaEtapa);
    if (!vivo.current) return;
    router.push(
      `/conciliacoes/nova/ia/${resultado.dados.importacaoId}?${new URLSearchParams({ banco: origem.banco, sistemaAnterior: origem.sistemaAnterior })}`,
    );
  }

  /** Mapeamento confirmado: troca o arquivo pelo reescrito e continua de onde parou. */
  function retomar(reescrito: File, escolha: EscolhaDeColunas) {
    if (!pendente) return;
    void lembrarColunas(dono, empresaAtiva?.id ?? "", pendente.analise, escolha);
    const banco = pendente.origem === "banco" ? reescrito : arquivoBanco;
    const sistema = pendente.origem === "sistema" ? reescrito : arquivoSistema;
    // as linhas não lidas vão no fim dele: conferido de novo, voltaria ao mapeamento
    conferidos.current.add(reescrito);
    setArquivoBanco(banco);
    setArquivoSistema(sistema);
    setPendente(null);
    void conciliarExtratos(banco, sistema);
  }

  function subirOutro() {
    if (!pendente) return;
    if (pendente.origem === "banco") setArquivoBanco(null);
    else setArquivoSistema(null);
    setPendente(null);
  }

  async function enviarEConciliar(arquivoBanco: File | null, arquivoSistema: File | null) {
    const banco: Resultado<EnvioConfirmado> | null = arquivoBanco
      ? await enviarSeNecessario(arquivoBanco, "banco", enviados.current, () => vivo.current)
      : { ok: true as const, dados: { extratoId: reenvio?.banco ?? "" } };
    if (!vivo.current || !banco) return;
    if (!banco.ok) return falhar(banco);
    // o sistema da importação via IA já é um extrato lido: só o banco sobe e espera
    const sistema: Resultado<EnvioConfirmado> | null = arquivoSistema
      ? await enviarSeNecessario(arquivoSistema, "sistema", enviados.current, () => vivo.current)
      : { ok: true as const, dados: { extratoId: sistemaDaIa ?? "" } };
    if (!vivo.current || !sistema) return;
    if (!sistema.ok) return falhar(sistema);

    if (!(await passarPara("processando"))) return;
    // o lado que não subiu agora (o banco mantido, o sistema da IA) já está lido: vem só pelo período dele.
    // Se essa leitura falha, a conciliação para com o erro, em vez de seguir sem a conferência
    const situacoes = await Promise.all([
      banco.dados.leitura ?? aguardarProcessamento(banco.dados.extratoId, () => vivo.current),
      sistema.dados.leitura ?? aguardarProcessamento(sistema.dados.extratoId, () => vivo.current),
    ]);

    if (!vivo.current) return;
    const lidos: SituacaoExtrato[] = [];
    for (const situacao of situacoes) {
      if (situacao === null) {
        setEtapa("ocioso");
        setErro(DEMORA_PROCESSAMENTO);
        return;
      }
      if ("ok" in situacao) return falhar(situacao);
      if (situacao.status === "erro") {
        setEtapa("ocioso");
        setErro(motivoDaRecusa(situacao));
        return;
      }
      lidos.push(situacao);
    }
    const [doBanco, doSistema] = lidos;
    const periodos = periodosSemDiaEmComum(doBanco, doSistema);
    const lidosEmParte = [...(arquivoBanco ? [doBanco] : []), ...(arquivoSistema ? [doSistema] : [])].filter(
      (situacao) => situacao.status === "concluido_com_erros",
    );
    if (lidosEmParte.length > 0 || periodos) {
      // conciliar com linhas de fora ou com o mês errado não tem volta do lado do banco (não há nova versão dele nem
      // rota para apagar a conciliação): ela só nasce depois da decisão, e continuar reaproveita os uploads
      setParcial({
        banco: banco.dados.extratoId,
        sistema: sistema.dados.extratoId,
        enviados: [...(arquivoBanco ? [banco.dados.extratoId] : []), ...(arquivoSistema ? [sistema.dados.extratoId] : [])],
        lidosEmParte,
        periodos,
      });
      setEtapa("ocioso");
      return;
    }
    avisarMascote("extrato-lido");
    await concluir(banco.dados.extratoId, sistema.dados.extratoId);
  }

  async function concluir(bancoId: string, sistemaId: string) {
    if (!(await passarPara("conciliando"))) return;
    const resultado = await conciliar(bancoId, sistemaId);
    if (!vivo.current) return;
    // com a cobrança desligada não há planos a oferecer: o 402 (um limite) é um erro como os outros
    if (!resultado.ok && resultado.status === 402 && cobranca) {
      setEtapa("ocioso");
      setRecusa(resultado.erro);
      return;
    }
    if (!resultado.ok) return falhar(resultado);
    avisarConciliacaoMudou();

    // A listagem do resultado parte do extrato do banco (o do sistema seria
    // ambíguo, porque pode ter sido conciliado com vários extratos de banco), e
    // o do sistema vai junto para filtrar só as linhas deste par.
    await segurarEtapa(inicioDaEtapa);
    if (!vivo.current) return;
    router.push(caminhoDaConciliacao(bancoId, sistemaId));
  }

  async function continuarMesmoAssim() {
    if (!parcial || emAndamento.current) return;
    emAndamento.current = true;
    setErro(null);
    try {
      await concluir(parcial.banco, parcial.sistema);
    } catch {
      setEtapa("ocioso");
      setErro(ERRO_SEM_RESPOSTA);
    } finally {
      emAndamento.current = false;
    }
  }

  function voltarParaCorrigir() {
    if (!parcial) return;
    // o arquivo lido em parte sai da folha, à espera do corrigido; o outro fica, e a próxima tentativa
    // sobe os dois de novo: os desta tentativa saem de Extratos (backend #185). Sem esperar e sem erro na
    // tela: se o descarte falha, o extrato só fica em Extratos, como antes
    enviados.current = {};
    for (const id of parcial.enviados) void descartarExtrato(id).catch(() => undefined);
    if (parcial.periodos) {
      // não dá para saber qual é o do período errado: as folhas ficam, e a pessoa troca a errada. No reenvio o
      // banco é o da comparação, então o errado é o do sistema
      if (reenvio) setArquivoSistema(null);
    } else {
      for (const { origem } of parcial.lidosEmParte) {
        if (origem === "banco") setArquivoBanco(null);
        else setArquivoSistema(null);
      }
    }
    setParcial(null);
    setErro(null);
  }

  const sistemaPronto = arquivoSistema !== null || sistemaDaIa !== null;
  const bancoPronto = arquivoBanco !== null || reenvio !== null;
  const excedente = [arquivoBanco, arquivoSistema].find((a) => a && a.size > TAMANHO_MAXIMO_UPLOAD_BYTES);
  const duplicados = Boolean(arquivoBanco && arquivoSistema && mesmoArquivo(arquivoBanco, arquivoSistema));
  const aviso = excedente ? extratoGrandeDemais(excedente.name) : duplicados ? ARQUIVOS_IGUAIS : erro;
  // a importação via IA abre outra página (#260): o arquivo já escolhido não vai junto
  const avisoDoArquivoNaIa =
    arquivoBanco && arquivoSistema
      ? "Os extratos que você já escolheu não vão junto: Importar via IA abre outra página."
      : arquivoBanco
        ? "O extrato do banco que você já escolheu não vai junto: Importar via IA abre outra página."
        : arquivoSistema
          ? "O extrato do sistema que você já escolheu não vai junto: Importar via IA abre outra página."
          : null;
  const podeConciliar = bancoPronto && sistemaPronto && !excedente && !duplicados;
  const ocupado = etapa !== "ocioso";
  const prontos = (bancoPronto ? 1 : 0) + (sistemaPronto ? 1 : 0);
  const falta = excedente
    ? "Troque o arquivo acima de 4 MB."
    : duplicados
      ? ARQUIVOS_IGUAIS
      : !bancoPronto && !sistemaPronto
        ? "Envie os dois extratos para conciliar."
        : !bancoPronto
          ? "Falta o extrato do banco."
          : "Falta o extrato do sistema.";

  // teste acabado ou assinatura encerrada (backend #180), ou o 402 do backend: os planos no lugar do envio
  const bloqueada = (assinatura !== null && bloqueiaConciliacao(assinatura.situacao)) || recusa !== null;
  useAvisoAoSair(!bloqueada && (arquivoBanco !== null || arquivoSistema !== null));

  // os preços da Stripe, os mesmos da Assinatura, só quando a tela bloqueia
  useEffect(() => {
    if (!bloqueada) return;
    let viva = true;
    void carregarPrecos()
      .then((lidos) => viva && setPrecos(lidos))
      .catch(() => {});
    return () => {
      viva = false;
    };
  }, [bloqueada]);

  if (pendente) {
    return (
      <div style={{ padding: "36px 0 64px" }}>
        <ImportacaoInterrompida
          nome={pendente.arquivo.name}
          origem={pendente.origem}
          analise={pendente.analise}
          lembradas={pendente.lembradas}
          onPronto={retomar}
          onOutroArquivo={subirOutro}
        />
      </div>
    );
  }

  if (bloqueada) {
    return (
      <div className="nova-tela">
        <Cabecalho titulo="Nova conciliação" contexto={[]} />
        <div className="nova-corpo">
          <PlanosBloqueados motivo={recusa ?? undefined} situacao={assinatura?.situacao} precos={precos} />
        </div>
      </div>
    );
  }

  if (emReenvio && !reenvio) {
    const voltar = { href: caminhoDaConciliacao(bancoDoReenvio, anteriorDoReenvio), rotulo: "Voltar à comparação" };
    return (
      <div className="nova-tela">
        <Cabecalho titulo="Nova versão do extrato do sistema" contexto={[]} />
        {contexto && !contexto.ok && !sessaoExpirada ? (
          <FalhaAoCarregar
            oQue="a comparação de origem"
            status={contexto.status}
            // 404 e 409 (rodada vencida) têm causa própria: tentar de novo não muda nada
            texto={contexto.status === 404 || contexto.status === 409 ? contexto.erro : undefined}
            voltar={voltar}
            tentar={() => {
              setContexto(null);
              setTentativa((n) => n + 1);
            }}
          />
        ) : (
          <p role="status" className="nova-apagado" style={{ padding: "48px 0" }}>
            Carregando a comparação…
          </p>
        )}
      </div>
    );
  }

  // continuar troca a decisão pelo palco; se a conciliação falha, ela volta com o motivo, sem reenviar
  if (parcial && !ocupado) {
    return (
      <div style={{ padding: "36px 0 64px" }}>
        <div className="importacao">
          <div>
            <h1 className="importacao-titulo">
              {parcial.periodos ? "Os extratos são de períodos diferentes" : "Nem todas as linhas foram lidas"}
            </h1>
            <p className="importacao-texto">
              {parcial.periodos && "Os períodos não têm nenhum dia em comum. Isso pode gerar divergências na conciliação. "}
              {parcial.lidosEmParte.length > 0 &&
                `${reenvio ? "A nova rodada" : "A conciliação"} usará somente as linhas válidas. `}
              {!parcial.periodos
                ? "Volte para corrigir o arquivo ou confirme que deseja continuar sem as linhas rejeitadas. "
                : sistemaDaIa
                  ? "Volte para trocar o extrato do banco. Para trocar o do sistema, faça uma nova importação. "
                  : "Você pode voltar para trocar o arquivo ou conciliar mesmo assim. "}
              {reenvio
                ? "Se sair desta tela sem escolher, o arquivo enviado fica em Extratos, sem conciliação."
                : "Se sair desta tela sem escolher, os dois arquivos ficam em Extratos, sem conciliação."}
            </p>
          </div>
          {parcial.periodos && (
            <p role="alert" className="selo selo-risco nova-versao-erro">
              {`Banco: ${parcial.periodos.banco}. Sistema: ${parcial.periodos.sistema}.`}
            </p>
          )}
          {parcial.lidosEmParte.map(({ origem, erros }) => (
            <LinhasNaoLidas key={origem} origem={origem} erros={erros} />
          ))}
          {erro && (
            <p role="alert" className="selo selo-risco nova-versao-erro">
              {erro}
            </p>
          )}
          <div className="importacao-acoes">
            {/* o foco vai para a saída que não concilia: um Enter a mais não concilia sem a pessoa ler */}
            <button type="button" className="btn btn-secondary" autoFocus onClick={voltarParaCorrigir}>
              Voltar para corrigir
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void continuarMesmoAssim()}>
              {parcial.periodos ? "Conciliar mesmo assim" : "Continuar com linhas válidas"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="nova-tela">
      {/* o mês só se sabe depois de ler as datas dos extratos: a linha diz de onde ele vai sair */}
      <Cabecalho
        titulo={reenvio ? "Nova versão do extrato do sistema" : "Nova conciliação"}
        contexto={
          reenvio
            ? [
                tituloDaCompetencia(reenvio.competencia),
                `rodada ${reenvio.rodada}, com o mesmo extrato do banco`,
              ]
            : ["o mês sai das datas do extrato"]
        }
      />

      {/* em cima de tudo, perto de onde a pessoa acabou de soltar ou clicar */}
      {pdfRecusado && !reenvio ? (
        <p role="alert" className="selo selo-risco nova-erro">
          {/* .selo é inline-flex: sem o span, o link vira coluna no meio da frase */}
          <span>
            O PDF não entra neste envio. Use{" "}
            {/* página inteira: o painel da linha intercepta /conciliacoes/nova/ia (#260) */}
            <a href={comEmpresa(empresaAtiva?.id ?? "", "/conciliacoes/nova/ia")}>Importar via IA</a>
            {" "}para transformar o relatório no arquivo do Ledgr.
            {avisoDoArquivoNaIa ? ` ${avisoDoArquivoNaIa}` : ""}
          </span>
        </p>
      ) : aviso ? (
        <p role="alert" className="selo selo-risco nova-erro">
          {aviso}
        </p>
      ) : null}

      {erroIa && <ErrosImportacaoIa erro={erroIa.erro} erros={erroIa.erros} totalErros={erroIa.totalErros} />}

      {ocupado && bancoPronto && sistemaPronto ? (
        <Palco
          banco={arquivoBanco?.name ?? reenvio?.arquivoBanco ?? ""}
          sistema={arquivoSistema?.name ?? "Importado e confirmado"}
          etapa={etapa}
        />
      ) : (
        <div className={jaEnviou ? "nova-corpo conc-mesa nova-volta" : "nova-corpo conc-mesa"}>
          <div className="nova-coluna">
            {/* num escritório com várias empresas, quem concilia confere para qual está enviando */}
            {empresas.length > 1 && empresaAtiva && (
              <p className="nova-empresa">
                Conciliando para <strong>{empresaAtiva.nome}</strong>
              </p>
            )}
            {/* as folhas de Conciliações, em pé, são as áreas de soltar: o banco na frente, o sistema
                atrás, e o elo no canto onde se cruzam acende quando entraram as duas */}
            <div className="nova-folhas" data-tutorial={reenvio ? undefined : "encaixe"} data-ligado={podeConciliar ? "" : undefined}>
              {reenvio ? (
                // o banco continua o mesmo: a folha só mostra qual é, e não se solta nada nela
                <div className="nova-folha nova-folha-banco" data-pronto="">
                  <span className="rotulo nova-folha-rotulo">
                    <span className="nova-folha-icone">
                      <Check aria-hidden="true" />
                    </span>
                    Banco
                  </span>
                  <strong className="nova-folha-titulo">{reenvio.arquivoBanco}</strong>
                  <span className="nova-folha-dica">Mantido</span>
                </div>
              ) : (
                <FolhaDeExtrato
                  origem="banco"
                  titulo="Extrato do banco"
                  dica="Arquivo OFX ou CSV exportado do internet banking"
                  accept=".ofx,.csv"
                  formatos="OFX ou CSV"
                  arquivo={arquivoBanco}
                  onArquivo={(arquivo) => escolher("banco", arquivo)}
                  onRecusado={(recado) => {
                    setPdfRecusado(false);
                    setErro(recado);
                  }}
                  onPdf={recusarPdf}
                />
              )}
              <span className="nova-elo-no" aria-hidden="true">
                <Link2 />
              </span>
              {reenvio ? (
                <FolhaDeExtrato
                  origem="sistema"
                  titulo="Extrato corrigido do sistema"
                  dica="CSV ou JSON, até 4 MB"
                  accept=".csv,.json"
                  formatos="CSV ou JSON"
                  arquivo={arquivoSistema}
                  onArquivo={(arquivo) => escolher("sistema", arquivo)}
                  onRecusado={(recado) => {
                    setPdfRecusado(false);
                    setErro(recado);
                  }}
                />
              ) : sistemaDaIa ? (
                // o rascunho (da IA ou do sistema de gestão) já virou extrato ao confirmar: a folha vem pronta
                <div className="nova-folha nova-folha-sistema" data-pronto="">
                  <span className="rotulo nova-folha-rotulo">
                    <span className="nova-folha-icone">
                      <Check aria-hidden="true" />
                    </span>
                    Extrato do sistema
                  </span>
                  <strong className="nova-folha-titulo">Importado e confirmado</strong>
                  <span className="nova-folha-dica">Pronto para conciliar</span>
                </div>
              ) : (
                <FolhaDeExtrato
                  origem="sistema"
                  titulo="Extrato do sistema"
                  dica="Arquivo CSV exportado do seu sistema de gestão"
                  accept=".csv"
                  formatos="CSV"
                  arquivo={arquivoSistema}
                  onArquivo={(arquivo) => escolher("sistema", arquivo)}
                  onRecusado={(recado) => {
                    setPdfRecusado(false);
                    setErro(recado);
                  }}
                  onPdf={recusarPdf}
                />
              )}
            </div>
            {reenvio && <CartaoDaIaNoReenvio desligado={ocupado} />}
            {!reenvio && !sistemaDaIa && (
              <>
                {integracaoHabilitada && <ImportarDoSistema temArquivoBanco={arquivoBanco !== null} />}
                <section className="nova-ia-card" aria-labelledby="nova-ia-titulo">
                  <h2 id="nova-ia-titulo" className="font-titulo">
                    Só tem o PDF do relatório?
                  </h2>
                  <p>
                    Use a IA que você já tem, como o ChatGPT ou o Claude, para transformar o PDF no arquivo do
                    Ledgr. Você confere as linhas antes de confirmar.
                  </p>
                  {avisoDoArquivoNaIa && (
                    <p id="nova-ia-arquivo-fica" role="status">
                      {avisoDoArquivoNaIa}
                    </p>
                  )}
                  {/* página inteira de propósito: na navegação do cliente, o painel do detalhe da linha
                      (conciliacoes/[id]/@painel/(.)[linha]) intercepta /conciliacoes/nova/ia como a linha "ia"
                      da conciliação "nova" (#260). shortcut: sai quando a importação deixar /conciliacoes/ */}
                  <TransicaoEntrePaginas />
                  <a
                    className="btn btn-secondary"
                    href={comEmpresa(empresaAtiva?.id ?? "", "/conciliacoes/nova/ia")}
                    aria-describedby={avisoDoArquivoNaIa ? "nova-ia-arquivo-fica" : undefined}
                  >
                    Importar via IA <ArrowRight aria-hidden="true" />
                  </a>
                  <Image
                    className="nova-ia-mascote"
                    src="/mascotes/mascote-lupa.png"
                    alt=""
                    width={977}
                    height={1122}
                    sizes="170px"
                  />
                </section>
              </>
            )}
          </div>

          <aside className="conc-previa" aria-label="Antes de conciliar">
            {/* a empresa já está no cabeçalho (e em "Conciliando para", com mais de uma) */}
            <span className="rotulo">Antes de conciliar</span>
            <h2 className="conc-previa-titulo" aria-live="polite">
              {reenvio
                ? sistemaPronto
                  ? "Pronta para conciliar"
                  : "Falta o extrato do sistema"
                : prontos === 2
                  ? "Pronta para conciliar"
                  : prontos === 1
                    ? "Falta um extrato"
                    : "Envie os dois extratos"}
            </h2>
            <div className="extrato-resultado">
              {!reenvio && (
                <p className="conc-previa-numero">
                  <strong>{prontos} de 2</strong> extratos
                </p>
              )}
              <ul className="nova-checklist">
                <li data-feito={bancoPronto ? "" : undefined}>
                  <span className="nova-checklist-marca" aria-hidden="true">
                    <Check />
                  </span>
                  Banco{reenvio ? ": mantido" : arquivoBanco ? ": escolhido" : ": falta"}
                </li>
                <li data-feito={sistemaPronto ? "" : undefined}>
                  <span className="nova-checklist-marca" aria-hidden="true">
                    <Check />
                  </span>
                  Extrato do sistema{arquivoSistema ? ": escolhido" : sistemaDaIa ? ": importado" : ": falta"}
                </li>
              </ul>
            </div>
            {/* o ciclo, dito antes do envio: o Ledgr só lê e confere, quem corrige é a pessoa, no
                próprio sistema, e cada nova versão do extrato do sistema vira uma rodada */}
            {!reenvio && <Guia titulo="Como funciona" subtitulo="Três passos, a cada mês" passos={PASSOS} />}
            <dl className="conc-previa-dados">
              <dt>Mês</dt>
              <dd className={reenvio ? undefined : "nova-apagado"}>
                {reenvio ? tituloDaCompetencia(reenvio.competencia) : "Lido das datas do extrato do banco"}
              </dd>
              {toleranciaDias !== null && (
                <>
                  <dt>Tolerância de data</dt>
                  <dd>
                    {toleranciaDias === 1 ? "1 dia" : `${toleranciaDias} dias`} ·{" "}
                    <button type="button" className="nova-link" onClick={() => abrirConfiguracoes("conciliacao")}>
                      Mudar
                    </button>
                  </dd>
                </>
              )}
              <dt>Rodada</dt>
              <dd>{reenvio ? `${reenvio.rodada}, no lugar de ${reenvio.arquivoAnterior}` : "1, a primeira deste extrato"}</dd>
            </dl>
            <div className="conc-previa-acoes">
              <button
                type="button"
                className="btn nova-conciliar"
                data-tutorial={reenvio ? undefined : "conciliar"}
                disabled={!podeConciliar || inativa}
                aria-describedby={podeConciliar ? undefined : "nova-conciliacao-pendente"}
                onClick={() => void conciliarExtratos()}
              >
                {reenvio ? "Conciliar de novo" : "Conciliar extratos"}
                <ArrowRight aria-hidden="true" />
              </button>
              {reenvio && (
                <LinkDoApp
                  href={caminhoDaConciliacao(reenvio.banco, reenvio.sistemaAnterior)}
                  className="nova-link nova-voltar"
                >
                  Voltar à comparação
                </LinkDoApp>
              )}
            </div>
            <AvisoDeContaInativa />
            {/* o título do painel já diz o que falta à vista; aqui é o motivo do botão desligado, para
                o leitor de tela */}
            {!podeConciliar && (
              <p id="nova-conciliacao-pendente" className="sr-only">
                {falta}
              </p>
            )}
            <p className="nova-nota">
              <ShieldCheck aria-hidden="true" />
              <span>O Ledgr não altera nada no seu banco nem no seu sistema: ele só lê os extratos e confere.</span>
            </p>
            <p className="nova-nota">
              <Scale aria-hidden="true" />
              <span>
                O extrato do banco é sempre a fonte da verdade. Toda divergência aparece como &ldquo;o sistema
                diverge do banco&rdquo;. Se o valor no seu sistema estiver diferente, é ele que precisa de ajuste.
              </span>
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}

const ARQUIVOS_IGUAIS =
  "O mesmo arquivo foi escolhido para o banco e para o sistema. Envie o extrato de cada lado.";

const PASSOS: Passo[] = [
  { titulo: "Envie os dois extratos", texto: "O do banco e o do sistema, do mesmo período." },
  { titulo: "Confira e aponte", texto: "Marque o que conferiu e justifique o que fica como está." },
  { titulo: "Corrija no seu sistema e envie de novo", texto: "Cada nova versão do extrato do sistema vira uma rodada." },
];
