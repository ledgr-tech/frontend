# Textos que dependem de uma função desligada

Várias funções nascem atrás de uma chave, e alguns textos fixos do site, do app, da Central e das páginas legais foram escritos para um dos dois estados. Antes de ligar uma chave, procure a função aqui e mude os textos no mesmo lançamento.

- **Aqui não está o que vale em produção.** Confira o valor da chave no backend e na Vercel antes de mexer num texto.
- As tabelas trazem o que fica falso ou incompleto **ao ligar**. **Já conta com ela** é o texto que já descreve a função ligada, e por isso não muda.
- O que muda sozinho com a chave (como o que segue `useCobranca()`) não entra.
- Os trechos são de 29/12/2026. Procure pelo trecho, porque a linha muda, e atualize esta lista ao mudar um texto.
- Em Privacidade e Termos, a mudança passa pela revisão jurídica e troca a data da versão no topo.

## Cobrança pela Stripe

Chaves: `STRIPE_HABILITADO` no backend (o app segue o `cobranca_habilitada` do `GET /me`) e `NEXT_PUBLIC_LEDGR_COBRANCA=1` no front, para o site e o cadastro. A do front mostra "14 dias grátis", que só é verdade depois de `TESTE_NO_CADASTRO_HABILITADO`. `PLANO_BLOQUEIO_HABILITADO`, no backend, liga junto: é ela que impede conciliar um extrato novo sem plano.

| Onde | Trecho de hoje | Ao ligar |
|---|---|---|
| `app/(marketing)/page.tsx`, "Posso cancelar quando quiser?" | "é só pedir por e-mail. E por enquanto ninguém paga nada, porque a cobrança ainda não está no ar." | cancela em Assinatura, no portal da Stripe; a segunda frase sai |
| `app/(marketing)/termos/page.tsx`, A fase atual | "Nenhuma cobrança é feita pelo app hoje." | sai; no fim da página, "plano e cobrança" deixa a lista do que está em definição |
| `app/(marketing)/privacidade/page.tsx`, Onde os dados ficam | "O Ledgr usa cinco fornecedores" e "Os cinco processam dados fora do Brasil" | entra a Stripe, e a conta muda |
| `app/(marketing)/privacidade/page.tsx`, Que dados tratamos | não fala de pagamento | entram os dados da assinatura e o que fica só com a Stripe |
| `app/(app)/e/[empresa]/assinatura/demonstracao.tsx` | "A cobrança ainda não está no ar." | a tela só aparece com a cobrança ligada, na conta ativa sem assinatura na Stripe (um piloto): o texto já nasce falso |
| `app/(app)/e/[empresa]/assinatura/cancelar-assinatura.tsx` | "A cobrança ainda não está no ar: nada é cancelado por aqui." | o mesmo caso |

Já conta com ela: a página Assinatura da Central (`app/(ajuda)/ajuda/paginas.ts`). Já conta com o bloqueio: "nenhum extrato novo poderá ser conciliado" (`app/(app)/e/[empresa]/assinatura/cancelar-assinatura.tsx`).

## Arquivo original guardado

Chave: `ARQUIVO_ORIGINAL_HABILITADO`, no backend. Vale para o plano Avançado.

| Onde | Trecho de hoje | Ao ligar |
|---|---|---|
| `app/(marketing)/privacidade/page.tsx`, Que dados tratamos | "O arquivo enviado não é guardado. O Ledgr lê os lançamentos e descarta o arquivo em seguida." | em que plano fica guardado e quem baixa |
| `app/(marketing)/privacidade/page.tsx`, Por quanto tempo | "O arquivo enviado não é guardado." | o prazo e quando é apagado |
| `app/(marketing)/privacidade/page.tsx`, Onde os dados ficam | "O Ledgr usa cinco fornecedores" | entra quem guarda os arquivos |
| `app/(marketing)/page.tsx`, "É seguro subir os meus extratos?" | "o arquivo que você sobe não fica guardado" | acompanha a Privacidade |
| `app/(ajuda)/ajuda/paginas.ts`, Extratos | não fala do arquivo original | como baixar; a tela já mostra a linha e o botão |

## Explicação por IA

Chaves, no backend: `LLM_HABILITADO` (o "Explicar" passa a chamar a IA) e `EXPLICACAO_AUTOMATICA_HABILITADA` (gera ao conciliar).

