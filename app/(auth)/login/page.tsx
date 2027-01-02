"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FocusEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { demoAberta } from "@/lib/demo";
import { destinoDepoisDoLogin, empresaDoCaminho } from "@/lib/rotas";
import { MENSAGEM_GOOGLE, ehErroGoogle, ehIdaAoGoogle, erroEhDoGoogle, googleLigado } from "@/lib/google";
import { estaBloqueado, limparTentativas, registrarSenhaErrada } from "@/lib/tentativas";
import {
  entrar as abrirSessao,
  entrarComGoogle as irAoGoogle,
  entrarLigandoGoogle,
  emailParaLigarGoogle,
  entrarNaDemonstracao,
  manteveSessaoNaIdaAoGoogle,
  voltarDaIdaAoGoogle,
  type ErroEntrada,
  type ResultadoEntrada,
} from "../acoes";
import dynamic from "next/dynamic";
import { CampoTexto } from "../_compartilhado/campo-texto";
import { MolduraAuth } from "../_compartilhado/moldura-auth";
import { MascoteNoCartao } from "../_compartilhado/mascote-no-cartao";
import { MensagemErro } from "../_compartilhado/mensagem-erro";
import { EMAIL_VALIDO, MENSAGEM_EMAIL_INCOMPLETO } from "../_compartilhado/validacao";
import { Saudacao } from "./saudacao";

// o card de recuperação (e o motion que ele usa) fica fora do carregamento inicial do login:
// só é baixado quando alguém se aproxima de "Esqueci a senha"
const RecuperarSenha = dynamic(() => import("./recuperar-senha").then((modulo) => modulo.RecuperarSenha), {
  ssr: false,
});

function precarregarRecuperarSenha() {
  void import("./recuperar-senha");
}

type Campo = "email" | "senha";
type Erros = Partial<Record<Campo, string>>;

// erros checados antes de enviar
const MENSAGENS = {
  emailVazio: "Informe seu e-mail.",
  emailIncompleto: MENSAGEM_EMAIL_INCOMPLETO,
  senhaVazia: "Informe sua senha.",
};

