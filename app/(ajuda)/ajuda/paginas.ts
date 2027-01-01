import { perguntasDisponiveis } from "@/lib/perguntas-para-a-ia";
import { COMERCIAL } from "@/lib/contatos";
import { RESUMO_DA_CONEXAO } from "@/lib/conexao-ia";
import { FECHAR_O_MES, idDaAjuda } from "./ajuda-contextual";
import type { TelaDoTutorial } from "@/lib/preferencias";

/**
 * A Central de ajuda (#171): uma página por tela do app, na ordem do menu, e em cada uma todas as
 * funcionalidades da tela, com o que fazem e como fazer. Escritas aqui, sem editor: mudar um texto é
 * um commit. Rascunho: o texto final passa pela revisão dos sócios. **negrito** marca o nome de um
 * botão ou opção como aparece na tela.
 *
 * As imagens são capturas do app com a conta e os dados de exemplo, em public/ajuda/.
 */
export type ImagemDaAjuda = { src: string; largura: number; altura: number };

export type FuncaoDaAjuda = {
  /** Também é a âncora da seção: /ajuda/<pagina>#<id>. */
  id: string;
  titulo: string;
  /** O que a funcionalidade faz. */
  faz: string;
  /** Como fazer, em passos. */
  passos?: string[];
  nota?: string;
  /** A figura da seção, em HTML (FiguraDaTela): o tamanho que `gravar.mjs --figuras` mostra, para reservar o espaço. */
  figura?: { largura: number; altura: number };
  /** O passo a passo com uma aba por IA (a página em destaque da conexão). */
  abas?: AbaDoPasso[];
  /** Colunas lado a lado, cada uma com título e texto. */
  itens?: { titulo: string; texto: string }[];
  /** Listas lado a lado, cada uma com título e frases (as perguntas para a IA, por tema). */
  grupos?: { titulo: string; frases: string[] }[];
  /** Cada passo "Pergunta: resposta" vira uma sanfona, dividido no primeiro ": ". */
  sanfona?: true;
  /** Um link para outra página da Central, no fim da seção. Fica fora do texto do assistente. */
  link?: { href: string; rotulo: string };
};

export type AbaDoPasso = {
  id: "chatgpt" | "claude" | "claude-code";
  rotulo: string;
  /** `comando` mostra embaixo o `claude mcp add` com o endereço do conector. */
  passos: { titulo: string; texto: string; certo: string; comando?: true }[];
};

export type PaginaDeAjuda = {
  id: string;
  titulo: string;
  /** Onde a tela fica no app, como a pessoa a encontra. */
  onde: string;
  /** Para que a tela serve, a frase de abertura. */
  serve: string;
  /** A tela inteira: capa do vídeo e referência da tela. */
  capa: ImagemDaAjuda;
  funcoes: FuncaoDaAjuda[];
  /** A tela tocando em HTML (demonstracao.tsx): o arquivo de public/ajuda/ que `gravar.mjs` gera; sem ele, a capa diz "em breve". */
  demonstracao?: string;
  /** No grupo "Destaque" do menu, acima das telas, e fora de anterior e próxima. */
  destaque?: true;
  /** Um vídeo feito em componente, no lugar da demonstração gravada e da capa. */
  video?: "conexao-ia";
};

// o primeiro passo do ChatGPT e do Claude é o mesmo
const COPIAR_O_ENDERECO = {
  titulo: "Copie o endereço no Ledgr",
  texto: "Abra **Configurações** (Ctrl e vírgula), vá em **Conexões** e clique em **Copiar** no Endereço do conector.",
  certo: "o botão mostra “Copiado”.",
};

