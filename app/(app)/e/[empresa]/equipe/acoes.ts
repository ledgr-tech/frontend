"use server";

import {
  adaptarConvite,
  adaptarPessoa,
  pareceUuid,
  type Convite,
  type ConviteAPI,
  type Pessoa,
  type PessoaAPI,
} from "@/lib/adaptadores";
import { ErroBackend, chamarBackend, ehContaInativa, emailDaSessao } from "@/lib/backend";
import { RECUSA_DEMONSTRACAO, ehContaDeDemonstracao } from "@/lib/demo";
import { ehAdmin, ehPapel, podeConvidar, recusaPorPapel, type Papel } from "@/lib/papel";
import { contaDaSessao } from "../../../../(auth)/acoes";
import type { Falha, Resultado } from "../conciliacoes/acoes";
import { prazoValido, soPrazo, type AcessoConvite, type Acessos, type MudancaAcesso, type Selecao } from "@/lib/acesso-empresa";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";

/**
 * A equipe da empresa (backend #69, ADR-015; papéis no #133): o admin convida gestor ou analista,
 * o gestor convida só analista, e os dois cancelam convite; remover pessoas é do admin. Todo mundo
 * vê a lista. O backend garante cada regra (403, 409); a tela esconde o que seria recusado, e cada ação
 * recusa o papel antes de chamá-lo.
 */

/** `campo: "acesso"`: a recusa é da escolha das empresas, e a tela não marca o e-mail do convite como errado. */
type RecusaDoConvite = Falha & { campo?: "acesso" };

/** `convites` é null para quem não convida (o analista): a rota responderia 403. */
export type Equipe = { pessoas: Pessoa[]; convites: Convite[] | null };

const SESSAO_EXPIRADA = "Sua sessão expirou. Entre de novo para continuar.";
const PAPEL_NEGADO = "Seu papel no escritório não permite fazer isso.";

function limiteDeConvites(segundos: number | undefined): string {
  if (!segundos) return "Limite de convites por hora atingido. Tente de novo mais tarde.";
  const minutos = Math.ceil(segundos / 60);
  return `Limite de convites por hora atingido. Tente de novo em ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`;
}

function limiteDeTentativas(segundos: number | undefined): string {
  if (!segundos) return "Muitas tentativas. Tente de novo mais tarde.";
  const minutos = Math.ceil(segundos / 60);
  return `Muitas tentativas. Tente de novo em ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`;
}

/**
 * Os textos que o backend não dá prontos; o resto vai com o `detail` dele, que já explica bem.
 * `contexto`: "convite" tem os textos do convite; "papel" (trocar o papel e transferir a administração)
 * tem o 404 de quem já saiu da conta e o limite de tentativas da transferência.
 */
function traduzir(erro: unknown, contexto: "geral" | "convite" | "papel" = "geral"): RecusaDoConvite {
  if (!(erro instanceof ErroBackend)) {
    return { ok: false, status: 0, erro: SEM_SERVIDOR };
  }
  const { status } = erro;
  if (status === 401) return { ok: false, status, erro: SESSAO_EXPIRADA };
  if (status === 403 && !ehContaInativa(erro)) return { ok: false, status, erro: PAPEL_NEGADO };
  const aoConvidar = contexto === "convite";
  if (status === 409 && erro.codigo === "acesso_por_empresa_desligado")
    return { ok: false, status, campo: "acesso", erro: "O acesso por empresa está desativado. Não enviamos o convite." };
  if (aoConvidar && status === 409) return { ok: false, status, erro: "Este e-mail já tem conta no Ledgr." };
  if (aoConvidar && status === 429) return { ok: false, status, erro: limiteDeConvites(erro.segundosParaTentar) };
  if (aoConvidar && status === 503) {
    return { ok: false, status, erro: "O envio de convites está indisponível no momento." };
  }
  if (contexto === "papel" && status === 404) return { ok: false, status, erro: "Essa pessoa não está mais no escritório." };
  if (contexto === "papel" && status === 429) return { ok: false, status, erro: limiteDeTentativas(erro.segundosParaTentar) };
  return { ok: false, status, erro: erro.detalhe };
}

