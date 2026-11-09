# AuditBridge

Audit evidence from legacy books. Drop in a small town's QuickBooks Desktop
export and bank statements, review every exception it finds, and download a
cross-referenced Excel workpaper.

Built for the VOXO Hatchathon 2026 Legacy Tech track, for the small CPA firms
that audit Mississippi towns every year.

<p>
  <img src="documentation/images/overview.jpg" alt="The overview with the summary panel, flagged amount by audit area and the exceptions table" width="49%" />
  <img src="documentation/images/detail.jpg" alt="An exception open beside the table, with its source records and disposition buttons" width="49%" />
</p>

## Run it

```bash
npm install
npm run setup
npm run dev
```

| Command                | What it does                                                         |
| ---------------------- | -------------------------------------------------------------------- |
| `npm run setup`        | Create `engine/.venv` and install the Python engine                  |
| `npm run dev`          | Start the engine on `127.0.0.1:8000` and the app on `localhost:3000` |
| `npm run engine`       | Start only the engine                                                |
| `npm start`            | Serve the production build; run `npm run engine` alongside it        |
| `npm run export`       | Regenerate `data/magnolia.json` from the engine                      |
| `npm test`             | Run the engine tests                                                 |
| `npm run lint`         | Check the app with ESLint and TypeScript                             |
| `npm run format:check` | Check formatting with Prettier and ruff                              |
| `npm run build`        | Build the app for production                                         |

## Docs

- [How the app works](documentation/how-it-works.md): pages, triage, keyboard
  shortcuts and where dispositions are kept
- [The audit engine](documentation/audit-engine.md): the eleven tests, the
  sample town and the API
- [Build and checks](documentation/build-and-checks.md): layout, data export,
  tests and the commit hook
