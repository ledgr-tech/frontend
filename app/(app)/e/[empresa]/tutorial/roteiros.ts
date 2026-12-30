import type { TelaDoTutorial } from "@/lib/preferencias";

/**
 * O tutorial de cada tela, apresentado pelo mascote (spec 2026-10-15-primeiro-uso, parte 3).
 * `alvo` é o `data-tutorial` do elemento que o passo destaca; o passo só entra no tutorial quando
 * o alvo está na tela (o roteiro dispensado, a conta sem conciliação). Numa tela vazia, o "?" mostra
 * os passos que podem ser lidos sem alvo. Rascunho: o texto final passa pela revisão dos sócios.
 */
export type PassoDoTutorial = {
  alvo: string;
  titulo: string;
  texto: string;
  /** O mascote no gesto do que o passo mostra; sem ele, vale o da tela. */
  mascote?: string;
  requerAlvo?: boolean;
};
export type TutorialDaTela = { nome: string; mascote: string; passos: PassoDoTutorial[] };

export function passosDaAbertura(passos: PassoDoTutorial[], temAlvo: (passo: PassoDoTutorial) => boolean) {
  const visiveis = passos.filter(temAlvo);
  return visiveis.length > 0 ? visiveis : passos.filter((passo) => !passo.requerAlvo);
}

