# Revisão da conciliação: conferir e confirmar (desenho)

Situação: aprovado pelo Eduardo em 23/12/2026, com um ajuste na ordem: o botão "Confirmar revisão" fica para depois, em `ledgr-tech/backend#374`, com prioridade baixa. O caminho A foi escolhido por ele no mesmo dia.
Os itens marcados com **(proposta)** eram decisões minhas e foram aprovados junto.

**Mudança feita ao escrever o plano, para o Eduardo conferir:** o saldo sem explicação saiu de "Vale olhar de novo" e virou informação na linha dos saldos. O motivo está em "O saldo que não bate".

## Por quê

Quando a última divergência é decidida, a comparação mostra só uma linha ("Tudo decidido nesta conciliação… Ir para o fechamento") e, com mais de uma rodada, nem ela. Ninguém é convidado a olhar o conjunto do que justificou antes de seguir.

E falta um registro: o fechamento guarda só o admin ou o gestor que fechou. Se um analista revisou tudo, o nome dele como revisor não aparece em lugar nenhum.

O pedido do Eduardo: um aviso ao terminar as justificativas, como uma revisão do que foi feito, que sirva para conferir **e** deixe registrado quem confirmou.

## Objetivos

- Mostrar o conjunto das decisões quando não sobra divergência sem decisão, com destaque só para o que merece um segundo olhar.
- Registrar quem confirmou a revisão, quando e em qual rodada, para qualquer papel.
- Mostrar isso ao gestor antes de ele fechar o mês.

## Fora do escopo

- Travar o fechamento por falta de revisão.
- Pop-up de "tem certeza?", ou confirmação a cada justificativa.
- As outras validações da conversa: confirmar ao reabrir o mês, avisar do lote com tipos misturados, extrato repetido e continuidade do saldo entre meses. Cada uma é uma entrega própria.

O desenho falha se a confirmação virar clique automático ou se os destaques aparecerem sempre. Por isso são poucos e somem quando não há nada.

## Caminhos considerados

| Caminho | A favor | Contra |
|---|---|---|
| **A. Confirmar em cada conciliação** (escolhido) | O analista aparece; a revisão acontece perto das linhas; o gestor vê antes de fechar | Exige um registro novo no backend |
| B. Confirmar só ao fechar o mês | Usa o nome e o horário que o fechamento já grava | O analista continua fora; a revisão chega tarde e longe das linhas |

## A revisão, na comparação

Fica no lugar da linha "Tudo decidido", acima do resumo por categoria.

```
Tudo decidido. Confira antes de seguir para o fechamento.

  18 justificadas          R$ 4.320,00
     "tarifa bancária" em 14 linhas
   2 linhas com valor do banco aceito
  Saldos finais            Diferença de R$ 150,00
                           R$ 138,00 já vinham de antes do período

  Vale olhar de novo
   • 12/09 · R$ 2.900,00 · "ok"              motivo pouco claro
   • 18/09 · R$ 1.200,00                     possível duplicidade justificada

  [Confirmar revisão]   [Rever as justificadas]   Ir para o fechamento
```

**Quando aparece.** Com dados do backend, na rodada que vale, com o mês aberto e conhecido, todas as linhas carregadas e nenhuma divergência sem decisão. Vale com qualquer número de rodadas. Nos outros casos (mês fechado, `/fechamentos` que falhou, lista parcial, rodada passada, demonstração do navegador) não aparece, como a linha de hoje.

**Aguardando aprovação.** Com a aprovação ligada, a linha que espera o gestor já foi decidida por quem concilia. Ela não impede a revisão: o bloco a conta à parte, em "N aguardam aprovação", e os sinais também olham para ela. **(proposta)**

**Sem divergência nenhuma.** O bloco diz "Nenhuma divergência para decidir", mostra os saldos e o link do fechamento, sem pedir confirmação. **(proposta)**

**Os números.**
- O valor das justificadas usa a mesma conta dos cartões por categoria (`valorEmAberto`).
- O motivo repetido aparece quando o mais usado está em duas linhas ou mais, comparado sem acento nem caixa.
- O valor aceito conta linhas, como o filtro "Valor aceito".

**Vale olhar de novo.** Dois sinais, nenhum bloqueia. Até 5 linhas, depois "e mais N". Cada linha leva ao detalhe do lançamento. Sem sinal, a seção não existe.

1. **Motivo pouco claro.** Ver "Motivo pouco claro".
2. **Possível duplicidade justificada.** Pagamento repetido custa caro, e justificar encerra o assunto.

