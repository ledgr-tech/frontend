# Revisão da conciliação (primeira entrega) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quando não sobra divergência sem decisão, a comparação mostra um resumo do que foi decidido, com o que vale olhar de novo, sem esperar o backend.

**Architecture:** As regras ficam em funções puras (`revisao.ts`) ao lado da comparação. Três componentes pequenos as mostram: o bloco da revisão, a faixa do pé e a dica do motivo. `page.tsx` só decide quando montá-los.

**Tech Stack:** Next.js (ler `node_modules/next/dist/docs/` antes de codar), React, TypeScript, Vitest + Testing Library, CSS em `app/globals.css`.

**Spec:** `docs/superpowers/specs/2026-12-23-revisao-da-conciliacao-design.md`, só a entrega 1. O botão "Confirmar revisão", Fechamentos e o relatório são a entrega 3 e dependem de `ledgr-tech/backend#374`.

## Global Constraints

- `DIR` abaixo é `app/(app)/e/[empresa]/conciliacoes/[id]`.
- Só o frontend muda. Nenhuma chamada nova ao backend, nenhuma dependência nova.
- Não existe botão "Confirmar revisão" nesta entrega.
- Nada bloqueia: justificar e fechar o mês funcionam como hoje.
- Textos em pt-BR, copiados deste plano sem mudar.
- Links e navegação por `LinkDoApp`/`useRoteador`, como `page.tsx` já faz (`lib/rotas.guarda.test.ts` confere).
- Estilos só em `app/globals.css`, com os tokens e classes que já existem.
- Falha ao carregar nunca vira bom estado: com lista parcial ou `/fechamentos` com erro, nem bloco nem faixa.
- Trabalhar numa worktree em `.worktrees/revisao-conciliacao`, branch `feat/revisao-da-conciliacao` a partir de `origin/develop`. Copiar para ela o desenho e este plano, que ainda não estão no git, e incluí-los no primeiro commit.
- Commits locais por tarefa; um push só, no fim, com tudo verde (minutos de CI).

## Review Focus

1. A última decisão vem de um lote, que resolve várias linhas de uma vez: a faixa aparece uma vez, depois que a da seleção fecha (Tarefa 4).
2. A pessoa abre uma conciliação que já estava toda decidida: o bloco aparece, a faixa não (Tarefa 4).
3. A tela troca de rodada ou de empresa sem remontar, de uma com pendência para uma decidida: a faixa não aparece (Tarefa 4).
4. Motivo curto e bom, com número ou pontuação ("IOF.", "NF 45", "juros"): sem dica e fora de "Vale olhar de novo" (Tarefa 1).
5. Par com datas dos dois lados do corte do saldo (banco em 30/09, sistema em 01/10) ou lote somado: a conta usa a data de cada lado (Tarefa 1).

## Arquivos

| Arquivo | Papel |
|---|---|
| Criar `DIR/revisao.ts` e `revisao.test.ts` | Regras: motivo pouco claro, saldo, resumo |
| Criar `DIR/revisao-da-conciliacao.tsx` e `.test.tsx` | O bloco |
| Criar `DIR/aviso-de-tudo-decidido.tsx` e `.test.tsx` | A faixa do pé e o anúncio |
| Criar `DIR/dica-do-motivo.tsx` e `.test.tsx` | A nota sob o campo |
| Modificar `DIR/page.tsx`, `painel-do-extrato.tsx`, `justificar-em-lote.tsx` | Montar as peças |
| Modificar `app/globals.css` | Estilos do bloco e da faixa |
| Modificar `docs/superpowers/arquitetura/conciliacao.md` | Um bullet da função |

---

### Task 1: As regras da revisão

**Files:** Create `DIR/revisao.ts`; Test `DIR/revisao.test.ts`

**Interfaces:**
- Consumes: `situacaoDaLinha(linha, rodada)` de `./situacao`; `somarLinhas` (devolve centavos) de `./selecao`; `normalizarTexto` de `./ordenar`; `centavos`, `estaResolvida`, `valorEmAberto` (devolve reais) de `../../dashboard/resumo`.
- Produces:

