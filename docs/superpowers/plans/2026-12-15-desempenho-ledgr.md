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

### Rodada 11B — integração pendente

1. Conferir os commits e os arquivos ainda sem commit de cada frente antes da integração. Revisar especialmente as leituras compartilhadas de conciliações, os testes de Extratos, os estilos e as entradas no plano.
2. Repetir com a galeria final as medições de abertura, troca rápida, falha e nova tentativa, preservando os motivos por arquivo, a empresa, as permissões e o aviso de lista parcial. Conferir a paginação em série com os volumes da 6B.
3. Rodar a suíte integrada e comparar os tamanhos das cinco rotas antes de aceitar mudanças nos limites. Registrar à parte o que ainda depende de backend, aparelho físico e dados de produção.
