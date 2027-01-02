"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FocusEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  cadastrar,
  cadastrarComGoogle,
  entrarComGoogle,
  verificarCadastro,
  type CampoCadastroAPI,
  type ResultadoCadastro,
  type ResultadoVerificacao,
} from "../acoes";
import { MENSAGEM_GOOGLE, ehIdaAoGoogle, googleLigado } from "@/lib/google";
import { CampoLista, CampoTexto } from "../_compartilhado/campo-texto";
import { MascoteNoCartao } from "../_compartilhado/mascote-no-cartao";
import { MensagemErro } from "../_compartilhado/mensagem-erro";
import { MolduraAuth } from "../_compartilhado/moldura-auth";
import { TituloDigitado } from "../_compartilhado/titulo-digitado";
import { EMAIL_VALIDO, MENSAGEM_EMAIL_INCOMPLETO } from "../_compartilhado/validacao";
import { PASSOS, PASSOS_GOOGLE, SENHA_MINIMA, type CampoCadastro } from "./passos";
import { CriandoConta, type FaseCriacao } from "./criando-conta";

// mesma pausa do login: dá tempo de ler "Criando sua conta…" antes de trocar de tela
const ATRASO_CONCLUSAO_MS = 700;
// quanto dura o joinha do mascote ao passar de etapa; não segura a troca
const JOINHA_MS = 1400;

type Valores = Record<string, string>;
type Erros = Record<string, string | undefined>;

// o backend confere e-mail e CNPJ contra as contas que já existem: o erro volta ao passo do campo
const JA_CADASTRADO = {
  email_cadastrado: { campo: "email", mensagem: "Já existe conta com este e-mail. Entre pela tela de login." },
  cnpj_cadastrado: { campo: "cnpj", mensagem: "Esta empresa já tem cadastro no Ledgr." },
} as const;

// a Receita não conhece o CNPJ ou ele não está ativo (backend #119): o mesmo texto do 422 do /register
const RECUSA_RECEITA = {
  cnpj_nao_encontrado: "CNPJ não encontrado na Receita Federal.",
  cnpj_inativo: "CNPJ não está ativo na Receita Federal.",
} as const;

