# How the app works

## Pages

| Page                 | What it shows                                                        |
| -------------------- | -------------------------------------------------------------------- |
| Overview             | Flagged value, bank, budget and disposition progress, then the table |
| Exceptions           | The full triage table, 20 rows a page                                |
| Bank Reconciliations | Each account bank to books, with reconciling items and sources       |
| Budget vs. Actual    | Every expenditure line by fund against the adopted budget            |
| General Ledger       | Ask the ledger, and all 962 postings with their source rows          |
| Workpaper            | Progress, sign-off, items for the report, and the Excel download     |
| New Engagement       | Upload another client's ledger, statements and lists                 |

Every page shows the engagement the engine holds. `lib/engagement.ts` caches
it under the `engagement` tag, and an upload or reset expires that tag, so the
next page shows the new client. When the engine isn't running, pages fall back
to the bundled `data/magnolia.json` so the demo always opens.

## New engagement

The New Engagement page takes a general ledger export plus any bank statement
PDFs, vendor list, employee list and adopted budget. Each file is sorted by
its name (PDFs are statements, "vendor" or "budget" in a name says what it
is) and can be changed before running. The engine runs all eleven tests and
reconciles each statement to the cash account ending in the same four digits.

Tests that need a missing file are skipped: without statements the bank page
says cash wasn't reconciled, and without a budget the budget page says so.
The engine holds one client at a time in memory; restarting it returns to the
Magnolia Springs demo, and "Back to the Magnolia Springs demo" does the same.

## Explain for the town clerk

An exception's detail panel can reword it for a part-time town clerk. Claude
gets only the facts the test found and is told not to add, change or
calculate numbers or to conclude that fraud occurred. Without
`ANTHROPIC_API_KEY` on the engine, the button says how to turn it on.

Explanations use Claude Sonnet 5.5; set `AUDITBRIDGE_MODEL` to use another
model. Keep the key in `.env` at the repo root, which git ignores.
`npm run engine` loads that file when it exists and starts without it, so a
missing key turns Explain off instead of stopping the engine.

```bash
# once
echo "ANTHROPIC_API_KEY=sk-ant-..." > .env

# each time, in two terminals: the engine first, then the production app
npm run engine
npm start
```

`npm run dev` also starts both, but compiles each page on first visit, which
pauses a live demo.

## Flagged value

Several tests can flag the same entry: one $25,000 Sunday journal to revenue
trips three of them. `engine/export_snapshot.py` counts each set of flagged
transactions once, at the largest amount any test gave it, so the overview
shows the value actually flagged rather than the sum of every finding. Within
an audit area each test's own amount counts, so Budget shows the overrun, not
the size of the entry behind it.

## Triage

The table sorts the worst first: High severity, then fraud indicators, then
the largest amount. Selecting a bar in "Flagged Amounts by Audit Area" filters the table to
that audit area. Opening an exception shows its explanation, the source
records, the ledger lines with their CSV row numbers, a note and four
dispositions: Cleared, Proposed adjustment, Report as finding and Passed.

Setting a disposition jumps to the next open exception, so the auditor never
returns to the list between items.

## Keyboard

| Key       | Action                                     |
| --------- | ------------------------------------------ |
| `J` / `K` | Next and previous exception                |
| `Enter`   | Open the exception                         |
| `1` – `4` | Set a disposition and move to the next one |
| `X`       | Select for a bulk disposition              |
| `F`       | Search exceptions                          |
| `/`       | Ask the ledger from any page               |
| `?`       | Show every shortcut                        |

## Where work is kept

`lib/dispositions.ts` keeps dispositions and notes in `localStorage` under
`auditbridge:<engagement>:dispositions:v1`, and the workpaper page keeps
sign-off names the same way, so each client's review is kept separately. Work survives a refresh but stays in one browser; two
auditors can't share a review until there is a server to save to.

## Design

Titles use Frank Ruhl Libre in bold, bold text Inter and everything else Open Sans. The
palette is navy, emerald and white, the combination finance products use to
read as trustworthy. Red marks risk only, green marks what ties out and blue
marks links and focus, so color always carries audit meaning. Every text color
passes WCAG AA contrast on white.

The wording stays neutral. The app presents evidence and leaves conclusions to
the auditor, so it says "potential fraud indicator", never "fraud".
