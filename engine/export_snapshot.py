"""Export the demo engagement's engine results as JSON for the web UI.

Run from engine/:  .venv/bin/python export_snapshot.py
Writes data/magnolia.json for the web app. Numbers come from the deterministic engine only.
"""

from __future__ import annotations

import glob
import json
from pathlib import Path

from auditbridge.audit_tests import TESTS, Config, run_all
from auditbridge.ingest import (
    load_bank_statement,
    load_budget,
    load_general_ledger,
    load_table,
    transactions_view,
)

ROOT = Path(__file__).resolve().parent
DEMO = ROOT / "sample_data"
OUT = ROOT.parent / "data" / "magnolia.json"


AREAS = {
    "T01": "Cash disbursements",
    "T02": "Cash disbursements",
    "T03": "Cash disbursements",
    "T04": "Journal entries",
    "T05": "Journal entries",
    "T06": "Journal entries",
    "T07": "Journal entries",
    "T08": "Vendors",
    "T09": "Vendors",
    "T10": "Bank",
    "T11": "Budget",
}


def _acct(a: str) -> str:
    """'Cash - Operating (FMB x4410)' -> 'Operating ••4410'"""
    import re

    m = re.search(r"x(\d{4})", a or "")
    name = re.sub(r"^Cash\s*-\s*", "", a or "").split(" (")[0]
    return f"{name} ••{m.group(1)}" if m else name


def _date(s: str) -> str:
    from datetime import date

    d = date.fromisoformat(s)
    return f"{d:%b} {d.day}"


def headline(f) -> tuple[str, str]:
    """Short, scannable headline plus one line of plain-language detail, from the engine's facts."""
    x, t = f.facts, f.test_id
    if t == "T01":
        return (
            "Possible duplicate payment",
            f"{x['vendor']}, invoice {x['invoice']}, paid twice {x['days_apart']} days apart",
        )
    if t == "T02":
        return "Missing check number", f"Check #{x['check_no']} skipped in {_acct(x['account'])}"
    if t == "T03":
        return (
            "Possible split purchase",
            f"{x['vendor']}, {x['count']} payments just under the ${x['threshold']:,.0f} limit",
        )
    if t == "T04":
        return "Round-dollar journal entry", f"{x['type']} entered by {x['user']}"
    if t == "T05":
        return f"Journal posted on a {x['weekday']}", f"Entered by {x['user']}"
    if t == "T06":
        return (
            "Back-dated year-end entry",
            f"Keyed in {x['lag_days']} days after year end by {x['user']}",
        )
    if t == "T07":
        return "Manual entry increased revenue", f"{x['account']}, entered by {x['user']}"
    if t == "T08":
        return (
            "Vendor matches an employee",
            f"{x['vendor']} shares an address and phone with {x['employee']}",
        )
    if t == "T09":
        return "New vendor paid large amounts", f"{x['vendor']}, created {_date(x['created'])}"
    if t == "T10":
        if "bank_amount" in x:
            return (
                "Bank withdrawal missing from books",
                f"{_acct(x['account'])}, {_date(x['bank_date'])}",
            )
        if "age_days" in x:
            return (
                "Check never cleared the bank",
                f"{_acct(x['account'])}, outstanding {x['age_days']} days",
            )
        return (
            "Books and bank disagree",
            f"Books ${x['book']:,.2f}, bank ${x['bank']:,.2f} in {_acct(x['account'])}",
        )
    if t == "T11":
        return (
            "Spending over budget",
            f"{f.title.split(': ')[1].split(' over')[0]}, {x['pct_over']:.0%} over",
        )
    return f.title, f.test_name


def _gl_item(x) -> dict:
    return dict(
        date=f"{x['date']:%Y-%m-%d}",
        type=x["type"],
        num=str(x["num"]),
        name=x["name"],
        memo=x["memo"],
        amount=round(float(x["amount"]), 2),
        row=int(x["source_row"]),
    )


