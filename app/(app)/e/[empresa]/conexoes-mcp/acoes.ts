"use server";

import { enderecoPublicoDoConector } from "@/lib/endereco-do-conector";
import { nomeDaEmpresa, pareceUuid } from "@/lib/adaptadores";
import { ErroBackend, chamarBackend, ehContaInativa, emailDaSessao } from "@/lib/backend";
import { PLANO_SEM_MCP } from "@/lib/conexao-ia";
import { RECUSA_DEMONSTRACAO, ehContaDeDemonstracao } from "@/lib/demo";
import { podeFecharMes, recusaPorPapel } from "@/lib/papel";
import { ehPedidoDeConexao } from "@/lib/rotas";
import { contaDaSessao } from "../../../../(auth)/acoes";
import type { Falha, Resultado } from "../conciliacoes/acoes";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";

/**
 * A conexão do ChatGPT e do Claude com o Ledgr (backend #136, front #195): o Ledgr é o servidor de
 * autorização do OAuth, e o consentimento é a tela `/autorizar-conexao`. Autorizar e ver ou revogar as
 * conexões é do admin e do gestor; recusar, de quem estiver na tela. Com `MCP_HABILITADO` desligado o
 * backend responde 404 em tudo, e as telas se escondem.
 */

export type PedidoDeConexao = {
  cliente: string;
  /** De onde vem o pedido (o host do redirect_uri); loopback é qualquer programa da máquina. */
  origem: { host: string; loopback: boolean };
  descricaoEscopo: string;
  expiraEm: string;
  empresas: { id: string; razaoSocial: string; cnpj: string }[];
  /** Se o plano da conta inclui a conexão (backend #323). carregarPedidoDeConexao sempre preenche; ausente vale como liberado (backend sem o campo). */
  mcpLiberado?: boolean;
};

type PedidoAPI = {
  cliente: string;
  origem: { host: string; loopback: boolean };
  escopo: string;
  descricao_escopo: string;
  expira_em: string;
  empresas: { id: string; razao_social: string; cnpj: string }[];
  mcp_liberado?: boolean;
};

export type ConexaoMcp = {
  id: string;
  cliente: string;
  /** As empresas que ela lê (backend #281), pelo nome de exibição ou pela razão social. */
  empresas: { id: string; nome: string }[];
  criadaPor: string | null;
  criadoEm: string;
  ultimoUsoEm: string | null;
  revogadaEm: string | null;
  /** Parada porque o plano não inclui a conexão (backend #323); volta sozinha com o plano. Falso na revogada e num backend sem o campo. */
  bloqueadaPorPlano: boolean;
};

type EmpresaDaConexaoAPI = { id: string; razao_social: string; nome_exibicao?: string | null };

type ConexaoAPI = {
  id: string;
  cliente: string;
  /** Antes do #281 só vinha `empresa`; ela fica por uma release, a primeira de `empresas`. */
  empresa?: EmpresaDaConexaoAPI;
  empresas?: EmpresaDaConexaoAPI[];
  criada_por: string | null;
  criado_em: string;
  ultimo_uso_em: string | null;
  revogada_em: string | null;
  bloqueada_por_plano?: boolean;
};

const SO_ADMIN_OU_GESTOR_CONECTA = "Só o admin ou o gestor do escritório autorizam conexões com assistentes de IA.";
const PEDIDO_VENCIDO = "Este pedido de conexão não vale mais. Volte ao ChatGPT ou ao Claude e conecte de novo.";
const PEDIDO_INVALIDO: Falha = { ok: false, status: 404, erro: PEDIDO_VENCIDO };
const ESCOLHA_UMA_EMPRESA = "Marque pelo menos uma empresa para autorizar.";
const EMPRESA_FORA_DA_CONTA = "Uma das empresas marcadas não está mais na conta. Recarregue a página e marque de novo.";
const LIMITE_DE_CONEXOES =
  "A conta já chegou ao limite de conexões ativas. Revogue uma em Configurações › Conexões e conecte de novo.";

