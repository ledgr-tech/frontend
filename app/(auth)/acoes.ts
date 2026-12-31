"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CredentialsSignin } from "next-auth";
import { signIn, signOut } from "@/auth";
import { ErroBackend, chamarBackend, ehContaInativa, emailDaSessao } from "@/lib/backend";
import { RECUSA_DEMONSTRACAO, demoAberta, ehContaDeDemonstracao } from "@/lib/demo";
import {
  COOKIE_CADASTRO_GOOGLE,
  COOKIE_CONVITE_GOOGLE,
  COOKIE_NAO_MANTER_GOOGLE,
  COOKIE_VOLTAR_GOOGLE,
  VALIDADE_ID_TOKEN_SEGUNDOS,
  VALIDADE_NAO_MANTER_SEGUNDOS,
  identidadeDoIdToken,
} from "@/lib/google";
import { GoogleEmOutraConta, MuitasEntradas, emailDoVinculoGoogle, esquecerGoogleIncompleto, type UsuarioAPI } from "@/lib/login";
import type { EmpresaDaConta } from "@/lib/empresa-ativa";
import { lerPapel, type Papel } from "@/lib/papel";
import { destinoDepoisDoLogin } from "@/lib/rotas";
import { redirecionarNoApp } from "@/lib/rotas-servidor";
import { ehTela, type Preferencias } from "@/lib/preferencias";
import { adaptarAssinatura, cobrancaLigada, type Assinatura } from "@/lib/assinatura";
import { adaptarLimites, type LimitesDaConta } from "@/lib/limites";
import { ehUf } from "@/lib/uf";
import {
  adaptarConsultaConvite,
  integracaoSistemaConfigurada,
  integracaoSistemaLigada,
  nomeDaEmpresa,
  type ConsultaConvite,
  type ConsultaConviteAPI,
} from "@/lib/adaptadores";

/**
 * Abrir e fechar sessão, e criar conta. Vive numa Server Action porque o
 * cookie do NextAuth é httpOnly: o JavaScript do navegador não escreve nem lê
 * esse cookie — é a propriedade que a decisão da Sprint 2 pediu pro token
 * nunca ficar exposto.
 *
 * Quem confere a senha é o backend (`POST /login`), dentro do `authorize` do
 * NextAuth (`lib/login.ts`); daqui sai só o motivo da recusa.
 */

const COOKIES_SESSAO = ["__Secure-authjs.session-token", "authjs.session-token"];

export type ErroEntrada = "credenciais_invalidas" | "muitas_tentativas" | "google_em_outra_conta" | "falha_sessao";

export type ResultadoEntrada = { ok: true } | { ok: false; erro: ErroEntrada };

/**
 * Sem "manter sessão ativa", o cookie perde o Max-Age e morre com o navegador.
 *
 * O NextAuth grava sempre com Max-Age de 7 dias e não aceita decidir isso por
 * login, então o jeito é reescrever o cookie depois — mesmo valor, sem
 * expiração. O token em si continua valendo 7 dias; o que muda é até quando o
 * navegador guarda.
 */
async function tornarCookieDeSessao(): Promise<void> {
  const pote = await cookies();
  for (const nome of COOKIES_SESSAO) {
    const atual = pote.get(nome);
    if (!atual) continue;
    pote.set(nome, atual.value, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: nome.startsWith("__Secure-"),
    });
  }
}

export async function entrar(
  email: string,
  senha: string,
  manterSessao: boolean,
): Promise<ResultadoEntrada> {
  return abrirSessao("credentials", { email, senha }, manterSessao);
}

/**
 * O login de quem voltou do Google com um e-mail que já tem senha: a senha liga o Google à conta e
 * entra (backend #218, provider `google-vinculo`). Sem o cookie do vínculo (venceu), ou com outro e-mail
 * no campo, é o login comum.
 */
export async function entrarLigandoGoogle(email: string, senha: string, manterSessao: boolean): Promise<ResultadoEntrada> {
  const doGoogle = await emailDoVinculoGoogle();
  if (doGoogle?.toLowerCase() !== email.trim().toLowerCase()) return entrar(email, senha, manterSessao);
  return abrirSessao("google-vinculo", { senha }, manterSessao);
}

/** O e-mail do Google que espera o vínculo, para o login preencher o campo. */
export async function emailParaLigarGoogle(): Promise<string | null> {
  return emailDoVinculoGoogle();
}

async function abrirSessao(
  provider: "credentials" | "google-vinculo",
  credenciais: Record<string, string>,
  manterSessao: boolean,
): Promise<ResultadoEntrada> {
  try {
    await signIn(provider, { ...credenciais, redirect: false });
  } catch (erro) {
    // O `authorize` só recusa com `CredentialsSignin`: 429 é `MuitasEntradas`,
    // 401 é o próprio. O resto — backend fora do ar, NEXTAUTH_SECRET faltando —
    // não é culpa de quem digitou.
    if (erro instanceof MuitasEntradas) return { ok: false, erro: "muitas_tentativas" };
    if (erro instanceof GoogleEmOutraConta) return { ok: false, erro: "google_em_outra_conta" };
    if (erro instanceof CredentialsSignin) return { ok: false, erro: "credenciais_invalidas" };
    return { ok: false, erro: "falha_sessao" };
  }
  if (!manterSessao) await tornarCookieDeSessao();
  return { ok: true };
}

