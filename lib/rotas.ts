/**
 * A empresa ativa na URL (spec 2026-10-21-empresa-ativa-na-url): as telas do app vivem em
 * `/e/<uuid-da-empresa>/<tela>`. Estas são as regras do prefixo, puras e sem Next: quem monta, tira e
 * confere o `/e/<uuid>`. O cliente e o servidor as usam por `lib/link-do-app.tsx`, `lib/roteador.ts` e
 * `lib/rotas-servidor.ts`.
 */

/** As telas da empresa: a primeira parte do caminho depois do prefixo. O resto (login, ajuda, plano) fica fora dele. */
export const SECOES: readonly string[] = [
  "assinatura",
  "conciliacoes",
  "dashboard",
  "empresas",
  "extratos",
  "fechamentos",
  "historico",
  "visao-geral",
];

/**
 * A última empresa que a pessoa usou. Só escolhe o destino do redirect das URLs sem empresa; **nunca**
 * vai ao backend, que recebe a empresa da URL de cada aba.
 */
export const COOKIE_DA_EMPRESA_RECENTE = "ledgr-empresa-recente";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// o UUID só vale se o segmento acaba ali: no fim, ou antes de `/`, `?` ou `#`
const PREFIXO = /^\/e\/([0-9a-f-]{36})(?=\/|\?|#|$)/i;
/** Um segmento de um caminho antigo que pode ir ao destino: sem barra, `%`, `:` nem o `.` e `..` da travessia. */
const SEGMENTO_SEGURO = /^[A-Za-z0-9_~-][A-Za-z0-9._~-]*$/;

export function ehUuid(valor: string): boolean {
  return UUID.test(valor);
}

/** A empresa de `/e/<uuid>` ou `/e/<uuid>/...`; null sem prefixo, ou com um segmento que não é UUID. */
export function empresaDoCaminho(caminho: string): string | null {
  const achado = PREFIXO.exec(caminho);
  return achado && ehUuid(achado[1]) ? achado[1] : null;
}

/** O caminho sem o prefixo: `/e/<uuid>/x?y=1` vira `/x?y=1`, `/e/<uuid>` vira `/`. Sem prefixo válido, volta igual. */
export function caminhoSemEmpresa(caminho: string): string {
  const achado = PREFIXO.exec(caminho);
  if (!achado || !ehUuid(achado[1])) return caminho;
  const resto = caminho.slice(achado[0].length);
  return resto === "" || resto[0] === "?" || resto[0] === "#" ? `/${resto}` : resto;
}

/** O primeiro segmento do caminho (sem prefixo, sem query nem hash), ou null. */
function primeiroSegmento(caminho: string): string | null {
  const [segmento] = caminhoSemEmpresa(caminho).split(/[?#]/)[0].split("/").filter(Boolean);
  return segmento ?? null;
}

/** A seção do caminho (`fechamentos`, `conciliacoes`...), ou null fora das telas da empresa. */
export function secaoDoCaminho(caminho: string): string | null {
  // um endereço absoluto (https://...) ou um caminho sem barra inicial não é tela do app
  if (!caminhoSemEmpresa(caminho).startsWith("/")) return null;
  const segmento = primeiroSegmento(caminho);
  return segmento !== null && SECOES.includes(segmento) ? segmento : null;
}

/** Se o caminho (com ou sem prefixo) é uma tela da empresa. */
export function ehDaEmpresa(caminho: string): boolean {
  return secaoDoCaminho(caminho) !== null;
}

/**
 * Põe o prefixo da empresa nas telas dela; o que não é tela do app (`/login`, `/ajuda/...`, endereço
 * absoluto) fica como está. Idempotente: um caminho que já tem prefixo valido volta igual, e é assim
 * que o seletor leva a outra empresa pelo mesmo `push`.
 */
export function comEmpresa(empresa: string, caminho: string): string {
  if (!ehUuid(empresa) || empresaDoCaminho(caminho) !== null || !ehDaEmpresa(caminho)) return caminho;
  return `/e/${empresa}${caminho}`;
}

/**
 * Para onde vai a pessoa ao trocar de empresa na tela em que está: a mesma tela, se ela não tem id; de
 * uma tela com id (comparação, detalhe, relatório) vai à raiz da seção, porque aquele id não existe no
 * outro cliente. A query se perde de propósito.
 */
export function destinoDaTroca(caminhoAtual: string, novaEmpresa: string): string {
  const segmentos = caminhoSemEmpresa(caminhoAtual).split(/[?#]/)[0].split("/").filter(Boolean);
  const secao = segmentos[0];
  if (!secao || !SECOES.includes(secao)) return `/e/${novaEmpresa}/visao-geral`;
  if (secao === "conciliacoes") {
    const ehNova = segmentos.length === 2 && segmentos[1] === "nova";
    return `/e/${novaEmpresa}${ehNova ? "/conciliacoes/nova" : "/dashboard"}`;
  }
  return `/e/${novaEmpresa}/${secao}`;
}

/** A empresa para abrir uma URL sem empresa: a recente, se ainda é da conta; senão a primeira; null sem nenhuma. */
export function escolherEmpresa(empresas: { id: string }[], recente: string | undefined): string | null {
  if (recente !== undefined && empresas.some((empresa) => empresa.id === recente)) return recente;
  return empresas[0]?.id ?? null;
}

/**
 * O destino de uma URL antiga, sem empresa (`/fechamentos?mes=...`), já com ela. Null se a seção não
 * existe ou se algum segmento do resto não é seguro (vazio, `.`, `..`, barra, `%`, `:`): o redirect não
 * pode sair do site nem subir de diretório por um endereço montado à mão.
 */
export function destinoDaUrlAntiga(
  secao: string,
  resto: string[] | undefined,
  busca: Record<string, string | string[] | undefined>,
  empresa: string,
): string | null {
  if (!ehUuid(empresa) || !SECOES.includes(secao)) return null;
  const segmentos = resto ?? [];
  if (!segmentos.every((segmento) => SEGMENTO_SEGURO.test(segmento) && segmento !== "..")) return null;
  const parametros = new URLSearchParams();
  for (const [chave, valor] of Object.entries(busca)) {
    if (valor === undefined) continue;
    for (const item of Array.isArray(valor) ? valor : [valor]) parametros.append(chave, item);
  }
  const query = parametros.toString();
  return `/e/${empresa}/${[secao, ...segmentos].join("/")}${query ? `?${query}` : ""}`;
}

/**
 * Marca um link para fora do Ledgr (a documentação da API pública): só passa endereço absoluto http(s), e o
 * que não for vira "#". A guarda das rotas aceita `href={enderecoExterno(...)}` porque ele nunca é uma tela.
 */
export function enderecoExterno(url: string): string {
  return /^https?:\/\//i.test(url) ? url : "#";
}

/** O pedido de conexão do OAuth (backend #136): o id que o backend põe no endereço, `token_urlsafe`. */
const PEDIDO_DE_CONEXAO = /^[A-Za-z0-9_-]{1,256}$/;

export function ehPedidoDeConexao(pedido: unknown): pedido is string {
  return typeof pedido === "string" && PEDIDO_DE_CONEXAO.test(pedido);
}

/** A tela de consentimento de um pedido de conexão com o ChatGPT ou o Claude (front #195). */
export function caminhoDoConsentimento(pedido: string): string {
  return `/autorizar-conexao?pedido=${pedido}`;
}

/** As telas com login que ficam fora da empresa: a Central de ajuda, as Novidades e o painel interno. */
const SECOES_SEM_EMPRESA: readonly string[] = ["ajuda", "novidades", "admin"];

/** O que as telas leem da busca do endereço: só isto volta com elas depois do login. Parâmetro novo entra aqui. */
const PARAMETROS_DAS_TELAS: readonly string[] = [
  "aba",
  "banco",
  "checkout",
  "configuracoes",
  "direcao",
  "filtro",
  "imprimir",
  "mes",
  "ordem",
  "pagina",
  "sistema",
  "sistemaAnterior",
  "status",
  // só do painel interno
  "ate",
  "com_busca",
  "desde",
  "dias",
  "origem",
  "situacao",
  "uf",
];
/** Id, mês, data, página ou opção de lista; o maior é o UUID. Token longo e texto com espaço ou pontuação não cabem. */
const VALOR_DE_PARAMETRO = /^[A-Za-z0-9_-]{1,36}$/;
/** Cabe qualquer tela com todos os parâmetros acima. */
const TAMANHO_MAXIMO_DA_TELA = 1000;

/** A tela do Ledgr daquele endereço, montada de novo só com partes conferidas; null se não é uma tela. */
function telaPedida(endereco: string): string | null {
  const partes = /^\/([^?#]+)(?:\?([^#]*))?$/.exec(endereco);
  const segmentos = partes?.[1].split("/") ?? [];
  // tela nenhuma tem ponto no caminho: com ponto é arquivo, como o /ajuda/conteudo.json
  if (!partes || !segmentos.every((segmento) => SEGMENTO_SEGURO.test(segmento) && !segmento.includes("."))) return null;
  const [raiz, empresa, secao] = segmentos;
  const existe =
    raiz === "e" ? ehUuid(empresa ?? "") && SECOES.includes(secao) : SECOES.includes(raiz) || SECOES_SEM_EMPRESA.includes(raiz);
  if (!existe) return null;
  const busca = new URLSearchParams();
  for (const [nome, valor] of new URLSearchParams(partes[2])) {
    if (PARAMETROS_DAS_TELAS.includes(nome) && VALOR_DE_PARAMETRO.test(valor)) busca.set(nome, valor);
  }
  const query = busca.toString();
  const tela = `/${segmentos.join("/")}${query ? `?${query}` : ""}`;
  return tela.length <= TAMANHO_MAXIMO_DA_TELA ? tela : null;
}

/**
 * Para onde o login leva: a Visão geral, ou de volta à tela que mandou entrar (#714) e ao consentimento de uma
 * conexão. O `voltar` vem da URL e não pode levar a outro site: só passa o que é tela do Ledgr, refeita aqui.
 */
export function destinoDepoisDoLogin(voltar: string | null | undefined): string {
  const endereco = typeof voltar === "string" ? voltar : "";
  const pedido = endereco.match(/^\/autorizar-conexao\?pedido=([^&#]+)$/)?.[1];
  if (pedido && ehPedidoDeConexao(pedido)) return caminhoDoConsentimento(pedido);
  return telaPedida(endereco) ?? "/visao-geral";
}

/** O login que volta à tela pedida depois de entrar; sem tela para voltar, só `/login`. */
export function caminhoDoLogin(pedida: string | null | undefined): string {
  const destino = destinoDepoisDoLogin(pedida);
  return destino === "/visao-geral" ? "/login" : `/login?voltar=${encodeURIComponent(destino)}`;
}
