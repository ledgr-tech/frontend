# Plano de implementação da release #626

Base de integração local: develop 4406c37. Backend #328 (5be74a3), contratos de ledgr-docs 7efa3c3. Manter o trabalho local da develop separado.

1. Integrar a #640 e verificar que uma conta sem plano chega à Assinatura pelo app e pelo endereço antigo /plano. Conferir o código de ativação e a escolha da landing.
2. Corrigir #637 no mapeamento e na prévia. Identificar a coluna pelo conteúdo conforme app/parsers/csv.py, aplicar o sinal antes da serialização e apontar ambiguidades. Testar o exemplo da issue, valores negativos, colunas vazias, duplicadas, PIX/TED e regressões de #540. Preservar o envio direto de arquivos válidos.
3. Integrar a #633 e completar #393. Ler mcp_liberado em /me e no pedido de autorização. Com plano bloqueado, explicar a restrição antes do consentimento. Preservar recusa, revogação e compatibilidade com respostas antigas. Testar também 402.
4. Republicar Assinatura na ajuda, conferir instruções com os botões atuais e atualizar busca, testes e documentação.
5. Revisar a integração contra a main. Rodar testes, lint, build e fluxos E2E locais possíveis. Registrar falhas. Após integração na develop remota, repetir CI e solicitar nova revisão da #626 antes de publicar.

## Entrega posterior à #626

- #392: aceitar promocao nula ou preenchida em cada preço. Mostrar código e condições, com digitação na Stripe. Gestão só pelo operador. Validar o checkout em sandbox quando disponível.
- #428: escolha explícita de acesso do analista, empresas e prazo conforme ADR-030, gestão e expiração. Não enviar acesso para gestor. Testar com flag ligada e desligada antes da ativação em produção.
- Backend #321: aguardar contrato de banco_codigo e sistema_gestao antes de alterar os adaptadores.

## Critérios de aceite das entregas posteriores

### Promoções por plano (#392)

1. No adaptador de preços, cobrir campo ausente, nulo e objeto válido por plano e período. Manter o preço normal. Exibir código, descrição, validade e valor da primeira cobrança retornados pela API.
2. Conferir o cache de dez minutos usado na landing. Testar uma promoção que começa ou termina sem mudança do preço normal. A tela não deve continuar oferecendo um código vencido.
3. No painel do operador, separar promoções dos cupons da conta. Testar criação, listagem e encerramento, conflito de promoção vigente e falha da Stripe. Exibir o detalhe do 409 ao aplicar cupom a uma conta com desconto.
4. Validar na sandbox que o código é digitado na Stripe, que o checkout mantém seu corpo atual e que encerrar uma promoção impede novas adesões sem alterar o benefício de quem já assinou.

### Acesso por empresa (#428)

1. No formulário de convite e na ação de servidor, distinguir gestor de analista. Para gestor, omitir acesso. Para analista, pedir escolha explícita entre todas e empresas selecionadas. Testar 422 quando a escolha falta com a flag ligada.
2. Para empresas selecionadas, enviar de 1 a 100 IDs e exatamente uma opção entre prazo_dias de 1 a 30 e sem_prazo verdadeiro. Oferecer atalhos de 5, 7 e 14 dias. O prazo começa no aceite. Com flag desligada, explicar o 409 sem reenviar como acesso a todas.
3. Na equipe, exibir restrição e total de acessos ativos. Verificar concessão, extensão e revogação com admin ou gestor. Mostrar a expiração em horário de São Paulo usando expira_em do servidor.
4. Simular aceite por e-mail e por Google, empresa removida, acesso vencido com a tela aberta, perda da última empresa e troca de empresa. O 404 é compartilhado com empresa inexistente. Atualizar a lista sem afirmar a causa do erro.
5. Validar o envio no ambiente de teste com ambos os estados da flag e coordenar a ativação com o backend após a publicação do frontend.

## Resultado local em 15/12/2026

- Integrados os commits das PRs #640 (1c167db) e #633 (b8fca39) em codex/pendencias-release-626. O conflito no backend simulado foi resolvido preservando as contas de teste das duas PRs.
- Implementadas a correção #637, a leitura do plano na sessão, a restrição no consentimento e a republicação da Ajuda. O CSV fora do formato ainda pede confirmação do mapeamento para conferir o sinal antes de enviar.
- Lint e build passaram. A suíte Vitest passou com 3.470 testes em 191 arquivos. Após refinar a detecção de D/C e incluir mais um caso, os 135 testes de CSV, mapeamento e Central passaram em nova execução direcionada.
- Playwright com o backend simulado concluiu os 51 cenários. O reenvio de JSON excedeu o limite de cinco segundos na verificação da tela seguinte e passou na repetição. Também passou isoladamente sem repetição. Monitorar no CI.
- A simulação de merge com origin/main 0c7fae5 não apresentou conflitos. A Stripe real não foi testada.
- Pendente no GitHub: integrar as alterações na develop, validar o CI resultante e obter nova revisão da #626 antes do merge para main. As duas PRs originais já estão no histórico desta branch de integração.