/**
 * O atalho do botão do Google: entra na conta de demonstração, que é uma conta
 * de verdade no backend, com e-mail e senha só no ambiente do servidor.
 * Esconder o botão não basta — uma Server Action pode ser chamada direto —,
 * então a recusa é aqui.
 */
export async function entrarNaDemonstracao(manterSessao: boolean): Promise<boolean> {
  const email = process.env.LEDGR_CONTA_TESTE_EMAIL?.trim();
  const senha = process.env.LEDGR_CONTA_TESTE_SENHA;
  if (!demoAberta() || !email || !senha) return false;
  return (await entrar(email, senha, manterSessao)).ok;
}

/**
 * "Entrar com Google" (backend #73): leva ao Google, e a volta passa pelo
 * callback `signIn` do `auth.ts`. O `signIn` do NextAuth sai lançando o
 * redirect, que a Server Action entrega ao navegador; só volta daqui quando o
 * provider não existe neste servidor. Sem `manterSessao`, é a mesma ida outra vez, e a escolha dela fica.
 */
export async function entrarComGoogle(voltar?: string | null, manterSessao?: boolean): Promise<false> {
  if (!process.env.AUTH_GOOGLE_ID) return false;
  if (manterSessao) (await cookies()).delete(COOKIE_NAO_MANTER_GOOGLE);
  else if (manterSessao === false) {
    (await cookies()).set(COOKIE_NAO_MANTER_GOOGLE, "1", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: VALIDADE_NAO_MANTER_SEGUNDOS,
    });
  }
  // um aceite de convite pelo Google que ficou pela metade não pode virar este login
  (await cookies()).delete(COOKIE_CONVITE_GOOGLE);
  // o destino vem do navegador: só uma tela do Ledgr, refeita de partes conferidas, ou a Visão geral
  const destino = destinoDepoisDoLogin(voltar);
  if (destino === "/visao-geral") (await cookies()).delete(COOKIE_VOLTAR_GOOGLE);
  else {
    (await cookies()).set(COOKIE_VOLTAR_GOOGLE, destino, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 10 * 60,
    });
  }
  await signIn("google", { redirectTo: destino });
  return false;
}

/**
 * A tela pedida que levou ao Google, quando ele voltou sem passar pelo `signIn` (a pessoa
 * clicou em Cancelar, ou o OAuth falhou: o NextAuth manda a `/login?error=` sem o `voltar`). Lido uma
 * vez; só um caminho que `destinoDepoisDoLogin` refaz igual sai daqui.
 */
export async function voltarDaIdaAoGoogle(): Promise<string | null> {
  const pote = await cookies();
  const voltar = pote.get(COOKIE_VOLTAR_GOOGLE)?.value;
  if (!voltar) return null;
  pote.delete(COOKIE_VOLTAR_GOOGLE);
  return destinoDepoisDoLogin(voltar) === voltar ? voltar : null;
}

/** A escolha de "Manter sessão ativa" que foi ao Google: numa recusa, a caixa do login volta como a pessoa deixou. */
export async function manteveSessaoNaIdaAoGoogle(): Promise<boolean> {
  return !(await cookies()).get(COOKIE_NAO_MANTER_GOOGLE);
}

/** Os campos do formulário que o `POST /register` recebe. */
export type DadosCadastro = {
  nome: string;
  email: string;
  senha: string;
  razaoSocial: string;
  cnpj: string;
  /** Da conta (backend #184): a cidade vai aparada, na caixa em que veio; a UF, em maiúscula. */
  cidade: string;
  uf: string;
};

export type CampoCadastroAPI = keyof DadosCadastro;

export type ResultadoCadastro =
  /** `entrou: false` é conta criada com a sessão que não abriu: falta só entrar. */
  | { ok: true; entrou: boolean }
  | {
      ok: false;
      erro:
        | "email_cadastrado"
        | "cnpj_cadastrado"
        /** A Receita não conhece o CNPJ, ou ele não está ativo (backend #119): o cadastro não segue com ele. */
        | "cnpj_nao_encontrado"
        | "cnpj_inativo"
        | "muitas_tentativas"
        | "falha"
        /** Só no cadastro pelo Google: o `id_token` venceu (1 hora) ou sumiu, e é preciso passar pelo Google de novo. */
        | "google_expirado"
        | "google_ja_cadastrado"
        | "google_indisponivel";
    }
  /** O backend recusou o formato: são os campos a corrigir, com o nome do formulário. */
  | { ok: false; erro: "invalido"; campos: CampoCadastroAPI[] };

const CAMPO_DO_FORMULARIO: Record<string, CampoCadastroAPI> = {
  nome: "nome",
  email: "email",
  senha: "senha",
  razao_social: "razaoSocial",
  cnpj: "cnpj",
  cidade: "cidade",
  uf: "uf",
};

/** A cidade e a UF como o `/register` e o `/register/google` recebem (backend #184). */
function localDaConta(dados: Pick<DadosCadastro, "cidade" | "uf">) {
  return { cidade: dados.cidade.trim(), uf: dados.uf.trim().toUpperCase() };
}

/**
 * Os dois 422 do CNPJ na Receita (backend #119) chegam no mesmo formato da recusa de formato, com
 * `loc` no `cnpj`: só a `msg` os separa. O texto é o contrato, como o dos 409.
 */