export const PAGINAS: PaginaDeAjuda[] = [
  {
    id: "visao-geral",
    titulo: "Visão geral",
    onde: "Menu lateral › Visão geral",
    serve:
      "A primeira tela depois do login. Mostra como está o mês aberto e as pendências de agora.",
    capa: {
      src: "/ajuda/visao-geral.webp",
      largura: 1360,
      altura: 850,
    },
    demonstracao: "/ajuda/visao-geral.json",
    funcoes: [
      {
        id: "primeiros-passos",
        titulo: "Primeiros passos",
        faz: "Um roteiro com o caminho até o primeiro mês fechado. Cada passo se marca sozinho quando você o faz.",
        passos: [
          "Responda **Até quantos dias de diferença dois lançamentos ainda são conciliados?**: aceite o padrão em **Usar 2 dias** ou mude o número e salve.",
          "Clique em **Nova conciliação** e envie o extrato do banco e o do sistema.",
          "Clique em **Resolver as divergências** para conferir ou justificar o que não foi conciliado.",
          "Com o mês pronto, clique em **Fechar o mês** para ir a Fechamentos.",
        ],
        nota: "O roteiro some depois do primeiro mês fechado. Para tirá-lo antes, clique em **Já sei usar**.",
      },
      {
        id: "estado-do-mes",
        titulo: "O mês em um número",
        faz: "Quantos lançamentos do mês aberto já foram conciliados, num anel, e quanto ainda está em aberto. O saldo final do extrato do banco mais recente fica no bloco **Saldo do banco**, quando o arquivo traz.",
        passos: [
          "Leia o cartão do mês no topo. Para abrir a conciliação mais recente, clique nele em **Ver a conciliação**.",
          "Se houver divergências sem decisão, clique em **Revisar**, no bloco **Pendências**, para ir direto a elas.",
          "Se outro mês também estiver aberto, o cartão diz qual. Clique no nome dele para ir ao fechamento.",
        ],
        figura: { largura: 961, altura: 340 },
      },
      {
        id: "atalhos",
        titulo: "Atalhos e atividade recente",
        faz: "Os atalhos são **Extratos**, **Conciliações**, **Fechamentos** e **Histórico**, cada um com a sua situação. A tela mostra também a tendência da taxa de conciliação automática e, num bloco à parte, a **Atividade recente**: uma tabela com **Executada em**, **Arquivos** (banco × sistema, com o número da rodada), **Lançamentos** e **Conciliação automática**.",
        passos: [
          "Clique num atalho para abrir a tela.",
          "Em **Atividade recente**, clique em **Ver** para abrir a comparação daquela conciliação.",
          "Para ver as mais antigas, clique em **Ver histórico**: a tabela mostra só as mais recentes.",
        ],
        nota: "Quando não há pendência, a tela diz “Nenhuma pendência agora.”",
        figura: { largura: 485, altura: 687 },
      },
      // descomentar no dia em que o backend ligar ASSISTENTE_HABILITADO (#137)
      // {
      //   id: "assistente",
      //   titulo: "Fale com o Ledgr",
      //   faz: "Um assistente para tirar dúvidas de uso e sobre o mês aberto. Abre ao lado, em qualquer tela, pelo cartão **Fale com o Ledgr** no menu lateral.",
      //   passos: [
      //     "Clique em **Fale com o Ledgr**.",
      //     "Escolha uma pergunta sugerida, como **Como fecho o mês?**, ou escreva a sua, com até 500 caracteres.",
      //     "Leia a resposta. Quando vem da Central de ajuda, ela traz a marca de IA e as seções que usou, com link para abri-las.",
      //   ],
      //   nota: "Perguntas sobre os números do mês são respondidas pelo próprio Ledgr, com os dados da sua conta. As de como usar o app vão para a IA, que lê só os textos da Central de ajuda: a descrição dos seus lançamentos não é enviada. Se o assistente estiver indisponível, ele indica a Central de ajuda. Há um limite diário de perguntas.",
      // },
    ],
  },
  {
    id: "extratos",
    titulo: "Extratos",
    onde: "Menu lateral › Extratos",
    serve:
      "Todos os extratos que você enviou, do banco e do sistema, conciliados ou não.",
    capa: {
      src: "/ajuda/extratos.webp",
      largura: 1360,
      altura: 850,
    },
    demonstracao: "/ajuda/extratos.json",
    funcoes: [
      {
        id: "arquivos",
        titulo: "Os maços de cada mês",
        faz: "Cada conciliação é um maço: o extrato do banco e os do sistema do mês. A primeira folha do maço diz o mês, quantos lançamentos tem cada lado e quanto foi conciliado automaticamente. Ao clicar, as folhas se espalham logo abaixo: o banco à parte e as versões do sistema da primeira à **Em uso**, na ponta. As substituídas aparecem escurecidas, com o carimbo. Em **Agrupar por**, troque para nenhum grupo.",
        passos: [
          "Ache o mês pela primeira folha do maço; o selo embaixo diz se há pendência, problema na leitura ou se o mês está fechado.",
          "Clique no maço para ver a conciliação no painel e as folhas espalhadas; clique de novo para fechar (ou **Esc**).",
          "Clique numa folha para ver aquele arquivo. Num maço já conciliado, o duplo clique ou o toque duplo abre direto a conciliação.",
        ],
        figura: { largura: 613, altura: 624 },
      },
      {
        id: "filtros",
        titulo: "Filtrar os maços",
        faz: "Os filtros mostram todos os maços, só os que têm pendência num mês aberto, só os com problema na leitura ou só os incompletos, a que falta o banco ou o sistema.",
        passos: [
          "Escolha **Todos**, **Com pendência**, **Com problema** ou **Incompletos** no topo da lista.",
          "O número entre parênteses diz quantos maços há em cada filtro. **Com problema** olha o banco e o sistema em uso: uma versão já substituída não conta.",
        ],
        nota: "O filtro continua escolhido se você recarregar a página ou usar o Voltar do navegador.",
        figura: { largura: 993, altura: 82 },
      },
      {
        id: "painel",
        titulo: "O painel da conciliação e do arquivo",
        faz: "No maço, o painel mostra a conciliação do mês: quanto foi conciliado automaticamente, as pendências, o banco, o sistema em uso e as versões, com **Abrir a conciliação** (sempre a versão em uso) e **Enviar nova versão do sistema**, que só aparece com o mês aberto. Numa folha, mostra o arquivo: origem, período, lançamentos, quando foi enviado e conciliado, com qual arquivo e a tolerância. Nos arquivos do banco, também o saldo final e a data do saldo.",
        passos: [
          "Clique no maço para ver a conciliação, ou numa folha para ver o arquivo.",
          "Numa versão substituída, o painel diz qual a substituiu; clique em **Ver a versão em uso** para ir a ela.",
          "Veja as linhas que não puderam ser lidas, cada uma com o motivo, e volte pela **Conciliação de** do mês no alto do painel.",
          "Num arquivo ainda não conciliado, escolha o extrato do outro lado e clique em **Conciliar**. Se os períodos não tiverem nenhum dia em comum, ou se houver linhas não lidas, a tela avisa antes.",
        ],
        nota: "Quando o banco não manda o saldo no arquivo, o painel diz “Não informado no arquivo”, e não R$ 0,00.",
        figura: { largura: 344, altura: 724 },
      },
    ],
  },
  {
    id: "conciliacoes",
    titulo: "Conciliações",
    onde: "Menu lateral › Conciliações",
    serve:
      "A sua fila de trabalho: um par de folhas por extrato do banco, agrupado pelo mês, com as conciliações abertas primeiro e o resumo da escolhida ao lado.",
    capa: {
      src: "/ajuda/conciliacoes.webp",
      largura: 1360,
      altura: 850,
    },
    demonstracao: "/ajuda/conciliacoes.json",
    funcoes: [
      {
        id: "filtros",
        titulo: "Filtrar a fila",
        faz: "Mostra só o que tem pendência, só o que já está sem pendência, só os meses fechados ou todas.",
        passos: [
          "Escolha **Com pendência**, **Sem pendência**, **Mês fechado** ou **Todas** no topo da lista.",
          "Para achar uma conciliação, digite em **Buscar por arquivo ou mês** o nome do arquivo do banco ou do sistema, ou o mês (setembro). A busca vale dentro do filtro escolhido.",
          "Em **Agrupar por**, junte as folhas por **Mês**, por **Ano** ou em **Nenhum** grupo.",
          "Para ver tudo o que já rodou, clique em **Ver o histórico**.",
        ],
        nota: "O filtro continua escolhido se você recarregar a página ou usar o Voltar do navegador. A busca, não.",
        figura: { largura: 993, altura: 117 },
      },
      {
        id: "fila",
        titulo: "A fila",
        faz: "Cada par de folhas é um extrato do banco com a rodada que vale: o último extrato do sistema conciliado com ele. A barra mostra o que foi conciliado e o que diverge, e o selo diz quantas pendências ainda há.",
        passos: [
          "Clique numa folha para ver o resumo dela ao lado.",
          "Clique ou toque duas vezes para abrir direto a comparação.",
          "A lista abre com os meses mais recentes. Se houver outros, o topo da tela diz desde quando ela vale: para ver o resto, clique em **Carregar meses anteriores** no fim dela.",
          "Para começar outra, use **Nova conciliação** no menu lateral.",
        ],
      },
      {
        id: "previa",
        titulo: "O resumo da escolhida",
        faz: "Ao lado das folhas, o resumo da conciliação escolhida: quantos lançamentos foram conciliados, a barra com a legenda, a situação, a rodada e o mês. A primeira que ainda tem pendência já vem escolhida, para você continuar de onde parou; só nela aparecem também as **Conferidas**.",
        passos: [
          "Clique em **Abrir a comparação** para decidir as linhas.",
          "Corrigiu o sistema de gestão? Clique em **Enviar nova versão** para conciliar de novo com o mesmo extrato do banco.",
          "O link do mês leva ao fechamento dele.",
        ],
        nota: "Com o mês fechado, a nova versão não aparece: reabra o mês em **Fechamentos** para conciliar de novo.",
      },
    ],
  },
  {
    id: "nova-conciliacao",
    titulo: "Nova conciliação",
    onde: "Menu lateral › Nova conciliação",
    serve:
      "Você envia o extrato do banco e o extrato do sistema do mesmo período, e o Ledgr compara linha por linha.",
    capa: {
      src: "/ajuda/nova-conciliacao.webp",
      largura: 1360,
      altura: 850,
    },
    demonstracao: "/ajuda/nova-conciliacao.json",
    funcoes: [
      {
        id: "enviar",
        titulo: "Enviar os dois extratos",
        faz: "O extrato do banco vai na folha da frente e o extrato do sistema na de trás. Os dois precisam ser do mesmo período.",
        passos: [
          "Arraste ou escolha o extrato do banco: **OFX ou CSV** exportado do internet banking, até 4 MB.",
          "Arraste ou escolha o extrato do sistema: um **CSV** com data, descrição e valor.",
        ],
        nota: "O PDF não entra direto: para ele, use **Importar via IA**. O mês da conciliação é o do extrato do banco.",
        figura: { largura: 557, altura: 347 },
      },
      {
        id: "exportar-banco",
        titulo: "Exportar o extrato do banco",
        faz: "O arquivo que você envia na folha do banco sai do internet banking do seu banco. Cada banco tem a sua tela, mas o caminho é parecido.",
        passos: [
          "Entre no internet banking e abra a tela de **Extrato**.",
          "Escolha o período do mês inteiro, do primeiro ao último dia.",
          "Use a opção de **exportar** ou **baixar** e escolha o formato **OFX** ou **CSV**.",
          "Confira que o arquivo tem até 4 MB e envie na folha do banco.",
        ],
        nota: "O período do banco precisa ser o mesmo do relatório do sistema. Se o banco só oferece PDF, peça o OFX ou o CSV ao gerente.",
      },
      {
        id: "exportar-sistema",
        titulo: "Exportar o relatório do sistema de gestão",
        faz: "O arquivo da folha do sistema é o relatório de lançamentos do mesmo mês, com data, descrição e valor de cada lançamento.",
        passos: [
          "No sistema de gestão, abra o relatório de **lançamentos** (movimentação financeira) do mesmo período do extrato.",
          "Exporte em **CSV** e envie na folha do sistema.",
          "Se o sistema só gera **PDF**, siga **Importar o PDF do sistema via IA**, logo abaixo.",
        ],
        nota: "Se o CSV vier num formato que o Ledgr não reconhece, ele pede para você apontar as colunas.",
      },
      {
        id: "importar-via-ia",
        titulo: "Importar o PDF do sistema via IA",
        faz: "Quando o relatório do sistema só existe em PDF, você usa a IA que já tem (ChatGPT, Claude ou outra) para transformá-lo no arquivo do Ledgr. Nesta importação, o Ledgr não usa IA: ele só recebe o arquivo que você traz.",
        passos: [
          "Na Nova conciliação, clique em **Importar via IA**.",
          "Clique em **Copiar prompt**, cole na IA e anexe o PDF do relatório.",
          "Salve o que a IA devolver como arquivo JSON ou TXT, até 4 MB, e solte em **Arquivo que a IA devolveu**.",
          "Clique em **Importar e conferir**. Se o arquivo tiver erros, a tela lista cada um para você corrigir com a IA e enviar de novo.",
          "Em **Conferir a importação**, confira linha por linha: **Corrigir** (o lápis) muda a linha, **Remover** (a lixeira) pergunta **Remover** ou **Manter**, e **Acrescentar linha** põe o que faltou. Com mais de mil linhas, a tabela se divide em páginas: use **Próxima** e **Anterior** para conferir todas.",
          "No painel do lado, em **Confira antes de confirmar**, compare a quantidade, **Entradas**, **Saídas**, **Período** e **Saldo final do arquivo** com o relatório. Se o resumo ficar desatualizado, clique em **Atualizar resumo**.",
          "Clique em **Confirmar** e o número de lançamentos, por exemplo **Confirmar 42 lançamentos**, e envie o extrato do banco: o sistema já vem pronto, só falta o banco. Depois, **Conciliar extratos**.",
          "Para desistir, clique em **Descartar importação** e confirme em **Descartar de vez**. **Voltar** mantém o rascunho.",
        ],
        nota: "Nada entra no Ledgr antes de você confirmar, e a conferência final é sua: confira as linhas com o relatório original. O rascunho não confirmado expira: a data está no painel do lado, em **Rascunho · vale até**.",
      },
      {
        id: "conciliar",
        titulo: "Conciliar",
        faz: "Com os dois arquivos, o botão libera. A comparação abre sozinha quando a conciliação termina.",
        passos: [
          "Clique em **Conciliar extratos**.",
          "Espere a comparação abrir. Se os períodos dos dois extratos não tiverem nenhum dia em comum, ou se alguma linha não puder ser lida, a tela avisa antes: **Voltar para corrigir**, **Conciliar mesmo assim** ou **Continuar com linhas válidas**.",
        ],
        figura: { largura: 362, altura: 64 },
      },
      {
        id: "apontar-colunas",
        titulo: "Apontar as colunas do CSV",
        faz: "Quando um CSV chega num formato que o Ledgr não reconhece, aparece **Importação interrompida**. Nada foi enviado ainda: você diz qual coluna é qual, e o arquivo é reescrito no seu navegador.",
        passos: [
          "Veja a tabela **Colunas encontradas no arquivo**: a coluna do arquivo, como o Ledgr a interpretou, a primeira linha e a situação.",
          "Clique em **Apontar as colunas**. Se o arquivo é o errado, clique em **Subir outro arquivo**.",
          "Em **De quais colunas o Ledgr precisa**, marque cada coluna como **Data**, **Histórico**, **Valor** ou **Ignorar**. Com débito e crédito em colunas separadas, marque as duas como **Valor**.",
          "Confira a prévia **Como o Ledgr vai ler**: as 4 primeiras linhas, quantas estão prontas para conciliar e quantas ficam de fora, cada uma com o motivo. **Copiar lista** leva todas, para você corrigir no arquivo.",
          "Clique em **Confirmar mapeamento**. A conciliação continua de onde parou.",
        ],
        nota: "As linhas que ficam de fora contam como não lidas, e o mês só fecha com ressalva. Linha de saldo ou total só conta se vier com data e valor. No próximo arquivo com o mesmo cabeçalho, as colunas já vêm com a sua última escolha: confira e, se precisar, mude antes de confirmar. Isso vale só neste navegador; em outro, você aponta as colunas de novo.",
      },
    ],
  },
  {
    id: "comparacao",
    titulo: "Comparação",
    onde: "Conciliações › clique numa conciliação",
    serve:
      "O banco e o sistema lado a lado, linha por linha. O extrato do banco é a fonte da verdade: é sempre o sistema que diverge do banco.",
    capa: {
      src: "/ajuda/comparacao.webp",
      largura: 1360,
      altura: 850,
    },
    demonstracao: "/ajuda/comparacao.json",
    funcoes: [
      {
        id: "resumo",
        titulo: "O resumo por categoria",
        faz: "As divergências por categoria: **Valor diverge na mesma data**, **Possível duplicidade**, **Mesmo valor em outra data**, **Sem correspondência** e **Tarifa bancária**, cada uma com quantas linhas e quanto valor ficou em aberto.",
        passos: [
          "Leia o resumo antes da lista.",
          "Clique numa categoria para ver só as linhas dela.",
        ],
        figura: { largura: 849, altura: 221 },
      },
      {
        id: "saldo",
        titulo: "Os saldos dos extratos",
        faz: "Cada coluna mostra o saldo do seu extrato, quando o arquivo traz: o inicial no topo e o final, com a data, no pé. Entre as duas colunas, no pé, aparece a diferença entre os saldos finais do banco e do sistema, ou “Saldos finais batem” quando ela é zero. No celular, os saldos finais e a diferença ficam numa faixa acima do resumo.",
        passos: ["Confira o saldo final do banco com o do internet banking.", "Se os saldos finais não batem, a diferença mostra quanto falta explicar."],
        nota: "Se há linhas não lidas, o saldo inicial depende delas. Quando os dois saldos são de datas diferentes, a tela avisa em vez de comparar.",
        figura: { largura: 845, altura: 59 },
      },
      {
        id: "filtros",
        titulo: "Filtrar e procurar",
        faz: "Os filtros mostram todas as linhas, só as pendências ou só as justificadas, com quantas há em cada um. A busca acha um lançamento desta conciliação pela descrição, pelo valor ou pela data.",
        passos: [
          "Escolha **Todos**, **Só revisão** ou **Justificadas** acima da tabela. Quando há linha com o valor do banco aceito, aparece também **Valor aceito**.",
          "Para ver só o que entrou ou só o que saiu, escolha **Entradas** ou **Saídas**. **Todas** volta a mostrar os dois.",
          "Para achar um lançamento, digite no campo **Descrição, valor ou data** uma palavra da descrição, um valor (1.183,90) ou uma data (13/10). A busca vale dentro do filtro escolhido.",
          "Clique no nome de uma coluna para ordenar por ela. **Data** e **Descrição** do lado do sistema e **Visto** não ordenam.",
          "Em **Padrão** ou **Compacta**, deixe as linhas mais espaçadas ou mais juntas.",
        ],
        nota: "O filtro e a ordem continuam ao abrir um lançamento e voltar, ou ao recarregar a página. A busca, não.",
        figura: { largura: 849, altura: 114 },
      },
      {
        id: "selecionar",
        titulo: "Selecionar linhas e somar",
        faz: "Selecione divergências para ver a soma do banco, a do sistema e a diferença entre elas. Serve, por exemplo, para ver se várias tarifas do banco fecham com um lançamento só do sistema.",
        passos: [
          "Marque a caixa de cada linha: à esquerda na tabela, no canto do cartão em telas estreitas. A caixa do topo, ou **Selecionar todas** nos cartões, marca todas as divergências do filtro, mesmo as que ainda não apareceram na tela. Numa lista grande, o nome nos cartões é **Selecionar todas as divergências do filtro**.",
          "Veja a soma no painel da direita. Em telas estreitas, ela aparece na faixa presa ao pé da tela.",
          "Quando os dois lados batem, aparece **Fecha: a diferença zera**.",
          "Clique em **Limpar seleção**, na faixa, para recomeçar.",
        ],
        nota: "Só as divergências aceitam seleção, justificadas ou não; as conciliadas e as com o valor do banco aceito ficam de fora. A seleção continua ao trocar de filtro, some ao trocar de rodada e não grava nada.",
        figura: { largura: 1132, altura: 448 },
      },
      {
        id: "justificar-em-lote",
        titulo: "Justificar várias linhas de uma vez",
        faz: "Justifique de uma vez as linhas selecionadas, com um texto só. Serve quando várias divergências têm o mesmo motivo, como as tarifas de um mês.",
        passos: [
          "Selecione as linhas, como em **Selecionar linhas e somar**.",
          "Na faixa da seleção, clique em **Justificar as N linhas selecionadas** e escreva o motivo. Um motivo pronto, como **Tarifa**, preenche o campo para você completar.",
          "Clique em **Justificar**. A tela diz quantas foram justificadas e, se alguma ficou de fora, por quê.",
        ],
        // no dia em que o backend ligar APROVACAO_JUSTIFICATIVAS_HABILITADA (#132), "recebe a nova" volta a ser "recebe a nova, menos a que já foi aprovada por quem aprova"
        nota: "Cada linha guarda a justificativa com o seu nome e o horário, e diz que foi justificada junto com outras. Uma linha que já tinha justificativa recebe a nova. Com o mês fechado ou numa rodada passada, o botão não aparece. Até 500 linhas por vez.",
        figura: { largura: 845, altura: 79 },
      },
      {
        id: "conferir",
        titulo: "Marcar como conferida",
        faz: "A coluna Visto é sua: marque as divergências que já olhou. As conciliadas não precisam.",
        nota: "Ocultar não muda as contagens dos filtros. Ao trocar de rodada ou de conciliação, a busca e o **Ocultar conferidas** voltam ao começo.",
        passos: [
          "Clique no círculo da coluna **Visto** na linha que você já olhou.",
          "Para ficar só com o que falta olhar, marque **Ocultar conferidas**, ao lado da contagem de conferidas.",
        ],
        figura: { largura: 849, altura: 179 },
      },
      {
        id: "painel",
        titulo: "Lançamento em foco",
        faz: "O painel da direita mostra data, descrição e valor de cada lado, com a diferença entre os dois.",
        passos: [
          "Passe o mouse sobre uma linha. O detalhe da linha aparece no painel.",
          "Clique numa linha para fixar. Clique nela de novo para soltar.",
        ],
        nota: "Em telas estreitas, passe o mouse sobre uma divergência para ver o balão ou clique na descrição para abrir a janela. Quando a tabela vira cartões, use o clique.",
        figura: { largura: 304, altura: 760 },
      },
      {
        id: "voltar-ao-topo",
        titulo: "Voltar ao topo do extrato",
        faz: "Volta ao início da comparação.",
        passos: ["Clique em **Voltar ao topo do extrato** no pé do painel."],
      },
      {
        id: "justificar",
        titulo: "Justificar",
        faz: "Uma divergência com explicação não precisa travar o fechamento. A decisão vai para o relatório do mês.",
        passos: [
          "Escolha uma divergência e clique em **Justificar** no painel. Em telas estreitas, clique na descrição da linha.",
          "Escreva o motivo, ou clique num motivo pronto, como **Tarifa**, e complete. Depois, clique em **Justificar**.",
          "Para voltar atrás, clique em **Desfazer justificativa** no mesmo lugar.",
        ],
        nota: "Fica no registro com o seu nome e o horário. Desfazer depois gera um novo registro. Um texto pela metade continua na linha enquanto a comparação está aberta.",
        figura: { largura: 278, altura: 683 },
      },
      {
        id: "revisao",
        titulo: "Revisar antes do fechamento",
        // no dia em que o backend ligar APROVACAO_JUSTIFICATIVAS_HABILITADA (#132), entra "quantas aguardam aprovação" antes dos saldos finais
        faz: "Quando nenhuma divergência espera decisão, um resumo aparece no topo da comparação: quantas foram justificadas e quanto somam, quantas têm o valor do banco aceito e como estão os saldos finais.",
        passos: [
          "Se você decidiu a última linha longe do topo, clique em **Ver a revisão**, na faixa do pé da tela.",
          "Em **Vale olhar de novo**, clique numa linha para abrir o detalhe. Aparecem ali as possíveis duplicidades justificadas e os motivos pouco claros, como “ok”.",
          "Clique em **Rever as justificadas** para ver todas na tabela. Se só houver valores aceitos, o botão é **Rever os valores aceitos**.",
          "Clique em **Ir para o fechamento** para seguir com o mês.",
        ],
        nota: "O resumo só ajuda a conferir: não muda nenhuma decisão nem impede o fechamento.",
      },
      {
        id: "explicar",
        titulo: "Explicar esta divergência",
        faz: "O Ledgr explica, em linguagem simples, por que a linha não foi conciliada.",
        passos: [
          "Escolha uma divergência e clique em **Explicar esta divergência** quando o botão aparecer. Em telas estreitas, abra o detalhe.",
          "Leia o provável motivo e confira no seu sistema de gestão antes de decidir.",
        ],
        nota: "A explicação ajuda a entender a divergência; quem decide é você.",
      },
      {
        id: "abrir-linha",
        titulo: "Abrir uma linha",
        faz: "Abre o detalhe da linha num painel ao lado, sem sair da comparação.",
        passos: [
          "Clique em **Abrir detalhe** no painel ou dê um duplo clique na linha.",
          "Para ver maior, clique em **Abrir em página inteira**.",
        ],
      },
      {
        id: "rodadas",
        titulo: "Rodadas e nova versão do sistema",
        faz: "Cada extrato do sistema conciliado com o mesmo extrato do banco vira uma rodada. A linha das rodadas mostra qual vale.",
        passos: [
          "Corrija o que divergiu no sistema de gestão e exporte um CSV novo.",
          "Clique em **Enviar nova versão**, no topo da comparação. Abre a tela com o extrato do banco mantido e a folha do sistema vazia.",
          "Solte o arquivo corrigido (CSV ou JSON) na folha do sistema e clique em **Conciliar de novo**. Só tem o PDF? **Gerar JSON com IA** dá o prompt.",
          "A comparação abre na rodada nova.",
        ],
        figura: { largura: 253, altura: 54 },
      },
      {
        id: "mes-fechado",
        titulo: "Quando o mês está fechado",
        faz: "Com o mês fechado, um aviso no topo diz que a comparação está só para leitura: conferir, justificar e enviar nova versão somem.",
        passos: [
          "Clique em **Ver o fechamento**.",
          "Reabra o mês em Fechamentos para mexer de novo.",
        ],
        figura: { largura: 841, altura: 83 },
      },
      // descomentar no dia em que o backend ligar AGRUPAMENTO_HABILITADO (#131)
      // {
      //   id: "agrupamento",
      //   titulo: "Agrupamento por soma",
      //   faz: "Quando um lançamento de um lado é a soma de vários do outro, como um lote pago de uma vez, os lançamentos aparecem juntos, sob uma linha que resume o lote, e já entram como conciliados.",
      //   passos: ["Os lançamentos do lote ficam seguidos na comparação, com o lançamento único primeiro."],
      //   nota: "O Ledgr agrupa automaticamente um lançamento de um lado com vários do outro quando a soma bate exatamente, ao centavo, e as datas estão dentro da tolerância de data da empresa. Não agrupa quando há mais de uma combinação possível, quando a soma tem diferença de um centavo que seja (tarifa, desconto, juros, retenção ou taxa de maquininha), quando os lançamentos têm sinais diferentes ou quando um pagamento individual do banco já foi conciliado com um lançamento do lote. Esses casos continuam como divergência para você justificar.",
      // },
      // descomentar no dia em que o backend ligar APROVACAO_JUSTIFICATIVAS_HABILITADA (#132)
      // {
      //   id: "aprovar-em-lote",
      //   titulo: "Aprovar ou rejeitar várias justificativas",
      //   faz: "O administrador e o gestor decidem várias justificativas aguardando aprovação de uma vez, sem abrir linha por linha.",
      //   passos: [
      //     "Selecione as linhas na caixa à esquerda, em qualquer filtro. **Aguardando aprovação** junta as que esperam, e a caixa do topo seleciona todas à vista.",
      //     "Na faixa da seleção, use os botões de aprovar ou rejeitar as selecionadas. Só vão as que aguardam aprovação. Rejeitar pede um motivo, opcional.",
      //   ],
      //   nota: "Vale até 500 linhas por vez.",
      // },
    ],
  },
  {
    id: "detalhe-da-linha",
    titulo: "Detalhe da linha",
    onde: "Comparação › duplo clique numa linha (abre ao lado)",
    serve:
      "Uma divergência de perto: o lançamento do banco, o do sistema, a diferença e o que você decidiu sobre ela.",
    capa: {
      src: "/ajuda/detalhe-da-linha.webp",
      largura: 1360,
      altura: 850,
    },
    demonstracao: "/ajuda/detalhe-da-linha.json",
    funcoes: [
      {
        id: "lados",
        titulo: "Banco de um lado, sistema do outro",
        // no dia em que o backend ligar APROVACAO_JUSTIFICATIVAS_HABILITADA (#132), o selo **Aguardando aprovação** volta à lista, antes de **Precisa de ajuste**
        faz: "Dois cartões: **Extrato do banco**, marcado **Fonte da verdade**, e **Extrato do sistema**, com o selo da situação: **Conciliado**, **Valor do banco aceito**, **Justificada** ou **Precisa de ajuste**. A descrição do lançamento é o título da tela.",
        passos: [
          "Compare o valor, a **Data do lançamento** e o **Tipo** (Crédito ou Débito) dos dois cartões.",
          "Veja no meio a diferença (Δ) entre os dois valores, ou **sem par** quando o lançamento só existe de um lado.",
          "Com o selo **Precisa de ajuste**, corrija no sistema de gestão o que estiver diferente do banco.",
        ],
        figura: { largura: 535, altura: 444 },
      },
      {
        id: "motivo",
        titulo: "O provável motivo",
        // ponytail: o texto de hoje, com a IA desligada em produção (o "Explicar" devolve o texto padrão do Ledgr).
        // No dia em que ela ligar (backend #140, depois da política revisada em #190/#197), volta este:
        //   faz: "Quando a conciliação roda, o Ledgr lê os dois lados de cada divergência e explica, em linguagem simples, por que a linha não foi conciliada.",
        //   passos: [
        //     "Abra a linha e leia a explicação, marcada como “Gerada por IA”.",
        //     "Se a explicação ainda não estiver pronta, clique em **Explicar esta divergência**.",
        //     "Confira no seu sistema de gestão antes de decidir.",
        //   ],
        //   nota: "Dados resumidos de cada divergência são enviados à OpenAI ao conciliar; linhas conciliadas não são. A IA explica; quem decide é você.",
        faz: "O Ledgr explica, em linguagem simples, por que a linha não foi conciliada.",
        passos: [
          "Abra a linha e clique em **Explicar esta divergência**.",
          "Leia o provável motivo e confira no seu sistema de gestão antes de decidir.",
        ],
        nota: "A explicação ajuda a entender a divergência; quem decide é você.",
        figura: { largura: 535, altura: 377 },
      },
      {
        id: "decidir",
        // o detalhe aceita o valor do banco e desfaz o aceite (#539); conferir, justificar e desfazer a justificativa ficam
        // na comparação (#370), que também aceita (#607), mas não desfaz o aceite
        titulo: "O que foi decidido",
        faz: "O detalhe mostra a decisão da linha e o histórico dela. Numa divergência de valor, você também aceita aqui o valor do banco. Conferir, justificar e desfazer a justificativa ficam na comparação.",
        passos: [
          "Veja no alto da tela se a linha está justificada ou com o valor do banco aceito.",
          "Se o valor do banco é o certo, clique em **Aceitar valor do banco**, escreva uma observação se quiser e clique em **Confirmar**. O mesmo botão aparece na comparação.",
          "Para voltar atrás, clique em **Desfazer aceite**, que só existe no detalhe.",
          "Abra o **Histórico do lançamento** para ver cada evento, quem fez e quando.",
          "Para conferir ou justificar, volte à comparação: o círculo da coluna **Visto** marca a linha, e **Justificar** e **Desfazer justificativa** ficam no painel dela. Em telas estreitas, clique na descrição da linha.",
        ],
        nota: "Com o mês fechado ou numa rodada passada, os botões do valor do banco não aparecem.",
      },
      // descomentar no dia em que o backend ligar APROVACAO_JUSTIFICATIVAS_HABILITADA (#132)
      // {
      //   id: "aprovacao",
      //   titulo: "Aprovar ou rejeitar uma justificativa",
      //   faz: "Quem justifica escreve o motivo, e a linha fica **aguardando aprovação**. O administrador e o gestor leem o motivo e decidem.",
      //   passos: [
      //     "Abra a linha aguardando aprovação e leia o motivo.",
      //     "Clique em **Aprovar** para aceitar, ou em **Rejeitar** para devolver a linha, com um motivo se quiser.",
      //     "Para voltar atrás numa aprovação, clique em **Desfazer aprovação…**.",
      //   ],
      //   nota: "Enquanto aguarda, a linha continua pedindo decisão e não conta como justificada. O analista vê que a justificativa aguarda e ainda pode desfazê-la, mas não aprova nem rejeita. Quem pode desfazer uma aprovação é decidido pelo Ledgr conforme o papel e quem aprovou.",
      // },
    ],
  },
  {
    id: "fechamentos",
    titulo: "Fechamentos",
    onde: "Menu lateral › Fechamentos",
    serve:
      "Onde você fecha o mês depois de conciliar e decidir as divergências, e onde sai o relatório para o contador.",
    capa: {
      src: "/ajuda/fechamentos.webp",
      largura: 1360,
      altura: 850,
    },
    demonstracao: "/ajuda/fechamentos.json",
    funcoes: [
      {
        id: "meses",
        titulo: "Um cartão por mês",
        faz: "A cor e a porcentagem mostram quanto do mês já foi conciliado, e o selo diz se está com pendência ou fechado.",
        passos: [
          "Filtre por **Todos**, **Prontos para fechar**, **Com pendência** ou **Fechados**.",
          "Em **Agrupar por**, deixe os meses juntos por **Ano** ou em **Nenhum** grupo.",
          "Clique no mês que quer fechar.",
          "Se a empresa tem muitos meses, os mais antigos vêm em **Carregar meses anteriores**, no fim da tela.",
        ],
        figura: { largura: 327, altura: 664 },
      },
      {
        id: "o-que-falta",
        titulo: "O que falta para fechar",
        faz: "Três conferências: **Extratos conciliados**, **Arquivos lidos por inteiro** e **Divergências decididas**.",
        passos: [
          "Veja o que ainda não está pronto no painel do mês.",
          "Clique em **Revisar pendências** para ir até elas.",
        ],
        figura: { largura: 630, altura: 790 },
      },
      FECHAR_O_MES,
      // descomentar no dia em que o backend ligar APROVACAO_JUSTIFICATIVAS_HABILITADA (#132)
      // {
      //   id: "aprovar-justificativas",
      //   titulo: "Aprovar as justificativas",
      //   faz: "Com a aprovação ligada, uma justificativa escrita fica **aguardando aprovação** até o administrador ou o gestor decidir. O mês não fecha enquanto houver alguma aguardando, nem com ressalva.",
      //   passos: [
      //     "No painel do mês, veja o passo **Aprovar as N justificativas**.",
      //     "Clique em **Aprovar as N justificativas** para aprovar todas de uma vez, ou em **Rejeitar…** para devolvê-las, com um motivo se quiser.",
      //     "Para decidir uma a uma, abra a conciliação pelo filtro **Aguardando aprovação**.",
      //   ],
      //   nota: "Só o administrador e o gestor aprovam e rejeitam. Uma justificativa rejeitada volta a ser divergência, com o motivo no histórico da linha. Em **Fechar mesmo assim** a ressalva não libera justificativa aguardando: aprove ou rejeite antes.",
      // },
      {
        id: "reabrir",
        titulo: "Reabrir o mês",
        faz: "Volta a permitir conferir, justificar e enviar nova versão do sistema.",
        passos: [
          "Abra o mês fechado.",
          "Clique em **Reabrir** com o nome do mês, por exemplo **Reabrir agosto**.",
          "Confira na janela o que muda e confirme no mesmo botão. O registro do fechamento sai da tela, e o PDF do relatório só volta quando você fechar o mês de novo.",
        ],
        figura: { largura: 630, altura: 762 },
      },
      {
        id: "relatorio",
        titulo: "Relatório para o contador",
        faz: "O resumo do mês, as divergências e como cada uma foi resolvida, em PDF ou em planilha.",
        passos: [
          "Para o PDF, abra um mês fechado e clique em **Baixar PDF**: ele só sai depois de fechar o mês.",
          "O relatório abre numa nova aba com a impressão do navegador. Escolha **Salvar como PDF**: o arquivo já vem com o mês e a empresa no nome.",
          "Para a planilha, clique em **Exportar CSV**, que também funciona com o mês aberto. Há um botão por conciliação, e o arquivo abre no Excel com os acentos certos.",
        ],
        figura: { largura: 286, altura: 203 },
      },
    ],
  },
  {
    id: "historico",
    titulo: "Histórico",
    onde: "Menu lateral › Histórico",
    serve: "Tudo o que já foi conciliado, mês a mês.",
    capa: {
      src: "/ajuda/historico.webp",
      largura: 1360,
      altura: 850,
    },
    demonstracao: "/ajuda/historico.json",
    funcoes: [
      {
        id: "grafico",
        titulo: "Como os meses andaram",
        faz: "O gráfico mostra a taxa de conciliação automática de cada mês: o que o Ledgr conciliou sozinho. O valor do banco que você aceita conta no total conciliado, não nela.",
        figura: { largura: 961, altura: 284 },
      },
      {
        id: "lista",
        titulo: "As conciliações",
        faz: "Cada conciliação é um par de folhas, a do banco e a do sistema, agrupadas pelo mês do extrato do banco. Cada folha mostra quanto foi conciliado automaticamente na rodada que vale, quantas pendências sobraram, quando rodou e as rodadas que teve.",
        passos: [
          "Filtre por **Todas** ou **Com pendência**.",
          "Clique numa folha para ver os detalhes ao lado; dois cliques abrem a comparação.",
          "Use as páginas no fim da lista para ver as mais antigas.",
          "Para levar tudo para uma planilha, clique em **Exportar histórico**. Com mais de uma página, o botão é **Exportar esta página** e leva só a que está aberta.",
        ],
        nota: "Com mais de uma página, as folhas não mostram as rodadas: outra página pode ter mais rodadas da mesma conciliação.",
      },
      {
        id: "rodadas",
        titulo: "As rodadas de uma conciliação",
        faz: "Ao lado das folhas fica a conciliação escolhida: quanto foi conciliado na rodada que vale, as pendências, a tolerância usada e cada execução que ela teve.",
        passos: [
          "Clique em **Abrir a comparação** para ver a rodada que vale.",
          "Numa rodada **Anterior**, ou com o selo **Vigência não confirmada**, clique em **Ver** para abrir aquela rodada.",
        ],
        nota: "**Vigência não confirmada** aparece quando o histórico tem mais de uma página, e esta sozinha não diz qual rodada vale: **Abrir a comparação** abre a que vale. Uma execução **Substituída** foi refeita depois com os mesmos arquivos: ela fica no histórico, mas só o resultado mais novo é guardado, então não abre.",
      },
    ],
  },
  {
    id: "empresas",
    titulo: "Empresas",
    onde: "Menu lateral › Empresas",
    serve: "As empresas clientes do seu escritório, o quanto do plano elas usam e o cadastro de novas.",
    capa: {
      src: "/ajuda/empresas.webp",
      largura: 1360,
      altura: 850,
    },
    demonstracao: "/ajuda/empresas.json",
    funcoes: [
      {
        id: "lista",
        titulo: "A lista das empresas",
        // no dia em que o backend ligar ACESSO_POR_EMPRESA_HABILITADO (#428), a última frase muda: o analista com acesso limitado vê só as liberadas
        faz: "Todas as empresas do escritório, com o CNPJ, a situação do mês e a marca **Ativa** na que você está usando. As favoritas vêm primeiro. Todas as pessoas do escritório veem todas elas.",
        passos: [
          "Abra **Empresas** no menu lateral.",
          "Procure a empresa pela busca, pela razão social ou pelo CNPJ, ou filtre pela situação do mês.",
          // com CNPJ_CONSULTA_HABILITADA ligada no backend, o painel diz também que o CNPJ foi verificado na Receita
          "Clique numa empresa para ver ao lado o CNPJ e quando ela foi cadastrada.",
          "Clique na estrela para marcar a empresa como favorita: ela passa a vir primeiro aqui e na janela de trocar de empresa.",
        ],
      },
      {
        id: "abrir",
        titulo: "Trocar de empresa",
        faz: "Cada empresa tem os próprios extratos, conciliações e fechamentos. Daqui, ou pelo botão com o nome da empresa no alto da tela, ao lado de **Avisos**, você muda de empresa.",
        passos: [
          "Clique na empresa e depois em **Abrir esta empresa**, ou dê dois cliques na linha dela.",
          "Você vai para a Visão geral dela. Outra aba do navegador continua na empresa em que estava.",
          "Na empresa que já está ativa, o botão é **Ir para a Visão geral**.",
        ],
        nota: "Pelo botão do alto da tela, a troca leva você à mesma tela na outra empresa. De uma comparação ou do detalhe de uma linha, você vai para Conciliações; de um relatório, para Fechamentos. A janela dele busca pelo nome, pela razão social ou pelo CNPJ e mostra 20 empresas por página.",
      },
      {
        id: "cadastrar",
        titulo: "Cadastrar uma empresa",
        faz: "O administrador e o gestor cadastram empresas pelo CNPJ. O analista vê a lista, mas não cadastra.",
        passos: [
          "Clique em **Adicionar empresa**.",
          "Digite o CNPJ e a razão social.",
          "Clique em **Cadastrar empresa**. A empresa nova abre na Visão geral.",
        ],
        nota: "Se o CNPJ já está no escritório, o Ledgr avisa. Com a consulta à Receita ligada, ele também recusa CNPJ que não existe ou não está ativo.",
      },
      {
        id: "nome",
        titulo: "Editar o nome de exibição",
        faz: "Dê à empresa um nome mais curto ou mais conhecido que a razão social. É esse nome que aparece no seletor do alto da tela, na lista e no cabeçalho das telas.",
        passos: [
          "Clique na empresa e depois em **Editar nome**, no painel ao lado.",
          "Escreva o nome, com até 120 caracteres, e clique em **Salvar**.",
          "Para voltar a mostrar a razão social, clique em **Voltar à razão social**, ou salve o campo vazio.",
        ],
        nota: "Só o administrador e o gestor editam o nome. A razão social continua no painel da empresa, e a busca acha a empresa pelos dois.",
      },
      {
        id: "razao-social",
        titulo: "Corrigir a razão social",
        faz: "Corrija a razão social cadastrada, por exemplo quando ela foi digitada errado ou mudou no contrato social.",
        passos: [
          "Clique na empresa e depois em **Editar razão social**, na linha Razão social do painel ao lado.",
          "Escreva a razão social e clique em **Salvar**.",
        ],
        nota: "Só o administrador e o gestor editam. A razão social não pode ficar vazia. Se a empresa tem nome de exibição, é ele que continua aparecendo no seletor e na lista.",
      },
      {
        id: "remover",
        titulo: "Remover uma empresa",
        faz: "O administrador e o gestor podem remover uma empresa cliente. Ela sai do seletor e das consultas na hora, mas os dados podem ser restaurados por 30 dias.",
        passos: [
          "Escolha a empresa na lista e clique em **Remover empresa**, no painel ao lado.",
          "Confira o nome, o CNPJ e as consequências. Para desistir, clique em **Cancelar**.",
          "Clique em **Confirmar remoção**. Se ela era a empresa aberta, o Ledgr abre outra empresa do escritório.",
        ],
        nota: "A empresa principal e a última empresa ativa não podem ser removidas. A remoção revoga as chaves de API e as conexões MCP da empresa e não devolve a franquia já usada no mês. Depois de 30 dias, os dados serão apagados.",
      },
      {
        id: "restaurar",
        titulo: "Restaurar uma empresa removida",
        faz: "Recupere a empresa e seus dados antes do prazo de apagamento. Só o administrador e o gestor têm acesso às empresas removidas.",
        passos: [
          "Clique em **Empresas removidas**, no alto da tela.",
          "Confira o nome, quem removeu e a data limite para restaurar.",
          "Clique em **Restaurar empresa**. Ela volta à lista e ao seletor.",
        ],
        nota: "A restauração precisa caber no limite de empresas do plano. Chaves de API e conexões MCP revogadas precisam ser criadas novamente. Se tentar cadastrar um CNPJ removido, o Ledgr orienta a restaurar a empresa existente.",
      },
      {
        id: "limite",
        titulo: "O limite do plano",
        faz: "Cada plano tem um número máximo de empresas, e a faixa embaixo da lista mostra quanto o escritório já usa.",
        passos: [
          "Veja a faixa, por exemplo **3 de 5 empresas**. Perto do limite, a tela avisa.",
          "No limite, o botão **Adicionar empresa** fica desligado.",
          `Para ter mais empresas, escreva para ${COMERCIAL}.`,
        ],
      },
      {
        id: "equipe",
        titulo: "A equipe",
        faz: "As pessoas com acesso ao escritório e o papel de cada uma: **Administrador**, **Gestor** ou **Analista**. O administrador e o gestor convidam pessoas. O administrador cancela qualquer convite; o gestor cancela só convites de analista. Só o administrador remove pessoas.",
        passos: [
          "Abra **Empresas** no menu lateral e clique em **Equipe**, ao lado de **Empresas**, no alto da lista.",
          "Clique em **Convidar pessoa**, digite o e-mail e escolha o papel: cada cartão diz o que a pessoa poderá fazer. O administrador convida gestor ou analista; o gestor convida só analista. A pessoa recebe um link para criar o acesso.",
          "Clique numa pessoa para ver ao lado o papel dela, explicado, e o que dá para fazer.",
          "Para mudar o papel, clique no botão do papel, no painel, e escolha **Gestor** ou **Analista**. A troca vale na hora.",
          "Para passar a administração, abra o mesmo menu e escolha **Tornar administrador**, digite a sua senha atual e confirme. A outra pessoa vira administradora e você vira **Gestor**.",
          "Para tirar alguém, clique em **Remover** no painel e confirme. O acesso é cortado na hora.",
          "Se o convite não chegou, clique nele em **Convites pendentes** e depois em **Reenviar**. O link anterior deixa de funcionar.",
          "Para desistir de um convite, clique nele em **Convites pendentes**, depois em **Cancelar convite**, e confirme.",
        ],
        nota: "Só o administrador troca papéis e passa a administração, e remove pessoas. Quem acabou de receber a administração vê os controles na hora. O analista vê a lista, concilia e justifica, mas não fecha o mês nem convida ninguém. Os convites pendentes contam no limite de pessoas do plano.",
        figura: { largura: 961, altura: 562 },
      },
    ],
  },
  {
    id: "configuracoes",
    titulo: "Configurações",
    onde: "Menu da conta › Configurações, ou Ctrl e vírgula",
    serve:
      "A sua conta, a aparência do app e a regra da conciliação.",
    capa: {
      src: "/ajuda/configuracoes.webp",
      largura: 1360,
      altura: 850,
    },
    demonstracao: "/ajuda/configuracoes.json",
    funcoes: [
      {
        id: "abrir",
        titulo: "Abrir e procurar",
        faz: "As configurações abrem numa janela por cima da tela em que você está, com o título e o fechar no alto e as seções à esquerda: Conta, Aparência, Conciliação, API e Conexões (para o admin e o gestor), Atalhos de teclado, Privacidade e Sobre.",
        passos: [
          "Clique no seu nome no menu lateral e em **Configurações**, ou aperte **Ctrl** e **,**.",
          "Escolha a seção, ou digite em **Procurar** o que quer mudar, por exemplo “senha”.",
          "Para voltar direto a uma seção, copie o endereço da página com ela aberta.",
        ],
      },
      {
        id: "conta",
        titulo: "Conta",
        faz: "O e-mail da conta, a senha, o atalho para a equipe do escritório, a saída e a desativação da conta.",
        passos: [
          "Para trocar a senha, clique em **Trocar senha**.",
          "Para ver ou convidar pessoas, clique em **Abrir a Equipe**: abre Empresas, na aba Equipe.",
          "Para trocar o e-mail, clique em **Trocar e-mail**, digite o novo e a sua senha e clique em **Enviar link**.",
          "Abra o link que chega no e-mail novo e clique em **Confirmar e-mail novo**. Ele vale por 60 minutos.",
          "Para encerrar a sessão em todos os seus aparelhos, clique em **Sair**.",
          "Para desativar a sua conta, clique em **Desativar conta**, digite a senha e confirme em **Desativar minha conta**. O administrador com outras pessoas na equipe passa antes a administração, em Empresas › Equipe, com **Tornar administrador**.",
          "Para excluir os dados da empresa, clique em **Pedir por e-mail** e escreva a partir do e-mail da conta.",
        ],
        nota: "Desativar a conta tira o seu acesso na hora e não apaga os dados da empresa. O e-mail só muda quando você confirma pelo link; depois, as sessões abertas são encerradas e você entra com o e-mail novo. Quem entra só com o Google não tem senha no Ledgr, então não vê Trocar senha nem Trocar e-mail: o e-mail é o da conta Google. Para desativar a conta, não digita senha.",
        figura: { largura: 1120, altura: 736 },
      },
      {
        id: "tolerancia",
        titulo: "Tolerância de data",
        faz: "Até quantos dias de diferença, para mais ou para menos, dois lançamentos de mesmo valor ainda são conciliados. É a única regra da conciliação que você ajusta: o valor precisa bater. A mesma seção mostra a fonte da verdade (o extrato do banco) e como funcionam as explicações por IA.",
        passos: [
          "Abra **Conciliação**.",
          "Escolha os dias com − e +, de 0 até o limite da tela.",
          "Clique em **Salvar**, ou em **Descartar** para voltar ao valor salvo. Os dois só aparecem depois de mudar o valor.",
          "Se a tolerância nunca foi salva e você quer manter o padrão, clique em **Usar N dias**, com o número da tela.",
        ],
        nota: "Vale a partir da próxima conciliação. Com 0, só lançamentos do mesmo dia são conciliados.",
        figura: { largura: 1120, altura: 736 },
      },
      {
        id: "api",
        titulo: "Chaves da API",
        faz: "Uma chave deixa outro sistema, como uma planilha, o Power BI ou o sistema do escritório, ler as conciliações, as divergências e os fechamentos pela API do Ledgr. Só leitura, e sem a descrição dos lançamentos nem as justificativas. Só o admin e o gestor veem esta seção.",
        passos: [
          "Abra **API** e clique em **Criar chave**.",
          "Dê um nome que diga quem vai usar a chave e escolha a empresa que ela lê, ou **Todas as empresas do escritório**.",
          "O guia no alto da seção mostra os três passos (criar, guardar e usar no seu sistema) e marca os que já foram feitos.",
          "Clique em **Criar chave**, depois em **Copiar chave**, e guarde a chave no sistema que vai usá-la.",
          "Para cortar o acesso, clique em **Revogar** na chave e confirme. Ela passa para as chaves revogadas, recolhidas no fim da lista.",
        ],
        nota: "A chave aparece uma vez só. Se perder, revogue e crie outra. A conta tem no máximo 10 chaves ativas, e os links de documentação (OpenAPI e llms.txt) ficam no alto da seção.",
      },
      // o passo a passo completo mora na página em destaque "conectar-ia", no fim de PAGINAS
      {
        id: "conexoes",
        titulo: "Conectar o ChatGPT ou o Claude",
        faz: "Deixa o ChatGPT ou o Claude consultar lançamentos, saldos, conciliações e fechamentos das empresas que você liberar. Só o administrador e o gestor veem esta seção e autorizam conexões.",
        passos: [
          "Abra **Conexões** e escolha **ChatGPT** ou **Claude**: o guia mostra os quatro passos, com o desenho de cada tela, e marca todos quando a conexão está ativa.",
          "Clique em **Copiar** no **Endereço do conector**, logo abaixo do guia.",
          "Siga o passo a passo da página **Conectar o ChatGPT ou o Claude** da Central: um para o ChatGPT, um para o Claude e um para o Claude Code.",
          "Para cortar o acesso, clique em **Revogar** na conexão e confirme.",
        ],
        nota: "A conexão só lê: não confere, não justifica, não fecha mês e não muda nada no Ledgr. Cada uma lê as empresas liberadas ao autorizar, e o escritório tem até 10 ativas. O que a IA lê passa para a conta que você usa no ChatGPT ou no Claude e fica sob as regras dela, como explica a Política de privacidade.",
        link: { href: "/ajuda/conectar-ia", rotulo: "Ver o passo a passo completo" },
      },
      {
        id: "aparencia",
        titulo: "Aparência",
        faz: "O tema, a densidade das tabelas, o mascote, o menu lateral e os tutoriais.",
        passos: [
          "Em **Tema**, escolha **Claro**, **Escuro** ou **Sistema**, que segue o seu computador.",
          "Em **Densidade das tabelas**, escolha **Padrão** ou **Compacta**.",
          "Em **Mascote no app**, escolha **Animado** ou **Parado**. Se o seu computador pede menos movimento, ele fica parado.",
          "Em **Menu lateral**, deixe **Aberto** ou **Recolhido**. O atalho é Ctrl e B.",
          "Em **Tutoriais**, clique em **Mostrar de novo** para o tutorial de cada tela abrir outra vez na próxima visita a ela.",
        ],
        figura: { largura: 1120, altura: 736 },
      },
    ],
  },
  {
    id: "assinatura",
    titulo: "Assinatura",
    onde: "Menu lateral › Assinatura",
    serve: "Compare planos, use um código de ativação ou gerencie a assinatura do escritório.",
    capa: { src: "/ajuda/assinatura.webp", largura: 1360, altura: 850 },
    funcoes: [
      {
        id: "teste",
        titulo: "Conta sem plano ou em teste",
        faz: "Se a conta ainda não tem plano, abra **Assinatura** para escolher um ou usar um código de ativação. Durante o teste, a barra do topo mostra quantos dias faltam.",
        nota: "Só o administrador do escritório pode assinar, ativar um código ou gerenciar a assinatura.",
      },
      {
        id: "periodo",
        titulo: "Comparar planos e períodos",
        faz: "Cada plano mostra o preço e quantas conciliações por mês ele inclui.",
        passos: [
          "Se houver mais de um período disponível, selecione um para comparar os preços.",
          "Clique no plano para conferir os detalhes. Confira o total do período e o valor equivalente por mês.",
        ],
        nota: `Nesta tela, os limites de empresas e de pessoas só aparecem depois de assinar, em **Uso neste mês**. Para saber quais são antes, escreva para ${COMERCIAL}.`,
      },
      {
        id: "assinar",
        titulo: "Assinar um plano",
        faz: "O pagamento é feito na página da Stripe.",
        passos: [
          "Abra o plano desejado e clique em **Assinar o** seguido do nome do plano, por exemplo **Assinar o Padrão**.",
          "Se aparecer o aviso de cobrança imediata, confira o valor antes de clicar em **Assinar e pagar agora**.",
          "Conclua o pagamento na Stripe. Ao voltar ao Ledgr, aguarde a confirmação da assinatura.",
        ],
      },
      {
        id: "codigo",
        titulo: "Usar um código de ativação",
        faz: "Um código de ativação libera um plano por um prazo definido.",
        passos: [
          "Se a opção estiver disponível, abra **Tenho um código de ativação** abaixo dos planos.",
          "Digite o código e clique em **Ativar**. Confira o plano liberado e a data de término.",
        ],
      },
      {
        id: "plano",
        titulo: "Plano atual, pagamento e faturas",
        faz: "Se a assinatura foi feita pela Stripe, o administrador pode consultar as faturas e atualizar o pagamento pelo portal.",
        passos: ["Selecione o plano atual e clique em **Gerenciar assinatura**.", "No portal da Stripe, escolha a opção desejada e confira os dados antes de confirmar."],
      },
      {
        id: "cancelar",
        titulo: "Cancelar a assinatura",
        faz: "O administrador solicita o cancelamento pelo portal da Stripe.",
        passos: ["No plano atual, clique em **Gerenciar assinatura**.", "No portal, escolha cancelar e confira a data de término do acesso antes de confirmar."],
      },
    ],
  },
  // a conexão (#136) respondia em produção em 11/11 (OAuth publicado, /mcp com 401); os menus do ChatGPT e do Claude seguem
  // a documentação oficial daquele dia (#362), a mesma do painel de Conexões. Os textos são do canvas aprovado em 11/11
  // (docs/superpowers/plans/anexos/2026-11-11-conexao-ia/central.dc.html)
  {
    id: "conectar-ia",
    titulo: "Conectar o ChatGPT ou o Claude",
    onde: "Configurações › Conexões · admin e gestor",
    serve: "Ligue o Ledgr na sua IA uma vez e pergunte em português sobre os meses das empresas que você liberar: quanto está conciliado, quantas divergências faltam, se o mês já fechou. A conexão só lê.",
    capa: { src: "/mascotes/mascote-conexao.webp", largura: 1966, altura: 794 },
    destaque: true,
    video: "conexao-ia",
    funcoes: [
      {
        id: "antes",
        titulo: "Antes de começar",
        faz: "Quatro coisas para conferir antes de conectar.",
        itens: [
          { titulo: "Ser administrador ou gestor", texto: "Só eles veem **Conexões** e autorizam. O analista pede a um deles." },
          // backend #323 (#393): o Essencial não tem a conexão; a que já existia fica parada até o plano mudar
          { titulo: "Um plano com a conexão", texto: "A conexão vem no teste, no Padrão e no Avançado; o Essencial não a inclui." },
          { titulo: "Uma conta do ChatGPT ou do Claude", texto: "No Claude gratuito cabe um conector personalizado. No Team e no Enterprise, o dono da organização adiciona antes." },
          { titulo: "O Ledgr aberto em outra aba", texto: "Para copiar o endereço e entrar quando a IA pedir. O pedido vale 10 minutos." },
        ],
      },
      {
        id: "passo-a-passo",
        titulo: "Passo a passo",
        faz: "Escolha a sua IA. Cada passo diz quando deu certo.",
        abas: [
          {
            id: "chatgpt",
            rotulo: "ChatGPT",
            passos: [
              COPIAR_O_ENDERECO,
              { titulo: "Abra os Plugins do ChatGPT", texto: "Em chatgpt.com/plugins, clique em **+** e escolha adicionar um servidor MCP personalizado. Sem Plugins na conta? Abra **Configurações** › **Apps e conectores** › **Avançado** e ligue o **Modo desenvolvedor**.", certo: "aparece o formulário do servidor." },
              { titulo: "Preencha e crie", texto: "Nome: **Ledgr**. Cole o endereço, escolha a autenticação **OAuth**, confirme o aviso e crie o plugin.", certo: "o ChatGPT abre uma janela do Ledgr." },
              { titulo: "Autorize no Ledgr", texto: "Entre com a sua conta, marque as empresas que a IA pode ler e clique em **Autorizar a leitura**. Com uma empresa só, não há o que marcar. Para perguntar sobre uma empresa, cite-a na conversa.", certo: "você volta ao ChatGPT e a conexão aparece em Configurações › Conexões." },
              { titulo: "Pergunte", texto: "Numa conversa, digite **@**, escolha o Ledgr e pergunte sobre um mês.", certo: "a conversa mostra que a IA usou o Ledgr." },
            ],
          },
          {
            id: "claude",
            rotulo: "Claude",
            passos: [
              COPIAR_O_ENDERECO,
              { titulo: "Abra os Conectores do Claude", texto: "Nas configurações do Claude, abra **Conectores** e clique em **Adicionar conector personalizado**.", certo: "aparece o formulário do conector." },
              { titulo: "Preencha e conecte", texto: "Nome: **Ledgr**. Cole o endereço, clique em **Adicionar** e depois em **Conectar**.", certo: "o Claude abre uma janela do Ledgr." },
              { titulo: "Autorize no Ledgr", texto: "Entre com a sua conta, marque as empresas que a IA pode ler e clique em **Autorizar a leitura**. Com uma empresa só, não há o que marcar. Para perguntar sobre uma empresa, cite-a na conversa.", certo: "o Ledgr aparece conectado no Claude e em Configurações › Conexões." },
              { titulo: "Pergunte", texto: "Numa conversa, clique em **+**, abra **Conectores**, ligue o Ledgr e pergunte sobre um mês.", certo: "a conversa mostra que a IA usou o Ledgr." },
            ],
          },
          {
            id: "claude-code",
            rotulo: "Claude Code",
            passos: [
              { titulo: "Adicione o Ledgr pelo terminal", texto: "Rode o comando abaixo. Para copiá-lo com o endereço, abra **Configurações** › **Conexões**, escolha **Claude**, abra **Usa o Claude Code, no terminal?** e clique em **Copiar**.", certo: "o comando termina sem erro.", comando: true },
              { titulo: "Entre pelo navegador", texto: "No Claude Code, digite **/mcp**, escolha o Ledgr e entre. O navegador abre o Ledgr.", certo: "aparece a tela de autorização do Ledgr." },
              { titulo: "Autorize no Ledgr", texto: "Marque as empresas que a IA pode ler (com uma empresa só, não há o que marcar) e clique em **Autorizar a leitura**. O aviso de programa no seu computador é esperado aqui.", certo: "o /mcp mostra o Ledgr conectado." },
              { titulo: "Pergunte", texto: "Pergunte sobre um mês em português, no próprio terminal.", certo: "a resposta cita o Ledgr." },
            ],
          },
        ],
        nota: "Os menus são do ChatGPT e do Claude e mudam com o plano e com o tempo. Se um nome não bater, veja a ajuda de cada um.",
      },
      {
        id: "perguntar",
        titulo: "O que perguntar",
        faz: "Com o Ledgr ligado na conversa, pergunte em português sobre os meses das empresas liberadas. Com mais de uma, cite a empresa. Diga sempre o mês e, para achar um lançamento, o dia ou o valor: “lançamentos do banco do dia 12 de outubro sem correspondência” acha mais rápido que “os lançamentos que sobraram”. Depois de conectar, estas mesmas perguntas aparecem em **Configurações** › **Conexões**, para copiar com um clique.",
        // o mesmo catálogo da tela de Conexões (#429): só as perguntas que as ferramentas de hoje respondem
        grupos: perguntasDisponiveis().map((grupo) => ({ titulo: grupo.titulo, frases: grupo.perguntas.map((pergunta) => pergunta.texto) })),
        itens: [
          { titulo: "A IA lê", texto: RESUMO_DA_CONEXAO },
          { titulo: "A IA nunca vê", texto: "A descrição dos lançamentos, o texto das justificativas e das ressalvas, o nome de quem usa o Ledgr e o nome dos arquivos enviados. Por isso, “qual é a descrição deste lançamento?” ou “quem justificou?” ficam sem resposta." },
        ],
        nota: "As respostas são da IA e podem errar: confira os números no Ledgr antes de decidir.",
      },
      {
        id: "problemas",
        titulo: "Quando não funciona",
        faz: "Os problemas mais comuns ao conectar ou ao perguntar, e o que fazer em cada um.",
        sanfona: true,
        passos: [
          "A IA respondeu sem consultar o Ledgr: a conversa mostra quando ela usa um conector. Se não mostrar, ligue o Ledgr na conversa e peça “use o Ledgr” na pergunta.",
          "A IA diz que não tem acesso ao Ledgr: a conexão foi revogada ou caiu. Conecte de novo pela IA e autorize outra vez.",
          "O Ledgr não mostra **Autorizar a leitura**: só o administrador e o gestor autorizam conexões. Peça a um deles.",
          "O Ledgr recusa porque o escritório já tem 10 conexões: revogue em **Conexões** uma que não usa mais e tente de novo.",
          "Aparece “Pedido indisponível”: o pedido vale por 10 minutos e serve uma vez. Comece de novo pela IA.",
          "Não acha onde adicionar o Ledgr: os menus mudam com o plano e com o tempo. No Claude gratuito cabe um conector personalizado só, e no Team ou no Enterprise o dono da organização adiciona o conector antes. Em contas do ChatGPT sem **Plugins**, o caminho é **Configurações** › **Apps e conectores** › **Avançado**, com o **Modo desenvolvedor** ligado.",
          "Para desligar: clique em **Revogar** em **Configurações** › **Conexões**. Sair do Ledgr não desliga a conexão, e remover o Ledgr na IA pode não revogá-la. Ela também cai sozinha quando quem a criou sai da equipe, desativa a própria conta ou passa a analista.",
        ],
      },
    ],
  },
];

export function paginaDeAjuda(id: string): PaginaDeAjuda | undefined {
  return PAGINAS.find((pagina) => pagina.id === id);
}

export function ajudaDaTela(
  tela: TelaDoTutorial | null,
): PaginaDeAjuda | undefined {
  const id = idDaAjuda(tela);
  return id ? paginaDeAjuda(id) : undefined;
}
