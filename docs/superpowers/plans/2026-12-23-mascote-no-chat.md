# Mascote no chat e na barra: plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o mascote animado do login no cartão "Fale com o Ledgr" e no topo do chat, com um gesto para cada momento e custo zero parado.

**Architecture:** o motor ganha gestos no `ledgr-visual` e é gerado de novo. No app, `mascote-no-arco.tsx` desenha o arco e a pose parada (leve, no arquivo inicial) e importa sob demanda `vida-do-mascote.ts`, que cuida do ritmo (piscada, descansos, prioridade dos gestos) sobre o `relogio.ts` da landing. O chat fala com ele por uma referência; as telas, por um evento de janela.

**Tech Stack:** Next.js, React, Vitest, Playwright; `ledgr-visual` (JS puro, empacotado).

**Spec:** `docs/superpowers/specs/2026-12-23-mascote-no-chat-design.md`

## Global Constraints

- `motor.js` nunca é editado aqui: sai de `node scripts/empacotar-mascote-landing.mjs <pasta>`; gzip abaixo de 92.000 bytes.
- Landing e login: quadros idênticos antes e depois.
- Orçamentos de `e2e/desempenho.spec.ts` não sobem.
- Textos em português do Brasil; cores só por tokens; sem dourado no arco.
- Arco só em `(min-width: 901px)`; o da barra pede também altura suficiente e menu aberto. Fora disso, as figuras de hoje.
- Nenhum push, PR ou merge sem o Eduardo.

## Review Focus

1. Abrir e fechar o chat depressa, antes de o motor baixar: nenhum mascote órfão, nenhum erro.
2. Aba oculta durante um descanso: nenhum temporizador desenhando; ao voltar, ele retoma.
3. Mudar "Mascote no app" para Parado com ele no meio de um gesto: vira a pose parada na hora.
4. Mês fechado ou extrato lido com o chat aberto: só o do chat reage.
5. Computador lento: vira pose parada e o próximo chat já abre assim.

### Task 1: gestos no motor (`ledgr-visual`, branch `feat/mascote-no-app`)

**Files:** Modify `noite/landing.js`, `scripts/testar-motor-landing.mjs`.

**Interfaces — Produces:** reações `escapar`, `despertar`, `joinha`, `comemorar`, `apoiarQueixo`, `cochilar`; `Mascote.piscar(): void`; `espreitar(surpresa?: boolean, gesto?: Reacao)`; opção `passo?: number` (0.5 = 24 quadros/s); `passatempos: []` = nada sozinho.

- [ ] Teste: no fim de cada gesto as mãos voltam à borda (`dedos()===2`), menos `apoiarQueixo` (1 mão); `cochilar` fica na borda; `piscar` não muda a pose; `passatempos: []` não pisca nem brinca em 30 s; `espreitar(false,'debruca')` não ergue a mão.
- [ ] Rodar contra o motor atual: falha. Implementar. Gerar. Rodar: passa.
- [ ] Comparar 374 quadros da landing e do login com o motor atual: idênticos. Commit.

### Task 2: relógio para o app

**Files:** Modify `app/(marketing)/mascote-vivo/{motor.js,motor.d.ts,relogio.ts}`; Test `app/(marketing)/mascote-vivo/relogio.test.ts`.

**Interfaces — Produces:** `ligarMascote({ …, noApp?: boolean })`; `Ligado.acordar(reacao?: Reacao | "piscar" | "olhar")`.

- [ ] Testes: com `noApp`, no máximo 24 desenhos/s; `acordar("piscar")` desenha por 0,55 s e para; em `cochilar` descansa de olho fechado; com `noApp`, duas janelas lentas chamam `aoPreferirImagem` também no computador; sem `noApp`, nada disso muda.
- [ ] Falha, implementar, passa, commit.

### Task 3: a vida dele

**Files:** Create `app/(app)/e/[empresa]/vida-do-mascote.ts`, `vida-do-mascote.test.ts`.

**Interfaces — Produces:** `darVida({ palco, borda, chegada, aoParar }): Vida` com `agir(gesto, x?, y?)`, `seguir(x?, y?)`, `passarOMouse()`, `recolher()`, `desligar()`; `computadorLento(): boolean`.

- [ ] Testes com relógio falso: piscadas em 7, 11, 8,5 e 13 s; queixo depois de 25 s; cochilo depois de 75 s e nenhum temporizador depois dele; `esperar` segura a pose; o mouse reveza `escapar` e `esconde`, respeita 6 s, não corta gesto, não é barrado por piscada e, no cochilo, chama `despertar`; `recolher` para tudo.
- [ ] Falha, implementar, passa, commit.

### Task 4: o arco, na barra e no chat

**Files:** Create `mascote-no-arco.tsx`, `mascote-no-arco.test.tsx`; Modify `menu-lateral.tsx`, `assistente/painel.tsx`, `assistente/conversa.tsx`, `configuracoes.tsx`, `app/globals.css` e os testes deles.

**Interfaces — Consumes:** Task 3. **Produces:** `<MascoteNoArco lugar="barra" | "chat" mascote={ref} aberto gatilho />`.

- [ ] Testes: Parado e movimento reduzido marcam `data-parado` e não importam o motor; aceno só na primeira entrada da sessão; abrir o chat recolhe o da barra e fechar traz de volta; no chat, `esperar` durante a leitura, `consolar` na falha e `apoiar` na resposta; escrever e passar nas sugestões só movem os olhos; os cinco itens de Review Focus.
- [ ] Falha, implementar, passa. Conferir no navegador: 1440, 1024, 901 e 375 px, claro e escuro, menu recolhido, janela baixa. Commit.

### Task 5: extrato lido e mês fechado

**Files:** Modify `lib/eventos.ts`, `conciliacoes/nova/page.tsx`, `fechamentos/mesa.tsx` e testes.

**Interfaces — Produces:** `MASCOTE_NOTA`, `avisarMascote(nota: "extrato-lido" | "mes-fechado"): void`.

- [ ] Testes: o extrato só avisa quando os dois lados foram lidos por inteiro; fechar avisa no sucesso, nunca no erro nem ao reabrir; o mascote ativo responde com `joinha` e `comemorar`.
- [ ] Falha, implementar, passa, commit.

### Task 6: medir, documentar e revisar

- [ ] `npm run test`, `npm run lint`, `npm run build`; `e2e/mascote.spec.ts` com um caso do app; orçamentos de abertura; custo por gesto no app de verdade.
- [ ] Documentar em `ia-e-conexoes.md` (comportamento), `desempenho.md` (custo) e `sessao-e-conta.md` (a preferência).
- [ ] Revisão: `verificador`, `revisor`, Copilot e a auditoria de segurança. Mostrar rodando ao Eduardo antes de qualquer PR.