function recusaDaReceita(erro: ErroBackend): "cnpj_nao_encontrado" | "cnpj_inativo" | null {
  const mensagem = erro.mensagens?.cnpj ?? "";
  if (mensagem.startsWith("CNPJ não encontrado na Receita")) return "cnpj_nao_encontrado";
  if (mensagem.startsWith("CNPJ não está ativo na Receita")) return "cnpj_inativo";
  return null;
}

/**
 * Cria empresa e usuário numa chamada só (`POST /register`) e já entra com a
 * mesma senha.
 */
export async function cadastrar(dados: DadosCadastro): Promise<ResultadoCadastro> {
  try {
    await chamarBackend<UsuarioAPI>("/register", {
      method: "POST",
      corpo: {
        nome: dados.nome,
        email: dados.email,
        senha: dados.senha,
        razao_social: dados.razaoSocial,
        cnpj: dados.cnpj,
        ...localDaConta(dados),
      },
      publica: true,
    });
  } catch (erro) {
    if (!(erro instanceof ErroBackend)) return { ok: false, erro: "falha" };
    if (erro.status === 429) return { ok: false, erro: "muitas_tentativas" };
    if (erro.status === 422) {
      const receita = recusaDaReceita(erro);
      if (receita) return { ok: false, erro: receita };
    }
    if (erro.status === 422 && erro.campos.length > 0) {
      const campos = erro.campos.map((campo) => CAMPO_DO_FORMULARIO[campo]).filter(Boolean);
      if (campos.length > 0) return { ok: false, erro: "invalido", campos };
    }
    // As duas mensagens de 409 são o contrato: "E-mail já cadastrado." e "CNPJ
    // já cadastrado.". Uma terceira, "E-mail ou CNPJ já cadastrado.", só sai
    // de dois cadastros simultâneos — tentar de novo traz a exata.
    if (erro.status === 409 && erro.detalhe.startsWith("E-mail já")) {
      return { ok: false, erro: "email_cadastrado" };
    }
    if (erro.status === 409 && erro.detalhe.startsWith("CNPJ já")) {
      return { ok: false, erro: "cnpj_cadastrado" };
    }
    return { ok: false, erro: "falha" };
  }
  const sessao = await entrar(dados.email, dados.senha, true);
  return { ok: true, entrou: sessao.ok };
}

/**
 * O CNPJ na Receita (backend #119). `nao_verificado` é "não deu para saber" (consulta desligada,
 * BrasilAPI fora, CNPJ já cadastrado) e nunca bloqueia.
 */
export type SituacaoCnpj = "ativa" | "inativa" | "nao_encontrado" | "nao_verificado";

const SITUACOES_CNPJ: readonly SituacaoCnpj[] = ["ativa", "inativa", "nao_encontrado", "nao_verificado"];

/**
 * O fim do cadastro de quem voltou do Google sem conta (`POST /register/google`,
 * backend #73): o `id_token` sai do cookie httpOnly que o callback do Google
 * gravou, e o e-mail é o da conta Google. O backend já trata isso como login,
 * mas a sessão do NextAuth abre pelo provider `google-cadastro`, com o mesmo
 * `id_token`.
 */
export async function cadastrarComGoogle(
  dados: Pick<DadosCadastro, "nome" | "razaoSocial" | "cnpj" | "cidade" | "uf">,
  /** O e-mail do Google que esta aba mostrou: outra aba pode ter trocado o cookie por outra identidade. */
  emailEsperado: string,
): Promise<ResultadoCadastro> {
  const pote = await cookies();
  const idToken = pote.get(COOKIE_CADASTRO_GOOGLE)?.value;
  if (!idToken) return { ok: false, erro: "google_expirado" };
  const identidade = identidadeDoIdToken(idToken);
  if (!identidade || identidade.email.trim().toLowerCase() !== emailEsperado.trim().toLowerCase()) {
    return { ok: false, erro: "google_expirado" };
  }
  try {
    await chamarBackend<UsuarioAPI>("/register/google", {
      method: "POST",
      corpo: {
        id_token: idToken,
        razao_social: dados.razaoSocial,
        cnpj: dados.cnpj,
        ...localDaConta(dados),
        // sem nome, o backend usa o da conta Google; vazio ele recusa
        ...(dados.nome && { nome: dados.nome }),
      },
      publica: true,
    });
  } catch (erro) {
    if (!(erro instanceof ErroBackend)) return { ok: false, erro: "falha" };
    if (erro.status === 401) {
      pote.delete(COOKIE_CADASTRO_GOOGLE);
      return { ok: false, erro: "google_expirado" };
    }
    if (erro.status === 429) return { ok: false, erro: "muitas_tentativas" };
    if (erro.status === 503) return { ok: false, erro: "google_indisponivel" };
    if (erro.status === 422) {
      const receita = recusaDaReceita(erro);
      if (receita) return { ok: false, erro: receita };
      const campos = erro.campos.map((campo) => CAMPO_DO_FORMULARIO[campo]).filter(Boolean);
      if (campos.length > 0) return { ok: false, erro: "invalido", campos };
    }
    if (erro.status === 409 && erro.detalhe.startsWith("E-mail já")) return { ok: false, erro: "email_cadastrado" };
    if (erro.status === 409 && erro.detalhe.startsWith("CNPJ já")) return { ok: false, erro: "cnpj_cadastrado" };
    if (erro.status === 409 && erro.detalhe.includes("Já existe uma conta no Ledgr para esta conta Google.")) {
      return { ok: false, erro: "google_ja_cadastrado" };
    }
    return { ok: false, erro: "falha" };
  }
  // lida antes do signIn, que apaga o que ficou da ida ao Google (events.signIn do auth.ts)
  const naoManter = pote.get(COOKIE_NAO_MANTER_GOOGLE);
  try {
    await signIn("google-cadastro", { redirect: false });
  } catch {
    return { ok: true, entrou: false };
  }
  if (naoManter) await tornarCookieDeSessao();
  return { ok: true, entrou: true };
}

