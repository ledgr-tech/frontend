# Telas de operador (/admin)

Como o front fala com o backend nesta área, o que está atrás de flag e o que foi decidido. Movido do CLAUDE.md sem reescrever; mantenha aqui, não no CLAUDE.md.

- **City and state in `/admin`** (backend #184): the account list shows "Local" and filters by `?uf=` (the 27 `UFS` or `nao_informada`; anything else does not reach the backend), `/admin/estados` is the count of `GET /admin/contas/por-uf`, each row opening the filtered list. A backend before #184 answers that route with a 422 (it falls into the detail route), and the screen says so; without the fields, every account reads "não informada". `/admin/[conta]/pagamentos` is the account's whole payment history (`GET /admin/contas/{id}/pagamentos`, 20 per page), linked from the detail, which keeps the 12 most recent.

- **Promoções por plano (#392)**. Em /admin/promocoes, o operador consulta a lista paginada, cria um código de uso imediato e pode encerrá-lo. A duração do desconto é independente da validade de resgate em São Paulo. O valor em reais vai em centavos. Resgates nulos indicam indisponibilidade. O painel distingue os conflitos pelo campo codigo. Sem a rota, o operador vê o aviso de indisponibilidade.

## Navegação e formatação do painel

Os links de seção, linha, paginação e retorno em `/admin` usam `prefetch={false}`. Em listas de contas, o Next consultava as rotas antes do clique só para preparar a navegação. A autorização e as consultas ao backend continuam nas páginas de destino. A formatação de reais reutiliza um único `Intl.NumberFormat`. Outras moedas seguem a moeda informada pela Stripe. Datas sem horário usam `formatarDataBrasilia` no mesmo fuso dos eventos completos.

As tabelas de `/admin` rolam dentro do cartão (`.adm-cartao-tabela`), nunca a página; a paginação fica parada. Medido em `e2e/largura-das-telas.spec.ts`.

## Carregando, falha e volta ao app

- **Volta:** toda tela do painel tem "Voltar ao Ledgr" (`app/(admin)/layout.tsx`), para `/visao-geral` sem empresa: o redirecionamento abre a última em que a pessoa esteve.
- **Falha:** `FalhaDoPainel` (`falha.tsx`) mostra a `FalhaAoCarregar` do app, com "Tentar de novo", e as abas e os filtros continuam na tela. O 422 (período invertido, rota que o backend ainda não tem) mostra só o motivo, porque repetir daria a mesma recusa. A tela de falha é baixada só quando algo falha (`next/dynamic`): junto da tela, passava do limite de `e2e/desempenho.spec.ts`.
- **Carregando:** na troca de telas, `Espera` (`espera.tsx`, usada pelo `template.tsx`, uma por endereço) mostra o esqueleto com as abas já na tela pedida. Não troque por `loading.tsx`: o Suspense dele abre a resposta com 200 antes de o backend dizer quem é operador, e a recusa deixa de ser um 404. Por isso a abertura direta não tem esqueleto. Paginação, filtro e busca ficam na mesma tela e mantêm a lista anterior até a nova chegar.
