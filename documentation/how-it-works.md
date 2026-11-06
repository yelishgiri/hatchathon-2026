# How the app works

## Pages

| Page                | What it shows                                                     |
| ------------------- | ----------------------------------------------------------------- |
| Overview            | Summary cards, flagged amount by audit area, the exceptions table |
| Exceptions          | The full triage table, 20 rows a page                             |
| Bank reconciliation | Each account bank to books, with reconciling items and sources    |
| Budget vs actual    | Every expenditure line by fund against the adopted budget         |
| Ledger              | Ask the ledger, and all 962 postings with their source rows       |
| Workpaper           | Progress, sign-off, items for the report, and the Excel download  |

Every page reads `data/magnolia.json` at build time, so pages are static.
Only asking the ledger and downloading the workpaper call the engine.

## Triage

The table sorts the worst first: High severity, then fraud indicators, then
the largest amount. Clicking a bar in "Where the Risk Is" filters the table to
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

Titles use Merriweather, bold text Inter and everything else Open Sans. The
palette comes from yelishgiri.com: a blue-grey page, white cards and sky blue
as the only accent. Red marks exceptions and fraud indicators only, and green
marks what ties out, so color always carries audit meaning.
