# The audit engine

## What it reads

`engine/auditbridge/ingest.py` reads a QuickBooks Desktop General Ledger
report export, or any flat CSV or XLSX ledger through a header-alias mapping.
It strips the report's account headers and `Total` rows and keeps the source
row of every posting, so each exception can point back to the file as
received. PDF bank statements are read with `pdfplumber`.

The upload page offers the demo town's files as a zip from
`/api/sample-files`, without `answer_key.json`, so anyone can try an upload.

## The eleven tests

`engine/auditbridge/audit_tests.py` runs every test with pandas. Each finding
carries the audit assertion it addresses and evidence pointing to ledger rows,
master files or statement pages.

| Test | What it flags                                                                              | Assertion     |
| ---- | ------------------------------------------------------------------------------------------ | ------------- |
| T01  | The same vendor paid twice for one invoice, or within 14 days                              | Occurrence    |
| T02  | Gaps or repeats in the check number sequence                                               | Completeness  |
| T03  | Payments to one vendor within 7 days that split a purchase under the $5,000 approval limit | Authorization |
| T04  | Round-dollar entries of $1,000 or more, rated higher for manual journal entries            | Accuracy      |
| T05  | Entries posted on a weekend                                                                | Occurrence    |
| T06  | Entries keyed in more than 10 days after year end but dated inside it                      | Cutoff        |
| T07  | Manual journal entries that increase revenue                                               | Occurrence    |
| T08  | A vendor sharing an address or phone with an employee                                      | Occurrence    |
| T09  | A vendor created in the last 90 days and paid large amounts                                | Occurrence    |
| T10  | Bank items not in the books, checks outstanding over 60 days, amounts that differ          | Existence     |
| T11  | Expenditure lines more than 10% over the adopted budget                                    | Compliance    |

T08 and T09 need the vendor list (T08 also the employee list), T10 a bank
statement and T11 the budget. Without its file a test is skipped and the
workpaper index marks it `Not run`, so a missing file never reads as a clean
result.

Thresholds live in `Config`: $25,000 overall materiality and $1,250 clearly
trivial. Fraud indicators (T03, T05 to T08, the missing bank withdrawal) are
reviewed at any amount, because a small fictitious payment matters as much as
a large one.

## The sample town

`engine/sample_data/` is the fictional Town of Magnolia Springs, Mississippi,
for the year ended September 30, 2026: 481 transactions across three funds
and three bank accounts. `engine/data_gen/generate_town.py` builds it with 12
planted issues listed in `answer_key.json`. The engine finds all 12 with no
unexpected flags, and all three bank accounts reconcile to $0.00 unexplained.
`engine/tests/test_engine.py` enforces both.

Regenerate the town with a different seed:

```bash
cd engine && .venv/bin/python data_gen/generate_town.py --out sample_data --seed 42
```

## The API

`engine/api/server.py` is a FastAPI app the web app proxies to.

| Route                    | What it does                                                      |
| ------------------------ | ----------------------------------------------------------------- |
| `GET /api/health`        | The client name, finding count and whether Claude is on           |
| `GET /api/engagement`    | Everything the pages show for the current client                  |
| `POST /api/engagement`   | Run the tests on uploaded files and make them the current client  |
| `DELETE /api/engagement` | Return to the Magnolia Springs demo                               |
| `POST /api/ask`          | Turn a question into a filter, run it, return the filter and rows |
| `POST /api/explain`      | Reword one exception for a town clerk, using only its facts       |
| `POST /api/workpaper`    | Build the Excel workpaper with the auditor's dispositions         |

Uploads are limited to 25 MB a file, which is far more than a small town's
year of ledger and statements. `auditbridge/engagement.py` loads the files
and runs the tests, and `auditbridge/snapshot.py` turns the results into
what the pages show.

`/api/ask` uses a rule-based parser. With `ANTHROPIC_API_KEY` set, Claude
Opus 5.5 parses the question instead, but it only writes the filter; pandas
runs it. Set `AUDITBRIDGE_MODEL` to use a different model.
The response always includes the filter, so an auditor can see what was
searched.

The workpaper has five sheets: A Index, B Exceptions, C Bank Recs, D Budget
vs Actual and E Tickmarks, with preparer and reviewer sign-off on each.