/** Para comparar a razão social digitada com a da Receita sem contar caixa, acento, pontuação e espaços. */
function normalizarRazao(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

// o backend recusou o formato de um campo que passou na checagem da tela (o e-mail ele confere com mais
// rigor; a senha, até 72 caracteres, só ele limita)
const INVALIDO: Record<CampoCadastroAPI, string> = {
  nome: "Confira o nome.",
  email: "Confira o e-mail: o formato não foi aceito.",
  senha: "Senha longa demais. Use no máximo 72 caracteres.",
  razaoSocial: "Confira a razão social.",
  cnpj: "Os dígitos do CNPJ não conferem. Confira o número.",
  cidade: "A cidade deve ter de 2 a 80 caracteres.",
  uf: "Escolha um estado da lista.",
};

/** O aviso de quando a Receita preencheu o que estava vazio (backend #184). */
function avisoDaReceita(preenchidos: Valores): string {
  if (preenchidos.cidade && preenchidos.uf) return "Preenchemos a cidade e o estado pelo CNPJ. Confira e continue.";
  return preenchidos.cidade ? "Preenchemos a cidade pelo CNPJ. Confira e continue." : "Preenchemos o estado pelo CNPJ. Confira e continue.";
}

// sem campo a apontar: não é erro de quem digitou
const ERRO_GERAL = {
  muitas_tentativas: "Muitos cadastros seguidos agora. Espere um minuto e tente de novo.",
  falha: "Não foi possível concluir o cadastro. Tente de novo em instantes.",
  google_expirado: "A confirmação do Google venceu. Entre com o Google de novo para concluir.",
  google_ja_cadastrado: "Já existe uma conta no Ledgr para esta conta Google. Entre pelo login.",
  google_indisponivel: "O cadastro pelo Google está indisponível agora. Tente de novo em instantes.",
  // a action nem chegou ao servidor (rede, ou deploy novo, que só recarregar resolve): recarregar apaga o preenchido
  sem_resposta: "Não foi possível concluir o cadastro. Tente de novo em instantes. Se não der, recarregue a página e preencha de novo.",
};

function validarCampo(campo: CampoCadastro, valor: string): string | undefined {
  const limpo = valor.trim();
  if (!limpo) return campo.mensagemVazio;
  if (campo.tipo === "email" && !EMAIL_VALIDO.test(limpo)) return MENSAGEM_EMAIL_INCOMPLETO;
  if (campo.tipo === "password" && valor.length < SENHA_MINIMA) {
    return `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`;
  }
  return campo.validar?.(limpo);
}

type PropsCadastro = {
  /** Quem voltou do Google sem conta (`/cadastro/google`): o e-mail e o nome vêm da conta Google. */
  google?: { email: string; nome: string };
};

export function FormularioCadastro({ google }: PropsCadastro) {
  const router = useRouter();
  const passos = google ? PASSOS_GOOGLE : PASSOS;
  const [indicePasso, setIndicePasso] = useState(0);
  const [valores, setValores] = useState<Valores>(() => (google ? { nome: google.nome, email: google.email } : ({} as Valores)));
  const valoresAtuais = useRef(valores);
  // o id_token do Google venceu: o erro geral oferece passar pelo Google de novo
  const [googleVenceu, setGoogleVenceu] = useState(false);
  const [erros, setErros] = useState<Erros>({});
  // contador por campo: cada erro novo alterna data-tremor entre "a" e "b" para o CSS repetir o tremor
  const [tremor, setTremor] = useState<Record<string, number>>({});
  const [concluindo, setConcluindo] = useState(false);
  // e-mail e CNPJ sendo conferidos ao sair do passo da empresa
  const [verificando, setVerificando] = useState(false);
  const [fase, setFase] = useState<FaseCriacao>("criando");
  const botaoEnviar = useRef<HTMLButtonElement>(null);
  const [erroGeral, setErroGeral] = useState<string>();
  const campos = useRef<Record<string, HTMLInputElement | HTMLSelectElement | null>>({});
  // quando o backend recusa um campo de outro passo, o foco vai para o campo, e não para o título
  const campoAFocar = useRef<string | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const primeiraRenderizacao = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // a razão social que a Receita devolveu, oferecida (nunca trocada sozinha) quando difere da digitada
  const [sugestaoRazao, setSugestaoRazao] = useState<string | null>(null);
  const botaoSugestao = useRef<HTMLButtonElement>(null);
  // e-mail e CNPJ cuja conferência só parou para mostrar a sugestão: o próximo "Continuar" segue sem conferir de novo
  const sugestaoOferecida = useRef<string | null>(null);
  const chaveAtual = useRef("");
  // a cidade e o estado que a Receita preencheu: o passo para uma vez com este aviso
  const [avisoReceita, setAvisoReceita] = useState<string | null>(null);
  // o Google no primeiro passo: só com o login pelo Google ligado, e nunca no cadastro que já voltou de lá
  const [indoAoGoogle, setIndoAoGoogle] = useState(false);
  const [erroGoogle, setErroGoogle] = useState<string>();

  // Como no login, Voltar pode restaurar a página exatamente como estava ao sair para o Google.
  useEffect(() => {
    function aoVoltar(evento: PageTransitionEvent) {
      if (evento.persisted) setIndoAoGoogle(false);
    }
    window.addEventListener("pageshow", aoVoltar);
    return () => window.removeEventListener("pageshow", aoVoltar);
  }, []);

  // o que o mascote precisa saber: onde a pessoa está, se a senha está à mostra e se acabou de passar de etapa
  const [campoEmUso, setCampoEmUso] = useState<string | null>(null);
  const [senhaAMostra, setSenhaAMostra] = useState(false);
  const [passou, setPassou] = useState(false);
  const timerJoinha = useRef<ReturnType<typeof setTimeout> | null>(null);

  const passo = passos[indicePasso];
  const ultimoPasso = indicePasso === passos.length - 1;

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    if (timerJoinha.current) clearTimeout(timerJoinha.current);
  }, []);

  // ao trocar de passo o foco vai para o título novo, para o leitor de tela anunciar onde a pessoa está
  useEffect(() => {
    if (primeiraRenderizacao.current) {
      primeiraRenderizacao.current = false;
      return;
    }
    if (campoAFocar.current) {
      campos.current[campoAFocar.current]?.focus();
      campoAFocar.current = null;
      return;
    }
    titulo.current?.focus();
    // concluindo: o formulário some em "Criando sua conta" e volta se o cadastro falhar; o campo recusado
    // só existe de novo depois dessa volta
  }, [indicePasso, concluindo]);

  // o erro geral não aponta campo: com o formulário recriado, o foco volta ao botão
  useEffect(() => {
    if (erroGeral) botaoEnviar.current?.focus();
  }, [erroGeral]);

  // com a sugestão nova na tela, o foco vai para ela, e o leitor de tela a anuncia
  useEffect(() => {
    if (sugestaoRazao) botaoSugestao.current?.focus();
  }, [sugestaoRazao]);

  function alterar(id: string, valor: string) {
    const atualizados = { ...valoresAtuais.current, [id]: valor };
    valoresAtuais.current = atualizados;
    setValores(atualizados);
    if (id === "email" || id === "cnpj") {
      const email = (valoresAtuais.current.email ?? "").trim();
      const cnpj = valoresAtuais.current.cnpj ?? "";
      chaveAtual.current = `${email}|${cnpj}`;
    }
    // a sugestão vale para o CNPJ conferido e some quando a pessoa digita a mesma razão social
    if (sugestaoRazao && (id === "cnpj" || (id === "razaoSocial" && normalizarRazao(valor) === normalizarRazao(sugestaoRazao)))) {
      setSugestaoRazao(null);
    }
    if (erros[id]) setErros((atual) => ({ ...atual, [id]: undefined }));
  }

  function tremer(ids: string[]) {
    setTremor((atual) => {
      const proximo = { ...atual };
      for (const id of ids) proximo[id] = (atual[id] ?? 0) + 1;
      return proximo;
    });
  }

  // o campo de senha renasce escondido, e o navegador não avisa a saída de um campo que sumiu da tela
  function irPara(indice: number) {
    setCampoEmUso(null);
    setSenhaAMostra(false);
    setPassou(false);
    setIndicePasso(indice);
  }

  // recusa do backend: volta ao primeiro passo com campo recusado e mostra o erro nele
  function voltarAoCampo(novos: Erros) {
    const ids = Object.keys(novos);
    const destino = passos.findIndex((etapa) => etapa.campos.some((campo) => ids.includes(campo.id)));
    // no cadastro pelo Google o e-mail não está na tela: o aviso fica no erro geral
    if (destino === -1) {
      setErroGeral(Object.values(novos)[0]);
      return;
    }
    const primeiro = passos[destino].campos.find((campo) => ids.includes(campo.id))!;
    setErros(novos);
    tremer(ids);
    campoAFocar.current = primeiro.id;
    if (destino !== indicePasso) {
      irPara(destino);
      return;
    }
    // no mesmo passo: se o formulário ainda está na tela, o foco vai agora; se ele saiu em "Criando sua
    // conta", o efeito de `concluindo` foca quando o campo volta
    campos.current[primeiro.id]?.focus();
  }

  /**
   * Ao sair do passo da empresa, o primeiro em que o CNPJ existe, o backend diz se e-mail e CNPJ
   * estão livres (#78): quem já tem conta descobre aqui, antes de criar a conta. Sem
   * resposta, segue: o `/register` confere tudo de novo no fim.
   */
  async function livres(): Promise<boolean> {
    const email = (valoresAtuais.current.email ?? "").trim();
    const cnpj = valoresAtuais.current.cnpj ?? "";
    const chave = `${email}|${cnpj}`;
    chaveAtual.current = chave;
    if (sugestaoOferecida.current === chave) return cobrarAposVerificar({}, chave);
    setVerificando(true);
    let resultado: ResultadoVerificacao;
    try {
      resultado = await verificarCadastro({ email, cnpj });
    } catch {
      resultado = { ok: false, erro: "indisponivel" };
    }
    setVerificando(false);
    if (chaveAtual.current !== chave) {
      // o CNPJ mudou durante a espera: só o atual pode avançar, com os campos ainda válidos
      const novos = errosDoPasso();
      if (Object.keys(novos).length > 0) {
        voltarAoCampo(novos);
        return false;
      }
      return livres();
    }
    if (resultado.ok) {
      const novos: Erros = {};
      if (!resultado.emailDisponivel) novos.email = JA_CADASTRADO.email_cadastrado.mensagem;
      if (!resultado.cnpjDisponivel) novos.cnpj = JA_CADASTRADO.cnpj_cadastrado.mensagem;
      // "nao_verificado" (consulta desligada, BrasilAPI fora, CNPJ já cadastrado) não avisa nem bloqueia
      else if (resultado.cnpjSituacao === "nao_encontrado") novos.cnpj = RECUSA_RECEITA.cnpj_nao_encontrado;
      else if (resultado.cnpjSituacao === "inativa") novos.cnpj = RECUSA_RECEITA.cnpj_inativo;
      if (Object.keys(novos).length > 0) {
        voltarAoCampo(novos);
        return false;
      }
      const preenchidos = preencherPelaReceita(resultado.cidadeReceita, resultado.ufReceita);
      const daReceita = resultado.cnpjSituacao === "ativa" ? resultado.razaoSocialReceita : null;
      if (daReceita && normalizarRazao(daReceita) !== normalizarRazao(valoresAtuais.current.razaoSocial ?? "")) {
        // para uma vez no passo para mostrar a sugestão; seguir com a razão digitada continua valendo
        sugestaoOferecida.current = chave;
        setSugestaoRazao(daReceita);
        return false;
      }
      return cobrarAposVerificar(preenchidos, chave);
    }
    if (resultado.erro === "invalido") {
      voltarAoCampo(Object.fromEntries(resultado.campos.map((campo) => [campo, INVALIDO[campo]])));
      return false;
    }
    return cobrarAposVerificar({}, chave);
  }

  /** Põe a cidade e a UF da Receita (backend #184) só onde a pessoa não escreveu nada; devolve o que pôs. */
  function preencherPelaReceita(cidade: string | null | undefined, uf: string | null | undefined): Valores {
    const preenchidos: Valores = {};
    if (cidade && !(valoresAtuais.current.cidade ?? "").trim()) preenchidos.cidade = cidade;
    if (uf && !valoresAtuais.current.uf) preenchidos.uf = uf;
    if (Object.keys(preenchidos).length > 0) {
      const atualizados = { ...valoresAtuais.current, ...preenchidos };
      valoresAtuais.current = atualizados;
      setValores(atualizados);
      setAvisoReceita(avisoDaReceita(preenchidos));
    }
    return preenchidos;
  }

  /**
   * Os campos `aposVerificar` (cidade e estado) são cobrados por todo caminho que deixaria o passo
   * seguir: depois da conferência, sem resposta dela e no atalho de quem já viu a sugestão. Com algo
   * vindo da Receita, o passo para uma vez para a pessoa conferir.
   */
  function cobrarAposVerificar(preenchidos: Valores, chave: string): boolean {
    // os campos seguem editáveis durante a espera: um apagado nela não passa
    const mudados = errosDoPasso();
    if (Object.keys(mudados).length > 0) {
      voltarAoCampo(mudados);
      return false;
    }
    const atuais = { ...valoresAtuais.current, ...preenchidos };
    const novos: Erros = {};
    for (const campo of passo.campos) {
      if (!campo.aposVerificar) continue;
      const mensagem = validarCampo(campo, atuais[campo.id] ?? "");
      if (mensagem) novos[campo.id] = mensagem;
    }
    const ids = Object.keys(novos);
    if (ids.length > 0) {
      setErros((atual) => ({ ...atual, ...novos }));
      tremer(ids);
      campos.current[ids[0]]?.focus();
      return false;
    }
    const primeiro = Object.keys(preenchidos)[0];
    if (primeiro) {
      sugestaoOferecida.current = chave;
      campos.current[primeiro]?.focus();
      return false;
    }
    return true;
  }

  async function concluir() {
    let resultado: ResultadoCadastro | { ok: false; erro: "sem_resposta" };
    const empresa = {
      nome: (valores.nome ?? "").trim(),
      razaoSocial: (valores.razaoSocial ?? "").trim(),
      cnpj: valores.cnpj ?? "",
      cidade: (valores.cidade ?? "").trim(),
      uf: valores.uf ?? "",
    };
    try {
      resultado = google
        ? await cadastrarComGoogle(empresa, google.email)
        : await cadastrar({ ...empresa, email: (valores.email ?? "").trim(), senha: valores.senha ?? "" });
    } catch {
      // a action nem respondeu (rede, deploy novo no meio)
      resultado = { ok: false, erro: "sem_resposta" };
    }
    if (resultado.ok) {
      setFase(resultado.entrou ? "abrindo" : "login");
      // conta criada sem sessão (o login deu 429 logo depois do cadastro): falta só entrar
      router.push(resultado.entrou ? "/visao-geral" : "/login");
      return;
    }
    setConcluindo(false);
    if (resultado.erro === "invalido") {
      voltarAoCampo(Object.fromEntries(resultado.campos.map((campo) => [campo, INVALIDO[campo]])));
    } else if (resultado.erro === "cnpj_nao_encontrado" || resultado.erro === "cnpj_inativo") {
      voltarAoCampo({ cnpj: RECUSA_RECEITA[resultado.erro] });
    } else if (resultado.erro === "email_cadastrado" || resultado.erro === "cnpj_cadastrado") {
      const { campo, mensagem } = JA_CADASTRADO[resultado.erro];
      voltarAoCampo({ [campo]: mensagem });
    } else {
      setGoogleVenceu(resultado.erro === "google_expirado");
      setErroGeral(ERRO_GERAL[resultado.erro]);
    }
  }

  function tremorDe(id: string) {
    if (!erros[id]) return undefined;
    return (tremor[id] ?? 0) % 2 === 1 ? "a" : "b";
  }

  // só os erros do passo em tela: o que o backend apontou em outro passo fica até a pessoa chegar nele
  function errosForaDoPasso(atual: Erros): Erros {
    const resto = { ...atual };
    for (const campo of passo.campos) delete resto[campo.id];
    return resto;
  }

  function errosDoPasso(): Erros {
    const novos: Erros = {};
    for (const campo of passo.campos) {
      const valor = valoresAtuais.current[campo.id] ?? "";
      // o vazio destes espera a conferência, que pode trazê-los
      if (campo.aposVerificar && !valor.trim()) continue;
      const mensagem = validarCampo(campo, valor);
      if (mensagem) novos[campo.id] = mensagem;
    }
    return novos;
  }

  async function avancar() {
    if (concluindo || verificando || indoAoGoogle) return;
    setErroGoogle(undefined);
    const novos = errosDoPasso();
    const invalidos = passo.campos.filter((campo) => novos[campo.id]);
    if (invalidos.length > 0) {
      setErros((atual) => ({ ...errosForaDoPasso(atual), ...novos }));
      tremer(invalidos.map((campo) => campo.id));
      campos.current[invalidos[0].id]?.focus();
      return;
    }

    setErros(errosForaDoPasso);
    setErroGeral(undefined);
    // a conferência do e-mail e do CNPJ é no passo da empresa, que agora é o último
    if (passo.id === "empresa" && !(await livres())) return;
    setSugestaoRazao(null);
    setAvisoReceita(null);
    if (ultimoPasso) {
      setFase("criando");
      setConcluindo(true);
      timer.current = setTimeout(concluir, ATRASO_CONCLUSAO_MS);
      return;
    }

    irPara(indicePasso + 1);
    setPassou(true);
    if (timerJoinha.current) clearTimeout(timerJoinha.current);
    timerJoinha.current = setTimeout(() => setPassou(false), JOINHA_MS);
  }

  function voltar() {
    setSugestaoRazao(null);
    setAvisoReceita(null);
    setErros(errosForaDoPasso);
    setErroGeral(undefined);
    irPara(Math.max(0, indicePasso - 1));
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    void avancar();
  }

  function campoDe(alvo: EventTarget | null): string | null {
    if (!(alvo instanceof Element)) return null;
    if (alvo.closest(".login-senha-campo")) return "senha";
    return passo.campos.find((campo) => alvo.id === `cadastro-${campo.id}`)?.id ?? null;
  }

  function reacaoDoMascote() {
    if (concluindo) return fase === "criando" ? "esperar" : "entrou";
    if (verificando || indoAoGoogle) return "esperar";
    // o erro geral fica na tela depois de lido, mas quem já voltou aos campos não tem de quê ser consolado
    if (passo.campos.some((campo) => erros[campo.id]) || ((erroGeral || erroGoogle) && !campoEmUso)) return "consolar";
    // no Safari o clique no olho não dá foco a ele: com a senha à mostra, ele continua espiando
    if (campoEmUso === "senha" || (!campoEmUso && senhaAMostra && valores.senha)) return senhaAMostra ? "espiar" : "tapar";
    return passou && !campoEmUso ? "entrou" : "apoiar";
  }

  return (
    <MolduraAuth rotulo="Cadastro" larguraConteudo={488} linhaDireitaNaBorda>
      <div
        className="login-coluna cadastro-coluna"
        data-google={google ? "" : undefined}
        data-google-inicio={!google && googleLigado() ? "" : undefined}
      >
      {/* fora do formulário: é o mesmo mascote da primeira etapa até a conta criada */}
      <MascoteNoCartao
        surpresa
        reacao={reacaoDoMascote()}
        letras={campoEmUso && campoEmUso !== "senha" ? (valores[campoEmUso] ?? "").length : null}
      />
      {concluindo ? (
        <div className="login-cartao">
          <CriandoConta fase={fase} empresa={(valores.razaoSocial ?? "").trim()} />
        </div>
      ) : (
      <form
        className="login-form login-cartao"
        onSubmit={enviar}
        onFocus={(evento: FocusEvent) => setCampoEmUso(campoDe(evento.target))}
        onBlur={(evento: FocusEvent) => setCampoEmUso(campoDe(evento.relatedTarget))}
        noValidate
      >
        <div className="login-eyebrow">
          <span className="eyebrow login-eyebrow-texto">{passo.eyebrow}</span>
          <span className="login-eyebrow-fio" />
        </div>

        {/* sempre o mesmo título do passo, digitado de novo a cada troca (key) com o traço acompanhando, como no login */}
        <TituloDigitado
          key={passo.id}
          ref={titulo}
          texto={passo.titulo}
          style={{
            margin: "0 0 clamp(8px, 1.5vh, 14px)",
            fontSize: "clamp(24px, 3.4vw, 30px)",
            fontWeight: 400,
            lineHeight: 1.12,
            letterSpacing: "-0.016em",
            textWrap: "balance",
            outline: "none",
          }}
          estiloLinha={{ marginBottom: "clamp(12px, 2vh, 18px)" }}
        />
        <p className="cadastro-texto" style={{ margin: "0 0 clamp(16px, 2.6vh, 24px)", fontSize: 15, lineHeight: 1.65, color: "color-mix(in srgb, var(--color-text) 72%, transparent)" }}>
          {passo.texto}
        </p>

        <div className="cadastro-campos">
          {passo.campos.map((campo) => {
            const id = `cadastro-${campo.id}`;
            const valor = valores[campo.id] ?? "";
            const ehSenha = campo.tipo === "password";
            const senhaAtendida = valor.length >= SENHA_MINIMA;
            const comSugestao = campo.id === "razaoSocial" && sugestaoRazao !== null;
            if (campo.tipo === "select") {
              return (
                <CampoLista
                  key={campo.id}
                  ref={(elemento) => {
                    campos.current[campo.id] = elemento;
                  }}
                  id={id}
                  rotulo={campo.rotulo}
                  opcoes={campo.opcoes ?? []}
                  autoComplete={campo.autoComplete}
                  erro={erros[campo.id]}
                  tremor={tremorDe(campo.id)}
                  valor={valor}
                  onValor={(novo) => alterar(campo.id, novo)}
                />
              );
            }
            return (
              <CampoTexto
                key={campo.id}
                ref={(elemento) => {
                  campos.current[campo.id] = elemento;
                }}
                id={id}
                rotulo={campo.rotulo}
                tipo={campo.tipo}
                exemplo={campo.exemplo}
                alternarSenha={ehSenha}
                aoAlternarSenha={setSenhaAMostra}
                autoComplete={campo.autoComplete}
                inputMode={campo.inputMode}
                autoCapitalize={campo.autoCapitalize}
                maxLength={campo.maxLength}
                erro={erros[campo.id]}
                tremor={tremorDe(campo.id)}
                ajudaId={ehSenha ? `${id}-requisito` : comSugestao ? `${id}-sugestao` : undefined}
                valor={valor}
                onValor={(novo) => alterar(campo.id, campo.formatar ? campo.formatar(novo) : novo)}
              >
                {/* o requisito da senha fica visível desde o início e marca quando é atendido */}
                {ehSenha && (
                  <p id={`${id}-requisito`} data-testid="requisito-senha" data-atendido={senhaAtendida} className="campo-requisito">
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      {senhaAtendida ? <path d="M3.5 8.4l2.9 2.9 6.1-6.6" /> : <circle cx="8" cy="8" r="5.4" />}
                    </svg>
                    Pelo menos {SENHA_MINIMA} caracteres
                    {senhaAtendida && <>{" "}<span className="sr-only">(atendido)</span></>}
                  </p>
                )}
                {comSugestao && (
                  <p id={`${id}-sugestao`} className="campo-requisito" style={{ display: "block" }}>
                    <button
                      ref={botaoSugestao}
                      type="button"
                      className="link-animado"
                      onClick={() => {
                        alterar("razaoSocial", sugestaoRazao ?? "");
                        setSugestaoRazao(null);
                        campos.current.razaoSocial?.focus();
                      }}
                    >
                      Usar a razão social da Receita: {sugestaoRazao}
                    </button>
                  </p>
                )}
              </CampoTexto>
            );
          })}
        </div>

        {/* role="status": o leitor de tela anuncia sem tirar o foco da cidade, que a pessoa vai conferir.
            Vazia, a região fica no sr-only, e não fora da árvore: a que acaba de aparecer não é anunciada */}
        <p role="status" className={avisoReceita ? "campo-requisito" : "sr-only"} style={avisoReceita ? { display: "block" } : undefined}>
          {avisoReceita}
        </p>

        {erroGeral && (
          <div style={{ marginTop: "clamp(12px, 2vh, 16px)" }}>
            <MensagemErro id="cadastro-erro">{erroGeral}</MensagemErro>
            {googleVenceu && (
              <button
                type="button"
                className="link-animado"
                style={{ marginTop: 8, fontSize: 14.5 }}
                onClick={() =>
                  void entrarComGoogle().then(
                    () => setErroGeral(ERRO_GERAL.google_indisponivel),
                    (erro: unknown) => {
                      if (!ehIdaAoGoogle(erro)) setErroGeral(MENSAGEM_GOOGLE.falha);
                    },
                  )
                }
              >
                Entrar com o Google de novo
              </button>
            )}
          </div>
        )}

        <div className="cadastro-acoes" style={{ display: "flex", alignItems: "center", gap: 12, marginTop: "clamp(16px, 2.6vh, 24px)" }}>
          {indicePasso > 0 && (
            // voltar no meio da conferência faria a resposta avançar a partir do passo errado
            <button type="button" className="btn btn-ghost" onClick={voltar} disabled={verificando}>
              Voltar
            </button>
          )}
          <button
            ref={botaoEnviar}
            type="submit"
            className="btn btn-primary"
            disabled={verificando || indoAoGoogle}
            aria-busy={verificando || undefined}
            style={{ flex: 1, fontSize: 15.5, padding: "clamp(10px, 1.6vh, 13px) 22px" }}
          >
            {verificando ? "Conferindo…" : passo.botao}
          </button>
        </div>

        {/* o mesmo fluxo do login: entrarComGoogle leva ao Google; sem conta, volta em /cadastro/google */}
        {indicePasso === 0 && !google && googleLigado() && (
          <>
            <div className="login-divisor">
              <span className="login-divisor-fio" />
              <span className="login-divisor-texto">ou</span>
              <span className="login-divisor-fio" />
            </div>
            <button
              type="button"
              className="btn btn-secondary login-google"
              disabled={indoAoGoogle || verificando}
              aria-busy={indoAoGoogle || undefined}
              onClick={() => {
                if (indoAoGoogle) return;
                setErroGoogle(undefined);
                setIndoAoGoogle(true);
                void entrarComGoogle(null, true).then(
                  () => {
                    setIndoAoGoogle(false);
                    setErroGoogle(MENSAGEM_GOOGLE.indisponivel);
                  },
                  (erro: unknown) => {
                    if (ehIdaAoGoogle(erro)) return;
                    setIndoAoGoogle(false);
                    setErroGoogle(MENSAGEM_GOOGLE.falha);
                  },
                );
              }}
            >
              <svg viewBox="0 0 48 48" aria-hidden="true">
                <path className="g-amarelo" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
                <path className="g-vermelho" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
                <path className="g-verde" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
                <path className="g-azul" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
              </svg>
              Continuar com o Google
            </button>
            {erroGoogle && (
              <div className="login-erro-google">
                <MensagemErro id="cadastro-erro-google">{erroGoogle}</MensagemErro>
              </div>
            )}
          </>
        )}

        {/* LGPD: o aceite fica claro antes de a pessoa enviar os dados */}
        {indicePasso === 0 && (
          <p
            className="cadastro-consentimento"
            style={{
              margin: "clamp(10px, 1.8vh, 14px) 0 0",
              fontSize: 13,
              lineHeight: 1.55,
              color: "color-mix(in srgb, var(--color-text) 66%, transparent)",
            }}
          >
            Ao continuar, você aceita os{" "}
            {/* em outra aba: sair daqui apagaria o cadastro pela metade */}
            <a href="/termos" target="_blank" rel="noopener" className="link-animado">
              Termos
            </a>{" "}
            e a{" "}
            <a href="/privacidade" target="_blank" rel="noopener" className="link-animado">
              Política de privacidade
            </a>
            .
          </p>
        )}

        <div className="cadastro-rodape">
        {/* trilha de progresso: um traço por etapa, dourado até a etapa atual */}
        <ol
          className="cadastro-etapas"
          aria-label="Etapas do cadastro"
          style={{ listStyle: "none", display: "flex", flex: 1, gap: 8, margin: 0, padding: 0 }}
        >
          {passos.map((etapa, indice) => (
            <li
              key={etapa.id}
              aria-current={indice === indicePasso ? "step" : undefined}
              style={{
                flex: 1,
                height: 3,
                borderRadius: 999,
                background: indice <= indicePasso ? "var(--color-accent)" : "var(--color-divider)",
                transition: "background 0.3s ease",
              }}
            >
              <span className="sr-only">
                {etapa.rotuloEtapa}
                {indice < indicePasso ? " (concluída)" : indice === indicePasso ? " (atual)" : ""}
              </span>
            </li>
          ))}
        </ol>

        <p className="cadastro-entrar" style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: "color-mix(in srgb, var(--color-text) 66%, transparent)" }}>
          Já tem conta?{" "}
          <Link href="/login" className="link-animado">
            Entrar
          </Link>
        </p>
        </div>
      </form>
      )}

      {passo.dicaTitulo && !concluindo && (
        <aside key={passo.id} className="cadastro-dica">
          <div style={{ fontFamily: "var(--font-heading)", fontSize: 18, fontWeight: 600, lineHeight: 1.25, marginBottom: 6 }}>
            {passo.dicaTitulo}
          </div>
          <div style={{ fontSize: 14, lineHeight: 1.65, color: "color-mix(in srgb, var(--color-text) 70%, transparent)" }}>
            {passo.dicaTexto}
          </div>
        </aside>
      )}
      </div>
    </MolduraAuth>
  );
}
