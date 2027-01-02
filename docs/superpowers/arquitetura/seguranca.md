# Segurança do frontend

O que vale neste repositório e onde está cada controle. Referência: OWASP Top 10:2025, adotada em 23/12/2026. Leia antes de mexer em sessão, permissão, rota, upload, redirecionamento, cabeçalho, variável de ambiente ou dependência.

**Este repositório é público.** Vulnerabilidade aberta, exceção aceita e relatório de auditoria não entram aqui, nem em issue, PR ou commit: vão para o `ledgr-docs`, que é privado.

## Regras

1. O navegador não é confiável, e Server Action e Route Handler são endpoints públicos: confira no servidor o tipo, o tamanho e o formato de tudo o que chega, mesmo que a tela já confira.
2. Quem autoriza é o backend. A recusa do front por papel melhora a mensagem e poupa a chamada; nunca é a única trava. Regra que só existe na tela é bug.
3. Id que entra no caminho ou na query do backend passa antes pela conferência do formato dele: `ehUuid` ou `pareceUuid`, e `ehPedidoDeConexao` no pedido de conexão. Valor de lista fechada (status, papel, UF) é conferido contra a lista.
4. Segredo nunca leva `NEXT_PUBLIC_`: essas variáveis vão no pacote do navegador. Variável nova entra no `.env.example` na mesma entrega, sem valor real.
5. Token, descrição e valor de lançamento não vão no endereço do navegador (o token de link, só no fragmento), nem em log, Sentry ou Analytics.
6. `dangerouslySetInnerHTML` só com conteúdo gerado no repositório, nunca com texto de usuário, do backend ou da IA.
7. Redirecionamento para fora só para destino conferido no servidor.
8. Falha fecha: sem resposta do backend, a tela diz que falhou e nenhuma ação é liberada por isso. O texto cru de uma exceção não vai para a tela.
9. Controle de segurança não é removido nem afrouxado para algo funcionar. Se a funcionalidade pedida conflita com um deles, pare e pergunte, com as opções e o custo de cada uma.
10. Dependência nova tem motivo na descrição do PR, e script de instalação também. Alerta se resolve atualizando, não desligando a verificação.
11. Dado de teste é sintético. Teste e agente não usam o backend de produção: o local é o `scripts/backend-fake.mjs`.
12. Vulnerabilidade achada fora do escopo não se corrige de passagem: é relatada em particular a quem pediu a tarefa e ganha entrega própria.

## Onde está cada controle

Reuse o que existe; uma segunda versão com outro comportamento é uma falha à espera. Quem cria ou move um controle atualiza esta tabela no mesmo PR.