export type ResultadoVerificacao =
  | {
      ok: true;
      emailDisponivel: boolean;
      cnpjDisponivel: boolean;
      /** `nao_verificado` também quando o backend ainda não manda o campo (antes do #119). */
      cnpjSituacao: SituacaoCnpj;
      /** A razão social que a Receita devolveu; null sem ela. */
      razaoSocialReceita: string | null;
      /** A cidade e a UF da Receita (backend #184), para pré-preencher; null sem elas ou com a UF fora das 27. */
      cidadeReceita: string | null;
      ufReceita: string | null;
    }
  /** O backend recusou o formato, com as mesmas regras do `POST /register`. */
  | { ok: false; erro: "invalido"; campos: CampoCadastroAPI[] }
  /** Sem resposta que sirva (limite por minuto, backend sem a rota, fora do ar): o cadastro segue. */
  | { ok: false; erro: "indisponivel" };

/**
 * Confere se o e-mail e o CNPJ ainda estão livres antes do fim do cadastro
 * (`POST /register/verificar`, backend #80). A rota recebe os dois juntos, por
 * isso a tela chama ao sair do passo da empresa. Não cria nada: o `/register`
 * confere tudo de novo no fim, e o 409 dele continua cobrindo quem cadastrar o
 * mesmo e-mail no meio do caminho.
 */
export async function verificarCadastro(
  dados: Pick<DadosCadastro, "email" | "cnpj">,
): Promise<ResultadoVerificacao> {
  try {
    const resposta = await chamarBackend<{
      email_disponivel: boolean;
      cnpj_disponivel: boolean;
      cnpj_situacao?: unknown;
      razao_social?: unknown;
      cidade?: unknown;
      uf?: unknown;
    }>("/register/verificar", { method: "POST", corpo: { email: dados.email, cnpj: dados.cnpj }, publica: true });
    const situacao = SITUACOES_CNPJ.find((valor) => valor === resposta.cnpj_situacao) ?? "nao_verificado";
    const razaoSocial = typeof resposta.razao_social === "string" ? resposta.razao_social.trim() : "";
    return {
      ok: true,
      emailDisponivel: resposta.email_disponivel,
      cnpjDisponivel: resposta.cnpj_disponivel,
      cnpjSituacao: situacao,
      razaoSocialReceita: razaoSocial || null,
      cidadeReceita: (typeof resposta.cidade === "string" && resposta.cidade.trim()) || null,
      ufReceita: typeof resposta.uf === "string" && ehUf(resposta.uf) ? resposta.uf : null,
    };
  } catch (erro) {
    if (erro instanceof ErroBackend && erro.status === 422) {
      const campos = erro.campos.map((campo) => CAMPO_DO_FORMULARIO[campo]).filter(Boolean);
      if (campos.length > 0) return { ok: false, erro: "invalido", campos };
    }
    return { ok: false, erro: "indisponivel" };
  }
}

export type ResultadoRecuperacao =
  | { ok: true }
  | { ok: false; erro: "indisponivel" | "muitas_tentativas" | "falha" };

/**
 * "Esqueci a senha" (`POST /senha/recuperar`, #66). O backend responde igual
 * para e-mail com e sem conta, de propósito: a tela também não distingue. O
 * 503 é o envio de e-mail desligado no servidor, igual para qualquer e-mail.
 */
export async function pedirRecuperacaoSenha(email: string): Promise<ResultadoRecuperacao> {
  try {
    await chamarBackend("/senha/recuperar", {
      method: "POST",
      corpo: { email: email.trim().toLowerCase() },
      publica: true,
    });
  } catch (erro) {
    if (erro instanceof ErroBackend && erro.status === 503) return { ok: false, erro: "indisponivel" };
    if (erro instanceof ErroBackend && erro.status === 429) return { ok: false, erro: "muitas_tentativas" };
    return { ok: false, erro: "falha" };
  }
  return { ok: true };
}

export type ResultadoRedefinicao =
  | { ok: true }
  | { ok: false; erro: "link_invalido" | "senha_invalida" | "muitas_tentativas" | "falha" };

/**
 * A senha nova a partir do link do e-mail (`POST /senha/redefinir`, #66). Não
 * abre sessão: quem redefiniu entra pelo login, com a senha que acabou de criar.
 * O 400 junta link expirado, já usado e inexistente — o backend não diz qual.
 */
export async function redefinirSenha(token: string, senhaNova: string): Promise<ResultadoRedefinicao> {
  try {
    await chamarBackend("/senha/redefinir", {
      method: "POST",
      corpo: { token, senha_nova: senhaNova },
      publica: true,
    });
  } catch (erro) {
    if (!(erro instanceof ErroBackend)) return { ok: false, erro: "falha" };
    if (erro.status === 422 && erro.campos.includes("senha_nova")) return { ok: false, erro: "senha_invalida" };
    if (erro.status === 400 || erro.status === 422) return { ok: false, erro: "link_invalido" };
    if (erro.status === 429) return { ok: false, erro: "muitas_tentativas" };
    return { ok: false, erro: "falha" };
  }
  return { ok: true };
}