/** Da conta de demonstração, um visitante mandaria convite do Ledgr para qualquer endereço ou tiraria gente da empresa. */
async function recusaNaDemonstracao(): Promise<Falha | null> {
  return ehContaDeDemonstracao(await emailDaSessao()) ? { ok: false, status: 403, erro: RECUSA_DEMONSTRACAO } : null;
}

/** Os convites pendentes; um 403 (o backend não deixa este papel ver a lista) não derruba a equipe. */
async function carregarConvites(): Promise<{ itens: ConviteAPI[] } | null> {
  try {
    return await chamarBackend<{ itens: ConviteAPI[] }>("/empresa/convites");
  } catch (erro) {
    if (erro instanceof ErroBackend && erro.status === 403) return null;
    throw erro;
  }
}

export async function carregarEquipe(papel: Papel): Promise<Resultado<Equipe>> {
  try {
    const [pessoas, convites] = await Promise.all([
      chamarBackend<{ itens: PessoaAPI[] }>("/empresa/usuarios"),
      podeConvidar(papel) ? carregarConvites() : null,
    ]);
    return {
      ok: true,
      dados: {
        pessoas: pessoas.itens.map(adaptarPessoa),
        convites: convites ? convites.itens.map(adaptarConvite) : null,
      },
    };
  } catch (erro) {
    return traduzir(erro);
  }
}

/**
 * O e-mail vai aparado; o backend normaliza o resto (maiúsculas) e cancela um convite pendente para o
 * mesmo e-mail. O papel é o que a pessoa terá ao aceitar (#133): o admin convida gestor ou analista, o
 * gestor só analista, e o backend recusa o resto com 403.
 */
export async function convidar(
  email: string,
  papel: Papel,
  acesso?: AcessoConvite,
): Promise<{ ok: true; dados: Convite } | RecusaDoConvite> {
  // Server Action é endpoint público: ao backend só vai um papel que existe
  if (!ehPapel(papel)) return { ok: false, status: 422, erro: "Escolha o papel da pessoa." };
  const porPapel = recusaPorPapel(await contaDaSessao(), papel === "gestor" ? ehAdmin : podeConvidar, PAPEL_NEGADO);
  if (porPapel) return porPapel;
  const recusa = await recusaNaDemonstracao();
  if (recusa) return recusa;
  if (papel === "analista" && acesso?.tipo !== "todas" && (acesso?.tipo !== "empresas" || !selecaoValida(acesso)))
    return { ok: false, status: 422, campo: "acesso", erro: "Escolha o acesso do analista e confira as empresas e o prazo." };
  const dados = acesso?.tipo === "empresas" && papel === "analista"
    ? { tipo: "empresas", empresa_ids: acesso.empresa_ids, ...soPrazo(acesso) }
    : { tipo: "todas" };
  try {
    const convite = await chamarBackend<ConviteAPI>("/empresa/convites", {
      method: "POST",
      corpo: { email: email.trim(), papel, ...(papel === "analista" && { acesso: dados }) },
    });
    return { ok: true, dados: adaptarConvite(convite) };
  } catch (erro) {
    return traduzir(erro, "convite");
  }
}

/**
 * Manda de novo um convite pendente: outro igual para o mesmo e-mail, e o backend cancela o anterior. O papel e o acesso
 * são os que ele tem no backend, não os da tela, que pode estar parada: reenviar não recria o convite que alguém
 * cancelou nem amplia o acesso.
 */