| Controle | Onde | O que garante |
|---|---|---|
| Token da sessão | `lib/token.ts`, `auth.ts` | HS256 fixo; exige `sub`, `exp` e um `auth_time` inteiro; 7 dias contados do login; sem `NEXTAUTH_SECRET` não assina; `lib/backend.ts` usa o mesmo `lerToken` |
| Sair | `sair` em `app/(auth)/acoes.ts` | chama o `POST /logout` do backend, que encerra a sessão em todos os aparelhos, e apaga o cookie; na conta de demonstração só o cookie sai, para não derrubar os outros visitantes |
| Chamada ao backend | `lib/backend.ts` | único ponto, só no servidor; Bearer, prazo, sem cache quando há token |
| Empresa ativa | `proxy.ts`, `lib/rotas.ts`, `lib/rotas-servidor.ts` | nas telas, vale o UUID do caminho; nas rotas de `/api`, o `?empresa=` conferido com `ehUuid`; a posse quem confere é o backend, a cada chamada |
| Papel | `lib/papel.ts` | `recusaPorPapel` na action, com `ehAdmin`, `podeFecharMes` ou `podeConvidar`: 403 sem permissão, 503 quando o papel não pôde ser lido; o backend repete a regra |
| Operador (`/admin`) | backend, a cada chamada | o front pede sessão e mostra 404 a quem o backend recusa |
| Conta de demonstração | `lib/demo.ts` com `emailDaSessao` | recusa mudar conta, equipe e regras; cada área diz o que mais |
| IP do cliente | `ipDoNavegador` em `lib/backend.ts` | só é repassado com `LEDGR_SEGREDO_PROXY`; conta com os cabeçalhos `x-real-ip` e `x-forwarded-for` escritos pela Vercel: ao mudar de hospedagem ou pôr outro proxy na frente, reveja esta função antes |
| CSP | `lib/csp.ts`, aplicada no `proxy.ts` | nonce por página; as violações vão para `app/api/csp/route.ts`, que registra três campos curtos, sem busca, fragmento nem id de empresa, até 30 por minuto em cada instância |
| Demais cabeçalhos | `next.config.ts` | HSTS, enquadramento, tipo, isolamento da janela, referência, permissões; `/admin` sem cache |
| Upload | `lib/limite-de-upload.ts`, conferido na action | teto de 4 MB; formato e conteúdo são conferidos pelo backend |
| Download | rotas em `app/api/extratos` e `app/api/conciliacoes` | ids conferidos, `no-store`, sempre como anexo |
| Saúde pública | `app/api/saude/route.ts`, `lib/saude.ts`, `scripts/backend-fake.mjs` | `GET /api/saude` consulta `GET /health` sem cookie nem Bearer, inclusive no simulador. Responde 200 ou 503 com corpo `{ ok }` e reusa o resultado por ~10 s. O proxy já exclui `/api`. |
| Destino depois do login | `destinoDepoisDoLogin` em `lib/rotas.ts`; `x-ledgr-caminho` no `proxy.ts` | o `voltar` só leva a uma tela do Ledgr ou ao pedido de conexão, refeito de partes conferidas; da busca, só os parâmetros que as telas leem (`PARAMETROS_DAS_TELAS`), com valor curto, sem espaço nem pontuação, e o endereço inteiro tem teto; o cabeçalho que vier de fora é trocado |
| Atalhos públicos | `redirects` em `next.config.ts` | `/precos` e `/seguranca` vão a destinos fixos do próprio site (`/#preco` e `/privacidade#seguranca`), sem login e sem ler o pedido |
| Destino externo | `urlDeCheckoutValida` e `urlDoPortalValida` (`lib/assinatura.ts`), `destinoSeguro` (`app/(app)/e/[empresa]/conexoes-mcp/acoes.ts`) | Stripe só nos endereços dela; na conexão de IA, só `http(s)`, e a lista de destinos é do backend |
| Chaves por pessoa no navegador | `lib/chave-do-dono.ts` | o que o `localStorage` guarda por pessoa (tutoriais, Novidades vistas, colunas do CSV) usa um resumo do e-mail no nome da chave, nunca o e-mail; as chaves antigas mudam de nome na primeira leitura |
| Colunas do CSV no navegador | `lib/colunas-do-csv.ts` | por pessoa e por empresa, no `localStorage`: o SHA-256 do cabeçalho e o papel de cada coluna, nunca o texto do cabeçalho nem uma célula; no máximo 20 por empresa; fica depois de Sair, porque o uso é de um mês para o outro; a conta de demonstração não lê nem grava |
| Texto por gravar com a sessão vencida | `lib/sessao-vencida.ts` | só no `sessionStorage` da aba, e só no momento em que o app manda ao login; leva o resumo do e-mail, os ids da comparação e o texto, nunca o e-mail, o valor ou a descrição do lançamento; outra pessoa na mesma aba não lê; sai na volta à comparação e no Sair; a conta de demonstração não guarda |
| Token de link | no fragmento, apagado pela página: `#token=` nos links de e-mail, `/relatorio#...` no relatório público | o endereço com o token não chega a servidor, log nem Analytics; o token segue só no corpo da Server Action |
| Sentry | `lib/sentry.ts`, `lib/sentry-build.ts`, `next.config.ts`, `scripts/verificar-mapas.mjs` | Sem cookie, corpo, query, variável da pilha, console nem fragmento. O Sentry envia os mapas só com `SENTRY_AUTH_TOKEN` e apaga os do navegador. O `postbuild` reprova o build se sobrar algum `.map` em `.next/static`. |
| Analytics | `lib/endereco-anonimo.ts` | UUID vira `[id]`; busca e fragmento saem |
| Dados para a IA | `ia-e-conexoes.md` | o que sai e com qual flag |
| CI e GitHub | `.github/workflows/ci.yml`, `.github/dependabot.yml` | `npm audit` das dependências de produção, que reprova em gravidade alta ou crítica; actions fixadas por commit; CodeQL e varredura de segredos nas configurações do repositório; o e2e reusa o build do job `test` sem os `.map` no artefato, roda em três partes (`--shard`), fica de fora do PR que só muda `docs/` e mede acessibilidade em `e2e/acessibilidade.spec.ts`; o job final `ci-ok` reprova se o `test` ou uma parte do e2e reprovar |

Os testes ficam ao lado do arquivo ou da action que usa o controle (`proxy.test.ts`, `next.config.test.ts`, `lib/*.test.ts`, `route.test.ts`, `acoes.test.ts`). Mudou o controle, o teste prova o uso permitido **e** a recusa.

## Antes do PR

Diga na descrição o que foi conferido e como, o que não foi testado e qualquer mudança em controle desta tabela. Não escreva que "está seguro" nem que os testes passaram sem ter visto o resultado. Os itens de segurança do `revisor` (`.claude/agents/revisor.md`) saem daqui.
