# Ledgr

O Ledgr concilia o extrato do banco com o extrato do sistema de gestão. Você sobe os dois arquivos do mesmo período; o Ledgr confere linha por linha e aponta só o que não bate, com o motivo de cada diferença. Continua no sistema que a empresa já usa: não pede credencial bancária.

Este repositório é o frontend (Next.js). O backend é um serviço à parte. No dia a dia local e nos testes, o backend de verdade pode ser substituído pelo simulador em `scripts/backend-fake.mjs`.

## Requisitos

- Node.js 24 (o CI usa essa versão)
- npm

## Rodar com o backend simulado

1. Instale as dependências:

```bash
npm ci
```

2. Copie o exemplo de ambiente e preencha o segredo da sessão (qualquer valor local serve; o simulador não confere a assinatura):

```bash
cp .env.example .env.local
```

Em `.env.local`, defina pelo menos:

```bash
LEDGR_API_URL=http://localhost:8000
NEXTAUTH_SECRET=segredo-local-do-nextauth
```

`LEDGR_API_URL` fica sem `NEXT_PUBLIC_`: o navegador não fala com o backend. As outras variáveis estão comentadas no `.env.example`.

3. Suba o simulador (outro terminal):

```bash
node scripts/backend-fake.mjs
```

Ele escuta em `http://localhost:8000` e carrega os extratos de `exemplos-extratos/`. Conta de teste já criada: `financeiro@telhacerta.com.br`, senha `ledgr2026`.

4. Suba o frontend:

```bash
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000). Sem o simulador (ou o backend real) no ar, o login e as telas autenticadas falham ao carregar.

Para um build de produção local, com o simulador ainda rodando:

```bash
LEDGR_API_URL=http://localhost:8000 NEXTAUTH_SECRET=segredo-local-do-nextauth AUTH_TRUST_HOST=true npm run build
LEDGR_API_URL=http://localhost:8000 NEXTAUTH_SECRET=segredo-local-do-nextauth AUTH_TRUST_HOST=true npm run start
```

## Testes

Unidade (Vitest):

```bash
npm run test
```

Lint:

```bash
npm run lint
```

Build (a tabela de rotas do Next denuncia pasta de grupo com nome errado, coisa que o teste de unidade não pega):

```bash
npm run build
```

Ponta a ponta (Playwright), contra o simulador. Local, reaproveita o `npm run dev` e o fake se já estiverem de pé; senão o próprio Playwright sobe os dois. No CI o e2e usa o build de produção e mede o peso inicial das páginas:

```bash
npx playwright install chromium
npm run e2e
```

A acessibilidade das telas estáveis (landing, login, cadastro e Visão geral) entra no mesmo `npm run e2e`, em `e2e/acessibilidade.spec.ts`.

## Documentação

- Índice das áreas do produto: `CLAUDE.md` (aponta para `docs/superpowers/arquitetura/`)
- Segurança: `docs/superpowers/arquitetura/seguranca.md`
- Sessão e conta: `docs/superpowers/arquitetura/sessao-e-conta.md`
- Conciliação: `docs/superpowers/arquitetura/conciliacao.md`
- Desempenho da abertura: `docs/superpowers/arquitetura/desempenho.md`
- Specs e planos: `docs/superpowers/specs/` e `docs/superpowers/plans/`
- Variáveis de ambiente: `.env.example`
- Saúde para o monitor de uptime: `GET /api/saude` (200 se o `GET /health` da API responde a tempo; 503 caso contrário). O monitor em si fica fora deste repositório.

O trabalho entra por PR contra `develop`. Não commitar direto em `main`.

## Source maps no Sentry (produção)

O PR #451 mandou os erros ao Sentry e deixou os source maps de fora: a pilha de produção chegava minificada. O build agora envia os mapas quando o token existe e apaga os mapas do navegador de `.next/static`, para não ficarem públicos. Sem token, o build segue igual (local, CI, preview).

Na Vercel, o dono cria estas variáveis (Production; Preview só se quiser pilha legível também nas prévias). Nenhuma leva `NEXT_PUBLIC_`, salvo o DSN que já existia:

| Variável | Para quê |
|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | DSN do projeto. Sem ela, nada é enviado. Já estava no `.env.example`. |
| `SENTRY_AUTH_TOKEN` | Token de autenticação da org no Sentry, com permissão de upload de source maps. Segredo. |
| `SENTRY_ORG` | Slug da organização no Sentry. |
| `SENTRY_PROJECT` | Slug do projeto no Sentry (no #451 o projeto de teste era `ledgr-frontend`). |

Não grave o token no repositório. As proteções de `lib/sentry.ts` (sem traces, replay, cookies, corpos nem usuário) continuam as mesmas.
