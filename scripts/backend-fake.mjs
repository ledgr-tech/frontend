// ponytail: backend de mentira pro dev local, enquanto o FastAPI nao esta de pe.
// Node puro, sem dependencia, estado em memoria — some quando o processo morre.
// Le o conteudo de verdade dos OFX/CSV enviados e concilia com as regras do
// backend (app/services/matching.py: exato, tolerancia em dias, classificacao
// do que sobra). Sem a similaridade de descricao no desempate: num grupo de
// mesmo valor+data, pareia na ordem do arquivo. No boot, carrega os pares de
// `exemplos-extratos/`. Quando o backend real rodar local, e so apontar
// LEDGR_API_URL pra ele e esquecer este arquivo.
import { createServer } from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PORTA = Number(process.env.PORT ?? 8000);
// as flags do backend de verdade, ligadas por padrão; =0 deixa como em produção (as capturas da Central)
const APROVACAO = process.env.APROVACAO_JUSTIFICATIVAS_HABILITADA !== "0";
const MCP = process.env.MCP_HABILITADO !== "0";
// o assistente com os números da empresa (backend #223): desligado como em produção, liga com =1
const ASSISTENTE_DADOS = process.env.ASSISTENTE_DADOS_HABILITADO === "1";
// a cobrança (backend #202): COBRANCA_HABILITADA=0 é a produção de hoje, sem planos nem assinatura na tela
const COBRANCA = process.env.COBRANCA_HABILITADA !== "0";
// a integração com sistema de gestão (backend #253): INTEGRACAO_SISTEMA_HABILITADA=0 desliga a flag
const INTEGRACAO_SISTEMA = process.env.INTEGRACAO_SISTEMA_HABILITADA !== "0";
// o painel interno (#333): ninguém é operador, como na conta de qualquer cliente; OPERADORES=<e-mail>[,<e-mail>]
// torna essas pessoas operadoras, para testar a busca e a paginação do /admin
const OPERADORES = new Set((process.env.OPERADORES ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean));
// o pior caso (break-ui): PIOR_CASO=1 soma duas contas de dados extremos e realistas às de sempre
const PIOR_CASO = process.env.PIOR_CASO === "1";
// mais de 50 execuções (#730): HISTORICO_LONGO=<meses> soma uma conta com três conciliações em cada mês até novembro de
// 2026. Com 20 meses, a primeira página de Conciliações corta um mês no meio; com 340, as mil de Fechamentos também
const HISTORICO_LONGO = Number(process.env.HISTORICO_LONGO ?? 0);
// a resposta que se perde ao desfazer um aceite (#600): CORTAR_DESFAZER=1 fecha a conexão ao desfazer a última ponta de
// um lote cujo texto começa com QA-CORTE-ANTES (sem gravar), QA-CORTE-DEPOIS (grava) ou QA-CORTE-RELEITURA (grava, e o
// próximo GET dessa conciliação responde 503); uma vez por lote
const CORTAR_DESFAZER = process.env.CORTAR_DESFAZER === "1";
const lotesCortados = new Set();
const releiturasCortadas = new Set();
let fechamentosFora = false;
const PASTA_EXEMPLOS = join(import.meta.dirname, "..", "exemplos-extratos");
const TOLERANCIA_MAXIMA = 5;

const agora = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");
const SENHA_PADRAO = "ledgr2026";

// Conta (o escritorio, ADR-019) -> empresas clientes -> os dados de cada uma. Os ids sao fixos para a
// sessao e as URLs `/e/<empresa>` sobreviverem a um restart do fake.
/** id -> { id, nome, situacao, plano, teste_termina_em, empresas: [id], convites: [], chaves: [], conexoes: [] } */
const contas = new Map();
const promocoes = [];

function promocaoDoPlano(plano, preco) {
  const p = promocoes.find(p => p.plano === plano && p.exibir_nos_precos && !p.encerrada_em && Date.parse(p.fim) > Date.now());
  if (!p) return null;
  return { codigo: p.codigo, descricao: p.desconto, valido_ate: p.fim,
    valor_com_desconto_centavos: Math.max(0, preco - (p.amount_off ?? Math.round(preco * p.percent_off / 100))) };
}

function situacaoAcesso(a) {
  return a.revogado_em ? "revogado" : a.expira_em && Date.parse(a.expira_em) <= Date.now() ? "expirado" : "ativo";
}

function vencimento(prazo, inicio = Date.now()) {
  if (prazo.sem_prazo) return null;
  const dia = new Date(inicio - 3 * 3600000).toISOString().slice(0, 10);
  return new Date(Date.parse(dia + "T23:59:59-03:00") + prazo.prazo_dias * 86400000).toISOString();
}

function conceder(u, selecao, nome) {
  for (const id of selecao.empresa_ids) {
    const anterior = u.acessos.find(a => a.empresa.id === id && !a.revogado_em);
    const acesso = { empresa: empresaDoMe(empresas.get(id)), concedido_em: agora(), concedido_por: { nome },
      expira_em: vencimento(selecao), revogado_em: null, revogado_por: null };
    if (anterior) Object.assign(anterior, acesso);
    else u.acessos.unshift({ id: randomUUID(), ...acesso });
  }
}

function camposDeAcesso(u) {
  const ativos = u.acessos.filter(a => situacaoAcesso(a) === "ativo");
  return { acesso_restrito: u.restrito && u.papel === "analista", acessos_ativos: ativos.length,
    acesso_vence_em: ativos.map(a => a.expira_em).filter(Boolean).sort()[0] ?? null };
}
/** id -> empresa + a base dela: extratos, execucoes, itens, fechamentos, configuracoes, decisoes */
const empresas = new Map();
/** email -> { id, conta_id, nome, email, senha, papel, criado_em, preferencias } */
const usuarios = new Map();

function novaConta(id, nome, situacao, plano, teste_termina_em = null) {
  const conta = { id, nome, situacao, plano, teste_termina_em, empresas: [], convites: [], chaves: [], conexoes: [] };
  contas.set(id, conta);
  return conta;
}

function novaEmpresa(conta, id, razao_social, cnpj) {
  const empresa = {
    id, conta_id: conta.id, razao_social, nome_exibicao: null, cnpj, cnpj_verificado_em: null, criado_em: agora(),
    /** id -> { origem, nome, formato, lancamentos, erros, periodoInicio, periodoFim, enviadoEm } */
    extratos: new Map(),
    /** da mais recente para a mais antiga */
    execucoes: [],
    /** `${banco}|${sistema}` -> itens da conciliacao */
    itens: new Map(),
    /** competencia -> registros de fechamento, do mais antigo pro mais recente */
    fechamentos: new Map(),
    configuracoes: { tolerancia_dias: 2, atualizado_por: null, atualizado_em: null },
    /** backend #253: { adaptador, url, chave_prefixo, atualizada_em, atualizada_por } ou null */
    integracao: null,
    /** `${banco}|${chave}` -> { decisao, eventos } */
    decisoes: new Map(),
  };
  empresas.set(id, empresa);
  conta.empresas.push(id);
  conta.principal_id ??= id;
  return empresa;
}

function novoUsuario(conta, id, nome, email, papel, senha = SENHA_PADRAO) {
  const usuario = { acessos: [], restrito: false, id, conta_id: conta.id, nome, email, senha, papel, criado_em: agora(), preferencias: null };
  usuarios.set(email, usuario);
  return usuario;
}

// ---------- leitura dos arquivos (app/parsers/ofx.py e csv.py) ----------

const CREDITO_OFX = new Set(["CREDIT", "DEP", "DIRECTDEP", "INT", "DIV", "REPEATPMT"]);

