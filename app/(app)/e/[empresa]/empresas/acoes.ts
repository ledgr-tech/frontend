"use server";

import { adaptarEmpresaCliente, type EmpresaCliente, type EmpresaClienteAPI } from "@/lib/adaptadores";
import { ErroBackend, chamarBackend, ehContaInativa, emailDaSessao } from "@/lib/backend";
import { RECUSA_DEMONSTRACAO, ehContaDeDemonstracao } from "@/lib/demo";
import { podeFecharMes, recusaPorPapel } from "@/lib/papel";
import { ehUuid } from "@/lib/rotas";
import { contaDaSessao } from "../../../../(auth)/acoes";
import { caracteresCnpj, validarCnpj } from "../../../../(auth)/cadastro/passos";
import type { Falha, Resultado } from "../conciliacoes/acoes";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";

/**
 * As empresas clientes da conta (backend #133, parte 2; spec 2026-10-22-empresas-na-configuracao): todo
 * mundo vê a lista, admin e gestor cadastram e editam o nome de exibição e a razão social (backend #236). As rotas são da
 * conta e ignoram a empresa ativa. O backend garante cada regra (403, 409, 402, 429, a Receita no 422);
 * a tela só mostra o que ele responde.
 */

const SESSAO_EXPIRADA = "Sua sessão expirou. Entre de novo para continuar.";
const PAPEL_NEGADO = "Seu papel no escritório não permite fazer isso.";
const LIMITE_NOME_EXIBICAO = 120;
const LIMITE_SISTEMA_GESTAO = 100;
const SISTEMA_LONGO = "O sistema de gestão pode ter até 100 caracteres.";

function limiteDeCadastros(segundos: number | undefined): string {
  if (!segundos) return "Muitos cadastros seguidos. Tente de novo mais tarde.";
  const minutos = Math.ceil(segundos / 60);
  return `Muitos cadastros seguidos. Tente de novo em ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`;
}

function limiteDeTentativas(segundos: number | undefined): string {
  if (!segundos) return "Muitas tentativas. Tente de novo mais tarde.";
  const minutos = Math.ceil(segundos / 60);
  return `Muitas tentativas. Tente de novo em ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`;
}

/** Os textos que o backend não dá prontos; o resto vai com o `detail` dele, que já explica bem. */
function traduzir(erro: unknown, contexto: "geral" | "cadastro" | "edicao" = "geral"): Falha {
  if (!(erro instanceof ErroBackend)) {
    return { ok: false, status: 0, erro: SEM_SERVIDOR };
  }
  const { status } = erro;
  if (status === 401) return { ok: false, status, erro: SESSAO_EXPIRADA };
  if (status === 403 && !ehContaInativa(erro)) return { ok: false, status, erro: PAPEL_NEGADO };
  const aoCadastrar = contexto === "cadastro";
  if (aoCadastrar && status === 409) {
    if (erro.codigo === "empresa_removida") return { ok: false, status, erro: "Esta empresa foi removida. Feche esta janela e abra Empresas removidas para restaurá-la." };
    if (erro.codigo === "empresa_sendo_apagada") return { ok: false, status, erro: erro.detalhe };
    return { ok: false, status, erro: "Esta empresa já está cadastrada no escritório." };
  }
  if (aoCadastrar && status === 429) return { ok: false, status, erro: limiteDeCadastros(erro.segundosParaTentar) };
  if (contexto === "edicao" && status === 429) return { ok: false, status, erro: limiteDeTentativas(erro.segundosParaTentar) };
  if (aoCadastrar && status === 422 && erro.mensagens.cnpj) {
    // a recusa de formato vem como "Value error, CNPJ inválido"; a da Receita já vem sem o prefixo
    return { ok: false, status, erro: erro.mensagens.cnpj.replace(/^Value error, /, "") };
  }
  if (contexto === "edicao" && status === 422) {
    // o campo já limita o tamanho: o que resta é um backend sem ele, que recusa em inglês
    if (erro.mensagens.sistema_gestao) return { ok: false, status, erro: "Não foi possível salvar o sistema de gestão. Recarregue a página e tente de novo." };
    const mensagem = erro.mensagens.razao_social ?? erro.mensagens.nome_exibicao;
    if (mensagem) return { ok: false, status, erro: mensagem.replace(/^Value error, /, "") };
  }
  return { ok: false, status, erro: erro.detalhe };
}