def _bank_item(x) -> dict:
    return dict(
        date=f"{x['date']:%Y-%m-%d}",
        description=x["description"],
        check_no=str(x["check_no"]),
        amount=round(float(x["amount"]), 2),
        page=int(x["page"]),
        line=int(x["line_no"]),
    )


def rec_detail(account, r) -> dict:
    """Everything the bank reconciliation page shows, in the order an auditor reads it."""
    out = r.outstanding["amount"].sum()
    stale = r.stale["amount"].sum()
    unrec = r.unrecorded["amount"].sum()
    diffs = sum(b["amount"] - g["amount"] for g, b, _ in r.discrepancies)
    return dict(
        account=account,
        file=r.statement.source_file,
        last4=r.statement.last4,
        beginning=round(r.statement.beginning_balance, 2),
        bank=round(r.bank_balance, 2),
        book=round(r.book_balance, 2),
        matched=int(r.matched),
        unexplained=r.unexplained,
        adjusted_bank=round(r.bank_balance + out + stale, 2),
        adjusted_book=round(r.book_balance + unrec + diffs, 2),
        outstanding=[_gl_item(x) for x in r.outstanding.to_dict("records")],
        stale=[_gl_item(x) for x in r.stale.to_dict("records")],
        unrecorded=[_bank_item(x) for x in r.unrecorded.to_dict("records")],
        discrepancies=[
            dict(book=_gl_item(g), bank=_bank_item(b), reason=k) for g, b, k in r.discrepancies
        ],
    )


def flagged_summary(findings) -> dict:
    """Flagged value with each transaction counted once.

    Several tests can flag the same entry (a $25,000 Sunday journal to revenue trips
    three), so summing finding amounts overstates what was flagged. Findings that point
    at the same transactions count once, at the largest amount any test gave them.
    """
    rank = {"High": 0, "Medium": 1, "Low": 2}
    items: dict[tuple, dict] = {}
    for f in findings:
        key = tuple(sorted(map(str, f.trans_nos))) or (f.ref,)
        item = items.setdefault(key, dict(amount=0.0, severity="Low", months=set()))
        item["amount"] = max(item["amount"], float(f.amount))
        if rank[f.severity] < rank[item["severity"]]:
            item["severity"] = f.severity
        if f.date:
            item["months"].add(f.date[:7])
    values = [i for i in items.values() if i["amount"] > 0]

    def total(pred):
        return round(sum(i["amount"] for i in values if pred(i)), 2)

    months = sorted({m for i in values for m in i["months"]})
    return dict(
        value=total(lambda i: True),
        items=len(values),
        high=total(lambda i: i["severity"] == "High"),
        medium=total(lambda i: i["severity"] == "Medium"),
        by_area=sorted(
            (
                area_value(findings, a)
                for a in sorted({AREAS.get(f.test_id, "Other") for f in findings})
            ),
            key=lambda d: -d["value"],
        ),
        by_month={m: total(lambda i: m in i["months"]) for m in months},
    )


def area_value(findings, area: str) -> dict:
    # Within one area each test's own amount counts, so the budget area shows the overrun
    # rather than the size of the entry that caused it.
    mine = [f for f in findings if AREAS.get(f.test_id, "Other") == area]
    best: dict[tuple, float] = {}
    for f in mine:
        key = tuple(sorted(map(str, f.trans_nos))) or (f.ref,)
        best[key] = max(best.get(key, 0.0), float(f.amount))
    return dict(area=area, value=round(sum(best.values()), 2), count=len(mine))