function lerOfx(texto) {
  const lancamentos = [];
  for (const [, bloco] of texto.matchAll(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi)) {
    const campo = (nome) => bloco.match(new RegExp(`<${nome}>([^\\r\\n<]*)`, "i"))?.[1]?.trim();
    const d = campo("DTPOSTED") ?? "";
    const valor = Number(campo("TRNAMT"));
    const tipo = (campo("TRNTYPE") ?? "").toUpperCase();
    lancamentos.push({
      id: randomUUID(),
      data: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`,
      valor: valor.toFixed(2),
      descricao: campo("MEMO") ?? campo("NAME") ?? "",
      tipo: CREDITO_OFX.has(tipo) || (tipo === "OTHER" && valor >= 0) ? "credito" : "debito",
    });
  }
  return { lancamentos, erros: [] };
}

// Saldo do sistema e diferença (backend #238). SALDO_SISTEMA=0 é o backend antigo, sem as chaves;
// "batem" iguala os finais e "datas" põe o do sistema um dia antes. Sem nada, o sistema fica R$ 150,00 abaixo.
function saldoDoSistema(b, bancoId, sistemaId) {
  const modo = process.env.SALDO_SISTEMA;
  if (modo === "0") return {};
  const nulos = { saldo_inicial: null, saldo_final: null, saldo_data: null };
  const temPar = [...b.itens.keys()].some((k) => k.startsWith(`${bancoId}|`) && (!sistemaId || k.endsWith(`|${sistemaId}`)));
  const banco = b.extratos.get(bancoId)?.saldo;
  if (!temPar) return { saldo_sistema: nulos, diferenca_saldo_final: null, diferenca_saldo_motivo: "sem_saldo_sistema" };
  if (!banco?.saldo_final) return { saldo_sistema: nulos, diferenca_saldo_final: null, diferenca_saldo_motivo: "sem_saldo_banco" };
  const finalBanco = Math.round(Number(banco.saldo_final) * 100);
  const finalSistema = modo === "batem" ? finalBanco : finalBanco - 15000;
  const dia = new Date(`${banco.saldo_data}T12:00:00Z`);
  if (modo === "datas") dia.setUTCDate(dia.getUTCDate() - 1);
  const saldo_sistema = {
    saldo_inicial: banco.saldo_inicial === null ? null : ((Math.round(Number(banco.saldo_inicial) * 100) - 15000) / 100).toFixed(2),
    saldo_final: (finalSistema / 100).toFixed(2),
    saldo_data: dia.toISOString().slice(0, 10),
  };
  if (modo === "datas") return { saldo_sistema, diferenca_saldo_final: null, diferenca_saldo_motivo: "datas_diferentes" };
  return { saldo_sistema, diferenca_saldo_final: ((finalBanco - finalSistema) / 100).toFixed(2), diferenca_saldo_motivo: null };
}

// O saldo final que o arquivo da importação via IA trouxe (backend #238); sem as chaves com SALDO_SISTEMA=0.
const saldoDaImportacao = (itens) =>
  process.env.SALDO_SISTEMA === "0" ? {} : { saldo_final: "18450.32", saldo_data: itens.map((l) => l.data).sort().at(-1) ?? null };

// As capturas da comparação usam o saldo do próprio OFX de exemplo.
function saldoDoOfx(texto, lancamentos, erros, fator) {
  const bloco = texto.match(/<LEDGERBAL>([\s\S]*?)<\/LEDGERBAL>/i)?.[1] ?? "";
  const valor = bloco.match(/<BALAMT>\s*(-?\d+(?:\.\d+)?)/i)?.[1];
  const data = bloco.match(/<DTASOF>\s*(\d{4})(\d{2})(\d{2})/i);
  if (!valor || !data) return { saldo_inicial: null, saldo_final: null, saldo_data: null };
  const finalEmCentavos = Math.round(Number(valor) * fator * 100);
  const movimentoEmCentavos = lancamentos.reduce((total, linha) => total + Math.round(Number(linha.valor) * 100), 0);
  return {
    saldo_inicial: erros.length ? null : ((finalEmCentavos - movimentoEmCentavos) / 100).toFixed(2),
    saldo_final: (finalEmCentavos / 100).toFixed(2),
    saldo_data: `${data[1]}-${data[2]}-${data[3]}`,
  };
}

function dataCsv(bruto) {
  const t = bruto.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const br = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!br) return null;
  const iso = `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
  return new Date(`${iso}T00:00:00Z`).toISOString().startsWith(iso) ? iso : null;
}

function lerCsv(texto) {
  const linhas = texto.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!linhas.length) throw new Error("Arquivo CSV vazio.");
  const sep = [";", ",", "\t", "|"].sort((a, b) => linhas[0].split(b).length - linhas[0].split(a).length)[0];
  const cab = linhas[0].split(sep).map((c) => c.trim().toLowerCase());
  const falta = ["data", "descricao", "valor"].filter((c) => !cab.includes(c));
  if (falta.length) throw new Error(`CSV não tem as colunas obrigatórias ${JSON.stringify(falta)}.`);
  const lancamentos = [];
  // como o backend: coluna que ele lê, repetida, recusa o arquivo; as outras passam
  const repetida = ["data", "valor", "descricao", "saldo"].find((c) => cab.filter((nome) => semAcento(nome) === c).length > 1);
  if (repetida) throw new Error(`Não foi possível fazer o parsing do CSV (linha 1): a coluna ${repetida} aparece mais de uma vez no cabeçalho`);
  const erros = [];
  linhas.slice(1).forEach((linha, i) => {
    const col = Object.fromEntries(linha.split(sep).map((v, j) => [cab[j], v.trim()]));
    if (!/^-?\d+(\.\d+)?$/.test(col.valor ?? "")) {
      return erros.push({ identificador: String(i + 2), motivo: `Valor inválido no CSV: '${col.valor}'` });
    }
    const data = dataCsv(col.data ?? "");
    if (!data) return erros.push({ identificador: String(i + 2), motivo: `Data inválida no CSV: '${col.data}'` });
    const valor = Number(col.valor);
    lancamentos.push({ id: randomUUID(), data, valor: valor.toFixed(2), descricao: col.descricao, tipo: valor >= 0 ? "credito" : "debito" });
  });
  return { lancamentos, erros };
}

const normalizar = (descricao) => descricao.trim().toLowerCase().replace(/\s+/g, " ");

/** A chave de uma linha so do sistema, a mesma em todas as versoes do arquivo (services/decisoes.py). */
const chaveDoSistema = (l) =>
  createHash("sha256").update(`${l.valor}|${l.data}|${normalizar(l.descricao)}|${l.ocorrencia}`).digest("hex");

/** `fator` multiplica os valores: a mesma pasta de exemplos vira o movimento de outra empresa. */
function registrarExtrato(b, nome, origem, bytes, enviadoEm = agora(), fator = 1) {
  const utf8 = bytes.toString("utf8");
  const texto = utf8.includes("�") ? bytes.toString("latin1") : utf8;
  const formato = nome.toLowerCase().endsWith(".ofx") ? "ofx" : "csv";
  const { lancamentos, erros } = formato === "ofx" ? lerOfx(texto) : lerCsv(texto);
  if (fator !== 1) for (const l of lancamentos) l.valor = (Number(l.valor) * fator).toFixed(2);
  // linhas identicas no mesmo arquivo: 1, 2, 3... na ordem em que aparecem
  const vistas = new Map();
  for (const l of lancamentos) {
    const k = `${l.valor}|${l.data}|${normalizar(l.descricao)}`;
    vistas.set(k, (vistas.get(k) ?? 0) + 1);
    Object.defineProperty(l, "ocorrencia", { value: vistas.get(k) }); // fora do JSON da resposta
  }
  const datas = lancamentos.map((l) => l.data).sort();
  const id = randomUUID();
  const saldo = origem === "banco" && formato === "ofx" ? saldoDoOfx(texto, lancamentos, erros, fator) : undefined;
  b.extratos.set(id, { origem, nome, formato, lancamentos, erros, saldo, periodoInicio: datas[0] ?? null, periodoFim: datas.at(-1) ?? null, enviadoEm });
  return id;
}

// ---------- conciliacao (app/services/matching.py) ----------

const TERMOS_TARIFA = ["tarifa", "tar pacote", "manutencao de conta", "manutenção de conta", "cesta de servicos",
  "cesta de serviços", "anuidade", "iof", "pacote de servicos", "pacote de serviços", "taxa de manutencao", "taxa de manutenção"];
const dias = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;

function conciliar(banco, sistema, tolerancia) {
  const linhas = [];
  const par = (status, b, s, regra = null, score = null, grupo = null) => linhas.push({ status, b, s, regra, score, grupo });

  // 1) exato: mesmo valor + data; excedente de um grupo com par e duplicado
  const grupos = new Map();
  for (const [lado, lista] of [["b", banco], ["s", sistema]]) {
    for (const l of lista) {
      const chave = `${l.data}|${l.valor}`;
      if (!grupos.has(chave)) grupos.set(chave, { b: [], s: [] });
      grupos.get(chave)[lado].push(l);
    }
  }
  let soltosB = [];
  let soltosS = [];
  for (const chave of [...grupos.keys()].sort()) {
    const { b, s } = grupos.get(chave);
    const n = Math.min(b.length, s.length);
    for (let i = 0; i < n; i++) par("match_exato", b[i], s[i], "exato", "1.000");
    if (n) {
      b.slice(n).forEach((l) => par("duplicado", l, null));
      s.slice(n).forEach((l) => par("duplicado", null, l));
    } else {
      soltosB.push(...b);
      soltosS.push(...s);
    }
  }

  // 2) tolerancia: mesmo valor, ate `tolerancia` dias, o mais perto primeiro
  if (tolerancia > 0) {
    const candidatos = soltosB
      .flatMap((b) => soltosS.filter((s) => s.valor === b.valor && dias(b.data, s.data) <= tolerancia).map((s) => [dias(b.data, s.data), b, s]))
      .sort((x, y) => x[0] - y[0] || x[1].data.localeCompare(y[1].data));
    const usados = new Set();
    for (const [d, b, s] of candidatos) {
      if (usados.has(b.id) || usados.has(s.id)) continue;
      usados.add(b.id).add(s.id);
      par("match_tolerancia", b, s, "tolerancia", (1 - d / (tolerancia + 1)).toFixed(3));
    }
    soltosB = soltosB.filter((l) => !usados.has(l.id));
    soltosS = soltosS.filter((l) => !usados.has(l.id));
  }

  // 2b) soma (#131): 1 lancamento de um lado = 2 ou 3 do outro, mesmo sinal, ate `tolerancia` dias; o fake olha so
  // pares e trios (ponytail: o backend real procura subconjuntos maiores)
  const combos = (lista) => [...lista.flatMap((a, i) => lista.slice(i + 1).map((b) => [a, b])),
    ...lista.flatMap((a, i) => lista.slice(i + 1).flatMap((b, j) => lista.slice(i + j + 2).map((c) => [a, b, c])))];
  const cents = (l) => Math.round(Number(l.valor) * 100);
  for (const [unicos, outros, unicoEhBanco] of [[soltosB, soltosS, true], [soltosS, soltosB, false]]) {
    for (const u of [...unicos]) {
      const achado = combos(outros).find((c) => c.reduce((t, l) => t + cents(l), 0) === cents(u)
        && c.every((l) => cents(l) * cents(u) > 0 && dias(l.data, u.data) <= tolerancia));
      if (!achado) continue;
      const g = randomUUID();
      const desvio = Math.max(...achado.map((l) => dias(l.data, u.data)));
      const grupo = { quantidade_banco: unicoEhBanco ? 1 : achado.length, quantidade_sistema: unicoEhBanco ? achado.length : 1,
        valor_unico: u.valor, maior_desvio_dias: desvio };
      linhas.push({ status: "match_agrupado", b: unicoEhBanco ? u : null, s: unicoEhBanco ? null : u, regra: "soma", score: "1.000", grupo, grupoId: g });
      for (const m of achado) linhas.push({ status: "match_agrupado", b: unicoEhBanco ? null : m, s: unicoEhBanco ? m : null, regra: "soma", score: "1.000", grupo, grupoId: g });
      for (const l of [u, ...achado]) { const k = (unicoEhBanco ? soltosB : soltosS).indexOf(l); if (k >= 0) (unicoEhBanco ? soltosB : soltosS).splice(k, 1); else (unicoEhBanco ? soltosS : soltosB).splice((unicoEhBanco ? soltosS : soltosB).indexOf(l), 1); }
    }
  }

  // 3) o que sobrou: tarifa (so banco) > divergente_valor > divergente_data > sem_correspondencia
  const classifica = (l, outros, banco) => {
    const desc = l.descricao.trim().toLowerCase();
    if (banco && TERMOS_TARIFA.some((t) => desc.includes(t))) return "tarifa_bancaria";
    if (outros.some((o) => o.data === l.data)) return "divergente_valor";
    if (outros.some((o) => o.valor === l.valor)) return "divergente_data";
    return "sem_correspondencia";
  };
  soltosB.forEach((l) => par(classifica(l, soltosS, true), l, null));
  soltosS.forEach((l) => par(classifica(l, soltosB, false), null, l));
  return linhas;
}

const CATEGORIAS = ["match_exato", "match_tolerancia", "match_agrupado", "duplicado", "sem_correspondencia", "tarifa_bancaria", "divergente_valor", "divergente_data"];

function contar(lista) {
  const zero = Object.fromEntries([["total", lista.length], ...CATEGORIAS.map((c) => [c, 0])]);
  return lista.reduce((acc, item) => ({ ...acc, [item.status]: acc[item.status] + 1 }), zero);
}

// com os milissegundos: duas rodadas no mesmo segundo (o e2e faz o reenvio em
// meio segundo) empatavam, e `rodadasDoBanco` numerava a mais nova como rodada 1
function executar(b, bancoId, sistemaId, executadaEm = new Date().toISOString()) {
  const { extratos, execucoes, itens, configuracoes } = b;
  const banco = extratos.get(bancoId);
  const sistema = extratos.get(sistemaId);
  if (!banco || !sistema) return null;

  const lista = conciliar(banco.lancamentos, sistema.lancamentos, configuracoes.tolerancia_dias).map((l) => ({
    id: randomUUID(),
    extrato_sistema_id: sistemaId,
    status: l.status,
    regra_aplicada: l.regra,
    score_confianca: l.score,
    lancamento_banco: l.b,
    lancamento_sistema: l.s,
    chave: l.b?.id ?? chaveDoSistema(l.s),
    ...(l.grupo ? { grupo_id: l.grupoId, grupo: l.grupo } : {}),
  }));
  itens.set(`${bancoId}|${sistemaId}`, lista);
  const contagens = contar(lista);
  // refazer o mesmo par tira o "atual" da rodada anterior
  for (const antiga of execucoes) {
    if (antiga.extrato_banco_id === bancoId && antiga.extrato_sistema_id === sistemaId) antiga.atual = false;
  }
  const acerto = contagens.total ? ((contagens.match_exato + contagens.match_tolerancia) * 100) / contagens.total : null;
  execucoes.unshift({
    id: randomUUID(),
    extrato_banco_id: bancoId,
    extrato_sistema_id: sistemaId,
    nome_arquivo_banco: banco.nome,
    nome_arquivo_sistema: sistema.nome,
    executada_em: executadaEm,
    tolerancia_dias: configuracoes.tolerancia_dias,
    contagens: { ...contagens, justificadas: 0 },
    percentual_acerto: acerto === null ? null : acerto.toFixed(2),
    atual: true,
    periodo_inicio: banco.periodoInicio,
    periodo_fim: banco.periodoFim,
  });
  return contagens;
}

// ---------- fechamento do mes ----------

const competenciaDe = (e) => (e.periodo_inicio ?? e.executada_em).slice(0, 7);
const fechamentoAtivo = (b, competencia) => {
  const ultimo = b.fechamentos.get(competencia)?.at(-1);
  return ultimo && !ultimo.reaberto_em ? ultimo : null;
};
const respostaFechamento = (f) => ({ ...f, estado: f.reaberto_em ? "reaberto" : "fechado" });

/**
 * Justificadas que valem e as que esperam aprovacao, entre as linhas que nao bateram; e o valor do banco aceito
 * (backend #217): linhas que valem, os pares (lotes de 2) que formam, e as que esperam aprovacao (tambem em
 * `aguardando_aprovacao`, que segura o fechamento).
 */
function contarDecisoes(b, bancoId, lista = []) {
  let justificadas = 0;
  let aguardando = 0;
  let aceitos = 0;
  let aceitosAguardando = 0;
  const pares = new Set();
  for (const item of lista) {
    if (item.status.startsWith("match_")) continue;
    const d = b.decisoes.get(`${bancoId}|${item.chave}`)?.decisao;
    if (d?.tipo === "valor_do_banco_aceito") {
      if (d.situacao === "pendente") {
        aguardando++;
        aceitosAguardando++;
      } else {
        aceitos++;
        // como pares_de_valor_aceito do backend: o lote conta 1, e a linha aceita sozinha também
        pares.add(d.lote_id ?? item.chave);
      }
      continue;
    }
    if (d?.tipo !== "justificada") continue;
    if (d.situacao === "pendente") aguardando++;
    else justificadas++;
  }
  return { justificadas, aguardando_aprovacao: aguardando, valores_aceitos: aceitos, valores_aceitos_pares: pares.size,
    valores_aceitos_aguardando: aceitosAguardando };
}

// a frase de cada tipo de divergência, no tom do backend #196 (o texto dele vem do motor, sem IA)
const TEXTO_DA_DIVERGENCIA = {
  divergente_valor: "Os dois lados se parecem, mas o valor do sistema é diferente do valor do banco.",
  divergente_data: "O valor bate, mas a data do sistema está fora da tolerância da conciliação.",
};

// os fatos de uma divergência como o backend #196 devolve: rótulo e valor já em texto
const detalhesDaDivergencia = (item) => {
  const lb = item.lancamento_banco;
  const ls = item.lancamento_sistema;
  // como o backend manda: já em pt-BR
  const brl = (v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const dia = (d) => d.split("-").reverse().join("/");
  const linhas = [];
  if (lb) linhas.push({ rotulo: "Banco", valor: `${brl(lb.valor)} em ${dia(lb.data)}` });
  if (ls) linhas.push({ rotulo: "Sistema", valor: `${brl(ls.valor)} em ${dia(ls.data)}` });
  linhas.push({ rotulo: "Tolerância da conciliação", valor: "0 dias" });
  return linhas;
};

const comDecisoes = (b, e) => {
  const decisoes = contarDecisoes(b, e.extrato_banco_id, b.itens.get(`${e.extrato_banco_id}|${e.extrato_sistema_id}`));
  // `valores_aceitos_aguardando` e so do fake (a mensagem do 409): nao sai na resposta
  delete decisoes.valores_aceitos_aguardando;
  return { ...e, contagens: { ...e.contagens, ...decisoes } };
};

function resumoDoMes(b, competencia) {
  const { execucoes, extratos } = b;
  // a rodada que conta e a mais recente de cada extrato do banco (`execucoes` ja vem da mais recente)
  const atuais = execucoes.filter(
    (e, i) => competenciaDe(e) === competencia && execucoes.findIndex((x) => x.extrato_banco_id === e.extrato_banco_id) === i,
  ).map((e) => comDecisoes(b, e));
  const contagens = Object.fromEntries([["total", 0], ...CATEGORIAS.map((c) => [c, 0])]);
  for (const e of atuais) for (const c of Object.keys(contagens)) contagens[c] += e.contagens[c];
  const justificadas = atuais.reduce((n, e) => n + e.contagens.justificadas, 0);
  const aguardando = atuais.reduce((n, e) => n + e.contagens.aguardando_aprovacao, 0);
  const valoresAceitos = atuais.reduce((n, e) => n + e.contagens.valores_aceitos, 0);
  const valoresAceitosPares = atuais.reduce((n, e) => n + e.contagens.valores_aceitos_pares, 0);
  const pendentes = contagens.total - contagens.match_exato - contagens.match_tolerancia - justificadas - valoresAceitos;
  const linhasNaoLidas = atuais.reduce(
    (n, e) => n + extratos.get(e.extrato_banco_id).erros.length + extratos.get(e.extrato_sistema_id).erros.length, 0);
  return {
    pares: atuais.map((e) => ({
      extrato_banco_id: e.extrato_banco_id,
      extrato_sistema_id: e.extrato_sistema_id,
      execucao_id: e.id,
      rodada: execucoes.filter((x) => x.extrato_banco_id === e.extrato_banco_id && x.executada_em <= e.executada_em).length,
      nome_arquivo_banco: e.nome_arquivo_banco,
      nome_arquivo_sistema: e.nome_arquivo_sistema,
    })),
    contagens,
    justificadas,
    aguardando_aprovacao: aguardando,
    valores_aceitos: valoresAceitos,
    valores_aceitos_pares: valoresAceitosPares,
    pendentes,
    linhas_nao_lidas: linhasNaoLidas,
    valor_em_aberto: "0.00",
  };
}

// ---------- http ----------

function csv(lista) {
  const linhas = lista.map((item) => {
    const ref = item.lancamento_banco ?? item.lancamento_sistema;
    return [ref.data, `"${ref.descricao}"`, item.lancamento_banco?.valor ?? "", item.lancamento_sistema?.valor ?? "", item.status].join(";");
  });
  // BOM: sem ele o Excel em portugues abre os acentos quebrados
  return "﻿" + ["data;descricao;valor_banco;valor_sistema;status", ...linhas].join("\r\n");
}

function json(res, status, corpo, cabecalhos = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...cabecalhos });
  res.end(JSON.stringify(corpo));
}

async function corpoBruto(req) {
  const partes = [];
  for await (const pedaco of req) partes.push(pedaco);
  return Buffer.concat(partes);
}

const corpoJson = async (req) => JSON.parse((await corpoBruto(req)).toString("utf8") || "{}");

/** As partes de um multipart/form-data: nome -> { filename?, bytes } */
function multipart(req, bruto) {
  const fronteira = req.headers["content-type"]?.match(/boundary=(?:"([^"]+)"|([^;]+))/);
  const texto = bruto.toString("latin1");
  const partes = {};
  for (const parte of texto.split(`--${fronteira?.[1] ?? fronteira?.[2]}`)) {
    const fim = parte.indexOf("\r\n\r\n");
    if (fim < 0) continue;
    const cabecalho = parte.slice(0, fim);
    const nome = cabecalho.match(/name="([^"]*)"/)?.[1];
    if (!nome) continue;
    partes[nome] = {
      filename: cabecalho.match(/filename="([^"]*)"/)?.[1],
      bytes: Buffer.from(parte.slice(fim + 4).replace(/\r\n$/, ""), "latin1"),
    };
  }
  return partes;
}

// ---------- tokens de link (os "e-mails" saem no console do fake) ----------

const FRONT = process.env.LEDGR_FRONT_URL ?? "http://localhost:3000";
/** token -> { emailAntigo, emailNovo } */
const trocasDeEmail = new Map();
/** token -> email */
const recuperacoes = new Map();
/** token -> { conta_id, convite_id } */
const tokensDeConvite = new Map();
/** id -> pedido de conexao MCP: { cliente, host, loopback, redirect, state, expira_em } */
const pedidosMcp = new Map();
const importacoesIa = new Map();

const link = (rotulo, url) => console.log(`[${rotulo}] ${url}`);
const emDias = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

function novoPedidoMcp(cliente = "ChatGPT", redirect = "http://127.0.0.1:6274/oauth/callback") {
  const id = randomUUID();
  const host = new URL(redirect).host;
  pedidosMcp.set(id, { cliente, host, loopback: /^(127\.0\.0\.1|localhost|\[::1\])(:|$)/.test(host), redirect,
    state: randomUUID().slice(0, 8), expira_em: new Date(Date.now() + 86_400_000).toISOString() }); // no backend sao 10 min; aqui um dia, para testar com calma
  link("pedido de conexao MCP", `${FRONT}/autorizar-conexao?pedido=${id}`);
  return id;
}

function usuarioDoToken(req) {
  try {
    const carga = JSON.parse(Buffer.from(req.headers.authorization.slice(7).split(".")[1], "base64url").toString("utf8"));
    return usuarios.get(carga.email) ?? null;
  } catch {
    return null;
  }
}

/** O corpo do `/login`: o `empresa_id` legado e o `conta_id` (backend #142). */
function respostaDeLogin(u) {
  return { id: u.id, conta_id: u.conta_id, empresa_id: contas.get(u.conta_id).empresas[0], nome: u.nome, email: u.email,
    auth_time: Math.floor(Date.now() / 1000) };
}

const pessoa = ({ id, nome, email, papel, criado_em }) => ({ id, nome, email, papel, criado_em });
// O nome de exibição (backend #236). NOME_DE_EXIBICAO=0 é o backend de antes: a chave não sai e o PATCH não existe.
const NOME_DE_EXIBICAO = process.env.NOME_DE_EXIBICAO !== "0";
const comNome = (e) => (NOME_DE_EXIBICAO ? { nome_exibicao: e.nome_exibicao } : {});
const nomeMostrado = (e) => (NOME_DE_EXIBICAO && e.nome_exibicao) || e.razao_social;
const porNome = (a, b) => nomeMostrado(a).localeCompare(nomeMostrado(b), "pt-BR", { sensitivity: "base" });
const empresaCliente = (e) => ({ id: e.id, razao_social: e.razao_social, ...comNome(e), cnpj: e.cnpj, cnpj_verificado_em: e.cnpj_verificado_em, criado_em: e.criado_em });
const empresaDoMe = (e) => ({
  id: e.id,
  razao_social: e.razao_social,
  ...comNome(e),
  cnpj: e.cnpj,
  integracao_sistema_configurada: INTEGRACAO_SISTEMA && Boolean(e.integracao),
});
const pessoasDaConta = (contaId) => [...usuarios.values()].filter((u) => u.conta_id === contaId);
const MAXIMOS = { essencial: { empresas: 1, usuarios: 2 }, padrao: { empresas: 5, usuarios: 5 }, avancado: { empresas: null, usuarios: null } };

function chaveApi(conta, c) {
  const empresa = c.empresa_id && empresas.get(c.empresa_id);
  return { id: c.id, nome: c.nome, prefixo: c.prefixo,
    escopo: empresa ? { tipo: "empresa", empresa_id: empresa.id, razao_social: empresa.razao_social } : { tipo: "conta" },
    criada_por: c.criada_por, criado_em: c.criado_em, ultimo_uso_em: c.ultimo_uso_em, revogada_em: c.revogada_em };
}

// backend #281: `empresas` são as que a conexão lê agora (as removidas saem); `empresa`, a primeira, fica por uma
// release. Sem nenhuma empresa viva a conexão sai da lista, como no backend; a revogada pela remoção da última
// guarda as dela, e volta à lista (revogada) se a empresa for restaurada
const daConexao = (e) => ({ id: e.id, razao_social: e.razao_social, ...comNome(e) });
// backend #323: a conexão com assistentes de IA vem com a cobrança desligada, no teste, no piloto e no Padrão ou
// Avançado ativo (ou com pagamento pendente). Fora disso o aprovar dá 402 e as conexões ativas param, sem revogar
const mcpLiberado = (conta) => !COBRANCA || ["teste", "piloto"].includes(conta.situacao)
  || (["ativo", "pagamento_pendente"].includes(conta.situacao) && ["padrao", "avancado"].includes(conta.plano));
const conexao = (c, conta) => {
  const lista = c.empresa_ids.filter((id) => conta.empresas.includes(id)).map((id) => empresas.get(id)).filter(Boolean).map(daConexao);
  return lista.length
    ? { ...c, empresa_ids: undefined, empresa: lista[0], empresas: lista, bloqueada_por_plano: !c.revogada_em && !mcpLiberado(conta) }
    : null;
};

// ---------- decisoes por linha (backend #83 e #132, com a aprovacao ligada) ----------

/** As linhas da rodada atual de um extrato do banco (a mais recente de cada par). */
function linhasDoBanco(b, bancoId) {
  return [...b.itens.entries()].filter(([k]) => k.startsWith(`${bancoId}|`)).flatMap(([, lista]) => lista);
}

/** As linhas da rodada que vale de um extrato do banco: a execucao mais recente dele (`execucoes` vem da mais nova). */
function linhasDaRodadaAtual(b, bancoId) {
  const atual = b.execucoes.find((e) => e.extrato_banco_id === bancoId);
  return atual ? (b.itens.get(`${bancoId}|${atual.extrato_sistema_id}`) ?? []) : [];
}

const rodadaDe = (b, bancoId) => b.execucoes.filter((e) => e.extrato_banco_id === bancoId).length;