export type ResultadoConsultaConvite =
  | { ok: true; convite: ConsultaConvite }
  | { ok: false; erro: "convite_invalido" | "muitas_tentativas" | "falha" };

/**
 * Quem está convidando e para onde (`POST /convites/consultar`, backend #69), sem
 * login e sem gastar o convite. O token vai no corpo, nunca no endereço. O 400 junta
 * convite inexistente, vencido, usado e cancelado: o backend não diz qual.
 */
export async function consultarConvite(token: string): Promise<ResultadoConsultaConvite> {
  try {
    const convite = await chamarBackend<ConsultaConviteAPI>("/convites/consultar", {
      method: "POST",
      corpo: { token },
      publica: true,
    });
    return { ok: true, convite: adaptarConsultaConvite(convite) };
  } catch (erro) {
    if (!(erro instanceof ErroBackend)) return { ok: false, erro: "falha" };
    if (erro.status === 400 || erro.status === 422) return { ok: false, erro: "convite_invalido" };
    if (erro.status === 429) return { ok: false, erro: "muitas_tentativas" };
    return { ok: false, erro: "falha" };
  }
}

export type ResultadoAceite =
  /** `entrou: false` é conta criada com a sessão que não abriu: falta só entrar. */
  | { ok: true; entrou: boolean }
  | {
      ok: false;
      erro: "convite_invalido" | "email_cadastrado" | "senha_invalida" | "nome_invalido" | "conta_inativa" | "muitas_tentativas" | "falha";
    };

/**
 * Cria a conta pelo convite (`POST /convites/aceitar`), na empresa de quem convidou e
 * com o e-mail do convite, e já entra com a senha nova, como o cadastro faz. O e-mail
 * vem da consulta: o backend não aceita outro. O token é só o do link do e-mail que a pessoa
 * abriu, nunca o cookie de uma ida ao Google, que pode ser de outra pessoa do navegador (#592).
 */
export async function aceitarConvite(token: string, email: string, nome: string, senha: string): Promise<ResultadoAceite> {
  if (!token) return { ok: false, erro: "convite_invalido" };
  let usuario: UsuarioAPI;
  try {
    usuario = await chamarBackend<UsuarioAPI>("/convites/aceitar", {
      method: "POST",
      corpo: { token, nome, senha },
      publica: true,
    });
  } catch (erro) {
    if (!(erro instanceof ErroBackend)) return { ok: false, erro: "falha" };
    if (erro.status === 400) return { ok: false, erro: "convite_invalido" };
    if (erro.status === 409) return { ok: false, erro: "email_cadastrado" };
    if (erro.status === 422 && erro.campos.includes("senha")) return { ok: false, erro: "senha_invalida" };
    if (erro.status === 422 && erro.campos.includes("nome")) return { ok: false, erro: "nome_invalido" };
    if (erro.status === 422) return { ok: false, erro: "convite_invalido" };
    if (ehContaInativa(erro)) return { ok: false, erro: "conta_inativa" };
    if (erro.status === 429) return { ok: false, erro: "muitas_tentativas" };
    return { ok: false, erro: "falha" };
  }
  // o e-mail da conta é o do convite, que o backend devolve; o do navegador só mostra na tela
  return { ok: true, entrou: (await entrar(usuario.email || email, senha, true)).ok };
}

/**
 * "Aceitar com Google": guarda o token do convite num cookie httpOnly e leva ao Google;
 * na volta, o `aoVoltarDoGoogle` aceita o convite. Só com o token do link: um convite que sobrou
 * no cookie nunca vai ao Google de novo (#592). Como o `entrarComGoogle`, só volta daqui quando
 * não há como ir.
 */
export async function aceitarConviteComGoogle(token: string): Promise<false> {
  if (!process.env.AUTH_GOOGLE_ID || !token) return false;
  // a escolha de um login pelo Google que não terminou não é desta pessoa
  (await cookies()).delete(COOKIE_NAO_MANTER_GOOGLE);
  (await cookies()).set(COOKIE_CONVITE_GOOGLE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: VALIDADE_ID_TOKEN_SEGUNDOS,
  });
  await signIn("google", { redirectTo: "/visao-geral" });
  return false;
}

/** "Sair e continuar" na página do convite: encerra a sessão de outra conta sem sair da página. */
export async function sairParaAceitarConvite(): Promise<void> {
  await signOut({ redirect: false });
}

export async function sair(): Promise<void> {
  // o id_token do cadastro pelo Google e o convite pela metade não ficam para quem usar o navegador depois
  await esquecerGoogleIncompleto();
  // encerra a sessão também no backend (`POST /logout`, backend #200): o token deixa de valer em todos os
  // aparelhos da pessoa. A conta de demonstração é de todo mundo: sair dela não derruba os outros visitantes.
  // Se a chamada falhar (backend antigo, fora do ar, sessão já vencida), o cookie sai do mesmo jeito.
  const email = await emailDaSessao().catch(() => null);
  if (email && !ehContaDeDemonstracao(email)) {
    // prazo curto: com o backend pendurado, o botão Sair não fica 30 s parado
    await chamarBackend("/logout", { method: "POST", signal: AbortSignal.timeout(5_000) }).catch(() => {});
  }
  await signOut({ redirectTo: "/login" });
}