// erros devolvidos pela autenticação, cada um mostrado junto ao campo a que se refere
const ERROS_LOGIN: Record<ErroEntrada, { campo: Campo; mensagem: string }> = {
  // uma mensagem só para e-mail sem conta e senha errada: o backend não diz qual dos dois,
  // de propósito, para ninguém descobrir pelo login quais e-mails têm conta
  credenciais_invalidas: { campo: "senha", mensagem: "E-mail ou senha incorretos. Confira e tente de novo." },
  // a pausa do navegador depois de erros seguidos e o limite do backend (10 entradas por minuto).
  // "alguns minutos" e não um tempo exato: quem tenta de novo durante o bloqueio pega só o que falta dele
  muitas_tentativas: { campo: "senha", mensagem: "Acesso pausado por segurança. Tente de novo em alguns minutos." },
  // o vínculo do Google (backend #218) recusou: esta conta tem outro Google, ou este Google é de outra conta
  google_em_outra_conta: {
    campo: "senha",
    mensagem: "Não deu para conectar este Google: ele ou esta conta já estão ligados a outro. Entre só com a senha.",
  },
  // Não é erro de quem digitou: ambiente mal configurado (NEXTAUTH_SECRET) ou
  // backend fora do ar. Mensagem separada pra não acusar o usuário.
  falha_sessao: { campo: "senha", mensagem: "Não foi possível abrir a sessão. Tente de novo em instantes." },
};

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [manterSessao, setManterSessao] = useState(true);
  const [erros, setErros] = useState<Erros>({});
  // contador por campo: cada erro novo alterna data-tremor entre "a" e "b" para o CSS repetir o tremor
  const [tremor, setTremor] = useState<Record<Campo, number>>({ email: 0, senha: 0 });
  const [entrando, setEntrando] = useState(false);
  // o que o mascote precisa saber: onde a pessoa está, se a senha está à mostra e se entrou
  const [campoEmUso, setCampoEmUso] = useState<Campo | null>(null);
  const [senhaAMostra, setSenhaAMostra] = useState(false);
  const [entrou, setEntrou] = useState(false);
  const [mexeu, setMexeu] = useState(false);
  const [recuperarAberto, setRecuperarAberto] = useState(false);
  // depois de aberto uma vez o card continua montado, para a animação de saída rodar ao fechar
  const [recuperarCarregado, setRecuperarCarregado] = useState(false);
  const gatilhoRecuperar = useRef<HTMLButtonElement>(null);
  const campoEmail = useRef<HTMLInputElement>(null);
  const campoSenha = useRef<HTMLInputElement>(null);
  // o motivo de o Google não ter aberto a sessão, que o callback manda em ?google= (ou o NextAuth em ?error=)
  const [erroGoogle, setErroGoogle] = useState<string>();
  // o e-mail do Google que voltou com "já tem senha": entrar com esse e-mail e a senha liga os dois (backend #218)
  const [emailDoVinculo, setEmailDoVinculo] = useState<string | null>(null);
  useEffect(() => {
    const parametros = new URLSearchParams(window.location.search);
    const motivo = parametros.get("google");
    const erroDoNextAuth = parametros.get("error");
    if (!motivo && erroDoNextAuth === null) return;
    // a URL só existe no navegador: ler no render daria uma tela no servidor e outra no cliente
    // só os erros do OAuth são do Google (A-05, #386); Configuration e os outros do NextAuth, não
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setErroGoogle(
      motivo || erroEhDoGoogle(erroDoNextAuth)
        ? MENSAGEM_GOOGLE[ehErroGoogle(motivo) ? motivo : "falha"]
        : "Não foi possível entrar agora. Tente de novo em instantes.",
    );
    // a página remonta na volta, com a caixa marcada: a escolha esperou num cookie
    void manteveSessaoNaIdaAoGoogle()
      .then((manteve) => {
        if (!manteve) setManterSessao(false);
      })
      .catch(() => {});
    // a conta é de senha: o próximo passo é a senha, então o cursor já espera nela
    if (motivo === "email_com_senha") {
      campoSenha.current?.focus();
      void emailParaLigarGoogle()
        .then((emailDoGoogle) => {
          if (!emailDoGoogle) return;
          setEmailDoVinculo(emailDoGoogle);
          // o e-mail do Google ganha do que o gerenciador de senhas preencheu: é com ele que a senha liga os dois
          setEmail(emailDoGoogle);
        })
        .catch(() => {});
    }
    // o motivo vale para esta volta do Google: recarregar a página não mostra de novo. O `voltar` fica: é
    // ele que leva de volta à tela pedida depois de entrar com a senha
    parametros.delete("google");
    parametros.delete("error");
    const resto = parametros.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${resto ? `?${resto}` : ""}`);
    // o Cancelar na tela do Google volta pelo NextAuth, sem o voltar: ele esperou num cookie
    if (erroDoNextAuth !== null && !parametros.has("voltar")) {
      void voltarDaIdaAoGoogle()
        .then((voltar) => {
          if (!voltar) return;
          parametros.set("voltar", voltar);
          window.history.replaceState(window.history.state, "", `${window.location.pathname}?${parametros}`);
        })
        .catch(() => {});
    }
  }, []);

  // o que foi digitado, ou preenchido pelo navegador, antes de o JavaScript chegar está no campo, mas não no estado:
  // sem isto, com a rede lenta, o Entrar respondia "Informe seu e-mail" com os dois campos cheios
  useEffect(() => {
    const doEmail = campoEmail.current?.value;
    const daSenha = campoSenha.current?.value;
    if (doEmail) setEmail((atual) => atual || doEmail);
    if (daSenha) setSenha((atual) => atual || daSenha);
    const emUso = document.activeElement;
    if (emUso === campoEmail.current) setCampoEmUso("email");
    if (emUso === campoSenha.current) setCampoEmUso("senha");
  }, []);

  // quem volta do Google pelo Voltar pode receber esta página do bfcache, ainda em "Entrando…"
  useEffect(() => {
    function aoVoltar(evento: PageTransitionEvent) {
      if (!evento.persisted) return;
      setEntrando(false);
      setEntrou(false);
    }
    window.addEventListener("pageshow", aoVoltar);
    return () => window.removeEventListener("pageshow", aoVoltar);
  }, []);

  function mostrarErros(novos: Erros) {
    setErros(novos);
    setTremor((atual) => ({
      email: novos.email ? atual.email + 1 : atual.email,
      senha: novos.senha ? atual.senha + 1 : atual.senha,
    }));
    (novos.email ? campoEmail : campoSenha).current?.focus();
  }

  function tremorDe(campo: Campo) {
    if (!erros[campo]) return undefined;
    return tremor[campo] % 2 === 1 ? "a" : "b";
  }

  function limparErro(campo: Campo) {
    if (erros[campo]) setErros((atual) => ({ ...atual, [campo]: undefined }));
  }

  async function entrar() {
    if (entrando) return;
    const emailLimpo = email.trim();
    const novos: Erros = {};
    if (!emailLimpo) novos.email = MENSAGENS.emailVazio;
    else if (!EMAIL_VALIDO.test(emailLimpo)) novos.email = MENSAGENS.emailIncompleto;
    if (!senha) novos.senha = MENSAGENS.senhaVazia;
    if (novos.email || novos.senha) {
      mostrarErros(novos);
      return;
    }

    setErros({});
    setEntrando(true);
    // quem confere a senha é o servidor; daqui só sai a pausa depois de erros seguidos
    if (estaBloqueado()) return falhar("muitas_tentativas");
    let resultado: ResultadoEntrada;
    try {
      // com o e-mail do Google que espera o vínculo, a senha também liga o Google à conta
      resultado = ligandoGoogle
        ? await entrarLigandoGoogle(emailLimpo, senha, manterSessao)
        : await abrirSessao(emailLimpo, senha, manterSessao);
    } catch {
      // a action nem respondeu (rede, deploy novo no meio): para quem digitou, é a mesma falha
      return falhar("falha_sessao");
    }
    if (resultado.ok) {
      limparTentativas();
      setEntrou(true);
      router.push(destino());
      return;
    }
    const pausou = resultado.erro === "credenciais_invalidas" && registrarSenhaErrada();
    falhar(pausou ? "muitas_tentativas" : resultado.erro);
  }

  // quem chegou por um link do Ledgr (#714) ou por um pedido de conexão (front #195) volta a ele depois de entrar
  function voltar(): string | null {
    return new URLSearchParams(window.location.search).get("voltar");
  }

  function destino(): string {
    return destinoDepoisDoLogin(voltar());
  }

  function falhar(erro: ErroEntrada) {
    setEntrando(false);
    // recusado ou falhado, o vínculo não sai desta vez: o botão volta a ser o Entrar comum. O servidor
    // apaga o cookie nesses casos, salvo quando a action nem respondeu; aí o cookie sobra até 1 hora, e o
    // próximo "Entrar com Google" cai de novo no 409 email_com_senha e refaz o vínculo
    if (erro === "google_em_outra_conta" || erro === "falha_sessao") setEmailDoVinculo(null);
    const { campo, mensagem } = ERROS_LOGIN[erro];
    mostrarErros({ [campo]: mensagem });
  }

  // com o Google ligado, leva ao Google (a action sai redirecionando); sem ele, é o atalho que entra na
  // conta de demonstração. Nos dois casos, sem validar os campos do formulário
  async function entrarComGoogle() {
    if (entrando) return;
    setErros({});
    setErroGoogle(undefined);
    setMexeu(false);
    setEntrando(true);
    if (googleLigado()) {
      irAoGoogle(voltar(), manterSessao)
        .then(() => {
          setEntrando(false);
          setErroGoogle(MENSAGEM_GOOGLE.indisponivel);
        })
        .catch((erro: unknown) => {
          if (ehIdaAoGoogle(erro)) return;
          setEntrando(false);
          setErroGoogle(MENSAGEM_GOOGLE.falha);
        });
      return;
    }
    const abriu = await entrarNaDemonstracao(manterSessao).catch(() => false);
    if (abriu) {
      setEntrou(true);
      // a empresa do link não é da conta de demonstração: a tela dela seria um 404
      router.push(empresaDoCaminho(destino()) ? "/visao-geral" : destino());
      return;
    }
    falhar("falha_sessao");
  }

  const ligandoGoogle = emailDoVinculo !== null && email.trim().toLowerCase() === emailDoVinculo.toLowerCase();

  // o olho da senha conta como a senha: clicar nele não tira as mãos do mascote do rosto
  function campoDe(alvo: EventTarget | null): Campo | null {
    if (!(alvo instanceof Element)) return null;
    if (alvo.id === "login-email") return "email";
    return alvo.closest(".login-senha-campo") ? "senha" : null;
  }

  function reacaoDoMascote() {
    if (entrou) return "entrou";
    // o aviso do Google fica na tela depois de lido, mas quem já voltou aos campos não tem de quê ser consolado
    if (erros.email || erros.senha || (erroGoogle && !mexeu)) return "consolar";
    if (entrando) return "esperar";
    // no Safari o clique no olho não dá foco a ele: com a senha à mostra, ele continua espiando
    if (campoEmUso === "senha" || (!campoEmUso && senhaAMostra && senha)) return senhaAMostra ? "espiar" : "tapar";
    return "apoiar";
  }

  function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void entrar();
  }

  return (
    <MolduraAuth
      rotulo="Acesso"
      larguraConteudo={488}
      depois={
        recuperarCarregado && (
          <RecuperarSenha
            aberto={recuperarAberto}
            emailInicial={email.trim()}
            onFechar={() => {
              setRecuperarAberto(false);
              gatilhoRecuperar.current?.focus();
            }}
          />
        )
      }
    >
      <div className="login-coluna">
      <MascoteNoCartao reacao={reacaoDoMascote()} letras={campoEmUso === "email" ? email.length : null} />
      <form
        className="login-form login-cartao"
        onSubmit={enviar}
        onKeyDown={() => setMexeu(true)}
        onPaste={() => setMexeu(true)}
        onFocus={(evento: FocusEvent) => setCampoEmUso(campoDe(evento.target))}
        onBlur={(evento: FocusEvent) => setCampoEmUso(campoDe(evento.relatedTarget))}
        noValidate
      >
        <div className="login-eyebrow">
          <span className="eyebrow login-eyebrow-texto">
            Entrar na conta
          </span>
          <span className="login-eyebrow-fio" />
        </div>
        <Saudacao />

        <div className="login-campos">
          {/* rótulos flutuantes: começam dentro do campo e sobem para a borda ao focar ou preencher */}
          <CampoTexto
            ref={campoEmail}
            id="login-email"
            rotulo="E-mail"
            tipo="email"
            exemplo="nome@empresa.com.br"
            autoComplete="email"
            erro={erros.email}
            tremor={tremorDe("email")}
            valor={email}
            onValor={(valor) => {
              setEmail(valor);
              limparErro("email");
            }}
          />
          <CampoTexto
            ref={campoSenha}
            id="login-senha"
            rotulo="Senha"
            tipo="password"
            alternarSenha
            aoAlternarSenha={setSenhaAMostra}
            autoComplete="current-password"
            erro={erros.senha}
            tremor={tremorDe("senha")}
            valor={senha}
            onValor={(valor) => {
              setSenha(valor);
              limparErro("senha");
            }}
          />
        </div>

        <div className="login-opcoes">
          <label className="login-manter">
            <input
              type="checkbox"
              checked={manterSessao}
              onChange={(event) => setManterSessao(event.target.checked)}
            />
            Manter sessão ativa
          </label>
          {/* abre o card de recuperação, que pede o link por e-mail ao backend (#66) */}
          <button
            ref={gatilhoRecuperar}
            type="button"
            className="link-animado"
            aria-haspopup="dialog"
            onPointerEnter={precarregarRecuperarSenha}
            onFocus={precarregarRecuperarSenha}
            onClick={() => {
              setRecuperarCarregado(true);
              setRecuperarAberto(true);
            }}
          >
            Esqueci a senha
          </button>
        </div>

        <button
          type="submit"
          className="btn btn-primary btn-block login-entrar"
          disabled={entrando}
        >
          {entrando ? "Entrando…" : ligandoGoogle ? "Conectar o Google e entrar" : "Entrar"}
        </button>

        {/* o Google de verdade onde NEXT_PUBLIC_LEDGR_GOOGLE=1 (lib/google.ts); sem ele, o atalho de demonstração,
            onde NEXT_PUBLIC_LEDGR_DEMO_ABERTA=1 (lib/demo.ts) */}
        {(googleLigado() || demoAberta()) && (
          <>
          <div className="login-divisor">
            <span className="login-divisor-fio" />
            <span className="login-divisor-texto">ou</span>
            <span className="login-divisor-fio" />
          </div>

          <button
            type="button"
            className="btn btn-secondary login-google"
            disabled={entrando}
            onClick={entrarComGoogle}
          >
            {/* o "G" com as cores do Google (cores no globals.css) */}
            <svg viewBox="0 0 48 48" aria-hidden="true">
              <path className="g-amarelo" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
              <path className="g-vermelho" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
              <path className="g-verde" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
              <path className="g-azul" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
            </svg>
            Entrar com Google
          </button>
          </>
        )}

        {erroGoogle && (
          <div className="login-erro-google">
            <MensagemErro id="login-erro-google">{erroGoogle}</MensagemErro>
          </div>
        )}

        <p className="login-criar">
          Ainda não tem conta?{" "}
          <Link href="/cadastro" className="link-animado">
            Criar conta
          </Link>
        </p>
      </form>
      </div>
    </MolduraAuth>
  );
}
