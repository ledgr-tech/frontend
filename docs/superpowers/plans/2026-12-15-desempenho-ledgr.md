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
- [ ] **Visão Geral e avisos.** Medir leitura de `carregarVisaoGeral` na página e na barra. Contar requisições por par e arquivo, bytes e latência. Testar resumo de avisos no servidor, reutilização de leitura e concorrência limitada. Preservar mês incompleto, atualização após mutações, isolamento de sessão e empresa. Registrar necessidades de backend à parte.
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
