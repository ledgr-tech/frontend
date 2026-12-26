<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Ledgr stack notes

- **Design system:** tokens (`--color-*`, `--space-*`, `--radius-*`, `--shadow-*`) and component classes (`.btn`, `.card`, `.table`, `.dialog`, `.tag`, `.input`, `.nav`) live in `app/globals.css`, ported from the Claude Design "Classical" system. Reuse these instead of inventing new inline styles or Tailwind utility patterns for the same thing. Write every rule in `globals.css`: the build sends each one only to the route groups that use its classes (`docs/superpowers/arquitetura/desempenho.md`).
- **Fonts:** Inter for body and UI (`--font-body`, `--font-heading`); Cormorant Garamond as `--font-display` for landing accents, and its italic (`--font-destaque-family`, in `app/(marketing)/fonte-destaque.ts`, used by the landing, `/autorizar-conexao` and `/novidades`) for the short stretch set apart inside main titles (`.titulo-misto` + `<em>`, the rest of the title in Inter); Newsreader (variable, with the `opsz` axis) as `--font-titulo` for every title from ~20px up inside the app shell (`h1`–`h3`, big figures — see the "Tipografia do app" block in `globals.css`), with lining figures; JetBrains Mono as `--font-mono-family` (`--font-mono`) for small labels and code. All loaded via `next/font/local` in `app/layout.tsx`, except `fonteDestaque`, from woff2 files committed in `app/fonts/` (the exact files Google Fonts served, with each family's OFL license). Don't go back to `next/font/google`: it downloads from Google on every build, and an occasional extensionless Google URL breaks the build (vercel/next.js#99114). Each `localFont` call holds only the latin slice (`cormorantGaramond` and `newsreader` set `preload: false`); the other Google slices and the fallback faces (with the metrics `next/font/google` used to generate) live in `app/fonts/fontes.css` (and `app/fonts/fontes-destaque.css` for `fonteDestaque`'s extra slices). The OG image (`app/opengraph-image.tsx`) reads static TTFs from `app/fonts/` too. Don't reintroduce the default Geist fonts.
- **Where features are documented:** one file per area in `docs/superpowers/arquitetura/` (index in `CLAUDE.md`). Read the area's file before changing it, and document a new feature there, never in `CLAUDE.md` or here.
- **Route groups:** `(marketing)`, `(auth)`, `(app)`, `(sem-empresa)`, `(ajuda)`, `(publico)` and `(admin)` split the public site, auth flows, authenticated shell, legacy company-less redirects (and `/acesso-empresas`, where a restricted analista picks a company), Help Center, public reports and operator screens without affecting URLs. A typo in a route-group folder name (e.g. `(app/)` instead of `(app)`) creates a silently-broken route that unit tests won't catch (they import the page component directly) — always run `npm run build` after adding or moving a route and check the printed route table.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
