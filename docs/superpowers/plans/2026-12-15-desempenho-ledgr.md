# Desempenho do Ledgr

Plano de 15/12/2026 para retomar em sessões independentes. Rodadas autorizadas até aqui cobrem o motor, as animações da landing e o login. As demais etapas aguardam autorização. A cota disponível varia por sessão e pela semana. Registrar o progresso ao fim de cada etapa.

## Como retomar

1. Confirmar branch, HEAD e alterações locais nos dois repositórios. A referência inicial inclui mudanças **sem commit**. Preservar essas mudanças e a pasta principal do frontend. Não publicar, integrar ou commitar sem pedido.
2. Trabalhar no frontend em `Desktop/frontend/.worktrees/mascote-na-landing` (`teste/mascote-na-landing`, base `4406c37`). O estúdio fica em `Desktop/ledgr-videos` (`noite/mascote-v6`, base `03dfb7f`). Conferir instruções de cada pasta, guias locais do Next e documentação da área.
3. Identificar a primeira etapa pendente autorizada. Guardar a referência antes de modificar código. Registrar versões, cenários, medições, testes, limitações e o próximo passo neste arquivo. Não misturar uma alteração sem ganho comprovado com uma já validada.
4. O motor vem de `noite/`. Executar `node scripts/empacotar-mascote-landing.mjs <diretório-temporário>` no estúdio. Comparar com a cópia na worktree e atualizar somente o artefato gerado em `app/(marketing)/mascote-vivo/motor.js`. Nunca editar o gerado à mão.

## Etapas e critérios de aceite

- [ ] **Referência geral.** Consultar [as medições de novembro](../specs/2026-11-04-landing-travamento-medicoes.md). Medir build de produção com cache vazio e quente, alternar versões e repetir execuções. Comparar página anterior, mesma página com animações desligadas, correção concluída e versão otimizada. Separar transferência comprimida, execução de JS, layout, pintura, memória, CPU, requisições e tempo de resposta. Registrar dispersão e distinguir medições locais de dados de usuários.
- [x] **Motor isolado.** Reduzir trabalho de poses inativas, escritas SVG e leituras que forçam layout. Validar os objetos, transições, postura, toques, reações do login, puxada e descarte. Medir separadamente o tamanho comprimido. Preservar o contrato de `motor.d.ts`.
- [ ] **Pacotes por rota.** Depois da medição geral, comparar o módulo único com a divisão de núcleo e ações do login e landing. Adotar somente se a economia compensar as requisições adicionais e o custo de inicialização. *Medido em 16/12: ganho máximo de ~33 KB no login, não adotado.*
- [x] **Execução das animações.** Conferir `relogio.ts`, visibilidade, pré-carga, aba oculta, toque e mouse. Parar desenho fora da tela, tratar retorno sem saltos e cancelar eventos e temporizadores. Testar movimento reduzido e falha de carregamento.
- [x] **Demonstração na landing.** Conferir limpeza dos eventos de cancelamento em `mockup-demo.tsx` após dez ciclos simulados. Testar o controle, a apresentação com a vareta, a tela fixa, Escape, navegação por teclado e toque.
- [ ] **Carga inicial da landing.** Medir CSS compartilhado, fontes locais, imagens, preços e hidratação do topo. Validar fluidez em aparelhos físicos e a reutilização da demonstração pela Ajuda. *Feito em 16/12, menos o aparelho físico e a tarefa de hidratação no celular (rodada 3B).*
- [x] **Login.** Retirar a espera artificial de 700 ms do caminho da autenticação e manter feedback em paralelo. Proteger contra envio duplo, respeitar bloqueio por tentativas e preservar demonstração, erros e privacidade dos campos.
- [x] **Visão Geral e avisos.** Medir leitura de `carregarVisaoGeral` na página e na barra. Contar requisições por par e arquivo, bytes e latência. Testar resumo de avisos no servidor, reutilização de leitura e concorrência limitada. Preservar mês incompleto, atualização após mutações, isolamento de sessão e empresa. Registrar necessidades de backend à parte. *Feito em 16/12 (rodada 4); o endpoint de resumo do mês depende do backend.*
- [ ] **Conciliação.** Medir busca, ordenação, agrupamento, seleção, painel e somas com 100, 1.000, 5.000 e 10.000 linhas sintéticas e paginação acima do limite. Evitar recálculos e renderizações completas. Virtualizar somente se necessário. Validar centavos, totais, foco, teclado, seleção filtrada, justificativas, aprovações e fechamento.
- [ ] **Demais módulos.** Revisar upload, extratos, histórico, fechamentos, empresas, equipe, configurações, assinaturas, cobrança, Ajuda, IA, conexões, administração e relatórios públicos. Priorizar gargalos medidos. Avaliar carregamento sob demanda de painéis e divisão de CSS/JS por rota. Respeitar CSP, permissões, dados privados e regras de cache.
- [ ] **Regressões.** Rodar lint, Vitest, build e Playwright com backend falso. Adicionar cenários com animações ativas, pois a configuração padrão reduz movimento. Definir limites por rota com base nas medições estáveis e registrar no CI. Documentar mudanças na arquitetura da área e entregar comparativo antes/depois.

## Cenários e metas propostas

- Celulares de 320 a 412 px, tablet de 768 px, notebooks de 1366 e 1536 px, desktop de 1920 a 3440 px. Incluir rotação. Repetir o perfil histórico de 412 × 823, 1,6 Mbps, RTT de 150 ms e CPU 4× mais lenta. Testar também CPU 6× mais lenta.
- Rolar repetidamente, alternar abas, navegar entre landing, login e app, trocar empresa e manter a sessão aberta. Usar apenas dados fictícios. Conferir perda de quadros, nós retidos e crescimento de memória após aquecimento.
- Metas de laboratório sugeridas para a landing: Lighthouse ≥ 90 móvel e ≥ 95 desktop, TBT ≤ 200 ms. Em campo, acompanhar p75 de LCP ≤ 2,5 s, INP ≤ 200 ms e CLS ≤ 0,1. Buscar 60 quadros/s em desktop e 30–60 em celular. Confirmar que o app autenticado não transfere o motor. Sem regressão funcional ou visual para atingir pontuações.

## Registro das execuções

### 15/12/2026 — Motor isolado

O empacotador reproduziu o motor da correção anterior byte a byte antes do trabalho. SHA-256 de entrada `28359785117A416DC94B133EF6D351CAB97BF686B86414C44EF4951DC7D5FFD3`. SHA-256 da nova geração `9B626BF7E9826BC33A2456DBB7D3642BA851B3215F5DD881D66C9DF83D5FB5F1`. As duas versões incluem trabalho ainda não commitado.

- A capa reutiliza coordenadas na precisão original do SVG. O rosto e as luvas evitam escritas repetidas. O rastro lê as poses anteriores sem cloná-las.
- O acessório segue a ação da pose atual. A ação anterior sai uma vez, sem duplicar o controle em `bravo`. Recortes são criados quando necessários. A escala da puxada acompanha o tamanho do SVG.
- O pacote web exclui ações exclusivas do estúdio. Isso também resolveu a colisão de nomes de `tapar` com a reação de senha do login. O formulário e os componentes do frontend não mudaram nesta etapa.

| Medida local | Antes | Depois |
| --- | ---: | ---: |
| Módulo gerado, bytes | 321.110 | 305.218 |
| Gzip do módulo em Node, bytes | 108.395 | 103.363 |
| Nós no palco de teste após as 16 ações e a vareta | 422 | 388 |
| Mutações de atributos por quadro em repouso | 326 | 109,4 |
| Mutações em acessórios inativos em 30 quadros | 1.710 | 0 |
| Mediana de 180 chamadas em repouso | 615,6 ms | 460,7 ms |
| Mediana de 180 chamadas juntando folhas | 685,35 ms | 443,05 ms |

Chrome 158 sem interface no Windows, Node 24.22.1. Para os tempos, uma instância por versão após instalar as 16 ações, aquecimento e seis pares com a ordem alternada. Cada amostra cronometrou com `performance.now()` 180 chamadas síncronas a `desenhar(1/60)` em repouso e outras 180 após `reagir("juntar")`. Entre amostras, `reagir("sereno")` e 20 passos de 0,1 s. São tempos de execução do motor com DOM, sem esperar pintura entre quadros. Não equivalem a FPS, consumo de bateria ou ganho de carregamento. O gzip é do arquivo isolado antes do build.

O teste de regressão reproduziu as falhas na referência e passou na versão final. As 13 capturas isoladas comparadas por hash ficaram idênticas (café, juntar, controle, bravo, vareta, linha, pilha, dança, espiar, sentado, puxada, espirro e relógio). As verificações do estúdio cobriram as 39 ações. No frontend passaram 24 testes de 7 arquivos.

Para repetir a verificação funcional no PowerShell, a partir da raiz do estúdio, com a worktree e o Chrome instalados:

```powershell
$env:FRONT = (Resolve-Path -LiteralPath '../frontend/.worktrees/mascote-na-landing').Path
node scripts/testar-motor-landing.mjs (Join-Path $env:FRONT 'app/(marketing)/mascote-vivo/motor.js')
node noite/teste-cartoon.mjs
```

Na raiz da worktree, executar `npm run test -- mascote-vivo mascote-do-login mockup-demo --maxWorkers=2`.

### 15/12/2026 — Landing e login

Comparação exploratória no Chrome com `next build`, `next start` e backend falso. A referência já continha o motor otimizado da rodada anterior. Medida de `Performance.getMetrics().TaskDuration` na thread principal durante uma janela de 3,1 s por cenário, com a aba em primeiro plano. Na landing, alinhar o topo de `.problema-mascote` aproximadamente 265 px abaixo do topo da tela e esperar 3 s antes de medir. No login, aguardar 4 s. Uma coleta por combinação, sem restrição de CPU ou rede.

| Tempo de tarefas do navegador em 3,1 s | Antes | Depois |
| --- | ---: | ---: |
| Café em desktop 1440 × 900 | 1.129 ms | 603 ms |
| Login em desktop | 1.016 ms | 449 ms |
| Café em celular simulado 412 × 823 | 708 ms | 409 ms |
| Login em celular simulado | 468 ms | 338 ms |

O topo da landing não solicitou o módulo do motor em nenhuma das duas versões. Com a requisição do motor bloqueada no desktop original, a cena do café consumiu 171 ms e o login 36 ms. As diferenças indicam custo de desenho enquanto a página está aberta. Não são percentuais de ganho na carga inicial nem medições de hardware móvel.

- O motor pode ser baixado a 400 px da cena. O SVG só é montado quando a fração visível atinge o limiar da cena. A aba oculta e a saída da área visível pausam o relógio. A apresentação da tabela para de medir posições fora da tela.
- O relógio comum mira 30 desenhos/s no desktop e 20 no toque em cenas automáticas, 15 na rolagem e até 60/30 por 1,2 s ao interagir diretamente com o mascote. Os tempos da coreografia continuam em segundos. A puxada tem relógio próprio e mede a posição antes de modificar o SVG.
- A demonstração evita renderizar o componente a cada letra, solta o evento de cancelamento ao concluir cada espera e interrompe o roteiro ao ocultar a aba. O login inicia o pedido sem a espera de 700 ms e atualiza a reação do mascote após a pausa.
- Validações locais com Chrome, backend falso, build, lint e 220 testes em 22 arquivos da landing e login. A conta fictícia chegou à área autenticada em ambas as telas. A preferência por movimento reduzido dispensou o download do motor. Rodar `npm run e2e -- mascote.spec.ts` para repetir a verificação das cenas com o SVG real.

**Próxima sessão** — Se a lentidão persistir, separar tempo para abrir o topo e custo durante rolagem em aparelhos físicos. A divisão por rota, a análise de CSS e recursos da primeira tela e as otimizações do sistema autenticado ainda estão pendentes.

### 16/12/2026 — Rodada 3: abertura da landing e do login

Branch `teste/mascote-na-landing`, base `4406c37` com as mudanças não commitadas das rodadas 1 e 2 (nada foi commitado aqui também). Next 16.5.0, React 19.3.1, Motion 14.14.0, Sentry 11.23.0, Node 24.22.1. O `motor.js`, o estúdio, o `package.json` e o `next.config.ts` não mudaram. As regras que ficaram estão em `docs/superpowers/arquitetura/desempenho.md`.

**O que pesava na base.** A landing pedia 461 KB de JavaScript comprimido e 70 KB de CSS; o login, 510 KB e 69 KB.

| Achado | Evidência | O que foi feito |
| --- | --- | --- |
| O Sentry ia inteiro, com replay, feedback e canvas | 184 KB comprimidos, 12% usados, pedidos no meio da hidratação | `lib/sentry-navegador.ts` importa só `init` e `captureException`; baixa depois do `load`, com o navegador livre. 84 KB. Os erros de antes ficam guardados e são enviados (antes se perdiam) |
| O `m` do Motion trazia o `motion` completo | `motion/react` monta os dois no mesmo módulo: 145 KB brutos com arrastar e layout | `motion/react-m`: 92 KB brutos |
| O login baixava o Motion sem usar | a preferência de movimento vinha do `app/reveal.tsx` | `app/movimento-reduzido.ts` |
| O CSS inteiro ia a toda rota | 386 KB; a landing usava 25% e o login 5% | divisão no build por `scripts/estilos-por-rota.mjs` |
| A página toda (21 mil px) era montada antes do topo | layout e estilo somavam mais que o script | `abrir-aos-poucos.tsx` e `html[data-abrindo]` |
| Leituras de layout dentro da hidratação | `puxada-da-pagina`, `rolagem-lateral`, `mockup-demo`, `aviso-de-rolagem` | a primeira medida vem do observador |
| A página esperava os preços até 3 s com o cache vazio | TTFB de 3,20 s com o backend a 2,5 s | espera 100 ms e entrega a régua por streaming: 0,65 s |

**Recursos da abertura (comprimidos, cache vazio).**

| Rota | JavaScript | CSS | Transferência total |
| --- | ---: | ---: | ---: |
| Landing, 1440 px | 461 → 345 KB (−25%) | 70 → 44 KB (−37%) | 871 → 729 KB (−16%) |
| Login | 510 → 358 KB (−30%) | 69 → 21 KB (−70%) | 680 → 479 KB (−30%) |
| Cadastro | 366 → 265 KB (−28%) | 69 → 21 KB (−70%) | |
| Visão geral | 486 → 370 KB (−24%) | 69 → 57 KB (−17%) | |
| Central de ajuda | 447 → 330 KB (−26%) | 69 → 57 KB (−17%) | |

O login inclui o motor do mascote (91 KB), que é pedido depois da hidratação. O app autenticado não o pede. Requisições: landing 38 → 38, login 32 → 30 (as folhas de CSS a mais compensam os pacotes que saíram).

**Tempos, mediana.** Chrome sem interface, versões alternadas, navegador aquecido antes de cada carga. Sete cargas, e cinco no 6×. "Interativa" é quando o React assume o primeiro controle da tela. Em ms.

| Cenário, cache vazio | Interativa | Primeira pintura | Maior elemento (LCP) | Bloqueio (TBT) | Layout | Estilo |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Landing, desktop | 998 → 423 | 900 → 512 | 900 → 512 | 127 → 281 | 507 → 474 | 298 → 282 |
| Landing, celular 4× | 4.564 → 3.518 | 1.988 → 2.200 | 2.848 → 2.200 | 1.358 → 1.599 | 1.830 → 1.622 | 944 → 858 |
| Landing, celular 6× | 7.428 → 5.734 | 1.832 → 1.924 | 2.804 → 2.448 | 3.233 → 4.301 | 3.232 → 3.150 | 1.539 → 1.534 |
| Login, desktop | 381 → 340 | 224 → 256 | 224 → 256 | 109 → 114 | 249 → 287 | 530 → 477 |
| Login, celular 4× | 3.141 → 2.594 | 1.536 → 1.736 | 1.788 → 1.736 | 2.096 → 2.012 | 930 → 1.136 | 1.206 → 800 |
| Login, celular 6× | 5.172 → 2.623 | 1.712 → 1.736 | 2.744 → 1.784 | 4.711 → 3.325 | 1.180 → 1.175 | 1.371 → 1.010 |

Celular: 412 × 823, 1,6 Mbps, RTT de 150 ms. Cache aquecido: landing interativa em 976 → 438 (desktop) e 4.347 → 2.640 (celular); login em 440 → 295 e 2.516 → 1.708. CLS zero na landing e até 0,008 no login (a base chegou a 0,063 no 6×). Memória após coleta: landing 6,3 → 6,0 MB, login 8,4 → 7,8 MB. TTFB local igual. A dispersão é grande no celular: o TBT da landing no 4× foi de 989 a 3.290 na base e de 1.250 a 3.001 na nova.

| Lighthouse 13.8, mediana de 5 | Base | Nova |
| --- | ---: | ---: |
| Landing, desktop | 99 | 100 |
| Login, desktop | 98 | 100 |
| Landing, celular | 74 | 74 |
| Login, celular | 73 | 77 |

Uma das cinco coletas da base no desktop falhou (nota 0) e não muda a mediana. O Lighthouse rodou sobre o build anterior ao último ajuste do `por-que.tsx`, que voltou a medir dentro da hidratação.

**O que piorou ou não melhorou.** O TBT da landing não caiu: a primeira pintura saiu antes ou perto da base, e a hidratação passou a contar como bloqueio. No celular, a primeira pintura parcial (só o cabeçalho) da base era até 0,2 s mais cedo; agora o primeiro quadro já é o topo inteiro. A meta de 90 no Lighthouse do celular não foi atingida: faltam cerca de 1 s de tarefas longas, do React, da medida da janela do hero e, no login, da montagem do mascote.