export const TUTORIAIS: Record<TelaDoTutorial, TutorialDaTela> = {
  "visao-geral": {
    nome: "Visão geral",
    mascote: "/mascotes/mascote-bandeira.webp",
    passos: [
      { alvo: "primeiros-passos", titulo: "Seus primeiros passos.", texto: "Cada bloco desta tela diz o que fazer para enchê-lo, e o passo de agora leva a etiqueta Próximo passo. Os traços aqui marcam o que já foi feito.", mascote: "/mascotes/mascote-bandeira.webp" },
      { alvo: "estado-do-mes", titulo: "O mês em um número.", texto: "Quantos lançamentos do mês aberto já foram conciliados e quanto ainda está em aberto.", mascote: "/mascotes/mascote-comparando.webp" },
      { alvo: "atalhos", titulo: "Atalhos para o resto.", texto: "Extratos, conciliações, fechamentos e histórico, com o que mudou desde a última vez.", mascote: "/mascotes/mascote-caminhando.png" },
    ],
  },
  conciliacoes: {
    nome: "Conciliações",
    mascote: "/mascotes/mascote-caminhando.png",
    passos: [
      { alvo: "filtros", titulo: "Filtre a fila.", texto: "Veja só o que tem pendência, o que já está sem pendência ou os meses fechados.", mascote: "/mascotes/mascote-caminhando.png" },
      { alvo: "lista", titulo: "Sua fila de conciliações.", texto: "Cada par de folhas é um extrato do banco com o do sistema, na rodada que vale, agrupado pelo mês. Um clique mostra o resumo ao lado; dois abrem a comparação.", mascote: "/mascotes/mascote-lupa.png" },
      { alvo: "previa", titulo: "A conciliação escolhida.", texto: "A primeira que ainda tem pendência já vem aberta aqui: quanto foi conciliado, o que falta, a rodada e o mês. Clique em Abrir a comparação para continuar de onde parou.", mascote: "/mascotes/mascote-explicando.png" },
    ],
  },
  "nova-conciliacao": {
    nome: "Nova conciliação",
    mascote: "/mascotes/mascote-joinha.png",
    passos: [
      { alvo: "encaixe", titulo: "Encaixe os dois extratos.", texto: "Solte o do banco na folha da frente e o do sistema na de trás, do mesmo período.", mascote: "/mascotes/mascote-arquivo.png" },
      { alvo: "conciliar", titulo: "Concilie.", texto: "Com os dois arquivos, o botão libera. A comparação abre sozinha quando terminar.", mascote: "/mascotes/mascote-joinha.png" },
    ],
  },
  comparacao: {
    nome: "Comparação",
    mascote: "/mascotes/mascote-lupa.png",
    passos: [
      { alvo: "rodadas", titulo: "As rodadas até o fechamento.", texto: "Cada número é um extrato do sistema conciliado com este do banco; o escuro é o que está na tela. Clique num para abrir aquela rodada. A bandeira leva ao fechamento e diz quanto falta.", mascote: "/mascotes/mascote-apresenta.png" },
      { alvo: "resumo", titulo: "O resumo antes da lista.", texto: "Cada categoria diz quantos lançamentos caíram nela e quanto valem. Clique numa para ver só essas linhas.", mascote: "/mascotes/mascote-explicando.png" },
      { alvo: "filtros", titulo: "Escolha o que ver.", texto: "Os filtros mostram tudo, só as pendências ou só o que já foi justificado.", mascote: "/mascotes/mascote-lupa.png" },
      { alvo: "conferida", titulo: "Marque o que você já olhou.", texto: "A coluna Visto é sua: marque as divergências que já conferiu. As conciliadas não precisam.", mascote: "/mascotes/mascote-joinha.png" },
      { alvo: "painel", titulo: "Lançamento em foco", texto: "Passe o mouse sobre uma linha. O detalhe da linha aparece aqui.", mascote: "/mascotes/mascote-lupa.png" },
      { alvo: "painel", titulo: "Fixado", texto: "Clique numa linha para fixar.", mascote: "/mascotes/mascote-lupa.png" },
      { alvo: "justificar", requerAlvo: true, titulo: "Justificar", texto: "Clique em Justificar e escreva o motivo. A decisão vai para o fechamento.", mascote: "/mascotes/mascote-explicando.png" },
      { alvo: "painel", titulo: "Abrir detalhe", texto: "Clique em Abrir detalhe ou dê um duplo clique na linha. O detalhe abre ao lado, sem sair da comparação.", mascote: "/mascotes/mascote-dupla.png" },
    ],
  },
  divergencia: {
    nome: "Divergência",
    mascote: "/mascotes/mascote-lupa.png",
    passos: [
      { alvo: "lados", titulo: "Banco de um lado, sistema do outro.", texto: "A diferença aparece entre os dois. É o sistema que diverge do banco, nunca o contrário.", mascote: "/mascotes/mascote-dupla.png" },
      { alvo: "causa", titulo: "O provável motivo.", texto: "Confira o motivo e decida: marque como conferida ou justifique. A decisão vai para o fechamento.", mascote: "/mascotes/mascote-lupa.png" },
    ],
  },
  extratos: {
    nome: "Extratos",
    mascote: "/mascotes/mascote-arquivo.png",
    passos: [
      { alvo: "filtros", titulo: "Ache o que pede atenção.", texto: "Os filtros mostram o que tem pendência, problema na leitura ou ainda está sem par.", mascote: "/mascotes/mascote-dupla.png" },
      { alvo: "arquivos", titulo: "Um maço por conciliação.", texto: "Cada maço junta o extrato do banco e os do sistema do mês. Clique para espalhar as folhas: a versão em uso fica na ponta.", mascote: "/mascotes/mascote-arquivo.png" },
      { alvo: "painel", titulo: "A conciliação, ou o arquivo.", texto: "No maço, abra a conciliação do mês. Numa folha, veja o que aconteceu com aquele arquivo.", mascote: "/mascotes/mascote-lupa.png" },
    ],
  },
  historico: {
    nome: "Histórico",
    mascote: "/mascotes/mascote-sentado.png",
    passos: [
      { alvo: "grafico", titulo: "Como os meses andaram.", texto: "O gráfico mostra a taxa de conciliação automática de cada mês.", mascote: "/mascotes/mascote-sentado.png" },
      { alvo: "lista", titulo: "Tudo o que foi conciliado.", texto: "Cada conciliação é um par de folhas, agrupadas pelo mês do extrato. Clique numa para ver os detalhes ao lado; dois cliques abrem a comparação.", mascote: "/mascotes/mascote-lupa.png" },
      { alvo: "previa", titulo: "As rodadas de cada conciliação.", texto: "Ao lado, o que foi conciliado na rodada que vale e cada execução que ela teve, com as anteriores e as refeitas.", mascote: "/mascotes/mascote-explicando.png" },
    ],
  },
  fechamentos: {
    nome: "Fechamentos",
    mascote: "/mascotes/mascote-comemorando.png",
    passos: [
      { alvo: "meses", titulo: "Um cartão por mês.", texto: "A cor e a porcentagem mostram quanto já foi conciliado. Escolha o mês que quer fechar.", mascote: "/mascotes/mascote-apresenta.png" },
      { alvo: "painel", titulo: "O que falta para fechar.", texto: "Os passos que faltam, o relatório em PDF e o botão de fechar o mês aparecem aqui.", mascote: "/mascotes/mascote-comemorando.png" },
    ],
  },
  empresas: {
    nome: "Empresas",
    mascote: "/mascotes/mascote-apresenta.png",
    passos: [
      { alvo: "lista", titulo: "Suas empresas clientes.", texto: "Cada linha é uma empresa da conta. Busque pelo nome ou pelo CNPJ e escolha uma para ver os dados dela.", mascote: "/mascotes/mascote-apresenta.png" },
      { alvo: "previa", titulo: "A empresa escolhida.", texto: "Aqui ficam o CNPJ, a data do cadastro e o botão para abrir a empresa.", mascote: "/mascotes/mascote-explicando.png" },
      // nas abas, que ficam à vista nas duas: o tutorial abre só com os passos da aba aberta, e este leva à outra
      { alvo: "filtros", titulo: "Quem trabalha com você.", texto: "Na aba Equipe ficam as pessoas da conta e os convites que ainda não foram aceitos. Para ver os passos da outra aba, abra-a e use Ajuda › Rever o tutorial.", mascote: "/mascotes/mascote-apresenta.png" },
      { alvo: "pessoa", titulo: "O que cada um pode fazer.", texto: "Escolha uma pessoa para ver o papel dela. O administrador troca papéis e remove acessos por aqui.", mascote: "/mascotes/mascote-explicando.png" },
    ],
  },
  configuracoes: {
    nome: "Configurações",
    mascote: "/mascotes/mascote-laptop.png",
    passos: [
      { alvo: "tolerancia", titulo: "A sua regra da conciliação.", texto: "A tolerância diz até quantos dias de diferença entre o banco e o sistema, para mais ou para menos, dois lançamentos ainda são conciliados. Vale a partir da próxima conciliação.", mascote: "/mascotes/mascote-laptop.png" },
      { alvo: "fonte-da-verdade", titulo: "O banco é a referência.", texto: "Toda divergência aparece como o sistema divergindo do banco. É no sistema que se corrige.", mascote: "/mascotes/mascote-explicando.png" },
    ],
  },
};

/** A tela do tutorial pelo endereço; null onde não há tutorial (relatório, assinatura, 404). */
export function telaDoCaminho(caminho: string): TelaDoTutorial | null {
  const partes = caminho.split(/[?#]/)[0].split("/").filter(Boolean);
  if (partes[0] === "visao-geral") return "visao-geral";
  if (partes[0] === "dashboard") return "conciliacoes";
  if (partes[0] === "extratos") return "extratos";
  if (partes[0] === "historico") return "historico";
  if (partes[0] === "fechamentos" && partes.length === 1) return "fechamentos";
  if (partes[0] === "empresas" && partes.length === 1) return "empresas";
  if (partes[0] === "conciliacoes") {
    if (partes[1] === "nova") return "nova-conciliacao";
    if (partes.length === 2) return "comparacao";
    if (partes.length === 3) return "divergencia";
  }
  return null;
}