```ts
export function motivoPoucoClaro(texto: string): boolean;

/** Valores em centavos. `null`: o backend não manda a diferença, e a tela não fala de saldo. */
export type SaldoDaRevisao =
  | { tipo: "batem" | "datas_diferentes" | "sem_saldo" }
  | { tipo: "explicada" | "sem_julgar"; diferenca: number }
  | { tipo: "com_sobra"; diferenca: number; sobra: number; deAntes: boolean };
export function saldoDaRevisao(conciliacao: Conciliacao): SaldoDaRevisao | null;

export type ParaRever = { linha: LinhaComparacao; duplicidade: boolean; motivoVago: boolean };
export type Revisao = {
  divergencias: number;
  justificadas: number;
  /** Em reais, de `valorEmAberto`. */
  valorJustificado: number;
  motivoRepetido: { texto: string; linhas: number } | null;
  aceitas: number;
  aguardando: number;
  paraRever: ParaRever[];
  saldo: SaldoDaRevisao | null;
};
/** Null enquanto houver divergência `a_conferir` ou `conferida`. */
export function montarRevisao(conciliacao: Conciliacao, rodada: number): Revisao | null;
```

- [ ] **Step 1: Escrever os testes que falham.** Um ajudante `linha(campos)` monta `LinhaComparacao` com `status: "sem_correspondencia"`, `valorBanco: -12`, `valorSistema: null` e `dataISO: "2026-09-10"` por padrão.

```ts
it.each(["ok", "OK!", " Okay ", "sim", "certo", "Correto.", "justificado", "conferido", "visto", "feito", "teste", "nada", "x", "..", ""])(
  "motivo pouco claro: %s", (texto) => expect(motivoPoucoClaro(texto)).toBe(true));
it.each(["IOF", "IOF.", "juros", "NF 45", "tarifa cobrada pelo banco", "ok, tarifa do pacote", "não lançado"])(
  "motivo claro: %s", (texto) => expect(motivoPoucoClaro(texto)).toBe(false));
```

`saldoDaRevisao`, com o saldo dos dois lados em `2026-09-30` e valores em reais na entrada:

| Nome do teste | Linhas (banco / sistema) | Iniciais (banco / sistema) | `diferencaSaldo` | Esperado |
|---|---|---|---|---|
| tarifa justificada explica tudo | −12 / — | 100 / 100 | −12 | `{ tipo: "explicada", diferenca: -1200 }` |
| só no sistema, sinal contrário | — / −12 | 100 / 100 | 12 | `{ tipo: "explicada", diferenca: 1200 }` |
| diferença que vem de antes | −12 / — | 238 / 100 | 126 | `{ tipo: "com_sobra", diferenca: 12600, sobra: 13800, deAntes: true }` |
| linhas não lidas | −12 / — | null / 100 | 126 | `{ tipo: "com_sobra", diferenca: 12600, sobra: 13800, deAntes: false }` |
| lançamento depois do saldo não conta | −12 em 01/10 / — | 105 / 100 | 5 | `{ tipo: "com_sobra", diferenca: 500, sobra: 500, deAntes: true }` |
| par dos dois lados do corte | `match_tolerancia` −50 em 30/09 / −50 em 01/10 | 100 / 100 | −50 | `{ tipo: "sem_julgar", diferenca: -5000 }` (corrigido na revisão: quem explica é um par conciliado, não uma divergência) |
| lote somado | `match_agrupado`: −30 / — ; — / −10 ; — / −20 | 100 / 100 | 0 | `{ tipo: "batem" }` |
| valor do banco aceito | −12,60 / — e — / −12 | 100 / 100 | −0,60 | `{ tipo: "explicada", diferenca: -60 }` |
| centavos sem erro de ponto flutuante | −0,10 / — e −0,20 / — | 100 / 100 | −0,30 | `{ tipo: "explicada", diferenca: -30 }` |
| linha sem data | −12 sem `dataISO` / — | 100 / 100 | −12 | `{ tipo: "sem_julgar", diferenca: -1200 }` |
| datas diferentes | qualquer | — | `null`, `datas_diferentes` | `{ tipo: "datas_diferentes" }` |
| sem saldo | qualquer | — | `null`, `sem_saldo_banco` ou `sem_saldo_sistema` | `{ tipo: "sem_saldo" }` |
| backend antigo | qualquer | — | ausente | `null` |

