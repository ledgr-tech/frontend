# Painel do escritório: proposta e regras

Planejamento da issue #652 (parte do backend: ledgr-tech/backend#371). **Proposta, ainda não aprovada pelo dono.** Nada aqui está no app.

- Proposta navegável: `docs/prototipos/painel-do-escritorio.html`. Abra o arquivo no navegador; não usa rede. Empresas, pessoas e valores são inventados, os CNPJs têm dígito inválido de propósito e "hoje" é 10/12/2026.
- A faixa listrada no alto (papel, estado, tema) é do protótipo, não da tela.
- O protótipo citado na issue, `docs/prototipos/escritorio.html`, não estava disponível. Esta proposta saiu das duas issues e do design do app; se o antigo reaparecer, compare os dois antes de aprovar.

## Decisões do planejamento

**1. Onde o gestor acessa a carteira sem perder a empresa ativa?**
Item novo no menu, "Escritório", em `/e/<empresa>/escritorio`. O conteúdo é da conta inteira, e a empresa ativa continua no endereço e no seletor. Motivo: a regra "toda tela é `/e/<uuid>/<tela>`" segue valendo e nada muda no seletor. Conta com uma empresa só não vê o item. "Empresas" continua sendo o cadastro.
O painel lateral não troca a empresa ativa; só os atalhos trocam (`/e/<outra>/fechamentos?mes=`). Competência, filtros e aba ficam no endereço, então o Voltar do navegador devolve a lista como estava.

**2. Como representar os estados?**
Seis situações, as da #371. Uma empresa tem uma só; vale a primeira que servir:

| Situação | Quando |
|---|---|
| Fechada / Fechada com ressalva | O mês está fechado |
| Sem extrato | Falta o do banco ou o do sistema, e nada foi conciliado |
| Em conciliação | Há divergência sem decisão, linha não lida ou extrato ainda não conciliado |
| Aguardando aprovação | Só faltam decisões do admin ou do gestor |
| Pronta para fechar | Não falta nada |

- **Atraso** é sinal separado, na coluna do prazo: o prazo passou e o mês não está fechado. O motivo continua à vista.
- **"Em revisão" não vira situação**: seria outro nome para "em conciliação" ou "aguardando aprovação", e ninguém saberia quando marcar.
- **"Aguardando cliente" é um sinal**, como o atraso: a empresa segue "Sem extrato", com "Esperando o cliente desde 02/12". O dado não existe hoje, então fica fora da primeira versão e entra com a Central de Pendências.

**3. Como contar várias contas e reenvios? O que entra no percentual?**
Vale a rodada mais recente de cada extrato do banco, somando as contas: a regra de `resumo_do_mes`, no backend. Percentual = (fechadas + fechadas com ressalva) ÷ todas as empresas visíveis do mês, arredondado para baixo, para 100% só aparecer com tudo fechado. Reaberta não conta como fechada; sem extrato fica no total. O que ficou aberto num mês fechado com ressalva não volta como pendência.