/** O que o app guarda da conta logada, lido uma vez por carregamento do layout. */
export type ContaDaSessao = {
  /** A razão social, para o cabeçalho e o menu. Vazia quando o backend não respondeu. */
  empresa: string;
  /** O nome de quem está logado; vazio quando o backend não respondeu. */
  nome?: string;
  /** Falso na conta que só entra pelo Google: para ela, `POST /me/senha` responde 409. */
  temSenha: boolean;
  /**
   * As empresas do escritório, para o seletor e para conferir a empresa da URL (backend #133), na ordem do
   * backend (razão social). Vazia quando o `GET /me` não manda o campo (backend anterior) ou falhou.
   */
  empresas: EmpresaDaConta[];
  /** admin, gestor ou analista (backend #133). Sem `papel`, lê o `administrador` antigo; sem nenhum, admin, como na conta única. */
  papel: Papel;
  /** O que a pessoa dispensou no primeiro uso; null quando o `GET /me` ainda não manda o campo. */
  preferencias: Preferencias | null;
  /** O plano e o teste de 14 dias; null quando o `GET /me` ainda não manda `situacao`: nada bloqueia. */
  assinatura: Assinatura | null;
  /** `cobranca_habilitada` do `GET /me` (backend #202). Falso (ou sem o campo): `assinatura` é null e as telas escondem planos e assinatura. */
  cobrancaHabilitada: boolean;
  mcpLiberado?: boolean;
  acessoPorEmpresa?: boolean;
  acessoRestrito?: boolean;
  /** Quanto do plano a conta já usa (empresas e pessoas); null quando o `GET /me` ainda não manda `limites`: nada é mostrado. */
  limites: LimitesDaConta | null;
  /** A conta guarda o original de cada extrato (backend #139, plano avançado); false com a flag desligada ou sem o campo. */
  guardaArquivoOriginal?: boolean;
  /** `integracao_sistema_habilitada` do `GET /me` (backend #253); false com a flag desligada, sem o campo ou na conta demo. */
  integracaoSistemaHabilitada?: boolean;
  /** `conta_inativa` do `GET /me` (backend #214): o operador inativou a conta e as escritas são recusadas; false sem o campo. */
  contaInativa?: boolean;
  /** Só na conta de demonstração. */
  demonstracao?: true;
  /** Só quando o `GET /me` falhou: `empresas` vazia então não quer dizer "backend anterior", e ninguém deve adivinhar a empresa. */
  indisponivel?: true;
};

type PreferenciasAPI = { tutoriais_dispensados?: unknown; roteiro_dispensado?: unknown };

function adaptarPreferencias(bruto: PreferenciasAPI | null | undefined): Preferencias | null {
  if (!bruto || typeof bruto !== "object") return null;
  const telas = Array.isArray(bruto.tutoriais_dispensados) ? bruto.tutoriais_dispensados.filter(ehTela) : [];
  return { tutoriaisDispensados: telas, roteiroDispensado: bruto.roteiro_dispensado === true };
}

/** As empresas do `GET /me`; o item sem `id` de texto não serve para a URL e é ignorado. */
function adaptarEmpresas(
  bruto:
    | {
        id?: unknown;
        razao_social?: unknown;
        nome_exibicao?: unknown;
        cnpj?: unknown;
        integracao_sistema_configurada?: unknown;
        acesso_expira_em?: unknown;
      }[]
    | undefined,
  demonstracao = false,
): EmpresaDaConta[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.flatMap((empresa) =>
    typeof empresa?.id === "string" && empresa.id
      ? [
          {
            id: empresa.id,
            ...(typeof empresa.acesso_expira_em === "string" && { acessoExpiraEm: empresa.acesso_expira_em }),
            razaoSocial: typeof empresa.razao_social === "string" ? empresa.razao_social.trim() : "",
            nome: nomeDaEmpresa(empresa.razao_social, empresa.nome_exibicao).nome,
            cnpj: typeof empresa.cnpj === "string" ? empresa.cnpj : "",
            ...("integracao_sistema_configurada" in empresa && {
              integracaoSistemaConfigurada: !demonstracao && integracaoSistemaConfigurada(empresa),
            }),
          },
        ]
      : [],
  );
}

/**
 * A conta logada, de `GET /me` (backend #81), que o `/login` não cobre: ele devolve só
 * o usuário. O papel vem em `papel` (backend #133); o `administrador` é obsoleto. Limite de 60 chamadas por
 * minuto por usuário, por isso só o layout chama.
 *
 * Se a rota falhar, a empresa fica vazia e as telas a escondem, melhor que mostrar o
 * nome de outra; a troca de senha fica à mostra, e o backend diz o motivo se recusar.
 * O 401 não é falha: a sessão acabou no backend (Sair em outro aparelho, senha ou e-mail trocados,
 * pessoa removida) com o cookie ainda válido aqui, e vai ao login, que volta à tela pedida (`aoExpirar`: o
 * login de quem monta a própria volta, a autorização de conexão).
 */