`montarRevisao`:

```ts
it("é null com uma divergência sem decisão, e também com ela só conferida")
it("a que aguarda aprovação não impede: conta em `aguardando`, não em `justificadas`")
it("sem divergência nenhuma: divergencias 0, listas vazias")
it("o motivo repetido ignora acento e caixa e mostra o texto da primeira: 'Tarifa bancária' + 'TARIFA BANCARIA' → { texto: 'Tarifa bancária', linhas: 2 }")
it("motivos todos diferentes: motivoRepetido null")
it("duplicidade justificada com motivo 'ok' é um item só, com as duas marcas")
it("a duplicidade vem antes do motivo vago; dentro de cada grupo, pela data")
it("valor do banco aceito sem observação não entra em paraRever")
it("a justificada que aguarda aprovação entra em paraRever")
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run revisao.test.ts` → FAIL, módulo não existe.
- [ ] **Step 3: Implementar.** Decisões que os testes não fixam sozinhos:
  - `motivoPoucoClaro`: `normalizarTexto`, tirar o que não é letra, número ou espaço, `trim`; vago se sobrarem menos de 3 letras e números, ou se o texto inteiro estiver na lista do desenho.
  - `saldoDaRevisao`: somar com `somarLinhas` **todas** as linhas, inclusive as que batem. Antes, anular o lado cuja data passa do `saldo.data`: `dataISO` vale para o banco, `dataSistemaISO` para o sistema. `sobra = diferenca − soma`. `deAntes` só com os dois saldos iniciais conhecidos.
  - `paraRever` e `motivoRepetido` olham só decisão `justificada`, aprovada ou aguardando.
- [ ] **Step 4: Rodar e ver passar.** `npx vitest run revisao.test.ts` → PASS.
- [ ] **Step 5: Commit.** `feat(conciliacoes): regras da revisão da conciliação`

### Task 2: A dica do motivo pouco claro

**Files:** Create `DIR/dica-do-motivo.tsx`; Modify `DIR/page.tsx` (formulário "Justificativa" da janela da linha), `DIR/painel-do-extrato.tsx` (só com `modo === "justificar"`), `DIR/justificar-em-lote.tsx`; Test `DIR/dica-do-motivo.test.tsx`

**Interfaces:**
- Consumes: `motivoPoucoClaro`.
- Produces: `export function DicaDoMotivo({ id, texto }: { id: string; texto: string }): ReactNode`

Texto exato: `Diga o que aconteceu, por exemplo: tarifa cobrada pelo banco e não lançada.`

- [ ] **Step 1: Escrever os testes que falham.**

```tsx
it("com 'ok', a dica aparece 600 ms depois da última letra")
it("quem segue digitando 'tarifa' não vê a dica piscar")
it("campo vazio não mostra a dica: o aviso de texto obrigatório já existe")
it("some assim que o motivo fica claro")
// um teste em cada um dos três lugares:
it("com a dica à vista, Justificar grava 'ok' do mesmo jeito")
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run dica-do-motivo.test.tsx`
- [ ] **Step 3: Implementar.** Um `<p id className="vg-nota">` montado por um `setTimeout` de 600 ms refeito a cada mudança de `texto`. O campo aponta para ele em `aria-describedby`, junto dos ids que já usa. No painel, a dica não aparece ao rejeitar.
- [ ] **Step 4: Rodar e ver passar.** `npx vitest run dica-do-motivo justificar-em-lote painel-do-extrato page.test` → PASS.
- [ ] **Step 5: Commit.** `feat(conciliacoes): dica quando o motivo da justificativa é vago`

### Task 3: O bloco da revisão