export async function reenviarConvite(id: string): Promise<Resultado<Convite>> {
  if (!pareceUuid(id)) return { ok: false, status: 404, erro: "Convite não encontrado." };
  const conta = await contaDaSessao();
  const porPapel = recusaPorPapel(conta, podeConvidar, PAPEL_NEGADO);
  if (porPapel) return porPapel;
  const recusa = await recusaNaDemonstracao();
  if (recusa) return recusa;
  let convite: ConviteAPI | undefined;
  try {
    const { itens } = await chamarBackend<{ itens: ConviteAPI[] }>("/empresa/convites");
    convite = itens.find((item) => item.id === id);
  } catch (erro) {
    return traduzir(erro);
  }
  if (!convite) return { ok: false, status: 404, erro: "Este convite não está mais pendente." };
  const { email, papel, acesso } = convite;
  if (acesso?.tipo === "empresas" && acesso.empresa_ids.length === 0) {
    return { ok: false, status: 422, erro: "As empresas deste convite foram removidas. Cancele o convite e convide de novo." };
  }
  // sem o acesso por empresa, todo analista vê todas; com ele ligado, `convidar` recusa um convite que não diz o acesso
  return convidar(email, papel as Papel, acesso ?? (conta.acessoPorEmpresa ? undefined : { tipo: "todas" }));
}

export async function cancelarConvite(id: string): Promise<Resultado<null>> {
  // Server Action é endpoint público: o id vai no caminho da chamada ao backend
  if (!pareceUuid(id)) return { ok: false, status: 404, erro: "Convite não encontrado." };
  // o gestor cancela só convite de analista; de qual papel é o convite, só o backend sabe
  const porPapel = recusaPorPapel(await contaDaSessao(), podeConvidar, PAPEL_NEGADO);
  if (porPapel) return porPapel;
  const recusa = await recusaNaDemonstracao();
  if (recusa) return recusa;
  try {
    await chamarBackend(`/empresa/convites/${encodeURIComponent(id)}`, { method: "DELETE" });
    return { ok: true, dados: null };
  } catch (erro) {
    return traduzir(erro);
  }
}

/** Corta o acesso na hora (o backend encerra as sessões); as decisões dela continuam no histórico. */
export async function removerPessoa(id: string): Promise<Resultado<null>> {
  if (!pareceUuid(id)) return { ok: false, status: 404, erro: "Pessoa não encontrada." };
  const porPapel = recusaPorPapel(await contaDaSessao(), ehAdmin, PAPEL_NEGADO);
  if (porPapel) return porPapel;
  const recusa = await recusaNaDemonstracao();
  if (recusa) return recusa;
  try {
    await chamarBackend(`/empresa/usuarios/${encodeURIComponent(id)}`, { method: "DELETE" });
    return { ok: true, dados: null };
  } catch (erro) {
    return traduzir(erro);
  }
}

/**
 * Muda o papel de uma pessoa entre gestor e analista (`PATCH /empresa/usuarios/{id}`, backend #133): só o
 * admin; o admin só muda de papel pela transferência (409). O mesmo papel de novo é 200 sem mudar nada.
 * Server Action é endpoint público: ao backend só vai um UUID e um papel que ele aceita (nunca "admin").
 */
export async function trocarPapel(id: string, papel: Papel): Promise<Resultado<Pessoa>> {
  if (!pareceUuid(id)) return { ok: false, status: 404, erro: "Pessoa não encontrada." };
  if (papel !== "gestor" && papel !== "analista") return { ok: false, status: 422, erro: "Escolha o papel da pessoa." };
  const porPapel = recusaPorPapel(await contaDaSessao(), ehAdmin, PAPEL_NEGADO);
  if (porPapel) return porPapel;
  const recusa = await recusaNaDemonstracao();
  if (recusa) return recusa;
  try {
    const pessoa = await chamarBackend<PessoaAPI>(`/empresa/usuarios/${encodeURIComponent(id)}`, {
      method: "PATCH",
      corpo: { papel },
    });
    return { ok: true, dados: adaptarPessoa(pessoa) };
  } catch (erro) {
    return traduzir(erro, "papel");
  }
}