// O lote de justificativas (backend #237). LOTE_DE_JUSTIFICATIVAS=0 é a produção de antes: a rota responde o
// 404 genérico do FastAPI e a decisão não traz lote_id/lote_tamanho.
const LOTE = process.env.LOTE_DE_JUSTIFICATIVAS !== "0";
const camposDoLote = (lote) => (LOTE ? { lote_id: lote?.id ?? null, lote_tamanho: lote?.tamanho ?? null } : {});

// com a aprovação ligada, o que foi aprovado só muda depois que quem aprovou desfaz a aprovação (backend #164 e #217)
const TIRAM_A_APROVACAO = new Set(["justificada", "conferida", "justificativa_desfeita", "valor_do_banco_aceito", "valor_do_banco_desfeito"]);
const presaPelaAprovacao = (decisao) => APROVACAO && decisao?.situacao === "aprovada";

/** Aplica uma decisao; devolve { status, corpo }. */
function decidir(b, eu, bancoId, chave, tipo, texto, em = agora(), lote = null) {
  const banco = b.extratos.get(bancoId);
  if (!banco) return { status: 404, corpo: { detail: "Conciliação não encontrada." } };
  if (!linhasDoBanco(b, bancoId).some((i) => i.chave === chave)) return { status: 404, corpo: { detail: "Linha não encontrada." } };
  if (banco.periodoInicio && fechamentoAtivo(b, banco.periodoInicio.slice(0, 7))) {
    return { status: 409, corpo: { detail: "Este mês está fechado. Reabra o mês para mudar as decisões." } };
  }
  const gestao = eu.papel !== "analista";
  const k = `${bancoId}|${chave}`;
  const registro = b.decisoes.get(k) ?? { decisao: null, eventos: [] };
  const rodada = rodadaDe(b, bancoId);
  const atual = registro.decisao;
  const texto_ = typeof texto === "string" && texto.trim() ? texto.trim() : null;

  if (TIRAM_A_APROVACAO.has(tipo) && presaPelaAprovacao(atual)) {
    return { status: 409, corpo: { detail: atual.tipo === "valor_do_banco_aceito"
      ? "Este valor do banco aceito está aprovado. Quem aprovou precisa desfazer a aprovação antes de alterá-lo ou retirá-lo."
      : "Esta justificativa está aprovada. Quem aprovou precisa desfazer a aprovação antes de alterá-la ou retirá-la." } };
  }
  if (tipo === "aprovacao_desfeita") {
    if (!gestao) return { status: 403, corpo: { detail: "Só o admin ou o gestor aprovam justificativas." } };
    if (!presaPelaAprovacao(atual)) return { status: 422, corpo: { detail: "Não há aprovação para desfazer nesta linha." } };
    if (atual.aprovada_por !== eu.nome) return { status: 403, corpo: { detail: "Só quem aprovou pode desfazer a aprovação." } };
    registro.decisao = { ...atual, situacao: "pendente", aprovada_por: null, aprovada_em: null };
  } else if (tipo === "justificativa_aprovada" || tipo === "justificativa_rejeitada") {
    if (!gestao) return { status: 403, corpo: { detail: "Só o admin ou o gestor aprovam justificativas." } };
    if ((atual?.tipo !== "justificada" && atual?.tipo !== "valor_do_banco_aceito") || atual.situacao !== "pendente") {
      return { status: 409, corpo: { detail: "Esta justificativa não está aguardando aprovação." } };
    }
    registro.decisao = tipo === "justificativa_aprovada" ? { ...atual, situacao: "aprovada", aprovada_por: eu.nome, aprovada_em: em } : null;
  } else if (tipo === "conferida") {
    registro.decisao = { tipo, texto: null, autor: eu.nome, em, rodada };
  } else if (tipo === "justificada") {
    if (!texto_) return { status: 422, corpo: { detail: "Escreva a justificativa." } };
    // sem a aprovação (produção), a justificativa nasce valendo, sem situação: como antes do backend #132
    const base = { tipo, texto: texto_, autor: eu.nome, em, rodada, ...camposDoLote(lote) };
    registro.decisao = !APROVACAO
      ? base
      : gestao
      ? { ...base, situacao: "aprovada", aprovada_por: eu.nome, aprovada_em: em }
      : { ...base, situacao: "pendente" };
  } else if (tipo === "valor_do_banco_aceito") {
    // backend #217: so em "Valor diverge" que ainda nao foi decidido assim; o par chega pelo `lote`
    const item = linhasDaRodadaAtual(b, bancoId).find((i) => i.chave === chave);
    if (item?.status !== "divergente_valor") {
      return { status: 422, corpo: { detail: "Só dá para aceitar o valor do banco numa linha \"Valor diverge\"." } };
    }
    if (atual?.tipo === "valor_do_banco_aceito") return { status: 422, corpo: { detail: "Esta linha já está conciliada." } };
    if (typeof texto === "string" && texto.trim().length > 1000) return { status: 422, corpo: { detail: "A observação pode ter até 1.000 caracteres." } };
    const base = { tipo, texto: texto_, autor: eu.nome, em, rodada, valor_aceito: item.lancamento_banco?.valor ?? null,
      lote_id: lote?.id ?? null, lote_tamanho: lote?.tamanho ?? null };
    // com a aprovacao ligada, nasce pendente para todos os papeis; desligada, vale na hora
    registro.decisao = APROVACAO ? { ...base, situacao: "pendente" } : base;
  } else if (tipo === "valor_do_banco_desfeito") {
    if (atual?.tipo !== "valor_do_banco_aceito") return { status: 422, corpo: { detail: "Esta linha não tem o valor do banco aceito." } };
    registro.decisao = null;
  } else if (tipo === "conferencia_desfeita" || tipo === "justificativa_desfeita") {
    registro.decisao = null;
  } else {
    return { status: 422, corpo: { detail: "Tipo de decisão desconhecido." } };
  }
  registro.eventos.push({ tipo, texto: texto_, autor: eu.nome, em, rodada, ...(LOTE ? { lote_id: lote?.id ?? null } : {}) });
  b.decisoes.set(k, registro);
  return { status: 200, corpo: registro.decisao };
}

function fechar(b, competencia, ressalva, autor, em = agora()) {
  const registro = { id: randomUUID(), competencia, ressalva, fechado_por: autor, fechado_em: em,
    reaberto_por: null, reaberto_em: null, resumo: resumoDoMes(b, competencia) };
  b.fechamentos.set(competencia, [...(b.fechamentos.get(competencia) ?? []), registro]);
  return registro;
}

// ---------- assistente: busca por palavras no texto da Central, sem IA ----------

let ajuda = null;
const semAcento = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Backend #223: a pergunta sobre os números responde com a conciliação mais recente e um link de tela. */
function responderComDados(b, pergunta) {
  // pergunta de uso ("como concilio…") fica com a Central
  const texto = semAcento(pergunta);
  const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const citado = MESES.findIndex((m) => new RegExp(`\\b${m}\\b`).test(texto));
  if (/^\s*como (eu )?(fac|faz|concili|envi|fech|cri|us|abr|justific|convid|troc)/.test(texto) || (citado < 0 && !/quant|diverg|pendenc|saldo|sobr|numero|valor|ficou/.test(texto))) return null;
  const atual = b.execucoes.find((e) => e.atual);
  // ponytail: o fake só conhece a conciliação mais recente; outro mês ou "sem dados" dão respondida:false, para testar a reserva do roteiro no front
  const outroMes = atual && citado >= 0 && Number(competenciaDe(atual).slice(5, 7)) !== citado + 1;
  const execucao = /sem dados/.test(texto) || outroMes ? null : atual;
  if (!execucao) return { resposta: "(backend fake) Não achei números para essa pergunta.", respondida: false, links: [] };
  const c = execucao.contagens;
  const divergentes = c.divergente_valor + c.divergente_data + c.sem_correspondencia + c.duplicado;
  return {
    resposta: `(backend fake) Na conciliação mais recente, de ${c.total} lançamentos, ${c.match_exato + c.match_tolerancia + c.match_agrupado} estão conciliados e ${divergentes} pedem revisão.`,
    respondida: true,
    links: [
      { titulo: "Abrir a comparação", caminho: `/conciliacoes/${execucao.extrato_banco_id}`, tipo: "tela" },
      { titulo: "Fechamentos", caminho: "/fechamentos", tipo: "tela" },
    ],
  };
}

async function responderPergunta(pergunta) {
  ajuda ??= await fetch(`${FRONT}/ajuda/conteudo.json`).then((r) => r.json()).catch(() => null);
  if (!ajuda) return null;
  const palavras = semAcento(pergunta).split(/[^a-z0-9]+/).filter((p) => p.length > 3);
  const candidatas = ajuda.paginas.flatMap((pagina) => pagina.funcoes.map((funcao) => {
    const texto = semAcento([funcao.titulo, funcao.faz, ...(funcao.passos ?? [])].join(" "));
    return { pagina, funcao, pontos: palavras.filter((p) => texto.includes(p)).length };
  })).filter((c) => c.pontos > 0).sort((a, b) => b.pontos - a.pontos).slice(0, 2);
  if (!candidatas.length) {
    return { resposta: "(backend fake) Não achei isso na Central de ajuda.", respondida: false, links: [] };
  }
  const [{ funcao }] = candidatas;
  const passos = funcao.passos?.map((p, i) => `${i + 1}. ${p.replace(/\*\*/g, "")}`).join("\n");
  return {
    resposta: `(backend fake) ${funcao.faz.replace(/\*\*/g, "")}${passos ? `\n${passos}` : ""}`,
    respondida: true,
    links: candidatas.map(({ pagina, funcao: f }) => ({ titulo: `${pagina.titulo} › ${f.titulo}`, caminho: `/ajuda/${pagina.id}#${f.id}`, tipo: "ajuda" })),
  };
}

/** As contas clientes que o operador vê no /admin: 25 falsas (domínio .example), para a busca e as duas páginas. */
const CONTAS_DO_PAINEL = Array.from({ length: 25 }, (_, i) => {
  const n = String(i + 1).padStart(2, "0");
  return {
    id: `a0000000-0000-4000-8000-0000000000${n}`,
    razao_social: `Cliente Exemplo ${n} Ltda`,
    cnpj: `112223330001${n}`,
    plano: i % 3 === 0 ? null : "padrao",
    situacao: ["teste", "ativo", "teste_encerrado", "sem_plano", "ativo"][i % 5],
    teste_termina_em: i % 5 === 0 ? new Date(Date.now() + (i + 1) * 86_400_000).toISOString() : null,
    assinatura_ativa: i % 5 === 1,
    inativa: i === 24,
    criada_em: new Date(Date.UTC(2026, 9, 1 + i)).toISOString(),
    cidade: i % 4 === 0 ? null : "Porto Alegre",
    uf: i % 4 === 0 ? null : "RS",
    email_do_admin: `admin${n}@cliente${n}.example`,
  };
});

// ---------- http ----------

