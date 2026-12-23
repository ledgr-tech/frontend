/**
 * As Novidades do Ledgr (`/novidades`): o que mudou no app, contado ao cliente em edições mensais. Escritas aqui,
 * sem editor: uma nota nova é um commit. Só front: o backend não tem changelog.
 *
 * Como escrever uma nota (o modelo aprovado em 09/12/2026). Toda nota tem as mesmas partes, na mesma ordem:
 * 1. De onde veio (`origem`): pedido de cliente (um cliente pediu ou reclamou da falta), nova função (ideia do
 *    time, sem pedido direto) ou correção identificada (algo funcionava errado e foi consertado). É o filtro.
 * 2. Data e tela (`data`, `tela`): o dia em que entrou em produção e o nome da tela como está no menu.
 * 3. Título (`titulo`): o que a pessoa consegue fazer agora, começando pelo verbo. Até 60 caracteres.
 * 4. Texto (`texto`): duas ou três frases: como era antes (se ajudar), o que muda e o ganho. Até 60 palavras.
 * 5. Como usar (`passos`): até 3 passos, cada um com uma ação. Botões entre aspas, como aparecem na tela.
 *    Omita se a mudança aparece sozinha.
 * 6. Para quem (`quem`): só quando não vale para todos os papéis.
 * 7. Imagem da tela (`figura`, `legenda`): a parte da tela onde mudou, do app de verdade (a figura da Central
 *    de ajuda); sem ela, uma ilustração só com as classes do app. A legenda diz o que olhar nela.
 * 8. Links (`tela.caminho`, `ajuda`): sempre "Abrir em <Tela>"; "Como funciona" só se a Central já tiver a seção.
 *
 * Antes de publicar:
 * - Só entra o que o cliente nota no dia a dia. Refatoração, teste e infraestrutura ficam de fora.
 * - Só o que já está em produção (na `main`). Nada atrás de flag desligada.
 * - Fale com "você", em frases curtas e voz ativa.
 * - Nenhum nome técnico: nada de endpoint, PR, flag ou nome de componente.
 * - Números e exemplos como a pessoa digita: 1.183,90 e 13/10.
 * - Uma nota por mudança. Duas mudanças pequenas na mesma tela podem virar uma.
 * - A abertura da edição liga as notas numa frase, em itálico.
 * - Leia em voz alta: se tropeçar, reescreva.
 *
 * `novidades.test.ts` falha se uma nota passar dos limites, apontar para uma seção da Central que não existe ou
 * para uma tela fora do app.
 */

export type Origem = "pedido" | "funcao" | "correcao";

export const ORIGENS: Record<Origem, { rotulo: string; filtro: string }> = {
  pedido: { rotulo: "Pedido de cliente", filtro: "Pedidos de clientes" },
  funcao: { rotulo: "Nova função", filtro: "Novas funções" },
  correcao: { rotulo: "Correção identificada", filtro: "Correções" },
};

/** As ilustrações estáticas do protótipo (`Figura.dc.html`): só classes do app, linhas anônimas, nenhum valor inventado. */
export type Ilustracao = "lote" | "soma" | "saldo" | "busca" | "topo" | "nome" | "mes";

/**
 * A imagem da nota, em ordem de preferência: a figura de uma seção da Central (`<pagina>#<funcao>`, a réplica
 * real do app, `FiguraDaTela`); uma ilustração estática; ou a captura da tela inteira que a Central já usa de capa.
 */
export type Figura = { central: string } | { ilustracao: Ilustracao } | { captura: string };

export type Novidade = {
  id: string;
  origem: Origem;
  /** AAAA-MM-DD: o dia em que entrou em produção. */
  data: string;
  titulo: string;
  texto: string;
  passos?: string[];
  quem?: string;
  /** `caminho` é o antigo, sem empresa: `app/(sem-empresa)` leva à última empresa usada. */
  tela: { nome: string; caminho: string };
  figura: Figura;
  legenda: string;
  /** /ajuda/<pagina>#<funcao>, só quando a seção existe. */
  ajuda?: string;
};

export type Edicao = {
  id: string;
  /** AAAA-MM-DD: o dia da publicação. */
  data: string;
  numero: number;
  titulo: { inicio: string; destaque: string };
  abertura: string;
  telas: string[];
  /** A tela da janela da capa, quando esta é a edição mais nova. */
  capa: { imagem: string; alt: string; frase: string };
  novidades: Novidade[];
};