export async function contaDaSessao(aoExpirar?: string): Promise<ContaDaSessao> {
  try {
    const eu = await chamarBackend<
      UsuarioAPI & {
        razao_social: string;
        metodos_login: string[];
        papel?: unknown;
        empresas?: {
          id?: unknown;
          razao_social?: unknown;
          nome_exibicao?: unknown;
          cnpj?: unknown;
          integracao_sistema_configurada?: unknown;
          acesso_expira_em?: unknown;
        }[];
        administrador?: boolean;
        preferencias?: PreferenciasAPI;
        situacao?: unknown;
        plano?: unknown;
        teste_termina_em?: unknown;
        cobranca_habilitada?: unknown;
        mcp_liberado?: unknown;
        acesso_por_empresa_habilitado?: boolean;
        acesso_restrito?: boolean;
        limites?: unknown;
        guarda_arquivo_original?: unknown;
        integracao_sistema_habilitada?: unknown;
        conta_inativa?: unknown;
      }
    >("/me");
    const cobrancaHabilitada = cobrancaLigada(eu);
    const papel = lerPapel(eu);
    const acessoRestrito = eu.acesso_por_empresa_habilitado === true && eu.acesso_restrito === true && papel === "analista";
    const limites = adaptarLimites(eu.limites);
    // na conta de demonstração a integração com sistema nunca aparece nem chama o backend; vale o e-mail do
    // `GET /me` ou o do token, o que houver
    const doToken = process.env.LEDGR_CONTA_TESTE_EMAIL ? await emailDaSessao().catch(() => null) : null;
    const demonstracao = [eu.email, doToken].some((email) => !!email && ehContaDeDemonstracao(email));
    return {
      empresa: eu.razao_social?.trim() ?? "",
      nome: eu.nome?.trim() ?? "",
      temSenha: eu.metodos_login?.includes("senha") ?? true,
      papel,
      empresas: adaptarEmpresas(eu.empresas, demonstracao),
      preferencias: adaptarPreferencias(eu.preferencias),
      // com a cobrança desligada, a situação (sem_plano, teste_encerrado…) não vale nada na tela
      assinatura: cobrancaHabilitada ? adaptarAssinatura(eu) : null,
      cobrancaHabilitada,
      mcpLiberado: eu.mcp_liberado !== false,
      ...(eu.acesso_por_empresa_habilitado === true && {
        acessoPorEmpresa: true,
        acessoRestrito,
      }),
      // A franquia soma todas as empresas do escritório, inclusive as que o analista não vê.
      limites: acessoRestrito && limites ? { ...limites, empresas: null } : limites,
      guardaArquivoOriginal: eu.guarda_arquivo_original === true,
      integracaoSistemaHabilitada: !demonstracao && integracaoSistemaLigada(eu),
      contaInativa: eu.conta_inativa === true,
      ...(demonstracao && { demonstracao: true }),
    };
  } catch (erro) {
    // Server Action é endpoint público: só o próprio login, nunca um endereço vindo de fora
    if (erro instanceof ErroBackend && erro.status === 401) {
      if (typeof aoExpirar === "string" && /^\/login\?/.test(aoExpirar)) redirect(aoExpirar);
      return redirecionarNoApp("/login");
    }
    // o papel menor (D2): as telas escondem o que o analista não faz, e as ações respondem 503 (recusaPorPapel)
    return { empresa: "", temSenha: true, papel: "analista", empresas: [], preferencias: null, assinatura: null, cobrancaHabilitada: false, limites: null, integracaoSistemaHabilitada: false, indisponivel: true };
  }
}

/**
 * Guarda as preferências do primeiro uso na conta (`PATCH /me/preferencias`). Falso quando o
 * backend ainda não tem a rota ou não respondeu: o navegador já guardou, a tela não avisa nada.
 */
export async function salvarPreferencias(preferencias: Preferencias): Promise<boolean> {
  // pela naConta: na conta de demonstração, um visitante não esconde o tutorial dos outros
  try {
    const resposta = await naConta(() =>
      chamarBackend("/me/preferencias", {
        method: "PATCH",
        corpo: {
          tutoriais_dispensados: preferencias.tutoriaisDispensados.filter(ehTela),
          roteiro_dispensado: preferencias.roteiroDispensado,
        },
      }),
    );
    return resposta.ok;
  } catch {
    return false;
  }
}

export type ResultadoConta = { ok: true } | { ok: false; erro: string };

const FALHA_CONTA = "Não foi possível salvar agora. Tente de novo em instantes.";

/**
 * Trocar senha, trocar e-mail e excluir a conta: as rotas `/me/*` das issues
 * #66 e #68 do backend. O 404 é a rota que ainda não subiu.
 */
function mensagemDaConta(erro: unknown): string {
  if (!(erro instanceof ErroBackend)) return FALHA_CONTA;
  if (erro.status === 404 || erro.status === 405) {
    return "Ainda não disponível: o servidor do Ledgr ainda não tem esta função.";
  }
  // "Senha atual incorreta." (400) e "E-mail já cadastrado." ou conta do Google
  // (409): o texto do backend é o contrato da #66, feito para a tela.
  if (erro.status === 400 || erro.status === 409) return erro.detalhe;
  if (erro.status === 422 && erro.campos.includes("email_novo")) return "Confira o novo e-mail.";
  if (erro.status === 422 && erro.campos.includes("senha_nova")) {
    return "A senha nova precisa ter de 8 a 72 caracteres.";
  }
  // sem campo é a regra da rota, com texto para a tela ("O e-mail novo é igual ao atual.", #149)
  if (erro.status === 422 && erro.campos.length === 0 && erro.detalhe) return erro.detalhe;
  // o limite por hora da troca de e-mail (#149) explica o próprio prazo; o por minuto é o genérico
  if (erro.status === 429 && (erro.segundosParaTentar ?? 0) > 60) return erro.detalhe;
  if (erro.status === 429) return "Muitas tentativas. Espere um minuto e tente de novo.";
  if (erro.status === 503) return "Indisponível no momento. Tente de novo mais tarde.";
  return FALHA_CONTA;
}

