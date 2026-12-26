@AGENTS.md

## Workflow

- Work on `develop`, never commit directly to `main`. Non-trivial feature work should happen in an isolated git worktree under `.worktrees/` (already gitignored) on its own branch, merged/PR'd back into `develop` when done.
- Before committing: `npm run test && npm run lint && npm run build`. Running `build` (not just `test`) matters — see the route-group typo note in `AGENTS.md`; it's the kind of bug tests alone won't catch.
- Real screen copy/data (landing page sections, product terminology, etc.) should come from the Claude Design export for this project, not be invented — check for the source file before writing placeholder text.
- Agents: up to ~5 files, one agent does it. Above that, one worktree per part, with disjoint files. `app/globals.css`, `CLAUDE.md`, `app/(ajuda)/ajuda/paginas.ts`, `scripts/backend-fake.mjs`, `lib/backend.ts` and `lib/adaptadores.ts` belong to one agent at a time (the orchestrating session, at the end). Before a PR, run the `verificador` and `revisor` subagents (`.claude/agents/`). An agent never merges and never pushes to `main` or `develop`; the approval a PR needs is a person's.

## Backend status

The detail of each area lives in `docs/superpowers/arquitetura/`. **Before changing an area, read its file.** Document a new feature there (one bullet in the area's file), never here: this file is loaded in every session, so it keeps only what every task needs.

| Area file | Covers |
|---|---|
| `sessao-e-conta.md` | NextAuth and the JWT contract (`lib/token.ts`), login/signup/`/register/verificar`, Google sign-in and linking, password recovery, `GET /me`, e-mail change, deactivation, inactive account (`conta_inativa`) |
| `conciliacao.md` | Extratos, rounds/checks/justifications, accepting the bank value, selection and sum, batch justification, search in the comparison, agrupamento, balances, competência, top bar search, comparison panel, tolerance, original file, system formats, ERP integration, new version (reenvio) |
| `fechamento-e-aprovacao.md` | Closing/reopening the month, failed `/fechamentos` (#457), printable and public report, approving justifications and batch decisions |
| `empresas-e-equipe.md` | Company in the URL (`/e/<uuid>`), selector, Empresas screen, plan limits, display name, removal/restoration, team, invites, roles, admin transfer |
| `ia-e-conexoes.md` | AI explanation and divergence details, API keys, ChatGPT/Claude connections (MCP) and suggested questions, help assistant |
| `assinatura-e-cobranca.md` | Billing flag (`cobranca_habilitada`), Stripe checkout, plans (the 14-day trial and `/plano` are in `ajuda-e-primeiro-uso.md`, "First use") |
| `ajuda-e-primeiro-uso.md` | Signup steps, mascot tutorials, Central de ajuda (`paginas.ts`, figures, recordings), Novidades (`/novidades`), `FalhaAoCarregar` |
| `admin.md` | `/admin` city/state and payments (inactivating an account: `sessao-e-conta.md`) |
| `desempenho.md` | What keeps the first load light: `globals.css` split per route group at build time, Motion and Sentry imports, the landing's progressive opening, how to measure, motion between screens and on scroll |
| `seguranca.md` | Security rules (OWASP Top 10:2025) and the map of where each control lives; read before touching session, permission, route, upload, redirect, header, env var or dependency |

Rules that apply across areas (the area files have the detail and the exceptions):

- Every app screen is `/e/<empresa-uuid>/<screen>`. Inside it, links, pushes and redirects go through `LinkDoApp`, `useRoteador()` and `redirecionarNoApp()`; `lib/rotas.guarda.test.ts` fails on a raw `Link`, `useRouter`, `redirect` or literal app address. `chamarBackend`/`baixarDoBackend` send `X-Ledgr-Empresa` by themselves (no Server Action passes it); routes under `/api` take `?empresa=` (`empresas-e-equipe.md`).
- A new route under `/conciliacoes/[id]/` is intercepted by the `@painel/(.)[linha]` slot, as the line detail is (#260); that is why the new version of the system statement lives at `/conciliacoes/nova?banco=&sistemaAnterior=`.
- Tokens from e-mail links ride in the URL fragment (`#token=`) and the page clears them; calls without a Bearer are `publica: true` in `requisitar`.
- Admin/gestor-only actions use `podeFecharMes`/`usePodeFechar` and refuse the analista with 403 before calling the backend; the backend's lock is the one that counts.
- Backend flags: each area says how the screen learns a feature is on (a field `=== true`, a key that comes, the route answering, or the first refusal). The demo account is refused before the backend only where an area says so.
- A failed load is never shown as a good state (#457 and the unread lines are the cases written down): no "month open", "ready to close" or "no unread lines" when the call failed. A screen that fails uses `FalhaAoCarregar`; a failed piece of a screen is one line with "Tentar de novo".
- What reaches the AI provider is in `ia-e-conexoes.md`: the help assistant never sends the explanations, which carry entry descriptions, and sends questions about the month's numbers only with `LEDGR_ASSISTENTE_DADOS=1`; the MCP connections deliver data to the AI under the customer's own account.
- A 403 with `codigo: "conta_inativa"` shows the backend's text, never a role message (`ehContaInativa`).
- Every "Ver planos" or link to Assinatura follows `useCobranca()`: billing is off in production.
- Changing a screen can break the Central de ajuda: `data-passo`/`data-figura` marks in the captures (`public/ajuda/`) are checked by `demonstracao.test.ts` (`data-tutorial`, on the screens, anchors the mascot tutorial and the recorder (`scripts/ajuda-videos/gravar.mjs`), and is not checked there), and a changed screen is recorded again (`ajuda-e-primeiro-uso.md`). Help text for a feature behind an off flag waits (or stays commented out in `paginas.ts`) until the flag goes on.

- **The upload → conciliation flow is real.** `lib/backend.ts` is the only place that talks to the FastAPI backend (`LEDGR_API_URL`), always server-side, always with a `Authorization: Bearer <jwt>` built from the session cookie. Screens reach it through Server Actions (`app/(app)/e/[empresa]/conciliacoes/acoes.ts`), never with `fetch` from the browser. The exceptions are file downloads: binary files can't come back through a Server Action, so `app/api/conciliacoes/[id]/exportar/route.ts` (CSV export; decoding as text drops the UTF-8 BOM, and Excel then breaks the accents) and `app/api/extratos/[id]/arquivo-original/route.ts` (original statement file) are Route Handlers that call `baixarDoBackend` and pass the bytes through untouched.
- **The Avisos are real data, built in the front:** the backend has no notifications, so `avisosDoMes` (`avisos.ts`) derives them from the conciliations the backend returns, and which ones were read stays in `localStorage`. Screens showing backend data hide mocked write actions instead of pretending to save.
- `lib/mock-data.ts` still holds the old browser-only mock conciliations (their id is not a UUID, and nothing in the app creates them any more), read by `usar-conciliacao.ts`, `[id]/decidir.ts` and `[id]/[linha]/detalhe.tsx`, and exports shared types and `formatarMoeda`.
- **Novidades is front-only** (#590): the customer changelog at `/novidades`, with the data and the rules for writing a note in `lib/novidades.ts`; detail in `ajuda-e-primeiro-uso.md`.

## Decision history

- `docs/superpowers/specs/` — design specs (what was approved and why)
- `docs/superpowers/plans/` — implementation plans (task-by-task breakdown for executed work)