const servidor = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const caminho = url.pathname;
  const q = url.searchParams;
  const limit = Number(q.get("limit") ?? 20);
  const offset = Number(q.get("offset") ?? 0);
  const pagina = (lista, extra = {}) => ({ total: lista.length, limit, offset, ...extra, itens: lista.slice(offset, offset + limit) });
  const metodo = req.method;
  const rota = (m, r) => metodo === m && (typeof r === "string" ? caminho === r : caminho.match(r));

  // ----- publicas: saude, sessao, links de e-mail e o atalho de dev -----

  if (rota("GET", "/health")) return json(res, 200, { status: "ok" });

  if (rota("POST", "/login")) {
    const corpo = await corpoJson(req);
    const u = usuarios.get(String(corpo.email ?? "").trim().toLowerCase());
    if (!u || u.senha !== corpo.senha) return json(res, 401, { detail: "E-mail ou senha inválidos." });
    return json(res, 200, respostaDeLogin(u));
  }

  // o catálogo da Stripe (backend #180/#183), só no mensal, com os planos definidos; 503 com a cobrança desligada
  if (rota("GET", "/assinatura/precos")) {
    if (!COBRANCA) return json(res, 503, { detail: "A cobrança não está disponível." });
    return json(res, 200, [
      ["essencial", 9900, 1, 2, 10],
      ["padrao", 29900, 10, 5, 50],
      ["avancado", 59900, 25, 10, 125],
    ].map(([plano, valor_centavos, empresas, usuarios, conciliacoes_por_mes]) => ({
      plano, periodo: "mensal", valor_centavos, promocao: promocaoDoPlano(plano, valor_centavos), moeda: "brl", limites: { empresas, usuarios, conciliacoes_por_mes },
    })));
  }

  if (rota("POST", "/register/verificar")) {
    const corpo = await corpoJson(req);
    const cnpj = String(corpo.cnpj ?? "").replace(/[.\-/\s]/g, "").toUpperCase();
    return json(res, 200, {
      email_disponivel: !usuarios.has(String(corpo.email ?? "").trim().toLowerCase()),
      cnpj_disponivel: ![...empresas.values()].some((e) => e.cnpj === cnpj),
      cnpj_situacao: "nao_verificado",
    });
  }

  if (rota("POST", "/register")) {
    const corpo = await corpoJson(req);
    const email = String(corpo.email ?? "").trim().toLowerCase();
    const cnpj = String(corpo.cnpj ?? "").replace(/[.\-/\s]/g, "").toUpperCase();
    if (usuarios.has(email)) return json(res, 409, { detail: "E-mail já cadastrado." });
    if ([...empresas.values()].some((e) => e.cnpj === cnpj)) return json(res, 409, { detail: "CNPJ já cadastrado." });
    // como o backend: a conta nasce sem plano (TESTE_NO_CADASTRO_HABILITADO desligada) e assina na Assinatura
    const conta = novaConta(randomUUID(), corpo.razao_social ?? corpo.nome, "sem_plano", null);
    novaEmpresa(conta, randomUUID(), corpo.razao_social ?? corpo.nome, cnpj);
    const u = novoUsuario(conta, randomUUID(), corpo.nome, email, "admin", corpo.senha);
    return json(res, 201, respostaDeLogin(u));
  }

  if (rota("POST", "/senha/recuperar")) {
    const { email } = await corpoJson(req);
    const alvo = String(email ?? "").trim().toLowerCase();
    if (usuarios.has(alvo)) {
      const token = randomUUID();
      recuperacoes.set(token, alvo);
      link("recuperar senha", `${FRONT}/redefinir-senha#token=${token}`);
    }
    return json(res, 202, { detail: "Se o e-mail tiver conta, o link foi enviado." });
  }

  if (rota("POST", "/senha/redefinir")) {
    const { token, senha_nova } = await corpoJson(req);
    const email = recuperacoes.get(token);
    recuperacoes.delete(token);
    if (!email || !usuarios.has(email)) return json(res, 400, { detail: "Link inválido ou expirado." });
    usuarios.get(email).senha = senha_nova;
    res.writeHead(204);
    return res.end();
  }

  if (rota("POST", "/convites/consultar") || rota("POST", "/convites/aceitar")) {
    const corpo = await corpoJson(req);
    const ref = tokensDeConvite.get(corpo.token);
    const conta = ref && contas.get(ref.conta_id);
    const convite = conta?.convites.find((c) => c.id === ref.convite_id);
    if (!convite) return json(res, 400, { detail: "Convite inválido, expirado ou já usado." });
    if (caminho === "/convites/consultar") {
      return json(res, 200, { email: convite.email, razao_social: empresas.get(conta.empresas[0]).razao_social, expira_em: convite.expira_em });
    }
    if (usuarios.has(convite.email)) return json(res, 409, { detail: "Este e-mail já tem conta." });
    const u = novoUsuario(conta, randomUUID(), String(corpo.nome ?? "").trim(), convite.email, convite.papel, corpo.senha);
    if (convite.acesso?.tipo === "empresas") {
      u.restrito = true;
      const empresa_ids = convite.acesso.empresa_ids.filter(id => conta.empresas.includes(id));
      conceder(u, { ...convite.acesso, empresa_ids }, "Gestor");
    }
    conta.convites = conta.convites.filter((c) => c !== convite);
    tokensDeConvite.delete(corpo.token);
    return json(res, 200, respostaDeLogin(u));
  }

  // POST /me/email/confirmar (#149) — publica: o link pode abrir noutro navegador
  if (rota("POST", "/me/email/confirmar")) {
    const { token } = await corpoJson(req);
    const pedido = trocasDeEmail.get(token);
    trocasDeEmail.delete(token);
    if (!pedido) return json(res, 400, { detail: "Link inválido ou expirado." });
    if (usuarios.has(pedido.emailNovo)) return json(res, 409, { detail: "E-mail já cadastrado." });
    const u = usuarios.get(pedido.emailAntigo);
    usuarios.delete(pedido.emailAntigo);
    usuarios.set(pedido.emailNovo, { ...u, email: pedido.emailNovo });
    return json(res, 200, { email: pedido.emailNovo });
  }

  // Cada cenário de aceite recebe uma conta nova. A primeira empresa nunca foi delegada.
  if (rota("POST", "/dev/convite-prazo")) {
    const c = novaConta(randomUUID(), "Escritório de teste", "ativo", "padrao");
    c.acessoPorEmpresa = true;
    novaEmpresa(c, randomUUID(), "Matriz de teste", "11222333000181");
    const filial = novaEmpresa(c, randomUUID(), "Filial de teste", "55666777000190");
    const token = randomUUID();
    const convite = { id: randomUUID(), email: randomUUID() + "@prazo.test", papel: "analista",
      criado_em: agora(), expira_em: new Date(Date.now() + 7 * 86400000).toISOString(),
      acesso: { tipo: "empresas", empresa_ids: [filial.id], prazo_dias: 1 } };
    c.convites.push(convite);
    tokensDeConvite.set(token, { conta_id: c.id, convite_id: convite.id });
    if (q.get("removida") === "1") {
      filial.removida_em = agora();
      c.empresas = c.empresas.filter(id => id !== filial.id);
    }
    return json(res, 201, { token, empresa: filial.id });
  }

  // O relógio do Playwright controla o navegador. Aqui avança o prazo só da conta sintética do teste.
  if (rota("POST", "/dev/vencimento-na-aba")) {
    naAba.acessos[0].expira_em = new Date(Date.now() + (q.get("vencido") === "1" ? -1000 : 60000)).toISOString();
    return json(res, 200, { ok: true });
  }

  // atalho so do fake: GET /fechamentos fora do ar, para o aviso "Situação do mês indisponível" (#457)
  if (rota("POST", "/dev/fechamentos-fora")) {
    fechamentosFora = q.get("ligado") === "1";
    return json(res, 200, { fechamentosFora });
  }

  // atalho so do fake: um pedido de conexao MCP novo, para testar /autorizar-conexao
  if (rota("GET", "/dev/pedido-mcp")) {
    const id = novoPedidoMcp(q.get("cliente") ?? "Claude", q.get("redirect") ?? undefined);
    return json(res, 200, { url: `${FRONT}/autorizar-conexao?pedido=${id}` });
  }

  // ----- daqui pra baixo, com Bearer -----

  if (!req.headers.authorization?.startsWith("Bearer ")) return json(res, 401, { detail: "Token ausente." });
  const eu = usuarioDoToken(req);
  if (!eu) return json(res, 401, { detail: "Usuário não encontrado. Entre de novo." });

  // o painel interno (app/api/admin.py): quem não é operador leva 403, antes da empresa ativa e da conta
  // inativa, que o /admin ignora. Aqui o operador tem a lista de contas e as promoções.
  if (caminho.startsWith("/admin/")) {
    if (!OPERADORES.has(eu.email)) return json(res, 403, { detail: "Acesso restrito à equipe do Ledgr." });
    if (rota("GET", "/admin/promocoes")) {
      const offset = Number(q.get("offset") ?? 0);
      const limit = Number(q.get("limit") ?? 20);
      return json(res, 200, { total: promocoes.length, itens: promocoes.slice(offset, offset + limit) });
    }
    if (rota("POST", "/admin/promocoes")) {
      const dados = await corpoJson(req);
      const codigo = dados.codigo ?? "LEDGR-" + randomUUID().slice(0, 8).toUpperCase();
      if (promocoes.some(p => !p.encerrada_em && p.codigo === codigo))
        return json(res, 409, { detail: "Já existe.", codigo: "codigo_em_uso" });
      if (dados.exibir_nos_precos && promocaoDoPlano(dados.plano, 100))
        return json(res, 409, { detail: "Já existe.", codigo: "promocao_visivel_ja_existe" });
      const promocao = { ...dados, codigo, id: randomUUID(), operador: eu.nome, criada_em: agora(), situacao: "vigente",
        resgates: 0, max_resgates: dados.max_resgates ?? null, fim: new Date(dados.fim + "T23:59:59-03:00").toISOString(),
        desconto: (dados.percent_off ? dados.percent_off + "%" : "R$ " + dados.amount_off / 100) +
          (dados.duracao === "repeating" ? " por " + dados.duracao_em_meses + " meses" : "") };
      promocoes.unshift(promocao);
      return json(res, 201, promocao);
    }
    const fim = rota("POST", /^\/admin\/promocoes\/([^/]+)\/encerrar$/);
    if (fim) {
      const p = promocoes.find(p => p.id === fim[1]);
      if (!p) return json(res, 404, { detail: "Não encontrada." });
      if (!p.encerrada_em) Object.assign(p, { encerrada_em: agora(), encerrada_por: eu.nome, situacao: "encerrada" });
      return json(res, 200, p);
    }
    if (!rota("GET", "/admin/contas")) return json(res, 404, { detail: "Conta não encontrada." });
    const busca = (q.get("busca") ?? "").toLowerCase();
    const situacao = q.get("situacao");
    const uf = q.get("uf");
    const lista = CONTAS_DO_PAINEL.filter(
      (c) =>
        (!busca || c.razao_social.toLowerCase().includes(busca) || c.email_do_admin.includes(busca) || c.cnpj.includes(busca.replace(/[.\-/\s]/g, ""))) &&
        (!situacao || (situacao === "inativa" ? c.inativa : !c.inativa && c.situacao === situacao)) &&
        (!uf || c.uf === (uf === "nao_informada" ? null : uf)),
    );
    return json(res, 200, pagina(lista.map((c) => ({ ...c, email_do_admin: undefined }))));
  }

  const conta = contas.get(eu.conta_id);
  const gestao = eu.papel !== "analista";
  const proibido = (detail = "Seu papel na conta não permite fazer isso.") => json(res, 403, { detail });
  const pedida = req.headers["x-ledgr-empresa"];
  const rotaDaConta = caminho === "/me" || caminho === "/empresas" || caminho.startsWith("/empresas/");
  const habilitado = conta.acessoPorEmpresa || process.env.ACESSO_POR_EMPRESA_HABILITADO === "1";
  const restrito = habilitado && eu.restrito && !gestao;
  const ativo = id => eu.acessos.find(a => a.empresa.id === id && situacaoAcesso(a) === "ativo");
  const visiveis = restrito ? conta.empresas.filter(ativo) : conta.empresas;
  if (pedida && !visiveis.includes(pedida) && !rotaDaConta) return json(res, 404, { detail: "Empresa não encontrada." });
  // a conta inativa do backend #156, para todas as contas com CONTA_INATIVA=1: escrita dá 403 com o código,
  // menos as da própria pessoa, o checkout e as revogações (app/core/conta_inativa.py, LIBERADAS)
  const liberadas = [
    /^POST \/me\/(senha|email)$/,
    /^PATCH \/me\/preferencias$/,
    /^DELETE \/me$/,
    /^(PUT|DELETE) \/empresas\/[^/]+\/favorita$/,
    /^POST \/assinatura\/(checkout|portal)$/,
    /^POST \/logout$/,
    /^DELETE \/empresa\/integracao-sistema$/,
    /^PATCH \/empresa\/usuarios\/[^/]+\/acesso$/, // só para ligar a restrição, conferido na rota
    /^POST \/empresa\/usuarios\/[^/]+\/acessos\/[^/]+\/revogar$/,
    /^DELETE \/(chaves-api|conexoes-mcp|empresa\/usuarios)\/[^/]+$/,
    /^DELETE \/fechamentos\/[^/]+\/links\/[^/]+$/,
  ];
  const recusarContaInativa = () => json(res, 403, {
    detail: "Esta conta está inativa. Você pode consultar e exportar os dados, mas não pode fazer alterações. Fale com o Ledgr para reativar.",
    codigo: "conta_inativa",
  });
  if (process.env.CONTA_INATIVA === "1" && metodo !== "GET" && !liberadas.some((r) => r.test(`${metodo} ${caminho}`))) {
    return recusarContaInativa();
  }
  const b = empresas.get(pedida && conta.empresas.includes(pedida) ? pedida : conta.empresas[0]);
  const semCorpo = () => (res.writeHead(204), res.end());

  // o fake não guarda sessão: o logout (backend #200) só responde
  if (rota("POST", "/logout")) return semCorpo();

  // ----- a pessoa (/me) -----

  if (rota("GET", "/me")) {
    const plano = MAXIMOS[conta.plano] ?? MAXIMOS.padrao;
    return json(res, 200, {
      id: eu.id, conta_id: conta.id, empresa_id: b.id, nome: eu.nome, email: eu.email,
      razao_social: b.razao_social, cnpj: b.cnpj,
      metodos_login: ["senha"],
      papel: eu.papel,
      acesso_por_empresa_habilitado: !!habilitado, acesso_restrito: !!restrito,
      empresas: visiveis.map(id => ({ ...empresaDoMe(empresas.get(id)), acesso_expira_em: restrito ? ativo(id).expira_em : null })),
      preferencias: eu.preferencias,
      situacao: conta.situacao,
      plano: conta.plano,
      teste_termina_em: conta.teste_termina_em,
      // a assinatura na Stripe (backend #180): só a conta que assina pelo cartão tem
      assinatura: conta.assinatura ?? null,
      cobranca_habilitada: COBRANCA,
      mcp_liberado: mcpLiberado(conta),
      integracao_sistema_habilitada: INTEGRACAO_SISTEMA,
      // backend #214: com CONTA_INATIVA=1 toda conta do fake está inativa
      conta_inativa: process.env.CONTA_INATIVA === "1",
      conta_inativada_em: process.env.CONTA_INATIVA === "1" ? "2026-12-01T12:00:00+00:00" : null,
      limites: {
        empresas: { usadas: conta.empresas.length, maximo: plano.empresas },
        usuarios: { usados: pessoasDaConta(conta.id).length, maximo: plano.usuarios },
      },
    });
  }

  if (rota("PATCH", "/me/preferencias")) {
    eu.preferencias = { ...(eu.preferencias ?? {}), ...(await corpoJson(req)) };
    return json(res, 200, eu.preferencias);
  }

  if (rota("POST", "/me/senha")) {
    const { senha_atual, senha_nova } = await corpoJson(req);
    if (eu.senha !== senha_atual) return json(res, 400, { detail: "Senha atual incorreta." });
    if (String(senha_nova ?? "").length < 8) return json(res, 422, { detail: "A senha nova precisa de 8 caracteres ou mais." });
    eu.senha = senha_nova;
    return semCorpo();
  }

  if (rota("POST", "/me/email")) {
    const corpo = await corpoJson(req);
    const emailNovo = String(corpo.email_novo ?? "").trim().toLowerCase();
    if (eu.senha !== corpo.senha_atual) return json(res, 400, { detail: "Senha atual incorreta." });
    if (emailNovo === eu.email) return json(res, 422, { detail: "O e-mail novo é igual ao atual." });
    if (usuarios.has(emailNovo)) return json(res, 409, { detail: "E-mail já cadastrado." });
    const token = randomUUID();
    trocasDeEmail.set(token, { emailAntigo: eu.email, emailNovo });
    link("troca de e-mail", `${FRONT}/confirmar-email#token=${token}`);
    return json(res, 202, { email_novo: emailNovo, expira_em: new Date(Date.now() + 3600_000).toISOString() });
  }

  if (rota("DELETE", "/me")) {
    const { senha_atual } = await corpoJson(req);
    if (eu.senha !== senha_atual) return json(res, 400, { detail: "Senha atual incorreta." });
    if (eu.papel === "admin" && pessoasDaConta(conta.id).length > 1) {
      return json(res, 409, { detail: "Transfira o papel de admin para outra pessoa antes de desativar a sua conta." });
    }
    usuarios.delete(eu.email);
    return semCorpo();
  }

  // o portal do cliente da Stripe: um endereço com a forma do de verdade, porque o e2e roda o app em produção,
  // que só aceita https://billing.stripe.com/ (o e2e intercepta a ida; à mão, a Stripe mostra a sessão inválida)
  if (rota("POST", "/assinatura/portal")) {
    if (!COBRANCA) return json(res, 503, { detail: "A cobrança não está disponível no momento." });
    if (eu.papel !== "admin") return proibido("Só o admin gerencia a assinatura.");
    if (!conta.assinatura) return json(res, 409, { detail: "Sua conta ainda não tem assinatura para gerenciar." });
    return json(res, 200, { url: "https://billing.stripe.com/p/session/test_ledgr_fake" });
  }

  // o código de ativação das empresas piloto (backend #284, nota "integracao-do-codigo-de-ativacao"): o
  // backend aceita minúsculas, espaços e hífens; ATIVA-ABCD-EFGH libera o Avançado por 30 dias. Os dois 409
  // e o 429 também saem pelos códigos SIMULAR-*, porque a tela esconde o campo das contas que os teriam de
  // verdade. Nenhuma recusa gasta o código, e ele vale de novo (o e2e roda mais de uma vez no mesmo fake)
  if (rota("POST", "/assinatura/codigo")) {
    const bruto = (await corpoJson(req)).codigo;
    if (eu.papel !== "admin") return proibido("Só o admin usa um código de ativação.");
    if (typeof bruto !== "string" || bruto.length < 1 || bruto.length > 64) {
      return json(res, 422, { detail: [{ type: "string_too_long", loc: ["body", "codigo"], msg: "String should have between 1 and 64 characters" }] });
    }
    const codigo = bruto.replace(/[\s-]/g, "").toUpperCase();
    if (codigo === "SIMULAR429") return json(res, 429, { detail: "Muitas tentativas." }, { "Retry-After": "120" });
    const ativa = ["ativo", "pagamento_pendente"].includes(conta.situacao) || ["active", "trialing", "past_due", "incomplete"].includes(conta.assinatura?.status);
    if (codigo === "SIMULAR409" || ativa) return json(res, 409, { detail: "Sua conta já está ativa." });
    if (codigo === "SIMULAR409ENCERRADA" || conta.assinatura) {
      return json(res, 409, { detail: "O código não vale para contas que já iniciaram uma assinatura. Para usar o Ledgr, assine pela área de assinatura." });
    }
    if (codigo !== "ATIVAABCDEFGH") return json(res, 422, { detail: "Código inválido, expirado ou já usado." });
    Object.assign(conta, { plano: "avancado", situacao: "teste", teste_termina_em: new Date(Date.now() + 30 * 86400000).toISOString() });
    return json(res, 200, { plano: conta.plano, teste_termina_em: conta.teste_termina_em, situacao: conta.situacao });
  }

  // ----- empresas da conta -----

  const respostaRemovida = (e) => ({ id: e.id, razao_social: e.razao_social, ...comNome(e), cnpj: e.cnpj,
    removida_em: e.removida_em, removida_por_nome: e.removida_por_nome, apagar_em: e.apagar_em });
  if (rota("GET", "/empresas/removidas")) {
    if (!gestao) return proibido();
    return json(res, 200, { itens: [...empresas.values()]
      .filter((e) => e.conta_id === conta.id && e.removida_em && Date.parse(e.apagar_em) > Date.now())
      .sort((a, b) => b.removida_em.localeCompare(a.removida_em)).map(respostaRemovida) });
  }
  const removerEmpresa = rota("DELETE", /^\/empresas\/([0-9a-f-]{36})$/i);
  if (removerEmpresa) {
    if (!gestao) return proibido();
    const alvo = conta.empresas.includes(removerEmpresa[1]) ? empresas.get(removerEmpresa[1]) : null;
    if (!alvo) return json(res, 404, { detail: "Empresa não encontrada." });
    if (alvo.id === conta.principal_id) return json(res, 409, { codigo: "empresa_principal", detail: "A empresa principal da conta não pode ser removida." });
    if (conta.empresas.length <= 1) return json(res, 409, { codigo: "ultima_empresa", detail: "A última empresa ativa não pode ser removida." });
    Object.assign(alvo, { removida_em: agora(), removida_por_nome: eu.nome, apagar_em: emDias(30) });
    conta.empresas = conta.empresas.filter((id) => id !== alvo.id);
    for (const chave of conta.chaves) {
      if (chave.empresa_id === alvo.id) chave.revogada_em ??= agora();
    }
    // a empresa sai da conexão; só a última a revoga, e a lista dela fica guardada (#281)
    for (const c of conta.conexoes) {
      if (!c.empresa_ids.includes(alvo.id)) continue;
      if (c.empresa_ids.some((id) => id !== alvo.id && conta.empresas.includes(id))) c.empresa_ids = c.empresa_ids.filter((id) => id !== alvo.id);
      else c.revogada_em ??= agora();
    }
    return json(res, 200, respostaRemovida(alvo));
  }
  const restaurarEmpresa = rota("POST", /^\/empresas\/([0-9a-f-]{36})\/restaurar$/i);
  if (restaurarEmpresa) {
    if (!gestao) return proibido();
    const alvo = empresas.get(restaurarEmpresa[1]);
    if (!alvo || alvo.conta_id !== conta.id || !alvo.removida_em || Date.parse(alvo.apagar_em) <= Date.now()) return json(res, 404, { detail: "Empresa não encontrada." });
    const maximo = (MAXIMOS[conta.plano] ?? MAXIMOS.padrao).empresas;
    if (maximo !== null && conta.empresas.length >= maximo) return json(res, 402, { detail: `O plano permite ${maximo} empresas.` });
    Object.assign(alvo, { removida_em: null, removida_por_nome: null, apagar_em: null });
    conta.empresas.push(alvo.id);
    return json(res, 200, empresaCliente(alvo));
  }

  if (rota("GET", "/empresas")) return json(res, 200, { itens: visiveis.map((id) => empresas.get(id)).sort(porNome).map(empresaCliente) });

  const editarEmpresa = NOME_DE_EXIBICAO && rota("PATCH", /^\/empresas\/([0-9a-f-]{36})$/i);
  if (editarEmpresa) {
    if (!gestao) return proibido();
    const alvo = conta.empresas.includes(editarEmpresa[1]) ? empresas.get(editarEmpresa[1]) : null;
    if (!alvo) return json(res, 404, { detail: "Empresa não encontrada." });
    const corpo = await corpoJson(req);
    const chaves = Object.keys(corpo ?? {});
    if (!chaves.length || chaves.some((c) => c !== "nome_exibicao" && c !== "razao_social")) return json(res, 422, { detail: "Campo inválido." });
    if ("nome_exibicao" in corpo) {
      const nome = corpo.nome_exibicao;
      if (nome !== null && typeof nome !== "string") return json(res, 422, { detail: "Nome inválido." });
      const aparado = (nome ?? "").trim();
      if (aparado.length > 120) return json(res, 422, { detail: "O nome pode ter até 120 caracteres." });
      alvo.nome_exibicao = aparado || null;
    }
    if ("razao_social" in corpo) {
      const razao = typeof corpo.razao_social === "string" ? corpo.razao_social.trim() : "";
      if (!razao) return json(res, 422, { detail: "Informe a razão social." });
      alvo.razao_social = razao;
    }
    return json(res, 200, empresaCliente(alvo));
  }

  if (rota("POST", "/empresas")) {
    if (!gestao) return proibido();
    const { cnpj, razao_social } = await corpoJson(req);
    const limpo = String(cnpj ?? "").toUpperCase();
    if (conta.empresas.some((id) => empresas.get(id).cnpj === limpo)) return json(res, 409, { detail: "Esta empresa já está cadastrada." });
    const removida = [...empresas.values()].find((e) => e.conta_id === conta.id && e.cnpj === limpo && e.removida_em);
    if (removida) return json(res, 409, Date.parse(removida.apagar_em) > Date.now()
      ? { codigo: "empresa_removida", empresa_id: removida.id, apagar_em: removida.apagar_em, detail: "Esta empresa foi removida da conta e ainda pode ser restaurada." }
      : { codigo: "empresa_sendo_apagada", detail: "Esta empresa foi removida e está sendo apagada. Tente cadastrá-la de novo mais tarde." });
    const maximo = (MAXIMOS[conta.plano] ?? MAXIMOS.padrao).empresas;
    if (maximo !== null && conta.empresas.length >= maximo) return json(res, 402, { detail: `O plano permite ${maximo} empresas.` });
    return json(res, 201, empresaCliente(novaEmpresa(conta, randomUUID(), String(razao_social).trim(), limpo)));
  }

  // ----- equipe e convites -----

  if (rota("GET", "/empresa/usuarios")) return json(res, 200, {
    itens: pessoasDaConta(conta.id).map(u => ({ ...pessoa(u), ...(habilitado && gestao && camposDeAcesso(u)) })),
  });

  const acesso = caminho.match(/^\/empresa\/usuarios\/([^/]+)\/(acessos?)(?:\/([^/]+)\/(estender|revogar))?$/);
  if (acesso) {
    if (!gestao) return proibido();
    const u = pessoasDaConta(conta.id).find(u => u.id === acesso[1]);
    if (!habilitado || !u) return json(res, 404, { detail: "Indisponível." });
    if (metodo === "GET") return json(res, 200, { restrito: u.restrito,
      itens: u.acessos.map(a => ({ ...a, situacao: situacaoAcesso(a) })) });
    if (metodo === "PATCH") {
      const { restrito } = await corpoJson(req);
      if (process.env.CONTA_INATIVA === "1" && restrito !== true) return recusarContaInativa();
      u.restrito = restrito;
    } else if (!acesso[3]) {
      const selecao = await corpoJson(req);
      if (selecao.empresa_ids.some(id => !conta.empresas.includes(id))) return json(res, 404, { detail: "Empresa não encontrada." });
      conceder(u, selecao, eu.nome);
    } else {
      const a = u.acessos.find(a => a.id === acesso[3]);
      if (!a) return json(res, 404, { detail: "Acesso não encontrado." });
      if (acesso[4] === "estender") a.expira_em = vencimento(await corpoJson(req), Math.max(Date.now(), Date.parse(a.expira_em)));
      else Object.assign(a, { revogado_em: agora(), revogado_por: { nome: eu.nome } });
    }
    return json(res, 200, camposDeAcesso(u));
  }

  const umaPessoa = rota("PATCH", /^\/empresa\/usuarios\/([^/]+)$/) || rota("DELETE", /^\/empresa\/usuarios\/([^/]+)$/);
  if (umaPessoa) {
    const alvo = pessoasDaConta(conta.id).find((u) => u.id === decodeURIComponent(umaPessoa[1]));
    if (!alvo) return json(res, 404, { detail: "Pessoa não encontrada." });
    if (alvo.papel === "admin") return json(res, 409, { detail: "Transfira o papel de admin antes." });
    if (metodo === "PATCH") {
      if (eu.papel !== "admin") return proibido("Só o admin muda papéis.");
      const { papel } = await corpoJson(req);
      if (papel !== "gestor" && papel !== "analista") return json(res, 422, { detail: "Papel inválido." });
      alvo.papel = papel;
      return json(res, 200, pessoa(alvo));
    }
    if (eu.papel !== "admin") return proibido("Só o admin remove pessoas.");
    usuarios.delete(alvo.email);
    return semCorpo();
  }

  if (rota("POST", "/empresa/admin/transferencia")) {
    if (eu.papel !== "admin") return proibido("Só o admin transfere o papel.");
    const { usuario_id, senha_atual } = await corpoJson(req);
    if (eu.senha !== senha_atual) return json(res, 400, { detail: "Senha atual incorreta." });
    const alvo = pessoasDaConta(conta.id).find((u) => u.id === usuario_id);
    if (!alvo || alvo === eu) return json(res, 404, { detail: "Pessoa não encontrada." });
    alvo.papel = "admin";
    eu.papel = "gestor";
    return json(res, 200, { itens: pessoasDaConta(conta.id).map(pessoa) });
  }

  if (rota("GET", "/empresa/convites")) {
    if (!gestao) return proibido();
    return json(res, 200, { itens: conta.convites });
  }

  if (rota("POST", "/empresa/convites")) {
    if (!gestao) return proibido();
    const { email, papel, acesso } = await corpoJson(req);
    if ((papel === "gestor" && acesso) || (papel === "analista" && habilitado && !acesso))
      return json(res, 422, { detail: "Confira o acesso." });
    if (acesso?.tipo === "empresas" && !habilitado)
      return json(res, 409, { detail: "Indisponível.", codigo: "acesso_por_empresa_desligado" });
    const alvo = String(email ?? "").trim().toLowerCase();
    if (papel !== "gestor" && papel !== "analista") return json(res, 422, { detail: "Papel inválido." });
    if (eu.papel === "gestor" && papel !== "analista") return proibido("O gestor convida só analistas.");
    if (usuarios.has(alvo)) return json(res, 409, { detail: "Este e-mail já tem conta." });
    // como no backend: o convite novo cancela o pendente do mesmo e-mail, e o link antigo deixa de valer
    conta.convites = conta.convites.filter((c) => c.email !== alvo);
    const convite = { id: randomUUID(), email: alvo, papel, acesso, criado_em: agora(), expira_em: new Date(Date.now() + 7 * 86400000).toISOString() };
    conta.convites.push(convite);
    const token = randomUUID();
    tokensDeConvite.set(token, { conta_id: conta.id, convite_id: convite.id });
    link(`convite para ${alvo}`, `${FRONT}/aceitar-convite#token=${token}`);
    return json(res, 201, convite);
  }

  const umConvite = rota("DELETE", /^\/empresa\/convites\/([^/]+)$/);
  if (umConvite) {
    if (!gestao) return proibido();
    conta.convites = conta.convites.filter((c) => c.id !== decodeURIComponent(umConvite[1]));
    return semCorpo();
  }

  // ----- importacao via IA (#224/#225): o bastante para ver as telas e remover uma linha. Um arquivo
  // com "erro" no conteudo volta com a tabela de erros; qualquer outro vira um rascunho de exemplo, com
  // seis linhas ou com quantas o arquivo pedir em "linhas": N (para ver as paginas da revisao, #730). -----

  if (rota("GET", "/importacoes-ia/prompt")) {
    return json(res, 200, { versao_schema: "1", versao_prompt: "1", prompt:
      "Você vai receber o PDF de um relatório de lançamentos de um sistema de gestão.\nLeia todas as páginas e devolva SOMENTE um JSON, sem texto antes ou depois, neste formato:\n{ \"versao_schema\": \"1\", \"lancamentos\": [ { \"data\": \"AAAA-MM-DD\", \"descricao\": \"…\", \"valor\": -120.50 } ] }\nRegras: uma entrada por lançamento; saída com valor negativo; ponto nos centavos; não some nem agrupe linhas." });
  }
  if (rota("POST", "/importacoes-ia")) {
    const pedacos = [];
    for await (const p of req) pedacos.push(p);
    const conteudo = Buffer.concat(pedacos).toString("utf8");
    if (conteudo.includes("erro")) {
      return json(res, 422, { detail: "O arquivo não passou na conferência", erros: [
        { lancamento: 4, caminho: "lancamentos[3].valor", mensagem: "O valor precisa ser um número, com ponto nos centavos." },
        { lancamento: 7, caminho: "lancamentos[6].data", mensagem: "A data precisa estar no formato AAAA-MM-DD." },
        { lancamento: null, caminho: "", mensagem: "O arquivo não traz o campo versao_schema." } ] });
    }
    const id = randomUUID();
    const exemplo = [["2026-10-01", "Mercado Sol · venda balcão", 1250], ["2026-10-01", "Tarifa bancária", -89.9],
      ["2026-10-02", "Moinho Sul · NF 4821", -3480], ["2026-10-03", "Cielo · recebíveis", 6212.45],
      ["2026-10-05", "Folha de outubro", -12400], ["2026-10-08", "iFood · repasse", 2845.3]];
    importacoesIa.set(id, Array.from({ length: Number(conteudo.match(/"linhas":\s*(\d+)/)?.[1] ?? exemplo.length) }, (_, i) => {
      const [data, descricao, valor] = exemplo[i % exemplo.length];
      return { id: randomUUID(), numero: i + 1, data, descricao, valor };
    }));
    return json(res, 201, { importacao_id: id, quantidade_lancamentos: importacoesIa.get(id).length,
      ...saldoDaImportacao(importacoesIa.get(id)) });
  }
  if (rota("POST", "/importacoes-ia/do-sistema")) {
    if (!INTEGRACAO_SISTEMA) return json(res, 404, { detail: "Not Found" });
    const { de, ate } = await corpoJson(req);
    const dataOk = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
    if (!dataOk(de) || !dataOk(ate) || de > ate) {
      return json(res, 422, { detail: "Período inválido. Informe datas válidas no formato AAAA-MM-DD." });
    }
    if (dias(de, ate) > 92) {
      return json(res, 422, { detail: "O período máximo por busca é de 92 dias." });
    }
    if (!b.integracao) {
      return json(res, 409, {
        codigo: "integracao_nao_configurada",
        detail: "Esta empresa ainda não configurou a integração com o sistema.",
      });
    }
    // gatilho opcional na URL configurada (`/simular/<codigo>`) ou env `INTEGRACAO_SISTEMA_ERRO` para testar cada erro
    const simulacao = process.env.INTEGRACAO_SISTEMA_ERRO || b.integracao.url.match(/\/simular\/([a-z0-9_]+)/)?.[1] || "";
    const ERROS_SIMULADOS = {
      integracao_indisponivel: [503, { codigo: "integracao_indisponivel", detail: "Integração com o sistema indisponível no momento." }],
      sistema_sem_lancamentos: [422, { codigo: "sistema_sem_lancamentos", detail: "O sistema não tem lançamentos nesse período." }],
      sistema_recusou_a_chave: [502, { codigo: "sistema_recusou_a_chave", detail: "O sistema recusou a chave. Confira a chave da integração em Configurações." }],
      sistema_nao_respondeu: [502, { codigo: "sistema_nao_respondeu", detail: "O sistema não respondeu. Tente de novo ou envie o arquivo." }],
      sistema_indisponivel: [502, { codigo: "sistema_indisponivel", detail: "O sistema está com problemas agora. Tente de novo ou envie o arquivo." }],
      sistema_redirecionou: [502, { codigo: "sistema_redirecionou", detail: "O endereço do sistema redirecionou. Confira a URL da integração." }],
      sistema_resposta_grande_demais: [502, { codigo: "sistema_resposta_grande_demais", detail: "O sistema devolveu um arquivo maior que 5 MB. Escolha um período menor." }],
      sistema_resposta_invalida: [502, { codigo: "sistema_resposta_invalida", detail: "O arquivo devolvido pelo sistema não é um JSON válido." }],
      sistema_resposta_invalida_erros: [502, {
        codigo: "sistema_resposta_invalida",
        detail: "O arquivo do sistema não passou na conferência",
        total_erros: 2,
        erros: [
          { lancamento: 2, caminho: "lancamentos[1].valor", mensagem: "O valor precisa ser um número, com ponto nos centavos." },
          { lancamento: 5, caminho: "lancamentos[4].data", mensagem: "A data precisa estar no formato AAAA-MM-DD." },
        ],
      }],
      sistema_endereco_nao_permitido: [502, { codigo: "sistema_endereco_nao_permitido", detail: "O endereço do sistema não é permitido. Confira a configuração da integração." }],
      limite_429: [429, { detail: "Muitas buscas seguidas. Espere um minuto e tente de novo." }],
    };
    if (simulacao && ERROS_SIMULADOS[simulacao]) {
      // para simular a recuperação de "resposta grande demais", falha acima de 15 dias e passa no período menor
      if (simulacao !== "sistema_resposta_grande_demais" || dias(de, ate) > 15) {
        const [statusErro, corpoErro] = ERROS_SIMULADOS[simulacao];
        return json(res, statusErro, corpoErro);
      }
    }
    const id = randomUUID();
    // gera lançamentos mensais (dias 05, 10 e 18) de cada mês coberto e filtra estritamente por [de, ate]
    const candidatos = [];
    let [anoCur, mesCur] = de.slice(0, 7).split("-").map(Number);
    const [anoFim, mesFim] = ate.slice(0, 7).split("-").map(Number);
    while (anoCur < anoFim || (anoCur === anoFim && mesCur <= mesFim)) {
      const ym = `${anoCur}-${String(mesCur).padStart(2, "0")}`;
      candidatos.push(
        [`${ym}-05`, "Recebimento Construtora Alicerce", 1250.4],
        [`${ym}-10`, "Fornecedor Cimento Forte", -830.0],
        [`${ym}-18`, "Serviço de entrega · ERP", -195.5],
      );
      mesCur += 1;
      if (mesCur > 12) {
        mesCur = 1;
        anoCur += 1;
      }
    }
    let selecionados = candidatos.filter(([data]) => data >= de && data <= ate);
    // se a janela escolhida não cair nos dias 05/10/18 (ex.: 20 a 25), cria linhas dentro de [de, ate]
    if (selecionados.length === 0) {
      selecionados = [[de, "Recebimento no período · ERP", 740.0]];
      if (ate > de) selecionados.push([ate, "Pagamento no período · ERP", -310.25]);
    }
    const itens = selecionados.map(([data, descricao, valor], i) => ({
      id: randomUUID(),
      numero: i + 1,
      data,
      descricao,
      valor,
    }));
    importacoesIa.set(id, itens);
    const soma = (f) => itens.filter(f).reduce((t, l) => t + l.valor, 0).toFixed(2);
    return json(res, 201, {
      importacao_id: id,
      status: "rascunho",
      quantidade_lancamentos: itens.length,
      periodo_inicio: itens[0].data,
      periodo_fim: itens.at(-1).data,
      total_entradas: soma((l) => l.valor > 0),
      total_saidas: soma((l) => l.valor < 0),
      expira_em: new Date(Date.now() + 7 * 864e5).toISOString(),
      ...saldoDaImportacao(itens),
    });
  }
  const umaImportacao = caminho.match(/^\/importacoes-ia\/([^/]+)$/);
  if (umaImportacao && metodo === "GET") {
    const itens = importacoesIa.get(umaImportacao[1]);
    if (b.extratos.get(umaImportacao[1])?.formato === "json") {
      return json(res, 409, { detail: "Esta importação já foi confirmada." });
    }
    if (!itens) return json(res, 404, { detail: "Importação não encontrada." });
    const soma = (f) => itens.filter(f).reduce((t, l) => t + l.valor, 0).toFixed(2);
    // `numero` e a posicao atual, como no backend: depois de uma remocao, as linhas seguintes descem uma
    return json(res, 200, { ...pagina(itens.map((l, i) => ({ ...l, numero: i + 1 }))), importacao_id: umaImportacao[1], resumo: { quantidade: itens.length,
      total_entradas: soma((l) => l.valor > 0), total_saidas: soma((l) => l.valor < 0), periodo_inicio: itens[0]?.data ?? null,
      periodo_fim: itens.at(-1)?.data ?? null, expira_em: new Date(Date.now() + 7 * 864e5).toISOString(),
      ...saldoDaImportacao(itens) } });
  }
  const resumoIa = (itens) => {
    const soma = (f) => itens.filter(f).reduce((t, l) => t + l.valor, 0).toFixed(2);
    return { quantidade: itens.length, total_entradas: soma((l) => l.valor > 0), total_saidas: soma((l) => l.valor < 0),
      periodo_inicio: itens.map((l) => l.data).sort()[0] ?? null, periodo_fim: itens.map((l) => l.data).sort().at(-1) ?? null,
      expira_em: new Date(Date.now() + 7 * 864e5).toISOString(), ...saldoDaImportacao(itens) };
  };
  const linhasIa = rota("POST", /^\/importacoes-ia\/([^/]+)\/lancamentos$/);
  if (linhasIa) {
    const itens = importacoesIa.get(linhasIa[1]);
    if (!itens) return json(res, 404, { detail: "Importação não encontrada." });
    const c = await corpoJson(req);
    const lancamento = { id: randomUUID(), numero: itens.length + 1, data: c.data, descricao: c.descricao, valor: Number(c.valor) };
    itens.push(lancamento);
    return json(res, 201, { lancamento, resumo: resumoIa(itens) });
  }
  const editaLinhaIa = rota("PATCH", /^\/importacoes-ia\/([^/]+)\/lancamentos\/([^/]+)$/);
  if (editaLinhaIa) {
    const itens = importacoesIa.get(editaLinhaIa[1]) ?? [];
    const l = itens.find((x) => x.id === editaLinhaIa[2]);
    if (!l) return json(res, 404, { detail: "Lançamento não encontrado." });
    const c = await corpoJson(req);
    Object.assign(l, { data: c.data, descricao: c.descricao, valor: Number(c.valor) });
    return json(res, 200, { lancamento: { ...l, numero: itens.indexOf(l) + 1 }, resumo: resumoIa(itens) });
  }
  const confirmaIa = rota("POST", /^\/importacoes-ia\/([^/]+)\/confirmar$/);
  if (confirmaIa) {
    const itens = importacoesIa.get(confirmaIa[1]);
    if (b.extratos.get(confirmaIa[1])?.formato === "json") {
      return json(res, 409, { detail: "Esta importação já foi confirmada." });
    }
    if (!itens) return json(res, 404, { detail: "Importação não encontrada." });
    const lancamentos = itens.map((l) => ({ data: l.data, descricao: l.descricao, valor: l.valor.toFixed(2) }));
    const vistas = new Map();
    for (const l of lancamentos) {
      const k = `${l.valor}|${l.data}|${normalizar(l.descricao)}`;
      vistas.set(k, (vistas.get(k) ?? 0) + 1);
      Object.defineProperty(l, "ocorrencia", { value: vistas.get(k) });
    }
    const datas = lancamentos.map((l) => l.data).sort();
    const extratoId = confirmaIa[1];
    b.extratos.set(extratoId, { origem: "sistema", nome: "ledgr-lancamentos.json", formato: "json", lancamentos, erros: [],
      periodoInicio: datas[0] ?? null, periodoFim: datas.at(-1) ?? null, enviadoEm: agora() });
    importacoesIa.delete(confirmaIa[1]);
    return json(res, 200, { extrato_id: extratoId });
  }
  if (umaImportacao && metodo === "DELETE") {
    importacoesIa.delete(umaImportacao[1]);
    return semCorpo();
  }
  const umaLinhaIa = rota("DELETE", /^\/importacoes-ia\/([^/]+)\/lancamentos\/([^/]+)$/);
  if (umaLinhaIa) {
    const itens = importacoesIa.get(umaLinhaIa[1]) ?? [];
    const posicao = itens.findIndex((l) => l.id === umaLinhaIa[2]);
    if (posicao < 0) return json(res, 404, { detail: "Lançamento não encontrado." });
    itens.splice(posicao, 1);
    return semCorpo();
  }

  // ----- chaves da API (#135) e conexoes MCP (#136) -----

  if (caminho.startsWith("/chaves-api") && !gestao) return proibido("Só o admin ou o gestor gerenciam chaves da API.");
  if (rota("GET", "/chaves-api")) return json(res, 200, { itens: conta.chaves.map((c) => chaveApi(conta, c)) });
  if (rota("POST", "/chaves-api")) {
    const { nome, empresa_id } = await corpoJson(req);
    if (conta.chaves.filter((c) => !c.revogada_em).length >= 10) return json(res, 409, { detail: "A conta já tem 10 chaves ativas. Revogue uma antes." });
    if (empresa_id && !conta.empresas.includes(empresa_id)) return json(res, 422, { detail: "Empresa fora da conta." });
    const segredo = randomUUID().replace(/-/g, "");
    const c = { id: randomUUID(), nome: String(nome).trim(), prefixo: segredo.slice(0, 8), empresa_id: empresa_id ?? null,
      criada_por: eu.nome, criado_em: agora(), ultimo_uso_em: null, revogada_em: null };
    conta.chaves.unshift(c);
    return json(res, 201, { ...chaveApi(conta, c), chave: `ledgr_${c.prefixo}_${segredo.slice(8)}` });
  }
  const umaChave = rota("DELETE", /^\/chaves-api\/([^/]+)$/);
  if (umaChave) {
    const c = conta.chaves.find((x) => x.id === umaChave[1]);
    if (!c) return json(res, 404, { detail: "Chave não encontrada." });
    c.revogada_em ??= agora();
    return semCorpo();
  }

  // com MCP_HABILITADO desligado, o backend responde 404 em todas as rotas de conexão
  if (!MCP && caminho.startsWith("/conexoes-mcp")) return json(res, 404, { detail: "Not Found" });
  const pedido = caminho.match(/^\/conexoes-mcp\/pedidos\/([^/]+)(\/aprovar|\/recusar)?$/);
  if (pedido) {
    const p = pedidosMcp.get(pedido[1]);
    if (!p || Date.parse(p.expira_em) < Date.now()) return json(res, 404, { detail: "Pedido não encontrado ou expirado." });
    if (metodo === "GET") {
      return json(res, 200, { cliente: p.cliente, origem: { host: p.host, loopback: p.loopback }, escopo: "leitura",
        descricao_escopo: "Ler extratos, conciliações e fechamentos das empresas que você escolher. Não altera nada.", expira_em: p.expira_em,
        empresas: visiveis.map((id) => empresaDoMe(empresas.get(id))), mcp_liberado: mcpLiberado(conta) });
    }
    if (pedido[2] === "/recusar") {
      pedidosMcp.delete(pedido[1]);
      return json(res, 200, { redirecionar_para: `${p.redirect}?error=access_denied&state=${p.state}` });
    }
    if (!gestao) return proibido("Só o admin ou o gestor autorizam conexões.");
    // backend #323: sem a conexão no plano, 402 com o código; o pedido não é gasto
    if (!mcpLiberado(conta)) {
      return json(res, 402, { detail: "O plano da sua conta não inclui a conexão com assistentes de IA.", codigo: "plano_sem_mcp" });
    }
    const corpo = await corpoJson(req);
    // como no backend, o pedido só é gasto quando a conexão nasce: um 422, 404 ou 409 deixa tentar de novo
    if (corpo.empresa_id !== undefined && corpo.empresa_ids !== undefined) return json(res, 422, { detail: "Mande `empresa_ids` ou `empresa_id`, não os dois." });
    if (corpo.empresa_id === undefined && corpo.empresa_ids === undefined) return json(res, 422, { detail: "Mande `empresa_ids`, com pelo menos uma empresa." });
    const empresa_ids = corpo.empresa_ids ?? [corpo.empresa_id];
    if (!Array.isArray(empresa_ids) || !empresa_ids.length || new Set(empresa_ids).size !== empresa_ids.length) return json(res, 422, { detail: "`empresa_ids` precisa de pelo menos uma empresa, sem repetir." });
    if (!empresa_ids.every((id) => conta.empresas.includes(id))) return json(res, 404, { detail: "Empresa não encontrada." });
    if (conta.conexoes.filter((c) => !c.revogada_em).length >= 10) return json(res, 409, { detail: "A conta já tem 10 conexões ativas." });
    pedidosMcp.delete(pedido[1]);
    conta.conexoes.unshift({ id: randomUUID(), cliente: p.cliente, empresa_ids, criada_por: eu.nome, criado_em: agora(), ultimo_uso_em: null, revogada_em: null });
    return json(res, 200, { redirecionar_para: `${p.redirect}?code=${randomUUID()}&state=${p.state}` });
  }
  if (caminho.startsWith("/conexoes-mcp") && !gestao) return proibido("Só o admin ou o gestor veem as conexões.");
  if (rota("GET", "/conexoes-mcp")) return json(res, 200, { itens: conta.conexoes.map((c) => conexao(c, conta)).filter(Boolean) });
  const umaConexao = rota("DELETE", /^\/conexoes-mcp\/([^/]+)$/);
  if (umaConexao) {
    const c = conta.conexoes.find((x) => x.id === umaConexao[1]);
    if (!c) return json(res, 404, { detail: "Conexão não encontrada." });
    c.revogada_em ??= agora();
    return semCorpo();
  }

  if (rota("POST", "/assistente/perguntas")) {
    const { pergunta } = await corpoJson(req);
    if (!pergunta || String(pergunta).length > 500) return json(res, 422, { detail: "Pergunta vazia ou longa demais." });
    const resposta = (ASSISTENTE_DADOS && responderComDados(b, String(pergunta))) || (await responderPergunta(String(pergunta)));
    return resposta ? json(res, 200, resposta) : json(res, 503, { detail: "Assistente indisponível." });
  }

  // ----- dados da empresa ativa -----

  if (caminho === "/empresa/configuracoes") {
    if (metodo === "PUT") {
      const { tolerancia_dias } = await corpoJson(req);
      if (!Number.isInteger(tolerancia_dias) || tolerancia_dias < 0 || tolerancia_dias > TOLERANCIA_MAXIMA) {
        return json(res, 422, { detail: `A tolerância vai de 0 a ${TOLERANCIA_MAXIMA} dias.` });
      }
      Object.assign(b.configuracoes, { tolerancia_dias, atualizado_por: eu.nome, atualizado_em: agora() });
    }
    return json(res, 200, { ...b.configuracoes, tolerancia_dias_maximo: TOLERANCIA_MAXIMA });
  }

  // Integração com sistema de gestão (backend #253): por empresa ativa, só admin e gestor
  if (caminho === "/empresa/integracao-sistema") {
    if (!INTEGRACAO_SISTEMA) return json(res, 404, { detail: "Not Found" });
    if (!gestao) return proibido("Só o admin ou o gestor configuram a integração com o sistema.");
    const estado = () =>
      b.integracao
        ? { configurada: true, ...b.integracao }
        : { configurada: false, adaptador: null, url: null, chave_prefixo: null, atualizada_em: null, atualizada_por: null };
    if (metodo === "GET") return json(res, 200, estado());
    if (metodo === "PUT") {
      const { url, chave } = await corpoJson(req);
      const urlLimpa = typeof url === "string" ? url.trim() : "";
      const chaveLimpa = typeof chave === "string" ? chave.trim() : "";
      if (!urlLimpa || !/^https:\/\/[^/\s]+/i.test(urlLimpa) || /\/\/(localhost|127\.|10\.|192\.168\.|169\.254\.)/i.test(urlLimpa)) {
        return json(res, 422, { detail: "Informe um endereço HTTPS público permitido." });
      }
      if (!chaveLimpa) return json(res, 422, { detail: "Informe a chave de acesso." });
      // nunca expõe a chave inteira como prefixo: mostra no máximo metade (até 8 chars) e omite chaves muito curtas
      const tamanhoPrefixo = chaveLimpa.length >= 6 ? Math.min(8, Math.floor(chaveLimpa.length / 2)) : 0;
      b.integracao = {
        adaptador: "ledgr_v1",
        url: urlLimpa,
        chave_prefixo: tamanhoPrefixo > 0 ? chaveLimpa.slice(0, tamanhoPrefixo) : null,
        atualizada_em: agora(),
        atualizada_por: eu.nome,
      };
      return json(res, 200, estado());
    }
    if (metodo === "DELETE") {
      if (!b.integracao) return json(res, 404, { detail: "Esta empresa não tem integração configurada." });
      b.integracao = null;
      return semCorpo();
    }
  }

  // POST /extratos/upload — multipart com `arquivo` e `origem`
  if (rota("POST", "/extratos/upload")) {
    const partes = multipart(req, await corpoBruto(req));
    const origem = partes.origem?.bytes.toString("utf8").trim();
    if (origem !== "banco" && origem !== "sistema") return json(res, 422, { detail: "Campo origem obrigatorio." });
    const nome = partes.arquivo?.filename ?? "extrato.csv";
    if (!/\.(ofx|csv)$/i.test(nome)) return json(res, 400, { detail: "Formato não suportado. Envie .ofx ou .csv." });
    try {
      return json(res, 200, { extrato_id: registrarExtrato(b, nome, origem, partes.arquivo.bytes), status: "pendente" });
    } catch (erro) {
      return json(res, 400, { detail: erro.message });
    }
  }

  if (rota("GET", "/extratos")) {
    const conciliados = new Set(b.execucoes.flatMap((e) => [e.extrato_banco_id, e.extrato_sistema_id]));
    const lista = [...b.extratos]
      .filter(([, e]) => !q.get("origem") || e.origem === q.get("origem"))
      .sort(([, x], [, y]) => y.enviadoEm.localeCompare(x.enviadoEm))
      .map(([id, e]) => ({
        extrato_id: id,
        nome_arquivo: e.nome,
        origem: e.origem,
        formato: e.formato,
        // como o backend (#13): linha rejeitada deixa o extrato `concluido_com_erros`
        status: e.erros.length ? "concluido_com_erros" : "concluido",
        quantidade_lancamentos: e.lancamentos.length,
        linhas_nao_lidas: e.erros.length,
        periodo_inicio: e.periodoInicio,
        periodo_fim: e.periodoFim,
        enviado_em: e.enviadoEm,
        conciliado: conciliados.has(id),
      }));
    return json(res, 200, pagina(lista));
  }

  // DELETE /extratos/{id} (backend #185): só o que nunca entrou em conciliação
  const descarte = rota("DELETE", /^\/extratos\/([0-9a-f-]{36})$/i);
  if (descarte) {
    if (!b.extratos.has(descarte[1])) return json(res, 404, { detail: "Extrato não encontrado." });
    if (b.execucoes.some((e) => e.extrato_banco_id === descarte[1] || e.extrato_sistema_id === descarte[1])) {
      return json(res, 409, { detail: "Este extrato já foi usado em uma conciliação e não pode ser descartado." });
    }
    b.extratos.delete(descarte[1]);
    res.writeHead(204);
    return res.end();
  }

  const extrato = rota("GET", /^\/extratos\/([0-9a-f-]{36})$/i);
  if (extrato) {
    const dados = b.extratos.get(extrato[1]);
    if (!dados) return json(res, 404, { detail: "Extrato nao encontrado." });
    return json(res, 200, {
      extrato_id: extrato[1],
      status: dados.erros.length ? "concluido_com_erros" : "concluido",
      origem: dados.origem,
      quantidade_lancamentos: dados.lancamentos.length,
      periodo_inicio: dados.periodoInicio,
      periodo_fim: dados.periodoFim,
      erros: dados.erros,
    });
  }

  if (rota("POST", "/conciliacoes")) {
    const corpo = await corpoJson(req);
    const banco = b.extratos.get(corpo.extrato_banco_id);
    if (banco?.periodoInicio && fechamentoAtivo(b, banco.periodoInicio.slice(0, 7))) {
      return json(res, 409, { detail: "Este mês está fechado. Reabra o mês para conciliar de novo." });
    }
    const contagens = executar(b, corpo.extrato_banco_id, corpo.extrato_sistema_id);
    if (!contagens) return json(res, 404, { detail: "Extrato nao encontrado." });
    return json(res, 200, { extrato_banco_id: corpo.extrato_banco_id, extrato_sistema_id: corpo.extrato_sistema_id, ...contagens });
  }

  const decisao = rota("POST", /^\/conciliacoes\/([0-9a-f-]{36})\/decisoes$/i);
  if (decisao) {
    const { chave, tipo, texto, outra_chave } = await corpoJson(req);
    // backend #217: com `outra_chave`, uma ponta do banco e outra do sistema, mesmo sentido, gravadas juntas (tudo ou nada)
    if (tipo === "valor_do_banco_aceito" && outra_chave !== undefined && outra_chave !== null) {
      const bancoId = decisao[1];
      if (!b.extratos.get(bancoId)) return json(res, 404, { detail: "Conciliação não encontrada." });
      const linhas = linhasDaRodadaAtual(b, bancoId);
      const uma = linhas.find((i) => i.chave === chave);
      const outra = linhas.find((i) => i.chave === outra_chave);
      if (!uma || !outra) return json(res, 404, { detail: "Linha não encontrada." });
      const lados = [uma, outra];
      const doBanco = lados.filter((i) => i.lancamento_banco && !i.lancamento_sistema);
      const doSistema = lados.filter((i) => i.lancamento_sistema && !i.lancamento_banco);
      if (doBanco.length !== 1 || doSistema.length !== 1) {
        return json(res, 422, { detail: "As duas linhas precisam ser uma só do banco e outra só do sistema." });
      }
      if (Math.sign(Number(doBanco[0].lancamento_banco.valor)) !== Math.sign(Number(doSistema[0].lancamento_sistema.valor))) {
        return json(res, 422, { detail: "As duas linhas precisam ter o mesmo sentido (crédito com crédito, débito com débito)." });
      }
      for (const linha of lados) {
        if (linha.status !== "divergente_valor") return json(res, 422, { detail: "Só dá para aceitar o valor do banco numa linha \"Valor diverge\"." });
        if (b.decisoes.get(`${bancoId}|${linha.chave}`)?.decisao?.tipo === "valor_do_banco_aceito") return json(res, 422, { detail: "Esta linha já está conciliada." });
      }
      // qualquer uma das pontas presa pela aprovação barra as duas; a resposta é a da ponta presa
      const presa = lados.find((linha) => presaPelaAprovacao(b.decisoes.get(`${bancoId}|${linha.chave}`)?.decisao));
      if (presa) {
        const recusa = decidir(b, eu, bancoId, presa.chave, tipo, texto);
        return json(res, recusa.status, recusa.corpo);
      }
      const lote = { id: randomUUID(), tamanho: 2 };
      const em = agora();
      const r = decidir(b, eu, bancoId, uma.chave, tipo, texto, em, lote);
      if (r.status !== 200) return json(res, r.status, r.corpo);
      decidir(b, eu, bancoId, outra.chave, tipo, texto, em, lote);
      return json(res, 200, r.corpo);
    }
    if (CORTAR_DESFAZER && tipo === "valor_do_banco_desfeito") {
      const k = `${decisao[1]}|${chave}`;
      const atual = b.decisoes.get(k)?.decisao;
      const corte = atual?.tipo === "valor_do_banco_aceito" && atual.lote_id && !lotesCortados.has(atual.lote_id)
        ? /^QA-CORTE-(ANTES|DEPOIS|RELEITURA)/.exec(atual.texto ?? "")?.[1]
        : undefined;
      const ultima = corte && ![...b.decisoes.entries()].some(([outra, registro]) =>
        outra !== k && registro.decisao?.tipo === "valor_do_banco_aceito" && registro.decisao.lote_id === atual.lote_id);
      if (ultima) {
        lotesCortados.add(atual.lote_id);
        if (corte !== "ANTES") decidir(b, eu, decisao[1], chave, tipo, texto);
        if (corte === "RELEITURA") releiturasCortadas.add(decisao[1]);
        console.log(`[CORTAR_DESFAZER] ${corte}: conexão fechada sem resposta (${chave})`);
        req.socket.destroy();
        return;
      }
    }
    const r = decidir(b, eu, decisao[1], chave, tipo, texto);
    return json(res, r.status, r.corpo);
  }

  const loteDeDecisoes = rota("POST", /^\/conciliacoes\/([0-9a-f-]{36})\/decisoes\/lote$/i);
  if (loteDeDecisoes) {
    if (!LOTE) return json(res, 404, { detail: "Not Found" });
    const bancoId = loteDeDecisoes[1];
    const { tipo, texto, chaves } = await corpoJson(req);
    const texto_ = typeof texto === "string" ? texto.trim() : "";
    if (tipo !== "justificada") return json(res, 422, { detail: "Tipo de decisão inválido." });
    if (!texto_) return json(res, 422, { detail: "Escreva a justificativa." });
    if (texto_.length > 1000) return json(res, 422, { detail: "A justificativa pode ter até 1.000 caracteres." });
    if (!Array.isArray(chaves) || chaves.length < 1 || chaves.length > 500) return json(res, 422, { detail: "Envie de 1 a 500 chaves." });
    const banco = b.extratos.get(bancoId);
    if (!banco) return json(res, 404, { detail: "Conciliação não encontrada." });
    if (banco.periodoInicio && fechamentoAtivo(b, banco.periodoInicio.slice(0, 7))) {
      return json(res, 409, { detail: "Este mês está fechado. Reabra o mês para mudar as decisões." });
    }
    const linhas = new Map(linhasDoBanco(b, bancoId).map((i) => [i.chave, i]));
    const motivos = { nao_encontrada: 0, nao_diverge: 0, repetida: 0, aprovada: 0 };
    const vistas = new Set();
    const validas = [];
    for (const chave of chaves) {
      if (vistas.has(chave)) { motivos.repetida++; continue; }
      vistas.add(chave);
      const linha = linhas.get(chave);
      if (!linha) { motivos.nao_encontrada++; continue; }
      if (linha.status.startsWith("match_")) { motivos.nao_diverge++; continue; }
      if (presaPelaAprovacao(b.decisoes.get(`${bancoId}|${chave}`)?.decisao)) { motivos.aprovada++; continue; }
      validas.push(chave);
    }
    const lote = validas.length ? { id: randomUUID(), tamanho: validas.length } : null;
    const em = agora();
    for (const chave of validas) decidir(b, eu, bancoId, chave, "justificada", texto_, em, lote);
    return json(res, 200, { processadas: validas.length, ignoradas: chaves.length - validas.length,
      ignoradas_por_motivo: motivos, lote_id: lote?.id ?? null });
  }

  if (rota("POST", "/justificativas/lote")) {
    if (!gestao) return proibido("Só o admin ou o gestor aprovam justificativas.");
    const { acao, competencia, itens: alvos, motivo, lote_id, extrato_banco_id } = await corpoJson(req);
    if (acao !== "aprovar" && acao !== "rejeitar") return json(res, 422, { detail: "Ação inválida." });
    if (!lote_id !== !extrato_banco_id) return json(res, 422, { detail: "lote_id e extrato_banco_id vão juntos." });
    const chaves = lote_id
      ? [...b.decisoes.entries()]
          .filter(([k, r]) => k.startsWith(`${extrato_banco_id}|`) && r.decisao?.lote_id === lote_id && r.decisao.situacao === "pendente")
          .map(([k]) => k)
      : alvos
      ? alvos.map((i) => `${i.extrato_banco_id}|${i.chave}`)
      : [...b.decisoes.keys()].filter((k) => b.extratos.get(k.split("|")[0])?.periodoInicio?.startsWith(competencia));
    let processadas = 0;
    for (const k of chaves) {
      const [bancoId, chave] = k.split("|");
      const r = decidir(b, eu, bancoId, chave, acao === "aprovar" ? "justificativa_aprovada" : "justificativa_rejeitada", motivo);
      if (r.status === 200) processadas++;
    }
    return json(res, 200, { processadas, ignoradas: chaves.length - processadas });
  }

  const conciliacao = rota("GET", /^\/conciliacoes\/([0-9a-f-]{36})(\/exportar)?$/i);
  if (conciliacao) {
    const [, bancoId, exportar] = conciliacao;
    if (!exportar && releiturasCortadas.delete(bancoId)) {
      console.log(`[CORTAR_DESFAZER] RELEITURA: 503 na conciliação ${bancoId}`);
      return json(res, 503, { detail: "Serviço indisponível." });
    }
    const sistemaId = q.get("extrato_sistema_id");
    const status = q.get("status");
    const encontradas = [...b.itens.entries()]
      .filter(([chave]) => chave.startsWith(`${bancoId}|`) && (!sistemaId || chave.endsWith(`|${sistemaId}`)))
      .flatMap(([, lista]) => lista)
      .filter((item) => !status || item.status === status)
      .map((item) => {
        const registro = b.decisoes.get(`${bancoId}|${item.chave}`);
        return { ...item, decisao: registro?.decisao ?? null, eventos: registro?.eventos ?? [] };
      });
    if (![...b.itens.keys()].some((k) => k.startsWith(`${bancoId}|`))) {
      return json(res, 404, { detail: "Conciliacao nao encontrada." });
    }
    if (exportar) {
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="conciliacao-${bancoId.slice(0, 8)}.csv"`,
      });
      return res.end(Buffer.from(csv(encontradas), "utf8"));
    }
    const lim = Number(q.get("limit") ?? 100);
    return json(res, 200, { extrato_id: bancoId, total: encontradas.length, limit: lim, offset, ...b.extratos.get(bancoId)?.saldo,
      ...saldoDoSistema(b, bancoId, sistemaId),
      aguardando_aprovacao: encontradas.filter((i) => i.decisao?.situacao === "pendente").length,
      ...(({ valores_aceitos, valores_aceitos_pares }) => ({ valores_aceitos, valores_aceitos_pares }))(contarDecisoes(b, bancoId, encontradas)),
      itens: encontradas.slice(offset, offset + lim) });
  }

  // POST /explicacoes — texto fixo, sem IA; a tela so precisa do formato
  if (rota("POST", "/explicacoes")) {
    const { conciliacao_id } = await corpoJson(req);
    const item = [...b.itens.values()].flat().find((i) => i.id === conciliacao_id);
    if (!item) return json(res, 404, { detail: "Conciliacao nao encontrada." });
    const lb = item.lancamento_banco;
    const ls = item.lancamento_sistema;
    return json(res, 200, {
      conciliacao_id,
      status: item.status,
      explicacao: `Linha classificada como ${item.status}: banco ${lb?.valor ?? "—"} em ${lb?.data ?? "—"}, sistema ${ls?.valor ?? "—"} em ${ls?.data ?? "—"}.`,
      gerada_por_ia: false,
      em_cache: false,
      indisponibilidade: "desabilitado",
      detalhes: detalhesDaDivergencia(item),
    });
  }

  // GET /explicacoes/{id}/detalhes (backend #196): os fatos da divergência, sem IA
  const detalhesDaLinha = rota("GET", /^\/explicacoes\/([^/]+)\/detalhes$/);
  if (detalhesDaLinha) {
    const item = [...b.itens.values()].flat().find((i) => i.id === detalhesDaLinha[1]);
    if (!item) return json(res, 404, { detail: "Conciliação não encontrada." });
    if (item.status.startsWith("match")) return json(res, 422, { detail: "Esta linha casou: não há divergência a explicar." });
    return json(res, 200, {
      conciliacao_id: item.id,
      status: item.status,
      texto: TEXTO_DA_DIVERGENCIA[item.status] ?? "Este lançamento não achou par no outro extrato.",
      detalhes: detalhesDaDivergencia(item),
    });
  }

  // GET /busca (backend #220): os lançamentos das rodadas em vigor da empresa ativa, por descrição, data ou valor
  if (rota("GET", "/busca")) {
    const termo = semAcento(String(q.get("q") ?? "").trim()).slice(0, 100);
    if (!termo) return json(res, 422, { detail: "Informe o termo da busca." });
    const limit = Math.min(Math.max(Number(q.get("limit") ?? 20) || 20, 1), 100);
    const offset = Math.max(Number(q.get("offset") ?? 0) || 0, 0);
    // ponytail: valor "1.234,56" vira "1234.56", e "13/10" casa com a data; sem ranking, da data mais recente à mais antiga
    const comoValor = termo.replace(/r\$\s*/, "").replace(/\./g, "").replace(",", ".");
    // como pares_em_vigor do backend: só a rodada mais recente de cada extrato do banco (execucoes vem da mais nova)
    const vigentes = b.execucoes.filter((e, i, todas) => todas.findIndex((x) => x.extrato_banco_id === e.extrato_banco_id) === i);
    const achados = vigentes.flatMap((e) =>
      (b.itens.get(`${e.extrato_banco_id}|${e.extrato_sistema_id}`) ?? []).filter((item) => {
        const lado = item.lancamento_banco ?? item.lancamento_sistema;
        if (!lado) return false;
        const [ano, mes, dia] = lado.data.split("-");
        const campos = [semAcento(lado.descricao), lado.data, `${dia}/${mes}`, `${dia}/${mes}/${ano}`, lado.valor.replace("-", "")];
        return campos.some((c) => c.includes(termo)) || (/^\d+(\.\d+)?$/.test(comoValor) && lado.valor.replace("-", "").startsWith(comoValor));
      }).map((item) => ({
        conciliacao_id: item.id,
        extrato_banco_id: e.extrato_banco_id,
        extrato_sistema_id: e.extrato_sistema_id,
        chave: item.chave,
        status: item.status,
        competencia: e.periodo_inicio?.slice(0, 7) ?? null,
        lancamento_banco: item.lancamento_banco,
        lancamento_sistema: item.lancamento_sistema,
      })),
    );
    const dataDe = (i) => (i.lancamento_banco ?? i.lancamento_sistema).data;
    achados.sort((x, y) => dataDe(y).localeCompare(dataDe(x)));
    return json(res, 200, { total: achados.length, limit, offset, itens: achados.slice(offset, offset + limit) });
  }

  if (rota("GET", "/execucoes")) {
    const banco = q.get("extrato_banco_id");
    const competencia = q.get("competencia");
    if (competencia !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia)) {
      return json(res, 422, { detail: "A competência deve estar no formato AAAA-MM, com mês de 01 a 12." });
    }
    return json(res, 200, pagina(b.execucoes.filter((e) =>
      (!banco || e.extrato_banco_id === banco) &&
      (!competencia || (e.periodo_inicio && e.periodo_inicio.startsWith(competencia)))
    ).map((e) => comDecisoes(b, e))));
  }

  if (rota("GET", "/fechamentos")) {
    if (fechamentosFora) return json(res, 503, { detail: "Fora do ar." });
    const competencia = q.get("competencia");
    const lista = [...b.fechamentos.entries()]
      .filter(([c]) => !competencia || c === competencia)
      .flatMap(([, registros]) => registros)
      .sort((x, y) => y.fechado_em.localeCompare(x.fechado_em));
    return json(res, 200, { itens: lista.map(respostaFechamento) });
  }
  if (rota("POST", "/fechamentos")) {
    if (!gestao) return proibido("Só o admin ou o gestor fecham o mês.");
    const { competencia, ressalva: bruta } = await corpoJson(req);
    const ressalva = String(bruta ?? "").trim() || null;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia ?? "")) {
      return json(res, 422, { detail: "A competência deve estar no formato AAAA-MM, com mês de 01 a 12." });
    }
    if (fechamentoAtivo(b, competencia)) return json(res, 409, { detail: "Esta competência já está fechada." });
    const resumo = resumoDoMes(b, competencia);
    if (!resumo.pares.length) return json(res, 422, { detail: "Não há conciliação nesta competência." });
    // backend #217: o valor do banco aceito que espera aprovacao tambem segura o mes, com a contagem na mensagem
    const aceitosAguardando = resumo.pares.reduce((n, par) => n + contarDecisoes(b, par.extrato_banco_id,
      b.itens.get(`${par.extrato_banco_id}|${par.extrato_sistema_id}`)).valores_aceitos_aguardando, 0);
    if (aceitosAguardando) {
      return json(res, 409, { detail: `Há ${aceitosAguardando} ${aceitosAguardando === 1 ? "linha" : "linhas"} com o valor do banco aceito aguardando aprovação. Aprove ou rejeite antes de fechar.` });
    }
    if (resumo.aguardando_aprovacao) {
      return json(res, 409, { detail: `Há ${resumo.aguardando_aprovacao} justificativa(s) aguardando aprovação. Aprove ou rejeite antes de fechar.` });
    }
    if ((resumo.pendentes || resumo.linhas_nao_lidas) && !ressalva) {
      const partes = [
        resumo.pendentes && `${resumo.pendentes} ${resumo.pendentes === 1 ? "divergência sem justificativa" : "divergências sem justificativa"}`,
        resumo.linhas_nao_lidas && `${resumo.linhas_nao_lidas} ${resumo.linhas_nao_lidas === 1 ? "linha não lida" : "linhas não lidas"}`,
      ].filter(Boolean);
      return json(res, 409, { detail: `Há ${partes.join(" e ")} nesta competência. Justifique, corrija ou feche com ressalva.` });
    }
    return json(res, 201, respostaFechamento(fechar(b, competencia, ressalva, eu.nome)));
  }
  const reabrir = rota("DELETE", /^\/fechamentos\/(\d{4}-\d{2})$/);
  if (reabrir) {
    if (!gestao) return proibido("Só o admin ou o gestor reabrem o mês.");
    const ativo = fechamentoAtivo(b, reabrir[1]);
    if (!ativo) return json(res, 404, { detail: "Esta competência não está fechada." });
    Object.assign(ativo, { reaberto_por: eu.nome, reaberto_em: agora() });
    return json(res, 200, respostaFechamento(ativo));
  }

  json(res, 404, { detail: `Sem rota para ${metodo} ${caminho}.` });
});

// ---------- carga inicial ----------

let arquivos = [];
try {
  arquivos = readdirSync(PASTA_EXEMPLOS).sort();
} catch {
  console.log(`(sem ${PASTA_EXEMPLOS}: as empresas sobem vazias)`);
}
// Cada `-vN` do sistema e uma rodada a mais do mesmo extrato do banco, dois dias depois.
const versao = (nome) => Number(nome.match(/-v(\d+)\./)?.[1] ?? 1);
const isoSemMs = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");

/** Cada par `NN-mes-banco-*.ofx` + `NN-mes-sistema-*.csv` dos meses pedidos, enviado e conciliado dias depois do fim do mes. */
function carregarExemplos(b, meses, fator = 1) {
  for (const nomeBanco of arquivos.filter((n) => n.includes("-banco-") && meses.includes(Number(n.slice(0, 2))))) {
    const prefixo = nomeBanco.split("-banco-")[0];
    const nomesSistema = arquivos.filter((n) => n.startsWith(`${prefixo}-sistema-`)).sort((x, y) => versao(x) - versao(y));
    if (!nomesSistema.length) continue;
    const bancoId = registrarExtrato(b, nomeBanco, "banco", readFileSync(join(PASTA_EXEMPLOS, nomeBanco)), agora(), fator);
    const fim = b.extratos.get(bancoId).periodoFim ?? new Date().toISOString().slice(0, 10);
    nomesSistema.forEach((nomeSistema, i) => {
      // o mes corrente nao pode ter sido enviado nem conciliado no futuro
      const enviadoMs = Math.min(
        Date.parse(`${fim}T13:00:00Z`) + (5 + 2 * i) * 86400000,
        Date.now() - 2 * 3600000 * (nomesSistema.length - i),
      );
      if (i === 0) b.extratos.get(bancoId).enviadoEm = isoSemMs(enviadoMs);
      const sistemaId = registrarExtrato(b, nomeSistema, "sistema", readFileSync(join(PASTA_EXEMPLOS, nomeSistema)), isoSemMs(enviadoMs), fator);
      executar(b, bancoId, sistemaId, isoSemMs(enviadoMs + 3600000));
    });
  }
}

/** Fecha os meses (dia 10 do mes seguinte), com ressalva quando sobrou pendencia. */
function fecharMeses(b, meses, autor) {
  for (const mes of meses) {
    const competencia = `2026-${String(mes).padStart(2, "0")}`;
    const resumo = resumoDoMes(b, competencia);
    if (!resumo.pares.length) continue;
    fechar(b, competencia, resumo.pendentes ? "Pendências conhecidas, conferidas com o cliente." : null, autor,
      isoSemMs(Date.UTC(2026, mes, 10, 15)));
  }
}

/** Decisoes de exemplo nas divergencias do extrato do banco de um mes, para a aprovacao ter o que mostrar. */
function semearDecisoes(b, mes, quem) {
  const exec = b.execucoes.find((e) => competenciaDe(e) === `2026-${String(mes).padStart(2, "0")}`);
  if (!exec) return;
  const divergentes = b.itens.get(`${exec.extrato_banco_id}|${exec.extrato_sistema_id}`).filter((i) => !i.status.startsWith("match_"));
  const plano = [
    [quem.admin, "conferida"],
    [quem.gestor, "justificada", "Tarifa do pacote de serviços, prevista no contrato com o banco."],
    [quem.analista, "justificada", "Pagamento lançado no ERP com a data da nota; o banco compensou depois."],
    [quem.analista, "justificada", "Estorno combinado com o fornecedor, entra no mês que vem."],
  ];
  plano.forEach(([autor, tipo, texto], i) => {
    if (divergentes[i]) decidir(b, autor, exec.extrato_banco_id, divergentes[i].chave, tipo, texto, isoSemMs(Date.parse(exec.executada_em) + (i + 1) * 3600000));
  });
}

// Conta isolada para os cenários de promoções e de acesso com prazo.
const prazos = novaConta("c1000000-0000-4000-8000-000000000001", "Escritório Prazo", "sem_plano", null);
prazos.acessoPorEmpresa = true;
const sol = novaEmpresa(prazos, "e1000000-0000-4000-8000-000000000001", "Sol Ltda", "11222333000181");
novaEmpresa(prazos, "e1000000-0000-4000-8000-000000000002", "Lua Ltda", "55666777000190");
novoUsuario(prazos, randomUUID(), "Operador", "operador@prazo.test", "admin");
OPERADORES.add("operador@prazo.test");
novoUsuario(prazos, randomUUID(), "Bia Prazo", "bia@prazo.test", "analista");
const vencido = novoUsuario(prazos, randomUUID(), "Caio Prazo", "caio@prazo.test", "analista");
vencido.restrito = true;
conceder(vencido, { empresa_ids: [sol.id], prazo_dias: 1 }, "Operador");
vencido.acessos[0].expira_em = new Date(Date.now() - 60000).toISOString();

const naAba = novoUsuario(prazos, randomUUID(), "Eva Prazo", "eva@prazo.test", "analista");
naAba.restrito = true;
conceder(naAba, { empresa_ids: [sol.id], prazo_dias: 1 }, "Operador");

const dina = novoUsuario(prazos, randomUUID(), "Dina Prazo", "dina@prazo.test", "analista");
dina.restrito = true;
conceder(dina, { empresa_ids: [sol.id], prazo_dias: 1 }, "Operador");

// Conta 1 (plano Padrao, ativa): o escritorio da Telha Certa, com tres empresas clientes e os tres papeis.
const escritorio = novaConta("c0000000-0000-4000-8000-000000000001", "Telha Certa", "ativo", "padrao");
const telha = novaEmpresa(escritorio, "e0000000-0000-4000-8000-000000000001", "Telha Certa Materiais de Construção Ltda", "12345678000195");
const horizonte = novaEmpresa(escritorio, "e0000000-0000-4000-8000-000000000002", "Construtora Horizonte Ltda", "11222333000181");
novaEmpresa(escritorio, "e0000000-0000-4000-8000-000000000003", "Padaria Pão Quente ME", "45997418000153");
const quem = {
  admin: novoUsuario(escritorio, "d0000000-0000-4000-8000-000000000001", "Financeiro", "financeiro@telhacerta.com.br", "admin"),
  gestor: novoUsuario(escritorio, "d0000000-0000-4000-8000-000000000002", "Gabriela Gestora", "gestor@telhacerta.com.br", "gestor"),
  analista: novoUsuario(escritorio, "d0000000-0000-4000-8000-000000000003", "André Analista", "analista@telhacerta.com.br", "analista"),
};
carregarExemplos(telha, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
fecharMeses(telha, [1, 2, 3, 4, 5, 6, 7, 8], quem.admin.nome);
semearDecisoes(telha, 10, quem);
semearDecisoes(telha, 9, quem);
// a Horizonte tem o mesmo movimento em outra escala, de junho em diante; a padaria comeca vazia
carregarExemplos(horizonte, [6, 7, 8, 9, 10], 1.37);
fecharMeses(horizonte, [6, 7], quem.gestor.nome);

escritorio.chaves.push(
  { id: randomUUID(), nome: "Planilha do BI", prefixo: "a1b2c3d4", empresa_id: telha.id, criada_por: quem.admin.nome,
    criado_em: "2026-10-05T14:00:00Z", ultimo_uso_em: "2026-10-25T09:12:00Z", revogada_em: null },
  { id: randomUUID(), nome: "Teste antigo", prefixo: "9f8e7d6c", empresa_id: null, criada_por: quem.gestor.nome,
    criado_em: "2026-09-02T10:00:00Z", ultimo_uso_em: null, revogada_em: "2026-09-20T18:30:00Z" },
);
escritorio.conexoes.push({ id: randomUUID(), cliente: "ChatGPT", empresa_ids: [telha.id, horizonte.id], criada_por: quem.admin.nome,
  criado_em: "2026-10-12T16:40:00Z", ultimo_uso_em: "2026-10-24T11:05:00Z", revogada_em: null });

// Conta 2 (teste gratis acabando): uma empresa so, vazia, para o primeiro uso e a faixa do teste.
const padaria = novaConta("c0000000-0000-4000-8000-000000000002", "Doce Sabor", "teste", "essencial", emDias(3));
novaEmpresa(padaria, "e0000000-0000-4000-8000-000000000004", "Doce Sabor Confeitaria Ltda", "33444555000172");
novoUsuario(padaria, "d0000000-0000-4000-8000-000000000004", "Dona Clara", "teste@docesabor.com.br", "admin");

// Contas so para os avisos de plano: teste acabado (o app troca a nova conciliacao pelos planos) e
// plano Essencial acima do limite (1 empresa, 2 pessoas), com uma empresa a mais e a equipe cheia.
const encerrada = novaConta("c0000000-0000-4000-8000-000000000003", "Bom Preço", "teste_encerrado", "padrao", emDias(-2));
carregarExemplos(novaEmpresa(encerrada, "e0000000-0000-4000-8000-000000000005", "Bom Preço Supermercados Ltda", "22333444000106"), [9, 10], 0.8);
novoUsuario(encerrada, "d0000000-0000-4000-8000-000000000005", "Seu Jorge", "encerrado@bompreco.com.br", "admin");
const apertada = novaConta("c0000000-0000-4000-8000-000000000004", "Auto Peças Rota", "ativo", "essencial");
// assina pela Stripe (a única do fake): a Assinatura mostra "Sua assinatura" e o portal abre para ela
apertada.assinatura = { status: "active", plano: "essencial", periodo: "mensal", periodo_atual_fim: emDias(20), cancelar_no_fim_do_periodo: false };
carregarExemplos(novaEmpresa(apertada, "e0000000-0000-4000-8000-000000000006", "Auto Peças Rota Ltda", "55666777000190"), [10], 1.2);
novaEmpresa(apertada, "e0000000-0000-4000-8000-000000000007", "Rota Oficina Mecânica ME", "66777888000123");
novoUsuario(apertada, "d0000000-0000-4000-8000-000000000006", "Marta", "limite@autopecasrota.com.br", "admin");
novoUsuario(apertada, "d0000000-0000-4000-8000-000000000007", "Paulo", "paulo@autopecasrota.com.br", "analista");
// o Essencial não inclui a conexão com assistentes de IA (backend #323): a do Claude está parada pelo plano, e a do
// ChatGPT, revogada, não conta como parada
apertada.conexoes.push(
  { id: randomUUID(), cliente: "Claude", empresa_ids: ["e0000000-0000-4000-8000-000000000006"], criada_por: "Marta",
    criado_em: "2026-11-03T10:20:00Z", ultimo_uso_em: "2026-11-20T15:42:00Z", revogada_em: null },
  { id: randomUUID(), cliente: "ChatGPT", empresa_ids: ["e0000000-0000-4000-8000-000000000006"], criada_por: "Marta",
    criado_em: "2026-10-28T09:00:00Z", ultimo_uso_em: "2026-11-01T08:15:00Z", revogada_em: "2026-11-10T09:00:00Z" },
);
// e uma recem-cadastrada, sem plano: entra no app e assina na Assinatura
const semPlano = novaConta("c0000000-0000-4000-8000-000000000005", "Café Aroma", "sem_plano", null);
novaEmpresa(semPlano, "e0000000-0000-4000-8000-000000000008", "Café Aroma Ltda", "77888999000145");
novoUsuario(semPlano, "d0000000-0000-4000-8000-000000000008", "Lia", "semplano@cafearoma.com.br", "admin");
// outro teste acabado, só para o e2e que espera os planos na nova conciliação: o da Bom Preço resgata
// um código de ativação no assinatura.spec e deixa de estar encerrado no mesmo fake
const vila = novaConta("c0000000-0000-4000-8000-000000000006", "Mercado Vila", "teste_encerrado", "essencial", emDias(-5));
novaEmpresa(vila, "e0000000-0000-4000-8000-000000000009", "Mercado Vila Nova Ltda", "88999000000117");
novoUsuario(vila, "d0000000-0000-4000-8000-000000000009", "Rita", "acabou@mercadovila.com.br", "admin");

if (PIOR_CASO) semearPiorCaso();
if (HISTORICO_LONGO) semearHistoricoLongo(HISTORICO_LONGO);

/** Conciliações de meses seguidos, da mais antiga para a mais nova (a ordem de `/execucoes`). `longo@caso.test`, senha de sempre. */
function semearHistoricoLongo(meses) {
  const conta = novaConta("c0000000-0000-4000-8000-0000000000c1", "Histórico Longo", "ativo", "avancado");
  const empresa = novaEmpresa(conta, "e0000000-0000-4000-8000-0000000c0001", "Histórico Longo Ltda", "87000000000170");
  novoUsuario(conta, "d0000000-0000-4000-8000-0000000000c1", "Lara Longo", "longo@caso.test", "admin");
  for (let atras = meses - 1; atras >= 0; atras--) {
    const mes = new Date(Date.UTC(2026, 10 - atras, 1)).toISOString().slice(0, 7);
    ["itau", "bradesco", "sicredi"].forEach((banco, i) => {
      const feitaEm = new Date(Date.UTC(2026, 11 - atras, 3 + 2 * i, 13)).toISOString();
      const linhas = ["data;descricao;valor", `${mes}-05;Aluguel;-1500.00`, `${mes}-12;Recebimento;${900 + i}.00`];
      const lado = (origem, texto) => registrarExtrato(empresa, `${origem}-${banco}-${mes}.csv`, origem, Buffer.from(texto.join("\n")), feitaEm);
      // a última conciliação de cada mês fica com uma divergência
      const doSistema = lado("sistema", i === 2 ? linhas.slice(0, 2) : linhas);
      executar(empresa, lado("banco", linhas), doSistema, feitaEm);
    });
  }
}

/**
 * Duas contas para testar a interface com dados extremos que acontecem de verdade (o backend não limita
 * razão social, nome, e-mail, descrição nem nome de arquivo). `pior@caso.test` é um escritório grande; `um@caso.test`
 * tem uma empresa e uma pessoa, vazia, para o singular e as telas sem nada. Senha: a de sempre.
 */
function semearPiorCaso() {
  const grande = novaConta("c0000000-0000-4000-8000-0000000000a1",
    "Escritório de Contabilidade Wiśniewska-Kowalczyk, Montgomery & Associados", "ativo", "avancado");
  const ids = (n) => `e0000000-0000-4000-8000-0000000a${String(n).padStart(4, "0")}`;
  // a primeira é a que abre: razão social de 150 caracteres, CNPJ alfanumérico (o novo formato da Receita)
  const principal = novaEmpresa(grande, ids(1),
    "Companhia Brasileira de Distribuição de Materiais Elétricos, Hidráulicos e de Construção Civil do Vale do Paraíba e Litoral Norte Paulista S.A.",
    "12ABC34501DE35");
  const exibida = novaEmpresa(grande, ids(2), "Indústria e Comércio de Embalagens Plásticas Flexíveis e Rígidas Nordeste Ltda — EPP", "81000000000193");
  exibida.nome_exibicao = "Embalagens Nordeste — unidade de Jaboatão dos Guararapes, centro de distribuição regional e escritório administrativo";
  novaEmpresa(grande, ids(3), "Jo ME", "82000000000156").nome_exibicao = "J";
  novaEmpresa(grande, ids(4), "Seán O'Brien-Ó Súilleabháin & Cia. Importação e Exportação <Ltda>", "83000000000119");
  novaEmpresa(grande, ids(5), "Đặng Thị Ngọc Hân Comércio de Cosméticos e Produtos de Beleza Eireli", "84000000000181");
  novaEmpresa(grande, ids(6), "Benachrichtigungseinstellungen Tecnologia da Informação Ltda", "85000000000144");
  const redes = ["Rede Bom Preço Supermercados Ltda", "Auto Peças e Serviços Automotivos Rota do Sol Ltda",
    "Clínica Odontológica Sorriso Perfeito Ltda", "Transportadora Rodoviária Expresso Sul-Mineiro Ltda"];
  for (let n = 7; n <= 47; n++) {
    const rede = redes[n % redes.length];
    novaEmpresa(grande, ids(n), `${rede} — Filial ${String(n).padStart(2, "0")}`, String(60000000000100 + n * 97).slice(0, 14));
  }

  const admin = novoUsuario(grande, "d0000000-0000-4000-8000-0000000000a1", "Aleksandra Wiśniewska-Kowalczyk",
    "pior@caso.test", "admin");
  const gestor = novoUsuario(grande, "d0000000-0000-4000-8000-0000000000a2", "Christopher Alexander Montgomery III",
    "bartholomew.fitzgerald+conciliacao-bancaria@northwind-industries-holdings.example.com", "gestor");
  const analista = novoUsuario(grande, "d0000000-0000-4000-8000-0000000000a3", "Jo", "jo@caso.test", "analista");
  novoUsuario(grande, "d0000000-0000-4000-8000-0000000000a4", "María José de la Cruz y Fernández", "a@b.test", "analista");
  novoUsuario(grande, "d0000000-0000-4000-8000-0000000000a5", "  Sam   Lee ", "sam.lee@caso.test", "analista");
  grande.convites.push(
    { id: randomUUID(), email: "konstantin.oberhauser-wettstein.financeiro@grupo-industrial-alpes.example.org", papel: "gestor",
      criado_em: agora(), expira_em: new Date(Date.now() + 7 * 86400000).toISOString() },
    { id: randomUUID(), email: "x@y.test", papel: "analista", criado_em: agora(), expira_em: new Date(Date.now() + 86400000).toISOString() },
  );
  grande.chaves.push(
    { id: randomUUID(), nome: "Integração com o Power BI do financeiro consolidado — produção", prefixo: "f00dcafe",
      empresa_id: principal.id, criada_por: gestor.nome, criado_em: "2026-10-05T14:00:00Z", ultimo_uso_em: agora(), revogada_em: null },
    { id: randomUUID(), nome: "x", prefixo: "0badf00d", empresa_id: null, criada_por: analista.nome,
      criado_em: "2026-09-02T10:00:00Z", ultimo_uso_em: null, revogada_em: "2026-09-20T18:30:00Z" },
  );
  // seis empresas: a lista resume ("…, … e mais 4") sem estourar no celular
  grande.conexoes.push({ id: randomUUID(), cliente: "Claude", empresa_ids: [1, 2, 3, 4, 5, 6].map(ids), criada_por: admin.nome,
    criado_em: "2026-10-12T16:40:00Z", ultimo_uso_em: agora(), revogada_em: null });

  // agosto e setembro em escala de milhões, a partir dos exemplos de sempre; agosto fechado
  carregarExemplos(principal, [8, 9], 4817.3);
  fecharMeses(principal, [8], admin.nome);
  // novembro: 1.000 linhas geradas, com descrições longas, valores extremos e divergências de todo tipo
  const descricoes = [
    "PAGAMENTO PIX ENVIADO 12.345.678/0001-95 TRANSFERENCIA ENTRE CONTAS DE MESMA TITULARIDADE AG 0001 CC 12345-6 REF NF 000123456 PARCELA 03/12",
    "TAR",
    "Recebimento Seán O'Brien-Ó Súilleabháin & Cia <b>(boleto)</b> &amp; juros",
    "Fornecedor Đặng Thị Ngọc Hân — compra de insumos",
    "TED RECEBIDA bartholomew.fitzgerald@northwind-industries-holdings.example.com",
    "Aluguel galpão",
    "DEBITO AUTOMATICO SEGURO EMPRESARIAL PATRIMONIAL INCENDIO RAIO EXPLOSAO VENDAVAL DANOS ELETRICOS APOLICE 0098765432100",
    "Folha de pagamento",
  ];
  const valorDe = (i) => {
    if (i === 0) return "12345678.90";
    if (i === 1) return "-9876543.21";
    if (i === 2) return "0.01";
    if (i === 3) return "-0.01";
    return ((i % 2 ? -1 : 1) * (((i * 7919) % 2500000) / 100 + 1)).toFixed(2);
  };
  const dia = (i) => `${String(1 + (i % 25)).padStart(2, "0")}/11/2026`;
  const banco = ["data;descricao;valor"];
  const sistema = ["data;descricao;valor"];
  for (let i = 0; i < 1000; i++) {
    const d = descricoes[i % descricoes.length];
    banco.push(`${dia(i)};${d};${valorDe(i)}`);
    if (i % 50 === 7) continue; // só no banco
    if (i % 50 === 13) { sistema.push(`${dia(i)};${d};${(Number(valorDe(i)) + 0.36).toFixed(2)}`); continue; } // valor diferente
    if (i % 50 === 21) { sistema.push(`${dia(i + 9)};${d};${valorDe(i)}`); continue; } // data fora da tolerância
    sistema.push(`${dia(i)};${d};${valorDe(i)}`);
  }
  for (let i = 0; i < 12; i++) sistema.push(`${dia(i)};Lançamento só no sistema número ${i + 1};${(-1500.5 - i).toFixed(2)}`);
  const nomeBanco = "Extrato_Conta_Corrente_Banco_do_Brasil_Ag_1234-5_CC_98765-4_Novembro_2026_FINAL (revisado) v12.csv";
  const bancoId = registrarExtrato(principal, nomeBanco, "banco", Buffer.from(banco.join("\n")));
  const sistemaId = registrarExtrato(principal, "ERP-export-contas-a-pagar-e-receber-2026-11-consolidado-todas-as-filiais.csv",
    "sistema", Buffer.from(sistema.join("\n")));
  executar(principal, bancoId, sistemaId);
  const divergentes = principal.itens.get(`${bancoId}|${sistemaId}`).filter((i) => !i.status.startsWith("match_"));
  const longa = "Pagamento lançado no ERP com a data da nota fiscal e não com a data de compensação. ".repeat(12).trim();
  if (divergentes[0]) decidir(principal, gestor, bancoId, divergentes[0].chave, "justificada", longa.slice(0, 1000));
  if (divergentes[1]) decidir(principal, analista, bancoId, divergentes[1].chave, "justificada", "ok");
  if (divergentes[2]) decidir(principal, admin, bancoId, divergentes[2].chave, "conferida");

  const um = novaConta("c0000000-0000-4000-8000-0000000000b1", "J", "ativo", "essencial");
  novaEmpresa(um, "e0000000-0000-4000-8000-0000000b0001", "J", "86000000000107");
  novoUsuario(um, "d0000000-0000-4000-8000-0000000000b1", "J", "um@caso.test", "admin");
}

servidor.listen(PORTA, () => {
  console.log(`backend-fake em http://localhost:${PORTA} — senha de todas as contas: ${SENHA_PADRAO}`);
  for (const u of usuarios.values()) console.log(`  ${u.papel.padEnd(8)} ${u.email}  (${contas.get(u.conta_id).nome})`);
  for (const id of escritorio.empresas) {
    const e = empresas.get(id);
    console.log(`  empresa ${e.razao_social}: ${e.execucoes.length} execucoes, ${[...e.fechamentos.keys()].length} meses fechados`);
  }
  // um convite e um pedido de conexao prontos para testar as telas publicas
  const convite = { id: randomUUID(), email: "novo.analista@telhacerta.com.br", papel: "analista", criado_em: agora(),
    expira_em: new Date(Date.now() + 7 * 86400000).toISOString() };
  escritorio.convites.push(convite);
  const token = randomUUID();
  tokensDeConvite.set(token, { conta_id: escritorio.id, convite_id: convite.id });
  link(`convite para ${convite.email}`, `${FRONT}/aceitar-convite#token=${token}`);
  novoPedidoMcp("Claude");
  console.log(`  outro pedido de conexao: GET http://localhost:${PORTA}/dev/pedido-mcp`);
});