/**
 * A chamada à conta de quem está logado. A conta de demonstração é de todo
 * mundo que clica em "Entrar com Google": trocar a senha dela ou apagá-la
 * tiraria a demonstração do ar, então a recusa é aqui, não só na tela.
 */
async function naConta(
  chamada: () => Promise<unknown>,
): Promise<{ ok: true; email: string } | { ok: false; erro: string }> {
  const email = await emailDaSessao();
  if (!email) return redirecionarNoApp("/login");
  if (ehContaDeDemonstracao(email)) return { ok: false, erro: RECUSA_DEMONSTRACAO };
  try {
    await chamada();
    return { ok: true, email };
  } catch (erro) {
    // aqui 401 é sessão que acabou: senha atual errada volta 400 (#66)
    if (erro instanceof ErroBackend && erro.status === 401) return redirecionarNoApp("/login");
    return { ok: false, erro: mensagemDaConta(erro) };
  }
}

// Depois de trocar, a sessão é refeita com o que a pessoa acabou de digitar
// (#66): o token leva o e-mail, e quando a #75 revogar os tokens antigos, o
// atual deixaria de valer. ponytail: refeita sem "manter sessão", porque o
// servidor não sabe o que a pessoa escolheu no login; errar para o lado que
// termina com o navegador é o que não deixa sessão aberta sem ela querer.

/** Sem a sessão nova, sai: a troca já valeu no backend, e o login de novo é o caminho seguro. */
async function refazerSessao(email: string, senha: string): Promise<void> {
  if (!(await entrar(email, senha, false)).ok) await signOut({ redirectTo: "/login" });
}

export async function trocarSenha(senhaAtual: string, senhaNova: string): Promise<ResultadoConta> {
  const conta = await naConta(() =>
    chamarBackend("/me/senha", {
      method: "POST",
      corpo: { senha_atual: senhaAtual, senha_nova: senhaNova },
    }),
  );
  if (!conta.ok) return conta;
  await refazerSessao(conta.email, senhaNova);
  return { ok: true };
}

/**
 * Pede a troca do e-mail (`POST /me/email`, backend #149). O backend responde 202 e manda um link
 * ao e-mail novo; o da conta só muda quando a pessoa abre o link (`/confirmar-email`), então a
 * sessão de agora continua como está.
 */
export async function trocarEmail(emailNovo: string, senhaAtual: string): Promise<ResultadoConta> {
  const conta = await naConta(() =>
    chamarBackend("/me/email", {
      method: "POST",
      corpo: { email_novo: emailNovo.trim().toLowerCase(), senha_atual: senhaAtual },
    }),
  );
  return conta.ok ? { ok: true } : conta;
}

export type ResultadoConfirmacaoEmail =
  | { ok: true; email: string }
  | { ok: false; erro: "link_invalido" | "email_em_uso" | "muitas_tentativas" | "falha" };

/**
 * O link do e-mail novo (`POST /me/email/confirmar`, backend #149), sem sessão: pode abrir noutro
 * navegador. Na confirmação o backend encerra todas as sessões da pessoa; a que estiver neste
 * navegador recebe 401 na próxima chamada e vai ao login, como qualquer sessão vencida.
 */
export async function confirmarEmail(token: string): Promise<ResultadoConfirmacaoEmail> {
  try {
    const { email } = await chamarBackend<{ email: string }>("/me/email/confirmar", {
      method: "POST",
      corpo: { token },
      publica: true,
    });
    return { ok: true, email };
  } catch (erro) {
    if (!(erro instanceof ErroBackend)) return { ok: false, erro: "falha" };
    if (erro.status === 400 || erro.status === 422) return { ok: false, erro: "link_invalido" };
    if (erro.status === 409) return { ok: false, erro: "email_em_uso" };
    if (erro.status === 429) return { ok: false, erro: "muitas_tentativas" };
    return { ok: false, erro: "falha" };
  }
}

/**
 * Desativa a conta de quem está logado (`DELETE /me`, backend #68): tira o acesso, libera o e-mail
 * e encerra as sessões. Os dados da empresa ficam; a exclusão deles é a pedido, por e-mail. Pede a
 * senha: com um token roubado, sem ela, dava para tirar a pessoa da conta. A conta só do Google não
 * tem senha (null): o backend confere o login recente e, se for antigo, responde 409 com o texto
 * que pede para entrar de novo pelo Google. O administrador com outras pessoas na equipe também
 * recebe 409, pedindo para transferir antes o papel de admin (backend #143).
 */
export async function desativarConta(senhaAtual: string | null): Promise<ResultadoConta> {
  const conta = await naConta(() =>
    chamarBackend("/me", { method: "DELETE", ...(senhaAtual === null ? {} : { corpo: { senha_atual: senhaAtual } }) }),
  );
  if (!conta.ok) return conta;
  await signOut({ redirectTo: "/" });
  return { ok: true };
}