const ALT_DA_COMPARACAO = "A comparação de uma conciliação, com o extrato do banco e o do sistema lado a lado.";

// ponytail: escrita à mão, em ordem de data; ordenarPorData garante a ordem na tela
export const EDICOES: Edicao[] = [
  {
    id: "2026-12-13",
    data: "2026-12-13",
    numero: 4,
    titulo: { inicio: "Aceitar o valor do banco,", destaque: "fechar com os saldos" },
    abertura:
      "Menos cliques na comparação: aceite o valor do banco na própria linha, comece pelo que pesa mais e feche o mês com os saldos no relatório.",
    telas: ["Conciliações", "Extratos", "Fechamentos"],
    capa: {
      imagem: "/ajuda/comparacao.webp",
      alt: ALT_DA_COMPARACAO,
      frase: "Aceitar o valor do banco e começar pelo maior valor em aberto: o que mudou na comparação.",
    },
    novidades: [
      {
        id: "aceitar-valor-do-banco",
        origem: "funcao",
        data: "2026-12-13",
        titulo: "Aceite o valor do banco direto na comparação",
        texto:
          "Quando o valor do sistema está errado e o do banco está certo, você não precisa mais justificar a diferença. Aceite o valor do banco na linha, e ela conta como resolvida no fechamento. Se a aprovação estiver ligada, o aceite espera o administrador ou o gestor.",
        passos: [
          "Na comparação, clique numa linha marcada “Valor diverge”.",
          "No painel ao lado, clique em “Aceitar valor do banco”.",
          "Escreva uma observação, se quiser, e clique em “Confirmar”.",
        ],
        tela: { nome: "Conciliações", caminho: "/dashboard" },
        // a figura da Central (comparacao#painel) foi gravada antes do botão: a captura mostra a comparação inteira
        figura: { captura: "/ajuda/comparacao.webp" },
        legenda: "A comparação: o botão fica no painel da linha que diverge no valor.",
      },
      {
        id: "maior-valor-em-aberto",
        origem: "funcao",
        data: "2026-12-13",
        titulo: "Comece a comparação pelo maior valor em aberto",
        texto:
          "Para fechar o mês, o que pesa mais vem primeiro. Com um clique, a comparação põe no topo as linhas com o maior valor ainda em aberto, e as conciliadas vão para o fim. Clique de novo para voltar à ordem por data.",
        passos: ["Abra uma conciliação.", "Clique em “Maior valor em aberto primeiro”, acima da tabela."],
        tela: { nome: "Conciliações", caminho: "/dashboard" },
        // a figura da Central (comparacao#filtros) foi gravada antes do botão da ordem nova
        figura: { central: "comparacao#filtros" },
        legenda: "Os filtros acima da tabela: o botão da ordem nova fica junto deles.",
      },
      {
        id: "anterior-e-proxima",
        origem: "funcao",
        data: "2026-12-13",
        titulo: "Passe de uma linha à outra sem fechar o painel",
        texto:
          "Com uma linha aberta no painel ao lado da comparação, você vai para a seguinte ou volta para a anterior sem procurar na tabela. O painel mostra em que linha você está, na ordem e no filtro da tela.",
        passos: ["Clique numa linha da comparação.", "No painel, use “Anterior” e “Próxima”."],
        tela: { nome: "Conciliações", caminho: "/dashboard" },
        figura: { central: "comparacao#painel" },
        legenda: "O painel da linha, ao lado da comparação.",
        ajuda: "/ajuda/comparacao#painel",
      },
      {
        id: "extratos-nao-conciliados",
        origem: "funcao",
        data: "2026-12-13",
        titulo: "Veja só as conciliações incompletas",
        texto:
          "Em Extratos, o filtro “Incompletos” mostra só as conciliações em que falta o arquivo do banco ou o do sistema, ou que ainda não foram feitas. Quando não sobra nenhum, a tela avisa que todo extrato já tem o seu par.",
        passos: ["Abra Extratos.", "Clique em “Incompletos”."],
        tela: { nome: "Extratos", caminho: "/extratos" },
        figura: { central: "extratos#filtros" },
        legenda: "Os filtros de Extratos, com “Incompletos”.",
        ajuda: "/ajuda/extratos#filtros",
      },
      {
        id: "saldos-no-relatorio",
        origem: "funcao",
        data: "2026-12-13",
        titulo: "Confira os saldos finais no relatório do fechamento",
        texto:
          "O relatório do fechamento, na tela e no PDF, agora mostra em cada conta o saldo final do banco, o do sistema e se os dois batem. Assim você confere o fim do mês de cada conta sem abrir a conciliação.",
        tela: { nome: "Fechamentos", caminho: "/fechamentos" },
        figura: { central: "fechamentos#relatorio" },
        legenda: "O relatório do fechamento de um mês.",
        ajuda: "/ajuda/fechamentos#relatorio",
      },
      {
        id: "rascunho-da-justificativa",
        origem: "correcao",
        data: "2026-12-13",
        titulo: "Sua justificativa não some ao mudar a largura da janela",
        texto:
          "Antes, se a janela ficasse mais estreita enquanto você escrevia uma justificativa no painel da comparação, o texto se perdia. Agora o rascunho fica guardado e volta quando o painel reaparece.",
        tela: { nome: "Conciliações", caminho: "/dashboard" },
        figura: { central: "comparacao#painel" },
        legenda: "O painel da linha, onde você escreve a justificativa.",
        ajuda: "/ajuda/comparacao#justificar",
      },
      {
        id: "csv-cortado",
        origem: "correcao",
        data: "2026-12-13",
        titulo: "Saiba antes de enviar se o CSV veio cortado",
        texto:
          "Um CSV baixado pela metade passava como pronto e só dava erro depois. Agora a importação aponta a linha com colunas faltando e pede para baixar o arquivo de novo. No celular, o aviso cabe na tela sem rolar para o lado.",
        tela: { nome: "Conciliações", caminho: "/conciliacoes/nova" },
        figura: { captura: "/ajuda/nova-conciliacao.webp" },
        legenda: "A nova conciliação, onde você envia os extratos.",
        ajuda: "/ajuda/nova-conciliacao#enviar",
      },
      {
        id: "pdf-do-fechamento",
        origem: "correcao",
        data: "2026-12-13",
        titulo: "Imprima o fechamento em A4 sem texto por cima",
        texto:
          "No PDF do fechamento em A4, o atalho “Pular para o conteúdo” saía impresso sobre a descrição de um lançamento. Ele não aparece mais na impressão.",
        tela: { nome: "Fechamentos", caminho: "/fechamentos" },
        figura: { central: "fechamentos#relatorio" },
        legenda: "O relatório do fechamento, como sai no PDF.",
        ajuda: "/ajuda/fechamentos#relatorio",
      },
    ],
  },
  {
    id: "2026-12",
    data: "2026-12-01",
    numero: 3,
    titulo: { inicio: "Achar na conciliação,", destaque: "corrigir a empresa" },
    abertura:
      "Um mês de ajustes finos: achar um lançamento sem rolar a comparação inteira e deixar o cadastro da empresa do jeito certo.",
    telas: ["Conciliações", "Empresas"],
    capa: {
      imagem: "/ajuda/comparacao.webp",
      alt: ALT_DA_COMPARACAO,
      frase: "Buscar dentro da conciliação e corrigir a razão social: o que mudou este mês.",
    },
    novidades: [
      {
        id: "busca-na-conciliacao",
        origem: "funcao",
        data: "2026-12-01",
        titulo: "Busque dentro da conciliação e esconda o que já conferiu",
        texto:
          "Para achar um lançamento, você não precisa mais rolar a comparação inteira. Digite uma palavra da descrição, um valor ou uma data, e só as linhas que batem ficam na tela. Para focar no que falta, esconda as linhas que você já conferiu.",
        passos: [
          "Abra uma conciliação.",
          "Digite em “Buscar nesta conciliação” uma palavra, um valor (1.183,90) ou uma data (13/10).",
          "Marque “Ocultar conferidas” para esconder o que você já conferiu.",
        ],
        tela: { nome: "Conciliações", caminho: "/dashboard" },
        // a figura da Central (comparacao#filtros) mostra só os filtros, sem a busca nem "Ocultar conferidas"
        figura: { ilustracao: "busca" },
        legenda: "A busca da conciliação e a opção de ocultar as conferidas.",
        ajuda: "/ajuda/comparacao#filtros",
      },
      {
        id: "razao-social",
        origem: "funcao",
        data: "2026-12-01",
        titulo: "Corrija a razão social de uma empresa cliente",
        texto:
          "Se a razão social de uma empresa mudou ou foi cadastrada errada, agora você corrige no painel da empresa. A busca de Empresas acha a empresa pelo nome de exibição e pela razão social.",
        passos: [
          "Em Empresas, clique na empresa.",
          "No painel ao lado, clique em “Editar razão social”.",
          "Escreva a razão social e clique em “Salvar”.",
        ],
        quem: "Para o administrador e o gestor.",
        tela: { nome: "Empresas", caminho: "/empresas" },
        figura: { ilustracao: "nome" },
        legenda: "O painel da empresa, com o nome de exibição e a razão social.",
        ajuda: "/ajuda/empresas#razao-social",
      },
    ],
  },
  {
    id: "2026-11",
    data: "2026-11-27",
    numero: 2,
    titulo: { inicio: "Justificar em lote,", destaque: "somar na hora" },
    abertura:
      "Novembro foi de pedidos de clientes na comparação: marcar várias divergências, ver a soma delas, comparar os saldos e justificar tudo de uma vez.",
    telas: ["Conciliações", "Empresas", "Fechamentos"],
    capa: {
      imagem: "/ajuda/comparacao.webp",
      alt: ALT_DA_COMPARACAO,
      frase: "Justificar em lote e somar na hora: o que mudou na comparação em novembro.",
    },
    novidades: [
      {
        id: "atalho-do-fechamento",
        origem: "funcao",
        data: "2026-11-27",
        titulo: "Feche o mês e comece o próximo com menos cliques",
        texto:
          "Em Fechamentos, as ações do mês ficam logo abaixo da barra de progresso. Na comparação, quando não sobra pendência, “Ir para o fechamento” leva direto ao mês. Com o mês fechado, o botão para começar o mês seguinte fica ao lado de “Ver o fechamento”.",
        tela: { nome: "Fechamentos", caminho: "/fechamentos" },
        figura: { central: "fechamentos#o-que-falta" },
        legenda: "O cartão do mês, com as ações logo abaixo do progresso.",
        ajuda: "/ajuda/fechamentos#fechar",
      },
      {
        id: "justificar-em-lote",
        origem: "pedido",
        data: "2026-11-23",
        titulo: "Justifique várias divergências de uma vez",
        texto:
          "Quando várias linhas divergem pelo mesmo motivo, você não precisa mais justificar uma por uma. Marque as linhas na comparação, escreva o motivo uma vez e ele vale para todas.",
        passos: [
          "Na comparação, marque a caixa de cada divergência.",
          "Na faixa da seleção, clique em “Justificar as N linhas selecionadas” e escreva o motivo.",
          "Clique em “Justificar”.",
        ],
        tela: { nome: "Conciliações", caminho: "/dashboard" },
        figura: { central: "comparacao#justificar-em-lote" },
        legenda: "A faixa da seleção, com o botão que justifica as linhas marcadas.",
        ajuda: "/ajuda/comparacao#justificar-em-lote",
      },
      {
        id: "soma-das-selecionadas",
        origem: "pedido",
        data: "2026-11-23",
        titulo: "Veja na hora a soma das linhas marcadas",
        texto:
          "Ao marcar linhas, o Ledgr soma o banco e o sistema e mostra a diferença. Quando os dois lados batem, aparece “Fecha: a diferença zera”, e você sabe que aquelas linhas se compensam.",
        passos: [
          "Marque as divergências que você acha que se compensam.",
          "Confira a soma no painel da direita, ou na faixa do pé da tela no celular.",
        ],
        tela: { nome: "Conciliações", caminho: "/dashboard" },
        figura: { central: "comparacao#selecionar" },
        legenda: "O painel da comparação somando banco e sistema.",
        ajuda: "/ajuda/comparacao#selecionar",
      },
      {
        id: "saldo-do-sistema",
        origem: "pedido",
        data: "2026-11-23",
        titulo: "Compare o saldo do sistema com o do banco",
        texto:
          "Cada coluna da comparação mostra o saldo do seu extrato, quando o arquivo traz: o inicial no topo e o final no pé. Entre as duas, aparece a diferença dos saldos finais, ou “Saldos finais batem” quando ela é zero.",
        tela: { nome: "Conciliações", caminho: "/dashboard" },
        figura: { ilustracao: "saldo" },
        legenda: "Os saldos finais do banco e do sistema, lado a lado, com a diferença.",
        ajuda: "/ajuda/comparacao#saldo",
      },
      {
        id: "busca-do-topo",
        origem: "funcao",
        data: "2026-11-23",
        titulo: "Procure um lançamento em todas as conciliações",
        texto:
          "A busca do alto da tela procura em todas as conciliações da empresa, não só na que está aberta. Digite um valor, um fornecedor ou uma data e vá direto ao lançamento.",
        passos: ["Clique na busca do alto da tela, ou aperte Ctrl K (⌘K no Mac).", "Digite um valor, um fornecedor ou uma data e escolha o resultado."],
        tela: { nome: "Conciliações", caminho: "/dashboard" },
        figura: { ilustracao: "topo" },
        legenda: "A busca do alto da tela, com resultados de várias conciliações.",
      },
      {
        id: "nome-de-exibicao",
        origem: "pedido",
        data: "2026-11-23",
        titulo: "Dê à empresa o nome que você usa no dia a dia",
        texto:
          "A razão social nem sempre é o nome que você procura. Dê à empresa um nome mais curto, como a sigla da filial, e ele passa a aparecer no seletor do alto da tela, na lista e nos cabeçalhos.",
        passos: ["Em Empresas, clique na empresa e depois em “Editar nome”, no painel ao lado.", "Escreva o nome e clique em “Salvar”."],
        quem: "Para o administrador e o gestor.",
        tela: { nome: "Empresas", caminho: "/empresas" },
        figura: { ilustracao: "nome" },
        legenda: "O nome de exibição acima da razão social, no painel da empresa.",
        ajuda: "/ajuda/empresas#nome",
      },
      {
        id: "situacao-do-mes",
        origem: "correcao",
        data: "2026-11-23",
        titulo: "Mês com situação desconhecida não aparece mais aberto",
        texto:
          "Quando o Ledgr não conseguia ler a situação dos meses, Fechamentos podia mostrar um mês como aberto. Agora a tela avisa “Situação do mês indisponível”, e você não fecha nem concilia achando que está tudo em dia.",
        tela: { nome: "Fechamentos", caminho: "/fechamentos" },
        figura: { ilustracao: "mes" },
        legenda: "O aviso que aparece quando a situação do mês não pôde ser lida.",
      },
    ],
  },
  {
    id: "2026-10",
    data: "2026-10-30",
    numero: 1,
    titulo: { inicio: "Várias empresas,", destaque: "o mês num relance" },
    abertura:
      "A primeira edição junta o que chegou em outubro: o saldo do banco à vista, várias empresas numa conta só e o mês inteiro num cartão.",
    telas: ["Visão geral", "Empresas", "Nova conciliação", "Conciliações"],
    capa: {
      imagem: "/ajuda/visao-geral.webp",
      alt: "A Visão geral do Ledgr, com o mês aberto em blocos.",
      frase: "Várias empresas numa conta só e o mês num relance: o que mudou em outubro.",
    },
    novidades: [
      {
        id: "visao-geral-em-blocos",
        origem: "funcao",
        data: "2026-10-30",
        titulo: "Veja o mês aberto num só cartão",
        texto:
          "A Visão geral mostra quanto do mês aberto já foi conciliado, num anel, e quanto ainda está em aberto, com o saldo final do banco ao lado. Se houver pendências, “Revisar” leva direto a elas.",
        tela: { nome: "Visão geral", caminho: "/visao-geral" },
        figura: { central: "visao-geral#estado-do-mes" },
        legenda: "O cartão do mês, no alto da Visão geral.",
        ajuda: "/ajuda/visao-geral#estado-do-mes",
      },
      {
        id: "empresas-clientes",
        origem: "funcao",
        data: "2026-10-29",
        titulo: "Atenda várias empresas clientes numa conta só",
        texto:
          "Cada empresa cliente tem os próprios extratos, conciliações e fechamentos. Escolha a empresa no seletor do alto da tela e tudo passa a ser dela. A tela Empresas, no menu, lista todas.",
        passos: ["Clique no nome da empresa, no alto da tela.", "Escolha outra empresa na lista."],
        tela: { nome: "Empresas", caminho: "/empresas" },
        figura: { captura: "/ajuda/empresas.webp" },
        legenda: "A tela Empresas, com a lista das empresas clientes.",
        ajuda: "/ajuda/empresas#lista",
      },
      {
        id: "importar-via-ia",
        origem: "funcao",
        data: "2026-10-29",
        titulo: "Importe o relatório do sistema em PDF com a sua IA",
        texto:
          "Se o sistema de gestão só gera o relatório em PDF, use a IA que você já tem para transformá-lo no arquivo do Ledgr. Você confere as linhas num rascunho, e nada entra antes da sua confirmação.",
        passos: [
          "Na Nova conciliação, clique em “Importar via IA”.",
          "Clique em “Copiar prompt”, cole na sua IA e anexe o PDF.",
          "Envie o arquivo que a IA devolver e confira o rascunho.",
        ],
        tela: { nome: "Nova conciliação", caminho: "/conciliacoes/nova" },
        figura: { captura: "/ajuda/nova-conciliacao.webp" },
        legenda: "A Nova conciliação, onde fica o “Importar via IA”.",
        ajuda: "/ajuda/nova-conciliacao#importar-via-ia",
      },
      {
        id: "saldo-do-banco",
        origem: "funcao",
        data: "2026-10-19",
        titulo: "Veja o saldo do extrato do banco no Ledgr",
        texto:
          "Quando o arquivo do banco traz o saldo, o Ledgr mostra o inicial e o final na comparação, nos Extratos e nos Fechamentos. Assim você confere com o internet banking sem sair daqui.",
        tela: { nome: "Conciliações", caminho: "/dashboard" },
        // a figura do painel de Extratos foi gravada com um arquivo sem saldo: a da comparação mostra o saldo
        figura: { central: "comparacao#saldo" },
        legenda: "Na comparação, o saldo do extrato no pé de cada coluna.",
        ajuda: "/ajuda/comparacao#saldo",
      },
    ],
  },
];

