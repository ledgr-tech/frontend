// Passos do cadastro. O de acesso foi criado para esta tela (o Claude Design não pede senha);
// os dois seguintes vêm do onboarding do Claude Design (título, texto, campos, exemplos, botão e dica),
// com ajustes de texto onde o original não batia com os campos da tela.
// Decisões em docs/superpowers/specs/2026-09-15-tela-cadastro-design.md

import { formatarCnpj, validarCnpj } from "@/lib/cnpj";
import { UFS } from "@/lib/uf";

export const SENHA_MINIMA = 8;

export type CampoCadastro = {
  id: string;
  /** nome do campo, no rótulo flutuante */
  rotulo: string;
  /** exemplo de preenchimento, visível com o campo em foco */
  exemplo?: string;
  tipo: "text" | "email" | "password" | "select";
  /** as escolhas de um `select`; a primeira, vazia, é "nenhuma ainda" */
  opcoes?: readonly string[];
  /**
   * Vazio só é cobrado depois de `verificarCadastro`, que pode trazer o valor da Receita (cidade e UF,
   * backend #184). Preenchido, a checagem do campo roda antes, como a dos outros.
   */
  aposVerificar?: boolean;
  autoComplete: string;
  inputMode?: "text" | "numeric" | "email";
  autoCapitalize?: string;
  maxLength?: number;
  mensagemVazio: string;
  /** máscara aplicada enquanto a pessoa digita */
  formatar?: (valor: string) => string;
  /** checagem extra depois de o campo estar preenchido; devolve a mensagem de erro */
  validar?: (valor: string) => string | undefined;
};

export type PassoCadastro = {
  id: "acesso" | "empresa" | "sistema";
  rotuloEtapa: string;
  eyebrow: string;
  titulo: string;
  texto: string;
  campos: CampoCadastro[];
  botao: string;
  dicaTitulo?: string;
  dicaTexto?: string;
};

export const PASSOS: PassoCadastro[] = [
  {
    id: "acesso",
    rotuloEtapa: "Acesso",
    eyebrow: "Passo 1 de 3",
    titulo: "Crie seu acesso.",
    texto: "Use seu e-mail de trabalho. É com ele e com esta senha que você entra no Ledgr para acompanhar as conciliações.",
    campos: [
      { id: "nome", rotulo: "Seu nome", tipo: "text", autoComplete: "name", autoCapitalize: "words", mensagemVazio: "Informe seu nome." },
      {
        id: "email",
        rotulo: "E-mail",
        exemplo: "nome@empresa.com.br",
        tipo: "email",
        autoComplete: "email",
        inputMode: "email",
        mensagemVazio: "Informe seu e-mail.",
      },
      {
        id: "senha",
        rotulo: "Senha",
        tipo: "password",
        autoComplete: "new-password",
        mensagemVazio: `Crie uma senha com pelo menos ${SENHA_MINIMA} caracteres.`,
      },
    ],
    botao: "Continuar",
  },
  {
    id: "empresa",
    rotuloEtapa: "Empresa",
    eyebrow: "Passo 2 de 3",
    titulo: "Vamos cadastrar a empresa.",
    texto:
      "Cada empresa tem sua própria conciliação, seu histórico e seu fechamento. Você pode adicionar outras depois, sem custo de setup.",
    campos: [
      {
        id: "razaoSocial",
        rotulo: "Razão social",
        exemplo: "Padaria Aurora Ltda",
        tipo: "text",
        autoComplete: "organization",
        mensagemVazio: "Informe a razão social.",
      },
      {
        id: "cnpj",
        rotulo: "CNPJ",
        exemplo: "12.345.678/0001-95",
        tipo: "text",
        autoComplete: "off",
        // sem teclado numérico: o CNPJ novo pode ter letras
        autoCapitalize: "characters",
        maxLength: 18,
        mensagemVazio: "Informe o CNPJ.",
        formatar: formatarCnpj,
        validar: validarCnpj,
      },
      {
        id: "cidade",
        rotulo: "Cidade",
        tipo: "text",
        autoComplete: "address-level2",
        autoCapitalize: "words",
        maxLength: 80,
        aposVerificar: true,
        mensagemVazio: "Informe a cidade.",
        validar: (valor) => (valor.trim().length < 2 ? "A cidade deve ter de 2 a 80 caracteres." : undefined),
      },
      {
        id: "uf",
        rotulo: "Estado",
        tipo: "select",
        opcoes: UFS,
        autoComplete: "address-level1",
        aposVerificar: true,
        mensagemVazio: "Escolha o estado.",
      },
    ],
    botao: "Continuar",
    dicaTitulo: "Uma empresa por conciliação",
    dicaTexto: "Misturar CNPJs no mesmo extrato é a causa mais comum de divergência falsa.",
  },
  {
    id: "sistema",
    rotuloEtapa: "Sistema de gestão",
    eyebrow: "Passo 3 de 3",
    titulo: "E o sistema de gestão?",
    texto: "Diga de qual sistema sai o segundo extrato. Se o seu sistema não for um dos compatíveis, o CSV exportado dele também funciona.",
    campos: [
      {
        id: "sistema",
        rotulo: "Sistema de gestão",
        exemplo: "Omie, Bling, Tiny, outro…",
        tipo: "text",
        autoComplete: "off",
        maxLength: 100,
        mensagemVazio: "Informe o sistema de gestão.",
      },
    ],
    botao: "Concluir cadastro",
    dicaTitulo: "O sistema é o que se ajusta",
    dicaTexto: "Toda divergência é apontada como “o sistema diverge do banco”, nunca o contrário.",
  },
];

// Quem volta do Google sem conta (backend #73) não cria acesso: o e-mail é o da conta Google e não há
// senha. O nome, que o Google já traz, vai para o passo da empresa, para a pessoa conferir.
const [acesso, empresa, sistema] = PASSOS;
export const PASSOS_GOOGLE: PassoCadastro[] = [
  { ...empresa, eyebrow: "Passo 1 de 2", campos: [acesso.campos.find((campo) => campo.id === "nome")!, ...empresa.campos] },
  { ...sistema, eyebrow: "Passo 2 de 2" },
];