**Botões.** "Rever as justificadas" abre o filtro Justificadas ("Valor aceito", se só houver aceites; "Aguardando aprovação", se todas esperarem) e leva o foco a ele. "Confirmar revisão" só existe quando o backend souber gravar.

**O aviso no momento.** Quem decide a última linha costuma estar no meio da tabela, com o bloco fora da vista. Uma faixa no pé da tela diz "Tudo decidido. Ver a revisão" e leva ao bloco; a página não rola sozinha. Ela aparece só quando a última decisão foi tomada nesta visita e some quando o bloco entra na vista. Um `role="status"` sempre montado diz o mesmo ao leitor de tela. **(proposta)**

## O saldo que não bate

Uma diferença entre os saldos finais é **normal** quando há divergência justificada: uma tarifa de R$ 12,00 que falta no sistema deixa os saldos R$ 12,00 distantes. Avisar toda vez seria alarme falso.

A linha dos saldos compara a diferença que o backend já manda (`diferencaSaldo.valor`) com o que as linhas explicam: a soma do banco menos a do sistema, em centavos, só com lançamentos até a data do saldo.

| Situação | O que o bloco diz |
|---|---|
| Diferença zero | "Saldos finais batem" |
| Diferença igual à das linhas | "Diferença de R$ 12,00, explicada pelas divergências" |
| Diferença maior ou menor | A diferença e, logo abaixo, quanto já vinha de antes do período (ou "não vêm das linhas desta conciliação", se um dos saldos iniciais não é conhecido) |
| Datas diferentes | "Saldos em datas diferentes" |
| Um dos lados sem saldo | "Saldo não informado no arquivo" |
| Backend sem o campo | Nada sobre saldo |

A tela não recalcula a diferença dos saldos: só a compara com a soma das linhas. Se faltar a data de alguma linha, mostra a diferença sem julgar.

**Por que não é um alerta.** O backend calcula o saldo inicial como o final menos os lançamentos. Então o que as linhas não explicam é sempre a diferença que já existia antes do período. Uma tarifa de novembro justificada, e não lançada no sistema, deixa os saldos distantes em dezembro, janeiro e nos meses seguintes: o alerta voltaria todo mês com tudo certo, e a pessoa aprenderia a ignorar o bloco.

## Motivo pouco claro

O motivo é pouco claro quando, sem acentos, caixa e pontuação, tem menos de 3 letras ou está nesta lista: ok, okay, sim, certo, correto, justificado, conferido, visto, feito, teste, nada. **(proposta)**

A regra não olha só o tamanho porque "IOF" e "juros" são motivos bons e curtos.

- **Ao escrever**, nos três lugares em que se justifica (janela da linha, painel e lote), uma nota sob o campo sugere: "Diga o que aconteceu, por exemplo: tarifa cobrada pelo banco e não lançada." O botão continua funcionando.
- **Na revisão**, a linha entra em "Vale olhar de novo".

## Confirmar

Pode confirmar quem pode justificar: qualquer papel, com a conta ativa e o mês aberto. Depois de gravar:

```
✓ Revisão confirmada por Ana em 23/12/2026 às 14:32
  [Ir para o fechamento]   [Rever as justificadas]
```

A confirmação **vale** enquanto a rodada for a mesma, nenhuma conciliação do par tiver rodado depois, nenhuma divergência estiver sem decisão e nenhuma decisão em vigor for mais nova que ela. Fora disso, o bloco diz "Mudou depois da revisão de Ana, em 23/12" e oferece "Confirmar de novo". Se a mudança deixou uma divergência sem decisão, o bloco some até ela ser decidida.

Aprovar uma justificativa não invalida a revisão, porque a decisão continua a mesma. Rejeitar invalida, porque a linha volta a pedir decisão.

As confirmações nunca são editadas nem apagadas: confirmar de novo cria outro registro.

## Fechamentos e relatório

No painel do mês, um passo "Revisão das conciliações" lista cada par:

```
✓ sicredi-setembro.ofx   Revisada por Ana em 23/12
○ itau-setembro.ofx      Revisão não confirmada
○ caixa-setembro.ofx     Mudou depois da revisão
```

- É informativo: não muda o "Pronto para fechar" nem impede "Fechar".
- Um par sem divergência diz "Sem divergências para revisar".
- Se a revisão não carregar, o passo diz isso. Nunca afirma "não confirmada" sem saber.
- A diferença de saldo de cada par também aparece aqui, como informação, quando o backend a mandar em `/execucoes`. A tela não lê par a par.
- O relatório impresso do mês fechado mostra "Revisada por Ana em 23/12/2026" em cada par. O link público não mostra, como já acontece com os saldos. **(proposta)**