**Files:** Create `DIR/revisao-da-conciliacao.tsx`; Modify `DIR/page.tsx` (o `<p className="mes-aviso">` de "Tudo decidido nesta conciliação"), `app/globals.css`; Test `DIR/revisao-da-conciliacao.test.tsx`, `DIR/page.test.tsx`

**Interfaces:**
- Consumes: `Revisao`, `montarRevisao`, `caminhoDaConciliacao(id, extratoSistemaId, linhaId)`.
- Produces:

```tsx
export function RevisaoDaConciliacao(props: {
  ref?: Ref<HTMLElement>;
  revisao: Revisao;
  conciliacao: Pick<Conciliacao, "id" | "extratoSistemaId">;
  /** AAAA-MM, para `/fechamentos?mes=`. */
  mes: string;
  onRever: (filtro: "justificadas" | "aceitas" | "aguardando") => void;
}): ReactNode;
```

É uma `<section aria-labelledby tabIndex={-1}>` com título `h2`. Textos exatos:

| Parte | Texto |
|---|---|
| Título | `Tudo decidido. Confira antes de seguir para o fechamento.` |
| Título sem divergência | `Nenhuma divergência para decidir.` |
| Justificadas | `1 justificada` / `18 justificadas`, com o valor ao lado |
| Motivo repetido | `“tarifa bancária” em 14 linhas` |
| Valor aceito | `1 linha com valor do banco aceito` / `2 linhas com valor do banco aceito` |
| Aguardando | `1 aguarda aprovação` / `3 aguardam aprovação` |
| Saldos, `batem` | `Saldos finais batem` |
| Saldos, `explicada` | `Diferença de R$ 12,00, explicada pelas divergências` |
| Saldos, `sem_julgar` | `Diferença de R$ 12,00` |
| Saldos, `com_sobra`, `deAntes` | `Diferença de R$ 150,00` e, embaixo, `R$ 138,00 já vinham de antes do período` |
| Saldos, `com_sobra`, sem `deAntes` | `Diferença de R$ 150,00` e, embaixo, `R$ 138,00 não vêm das linhas desta conciliação` |
| Saldos, `datas_diferentes` / `sem_saldo` | `Saldos em datas diferentes` / `Saldo não informado no arquivo` |
| Lista | `Vale olhar de novo`; por linha, data, valor, motivo entre aspas e `motivo pouco claro` e/ou `possível duplicidade justificada` |
| Além de 5 | `e mais 3` |
| Ações | `Rever as justificadas` (com só aceites, `Rever os valores aceitos`; com todas aguardando, `Rever as que aguardam`) e o link `Ir para o fechamento` |

Os valores saem sem sinal (`Math.abs`). Linha com contagem zero não aparece.

- [ ] **Step 1: Escrever os testes que falham.** No componente: cada linha da tabela acima, "e mais N" com 6 e com 5 itens, nenhum título "Vale olhar de novo" sem itens, link do item para o detalhe e nenhum botão com nome `/confirmar/i`. Na página:

```tsx
it("decidir a última divergência mostra a revisão no lugar do aviso antigo")
it("com duas rodadas, a revisão aparece e a bandeira das rodadas continua")   // substitui o teste de #505 que esperava só a bandeira
it.each(["mês fechado", "/fechamentos falhou", "lista parcial", "rodada passada", "mock"])("sem revisão: %s")
it("com divergência só conferida, a revisão não aparece")
it("Rever as justificadas aplica o filtro e leva o foco à pílula dele")
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run revisao-da-conciliacao page.test`
- [ ] **Step 3: Implementar.** Em `page.tsx`, a condição é a de hoje, sem `rodadas.length <= 1` e com `montarRevisao(...) !== null` no lugar de `emRevisao.length === 0`; calcular com `useMemo` junto dos outros hooks, antes dos retornos de carga e erro. `onRever` chama `escolherFiltro` dentro de `flushSync` e foca `[aria-pressed="true"]` em `grupoDosFiltros`. Estilo no molde de `.mes-aviso` (filete neutro, sem verde de sucesso); em 375 px, valor abaixo do rótulo e sem rolagem lateral.
- [ ] **Step 4: Rodar e ver passar.** O mesmo comando → PASS.
- [ ] **Step 5: Commit.** `feat(conciliacoes): resumo da revisão quando tudo foi decidido`