/** Edições da mais nova para a mais antiga, e as notas de cada uma também (sem mudar a lista original). */
export function ordenarPorData(edicoes: Edicao[]): Edicao[] {
  const desc = <T extends { data: string }>(a: T, b: T) => b.data.localeCompare(a.data);
  return [...edicoes].sort(desc).map((e) => ({ ...e, novidades: [...e.novidades].sort(desc) }));
}

/**
 * A data da edição mais nova: é o que "Marcar como visto" guarda. Conta a publicação da edição, não a data da
 * nota (o dia em que a mudança entrou em produção), porque uma nota sai na edição seguinte e pode ter data
 * anterior à da última edição vista.
 */
// ponytail: uma nota acrescentada a uma edição já publicada não volta a contar como nova; publique-a na próxima edição
export function dataMaisNova(edicoes: Edicao[]): string | null {
  return edicoes.reduce<string | null>((max, e) => (max === null || e.data > max ? e.data : max), null);
}

/** As notas de uma edição publicada depois da data vista são novas; sem data vista, tudo é novo. Datas ISO comparam como texto. */
export function ehNova(edicao: Pick<Edicao, "data">, vistaEm: string | null): boolean {
  return vistaEm === null || edicao.data > vistaEm;
}

export function contarNaoVistas(edicoes: Edicao[], vistaEm: string | null): number {
  return edicoes.reduce((total, e) => total + (ehNova(e, vistaEm) ? e.novidades.length : 0), 0);
}

export function filtrarPorOrigem(novidades: Novidade[], origem: Origem | "tudo"): Novidade[] {
  return origem === "tudo" ? novidades : novidades.filter((n) => n.origem === origem);
}

/** Para o card do pedido: "N das M novidades destas edições começaram como pedido de cliente." */
export function contarPedidos(edicoes: Edicao[]): { pedidos: number; total: number } {
  const todas = edicoes.flatMap((e) => e.novidades);
  return { pedidos: todas.filter((n) => n.origem === "pedido").length, total: todas.length };
}