/** Da conta de demonstração, um visitante encheria a conta de empresas que não são dele. */
async function recusaNaDemonstracao(): Promise<Falha | null> {
  return ehContaDeDemonstracao(await emailDaSessao()) ? { ok: false, status: 403, erro: RECUSA_DEMONSTRACAO } : null;
}

/** O maior `limit` que o `GET /empresas` aceita (backend #157). */
const POR_PAGINA = 100;

/**
 * Todas as empresas do escritório, favoritas da pessoa primeiro (backend #157). A rota devolve páginas; uma conta
 * tem poucas empresas (o plano limita), então junta todas aqui e as telas buscam, ordenam e paginam no cliente.
 * Sem `total` na resposta é o backend anterior ao #157, que manda todas de uma vez e ignora os parâmetros.
 */
export async function carregarEmpresas(): Promise<Resultado<EmpresaCliente[]>> {
  try {
    const itens: EmpresaClienteAPI[] = [];
    for (;;) {
      const pagina = await chamarBackend<{ itens: EmpresaClienteAPI[]; total?: number }>(
        `/empresas?limit=${POR_PAGINA}&offset=${itens.length}`,
      );
      itens.push(...pagina.itens);
      if (pagina.total === undefined || pagina.itens.length === 0 || itens.length >= pagina.total) break;
    }
    return { ok: true, dados: itens.map(adaptarEmpresaCliente) };
  } catch (erro) {
    return traduzir(erro);
  }
}

/** Favoritar ou não uma empresa (`PUT`/`DELETE /empresas/{id}/favorita`, 204, qualquer papel; backend #157). */
export async function marcarFavorita(empresaId: string, favorita: boolean): Promise<Resultado<null>> {
  // a conta de demonstração é uma só para todos os visitantes: um mudaria as favoritas do outro
  // ".." passaria pelo encodeURIComponent e viraria PUT /favorita no backend (S1-03)
  if (!ehUuid(empresaId)) return { ok: false, status: 404, erro: "Empresa não encontrada." };
  const recusa = await recusaNaDemonstracao();
  if (recusa) return recusa;
  try {
    await chamarBackend(`/empresas/${encodeURIComponent(empresaId)}/favorita`, { method: favorita ? "PUT" : "DELETE" });
    return { ok: true, dados: null };
  } catch (erro) {
    return traduzir(erro);
  }
}

/**
 * O CNPJ vai só com letras e números, em maiúsculas (alfanumérico incluso), e a razão social aparada.
 * O backend confere o resto: duplicado na conta, limite do plano, a Receita quando ligada. Server Action
 * é endpoint público: o que o formulário já recusaria também se recusa aqui, sem chamar o backend.
 */
export async function cadastrarEmpresa(cnpj: string, razaoSocial: string, sistema = ""): Promise<Resultado<EmpresaCliente>> {
  if (typeof cnpj !== "string" || typeof razaoSocial !== "string") return { ok: false, status: 422, erro: "Informe a razão social." };
  const razao = razaoSocial.trim();
  if (!razao) return { ok: false, status: 422, erro: "Informe a razão social." };
  const recusaDoCnpj = validarCnpj(cnpj);
  if (recusaDoCnpj) return { ok: false, status: 422, erro: recusaDoCnpj };
  if (typeof sistema !== "string" || sistema.trim().length > LIMITE_SISTEMA_GESTAO) return { ok: false, status: 422, erro: SISTEMA_LONGO };
  const porPapel = recusaPorPapel(await contaDaSessao(), podeFecharMes, PAPEL_NEGADO);
  if (porPapel) return porPapel;
  const recusa = await recusaNaDemonstracao();
  if (recusa) return recusa;
  try {
    const criada = await chamarBackend<EmpresaClienteAPI>("/empresas", {
      method: "POST",
      // só quando há o que gravar: vazio e ausente são o mesmo para o backend (#321)
      corpo: { cnpj: caracteresCnpj(cnpj), razao_social: razao, ...(sistema.trim() && { sistema_gestao: sistema.trim() }) },
    });
    return { ok: true, dados: adaptarEmpresaCliente(criada) };
  } catch (erro) {
    return traduzir(erro, "cadastro");
  }
}

