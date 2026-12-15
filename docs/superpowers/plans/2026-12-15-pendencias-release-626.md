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