**Testado e descartado.**

- `__SENTRY_TRACING__` em `compiler.define`: 19 KB brutos a menos num pacote já adiado, e mudaria também o servidor.
- `experimental.turbopackChunking`: de 2 a 4 KB a menos por rota, com 3 a 6 requisições a mais. O `next/image` e o `next/link` continuam repetidos em até três pacotes (~9 KB cada) por causa da tela de erro.
- `content-visibility` permanente: cortaria o mascote na borda das seções e erraria âncoras.
- Adiar a medida da faixa "Por que o Ledgr": ~40 ms a menos, mas um clique cedo em "Assinatura" parava 5.600 px antes.
- Partir o `globals.css` em vários arquivos: oito testes o leem e ele muda em várias branches.
- Divisão do motor por rota: login e landing compartilham 58,5 KB comprimidos; são 2,1 KB só do login, 5,3 KB só da landing e 27,5 KB que a passagem não exercitou (ações sorteadas). O ganho máximo no login é de ~33 KB, num pacote pedido depois da hidratação. Fica para a 3B, se a instrumentação confirmar as ações sorteadas.

**Validação.** Lint limpo, 3.495 testes em 203 arquivos e build. Playwright: 49 de 50 com o build de produção e o backend falso limpo. A falha (`fluxos-principais`, "reenviar JSON") acontece igual na base e a `develop` já a corrige em `0eb624e`. Estilo computado de todos os elementos em 35 telas, quatro combinações de largura e tema (134 mil elementos), mais um passeio por cliques entre landing, login, app e Central: igual à base. Capturas da landing, login, cadastro e termos em dez resoluções: iguais, fora a linha de 1 px do cabeçalho, que só existe na captura de página inteira, e o ruído da landing a 320 px, que a base também tem contra ela mesma. Cenas com animação ligada: café, puxada, vareta com Escape, controle, play sozinho, sentado, FAQ e reações do login. O botão "Pular" não foi exercitado no navegador. Âncoras, recarga e voltar param onde paravam.

**Arquivos.** Novos: `scripts/estilos-por-rota.mjs` e o teste, `app/estilos/*.css`, `app/(marketing)/layout.tsx`, `app/(auth)/layout.tsx`, `app/(marketing)/abrir-aos-poucos.tsx` e o teste, `app/movimento-reduzido.ts`, `lib/sentry-navegador.ts`, `lib/avisar-erro.test.ts`, `app/pacotes.guarda.test.ts`, `app/(marketing)/page-precos.test.tsx`, `docs/superpowers/arquitetura/desempenho.md`. Alterados: `postcss.config.mjs`, `instrumentation-client.ts`, `lib/avisar-erro.ts`, `app/layout.tsx`, `app/reveal.tsx`, `app/globals.css` (só a regra da abertura), os layouts de `(app)`, `(ajuda)`, `(admin)` e `(publico)`, `aviso-de-rolagem.ts`, `recuperar-senha.tsx`, `mascote-do-login.tsx`, e na landing `page`, `hero`, `precos`, `por-que`, `fio-da-trilha`, `mockup-demo` (e o teste), `rolagem-lateral` e os componentes de `mascote-vivo/` (só o import da preferência e, na puxada, a medida inicial).

**Achados que já existiam e continuam.**

- Abrir direto `/#preco` para ~5.600 px antes da seção: "Por que o Ledgr" cresce depois que o navegador rolou.
- Ir e voltar entre landing e login retém ~2.400 nós e ~0,6 MB por volta. O Motion guarda cada alvo de `useScroll({ target })` num mapa global que não esvazia.

**Limitações.** Medições locais num i5-1235U, sem aparelho físico nem dado de usuário. O INP não foi medido. O notebook passou parte da sessão na bateria; as tabelas acima são de depois, na tomada.

**Próxima sessão (3B).** Reduzir a tarefa de hidratação da landing no celular: a janela do hero muda de escala por JavaScript e refaz o layout, e as seções abaixo da dobra poderiam hidratar em partes com `Suspense`. Corrigir a âncora `/#preco` junto, dando à faixa a altura certa antes do JavaScript. No login, medir a montagem do SVG do mascote. Depois, aparelho físico.

## Rodada 3B — abertura e navegação entre landing e login (16/12/2026)

Na worktree `teste/mascote-na-landing`, sobre a rodada 3 ainda sem commit. O motor gerado e o estúdio ficaram intactos. As cenas continuam com as mesmas taxas de quadros.

- A vitrine passa a aplicar o zoom com a largura entregue pelo `ResizeObserver`. Saiu a leitura síncrona da largura e a nova renderização da tabela a cada ajuste. A divisão em capítulos com `Suspense` foi testada e retirada porque não demonstrou ganho consistente.
- O hero, os fios, a demonstração e a faixa lateral usam `useProgressoDaRolagem`. O acompanhamento começa perto da tela e o callback de `scroll` é desligado na desmontagem. O teste de memória fez seis visitas à landing alternadas com o login, sem recarregar o documento, com coleta de lixo a cada saída. As três referências fracas por visita apontavam para o topo, a faixa e a demonstração. Antes, 18 de 18 alvos continuavam vivos. Depois, zero de 18. A contagem de nós no login passou de 3.025 → 15.047 para 586 → 586. Isso mede a retenção desses elementos, não toda a memória do navegador.
- Abrir `/#preco` deixava os planos a 5.655 px do topo. A página agora respeita a margem de 72 px após medir a faixa e as réplicas. A correção inicial é cancelável e só ocorre na abertura. Conferido entre 390 e 1440 px, inclusive com movimento reduzido.
- O relógio deixou de desenhar uma pose neutra escondida. As entradas `espreitar`, `entrar` e `cair` já pintam a primeira pose. No Chrome com CPU 4× mais lenta, alternando as versões no mesmo processo, a mediana de montar o SVG e iniciar a cena do login foi de 166,5 para 131 ms (−21%). O teste isolado usou o motor local com oito amostras por versão após aquecimento. Não inclui rede nem a pintura final do navegador.
- A revisão da separação de CSS manteve o plugin da rodada 3. Os testes de distribuição das regras e dos pacotes iniciais fazem parte da validação da rodada.

**Validação.** Build de produção e ESLint dos arquivos alterados passaram. Dos 241 testes de marketing, login, folhas de estilo e pacotes, 240 passaram na rodada conjunta. O teste que aguardava o desenho neutro foi atualizado para aguardar a montagem e confirmar que o desenho é dispensado. Os três testes desse arquivo passaram na repetição. No Chrome, os oito casos de `e2e/mascote.spec.ts` passaram em desktop e celular emulado. Cobrem a âncora, o botão Pular por clique e toque, a liberação da rolagem, o foco da senha, a pausa fora da tela e a preferência por movimento reduzido.

### Desempenho da página inteira

Chrome local, build de produção, backend simulado e Lighthouse 13.5 em perfil móvel. Três auditorias por rota e versão, incluindo a primeira leitura e mais duas após reconstruir a versão anterior. O índice de velocidade da máquina informado pelo Lighthouse variou de 1.177 a 2.768. As faixas se sobrepõem e o resultado não comprova ganho global.

| Página | Pontuação anterior | Pontuação 3B | TBT mediano anterior | TBT mediano 3B |
| --- | --- | --- | ---: | ---: |
| Landing | 74, 53, 69 | 52, 67, 65 | 860 ms | 1.284 ms |
| Login | 88, 67, 73 | 71, 73, 72 | 878 ms | 901 ms |

**Pendente.** A meta móvel de 90 segue aberta. Repetir a comparação em condições de CPU estáveis, com atenção ao aumento observado no tempo de bloqueio da landing. Verificar a fluidez da rolagem e o INP em aparelho físico. O ADB não encontrou aparelho conectado nesta sessão.

## Rodada 3C — processamento inicial da landing no celular (16/12/2026)

O navegador abria toda a página nas primeiras folgas, mesmo sem rolagem. Na captura de diagnóstico, a abertura das seções distantes ocupou vários quadros longos entre 4,5 e 6,5 s. Manter essas seções com `content-visibility: auto` diminuiu o trabalho de layout no topo.

**Implementação.** Até 680 px, em uma nova navegação para `/` sem âncora, o hero e os números ficam liberados. As seções seguintes saem da contenção a 1.000 px da tela e permanecem abertas. Os links internos, o hash, a tecla End e a transição para uma tela maior liberam as medidas restantes. As estimativas de altura da barra de rolagem consideram os capítulos mais longos, especialmente Preços. A vitrine usa `memo` para evitar renderizar a tabela novamente só porque o hero atualizou a preferência de movimento. O motor, o FPS e o desenho das cenas foram preservados.

**Método.** Os dois builds de produção rodaram lado a lado, com o mesmo backend simulado e o mesmo Chrome. Três pares por teste, alternando a ordem 3B/3C, 3C/3B, 3B/3C. A comparação usa a 3B medida novamente nesta sessão. Os números da sessão passada foram coletados com desempenho de CPU diferente.

| Medianas na abertura de `/` | 3B | 3C |
| --- | ---: | ---: |
| Lighthouse móvel 13.5, desempenho | 78 | 87 |
| Lighthouse, maior elemento visível (LCP) | 4.446 ms | 3.573 ms |
| Lighthouse, tempo total de bloqueio (TBT) | 241 ms | 200 ms |
| Lighthouse, mudanças de layout (CLS) | 0 | 0 |
| Chrome 4×, tempo de layout | 1.234 ms | 705 ms |
| Chrome 4×, recálculo de estilos | 676 ms | 546 ms |
| Chrome 4×, bloqueio após a primeira pintura | 1.280 ms | 760 ms |

O Lighthouse deu 76, 80 e 78 na 3B e 88, 84 e 87 na 3C. A primeira carga da 3B teve custo extra de otimização da imagem. Mesmo nos dois pares seguintes, o TBT e o LCP da 3C foram menores. No teste separado por CDP, a tela foi de 412 × 823, CPU 4× mais lenta, latência de 150 ms, 1,6 Mbps e cache desabilitado. O bloqueio nessa série soma o excedente de 50 ms de cada tarefa longa após a primeira pintura até 10,5 s. O Lighthouse calcula o TBT com outra janela.

**Validação.** Build de produção, TypeScript, 245 testes de marketing, login, CSS e pacotes e 11 testes de navegador. Nas larguras de 320, 390, 412, 680, 681 e 1.440 px, as capturas da primeira tela com movimento reduzido foram idênticas às da 3B. O salto ao fim chegou ao rodapé em todas elas. O último ajuste foi na estimativa para larguras até 380 px, após as medições de desempenho em 412 px. O menu levou aos preços com margem de 72 px. Também foram exercitados a troca de largura, a rolagem até o fim, Pular, a pausa do mascote e o formulário do login.

**Limites.** A meta de 90 permanece aberta. O teste de abertura mede o topo da página. Parte do trabalho passou para a aproximação das seções ou para a navegação por âncora. O próximo passo é medir a resposta ao toque, o salto até Preços e a rolagem em um celular real antes de considerar mudanças adicionais. O ADB não detectou aparelho conectado.

## Rodada 4 — Visão Geral, dashboard, barra superior e avisos (16/12/2026)

Na worktree `teste/mascote-na-landing`, sobre `8c34544`, sem commit. O estúdio e o backend ficaram intactos.

**Diagnóstico.** Abrir qualquer tela do app custava cerca de 12 + 6N chamadas ao backend, com N conciliações no mês. Quatro causas:

1. A deduplicação do Next estava desligada. O `fetch` com `signal` sai da memoização do React (`next/dist/server/lib/dedupe-fetch.js`), e `lib/backend.ts` sempre passa o prazo. `/execucoes`, `/fechamentos` e `/me` iam mais de uma vez no mesmo render.
2. A barra de cima repetia a Visão Geral inteira. Depois de cada carga, em qualquer tela, uma Server Action lia as linhas de todos os pares do mês e as mandava ao navegador só para contar os avisos.
3. N+1 nos arquivos. Cada extrato do mês era aberto em `GET /extratos/{id}` só para contar `erros`, número que `GET /extratos` já traz em `linhas_nao_lidas`.
4. Sem teto de concorrência. Com 100 conciliações, 300 chamadas de uma vez para um backend com 20 conexões ao banco.

Os avisos também só mudavam ao recarregar a página.

**Implementação.** `chamarBackend` sem opções passa pelo `cache` do React, por render. `carregarVisaoGeral` foi dividida em "mês em foco" e linhas. `carregarAvisos` e `carregarContextoDoAssistente` leem só o par mais recente e devolvem o resultado pronto. O layout começa a ler os avisos junto com o `GET /me` e passa a promessa à barra. As linhas não lidas vêm da lista, com a leitura por arquivo de reserva. As leituras por par têm teto de 8. Decisões, lotes, aceites e conciliações novas avisam a barra, que relê só os avisos 2 s depois da última mudança. As regras de manutenção estão em `arquitetura/desempenho.md` e `arquitetura/conciliacao.md`.

**Método.** Dois builds de produção lado a lado (`8c34544` e a rodada 4), o mesmo Chrome aquecido, versões alternadas, backend falso com dados sintéticos atrás de um proxy que conta chamadas, soma 40 ms de latência e simula as 20 vagas do banco. Cinco repetições por cenário, mediana e faixa. i5-1235U na tomada, plano Equilibrado. "Conteúdo" é o título do estado do mês visível; "avisos", o contador na barra.