| Onde | Trecho de hoje | Ao ligar |
|---|---|---|
| `app/(ajuda)/ajuda/paginas.ts`, O provável motivo | "O Ledgr explica, em linguagem simples, por que a linha não casou." | volta o texto que está em comentário logo acima |
| `app/(marketing)/privacidade/page.tsx`, Para que, e com que base legal | "gerar as explicações por IA que você pedir" | com a automática, a explicação sai sem pedir |
| `app/(app)/e/[empresa]/configuracoes.tsx`, Privacidade | "Com a IA ligada, a descrição dos lançamentos divergentes vai ao provedor de IA com e-mail, CNPJ, CPF, telefone e números longos mascarados." | conferir com o que o backend envia e usar a mesma descrição da Política de Privacidade |

Já conta com as duas:

- `app/(marketing)/privacidade/page.tsx`: "Cada divergência vem com uma explicação gerada por IA."
- `app/(marketing)/termos/page.tsx`: "As explicações por IA são geradas pela OpenAI quando a conciliação roda"
- `app/(app)/e/[empresa]/conciliacoes/[id]/painel-do-extrato.tsx` e `app/(app)/e/[empresa]/conciliacoes/[id]/[linha]/explicacao.tsx`: "Ao conciliar, o Ledgr já explica as divergências"
- a demonstração do site, com o selo "Gerada por IA" (`app/(marketing)/cenas/index.ts`, `comparacao.tsx`, `tabela-folhas.tsx` e `precos.tsx`)

## Assistente "Fale com o Ledgr"

Chaves: `ASSISTENTE_HABILITADO` e `LLM_HABILITADO` no backend. Para responder com os números do mês, `ASSISTENTE_DADOS_HABILITADO` no backend e `LEDGR_ASSISTENTE_DADOS=1` no front.

| Onde | Trecho de hoje | Ao ligar |
|---|---|---|
| `app/(ajuda)/ajuda/paginas.ts`, Visão geral | o bloco `assistente` está em comentário | descomentar |
| `lib/medidor-de-planos.ts`, `DETALHES` | "Assistente de IA no Ledgr" e "Assistente de IA e conexão com o ChatGPT e o Claude" | sai o `true` que mostra "em breve" |
| `app/(marketing)/privacidade/page.tsx`, Onde os dados ficam | "a OpenAI, para as explicações por IA" | entram as perguntas ao assistente e o que vai com elas |
| `app/(marketing)/termos/page.tsx`, O que você envia | "entre eles a OpenAI para as explicações por IA" | o mesmo |

## Conexão com o ChatGPT e o Claude

Chave: `MCP_HABILITADO`, no backend. Em 11/11 a produção já respondia em `/mcp` (`ia-e-conexoes.md`): confira, porque a troca abaixo pode já estar valendo.

| Onde | Trecho de hoje | Ao ligar |
|---|---|---|
| `lib/medidor-de-planos.ts`, `DETALHES` | "Conexão com o ChatGPT e o Claude" | sai o "em breve" e entra também no Padrão: hoje só aparece no Avançado, e a Central diz "A conexão vem no teste, no Padrão e no Avançado" |

Já conta com ela: a seção do site (`app/(marketing)/conexao-ia.tsx`), a página "Conectar o ChatGPT ou o Claude" da Central, a Privacidade e os Termos.

## Aprovação das justificativas

Chave: `APROVACAO_JUSTIFICATIVAS_HABILITADA`, no backend.

| Onde | Trecho de hoje | Ao ligar |
|---|---|---|
| `app/(ajuda)/ajuda/paginas.ts` | os blocos `aprovar-em-lote`, `aprovacao` e `aprovar-justificativas` estão em comentário; "Uma linha que já tinha justificativa recebe a nova.", "quantas foram justificadas e quanto somam" e "com o selo da situação" | descomentar os blocos; o texto novo das três frases está no comentário ao lado de cada uma |
| `app/(ajuda)/ajuda/ajuda-contextual.ts`, Fechar o mês | "o mês aparece como **Fechado com ressalva**" | volta a frase do comentário: a ressalva não libera o que espera aprovação |
| `app/(marketing)/page.tsx`, "O contador consegue acessar?" | "como gestor, também fecha o mês" | o gestor também aprova |
| `app/(marketing)/para-quem.tsx`, Escritório contábil | "O analista justifica; o gestor fecha o mês" | o mesmo |
| `app/(marketing)/por-dentro.tsx`, etapa V | "Com tudo decidido, o mês fecha num clique" | antes de fechar, falta aprovar |
| `app/(marketing)/cenas/index.ts` | a justificativa vale na hora e o mês fecha em seguida | gravar as cenas de novo |