/**
 * Passa a administração para outra pessoa (`POST /empresa/admin/transferencia`): o admin vira gestor e o
 * destino vira admin, sem encerrar sessão. Confirma como a desativação da conta: a senha atual (400 se
 * errada) ou, na conta só do Google (`senhaAtual` null), o login recente (409). Devolve a lista nova.
 */
export async function transferirAdmin(usuarioId: string, senhaAtual: string | null): Promise<Resultado<Pessoa[]>> {
  if (!pareceUuid(usuarioId)) return { ok: false, status: 404, erro: "Pessoa não encontrada." };
  if (senhaAtual !== null && typeof senhaAtual !== "string") return { ok: false, status: 400, erro: "Digite a sua senha atual." };
  const porPapel = recusaPorPapel(await contaDaSessao(), ehAdmin, PAPEL_NEGADO);
  if (porPapel) return porPapel;
  const recusa = await recusaNaDemonstracao();
  if (recusa) return recusa;
  try {
    const { itens } = await chamarBackend<{ itens: PessoaAPI[] }>("/empresa/admin/transferencia", {
      method: "POST",
      corpo: senhaAtual === null ? { usuario_id: usuarioId } : { usuario_id: usuarioId, senha_atual: senhaAtual },
    });
    return { ok: true, dados: itens.map(adaptarPessoa) };
  } catch (erro) {
    return traduzir(erro, "papel");
  }
}

function selecaoValida(dados: Selecao) {
  return prazoValido(dados) && Array.isArray(dados.empresa_ids) && dados.empresa_ids.length > 0 &&
    dados.empresa_ids.length <= 100 && dados.empresa_ids.every(id => typeof id === "string" && pareceUuid(id));
}

const invalido: Falha = { ok: false, status: 422, erro: "Confira a pessoa, as empresas e o prazo escolhido." };

export async function listarAcessos(usuario: string): Promise<Resultado<Acessos>> {
  if (!pareceUuid(usuario)) return invalido;
  const porPapel = recusaPorPapel(await contaDaSessao(), podeConvidar, PAPEL_NEGADO);
  if (porPapel) return porPapel;
  try {
    const dados = await chamarBackend<Acessos>(`/empresa/usuarios/${usuario}/acessos`);
    return { ok: true, dados };
  } catch (erro) { return traduzir(erro); }
}

export async function alterarAcesso(usuario: string, mudanca: MudancaAcesso): Promise<Resultado<null>> {
  if (!pareceUuid(usuario) || !mudanca) return invalido;
  const porPapel = recusaPorPapel(await contaDaSessao(), podeConvidar, PAPEL_NEGADO);
  if (porPapel) return porPapel;
  const recusa = await recusaNaDemonstracao();
  if (recusa) return recusa;
  const base = `/empresa/usuarios/${usuario}`;
  try {
    switch (mudanca.acao) {
      case "restringir":
        if (typeof mudanca.restrito !== "boolean") return invalido;
        await chamarBackend(base + "/acesso", { method: "PATCH", corpo: { restrito: mudanca.restrito } });
        break;
      case "conceder": {
        const s = mudanca.selecao;
        if (!selecaoValida(s)) return invalido;
        await chamarBackend(base + "/acessos", { method: "POST", corpo: { empresa_ids: s.empresa_ids, ...soPrazo(s) } });
        break;
      }
      case "estender":
        if (!pareceUuid(mudanca.id) || !prazoValido(mudanca.prazo)) return invalido;
        await chamarBackend(`${base}/acessos/${mudanca.id}/estender`, { method: "POST", corpo: soPrazo(mudanca.prazo) });
        break;
      case "revogar":
        if (!pareceUuid(mudanca.id)) return invalido;
        await chamarBackend(`${base}/acessos/${mudanca.id}/revogar`, { method: "POST" });
        break;
      default: return invalido;
    }
    return { ok: true, dados: null };
  } catch (erro) { return traduzir(erro); }
}