**4. Prazos recorrentes e exceções?**
Um dia do mês seguinte (1 a 28): padrão do escritório, com dia próprio por empresa. Sem exceção de um mês só na primeira versão. Sem padrão nem dia próprio, não há prazo nem atraso. Não tem relação com o vencimento do acesso do analista (#428).

**5. Quais dados já existem?** Ver a tabela abaixo.

### Regras da tela

- Os totais são da carteira visível e não mudam com os filtros. Clicar num total **troca** os filtros, para o número de linhas bater com ele; combinar é na faixa de filtros. "Divergências em aberto" soma divergências e lista as empresas que as têm.
- Abre no último mês encerrado, com as atrasadas primeiro e depois por prazo.
- O responsável é o atual, não um por mês, e precisa ter acesso à empresa.
- "Documentos faltantes" na primeira versão é só extrato do banco ou do sistema: não há cadastro das contas e documentos esperados.

## Quem vê o quê

| | Admin e gestor | Analista |
|---|---|---|
| Carteira e totais | Todas as empresas | Só as liberadas para ele; o total nunca revela quantas a conta tem |
| Filtro de responsável | Todos | Só quem aparece nas empresas dele |
| Equipe, trocar responsável e prazo | Sim | Não aparece (e o backend recusa com 403) |

## Estados

| Estado | O que aparece |
|---|---|
| Sem extrato | "—" em pendências e valor, e qual extrato falta. Nunca zero |
| Zero pendências | "Nenhuma" e R$ 0,00 |
| Extratos sem conciliar | "Falta conciliar", nunca "Pronta para fechar" |
| Falha da carteira | Aviso com "Tentar de novo" e nenhum número (#457) |
| Falha só no painel | Uma linha com "Tentar de novo"; o resto da tela fica |
| Carteira vazia | Admin e gestor: adicionar empresa. Analista: pedir acesso |
| Busca sem resultado | Os totais ficam; "Ver todas" limpa os filtros |

## Campos: o que existe e o que falta

Conferido em `lib/backend.ts`, nas actions do front e na `develop` do backend (`2f139b96`).

| Campo | Hoje | Falta |
|---|---|---|
| Nome, CNPJ, busca sem acento e com máscara | `GET /empresas` | Os mesmos na `/carteira` |
| Situação no mês escolhido | `GET /empresas` traz `status` do último mês **de cada empresa**; `/fechamentos?competencia=` é de uma empresa por vez | #371 |
| Pendentes, a aprovar, linhas não lidas, valor | `resumo_do_mes`, uma empresa por vez | Versão para várias empresas (#371) |
| Qual extrato falta; extratos sem conciliar | Só por empresa | #371, com ajuste |
| Empresas visíveis | `EmpresasVisiveis` | Usar nos itens e nos totais |
| Pessoas e papéis | `GET /empresa/usuarios` | Nada |
| Responsável e prazo (padrão e por empresa) | Não existe | #371 |
| Totais do mês e atraso | Não existe | #371 |
| Última movimentação | Datas soltas por recurso | #371, com definição |
| Carga por pessoa | Não existe | Fora da #371 |
| Aguardando cliente | Não existe | Central de Pendências |

O painel lateral lê uma empresa que não é a ativa. Hoje `chamarBackend` manda sempre a empresa do endereço, e só `baixarDoBackend` recebe `empresa`: o front precisa abrir essa opção.

## Ajustes sugeridos na #371

A issue não foi editada.

1. **Linhas não lidas** no item. Sem isso, um mês com zero pendentes e linha não lida pareceria pronto, e o fechamento sem ressalva seria recusado.
2. **Qual extrato falta** (`banco`, `sistema`) e se há extrato sem conciliar. Só com `sem_extrato` e `em_conciliacao` os dois casos se confundem.
3. **Precedência das situações** escrita como na tabela acima.
4. **Pendências × Fechamentos**: hoje a tela de Fechamentos soma as decisões que aguardam aprovação, e `pendentes` do backend não. O item precisa manter os dois campos, e o critério "batem com Fechamentos" deve dizer que se compara a soma.
5. **`resumo`** deve ignorar busca, situação e responsável, e trazer também a soma de pendentes, a soma do valor e o número de empresas com divergência.
6. **Ordem** no servidor (atrasadas, prazo, nome), porque a lista é paginada, e um filtro `atrasada`.
7. **Filtro "com divergência em aberto"**, para o total clicável; e "fechadas" precisa aceitar as duas situações de uma vez.
8. **Empresa cadastrada depois do mês** não entra nele, salvo se já houver extrato. Sem isso, todo mês antigo nasce atrasado.
9. **Carga por responsável** no mês, só para admin e gestor.
10. **Responsável que perde o acesso** (#428) sem sair da conta: manter o nome com `tem_acesso: false`, para o gestor trocar.
11. **Prazo**: dia de 1 a 28, "hoje" no fuso de São Paulo, e reaberta depois do prazo volta a atrasar.
12. **Reaberta em** (data), rotas de gravação com 403 para analista, e um campo em `GET /me` que diga que a função está ligada.
13. **`ultima_movimentacao_em`**: definir. Sugestão: o mais recente entre envio de extrato, rodada, decisão e fechamento ou reabertura do mês.

## Próximas entregas

1. **Backend:** `GET /carteira` com itens e `resumo`, só leitura (`responsavel` e `prazo` nulos), com os ajustes 1 a 8 e 13.
2. **Front:** tela Escritório com carteira, totais, filtros e painel, atrás do campo de `GET /me`; responsável, prazo e atraso só aparecem quando existirem.
3. **Backend:** responsável, prazo padrão e por empresa, atraso e carga por pessoa (9 a 12).
4. **Front:** Responsável e prazo no painel, prazo padrão e aba Equipe.
5. **Depois:** aguardando cliente, com a Central de Pendências.

Em cada entrega do front: o arquivo da área em `arquitetura/`, a Central de ajuda e as Novidades.

## Falta validar com o dono

- O nome "Escritório" e o lugar dele no menu (primeiro item).
- O dia do prazo padrão; o protótipo usa 8 só como exemplo.
- Fechada com ressalva contar no percentual como fechada.
- O analista ver a carteira (sem Equipe) ou não ter a tela.
- "Aguardando cliente" ficar fora da primeira versão, e "em revisão" não existir.
- Se um mês antigo ainda aberto deve mesmo aparecer como atrasado quando o prazo for ligado.
- O uso com leitor de tela, que ainda não foi testado.