type FalhaDeConexao = Falha & { codigo?: "plano_sem_mcp" };

function traduzir(erro: unknown, aoPedir = false): FalhaDeConexao {
  if (!(erro instanceof ErroBackend)) return { ok: false, status: 0, erro: SEM_SERVIDOR };
  const { status } = erro;
  if (status === 401) return { ok: false, status, erro: "Sua sessão expirou. Entre de novo para continuar." };
  if (status === 403 && !ehContaInativa(erro)) return { ok: false, status, erro: SO_ADMIN_OU_GESTOR_CONECTA };
  // no pedido, o 404 é o pedido vencido ou já usado; o da empresa (de outra conta ou removida) vira 422,
  // para a tela pedir outra escolha em vez de dar o pedido por perdido
  if (aoPedir && status === 404 && erro.detalhe === "Empresa não encontrada.") return { ok: false, status: 422, erro: EMPRESA_FORA_DA_CONTA };
  if (aoPedir && status === 404) return { ok: false, status, erro: PEDIDO_VENCIDO };
  if (status === 429) return { ok: false, status, erro: "Muitas tentativas. Espere um minuto e tente de novo." };
  if (status === 503) return { ok: false, status, erro: "A conexão com assistentes de IA está indisponível no momento." };
  if (status === 402 && erro.codigo === "plano_sem_mcp") return { ok: false, status, codigo: "plano_sem_mcp", erro: PLANO_SEM_MCP };
  // 409 (fora do aprovar, que tem texto nosso), 402 sem esse código (outro limite de plano) e o 404 da
  // conexão chegam com o texto do backend
  return { ok: false, status, erro: erro.detalhe };
}