async function enviarEdicaoEmpresa(
  empresaId: string,
  corpo: { nome_exibicao: string | null } | { razao_social: string } | { sistema_gestao: string | null },
): Promise<Resultado<EmpresaCliente>> {
  const porPapel = recusaPorPapel(await contaDaSessao(), podeFecharMes, PAPEL_NEGADO);
  if (porPapel) return porPapel;
  const recusa = await recusaNaDemonstracao();
  if (recusa) return recusa;
  try {
    const atualizada = await chamarBackend<EmpresaClienteAPI>(`/empresas/${encodeURIComponent(empresaId)}`, {
      method: "PATCH",
      corpo,
    });
    return { ok: true, dados: adaptarEmpresaCliente(atualizada) };
  } catch (erro) {
    return traduzir(erro, "edicao");
  }
}

/**
 * Muda ou apaga o nome de exibição de uma empresa (`PATCH /empresas/{id}`, backend #236): só admin e gestor.
 * Vazio, só espaços ou null voltam a mostrar a razão social. O analista e a conta de demonstração são
 * recusados antes do backend.
 */
export async function editarNomeDeExibicao(
  empresaId: string,
  nome: string | null,
): Promise<Resultado<EmpresaCliente>> {
  if (typeof empresaId !== "string" || !ehUuid(empresaId)) {
    return { ok: false, status: 422, erro: "Empresa inválida." };
  }
  if (nome !== null && typeof nome !== "string") {
    return { ok: false, status: 422, erro: "O nome pode ter até 120 caracteres." };
  }
  const aparado = nome === null ? "" : nome.trim();
  if (aparado.length > LIMITE_NOME_EXIBICAO) {
    return { ok: false, status: 422, erro: "O nome pode ter até 120 caracteres." };
  }
  return enviarEdicaoEmpresa(empresaId, { nome_exibicao: aparado || null });
}

/**
 * Muda a razão social de uma empresa (`PATCH /empresas/{id}`, backend #236): só admin e gestor.
 * Vazio, só espaços, o analista e a conta de demonstração são recusados antes do backend.
 */
export async function editarRazaoSocial(
  empresaId: string,
  razaoSocial: string,
): Promise<Resultado<EmpresaCliente>> {
  if (typeof empresaId !== "string" || !ehUuid(empresaId)) {
    return { ok: false, status: 422, erro: "Empresa inválida." };
  }
  if (typeof razaoSocial !== "string") {
    return { ok: false, status: 422, erro: "Informe a razão social." };
  }
  const aparada = razaoSocial.trim();
  if (!aparada) {
    return { ok: false, status: 422, erro: "Informe a razão social." };
  }
  return enviarEdicaoEmpresa(empresaId, { razao_social: aparada });
}

/**
 * Muda ou apaga o sistema de gestão de uma empresa (`PATCH /empresas/{id}`, backend #321): só admin e gestor.
 * Um backend anterior recusa o campo (422), por isso a tela só oferece a edição quando a chave veio na lista.
 */
export async function editarSistemaDeGestao(empresaId: string, sistema: string): Promise<Resultado<EmpresaCliente>> {
  if (typeof empresaId !== "string" || !ehUuid(empresaId)) {
    return { ok: false, status: 422, erro: "Empresa inválida." };
  }
  if (typeof sistema !== "string" || sistema.trim().length > LIMITE_SISTEMA_GESTAO) {
    return { ok: false, status: 422, erro: SISTEMA_LONGO };
  }
  return enviarEdicaoEmpresa(empresaId, { sistema_gestao: sistema.trim() || null });
}
