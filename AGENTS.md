<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project

- The web app is Next.js 16 at the root (`app/`, `components/`, `lib/`).
  The audit engine is Python in `engine/`. The app proxies `/api/*` to it.
- Numbers come from the engine, never from AI or browser code. Claude may
  parse a question or reword an explanation, nothing more.
- `data/magnolia.json` is generated. Change the engine or the sample data,
  then run `npm run export`; never edit the JSON by hand.

## Code

- Prefer the simplest thing that works. Delete dead code, unused
  components and packages rather than keeping them "just in case".
- Write a comment only for a decision the code can't explain: why a limit
  exists, why the obvious approach was not taken. Use `//`, short and plain.
- Navy, emerald and white. Red is reserved for risk (exceptions and fraud
  indicators), green for what ties out, and blue for links and focus. No
  gradients.

## Commits

- Write the subject as `feat:`, `fix:`, `chore:`, `test:` or `docs:`,
  then one lowercase line saying what changes for someone using the app.
  No trailing period. Describe the result, not the code.
- Wrap the body at 72 columns. Say what was wrong or missing and what
  happens now, in plain sentences. First person is fine.
- Commit as `yelishgiri <118233081+yelishgiri@users.noreply.github.com>`.
- Never add a `Co-Authored-By` trailer, a `Claude-Session` line or
  "Generated with Claude Code" to a commit or a pull request.
- Let the Husky pre-commit hook run lint-staged, which runs Prettier and
  ESLint on staged app files and ruff on staged Python. Never commit with
  `--no-verify`.

## Docs

- Keep the README short: the title, a two-line pitch, screenshots side by
  side, a `## Run it` section with a bash block and a table of commands,
  and a `## Docs` section linking topic files.
- Put detail in topic files in `documentation/` with short `##` sections.
  Write in the present tense, name exact files and limits, and say why a
  limit exists.
- Wrap prose at 80 columns. Put file names and commands in backticks.
- Plans, specs and research stay local in the gitignored `docs/` folder.
  Never commit them.