### Task 4: A faixa do pé

**Files:** Create `DIR/aviso-de-tudo-decidido.tsx`; Modify `DIR/page.tsx`, `app/globals.css`; Test `DIR/aviso-de-tudo-decidido.test.tsx`, `DIR/page.test.tsx`

**Interfaces:**
- Consumes: a `ref` do bloco da Tarefa 3; `rodadaAberta` e `prenderFaixa` de `page.tsx`.
- Produces:

```tsx
export function AvisoDeTudoDecidido(props: {
  /** Empresa, par e rodada: mudou, a contagem da visita recomeça. */
  identidade: string;
  /** Há revisão para ver agora. */
  decidida: boolean;
  /** Com linhas selecionadas, só a faixa da seleção aparece. */
  escondida: boolean;
  alvo: RefObject<HTMLElement | null>;
  prender: (faixa: HTMLDivElement | null) => void | (() => void);
}): ReactNode;
```

- [ ] **Step 1: Escrever os testes que falham**, com `IntersectionObserver` simulado por `vi.stubGlobal`.

```tsx
it("aparece quando a última decisão é tomada nesta visita")
it("não aparece ao abrir uma conciliação já decidida")
it("não aparece ao trocar de identidade, de pendente para decidida")
it("não aparece com o bloco já à vista, e some quando ele entra na vista")
it("Ver a revisão leva o foco ao bloco e fecha a faixa")
it("desfazer e decidir de novo mostra outra vez")
it("com linhas selecionadas fica escondida; o lote que decide as últimas a mostra uma vez")   // em page.test.tsx
it("o role=status existe desde a carga, vazio, e diz 'Tudo decidido. A revisão está no topo da comparação.'")
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run aviso-de-tudo-decidido page.test`
- [ ] **Step 3: Implementar.** Faixa com a classe `lote-faixa`, `role="region"`, `aria-label="Revisão da conciliação"`, texto `Tudo decidido.` e botão `Ver a revisão`. A página nunca rola sozinha: só o clique foca o bloco. Sem `IntersectionObserver`, a faixa fica até o clique. Filho direto de `.comparacao-corpo`, para a regra de `--reserva-da-faixa` valer.
- [ ] **Step 4: Rodar e ver passar.** O mesmo comando → PASS.
- [ ] **Step 5: Commit.** `feat(conciliacoes): aviso no pé quando a última divergência é decidida`

### Task 5: Ver na tela, documentar e fechar

**Files:** Modify `docs/superpowers/arquitetura/conciliacao.md`; se a tela da captura mudou, `public/ajuda/comparacao*` e `app/(ajuda)/ajuda/paginas.ts`

- [ ] **Step 1: Conferir no app**, com `scripts/backend-fake.mjs`, em 1280 px e 375 px, nos temas claro e escuro: justificar a última linha pela janela, pelo painel e em lote; "Rever as justificadas"; Tab com a faixa aberta sem esconder o foco. Repetir com `SALDO_SISTEMA=0` (sem linha de saldo) e `SALDO_SISTEMA=datas`. Sem erro no console.
- [ ] **Step 2: Documentar** em um bullet de `conciliacao.md`: quando o bloco aparece, por que a sobra do saldo não é alerta e que confirmar espera `ledgr-tech/backend#374`.
- [ ] **Step 3: Central de ajuda.** Rodar `npx vitest run demonstracao.test.ts`. A captura da comparação só é refeita se ela mostrar o aviso antigo. A nota em Novidades espera a produção.
- [ ] **Step 4: Tudo verde.** `npm run test`, `npm run lint` e `npm run build` → os três sem erro.
- [ ] **Step 5: Revisões antes do PR.** Subagentes `verificador` e `revisor`, revisão do Copilot e a de segurança do Sentinela. Corrigir o que se confirmar no código.
- [ ] **Step 6: Commit.** `docs(conciliacoes): revisão da conciliação`. Push e PR para `develop` só com o sim do Eduardo.
