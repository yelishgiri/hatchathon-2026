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

Every page reads `data/magnolia.json` at build time, so pages are static.
Only asking the ledger and downloading the workpaper call the engine.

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
`auditbridge:magnolia:dispositions:v1`, and the workpaper page keeps sign-off
names the same way. Work survives a refresh but stays in one browser; two
auditors can't share a review until there is a server to save to.

## Design

Titles use Frank Ruhl Libre in bold, bold text Inter and everything else Open Sans. The
palette is navy, emerald and white, the combination finance products use to
read as trustworthy. Red marks risk only, green marks what ties out and blue
marks links and focus, so color always carries audit meaning. Every text color
passes WCAG AA contrast on white.

The wording stays neutral. The app presents evidence and leaves conclusions to
the auditor, so it says "potential fraud indicator", never "fraud".