def main() -> None:
    gl, rep = load_general_ledger(DEMO / "general_ledger.csv")
    stmts = [load_bank_statement(f) for f in sorted(glob.glob(str(DEMO / "bank_*.pdf")))]
    vendors, employees = load_table(DEMO / "vendors.csv"), load_table(DEMO / "employees.csv")
    budget = load_budget(DEMO / "budget.csv")
    cfg = Config(client="Town of Magnolia Springs")
    res = run_all(gl, cfg, vendors=vendors, employees=employees, budget=budget, statements=stmts)
    tv = transactions_view(gl)

    # Monthly cash disbursements for the overview sparkline.
    pay = tv[tv["type"].str.lower().str.contains("check|bill pmt|payment|expense", na=False)]
    monthly = pay.groupby(pay["date"].dt.to_period("M"))["amount"].sum()

    over = []
    if res.bva is not None:
        b = res.bva
        hit = b[(b["budget"] > 0) & (b["actual"] > b["budget"] * 1.10)]
        over = [
            dict(
                code=r.account_code,
                account=r.account,
                fund=r.fund,
                budget=float(r.budget),
                actual=float(r.actual),
                pct=float(r.pct_used),
            )
            for r in hit.itertuples()
        ]

    data = dict(
        client=cfg.client,
        state="MS",
        fy_start=str(cfg.fy_start),
        fy_end=str(cfg.fy_end),
        materiality=cfg.materiality,
        trivial=cfg.trivial,
        ledger=dict(
            lines=int(len(gl)),
            transactions=int(len(tv)),
            format=rep.detected_format,
            rows_in=int(rep.rows_in),
            removed=int(rep.skipped_header_rows + rep.skipped_total_rows),
        ),
        tests=[dict(id=k, name=v[0] if isinstance(v, tuple) else str(v)) for k, v in TESTS.items()]
        if isinstance(TESTS, dict)
        else [],
        tests_run=res.tests_run,
        findings=[
            dict(
                ref=f.ref,
                test_id=f.test_id,
                test=f.test_name,
                assertion=f.assertion,
                area=AREAS.get(f.test_id, "Other"),
                headline=headline(f)[0],
                subject=headline(f)[1],
                severity=f.severity,
                title=f.title,
                explanation=f.explanation,
                amount=round(float(f.amount), 2),
                date=f.date,
                fraud=bool(f.qualitative),
                evidence=f.evidence,
            )
            for f in res.findings
        ],
        recs=[
            dict(
                account=a,
                file=r.statement.source_file,
                bank=round(r.bank_balance, 2),
                book=round(r.book_balance, 2),
                matched=int(r.matched),
                unexplained=r.unexplained,
                flagged=int(len(r.stale) + len(r.unrecorded) + len(r.discrepancies)),
            )
            for a, r in res.recs.items()
        ],
        flagged=flagged_summary(res.findings),
        budget_over=over,
        monthly=[dict(month=str(p), amount=round(float(v), 2)) for p, v in monthly.items()],
        rec_detail=[rec_detail(a, r) for a, r in res.recs.items()],
        budget=[]
        if res.bva is None
        else [
            dict(
                code=r.account_code,
                fund=r.fund,
                account=r.account,
                budget=float(r.budget),
                actual=float(r.actual),
                variance=float(r.variance),
                pct=None if r.pct_used != r.pct_used else float(r.pct_used),
            )  # NaN-safe
            for r in res.bva.itertuples()
        ],
        gl=[
            dict(
                row=int(x.source_row),
                trans=str(x.trans_no),
                date=f"{x.date:%Y-%m-%d}",
                type=x.type,
                num=str(x.num),
                name=x.name,
                memo=x.memo,
                code=x.account_code,
                account=x.account,
                fund=x.fund,
                debit=round(float(x.debit), 2),
                credit=round(float(x.credit), 2),
                user=x.user,
                entered=f"{x.entered_at:%Y-%m-%d %H:%M}" if x.entered_at == x.entered_at else "",
            )
            for x in gl.itertuples()
        ],
    )
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, indent=2, default=str))
    print(
        f"wrote {OUT.relative_to(ROOT.parent)}: {len(data['findings'])} findings, {len(data['recs'])} recs"
    )


if __name__ == "__main__":
    main()