/** O backend devolve o redirect_uri do cliente; o navegador só vai a ele se for http(s). */
function destinoSeguro(destino: unknown): string | null {
  if (typeof destino !== "string") return null;
  try {
    const url = new URL(destino);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

async function recusaQuemNaoConecta(): Promise<Falha | null> {
  const porPapel = recusaPorPapel(await contaDaSessao(), podeFecharMes, SO_ADMIN_OU_GESTOR_CONECTA);
  if (porPapel) return porPapel;
  if (ehContaDeDemonstracao(await emailDaSessao())) return { ok: false, status: 403, erro: RECUSA_DEMONSTRACAO };
  return null;
}

export async function carregarPedidoDeConexao(pedido: string): Promise<Resultado<PedidoDeConexao>> {
  if (!ehPedidoDeConexao(pedido)) return PEDIDO_INVALIDO;
  try {
    const dados = await chamarBackend<PedidoAPI>(`/conexoes-mcp/pedidos/${pedido}`);
    return {
      ok: true,
      dados: {
        cliente: dados.cliente,
        origem: { host: dados.origem.host, loopback: dados.origem.loopback },
        descricaoEscopo: dados.descricao_escopo,
        expiraEm: dados.expira_em,
        empresas: dados.empresas.map((empresa) => ({ id: empresa.id, razaoSocial: empresa.razao_social, cnpj: empresa.cnpj })),
        mcpLiberado: dados.mcp_liberado !== false,
      },
    };
  } catch (erro) {
    return traduzir(erro, true);
  }
}

/** Autoriza o pedido para as empresas marcadas e devolve para onde mandar o navegador (o cliente, com o código). */
export async function autorizarConexao(pedido: string, empresaIds: string[]): Promise<{ ok: true; dados: { destino: string } } | FalhaDeConexao> {
  if (!ehPedidoDeConexao(pedido)) return PEDIDO_INVALIDO;
  // vem do navegador: uma lista de uuids, sem repetir (o backend recusa repetidas com 422)
  if (!Array.isArray(empresaIds) || empresaIds.length === 0 || empresaIds.length > 500 || !empresaIds.every(pareceUuid)) {
    return { ok: false, status: 422, erro: ESCOLHA_UMA_EMPRESA };
  }
  const recusa = await recusaQuemNaoConecta();
  if (recusa) return recusa;
  try {
    const resposta = await chamarBackend<{ redirecionar_para: string }>(`/conexoes-mcp/pedidos/${pedido}/aprovar`, {
      method: "POST",
      corpo: { empresa_ids: [...new Set(empresaIds)] },
    });
    const destino = destinoSeguro(resposta.redirecionar_para);
    if (!destino) return { ok: false, status: 502, erro: "O endereço de volta do assistente não é válido." };
    return { ok: true, dados: { destino } };
  } catch (erro) {
    // o 409 do aprovar é o limite de conexões ativas, que o texto do backend não diz como resolver
    if (erro instanceof ErroBackend && erro.status === 409) return { ok: false, status: 409, erro: LIMITE_DE_CONEXOES };
    return traduzir(erro, true);
  }
}

/** Recusa o pedido (qualquer papel): o cliente recebe `access_denied`. */
export async function recusarConexao(pedido: string): Promise<Resultado<{ destino: string }>> {
  if (!ehPedidoDeConexao(pedido)) return PEDIDO_INVALIDO;
  try {
    const resposta = await chamarBackend<{ redirecionar_para: string }>(`/conexoes-mcp/pedidos/${pedido}/recusar`, {
      method: "POST",
    });
    const destino = destinoSeguro(resposta.redirecionar_para);
    if (!destino) return { ok: false, status: 502, erro: "O endereço de volta do assistente não é válido." };
    return { ok: true, dados: { destino } };
  } catch (erro) {
    return traduzir(erro, true);
  }
}

/** As conexões da conta, ativas e revogadas. Um 404 é a conexão desligada no backend (ou um backend antes do #136). */
export async function carregarConexoesMcp(): Promise<Resultado<{ itens: ConexaoMcp[]; endereco: string | null }>> {
  const porPapel = recusaPorPapel(await contaDaSessao(), podeFecharMes, SO_ADMIN_OU_GESTOR_CONECTA);
  if (porPapel) return porPapel;
  try {
    // em paralelo: o endereço nunca lança, e a Visão geral não espera uma chamada depois da outra
    const [lista, endereco] = await Promise.all([
      chamarBackend<{ itens: ConexaoAPI[] }>("/conexoes-mcp"),
      enderecoPublicoDoConector(),
    ]);
    return {
      ok: true,
      dados: {
        itens: lista.itens.map((conexao) => ({
          id: conexao.id,
          cliente: conexao.cliente,
          empresas: (conexao.empresas ?? (conexao.empresa ? [conexao.empresa] : [])).map((empresa) => ({
            id: empresa.id,
            nome: nomeDaEmpresa(empresa.razao_social, empresa.nome_exibicao).nome,
          })),
          criadaPor: conexao.criada_por,
          criadoEm: conexao.criado_em,
          ultimoUsoEm: conexao.ultimo_uso_em,
          revogadaEm: conexao.revogada_em,
          bloqueadaPorPlano: conexao.bloqueada_por_plano === true,
        })),
        endereco,
      },
    };
  } catch (erro) {
    return traduzir(erro);
  }
}

/** Revoga na hora, com todos os tokens dela. 204 mesmo se já estava revogada. */
export async function revogarConexaoMcp(id: string): Promise<Resultado<null>> {
  if (!pareceUuid(id)) return { ok: false, status: 404, erro: "Conexão não encontrada." };
  const recusa = await recusaQuemNaoConecta();
  if (recusa) return recusa;
  try {
    await chamarBackend<null>(`/conexoes-mcp/${id}`, { method: "DELETE" });
    return { ok: true, dados: null };
  } catch (erro) {
    return traduzir(erro);
  }
}