## Link público do relatório

Chave: `LINK_PUBLICO_HABILITADO`, no backend.

| Onde | Trecho de hoje | Ao ligar |
|---|---|---|
| `app/(ajuda)/ajuda/paginas.ts`, Relatório para o contador | "em PDF ou em planilha" | entra o link: gerar, copiar, validade e revogar |

Já conta com ele: `app/(marketing)/page.tsx`, "O contador consegue acessar?" ("ou num link, que abre no navegador sem conta nem senha"), e `app/(marketing)/privacidade/page.tsx`, "Link público do relatório".

## Agrupamento por soma

Chave: `AGRUPAMENTO_HABILITADO`, no backend. Em `app/(ajuda)/ajuda/paginas.ts`, o bloco `agrupamento` está em comentário, já com o que ele não agrupa: descomentar.

## Integração com o sistema de gestão

Chave: `INTEGRACAO_SISTEMA_HABILITADA`, no backend.

| Onde | Trecho de hoje | Ao ligar |
|---|---|---|
| `app/(ajuda)/ajuda/paginas.ts`, Nova conciliação e Configurações | não falam dela, de propósito (`conciliacao.md`) | escrever "Importar de um sistema" e Configurações › Integração |
| `app/(marketing)/privacidade/page.tsx`, Que dados tratamos | não fala dela | entram o endereço e a chave do sistema de gestão e os lançamentos trazidos de lá |
| `app/(marketing)/precos.tsx` | "Você sobe dois arquivos: o extrato do banco e o do sistema." | deixa de ser o único caminho |
| `app/(marketing)/por-que.tsx` | "Subir dois arquivos." | o mesmo |
| `app/(marketing)/para-quem.tsx` | "Dois arquivos e a comparação abre sozinha" | o mesmo |
| `app/(marketing)/cenas/index.ts` | gravadas sem "Importar de um sistema", que `cenas.test.ts` recusa | gravar de novo e tirar o texto da recusa |

Já conta com ela: as gravações da Central em `public/ajuda/` (`nova-conciliacao.json`, `nova-conciliacao--figuras.json`, `configuracoes.json`, `configuracoes--figuras.json` e `novidades--figuras.json`) mostram a integração, porque o simulador a liga sozinho.

## Acesso por empresa

Chave: `ACESSO_POR_EMPRESA_HABILITADO`, no backend.

| Onde | Trecho de hoje | Ao ligar |
|---|---|---|
| `app/(ajuda)/ajuda/paginas.ts`, A lista das empresas | "Todas as pessoas do escritório veem todas elas." | o analista com acesso limitado vê só as liberadas |
| `app/(ajuda)/ajuda/paginas.ts`, A equipe | não fala de limitar o acesso | entra "Gerenciar acesso" |

## Consulta do CNPJ na Receita

Chave: `CNPJ_CONSULTA_HABILITADA`, no backend.

| Onde | Trecho de hoje | Ao ligar |
|---|---|---|
| `app/(ajuda)/ajuda/paginas.ts`, A lista das empresas | "Clique numa empresa para ver ao lado o CNPJ e quando ela foi cadastrada." | o painel também diz que o CNPJ foi verificado na Receita |
| `app/(marketing)/privacidade/page.tsx`, Que dados tratamos | "preenchidos pela consulta do CNPJ ou informados por você" | dizer a que serviço o CNPJ é enviado |

## Sem texto a mudar

`EMAIL_HABILITADO` no backend, `NEXT_PUBLIC_LEDGR_GOOGLE` e `NEXT_PUBLIC_SENTRY_DSN` no front: os textos já contam com elas (convites e troca de e-mail na Central, entrada pelo Google, relatórios de erro e fornecedores na Privacidade). Desligar uma delas é que os deixa falsos.