## O que o backend precisa (vira issue em `ledgr-tech/backend`)

O frontend não altera o backend. O contrato proposto:

- **Registro só de inserção**, por empresa: extrato do banco, extrato do sistema, rodada, usuário, cópia do nome e horário (`clock_timestamp()`, como em `decisoes_linha`).
- **`POST /conciliacoes/{extrato_banco_id}/revisao`** com `{ extrato_sistema_id, vista_ate }`, para qualquer papel, com as travas e a checagem de mês aberto das decisões. `vista_ate` é o `em` mais recente entre as decisões em vigor que a tela mostrou.
- **409** quando o mês está fechado, a rodada não é a mais recente, há divergência sem decisão ou alguma decisão em vigor é mais nova que `vista_ate`. Assim ninguém confirma o que não viu.
- **422** quando não há divergência para revisar. **404** para conciliação de outra empresa.
- **`revisao`** na raiz de `GET /conciliacoes/{id}` e em cada item de `GET /execucoes`: `null` ou `{ autor, em, rodada, valida }`, a confirmação mais recente. `valida` segue as regras de "Confirmar" e é calculada no backend.
- **`diferenca_saldo_final` e `diferenca_saldo_motivo`** em cada item de `GET /execucoes`.
- **`revisao`** de cada par congelada no `resumo` do fechamento.

A presença da chave `revisao`, mesmo `null`, liga o botão e o passo. Sem a chave, nada disso aparece.

Quando o `POST` responde 409, a tela mostra o texto do backend e relê a conciliação.

## Entregas

1. **Frontend, sem esperar o backend:** o bloco com números, saldos e sinais; a faixa do pé; a nota do motivo pouco claro. Já é útil sozinho. Plano: `docs/superpowers/plans/2026-12-23-revisao-da-conciliacao.md`.
2. **Backend:** `ledgr-tech/backend#374`, prioridade baixa.
3. **Frontend, depois do backend:** confirmar, os três estados da confirmação, o passo em Fechamentos e o relatório.

## Para quem for construir

- As regras (números, sinais, saldo explicado, motivo pouco claro) ficam em funções puras ao lado da comparação, com testes. O bloco é um componente próprio, para não crescer `[id]/page.tsx`.
- Reusar `situacaoDaLinha`, `valorEmAberto`, `somarLinhas`, `normalizarTexto` (não tira pontuação; o motivo pouco claro precisa tirar) e `DiferencaDosSaldos`. `somarLinhas` devolve centavos; `diferencaSaldo.valor` vem em reais.
- "Sem decisão" é a situação `a_conferir` ou `conferida`. `emRevisao` também inclui `aguardando`, então `emRevisao.length === 0` não serve como condição.
- Uma decisão de linha atualiza a tela sem reler do servidor: a validade mostrada depois de decidir tem de ser derivada na tela até a próxima leitura.
- Enviar `vista_ate` como veio do backend, sem passar por `Date`, que perde os microssegundos.
- A faixa do pé convive com a da seleção: com linhas selecionadas, só a da seleção aparece. O espaço reservado para o foco (`--reserva-da-faixa`) vale para as duas.
- A bandeira da linha das rodadas continua como está.
- Estilos em `app/globals.css`, com os tokens e classes que já existem.
- `scripts/backend-fake.mjs` implementa o contrato na entrega 3, com um modo sem a chave `revisao`.
- Documentar em `conciliacao.md` e `fechamento-e-aprovacao.md`. Atualizar a Central de ajuda e as gravações das telas que mudarem. A nota em Novidades só entra com a função em produção.

## Como saber que deu certo

- Decidir a última divergência mostra o aviso, inclusive com duas rodadas ou mais.
- Uma conciliação com motivos claros e diferença explicada não mostra "Vale olhar de novo".
- Uma tarifa justificada que explica toda a diferença aparece como "explicada pelas divergências".
- Uma diferença que já vinha do mês anterior nunca aparece em "Vale olhar de novo".
- Com um backend sem `revisao`, não existe botão de confirmar em nenhuma tela.
- Desfazer uma justificativa e justificar de novo faz a revisão anterior perder a validade; aprovar não faz.
- Duas pessoas na mesma conciliação: quem não viu a última mudança recebe a recusa e a tela atualizada.