| Visão Geral | Chamadas | Pico simultâneo | KB do backend | Conteúdo (ms) | Avisos (ms) | Memória JS (MB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 conciliações | 12 → 7 | 8 → 5 | 4 → 2 | 166 (139–220) → 178 (134–203) | 499 (479–610) → 417 (378–458) | 5,3 → 5,2 |
| 1 | 18 → 8 | 8 → 5 | 121 → 60 | 208 (149–209) → 182 (163–214) | 649 (577–709) → 449 (426–500) | 5,5 → 5,4 |
| 10 | 72 → 17 | 32 → 10 | 1.180 → 586 | 291 (264–308) → 285 (232–322) | 720 (704–753) → 451 (368–476) | 6,1 → 5,3 |
| 50 | 312 → 57 | 152 → 10 | 5.900 → 2.929 | 535 (496–676) → 521 (496–566) | 1.106 (1.053–1.242) → 373 (350–430) | 9,0 → 5,3 |
| 100 | 614 → 109 | 300 → 9 | 11.803 → 5.890 | 1.088 (960–1.176) → 897 (882–926) | 2.231 (2.028–2.380) → 372 (350–459) | 12,5 → 5,2 |
| 120 em 12 meses | 74 → 18 | 30 → 8 | 845 → 417 | 305 (261–325) → 292 (261–315) | 719 (648–763) → 438 (400–461) | 5,8 → 5,3 |
| 3 de 3.000 linhas | 48 → 19 | 11 → 5 | 10.309 → 5.154 | 464 (400–551) → 441 (418–465) | 1.069 (931–1.315) → 420 (395–575) | 11,7 → 5,3 |

A Server Action da abertura acabou: com 100 conciliações, ela trazia 743 KB comprimidos (6,8 MB abertos). Até 50 conciliações, a diferença no tempo do conteúdo está dentro da dispersão; o ganho ali é dos avisos, das chamadas e da memória.

| Outros cenários (3 repetições, salvo indicação) | Antes | Depois |
| --- | ---: | ---: |
| Conciliações, 10 no mês: chamadas / avisos | 36 / 578 ms | 5 / 419 ms |
| Conciliações, 50 no mês: chamadas / avisos | 156 / 1.102 ms | 5 / 438 ms |
| Extratos, 50 no mês: chamadas / avisos | 162 / 998 ms | 12 / 470 ms |
| Backend lento (400 ms), 50: conteúdo / avisos | 3,8 / 7,2 s | 3,4 / 0,9 s |
| Backend lento (400 ms), 100: conteúdo / avisos | 7,3 / 14,0 s | 6,3 / 1,3 s |
| Cache frio, 10 (5 repetições): avisos / JS baixado | 759 ms / 370 KB | 460 ms / 369 KB |
| Celular emulado (CPU 4×, 1,6 Mbps), 100: conteúdo / avisos | 1,2 / 7,0 s | 1,0 / 1,8 s |
| CPU do servidor Next por abertura, 10 / 100 | 684 / 2.180 ms | 539 / 808 ms |
| Abrir "Fale com o Ledgr", 50 (1 medição): chamadas / KB / tempo | 152 / 3.469 / 1,1 s | 4 / 1,3 / 0,4 s |
| 15 voltas Conciliações → Histórico → Extratos → Visão Geral: chamadas por volta | 46 | 24 |

A releitura dos avisos depois de cinco decisões seguidas custou 4 chamadas, 2,4 KB e ~100 ms, uma vez.

**Memória na navegação.** Em 20 voltas disparadas por script dentro da página, nós (609) e ouvintes (395) ficam estáveis nas duas versões, e a memória estabiliza em 7,5 MB antes e 6,8 MB depois. Pelos cliques do Playwright, os nós parecem crescer nas duas: são referências que a automação segura, não vazamento do app.

**Consistência.** Texto idêntico em 22 telas (11 por tamanho, com todos os valores em reais) e 44 de 44 capturas iguais pixel a pixel, em 1440 px e 412 px, com e sem o painel de avisos. Falha de extratos, fechamentos, execuções, linhas e `/me`: mesma tela e mesmo contador nas duas versões. 48 respostas simultâneas de duas contas e quatro empresas sem dado trocado; empresa de outra conta dá 404; a resposta segue `private, no-store`. Troca de empresa, voltar do navegador e vinda da Ajuda mostram os avisos da empresa certa. Os links do menu e da Ajuda não disparam leitura por prefetch.

**Validação.** TypeScript, ESLint e build sem erro; as 48 rotas são as mesmas. 3.522 testes em 206 arquivos. Playwright: 59 de 60 com o build de produção e o backend falso limpo. "Reenviar JSON" falha igual em `8c34544`; o `0eb624e` corrige o próprio teste, que não esperava a troca de rota, e com ele o build desta rodada passa 3 de 3. Na primeira medição a tela quebrava ao hidratar: a promessa do servidor é um thenable do React e `.catch().then()` não funciona nela. Corrigido, com teste. Segunda revisão do diff pelo Copilot, sem achados.

**Descartado.** Cache entre pedidos (dado financeiro privado). Pular a leitura dos pares sem divergência pelas contagens da execução (risco de número diferente das linhas). Mostrar a Visão Geral em pedaços (muda a tela e não reduz trabalho). Teto acima de 8: com o backend lento encurtaria a espera, mas uma só abertura tomaria quase todas as conexões do banco.

**Limites.** Medição local, backend falso e latência simulada; nada foi medido em produção nem em aparelho físico. O custo das consultas no Postgres não aparece aqui. A Visão Geral ainda lê as linhas de todos os pares do mês (N chamadas): o frontend não tem de onde tirar os totais sem elas. Uma mudança feita por outra pessoa só aparece nos avisos na próxima carga.

### Proposta ao backend: resumo do mês

Não existe hoje. Um `GET /resumo-do-mes?competencia=AAAA-MM` (nome a decidir) trocaria as N leituras de linhas por uma. A base está pronta em `app/services/fechamentos.py` (`de34d56`): `pares_do_mes` e `resumo_do_mes`, três consultas cada, qualquer que seja N.

- **Dados:** processados, batidos, pares com valor aceito, valor em aberto, pendências por categoria e lado com quantidade, valor e a linha de maior valor (id do par e da linha), aguardando aprovação, linhas não lidas por arquivo, e do par mais recente a execução, os saldos e as divergências abertas.
- **Regras a preservar:** rodada vigente de cada extrato do banco; mês em foco (o aberto mais recente, ou o mais recente); execução sem período; decisão vigente e aprovação por gestor; valores em decimal com duas casas; empresa pelo `X-Ledgr-Empresa` e o papel de quem pede; dizer quando algo não pôde ser contado, em vez de mandar zero.
- **Diferença a resolver antes:** `resumo_do_mes` conta para o fechamento. "Valor em aberto" e "pendentes" da tela saem de `dashboard/resumo.ts`. Os dois precisam dar o mesmo número, com um teste de contrato comparando as duas contas.
- **Benefício estimado, não medido:** de 109 para ~10 chamadas com 100 conciliações, e de ~5,9 MB para poucos KB entre o backend e o Next.

### Para as próximas rodadas

- **Rodada 5, conciliação.** A comparação lê até 10 páginas de 1.000 linhas em sequência (`todasAsPaginas`). Medir em paralelo, com o teto, antes de pensar em virtualizar. Medir também recálculo de busca, ordenação e somas com 1.000, 5.000 e 10.000 linhas.
- A busca da barra é uma Server Action e entra na fila das outras ações; um Route Handler com cancelamento resolveria.
- `GET /extratos/{id}` segue um a um na tela Extratos, só para os arquivos com linha não lida, sem teto.
- Aparelho físico e INP seguem pendentes.

**Como retomar.** As mudanças estão sem commit na worktree. A bancada (backend falso de volume, proxy e scripts) ficou só na pasta temporária da sessão.

## Rodada 4B — pendências do mês e concorrência (16/12/2026)

Na worktree `teste/mascote-na-landing`, sobre a Rodada 4 ainda sem commit. O estúdio, a API e as regras que efetivam o fechamento permanecem iguais.

**Escopo dos números.** A saudação e as respostas locais do assistente distinguem o par mais recente dos demais. Os detalhes financeiros são do par lido. As outras conciliações vigentes usam a mesma contagem de pendências da lista, sem buscar suas linhas. O sino reúne as pendências das outras conciliações em um aviso. O cabeçalho identifica quantas conciliações têm pendência e o cartão mantém o número de linhas pendentes.

Com duas conciliações de outubro, a mais recente resolvida e a anterior com cinco pendências, o assistente dizia que outubro estava 100% conciliado. No Chrome, a saudação e a resposta local agora identificam as cinco pendências, e o sino mostra um aviso que leva a Conciliações. Com vários pares, a confirmação fica em Fechamentos. Aprovação pendente, linha não lida ou leitura parcial impedem que o roteiro declare o mês pronto. O teste de 10.001 linhas exercita o corte depois da página 10.

**Concorrência.** Uma fila por render divide oito vagas entre as conciliações, as páginas da lista de extratos e as consultas individuais de recuperação. O layout e a página compartilham a primeira conciliação e a leitura dos extratos. Chamadas de outras funcionalidades e outros pedidos têm orçamento separado.

| Visão Geral, 30 pares | Pico na auditoria | Pico na 4B | GETs na 4B |
| --- | ---: | ---: | ---: |
| Lista de extratos disponível | 8 | 8 | 38 |
| Lista indisponível, detalhes por ID disponíveis | 16 | 8 | 98 |

Build de produção local e backend simulado com 40 ms por GET, duas repetições por cenário. A recuperação ainda lê os 60 arquivos. O ganho é o limite de requisições simultâneas. O uso de conexões no banco real e a latência de produção não foram medidos. O caso paginado com 1.010 extratos foi verificado em teste unitário.

**Validação.** Vitest com 3.533 testes em 206 arquivos. Após o ajuste final de texto, também passaram 243 testes nas cinco suítes diretamente afetadas. Build com as mesmas 48 rotas, TypeScript, ESLint nos arquivos alterados e `git diff --check`. No Chrome, passaram os nove testes de avisos, empresas e navegação. Em 24 respostas de duas contas e quatro empresas simuladas, os dados e avisos corresponderam às referências de cada sessão. O cenário de falha na lista e nos detalhes dos extratos mostrou a leitura incompleta no sino e no assistente.

**Continuação.** Revisar o conjunto 4 e 4B antes do commit e seguir para as medições da comparação de conciliações na 5B. As consultas de detalhes da tela Extratos seguem um fluxo separado e ficam para a análise da 6A.

## Rodada 5B — tabela de conciliação (16/12/2026)

Base `ea083fd` na branch isolada `codex/5b-conciliacao`. Os cálculos da tabela foram separados por dependência, com índices para navegar entre linhas e componentes de linha memoizados. O formatador de moeda é reutilizado. O teste de regressão verifica que passar o mouse não refaz busca, ordenação, agrupamento, largura ou soma e que marcar uma linha atualiza a soma sem reordenar.

Tempos locais em ms, antes → depois. Chrome em produção local com backend simulado, 1550 × 900, movimento reduzido, linhas sintéticas sem grupos. Abertura até a quantidade esperada de linhas no DOM. Interações medidas até o segundo quadro de animação após o evento. Foco é a mediana de sete eventos de mouse. As outras colunas têm uma observação por versão e volume.

| Linhas disponíveis | Abertura | Foco | Primeira seleção | Busca sem resultados |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 2003 → 1590 | 119 → 35 | 164 → 71 | 106 → 71 |
| 1.000 | 1825 → 953 | 603 → 38 | 627 → 309 | 272 → 73 |
| 5.000 | 3945 → 1639 | 3621 → 127 | 4469 → 1417 | 2865 → 736 |
| 10.000 | 9597 → 2253 | 8011 → 295 | 10244 → 4015 | 8797 → 4231 |
| 10.001 | 10856 → 3693 | 10776 → 169 | 10997 → 2509 | 9162 → 3081 |

A máquina teve carga variável, com testes concorrentes em parte da referência. Os números são indicativos. Ambas as versões exibiram apenas 10.000 de 10.001 linhas. A rodada não muda a paginação nem inclui virtualização.

**Pendências para 5C.** Medir em condições controladas a primeira seleção, as seleções seguintes, a remoção de milhares de linhas na busca, a ordenação e os grupos. Separar o tempo de cálculo do custo de atualizar o DOM. Comparar com renderização parcial, preservando foco, navegação pelo teclado, seleção fora dos filtros e totais. Tratar a leitura acima de 10.000 separadamente.

**Validação.** Build de produção com TypeScript, lint dos arquivos de código, 718 testes em 26 arquivos e 15 testes no Chrome passaram. Os testes no navegador cobriram fluxos principais, uso da comparação e painel entre 1.100 e 1.440 px.

## Rodada 5C — montagem progressiva da comparação

Na worktree `codex/5b-conciliacao`, a partir de `b664358`. O navegador monta até 200 linhas inicialmente e acrescenta blocos ao se aproximar do fim. Um grupo que cruza o limite entra por inteiro. A navegação pelo painel também revela a linha de destino. A busca do app, a ordenação e o cálculo da seleção usam todo o resultado carregado. Há controles para mostrar mais ou tudo, inclusive para usar a busca nativa do navegador.

Medição exploratória em produção local com Chrome, 1550 × 900, dados sintéticos sem grupos, máquina compartilhada com testes. Tempos em ms até o segundo quadro de animação após cada evento. Foco é a mediana de sete eventos, seleção e busca têm uma observação por volume. A abertura da 5C mede até o primeiro bloco, a da 5B media até a montagem da tabela inteira. Por isso os tempos de abertura não são diretamente comparáveis.

| Registros disponíveis | Montados inicialmente | Abertura 5C | Foco 5B → 5C | Primeira seleção 5B → 5C | Busca sem resultados 5B → 5C |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 100 | 1818 | 35 → 39 | 71 → 106 | 71 → 107 |
| 1.000 | 200 | 1164 | 38 → 35 | 309 → 108 | 73 → 90 |
| 5.000 | 200 | 2019 | 127 → 41 | 1417 → 111 | 736 → 88 |
| 10.000 | 200 | 1859 | 295 → 49 | 4015 → 200 | 4231 → 194 |
| 10.001 | 200 | 3148 | 169 → 48 | 2509 → 175 | 3081 → 256 |

Com 100 linhas, os três tempos aumentaram nesta amostra e, com 1.000, a busca também. Repetir com carga controlada antes de atribuir causa. A rolagem acrescentou o segundo bloco em todos os volumes acima de 200. Os blocos anteriores permanecem no DOM. O custo pode voltar a crescer ao chegar ao fim ou escolher mostrar tudo.

**Pendências.** A leitura do frontend ainda cobre no máximo dez páginas de mil. A API já aceita `limit` e `offset`. Planejar separadamente uma busca paginada que preserve grupos, ordenação, somas e transparência sobre resultados parciais. Medir uma sessão longa até o último bloco, inclusive ordenação e agrupamento em dados variados.

O build e os 15 cenários do Chrome passaram. Em uma prova de 600 registros a 375 e 1550 px, as 32 divergências fora do primeiro bloco também foram selecionadas. No painel de desktop, Próxima levou da linha 200 à 201. A auditoria independente da 6B-1 em cópia separada passou no build, 3.599 testes e 49 cenários do Chrome. Pendências do backend registradas em ledgr-tech/backend #339 a #343.
## Rodadas 6B-0 e 6B-1 — motivos das linhas não lidas em Extratos (16/12/2026)

Na worktree `teste/mascote-na-landing`, sobre `ea083fd`, sem commit. O backend ficou intacto.

**Diagnóstico.** `listarExtratos` abria em `GET /extratos/{id}` cada arquivo com linha não lida, todos de uma vez e sem teto, para o painel mostrar os motivos de um só. Todos os motivos iam ao navegador.

**Implementação.** A galeria usa a contagem que já vem em `GET /extratos`. O painel lê os motivos do arquivo aberto pela `situacaoDoExtrato`, uma leitura por vez, e pula os painéis que já fecharam. O que foi lido vale enquanto a galeria e a lista são as mesmas. Na falha, a contagem fica com "Tentar de novo". Acima de 50 motivos, o resto abre num botão. As regras estão em `arquitetura/conciliacao.md` e `arquitetura/desempenho.md`.

**Método.** Dois builds de produção lado a lado, versões alternadas a cada carga, Chrome aquecido, dados sintéticos com semente fixa, backend falso com 20 vagas. 40 cenários, 5 repetições por versão, 400 cargas sem falha. Mediana e faixa. O i5-1235U estava na tomada, mas limitado pela própria máquina (79% do desempenho): cada carga só começava com um cálculo de controle dentro da faixa normal. A primeira medição, só da referência, confirmou as contagens, mas teve os tempos descartados por essa limitação. Os tempos servem para comparar as versões, não como valores absolutos.

| Extratos, com problema | Chamadas | Detalhes | Pico | KB do backend | HTML (KB) | Galeria utilizável, backend de 5 ms | Galeria utilizável, backend de 200 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10, 10% | 6 → 5 | 1 → 0 | 4 → 4 | 30 → 29 | 78 → 77 | 368 (319–627) → 351 (336–503) | 483 (464–501) → 501 (491–507) |
| 10, 100% | 15 → 6 | 10 → 1 | 11 → 4 | 37 → 30 | 84 → 79 | 411 (361–570) → 357 (336–373) | 509 (490–541) → 506 (495–524) |
| 100, 10% | 15 → 5 | 10 → 0 | 11 → 4 | 92 → 84 | 322 → 314 | 390 (370–417) → 412 (369–461) | 540 (527–554) → 570 (557–591) |
| 100, 100% | 105 → 6 | 100 → 1 | 79 → 4 | 160 → 86 | 376 → 327 | 559 (363–630) → 432 (415–556) | 1.364 (1.349–1.576) → 561 (551–567) |
| 500, 10% | 60 → 10 | 50 → 0 | 49 → 4 | 264 → 224 | 1.288 → 1.254 | 614 (383–692) → 649 (591–916) | 1.934 (1.907–1.953) → 1.295 (1.276–1.453) |
| 500, 100% | 510 → 11 | 500 → 1 | 277 → 4 | 610 → 229 | 1.562 → 1.310 | 965 (831–1.119) → 658 (608–681) | 6.676 (6.586–6.807) → 1.305 (1.284–1.478) |
| 1.000, 10% | 115 → 15 | 100 → 0 | 80 → 4 | 470 → 391 | 2.490 → 2.425 | 650 (632–733) → 579 (556–865) | 3.583 (3.561–3.608) → 2.481 (2.459–2.498) |
| 1.000, 100% | 1.015 → 16 | 1.000 → 1 | 668 → 4 | 1.159 → 400 | 3.034 → 2.537 | 1.516 (1.493–1.889) → 554 (527–560) | 13.199 (13.064–13.413) → 2.503 (2.486–2.691) |

Tempos em ms; o pico é o do backend de 5 ms. Sem arquivo com problema, as chamadas são as mesmas (5, 5, 10 e 15). O detalhe que resta com 100% é o do arquivo que já abre no painel. As chamadas restantes são do layout, dos avisos, da lista e das execuções.

**Custo.** O painel abre no mesmo tempo, com a contagem. Os motivos, que já estavam na página, agora chegam depois: 52–65 ms → 88–129 ms com 500 e 1.000 arquivos e backend de 5 ms; 6–69 ms → 229–298 ms com 200 ms de latência; até 1,2 s no celular com CPU 4× mais lenta e 1.000 arquivos. Reabrir um arquivo não fez chamada em nenhuma das 400 cargas. Com 4.000 motivos num arquivo, os nós da página com o painel aberto caem de 16.848 para 4.998.

**Em aberto.** Com 100 extratos e CPU 4× mais lenta, as tarefas longas da abertura subiram na mediana (5–6 → 7–8), com faixas que se sobrepõem em parte. O controle com 15 repetições, registrado na 6B-E3, não confirmou a piora com 10% de problema.

**Validação.** TypeScript, ESLint (fora de `test-results/`) e build com as mesmas rotas. 3.599 testes em 208 arquivos e 49 testes no Chrome antes do último ajuste do esqueleto; depois dele, build e 253 testes da área. Não rodaram os e2e que exigem a porta 8000 (assinatura, promoções, janela com rolagem) nem o do mascote. De 16 telas comparadas com a referência, 14 são idênticas e duas diferem em 1 nível de cor em 255.

**Limites.** Medição local e latência simulada; nada em produção nem em aparelho físico. A lista segue lendo até 10 páginas em sequência, e cada cartão custa ~45 nós (44.896 com 1.000 extratos): é o que sobra da espera com backend lento e ficou fora desta rodada.

## Rodada 6B-E3 — páginas da lista de Extratos ao mesmo tempo: testada e não adotada (16/12/2026)

Na worktree `teste/mascote-na-landing`, sobre a 6B-1 ainda sem commit. **A leitura continua em série.** Só entraram testes e documentação.

**Controle da 6B-1 (celular, CPU 4× mais lenta, 200 ms, 100 extratos).** 6B-0 e 6B-1 alternadas, 15 repetições por versão e cenário, 60 cargas sem falha. Uma tentativa anterior, interrompida com 5 e 4 repetições quando outra sessão ocupou a CPU, foi descartada.

| Arquivos com problema | Medida | 6B-0 | 6B-1 | 6B-1 pior em |
| --- | --- | ---: | ---: | ---: |
| 0% (mesmas chamadas) | Tarefas longas | 9 (7–11) | 9 (6–11) | 5 de 15 |
| 0% (mesmas chamadas) | Bloqueio, ms | 1.969 (920–3.539) | 2.159 (1.073–4.538) | 6 de 15 |
| 10% | Tarefas longas | 7 (5–9) | 8 (6–9) | 9 de 15 |
| 10% | Bloqueio, ms | 743 (374–1.222) | 715 (308–1.584) | 8 de 15 |
| 10% | Galeria utilizável, ms | 2.607 (1.781–4.011) | 2.476 (1.736–3.351) | 3 de 15 |

A piora não se confirmou: com 10%, o bloqueio ficou igual e a galeria respondeu antes em 12 de 15 repetições (mediana das diferenças: −217 ms). Versões com as mesmas chamadas variaram tanto quanto o sinal original. O caso de 100% de problema, que também tinha mostrado bloqueio maior na 6B-1, não foi repetido.

**Contrato.** `GET /extratos` (backend, `origin/develop` `de34d56` e `origin/main` `5be74a3`): até 100 por página, ordem fixa por envio e id, total contado com os mesmos filtros. Cada página se lê sozinha.

**O que foi testado.** A primeira página e depois as outras pelo `emParalelo`, com 2 e com 4 ao mesmo tempo, só em `listarExtratos`. Três builds de produção em rodízio, 10% dos arquivos com problema, 7 repetições na primeira passada e 12 na segunda, que repetiu os casos duvidosos. 384 cargas sem falha. Nas três versões: 5, 10 e 15 chamadas com 100, 500 e 1.000 arquivos, nenhuma leitura de detalhe na abertura. O pico total foi de 4 chamadas em série e com 2 páginas, e de 5 com 4 páginas.

Galeria utilizável, em ms: mediana (faixa). A última coluna diz em quantas repetições 2 e 4 páginas ganharam da série. "Celular" é 375 px com CPU 4× mais lenta.

| Arquivos, aparelho, latência | Em série (6B-1) | 2 páginas | 4 páginas | Ganhou (2 e 4) |
| --- | ---: | ---: | ---: | ---: |
| 100, computador, 5 ms | 815 (481–1.507) | 744 (575–820) | 641 (450–969) | 4/7 e 5/7 |
| 100, computador, 200 ms | 627 (610–668) | 639 (620–723) | 686 (608–782) | 4/7 e 2/7 |
| 500, computador, 5 ms | 635 (408–990) | 639 (414–685) | 656 (414–786) | 3/7 e 4/7 |
| 500, computador, 200 ms | 1.307 (1.288–1.498) | 906 (870–1.104) | 924 (698–985) | 7/7 e 7/7 |
| 1.000, computador, 5 ms | 701 (598–1.198) | 842 (786–1.158) | 897 (813–1.293) | 3/12 e 3/12 |
| 1.000, computador, 50 ms | 1.149 (1.021–1.661) | 938 (818–1.443) | 895 (720–1.306) | 9/12 e 8/12 |
| 1.000, computador, 100 ms | 1.543 (1.502–1.880) | 1.127 (1.055–2.081) | 936 (845–1.332) | 11/12 e 12/12 |
| 1.000, computador, 200 ms | 2.521 (2.503–2.907) | 1.722 (1.699–2.052) | 1.288 (1.236–1.628) | 7/7 e 7/7 |
| 100, celular, 200 ms | 2.165 (1.966–2.900) | 2.156 (2.093–3.011) | 2.634 (1.852–2.780) | 3/7 e 4/7 |
| 500, celular, 200 ms | 4.291 (3.061–5.583) | 4.763 (3.124–6.352) | 3.901 (3.370–4.907) | 6/12 e 9/12 |
| 1.000, celular, 50 ms | 6.962 (6.149–8.994) | 5.966 (5.416–7.428) | 6.731 (5.225–7.861) | 9/12 e 8/12 |
| 1.000, celular, 200 ms | 4.209 (3.867–6.274) | 6.411 (3.573–9.081) | 6.385 (5.350–7.256) | 2/12 e 0/12 |

Com 100 arquivos há uma página só: as três versões fazem o mesmo, e a diferença é ruído.

**Decisão.** Os cartões aparecem antes sempre que há mais de uma página, e o computador ganha a partir de 50 ms. Mas a tela demora mais a responder com 1.000 arquivos no computador com backend de 5 ms e no celular com 200 ms, onde 4 páginas perderam em todas as repetições. Como o ganho não é seguro, ficou o comportamento anterior. Hipótese não comprovada: a lista chega enquanto o navegador ainda prepara o resto da página, e os 44.896 nós disputam a CPU com isso; em série, com 200 ms, ela chega depois.

**Para retomar.** Reduzir antes o custo dos cartões e medir a latência real entre o front e o backend em produção. Aí o teste é este, no lugar de `listarExtratosDoBackend()` em `listarExtratos`:

```ts
const primeira = await chamarBackend<ListaExtratosAPI>(paginaDeExtratos(0));
const paginas = Math.min(Math.ceil(primeira.total / EXTRATOS_POR_PAGINA), MAXIMO_DE_PAGINAS);
const outras = await emParalelo(Array.from({ length: paginas - 1 }, (_, i) => i + 1), 4, (numero) =>
  chamarBackend<ListaExtratosAPI>(paginaDeExtratos(numero)),
);
// um envio no meio da leitura desloca as páginas: o repetido conta uma vez
const porId = new Map([primeira, ...outras].flatMap(({ itens }) => itens).map((item) => [item.extrato_id, item]));
```

**Defeito antigo encontrado, não corrigido.** Se um arquivo é enviado entre a leitura de duas páginas, a lista em série repete um arquivo e perde outro. A quantidade bate com o total, então a tela não avisa. Está em `todasAsPaginas`, fora do escopo desta rodada.

**Validação.** Com o código final: TypeScript, ESLint (fora de `test-results/`), build com as mesmas rotas, 3.612 testes unitários em 208 arquivos e 22 testes no Chrome. Os testes novos cobrem ordem, limites de página (0, 1, 100, 101, 200, 999, 1.000 e o teto de 10 páginas), falha no meio (401, 403, 404 e 500) e total alterado por um descarte. Respostas fora de ordem foram testadas na versão paralela; em série não acontecem.

## Rodada 6B-3 — renderização da galeria de Extratos (16 e 17/12/2026)

Na worktree `teste/mascote-na-landing`, sobre a 6B-1 e a 6B-E3 ainda sem commit. Só mudaram `extratos/galeria.tsx`, o teste dela e a documentação. `todasAsPaginas`, `globals.css` e o backend ficaram intactos.

**Diagnóstico (E5, E6 e E7 da 6A).** Cada clique refazia o filtro, as cinco contagens, os grupos e todos os cartões. `agrupar` copiava a lista do grupo a cada arquivo, com custo quadrático. O painel montava de uma vez o seletor com todos os arquivos do outro lado.

**Implementação.**

- `Cartao`, `Grade` e `Painel` memoizados, com funções e listas estáveis. Escolher redesenha o cartão anterior e o novo.
- Contagens, filtro, ordem e grupos só são refeitos quando a lista, o filtro ou o agrupamento muda. `agrupar` passou a linear.
- Mês recolhido não acompanha filtro nem seleção; atualiza ao abrir.
- A pílula de filtro ou agrupamento responde no toque, e os cartões vêm em seguida (`useDeferredValue`).
- O seletor do painel abre com a opção sugerida e recebe as outras logo depois.
- As nove linhas decorativas da folha vão em HTML pronto, só com números calculados. Os elementos da página são os mesmos; o React guarda menos.

**Método.** Builds de produção, versões alternadas a cada carga, dados sintéticos, backend simulado, computador em 1440 px e celular em 375 px. Com interações: 144 cargas com 10% de problema (4 por versão e cenário) e 24 com 0% e 100% (3 por versão e cenário). Só abertura: 336 cargas (7 por versão e cenário). Nenhuma falha. Cada carga com interações tem 10 seleções. As cargas feitas na bateria ou com outra sessão ocupando a CPU foram descartadas e refeitas. "Antes" é a 6B-1.

Seleção de um cartão até a tela mudar, em ms, mediana / p95, backend de 5 ms, 10% com problema:

| Arquivos, CPU | Computador, antes | Computador, depois | Celular, antes | Celular, depois |
| --- | ---: | ---: | ---: | ---: |
| 100, normal | 21 / 34 | 18 / 24 | 30 / 39 | 25 / 31 |
| 100, 4× | 126 / 274 | 93 / 142 | 135 / 179 | 101 / 128 |
| 100, 6× | 281 / 814 | 140 / 259 | 196 / 277 | 168 / 208 |
| 500, normal | 49 / 71 | 25 / 37 | 78 / 103 | 50 / 67 |
| **500, 4×** | 230 / 1.030 | **131 / 157** | 352 / 406 | **212 / 258** |
| 500, 6× | 409 / 662 | 236 / 406 | 581 / 675 | 372 / 483 |
| 1.000, normal | 92 / 119 | 47 / 70 | 128 / 183 | 81 / 128 |
| 1.000, 4× | 484 / 1.047 | 235 / 414 | 523 / 641 | 325 / 404 |
| 1.000, 6× | 609 / 975 | 282 / 616 | 831 / 983 | 492 / 551 |

Com 500 arquivos e CPU 4×, 0% com problema: 225 / 396 → 118 / 172 no computador e 343 / 626 → 195 / 363 no celular. Com 100%: 232 / 472 → 138 / 216 e 320 / 439 → 218 / 368.

**Meta de p95 abaixo de 200 ms com 500 arquivos e CPU 4×.** Cumprida no computador com 10% (157) e 0% (172); com 100% ficou em 216. **Não cumprida no celular**: 258, 363 e 368. Cartões redesenhados por seleção: de todos para 2, em todos os cenários.

**As outras medidas.**

| 500 arquivos, CPU 4× | Computador | Celular |
| --- | ---: | ---: |
| Resposta da pílula "Todos" (INP), mediana / p95, ms | 704 / 976 → 56 / 56 | 720 / 1.120 → 40 / 48 |
| Lista completa depois dela, mediana / p95, ms | 703 / 988 → 790 / 857 | 750 / 1.162 → 811 / 849 |
| Resposta do agrupamento por ano (INP), ms | 1.136 / 2.376 → 64 / 88 | 1.128 / 1.216 → 56 / 72 |
| Lista completa depois dele, ms | 1.128 / 2.361 → 1.330 / 1.355 | 1.124 / 1.223 → 1.409 / 1.605 |
| Recolher um mês, ms | 315 / 387 → 127 / 130 | 347 / 388 → 191 / 207 |
| Galeria utilizável, mediana, ms | 2.640 → 2.744 | 3.066 → 2.935 |
| Tarefas longas na abertura, mediana | 6 → 6 | 7 → 7 |
| Bloqueio total na abertura, mediana, ms | 667 → 709 | 906 → 895 |
| Memória JS na abertura, MB | 11 → 8 | 10 → 8 |
| Memória JS depois das interações, MB | 19 → 13 | 19 → 13 |

A lista completa chega um pouco depois na mediana: é o custo de a pílula responder antes. Elementos na página (4.844, 22.646 e 44.896 com 100, 500 e 1.000 arquivos), HTML, chamadas (5, 10 e 15) e pico simultâneo (4) não mudaram. Com 1.000 arquivos, a memória foi de 16 para 11 MB na abertura e de 32 para 19 MB no fim.

**Abertura.** Não piorou, e quase não melhorou. Comparando cada carga com a sua par (razão depois/antes, mediana e intervalo de 95%): 0,96 (0,88–0,98) no computador e 1,02 (0,98–1,04) no celular. Com 1.000 arquivos no celular, 1,04 (0,94–1,18): há muita dispersão e nenhuma conclusão.

**Série × 2 × 4 páginas, com os cartões novos.** Galeria utilizável, mediana / p95 em ms; na última coluna, em quantas das 7 repetições 2 e 4 páginas ganharam da série:

| Arquivos, aparelho, latência | Em série | 2 páginas | 4 páginas | Ganhou (2 e 4) |
| --- | ---: | ---: | ---: | ---: |
| 500, computador, 5 ms | 521 / 543 | 517 / 563 | 517 / 548 | 2 e 4 |
| 500, computador, 200 ms | 1.259 / 1.278 | 844 / 1.059 | 608 / 612 | 7 e 7 |
| 1.000, computador, 5 ms | 503 / 817 | 680 / 752 | 746 / 762 | 2 e 2 |
| 1.000, computador, 200 ms | 2.422 / 2.756 | 1.873 / 1.907 | 1.187 / 1.494 | 7 e 7 |
| 500, celular 4×, 5 ms | 2.607 / 2.778 | 2.639 / 2.729 | 2.539 / 2.619 | 5 e 6 |
| 500, celular 4×, 200 ms | 2.583 / 2.689 | 2.694 / 2.728 | 2.862 / 3.124 | 0 e 0 |
| 500, celular 6×, 5 ms | 4.304 / 4.405 | 4.140 / 4.312 | 4.164 / 4.615 | 4 e 4 |
| 500, celular 6×, 200 ms | 4.186 / 4.408 | 4.150 / 4.365 | 4.288 / 4.443 | 4 e 1 |
| 1.000, celular 4×, 5 ms | 5.298 / 7.684 | 5.051 / 6.238 | 4.368 / 4.623 | 4 e 5 |
| 1.000, celular 4×, 200 ms | 4.970 / 6.266 | 5.671 / 7.159 | 5.559 / 6.145 | 2 e 3 |
| 1.000, celular 6×, 5 ms | 7.218 / 10.011 | 6.918 / 10.290 | 7.521 / 9.835 | 3 e 3 |
| 1.000, celular 6×, 200 ms | 8.267 / 13.546 | 9.364 / 11.865 | 8.738 / 10.832 | 1 e 2 |

**Decisão: continua em série.** No computador com 200 ms, 4 páginas cortam a espera pela metade. No celular com 200 ms, as duas versões respondem cerca de 7% mais tarde (intervalos de 0–23% e 2–20%), embora os cartões apareçam antes. A condição era o ganho valer também no celular.

**Testado e retirado.** `content-visibility: auto` na folha deixava folhas em branco depois de um salto de rolagem: cerca de 0,7 s com CPU normal e 1,3 s com 4× e 6×. No grupo inteiro, a seleção no celular melhorava (INP de 256 para 152 ms), mas a altura estimada pode fazer a rolagem pular e há corte de contorno e sombra. Renderizar em partes com `Activity` deixou a abertura igual ou pior.

**O que ainda pesa na seleção no celular.** Cerca de metade do que resta vem do cálculo de estilos: o CSS global tem 43 regras com `:has()`, e cada seleção obriga o navegador a reavaliá-las. Num teste sem elas, o INP caiu de 256 para 184 ms. Está em `globals.css`, fora desta rodada.

**Paginação com envio no meio da leitura: proposta, não corrigido.** A lista é lida por posição (`offset`). Um envio entre duas páginas empurra tudo uma posição: um arquivo vem repetido e outro some, e a soma ainda bate com o total.

1. No front, juntar por id. Se os distintos forem menos que o total, reler a lista uma vez; se continuar faltando, mostrar o aviso de lista parcial que já existe. Pega o caso encontrado, sem mudar o contrato. Não pega uma exclusão e um envio que se compensem.
2. No backend, paginar por cursor (envio e id do último item) no lugar da posição. Um envio novo não desloca mais nada. É a solução definitiva e depende de mudança no contrato.

Recomendação: a 1 agora, dentro de `todasAsPaginas`, com teste do envio no meio da leitura em todas as telas que a usam; a 2 quando o contrato for revisto.

**Validação.** TypeScript, ESLint (fora de `test-results/`) e build com as mesmas rotas; 3.620 testes unitários em 208 arquivos e 28 no Chrome. Comparação com a versão anterior em 78 estados (computador, celular e tema escuro): texto, altura da rolagem e árvore de acessibilidade iguais, e diferença de no máximo 5 níveis de cor em 255. Busca na página, teclado, foco, duplo clique e voltar conferidos. Os testes novos contam os cartões redesenhados.

**Limites.**

- Medição local, com CPU e latência simuladas; nada em produção nem em aparelho físico. Com 3 ou 4 cargas por cenário, o p95 das medidas de uma amostra por carga é o pior valor.
- O cruzamento não foi completo: as interações só foram medidas com 5 ms, e 0% e 100% só com 500 arquivos e CPU 4×.
- O tutorial foi conferido no computador, não no celular. Não rodaram os e2e que exigem a porta 8000, nem os do mascote, avisos, empresas, papéis e acesso.

## Rodada 6C — retomada do envio e processamento de CSV

Base `b664358` em `codex/5b-conciliacao`, com a 5C local. A 6B-E3 de Extratos está separada. O trabalho não altera a paginação da lista nem o contrato do backend.

- A tela conserva o ID confirmado de cada arquivo por origem. Ao repetir, consulta o ID salvo e só o substitui se houver 404 ou troca de arquivo. Troca de empresa, par ou extrato da IA remonta a tela. Voltar para corrigir limpa os IDs destinados ao descarte. Uma saída impede iniciar o próximo envio. Um POST que já chegou ao servidor pode terminar.
- A consulta de processamento admite duas novas tentativas seguidas para erros temporários, respeitando a janela de 90 s para iniciar consultas. Não repete automaticamente os envios. Ao importar JSON da IA, o prazo da chamada ao backend passa a 120 s e um timeout avisa da possível criação do rascunho. A hospedagem pode impor prazo menor.
- A escolha de arquivo acima de 4 MiB já exibe erro e bloqueia a ação. As quatro etapas do palco mantêm 350 ms cada, contra 2.200 ms antes. A soma dos mínimos cai de 8,8 para 1,4 s com respostas rápidas. Não é uma medida da duração de uma conciliação real.
- Um arquivo já validado com sucesso na tela dispensa repetir a conferência. CSV a partir de 256 KiB usa um Web Worker local, com alternativa síncrona se indisponível. O mapeamento só roda na etapa de apontar as colunas. Acima de 2.000 linhas, processa e escreve partes de 500, interrompendo resultados obsoletos. A confirmação junta as partes sem gerar uma segunda tabela inteira.

**Medições exploratórias no Chrome local.** A referência síncrona usou CSV canônico. Os números abaixo são durações totais das funções em ms, numa execução por volume e velocidade de CPU.

| Linhas | Análise | Mapeamento | Análise CPU 4× | Mapeamento CPU 4× |
| ---: | ---: | ---: | ---: | ---: |
| 1.000 | 10 | 7 | 15 | 16 |
| 5.000 | 12 | 11 | 39 | 83 |
| 10.000 | 20 | 21 | 122 | 165 |
| 50.000 | 81 | 128 | 419 | 445 |
| 100.000 | 136 | 197 | 650 | 1371 |

No build local, com o backend simulado e 120.000 linhas com D/C (4.080.026 bytes), a primeira versão ainda juntava o CSV inteiro na confirmação. Com CPU 4× mais lenta a maior tarefa nessa etapa levou 477 ms. Depois de escrever em blocos, a maior tarefa da confirmação foi 74 ms. Na análise o máximo observado foi de 108 ms e no mapeamento o observador não registrou tarefa de 50 ms ou mais. Sem desaceleração, nenhuma das três etapas registrou tarefa longa nessa execução. O Chrome abriu o worker sob a política de conteúdo da aplicação. Essas medidas são das tarefas da interface, em uma amostra distinta do teste das funções acima. Não medem o tempo total nem garantem o resultado em aparelho físico.

**Pendências.** Se a gravação ocorrer e a resposta com o ID se perder, ou a tela for recarregada, o cliente sozinho não garante idempotência. Acompanhar [backend #339](https://github.com/ledgr-tech/backend/issues/339). A revisão de linhas da IA e a correção do Histórico seguem para a 6D.

**Validação.** Passaram 499 testes em 12 arquivos, lint dos arquivos alterados na 6C, TypeScript, build e 12 cenários do Chrome (fluxos principais, integração, comparação e papéis). Em prova adicional, o backend simulado respondeu 503 ao segundo envio. Após nova tentativa do usuário, o histórico de uploads foi banco, sistema, sistema, e a comparação abriu. Não houve validação em produção nem em aparelho físico.

## Rodada 6D — Histórico e revisão das importações por IA

Em `codex/5b-conciliacao`, sobre `b664358` com 5C e 6C locais. O formulário de edição mantém os campos na linha ativa. A digitação não executa a formatação das outras linhas nem dos totais. Datas, valores e descrições só seguem para a ação ao salvar. O resumo continua vindo do servidor, inclusive depois de excluir uma linha.

Na tela de Histórico, os grupos e as contagens dos filtros são reutilizados ao selecionar uma folha. O formatador de datas de Brasília é compartilhado. Se houver mais páginas, o gráfico identifica taxas parciais e não infere tendência. A tela e o CSV omitem números de rodada que a página sozinha não consegue garantir, preservam substituições conhecidas e indicam vigência não confirmada para as demais execuções. O botão e o nome do arquivo identificam a exportação de uma página. O CSV continua incluindo todas as execuções da página, independentemente do filtro visual.

### Tempo de resposta da digitação na revisão por IA

Chrome local em build de produção, tela de 1440 × 900, movimento reduzido e dados sintéticos. Mediana de 11 eventos de entrada na primeira descrição, até o segundo quadro de animação após cada evento. A automação conferiu o foco e salvou o texto no servidor simulado. O intervalo inclui a espera pelos quadros e não equivale ao INP de produção.

| Linhas | CPU | Antes | Depois |
| ---: | :--- | ---: | ---: |
| 100 | normal | 33 ms | 33 ms |
| 100 | 4× mais lenta | 50 ms | 33 ms |
| 1.000 | normal | 34 ms | 33 ms |
| 1.000 | 4× mais lenta | 200 ms | 67 ms |

### Validação e dependências

Com 53 execuções simuladas, incluindo versões do mesmo banco em páginas distintas, o Chrome exportou 50 e 3 registros, respectivamente. As duas páginas foram verificadas em 375 e 1440 px, incluindo nomes de arquivo, coluna de rodada, situação e ausência de rolagem horizontal da página. A suíte selecionada passou em 380 testes. Passaram também o build, a verificação de tipos, o lint dos arquivos da rodada e 13 testes no Chrome de fluxos principais, integração, navegação e papéis. O aviso de gráfico parcial foi aplicado ao Histórico. A Visão Geral continua com sua regra anterior.

Os contratos para vigência e numeração globais ([#341](https://github.com/ledgr-tech/backend/issues/341)), taxas mensais completas ([#342](https://github.com/ledgr-tech/backend/issues/342)) e resumo na remoção ([#343](https://github.com/ledgr-tech/backend/issues/343)) continuam pendentes. Não buscar cada extrato individualmente para completar esses dados.

## Rodada 7 — Empresas, Equipe e Fechamentos

Base local `8f856af`, branch `codex/5b-conciliacao`. A tabela de empresas reaproveita a ordem e os resultados dos filtros. O seletor e a tabela usam o mesmo comparador de nomes. As linhas de empresas e pessoas e os cartões de competência só precisam atualizar quando seus dados ou controles mudam. A busca de empresas nos acessos consulta conjuntos de IDs. As duas abas mantêm os formulários montados.

### Medição

Build de produção com Next 16.5.0, Node 24.22.1 e Chrome em 1440 × 900, com movimento reduzido e dados fictícios. Para cada interação, duas amostras de aquecimento e 15 válidas. Mediana do disparo programático até o segundo quadro de animação, incluindo a espera pelos quadros. A busca alternou entre “Of” e “Ofi”, mantendo as 500 linhas visíveis. Medida local de interação com a tela aberta, sem medir o carregamento inicial ou o INP de usuários reais.

| Interação com CPU 4× mais lenta | Base | Versão final | Repetição da versão final |
| --- | ---: | ---: | ---: |
| Selecionar entre 500 empresas | 215 ms | 184 ms | 118 ms |
| Digitar na busca de empresas | 99 ms | 33 ms | 33 ms |
| Selecionar entre 100 pessoas e um convite | 34 ms | 33 ms | 33 ms |
| Trocar de competência entre 60 meses | 63 ms | 64 ms | 39 ms |

Na CPU normal, a seleção de empresas passou de 50 para 33 ms. As demais medianas ficaram entre 33 e 34 ms. O ganho mais estável foi na busca. Em Fechamentos, a variação entre execuções impede afirmar uma redução estável da latência. Os testes confirmam que o cartão de julho não é reformatado ao trocar de setembro para agosto e que a seleção de outra pessoa não recalcula as iniciais do restante da equipe.

Em 412 × 823, com animações ativas e CPU 4× mais lenta, as medianas da versão final foram 150, 33, 34 e 85 ms na ordem da tabela. Não houve transbordamento horizontal da página. A seleção de empresas ainda chegou a 271 ms nessa simulação. Não houve comparação anterior nesse tamanho nem teste em aparelho físico.

### Validação e próximos passos

Passaram 627 testes em 16 arquivos do Vitest, 23 cenários do Chrome, build, TypeScript e ESLint dos arquivos da rodada. O teste de promoções e acessos usou cópia temporária com a porta do backend falso ajustada para 21555. As novas verificações cobrem a atualização das favoritas com busca ativa, a seleção com limite de 100 acessos, os prazos e o reaproveitamento de linhas e cartões.

A paginação compartilhada e as regras de acesso e fechamento não mudaram. Antes de mexer na paginação de Fechamentos, medir separadamente o tempo de rede até a abertura. A próxima frente sugerida é Configurações, Assinaturas e Cobrança. Integrar o trabalho de Extratos somente após a revisão da outra branch.

## Rodada 8 — Configurações, Assinatura e Cobrança

Base local `8f856af` com a rodada 7 na worktree `codex/5b-conciliacao`. Comparação de builds de produção com Next 16.5.0, Node 24.22.1, Chrome com cache desativado, janela de 1440 × 900 e dados simulados.

### JavaScript inicial

Os valores são a soma de `encodedBodySize` dos arquivos JavaScript do Next carregados antes de abrir Configurações, em bytes. O editor de tolerância foi separado da janela porque a Visão geral também o usa.

| Tela | Antes | Depois | Economia |
| --- | ---: | ---: | ---: |
| Visão geral | 364.514 | 351.371 | 13.143 |
| Empresas | 364.887 | 350.889 | 13.998 |
| Assinatura | 369.409 | 355.363 | 14.046 |

A primeira abertura por teclado passa a baixar dois arquivos de 14.949 bytes no total. Quem abre a janela transfere entre 903 e 1.806 bytes a mais no conjunto. O menu antecipa o download quando o item recebe foco ou o ponteiro. As três aberturas locais de cada tela confirmaram que a segunda e a terceira reutilizam o módulo. Esses tempos não representam a primeira abertura em rede móvel.

### Confirmação do checkout

Na referência, três verificações na aba visível geraram três leituras de `/me`, três do catálogo de preços e 27 requisições de componentes do servidor identificadas por `_rsc`. Na versão otimizada, as três verificações leem apenas `/me`. Nos 10,1 segundos seguintes, com a visibilidade simulada como oculta, as três leituras da conta e as três de preços caíram a zero. A confirmação continua dependendo do backend. A atualização do roteador deixou de recolocar `checkout=sucesso` na URL.

No Chrome em 412 px, a mudança para conta ativa no servidor simulado atualizou a tela e o catálogo, encerrou as consultas e abriu a comemoração uma vez. Recarregar não repetiu o aviso. Com 850 ms de atraso nos arquivos da janela, foi possível cancelar com Escape e reabrir Configurações. Não houve pagamento ou contato com a Stripe real.

### Verificações

Passaram o build, TypeScript, ESLint dos arquivos da rodada, 385 testes do Vitest em 19 arquivos e 22 cenários de navegador de assinatura, integração, promoções, acessos, papéis e navegação. As cópias de testes do navegador apontaram para o servidor local na porta 21555. A seleção final do Vitest excluiu os artefatos temporários de Playwright em `test-results`. O build local ainda avisa sobre `metadataBase`.

A próxima frente sugerida é Ajuda, assistente e conexões. Antes da integração, revisar em conjunto os registros de desempenho da worktree de Extratos e desta branch.

## Rodada 9 — Central de Ajuda, Assistente e Conexões

Base local `8f856af` com as rodadas 7 e 8 na worktree `codex/5b-conciliacao`. Build de produção, Next 16.5.0, Node 24.22.1 e Chrome com cache desativado. Amostras locais em 1440 × 900 com servidor simulado. Primeira leitura da Central depois de 1,7 s, com movimento reduzido. O teste do vídeo habilitou o movimento.

### Trabalho inicial

| Página da Central | Elementos antes | Elementos depois | Figuras montadas antes e depois |
| --- | ---: | ---: | ---: |
| Comparação | 6.893 | 2.149 | 10 → 1 |
| Extratos | 5.431 | 2.824 | 3 → 1 |
| Configurações | 2.014 | 1.060 | 3 → 1 |

As requisições do navegador com o parâmetro `_rsc` na abertura passaram de 17 para 6 em cada um desses artigos. Os destinos da lista lateral são carregados ao clicar. O JavaScript inicial da própria Central aumentou 339 bytes. Os arquivos JSON das figuras são compartilhados por página e continuaram com o mesmo tamanho. Depois de percorrer cada artigo, a contagem de elementos voltou ao total anterior. A mudança reduz o trabalho inicial, sem limitar a memória após percorrer todas as figuras.

O JavaScript inicial do app passou de 351.371 para 338.015 bytes na Visão geral e de 350.889 para 337.533 em Empresas. Abrir o Assistente manteve o total da Visão geral. A primeira abertura de “Ajuda desta tela” em Empresas trouxe mais 14.145 bytes em dois arquivos, levando o total a 351.678 bytes, 789 acima do anterior. A medição usa a soma de `encodedBodySize` dos scripts do Next. Não mede tempo de resposta em rede móvel.

### Comportamento e validação

A barra de Empresas em duas linhas cobria o botão de fechar a ajuda. O painel agora mede a barra. O teste em 768 px também revelou que o menu expandido se sobrepunha ao painel. A regra que coloca o painel acima do menu agora cobre larguras até 900 px. Em 1440, 768 e 412 px, o Chrome confirmou clique, Escape, retorno do foco, chegada por âncora na última figura da comparação, ampliação e navegação para Histórico. O Assistente preservou o texto digitado ao fechar e reabrir. No vídeo de Conexões, a simulação de aba oculta não registrou atualizações no DOM durante 2,5 s. Ao voltar à aba o vídeo retomou o movimento. O teste unitário cobre a retomada do mesmo passo.

Passaram 357 testes em 21 arquivos do Vitest, 9 testes de navegação e papéis no Chrome, o build com TypeScript e o ESLint dos arquivos TypeScript da rodada. A lista de empresas no consentimento usa um conjunto para consultar a seleção e preserva a ordem de envio. Os testes não concederam acesso real a terceiros. O próximo escopo sugerido inclui Administração e relatórios públicos. A validação integrada depende da revisão das alterações da outra worktree.

## Rodada 10 — Administração e relatórios públicos

### Tráfego de navegação

Em build de produção local, Chrome com cache de rede desativado, janela de 1440 × 900 e simulador com 25 contas, a primeira página exibia 20 contas. O quadro conta requisições com `_rsc` desde a abertura. Cada linha do painel inclui a anterior. As leituras da API de administração foram iguais nas duas versões.

| Etapa | Antes | Depois | Consultas ao backend |
| --- | ---: | ---: | ---: |
| Abertura | 26 | 0 | 1 |
| Após rolar até o fim | 35 | 0 | 1 |
| Após clicar para ir à página 2 | 41 | 1 | 2 |

Até o fim da rolagem foram poupados 34.956 bytes de respostas de navegação. O JavaScript do painel permaneceu em 246.710 bytes. Os links passam a preparar o destino ao clicar. O ensaio não mediu o tempo do clique em rede de alta latência.

### Relatório e impressão

Os avisos de link inválido e de excesso de tentativas passaram de duas requisições antecipadas cada para zero. O JavaScript do relatório aumentou de 259.587 para 259.687 bytes. O link válido já abria sem requisições antecipadas. O visualizador agora acompanha a troca de fragmento na mesma aba, limpa o relatório anterior, retira o token da barra e descarta respostas antigas. No Chrome a 390 × 844, a sequência de 12 linhas, 3 linhas, link inválido, limite e 1 linha consumiu cinco consultas. Sem token não houve consulta. Repetir após o limite gerou uma nova consulta.

O relatório simulado com 1.000 decisões manteve 57 páginas A4 nas duas impressões. Os hashes do texto visível conferiram após repor o minuto da geração de cada rodapé. Essa comparação não verifica a aparência de cada página. Todas as linhas ficaram montadas para a impressão e a busca.

### Formatação e testes

Em Node 24, o tempo mediano de 1.000 datas em Brasília passou de 23,42 para 7,64 ms. Para 1.000 valores em reais passou de 151,67 para 3,13 ms. Foram 15 amostras após duas de aquecimento, alternando a ordem e conferindo todas as saídas. Esses tempos isolam a formatação. A listagem de contas tem só 20 itens por página.

A primeira execução de navegador passou em 13 de 17 cenários. O teste da promoção agora procura o preço no painel acessível do plano, pois uma cópia oculta também exibia o texto. Os três cenários que acessam o simulador diretamente aceitam a porta local em `LEDGR_FAKE_PORT`, com padrão 8000.

Na repetição, os 17 testes de promoções, acessos, papéis e navegação passaram no Chrome. Também passaram 274 testes em 17 arquivos do Vitest, o build, o TypeScript sem emissão, o ESLint do escopo e a verificação de espaços do Git. O build local avisou sobre a ausência de `metadataBase`. A rodada 11 fica para a revisão conjunta e a regressão após conferir a entrega de Extratos na outra worktree.

## Rodada 11A — regressão local antes de integrar Extratos

Referência local em `codex/5b-conciliacao`, com as rodadas 7 a 10 sobre `8f856af`. O ensaio usa Chrome, build de produção e simulador local nas portas 21554 e 21555. As alterações de Extratos da outra worktree não estão nesta medição.

### Limites no CI

Três aberturas por rota deram os mesmos tamanhos iniciais em bytes descomprimidos. Os limites arredondam uma margem de aproximadamente 5%. Não compare os totais diretamente com os bytes comprimidos medidos nas rodadas 9 e 10.

| Tela | JS medido | Limite JS | CSS medido | Limite CSS |
| --- | ---: | ---: | ---: | ---: |
| Landing | 790.887 | 831.000 | 213.467 | 225.000 |
| Login | 563.050 | 592.000 | 95.010 | 100.000 |
| Visão geral | 785.048 | 825.000 | 303.671 | 319.000 |
| Empresas | 791.038 | 831.000 | 303.671 | 319.000 |
| Administração | 521.243 | 548.000 | 303.671 | 319.000 |

O Playwright mede os scripts e folhas do Next no documento ao concluir cada navegação, com cache de rede desligado e movimento reduzido. A verificação passou em três repetições locais. O workflow está preparado para executá-la no Chromium. O CI remoto ainda não rodou.

### Mascote em movimento

Os 11 cenários do Playwright cobriram a navegação da landing e as cenas de desktop e celular, incluindo o login, o botão de pular, a pausa fora da tela e a mudança para movimento reduzido. Em uma verificação complementar, o Chrome simulou 412 × 823 px em retrato e 823 × 412 px em paisagem, CPU 4× e 6× mais lenta, download de 1,6 Mbps e latência de 150 ms até o login.

Nos dois perfis o motor não foi pedido na abertura da landing. Ao chegar à cena do problema houve uma requisição. Girar e voltar manteve um desenho e nenhuma rolagem horizontal. Ativar movimento reduzido removeu o desenho. No login o mesmo motor foi pedido uma vez, com a camada da frente e a de trás do cartão.

Após a entrada, retiramos a limitação de rede e mantivemos a de CPU. Visão geral, Empresas, Assinatura, Histórico e Fechamentos não pediram o pacote que contém o marcador `data-folha` do motor neste build. Cada rota foi aberta diretamente, sem cache de rede. Não houve erro de página no ensaio. Falta conferir em aparelho físico e obter dados de campo para as metas de fluidez.

### Validação local

Passaram os 3.624 testes em 209 arquivos do Vitest, com quatro processos e tempo limite de 30 s por teste. Os 72 cenários existentes do Playwright passaram sem repetição automática. O novo teste dos limites rodou separadamente e passou de novo em três repetições após o build final. O ESLint, o TypeScript sem emissão, o build de produção e a verificação de espaços do Git passaram. O Vitest registrou avisos de navegação e rolagem do jsdom e um aviso de compatibilidade futura da configuração do Vite. O Next local avisou sobre `metadataBase`.

O simulador de testes continua restrito a localhost. `LEDGR_FAKE_PORT` permite executar a suíte em uma porta diferente da usada por outra worktree. A porta padrão permanece 8000. O lint e o Vitest ignoram os relatórios gerados pelo Playwright.

### Escopo previsto para a 11B ao encerrar a 11A

1. Conferir os commits e os arquivos ainda sem commit de cada frente antes da integração. Revisar especialmente as leituras compartilhadas de conciliações, os testes de Extratos, os estilos e as entradas no plano.
2. Repetir com a galeria final as medições de abertura, troca rápida, falha e nova tentativa, preservando os motivos por arquivo, a empresa, as permissões e o aviso de lista parcial. Conferir a paginação em série com os volumes da 6B.
3. Rodar a suíte integrada e comparar os tamanhos das cinco rotas antes de aceitar mudanças nos limites. Registrar à parte o que ainda depende de backend, aparelho físico e dados de produção.

## Rodada 11B — integração de Extratos e regressão conjunta (17/12/2026)

Na worktree `codex/5b-conciliacao`, sobre `ceb21bd`, foram incorporadas as alterações locais de Extratos da worktree `teste/mascote-na-landing` em `ea083fd`. O histórico das três etapas 6B está antes da 6C. O código e os testes da galeria foram preservados, assim como o carregamento dos motivos por arquivo. A pasta de origem e o backend real não foram modificados.

### Leitura durante um envio

A reprodução antes da correção falhou em cinco testes novos. Depois da correção, os 194 testes de ações de conciliação passaram. A lista permanece em série. O teto é de dez páginas por tentativa, com uma única repetição quando a leitura de mais de uma página encontra uma sobreposição de IDs ou aumento do total. A nova tentativa ignora a reutilização de GETs do mesmo render. A comparação passa a usar também os saldos e a quantidade de aprovações da leitura mais recente.

| Cenário simulado no Chrome | Cartões | Leituras de página | Detalhes no painel |
| --- | ---: | ---: | ---: |
| 100 arquivos, todos lidos | 100 | 1 | 0 |
| 500 arquivos, 10% com problema, primeiro sem problema | 500 | 5 | 0 |
| 1.000 arquivos, todos com problema | 1.000 | 10 | 1 |
| Novo envio entre as páginas, de 101 para 102 | 102 | 4 | 0 |
| Sobreposição persistente em 201 arquivos | 199 distintos com aviso | 6 | 0 |

A listagem em si não consulta detalhes. O painel pode consultar o primeiro arquivo se ele já abrir com problema. A correção cobre o deslocamento observado. Uma exclusão simultânea a um envio pode manter a contagem sem repetir ID e escapar da verificação. Uma garantia de consistência exigiria suporte do backend à paginação por cursor ou uma versão estável da lista.

### Estilos e navegação

Quatro seletores de `app/globals.css` que dependiam de `:has()` agora usam a ordem dos elementos. As margens para o foco se aplicam aos controles abaixo da faixa de filtros. No celular, a abertura e o fechamento do menu consultam o estado da barra lateral que precede o conteúdo. As demais regras e o desenho das folhas foram preservados.

No Chrome em 375 × 812 px, com 500 arquivos, 10% com problema e CPU 4× mais lenta, alternamos as quatro regras antigas e novas na mesma página de produção. Foram quatro blocos por versão, com dois toques de aquecimento e dez medidos em cada bloco. A duração do evento `click` gerado pelo toque usa a API Event Timing do Chrome. Os cartões selecionados tinham leitura normal. Os resultados não são o INP de campo nem usam o mesmo cronômetro da rodada 6B-3.

| Medida | Antes | Depois |
| --- | ---: | ---: |
| Mediana de 40 toques por versão | 212 ms | 168 ms |
| p95 | 248 ms | 200 ms |
| Tempo médio de recálculo de estilo por ciclo com rolagem, incluindo aquecimento | 106 ms | 54 ms |

A meta estrita de p95 abaixo de 200 ms ainda não foi demonstrada. O Chrome arredonda as durações em intervalos de 8 ms. Para perseguir o restante, medir em aparelho físico e separar o tempo de rolagem do painel, estilo e pintura antes de adotar outra mudança.

### Validação local e pendências

- Passaram 3.665 testes em 210 arquivos no Vitest padrão, com seis processos e limite de 30 segundos. Na primeira tentativa, herdar a URL local do Playwright quebrou 22 comparações de endereço. O modo alternativo `vmThreads` apresentou falhas na carga de módulos. A execução válida usou o ambiente próprio dos unitários, sem mudar as expectativas nem excluir testes.
- Os 77 cenários do Chrome passaram em uma execução contra o simulador local, incluindo limites de tamanho, Extratos, login, mascote, foco, painel de comparação, Fechamentos, papéis e troca de empresa. Passaram o ESLint, TypeScript, build de produção e verificação do diff. Permanecem os avisos locais do jsdom sobre navegação e rolagem, do Vite sobre o carregamento da configuração e do Next sobre `metadataBase`.
- As medições não cobrem aparelho físico ou dados de produção. As pendências de contratos do backend seguem separadas. Não houve push, PR ou execução remota. Antes de publicar, manter a entrega consolidada e respeitar a regra temporária de minutos de CI.

## Rodada 12B — comparação grande e medições no app (17/12/2026)

### Leitura e agrupamento

A tela permite pedir linhas depois das primeiras 10.000. Um clique lê até 4.999 linhas novas, com verificação da borda. A busca, a seleção e as somas continuam no cliente. O aviso delimita a parte carregada e a indicação de fechamento aguarda a lista completa. O detalhe de uma linha ainda fora da lista permite continuar a leitura. O limite da carga automática dos outros consumidores foi mantido. A [arquitetura da conciliação](../arquitetura/conciliacao.md) detalha a proteção contra respostas atrasadas e o limite da paginação por posição.

No Chrome local com build de produção e dados sintéticos, foram necessários um clique para 10.001 linhas e dois para 15.001. Nas duas execuções, a seleção da primeira linha permaneceu ativa e a busca pelo texto exclusivo da última retornou só a linha esperada. No build final, completar a lista levou 348 e 876 ms, respectivamente. São testes funcionais com outras verificações em paralelo, sem pretensão de estabelecer um tempo típico.

Na preparação dos lotes, as listas de membros agora crescem sem copiar as entradas anteriores a cada inclusão. Medição isolada das duas funções de agrupamento no Node, comparando com `ceb21bd`, em um único grupo com uma ponta e muitos membros. Duas repetições de aquecimento e dez amostras por versão, alternando a ordem e validando a identidade e a sequência das linhas a cada vez.

| Membros | Mediana anterior | Mediana na 12B |
| ---: | ---: | ---: |
| 1.000 | 2,98 ms | 0,14 ms |
| 10.000 | 193,14 ms | 0,57 ms |

É um caso extremo de cálculo em memória. O ganho não representa a duração de uma navegação nem o comportamento de muitos lotes pequenos.

### Empresas e Fechamentos

Chrome em 412 × 823, com empresas, equipe e 500 execuções mensais sintéticas. A bancada filtra as execuções pela competência quando solicitada. A primeira versão do simulador devolvia 500 itens também nessa consulta e foi descartada. O atraso foi introduzido apenas nas rotas de execuções, extratos e fechamentos. A abertura foi medida da navegação direta até o primeiro cartão no DOM, sem desacelerar a CPU. Descartamos uma abertura por perfil.

| Atraso por chamada | Três aberturas de Fechamentos em ms | Mediana |
| ---: | --- | ---: |
| 0 ms | 334, 375, 385 | 375 ms |
| 120 ms | 894, 886, 942 | 894 ms |
| 200 ms | 1.312, 1.318, 1.305 | 1.312 ms |

Com 500 execuções, são cinco páginas sequenciais de cem. O atraso de rede somado é o principal candidato para uma próxima otimização. Antes de alterar a estratégia, medir a latência real entre o Next e a API e comparar com paginação limitada em paralelo no celular. Não extrapolar o resultado de Extratos para esta rota.

Depois da carga, com CPU 4× mais lenta e 200 ms de atraso configurado, a seleção de empresa entre 500 levou 53 ms na mediana. A busca e a seleção da equipe levaram 36 ms cada. A troca de cartão de Fechamentos levou 59 ms. São quinze amostras depois de duas de aquecimento, da ação programática até o segundo quadro de animação. Sem transbordamento horizontal no cenário. Não medimos INP em aparelho físico. As duas telas permanecem sem mudanças nesta rodada.

### Verificação local

Passaram 1.358 testes em 50 arquivos das áreas envolvidas, build de produção, TypeScript, ESLint e verificação do diff. No Chrome passaram os 18 cenários funcionais selecionados. O teste de tamanho de abertura falhou na primeira passagem por falta de registro de um script da landing. Agora a medição fixa as URLs iniciais e espera o tamanho de cada uma. Os limites ficaram iguais e a verificação passou em três repetições separadas. Permanecem os avisos locais de configuração do Vite, navegação do jsdom e `metadataBase` do Next.

A integração com a 12A e a validação da entrega conjunta estão registradas na seção seguinte.

## Integração 12A + 12B — avaliação da landing, login e mascote (17/12/2026)

### Decisão

Manter o personagem na landing e condicionar a liberação ampla da animação a uma validação nos aparelhos mais lentos. A primeira cena tem custo mensurável quando está na tela. A página inicial chegou a 98 no desktop e ficou abaixo da meta móvel de 90. A próxima investigação de desempenho deve separar o trabalho de abertura, a cena em movimento e a montagem no login.

### Entrega integrada

- A réplica da comparação é construída no servidor e passada como conteúdo de `Hero`. `JanelaEmEscala` observa a largura. Substituímos a chamada direta do componente como função e a cópia recursiva de elementos por um uso declarativo de `Relatorio` com filtro inativo somente na réplica inerte. O app mantém a seleção por categoria.
- A descrição e o botão “Começar agora” passam a aparecer na primeira pintura. A tentativa de antecipar parcialmente a entrada do parágrafo ainda o deixou como maior elemento tardio, com LCP móvel de 5,65 e 5,64 s. Título e adesivos continuam animados. O logo decorativo de fundo usa uma silhueta das três barras em SVG no HTML. No controle inicial a imagem grande do adesivo registrava cerca de 24 KB transferidos e era o maior elemento. A marca original do cabeçalho foi preservada.
- A borda de cima da janela ficou fixa como origem da rotação e o espaço até a demonstração foi reduzido. No Chrome a 390 px, a distância visual do botão à vitrine caiu de cerca de 147 para 32 px. Conferência da descrição, botão, largura e espaço em 320, 375, 390, 412, 768 e 1.440 px, sem transbordamento. A última mudança posterior às capturas afeta somente o menu após clicar em uma âncora.
- O menu estreito espera o fim da animação de abertura para adiantar seções por folga. A fila para se a pessoa fechar o menu. Na navegação por âncora o navegador continua fazendo a rolagem nativa. Uma verificação temporária alinha deslocamentos tardios, respeita a margem da seção e é cancelada ao retomar o controle. A [arquitetura de desempenho](../arquitetura/desempenho.md) traz os detalhes.

### Âncora de Preços

No ensaio anterior à integração, um salto em oito chegou ao ponto correto e voltou 10 px após 114 ms. Na primeira integração, uma chegada em 16 se deslocou 8 px depois de 743 ms, fora da primeira janela de verificação. O teste unitário reproduz uma mudança aos 750 ms, confere toque, roda, teclado e expiração da verificação. O teste de navegador também confere a posição após a primeira chegada.

Com a verificação dos deslocamentos tardios, os 16 saltos ficaram alinhados dentro da margem de dois pixels. Chrome em 412 × 823, oito tentativas por perfil com intervalos de 0, 500, 950 e 1.550 ms até o segundo toque. A duração do evento de clique em Assinatura teve mediana de 152 ms com CPU 4× e 228 ms com CPU 6×, contra 232 e 332 ms nas quatro amostras anteriores por perfil. Houve picos de 1.696 e 696 ms na versão integrada. Esta medição representa a resposta ao clique, não o tempo até o fim da rolagem. O medidor leu a posição 3,45 s depois do toque na última rodada e 2,45 s nas anteriores. Os tamanhos das amostras e a janela de observação diferem. Os picos continuam sendo uma pendência de desempenho.

### Abertura em produção local

Três execuções do Lighthouse por linha, Chrome sem interface, perfil novo e backend simulado. Valores centrais são medianas. O controle anterior usa o build da 12B antes da integração da 12A. O modo sem GPU (`--disable-gpu`) é separado para comparação com o protocolo da 3C.

| Tela | Nota | Amostras | LCP | TBT | CLS |
| --- | ---: | --- | ---: | ---: | ---: |
| Landing móvel anterior | 82 | 74 · 82 · 83 | 4.514 ms | 141 ms | 0 |
| Landing móvel final | 75 | 72 · 76 · 75 | 4.371 ms | 389 ms | 0 |
| Landing desktop | 98 | 98 · 99 · 98 | 980 ms | 36 ms | 0 |
| Login móvel | 74 | 74 · 72 · 74 | 3.145 ms | 829 ms | 0,005 |
| Landing móvel sem GPU | 87 | 87 · 88 · 74 | 3.334 ms | 217 ms | 0 |

A abertura móvel não cumpriu as metas de 90 e 200 ms de bloqueio. O LCP mediano caiu 143 ms, enquanto a nota caiu sete pontos e o bloqueio cresceu 248 ms entre as séries anterior e final. Cada série tem três amostras e os builds não foram alternados. Houve variação mesmo em versões quase idênticas. Um build intermediário com o mesmo topo e a primeira correção da âncora marcou 78, 80 e 81. O relatório original da 12A registrou 77 antes e depois no perfil móvel com GPU. Não é possível atribuir a variação de nota a uma alteração isolada. A nota de 87 sem GPU não representa o perfil principal.

Com movimento reduzido e cache desativado, a soma descomprimida dos scripts e estilos iniciais do Next ficou em 776.233 e 213.274 bytes na landing (limites de 831.000 e 225.000). O login ficou em 563.050 e 94.901 bytes (limites de 592.000 e 100.000). Os limites não mudaram.

### Motor e fluidez

O arquivo que contém o motor não aparece na rede na abertura da landing. Ele aparece na abertura do login com animação, onde o personagem está visível de imediato. As maiores tarefas atribuídas pelo Lighthouse ao arquivo no login foram de 488, 551 e 488 ms. A implementação do login permaneceu igual nesta integração.

Comparamos a cena do café com o mesmo build e apenas o pacote do motor bloqueado no Chrome para acionar a imagem de reserva. Três pares por perfil, ordem alternada em cada par, tela de 412 × 823, cache de rede desativado, rede local. O motor tem 244.268 bytes descomprimidos e transferiu 92.664 bytes quando a cena foi solicitada. Foram zero pedidos antes da cena e um após a aproximação em cada execução normal. A medição precedeu a última revisão da correção da âncora, com o menu fechado e o mesmo arquivo do motor.

| CPU simulada | Cadência da página com desenho estático | Com animação | p95 do intervalo entre quadros com animação | Até o SVG montado após salto direto |
| --- | ---: | ---: | ---: | ---: |
| 4× | 56 quadros/s | 49 (34 a 52) | 35,9 ms | 914 ms |
| 6× | 55 quadros/s | 17 (16 a 19) | 141,3 ms | 1.498 ms |

O teste mede a cadência de `requestAnimationFrame` da página por três segundos com a seção visível. A coluna de p95 é a mediana dos três p95. O relógio do personagem tem limite próprio de desenho. As medições de montagem incluem deslocamento, carregamento e espera pelo SVG. Não medem o tempo de processador isolado. Bloquear o motor mantém a imagem e as outras animações do site. Não houve erro de página nos doze cenários.

### Verificações e próximos passos

Passaram 3.681 testes unitários em 210 arquivos, os 77 cenários do Chrome, TypeScript, ESLint e build de produção. A landing com movimento reduzido e a navegação sem JavaScript também foram verificadas. Nos perfis de CPU 4× e 6×, as cinco telas internas testadas abriram sem solicitar o motor. No teste sem JavaScript a 375 e 1.440 px a descrição, o botão, a vitrine e os planos permanecem no HTML. No perfil de 412 × 823, com latência de 150 ms e 1,6 Mbps, a rotação manteve um desenho, e a preferência de movimento reduzido desativou o SVG. Após o login a restrição de rede foi retirada. Visão geral, Empresas, Assinatura, Histórico e Fechamentos foram abertas diretamente com a desaceleração de CPU mantida. Os cenários do Chrome usaram três grupos com instâncias separadas do simulador local (36, 18 e 23). As medições de desempenho ocorreram antes da suíte completa. Permanecem os avisos do jsdom sobre navegação e rolagem, do Vite sobre a configuração e do Next sobre `metadataBase`. Sem push ou execução de CI.

Antes de publicar a animação para toda a base, testar um Android de entrada e um aparelho intermediário, inclusive clique em Assinatura, rolagem, login e teclado. Priorizar a montagem do SVG no login e testar uma versão com menos atualizações quando a cadência cair de forma sustentada. Comparar a imagem estática com o desenho animado sem alterar a preferência de movimento reduzido. Para a nota de abertura da landing, investigar a distribuição de CSS, fontes e trabalho de layout e hidratação em execuções alternadas. Os contratos do backend e as medições em produção continuam independentes dessa validação.

## Rodada 13 — desempenho adaptativo do mascote (17/12/2026)

Referência local `9ee5dee`. Mesma máquina Windows, Chrome, build de produção, API simulada. As execuções de referência precederam as candidatas. Amostras pequenas e carga variável do computador limitam a precisão. Os resultados servem para decidir o próximo teste em celulares físicos.

### Fluidez com a cena visível

Celular simulado de 412 × 823, toque, cache desativado e animações habilitadas. Cada célula traz as duas execuções. Após encontrar o SVG, medimos dois intervalos consecutivos de 2,2 s. A tabela mostra o segundo para incluir a reação do relógio aos atrasos. FPS mede a cadência da página via `requestAnimationFrame`. O mascote desenha a 20 quadros/s em repouso normal no celular e pode cair para 10. O p95 é o tempo entre callbacks da página em ms. O tempo até o SVG inclui a automação, a rede e a espera pelo elemento, desde a rolagem até a cena do café ou desde o fim do carregamento no login.

| Tela | CPU | FPS antes | FPS depois | p95 antes | p95 depois | Até SVG antes (ms) | Até SVG depois (ms) | Cena final |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Café | 1× | 56 / 56 | 57 / 56 | 18 / 18 | 18 / 19 | 175 / 168 | 175 / 277 | vivo / vivo |
| Café | 4× | 29 / 23 | 53 / 51 | 106 / 72 | 35 / 36 | 1362 / 1821 | 1322 / 3043 | vivo / vivo |
| Café | 6× | 10 / 17 | 42 / 30 | 178 / 89 | 54 / 107 | 1674 / 1611 | 2450 / 1762 | vivo / parado |
| Login | 1× | 56 / 56 | 56 / 56 | 18 / 18 | 18 / 19 | 206 / 203 | 169 / 175 | Duas camadas |
| Login | 4× | 17 / 27 | 46 / 48 | 90 / 71 | 53 / 36 | 1132 / 1254 | 1234 / 1270 | Duas camadas |
| Login | 6× | 5 / 14 | 25 / 23 | 585 / 160 | 89 / 104 | 1672 / 2104 | 1741 / 1959 | Duas camadas |

### Abertura móvel

Medianas de três execuções do Lighthouse móvel em cada versão. LCP mede o tempo até a exibição do maior conteúdo. TBT soma o tempo de bloqueio da página. CLS mede os deslocamentos do layout.

| Tela | Nota antes | Depois | LCP antes (ms) | Depois | TBT antes (ms) | Depois | Notas antes | Notas depois | CLS antes | Depois |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Landing | 70 | 67 | 4432 | 4428 | 530 | 630 | 79 / 70 / 67 | 67 / 57 / 78 | 0 | 0 |
| Login | 75 | 74 | 3141 | 3151 | 741 | 839 | 78 / 73 / 75 | 74 / 72 / 76 | 0.008 | 0.005 |

O Lighthouse identificou o parágrafo `.kin-texto` na landing e `.login-criar` no login em todas as amostras. A meta móvel de 90 não foi atingida. A diferença de LCP ficou em até 10 ms nas medianas. A mediana do TBT cresceu cerca de 100 ms nas duas telas. As faixas das notas se sobrepõem e houve variação ampla entre execuções. O teste não isola o efeito de cada mudança no bloqueio. A abertura móvel permanece pendente.

O Chrome mediu 777.167 bytes de JS e 213.274 bytes de CSS na landing e 563.951 e 94.901 bytes, respectivamente, no login. Tamanhos descomprimidos dos arquivos iniciais com movimento reduzido. No ensaio separado com animação, a landing abriu sem baixar o motor nas seis execuções finais. No login, em 4× e 6×, os dois SVGs ficaram em repouso entre as observações, reagiram ao foco na senha e saíram ao ativar movimento reduzido. A rotação para 823 × 412 não causou transbordamento horizontal.

### Decisão

Manter a animação adaptativa em avaliação. Na cena do café a página ficou mais fluida nas quatro execuções com CPU limitada, inclusive na que precisou da imagem. A primeira montagem ainda demorou até 3.043 ms a 4×. No login o repouso evita continuar desenhando após o aceno. As medições cobrem apenas a simulação em Chrome e não autorizam extrapolar taxas para celulares reais.

Antes de uma liberação ampla, comparar builds alternados em um Android de entrada e um intermediário, medindo o layout do hero, a hidratação, o foco no login e a primeira montagem do SVG. Conferir a troca para a ilustração quando houver atrasos repetidos. A landing precisa de uma análise separada da abertura, pois a primeira cena ainda não requisitou o motor no momento da medição inicial.

### Validação local

Passaram o build de produção, TypeScript, lint, 487 testes em 32 arquivos selecionados (marketing, login, assinatura, adaptadores e limites de pacotes) e os 16 cenários do Chrome em `mascote.spec.ts`, `desempenho.spec.ts` e `uso-acesso.spec.ts`. Esta rodada não repetiu a suíte inteira. Os ensaios usaram o backend simulado local, sem push nem CI.

## Rodada 14 — abertura móvel da landing e do login (18/12/2026)

Referência: `9ee5dee` com as mudanças da Rodada 13, em build congelado. Mesma máquina Windows (i5-1235U), Chrome 158, Lighthouse 13.8, builds de produção locais, API simulada. Referência e candidato em ordem alternada. O processador tem núcleos rápidos e lentos, e o índice de velocidade do Lighthouse variou de 737 a 2.648 para o mesmo build quando o Windows escolhia o núcleo. Por isso o Chrome ficou preso a um grupo de núcleos: lento (índice perto de 1.400, perfil principal) e rápido (perto de 2.600). As notas não se comparam diretamente com as das rodadas anteriores.

### Lighthouse

Mediana (mínimo a máximo). LCP igual ao FCP nos perfis simulados. Tempos em ms.

| Tela | Perfil | Amostras antes / depois | Nota antes | Nota depois | LCP antes | LCP depois | TBT antes | TBT depois | CLS antes | CLS depois | Speed Index antes | Speed Index depois |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Login | Móvel lento | 5 / 5 | 80 (79–81) | 89 (88–89) | 1.064 | 1.065 | 845 (781–963) | 440 (427–488) | 0,005 | 0,008 | 2.209 | 2.142 |
| Login | Móvel rápido | 4 / 3 | 89 (83–89) | 93 (92–96) | 1.067 | 1.064 | 468 (430–675) | 313 (233–349) | 0,005 | 0,006 | 2.091 | 1.932 |
| Login | Móvel sem GPU | 3 / 3 | 81 (80–83) | 88 (86–89) | 1.062 | 1.062 | 792 (703–833) | 481 (459–543) | 0,005 | 0,006 | 2.169 | 2.118 |
| Login | Móvel, navegador sem aquecer | 3 / 3 | 79 (78–80) | 79 (78–87) | 1.062 | 1.068 | 944 (864–1.004) | 910 (506–965) | 0,008 | 0,008 | 2.282 | 2.167 |
| Login | Móvel, limitação aplicada | 5 / 5 | 70 (68–76) | 69 (67–82) | 1.995 | 2.088 | 2.110 (999–2.931) | 2.156 (645–3.108) | 0,005 | 0,006 | 2.522 | 2.607 |
| Login | Desktop | 3 / 3 | 100 | 100 | 253 | 254 | 61 (55–65) | 19 (16–25) | 0,001 | 0,001 | 651 | 623 |
| Landing | Móvel lento | 5 / 5 | 84 (84–87) | 87 (81–89) | 1.362 | 1.361 | 614 (483–636) | 498 (436–749) | 0 | 0 | 2.267 | 2.271 |
| Landing | Móvel rápido | 5 / 4 | 92 (86–93) | 93 (91–94) | 1.362 | 1.363 | 343 (296–547) | 308 (272–369) | 0 | 0 | 2.088 | 2.024 |
| Landing | Móvel sem GPU | 3 / 3 | 86 (81–86) | 86 (86–88) | 1.362 | 1.361 | 543 (540–782) | 542 (473–557) | 0 | 0 | 1.899 | 1.850 |
| Landing | Móvel, navegador sem aquecer | 3 / 3 | 85 (85–86) | 84 (81–85) | 1.360 | 1.361 | 569 (556–574) | 616 (581–790) | 0 | 0 | 2.234 | 2.322 |
| Landing | Móvel, limitação aplicada | 5 / 5 | 60 (57–62) | 60 (56–61) | 3.023 | 3.141 | 3.262 (2.737–4.321) | 2.981 (1.982–3.630) | 0 | 0 | 3.512 | 3.545 |
| Landing | Desktop | 3 / 3 | 100 | 100 | 331 | 333 | 0 (0–10) | 19 (18–24) | 0 | 0 | 796 | 747 |

No perfil rápido o Lighthouse perdeu a gravação em várias execuções (`NO_NAVSTART`), nas duas versões e também na linha de base. A série foi complementada e só as amostras válidas entram na mediana.

O login melhorou nos perfis móveis lento, rápido e sem GPU, sem sobreposição das faixas. Não houve ganho com a limitação aplicada nem com o navegador sem aquecer. Na landing as faixas se sobrepõem nos perfis móveis: resultado empatado. No desktop o TBT mediano dela foi de 0 para 19 ms; a linha de base da mesma referência tinha marcado 15 ms.

No móvel lento, a maior tarefa potencialmente sentida no primeiro toque (max-potential-fid) caiu de 432 para 267 ms no login e ficou em 465 e 468 ms na landing. A soma do trabalho da thread principal foi de 5.151 para 4.406 ms no login e de 4.568 para 4.399 ms na landing. O JavaScript foi de 2.319 para 2.082 ms e de 1.161 para 1.134 ms.

### Toque durante a abertura

Tela de 412 × 823 em perfil lento. Um toque logo após o FCP: no campo de e-mail seguido de seis letras, e no botão do menu da landing. Cinco execuções por célula, mediana do pior atraso até o navegador começar a tratar o gesto, em ms. Todos os gestos chegaram ao destino nas 120 aberturas.

| Tela | CPU | Cache frio antes | Cache frio depois | Cache quente antes | Cache quente depois |
| --- | --- | --- | --- | --- | --- |
| Login | 1× | 83 (48–127) | 52 (50–70) | 123 (50–151) | 54 (24–77) |
| Login | 4× | 452 (256–1.376) | 281 (192–763) | 467 (360–1.133) | 226 (163–541) |
| Login | 6× | 1.433 (295–1.756) | 540 (208–1.047) | 1.255 (557–2.339) | 748 (197–1.271) |
| Landing | 1× | 32 (23–90) | 27 (19–47) | 169 (141–305) | 176 (152–316) |
| Landing | 4× | 734 (403–2.368) | 1.006 (457–2.075) | 1.122 (826–2.865) | 933 (608–2.214) |
| Landing | 6× | 1.767 (956–5.510) | 1.338 (978–5.484) | 1.153 (990–3.939) | 1.253 (598–4.667) |

As medianas do login caíram nas seis condições, com faixas que ainda se tocam. A landing não mostra direção clara. O tempo até a hidratação variou demais para concluir em 4× e 6×.

### Arquivos iniciais

Descomprimidos, movimento reduzido: landing com 777.276 bytes de JS (777.167 antes) e 213.274 de CSS (igual), 43 requisições; login com 564.466 (563.951 antes) e 94.901 (igual), 31 requisições (30 antes). Limites do teste inalterados.

### Gargalos encontrados

- Login: avaliar o motor, criar o SVG e desenhar a primeira pose formavam uma tarefa de 524 a 548 ms. O ajuste do título forçava mais de 30 layouts na hidratação. Cada letra digitada renderizava o formulário. Os três foram tratados.
- Landing: dois `Intl.DateTimeFormat` criados na importação de `resumo.ts`, 51 ms medianos com CPU 4× em sete execuções. Agora nenhum é criado na abertura.
- Custo restante da landing: primeiro layout (cerca de 480 ms simulados, boa parte texto e fontes do sistema), avaliação do React e do Next, fatias de hidratação e SDK do Sentry (cerca de 120 ms depois do `load`).
- Com CPU 4× a réplica do hero pode gerar o aviso `ResizeObserver loop completed with undelivered notifications`, que já existia. O filtro padrão do Sentry o ignora.

### Experimentos descartados

- **Escala da réplica em CSS** (`zoom: tan(atan2(100cqw, 1048px))`): mesma geometria nas sete larguras, sem ganho. Cinco pares alternados deram nota 82 contra 85 e TBT 708 contra 567 ms; com a limitação aplicada, FCP 2.960 contra 2.466 ms. Desfeita.
- **Pilha de fontes**: tirar as fatias, o `system-ui` ou usar só Arial não reduziu o layout total da landing (1.433 a 1.545 ms). Nenhuma mudança feita.
- **Sentry**: o SDK já é baixado depois do `load` em um módulo único. Reduzir mais exigiria remover captura de erros.

### Validação local

Passaram 3.689 testes unitários em 212 arquivos, TypeScript, ESLint, build e 25 cenários do Chrome (`mascote`, `desempenho` com medição ligada, `uso-acesso`, `fluxos-principais` e `uso-navegacao`). O atalho da demonstração foi testado em um build separado, com conta sintética.

Capturas da página inteira em movimento reduzido nas sete larguras e em 823 × 412: login sem nenhum ponto diferente. Na landing, quatro larguras saíram idênticas, e em 823, 1.440 e 1.920 px a diferença ficou abaixo de 0,03%. Em 320 px foi de 1,4% na primeira captura e de 0,4% nas duas repetições, o mesmo valor obtido ao comparar a referência com ela mesma. O título do login chegou ao mesmo tamanho nas duas versões em 36 combinações de saudação, largura e atraso da fonte. Também foram conferidos menu, âncora de preços, cadastro, rodapé, senha, teclado, altura reduzida pelo teclado, rotação, aba oculta, inclusive entre a montagem e a primeira pose, movimento reduzido e página sem JavaScript.

### Situação das metas

LCP e CLS cumprem a meta nos perfis simulados. A nota móvel de 90 é alcançada no perfil rápido nas duas telas e não no lento (89 no login, 87 na landing). O TBT móvel de 200 ms não é alcançado. O que sobra é o custo fixo do framework e do texto da página. Falta medir em celulares físicos. Sem commit, push ou CI.

## Rodada 15 — primeiro toque, mascote e uso continuado (20/12/2026)

### Auditoria das rodadas 13 e 14

Referência local em `codex/5b-conciliacao`, commit `9ee5dee` mais os 16 arquivos pendentes das duas rodadas. O build de referência ficou separado do candidato. Medições em Chrome no Windows, backend simulado e dados sintéticos. Sem alterações no motor gerado, no estúdio, na autenticação ou no backend.

- O ator do login usa 12 tempos por segundo. A velocidade de 13,5 pertence à puxada da página. O último gesto de consolo termina perto de 31,5 tempos. A proteção de repouso passou de 2,5 s para 2,75 s.
- A criação do SVG e a primeira pose usam tarefas diferentes. O botão do mascote ficava ativo enquanto aguardava a vez. Agora o toque depende da primeira pose. A mesma regra vale para a instalação de eventos e consultas dos passos e perguntas, que saíram da abertura da landing.
- A saudação isolada, as datas e os valores com formatação sob demanda, a preferência por menos movimento e a adaptação do ritmo foram mantidos.

### 15A e 15B — menu durante a abertura

O menu usa o controle nativo `details`. Já é possível abrir as opções e seguir os links durante o download dos scripts. O React sincroniza o estado na hidratação, e o carregamento gradual das seções verifica se o menu já veio aberto. O ensaio de repetição revelou uma corrida entre Escape e o evento de abertura. O cabeçalho agora consulta o estado nativo ao receber Escape ou toque fora, sem esperar um novo render.

No ensaio que reteve os scripts do Next, a versão anterior manteve o menu fechado. Na nova ele abriu antes da hidratação, continuou aberto depois dela e devolveu o foco ao fechar. As capturas com movimento reduzido cobriram 320, 375, 412, 768, 960, 961 e 1.440 px, mais o menu aberto nas cinco primeiras larguras. Dez pares idênticos. Em 412 px, os dois pares diferiram em 448 pixels (0,132%) dentro do contorno do botão, que recebeu foco via Escape no teste de abertura antecipada.

A primeira comparação alternada coincidiu com outra renderização na máquina. Em 4× o tempo mediano até a mudança do estado do menu foi de 5.974 para 1.830 ms. Em 6× foi de 12.764 ms para 4.101 ms entre as aberturas observadas. O controle abriu em sete das oito visitas até o fim do ensaio e a versão nova em oito. Tempos sob forte disputa de CPU, inadequados para estimar experiência em produção.

Na segunda série, sem testes pesados em paralelo, o novo menu abriu seis vezes em seis. O anterior abriu quatro vezes em seis. Os toques foram enviados pelo Chrome após a primeira pintura de conteúdo, em 412 × 823, com cache frio. Tempo entre o evento de ponteiro e a mudança do estado de abertura no DOM, em ms. Uma célula com duas medidas indica que não observamos a terceira abertura. Não é INP.

| CPU | Referência | Menu nativo |
| --- | --- | --- |
| 4× | 1.103 / sem abertura / 1.935 | 1.127 / 1.135 / 1.210 |
| 6× | sem abertura / 1.841 / 1.584 | 409 / 2.379 / 2.082 |

O navegador pode atender o toque sem esperar o React, mas ainda precisa de tempo livre para executar a ação. Os dados sustentam a melhora na disponibilidade durante a abertura. Não demonstram redução estável do atraso em todas as condições. Nos dois ensaios alternados, 14 de 14 toques abriram o menu novo e 11 de 14 abriram o antigo.

### 15C — primeira pose do login

A área do mascote conserva suas dimensões. Os SVGs das mãos e do corpo só entram no layout após o posicionamento da primeira pose. Na comparação exploratória em 4×, as duas camadas apareceram nas oito visitas. O tempo do SVG até dois quadros após a pose caiu em três dos quatro pares, com dispersão alta (130–4.520 ms na referência, 75–364 ms no candidato). A mudança evita mostrar o desenho incompleto. Não há evidência suficiente para prever a economia de tempo por usuário.

### 15D — repetição e repouso

Em Chrome móvel simulado, após dois ciclos de aquecimento, repetimos 15 vezes o trajeto entre a cena do café e o menu (abrir e fechar com Escape) e 15 vezes a mudança de foco entre senha e e-mail. Os contadores são do Chrome DevTools Protocol, com coleta de lixo solicitada antes de cada leitura. Memória do heap JS em MiB. Os elementos e os eventos são contagens de cada página inteira.

| Página | Heap nos ciclos 0 / 5 / 10 / 15 | Elementos nos ciclos 0 / 5 / 10 / 15 | Ouvintes durante os ciclos | SVG da cena |
| --- | --- | --- | --- | --- |
| Landing | 10,95 / 11,48 / 11,54 / 11,58 | 1.726 / 1.734 / 1.734 / 1.734 | 541 | 1 |
| Login | 9,19 / 8,93 / 9,33 / 9,21 | 333 / 333 / 333 / 333 | 349 | 2 |

Sem erros de página. Após sair da cena do café, a memória ficou em 11,34 MiB e a ocupação da thread principal em 1,1%. No login em foco, sem digitação, a memória terminou em 8,88 MiB, mas a ocupação foi de 23%. Esse ensaio motivou o ajuste final de ritmo. A série curta ajuda a detectar acúmulo por ciclo e não exclui vazamentos em sessões de horas.

Após o aceno, celulares com ponteiro impreciso e cadência normal continuam mostrando a respiração em 10 desenhos/s entre as reações. O formulário volta ao limite de 20 nas interações. Aparelhos com atrasos sustentados conservam o repouso adaptativo. O desktop continua com o ritmo anterior.

Medição alternada em 412 × 823 com toque e sem limitação de CPU, três repetições por versão. Contagem de atualizações do SVG por mudanças de transformação. A ocupação é a variação de `TaskDuration` do Chrome dividida pelo tempo de parede, em uma janela de três segundos após a saudação. Representa a thread principal da página. O teste não mede consumo de bateria.

| Tela de login | Ocupação nas três medições | Mediana | Desenhos/s sem digitar | Desenhos/s ao focar senha |
| --- | --- | --- | --- | --- |
| Referência | 18,3% / 18,3% / 19,7% | 18,3% | 20 | 20 |
| Final | 11,2% / 10,3% / 9,6% | 10,3% | 10 | 20–21 |

Redução de 8 pontos percentuais, cerca de 44% em termos relativos. Com movimento reduzido, o Chrome mediu 777.602 bytes de JS e 213.393 de CSS na landing, 564.557 de JS e 94.928 de CSS no login. Valores descomprimidos. O crescimento frente ao registro da rodada 14 foi de 326 e 119 bytes na landing, 91 e 27 bytes no login. Os limites originais foram preservados.

### Abertura no Lighthouse móvel

Três execuções por rota e versão no Chrome local, alternando a referência e o candidato, sem a afinidade fixa de CPU da rodada 14. As comparações são internas a esta série. As colunas LCP, TBT e CLS mostram medianas. A última coluna é o índice de velocidade da máquina nas execuções, para identificar variações de carga.

| Página | Versão | Amostras | Notas | Mediana | LCP (ms) | TBT (ms) | CLS | Índices |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Landing | Referência | 3 | 71 / 69 / 62 | 69 | 4514 | 564 | 0 | 1974 / 2108 / 2593 |
| Landing | Final | 3 | 70 / 81 / 66 | 70 | 4561 | 526 | 0 | 2192 / 2777 / 1163 |
| Login | Referência | 3 | 84 / 92 / 79 | 84 | 3099 | 411 | 0.008 | 2151 / 2784 / 1289 |
| Login | Final | 3 | 91 / 85 / 79 | 85 | 3059 | 377 | 0.008 | 2704 / 2104 / 1172 |

Uma gravação do candidato na landing falhou com `NO_NAVSTART`. Repetimos apenas essa visita no final da série e usamos as três medições válidas por versão. Ambas as notas medianas subiram um ponto, com faixas sobrepostas e variação grande de velocidade da máquina. O LCP da landing aumentou 47 ms e o do login diminuiu 40 ms. Nenhum desses resultados permite concluir que o carregamento ficou mais rápido. A nota 90, LCP de 2,5 s e TBT de 200 ms continuam pendentes neste perfil. A disponibilidade do menu e a economia em repouso justificam manter as mudanças. A próxima verificação é o primeiro toque, a rolagem e o teclado em aparelhos físicos de entrada e intermediários.

### Validação

- Passaram o build de produção, a checagem do TypeScript e o ESLint. Os arquivos do ajuste final de ritmo também passaram pelo ESLint isoladamente.
- O Vitest executou 3.693 testes em 212 arquivos na primeira passagem, com 3.639 aprovações. As 54 falhas pertenciam a `app/(marketing)/page.test.tsx`. Havia uma expectativa de cinco links de cadastro e um simulador de `matchMedia` sem API de eventos. Após corrigir a contagem para seis, conferir as duas navegações separadamente e proteger a chamada opcional, passaram os 74 testes da página e do cabeçalho. A última série focada de 60, incluindo um teste novo de ritmo, também passou. Os resultados são de passagens complementares.
- Passaram 26 cenários no Chrome com API local, incluindo cadastro no menu, abertura antes do JavaScript, preços, navegação, acesso, orçamento de pacotes, conciliação, reenvio e mapeamento de CSV. Após o último ajuste de ritmo, foram repetidos os 17 cenários de mascote, desempenho e acesso, todos aprovados. A suíte exercita credenciais incorretas de propósito. O jsdom ainda avisa que não implementa navegação e rolagem. No servidor local o script de estatísticas da Vercel está indisponível nas duas versões.
- Sem teste em aparelho físico nem dados de usuários reais. Não houve push nem acionamento de CI.

## Rodada 16 — regressão local e prévia móvel (20/12/2026)

A versão inclui as rodadas 13 a 15 e preserva o mascote na landing e no login. A regressão usou o build de produção local no Windows com API simulada e dados sintéticos. O código da aplicação permaneceu igual durante esta rodada.

### Verificação local

- Build de produção, ESLint e TypeScript aprovados. O Playwright passou nos 78 cenários do Chrome, incluindo os limites de JS e CSS.
- Na primeira passagem do Vitest, 3.693 testes passaram e um falhou. O teste de abertura das configurações verificava a seção assim que o diálogo aparecia. A seleção pode ser atualizada em uma renderização posterior. O teste agora espera o botão Conciliação ficar ativo dentro do diálogo e continua exigindo `aria-current="page"`. A suíte completa passou em seguida, com 3.694 testes em 212 arquivos.
- A verificação adicional da landing e do login cobriu larguras de 320, 375, 412, 768, 1.024, 1.440 e 1.920 px. Sem estouro horizontal. O espaço entre Começar agora e a vitrine ficou em 32 px nas quatro menores larguras e em 57, 77 e 88 px nas demais. Em 375 e 1.440 px, o botão levou ao cadastro e também foi verificada a navegação básica sem JavaScript. Em 412 px, simulamos a rotação e a diminuição da altura disponível para o teclado.
- Em 375 e 1.440 px foram verificadas 18 aberturas de páginas em oito rotas do app, incluindo duas visitas à Visão geral por largura. A seção Conciliação abriu corretamente nas quatro tentativas. Sem erros de página capturados ou estouro horizontal.
- A prévia temporária permite visitar a landing, o login e o cadastro com envio de formulários desativado. No Chrome a 412 × 823, o salto para Assinatura terminou a menos de 1 px do alvo em três verificações. Na chegada há espaço vazio sob “Em todo plano”. O primeiro cartão apareceu ao avançar a rolagem em 320 px, conforme a animação da trilha. O script de estatísticas da Vercel permanece indisponível no servidor local.

### Decisão e próximos testes

Manter o mascote adaptativo. A medição da rodada 15 mostrou queda de 18,3% para 10,3% na ocupação da thread principal do login em repouso com toque simulado. O menu abriu em 14 de 14 tentativas durante o carregamento. A nota móvel mediana do Lighthouse na rodada 15 foi 70 na landing e 85 no login. A meta de 90 segue em aberto. Esta rodada verificou regressões funcionais e os limites dos pacotes. Não houve nova medição do Lighthouse.

Em um aparelho de entrada e em um intermediário, testar a primeira visita sem cache, abrir o menu imediatamente, tocar em Assinatura e verificar o alinhamento após a rolagem. Percorrer as cenas, ativar a redução de movimento no sistema e repetir a navegação. No login, alternar os campos com o teclado visível, conferir o foco e voltar à tela após trocar de aplicativo. Registrar modelo, navegador, rede e qualquer atraso ou salto de posição. O resultado em aparelhos físicos continua pendente.

## Rodada 17 — descanso do mascote na landing e abertura no celular (24/12/2026)

A referência (A) é o build da `develop` no commit `613cc5a4`, em pasta separada. O candidato (B) é esta branch. Chrome no Windows, backend simulado, sem outra tarefa pesada em paralelo. As notas só se comparam dentro desta rodada.

### O que mudou

- As cenas da landing passaram a descansar entre um gesto e outro, como o login e o app já faziam. O tempo da cena freia em meio segundo antes de parar e acelera ao recomeçar. Mouse, toque, passos, perguntas e o próximo passatempo acordam o desenho.
- A pausa das animações fora da tela não valia para `::before` e `::after`, porque um pseudo-elemento dentro de `:is()` é descartado. O anel da dica do mouse animava a página inteira, com 6% a 8% da thread principal no computador, mesmo longe da tela.
- No login e no cadastro, em telas de até 440 px, a mão do aceno saía da tela de 13 a 21 px. O mascote ficou 22 px mais à esquerda.
- O menu lateral com o mascote antigo só aparecia na réplica da Central de ajuda. A landing usa a réplica sem o menu. O desenho foi trocado pela pose parada do mascote novo, e o menu saiu do código da landing.

### Ocupação da thread principal com cada cena na tela

Variação de `TaskDuration` dividida pelo tempo de parede, sem mexer no mouse. Três medidas da referência e duas do candidato, alternadas, em janelas de 12 a 20 s. Valores em %.

| Cena | 1.440 px, A | 1.440 px, B | 375 px, A | 375 px, B |
| --- | --- | --- | --- | --- |
| O problema | 18,5 / 18,6 / 18,5 | 12 / 11,1 | 14,1 / 9,9 / 14,2 | 8,6 / 8,8 |
| Como funciona | 18,2 / 17,6 / 18,7 | 9,2 / 9,2 | 11,1 / 8 / 10,8 | 5 / 4,1 |
| Mascote que clica | 20,5 / 23 / 22,5 | 13,1 / 8,2 | 13,4 / 10,4 / 10,4 | 5,4 / 6,5 |
| Mascote sentado | 19 / 19,3 / 18,1 | 7,2 / 6,8 | 8,6 / 12,4 / 8,3 | 4 / 6 |
| Perguntas | 17,3 / 18,3 / 17,4 | 8,3 / 9 | 5,1 / 8 / 8 | 4,7 / 3 |
| Fim da página | 15,7 / 15,7 / 15,4 | 8,3 / 7,8 | 14,8 / 16,4 / 15,8 | 8,9 / 9 |
| Login (já descansava) | 7,6 / 7,5 / 7,7 | 7,1 / 7,9 | 3,7 / 4,6 / 4,8 | 4,3 / 4,4 |

Durante o descanso a ocupação é de 0%. O que resta é o tempo dos gestos.

Depois dos ajustes da revisão no motor e no relógio, uma segunda série com o código final: duas medidas de cada versão, alternadas, janelas de 12 s, em %.

| Cena | 1.440 px, A | 1.440 px, B | 375 px, A | 375 px, B |
| --- | --- | --- | --- | --- |
| O problema | 21,4 / 22,3 | 12,2 / 13,1 | 18,1 / 10,5 | 9,9 / 9,1 |
| Como funciona | 22,6 / 23,4 | 9,4 / 10 | 12,7 / 11,2 | 10 / 10,1 |
| Mascote que clica | 26 / 29,1 | 7,6 / 9,1 | 10,4 / 10,1 | 3,8 / 4,6 |
| Mascote sentado | 23,5 / 24,4 | 7,4 / 7,7 | 8,2 / 7,6 | 5,5 / 1,9 |
| Perguntas | 19,1 / 17 | 7,4 / 8,5 | 5,3 / 9,2 | 1,2 / 5,7 |
| Fim da página | 17,7 / 15,3 | 8,2 / 9 | 19 / 15 | 10,7 / 4,3 |
| Login (já descansava) | 8,4 / 7 | 7,2 / 8,2 | 4,6 / 5,4 | 4,3 / 5,3 |

### Abertura no Lighthouse móvel

Pares alternados, Chrome preso a quatro núcleos lentos. Mediana e faixa.

| Página | Versão | Pares | Nota | LCP (ms) | TBT (ms) | CLS |
| --- | --- | --- | --- | --- | --- | --- |
| Landing | A | 5 | 92 (91–93) | 1.362 | 326 (294–356) | 0 |
| Landing | B | 5 | 92 (90–93) | 1.365 | 334 (295–387) | 0 |
| Login | A | 4 | 96 (94–97) | 1.064 | 213 (194–290) | 0,004 |
| Login | B | 4 | 96,5 (96–98) | 1.066 | 205,5 (154–226) | 0,004 |

**Empate.** O descanso alivia a página em uso e não muda a abertura. Neste perfil, a nota, o LCP e o CLS estão dentro das metas. O TBT da landing continua acima de 200 ms.

### Experimentos descartados

- **Comentário deixar de contar como uso de classe** em `estilos-por-rota.mjs`: a soma das folhas da landing foi de 219.607 para 219.658 bytes de fonte. O que chega a ela sem uso vem das cenas animadas (`cenas/index.ts`), que precisam dessas classes, e da ordem da cascata (cerca de 11 KB).
- **Adiar o bloco da conferência à mão**, dentro de "O problema", até ele se aproximar no celular: TBT 40, 7 e 35 ms maior nos três pares completos.
- **Montar a réplica do topo em duas partes**, a tabela dois quadros depois do cabeçalho: a tarefa de ~300 ms virou uma de ~120 e outra de ~50, mas o total não caiu de forma consistente. Bloqueio medido direto: melhor em 7 de 8 pares na primeira série e em 5 de 9 na segunda. No Lighthouse, TBT de 319 (298–460) para 275 (178–359), melhor em 3 de 5 pares. As faixas se cruzam.
- **Tirar o grão, a marca d'água, a animação das letras ou as sombras** (só para medir): nenhum deles, sozinho, responde por uma parte clara do bloqueio.

O que sobra na abertura é a avaliação dos pacotes do React, do Next e do Motion, a chegada das fontes e o layout da réplica.
