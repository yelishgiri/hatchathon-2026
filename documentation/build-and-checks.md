# Build and checks

## Layout

The web app is Next.js 16.4.5 with React 19, TypeScript, Tailwind CSS and
shadcn/ui, at the repo root. Read the relevant guide in
`node_modules/next/dist/docs/` before changing framework code; this version's
APIs differ from older releases.

The Python engine lives in `engine/` with its own `.venv`. `npm run setup`
creates it. `next.config.ts` proxies `/api/*` to `http://127.0.0.1:8000`, or
to `AUDITBRIDGE_API` when that is set.

## Data export

Pages read the current client from `GET /api/engagement`. When the engine
isn't running, they fall back to `data/magnolia.json`, which
`engine/export_snapshot.py` writes from the sample town. Run `npm run export`
after changing the engine or the sample data so the fallback stays current.

`lib/engagement.ts` is used only by server components, so the 962-line ledger
stays out of the browser bundle. Client components import types and helpers
from `lib/format.ts`.

## Checks

```bash
npm test
npm run lint
npm run format:check
npm run build
```

`npm test` runs the engine tests with pytest. `npm run lint` runs ESLint and
`tsc --noEmit`. `npm run format:check` runs Prettier on the app and
`ruff format --check` on the engine.

## Commit hook

`npm install` sets up Husky. The pre-commit hook runs lint-staged, which runs
Prettier and ESLint on staged app files, Prettier on CSS, JSON, Markdown and
YAML, and ruff on staged Python. The ruff step needs `npm run setup` first.
