"""Deterministic audit tests.

Every test is plain pandas: no LLM touches the numbers. Each finding carries the
assertion it addresses and evidence pointers back to the source rows / pages so the
auditor can vouch it. The LLM layer (explain.py) only rewords findings.

Test catalogue (IDs are stable and used in the workpaper and answer key):
  T01 Duplicate payments                     Occurrence
  T02 Check sequence gaps / duplicate numbers Completeness
  T03 Split purchases under approval limit   Occurrence / Authorization
  T04 Round-dollar entries                   Accuracy
  T05 Weekend / holiday postings             Occurrence
  T06 Post-close or back-dated entries       Cutoff
  T07 Manual journal entries to revenue      Occurrence (revenue recognition fraud risk)
  T08 Vendor matches employee                Occurrence (fictitious vendor)
  T09 New vendor with large payments         Occurrence
  T10 Bank reconciliation exceptions         Existence / Completeness
  T11 Budget overruns                        Presentation / legal compliance
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date

import pandas as pd

from .ingest import BankStatement, transactions_view

PAYMENT_TYPES = {"check", "bill pmt -check", "bill pmt-check", "payment", "spend money", "expense"}


@dataclass
class Config:
    client: str = "Client"
    fy_start: date = date(2025, 10, 1)
    fy_end: date = date(2026, 9, 30)
    approval_threshold: float = 5000.0  # purchasing / quote threshold
    materiality: float = 25000.0  # overall materiality
    performance_materiality: float = 18750.0
    trivial: float = 1250.0  # clearly trivial threshold
    post_close_grace_days: int = 10
    round_min: float = 1000.0


@dataclass
class Finding:
    test_id: str
    test_name: str
    assertion: str
    severity: str  # High / Medium / Low
    title: str
    explanation: str
    amount: float = 0.0
    date: str = ""
    trans_nos: list = field(default_factory=list)
    evidence: list = field(default_factory=list)  # dicts: kind, ref, detail
    facts: dict = field(default_factory=dict)
    qualitative: bool = False  # fraud indicators matter regardless of size
    ref: str = ""  # workpaper reference, assigned later


TESTS = {
    "T01": ("Duplicate payments", "Occurrence"),
    "T02": ("Check sequence gaps", "Completeness"),
    "T03": ("Split purchases under approval limit", "Occurrence / Authorization"),
    "T04": ("Round-dollar entries", "Accuracy / Valuation"),
    "T05": ("Weekend postings", "Occurrence"),
    "T06": ("Post-close / back-dated entries", "Cutoff"),
    "T07": ("Manual entries to revenue", "Occurrence"),
    "T08": ("Vendor matches employee", "Occurrence"),
    "T09": ("New vendor with large payments", "Occurrence"),
    "T10": ("Bank reconciliation exceptions", "Existence / Completeness"),
    "T11": ("Budget overruns", "Presentation / Compliance"),
}


def _f(test_id, **kw) -> Finding:
    name, assertion = TESTS[test_id]
    return Finding(test_id=test_id, test_name=name, assertion=assertion, **kw)


def money(x: float) -> str:
    return f"${x:,.2f}"


def gl_evidence(gl: pd.DataFrame, trans_nos) -> list[dict]:
    rows = gl[gl["trans_no"].isin([str(t) for t in trans_nos])]
    return [
        dict(
            kind="GL",
            ref=f"{r.source_file} row {r.source_row}",
            detail=f"{r.date:%m/%d/%Y} {r.type} #{r.num or '-'} {r['name']} | {r.account_code} "
            f"Dr {r.debit:,.2f} Cr {r.credit:,.2f} | {r.memo}",
        )
        for _, r in rows.iterrows()
    ]


def payments(gl: pd.DataFrame) -> pd.DataFrame:
    p = gl[gl["is_cash"] & (gl["credit"] > 0) & gl["type"].str.lower().isin(PAYMENT_TYPES)].copy()
    p["pay_amount"] = p["credit"]
    return p


INV_RE = re.compile(r"\binv(?:oice)?\.?\s*[#:\-]?\s*([A-Z]*-?\d[\w\-]*)", re.I)


def invoice_ref(memo: str) -> str:
    m = INV_RE.search(str(memo))
    if not m:
        return ""
    return re.sub(r"\D", "", m.group(1)).lstrip("0")


# ------------------------------------------------------------------ tests
def t01_duplicates(gl, cfg, **_):
    p = payments(gl)
    p = p[p["memo"].str.upper() != "VOID"]
    p["inv"] = p["memo"].map(invoice_ref)
    out, seen = [], set()
    for (vendor, amt), grp in p.groupby(["name", "pay_amount"]):
        if len(grp) < 2:
            continue
        grp = grp.sort_values("date")
        rows = grp.to_dict("records")
        for i in range(len(rows)):
            for j in range(i + 1, len(rows)):
                a, b = rows[i], rows[j]
                days = (b["date"] - a["date"]).days
                same_inv = a["inv"] and a["inv"] == b["inv"]
                if same_inv or days <= 14:
                    k = (a["trans_no"], b["trans_no"])
                    if k in seen:
                        continue
                    seen.add(k)
                    why = (
                        f"the same invoice number ({a['inv']})"
                        if same_inv
                        else f"only {days} days apart"
                    )
                    out.append(
                        _f(
                            "T01",
                            severity="High" if same_inv else "Medium",
                            title=f"Possible duplicate payment to {vendor} ({money(amt)})",
                            explanation=(
                                f"{vendor} was paid {money(amt)} twice: check #{a['num']} on {a['date']:%m/%d/%Y} "
                                f"and check #{b['num']} on {b['date']:%m/%d/%Y}, with {why}. "
                                f"Vouch both checks to the vendor invoice and the vendor statement; "
                                f"request a refund or credit if the invoice was paid twice."
                            ),
                            amount=amt,
                            date=f"{b['date']:%Y-%m-%d}",
                            trans_nos=[a["trans_no"], b["trans_no"]],
                            evidence=gl_evidence(gl, [a["trans_no"], b["trans_no"]]),
                            facts=dict(
                                vendor=vendor, amount=amt, invoice=a["inv"], days_apart=days
                            ),
                        )
                    )
    # same vendor + same invoice, different amounts (partial duplicate)
    for (vendor, inv), grp in p[p["inv"] != ""].groupby(["name", "inv"]):
        if len(grp) > 1 and grp["pay_amount"].nunique() > 1:
            t = grp["trans_no"].tolist()
            out.append(
                _f(
                    "T01",
                    severity="Medium",
                    title=f"Invoice {inv} from {vendor} paid more than once",
                    explanation=(
                        f"Invoice {inv} from {vendor} appears on {len(grp)} payments with different amounts "
                        f"({', '.join(money(x) for x in grp['pay_amount'])}). Confirm whether these are partial payments."
                    ),
                    amount=float(grp["pay_amount"].sum()),
                    date=f"{grp['date'].max():%Y-%m-%d}",
                    trans_nos=t,
                    evidence=gl_evidence(gl, t),
                    facts=dict(vendor=vendor, invoice=inv),
                )
            )
    return out


def t02_sequence(gl, cfg, **_):
    out = []
    chk = gl[
        gl["is_cash"] & gl["type"].str.lower().isin(PAYMENT_TYPES) & gl["num"].str.fullmatch(r"\d+")
    ].copy()
    for acct, grp in chk.groupby("account"):
        nums = grp.drop_duplicates("trans_no")
        counts = nums["num"].value_counts()
        for n in counts[counts > 1].index:
            t = nums[nums["num"] == n]["trans_no"].tolist()
            out.append(
                _f(
                    "T02",
                    severity="High",
                    title=f"Check #{n} used more than once ({acct})",
                    explanation=f"Check number {n} appears on {len(t)} different transactions in {acct}.",
                    trans_nos=t,
                    evidence=gl_evidence(gl, t),
                    facts=dict(account=acct, check_no=n),
                )
            )
        s = sorted(set(int(x) for x in nums["num"]))
        for a, b in zip(s, s[1:]):
            if 1 < b - a <= 50:
                missing = list(range(a + 1, b))
                label = f"#{missing[0]}" if len(missing) == 1 else f"#{missing[0]}–{missing[-1]}"
                around = nums[nums["num"].isin([str(a), str(b)])]["trans_no"].tolist()
                out.append(
                    _f(
                        "T02",
                        severity="Medium",
                        title=f"Check {label} missing from sequence ({acct})",
                        explanation=(
                            f"Checks in {acct} jump from #{a} to #{b}; {len(missing)} check number(s) are not in the ledger. "
                            f"Ask for the physical voided check or the bank image. A missing check can be an unrecorded payment."
                        ),
                        trans_nos=around,
                        evidence=gl_evidence(gl, around),
                        facts=dict(
                            account=acct,
                            missing=[str(m) for m in missing],
                            check_no=str(missing[0]),
                        ),
                    )
                )
    return out


def t03_split(gl, cfg, **_):
    out = []
    T = cfg.approval_threshold
    p = payments(gl)
    near = p[(p["pay_amount"] >= 0.9 * T) & (p["pay_amount"] < T)].sort_values("date")
    for vendor, grp in near.groupby("name"):
        rows = grp.to_dict("records")
        used = set()
        for i, a in enumerate(rows):
            if a["trans_no"] in used:
                continue
            cluster = [b for b in rows[i:] if (b["date"] - a["date"]).days <= 7]
            total = sum(b["pay_amount"] for b in cluster)
            if len(cluster) >= 2 and total >= T:
                t = [b["trans_no"] for b in cluster]
                used.update(t)
                out.append(
                    _f(
                        "T03",
                        severity="High",
                        title=f"Possible split purchase: {len(cluster)} payments to {vendor} just under {money(T)}",
                        explanation=(
                            f"{vendor} received {len(cluster)} payments between {cluster[0]['date']:%m/%d/%Y} and "
                            f"{cluster[-1]['date']:%m/%d/%Y}, each just under the {money(T)} approval/quote threshold, "
                            f"totalling {money(total)}. This pattern can indicate a purchase split to avoid "
                            f"quotes or board approval. Check minutes and quotes."
                        ),
                        amount=total,
                        date=f"{cluster[-1]['date']:%Y-%m-%d}",
                        trans_nos=t,
                        evidence=gl_evidence(gl, t),
                        qualitative=True,
                        facts=dict(vendor=vendor, count=len(cluster), total=total, threshold=T),
                    )
                )
    return out


def t04_round(gl, cfg, **_):
    tv = transactions_view(gl)
    r = tv[(tv["amount"] >= cfg.round_min) & ((tv["amount"] % 1000).round(2) == 0)]
    return [
        _f(
            "T04",
            severity="Medium" if row.type.lower() == "general journal" else "Low",
            title=f"Round-dollar {row.type.lower()} of {money(row.amount)}",
            explanation=(
                f"{row.type} on {row.date:%m/%d/%Y} for exactly {money(row.amount)} "
                f"({row.memo or 'no memo'}). Round amounts often signal estimates or entries "
                f"not supported by an invoice. Obtain support."
            ),
            amount=row.amount,
            date=f"{row.date:%Y-%m-%d}",
            trans_nos=[row.trans_no],
            evidence=gl_evidence(gl, [row.trans_no]),
            facts=dict(type=row.type, user=row.user),
        )
        for row in r.itertuples()
    ]


def t05_weekend(gl, cfg, **_):
    tv = transactions_view(gl)
    w = tv[tv["date"].dt.weekday >= 5]
    return [
        _f(
            "T05",
            severity="High" if row.type.lower() == "general journal" else "Low",
            title=f"{row.type} posted on a {row.weekday} ({row.date:%m/%d/%Y})",
            explanation=(
                f"{row.type} {row.num or ''} for {money(row.amount)} is dated {row.weekday} "
                f"{row.date:%m/%d/%Y} and was entered by '{row.user}'. Town offices are closed on weekends; "
                f"weekend manual entries are a standard management-override indicator (AU-C 240)."
            ),
            amount=row.amount,
            date=f"{row.date:%Y-%m-%d}",
            trans_nos=[row.trans_no],
            evidence=gl_evidence(gl, [row.trans_no]),
            qualitative=row.type.lower() == "general journal",
            facts=dict(user=row.user, weekday=row.weekday),
        )
        for row in w.itertuples()
    ]


def t06_post_close(gl, cfg, **_):
    tv = transactions_view(gl)
    fy_end = pd.Timestamp(cfg.fy_end)
    cutoff = fy_end + pd.Timedelta(days=cfg.post_close_grace_days)
    late = tv[(tv["date"] <= fy_end) & (tv["entered_at"] > cutoff)]
    after = tv[tv["date"] > fy_end]
    out = []
    for row in late.itertuples():
        lag = (row.entered_at.normalize() - row.date).days
        out.append(
            _f(
                "T06",
                severity="High",
                title=f"Entry dated {row.date:%m/%d/%Y} but entered {row.entered_at:%m/%d/%Y} ({lag} days later)",
                explanation=(
                    f"{row.type} {row.num} '{row.memo}' for {money(row.amount)} is dated within the fiscal year "
                    f"but was keyed in on {row.entered_at:%m/%d/%Y} by '{row.user}', after the books should have closed. "
                    f"Obtain the approval and support. Back-dated entries can change reported results after the fact."
                ),
                amount=row.amount,
                date=f"{row.date:%Y-%m-%d}",
                trans_nos=[row.trans_no],
                evidence=gl_evidence(gl, [row.trans_no]),
                qualitative=True,
                facts=dict(user=row.user, entered=f"{row.entered_at:%Y-%m-%d}", lag_days=lag),
            )
        )
    for row in after.itertuples():
        out.append(
            _f(
                "T06",
                severity="Medium",
                title=f"Entry dated after fiscal year end ({row.date:%m/%d/%Y})",
                explanation=f"{row.type} for {money(row.amount)} is dated after {cfg.fy_end:%m/%d/%Y}. Confirm cutoff.",
                amount=row.amount,
                date=f"{row.date:%Y-%m-%d}",
                trans_nos=[row.trans_no],
                evidence=gl_evidence(gl, [row.trans_no]),
            )
        )
    return out


def t07_manual_revenue(gl, cfg, **_):
    j = gl[
        (gl["type"].str.lower() == "general journal")
        & (gl["account_class"] == "Revenue")
        & (gl["credit"] > 0)
    ]
    out = []
    for _, r in j.iterrows():
        out.append(
            _f(
                "T07",
                severity="High",
                title=f"Manual journal entry increased {r.account} by {money(r.credit)}",
                explanation=(
                    f"Journal entry {r.num} on {r.date:%m/%d/%Y} by '{r.user}' credited revenue account "
                    f"{r.account_code} {r.account} for {money(r.credit)} (memo: '{r.memo}'). Revenue normally "
                    f"comes in through deposits; manual revenue entries carry a presumed fraud risk (AU-C 240). "
                    f"Trace to cash receipts or supporting documentation."
                ),
                amount=r.credit,
                date=f"{r.date:%Y-%m-%d}",
                trans_nos=[r.trans_no],
                evidence=gl_evidence(gl, [r.trans_no]),
                qualitative=True,
                facts=dict(account=r.account, user=r.user),
            )
        )
    return out


ABBR = {
    "lane": "ln",
    "street": "st",
    "road": "rd",
    "drive": "dr",
    "avenue": "ave",
    "court": "ct",
    "boulevard": "blvd",
    "highway": "hwy",
    "suite": "ste",
    "parkway": "pkwy",
    "place": "pl",
}


def norm_addr(a: str) -> str:
    words = re.sub(r"[^\w\s]", " ", str(a).lower()).split()
    return " ".join(ABBR.get(w, w) for w in words)


def norm_phone(p: str) -> str:
    d = re.sub(r"\D", "", str(p))
    return d[-10:] if len(d) >= 10 else ""


def t08_vendor_employee(gl, cfg, vendors=None, employees=None, **_):
    if vendors is None or employees is None or vendors.empty or employees.empty:
        return []
    vcol = next(c for c in vendors.columns if c.lower() in ("vendor", "name"))
    ecol = next(c for c in employees.columns if c.lower() in ("employee", "name"))
    out = []
    p = payments(gl)
    for _, v in vendors.iterrows():
        for _, e in employees.iterrows():
            hits = []
            if norm_addr(v.get("Address", "")) and norm_addr(v.get("Address", "")) == norm_addr(
                e.get("Address", "")
            ):
                hits.append(f"address ({v.get('Address')} ≈ {e.get('Address')})")
            if norm_phone(v.get("Phone", "")) and norm_phone(v.get("Phone", "")) == norm_phone(
                e.get("Phone", "")
            ):
                hits.append(f"phone ({v.get('Phone')})")
            if hits:
                vp = p[p["name"] == v[vcol]]
                t = vp["trans_no"].tolist()
                total = float(vp["pay_amount"].sum())
                out.append(
                    _f(
                        "T08",
                        severity="High",
                        title=f"Vendor '{v[vcol]}' shares {' and '.join(h.split(' ')[0] for h in hits)} with employee {e[ecol]}",
                        explanation=(
                            f"Vendor {v[vcol]} matches employee {e[ecol]} ({e.get('Title', '')}) on "
                            f"{' and '.join(hits)}. The vendor was paid {money(total)} across {len(t)} payment(s). "
                            f"This is a classic fictitious-vendor indicator. Verify the vendor's existence "
                            f"(tax ID, Secretary of State registration) and the services received."
                        ),
                        amount=total,
                        trans_nos=t,
                        evidence=[
                            dict(
                                kind="Master",
                                ref="vendors.csv",
                                detail=f"{v[vcol]} | {v.get('Address')} | {v.get('Phone')}",
                            ),
                            dict(
                                kind="Master",
                                ref="employees.csv",
                                detail=f"{e[ecol]} | {e.get('Address')} | {e.get('Phone')}",
                            ),
                        ]
                        + gl_evidence(gl, t),
                        qualitative=True,
                        facts=dict(vendor=v[vcol], employee=e[ecol], matched=hits),
                    )
                )
    return out


def t09_new_vendor(gl, cfg, vendors=None, window_days=90, **_):
    if vendors is None or vendors.empty or "Created" not in vendors.columns:
        return []
    vcol = next(c for c in vendors.columns if c.lower() in ("vendor", "name"))
    created = pd.to_datetime(vendors["Created"], errors="coerce")
    start = pd.Timestamp(cfg.fy_end) - pd.Timedelta(days=window_days)
    p = payments(gl)
    out = []
    for name, c in zip(vendors[vcol], created):
        if pd.notna(c) and c >= start:
            vp = p[p["name"] == name]
            total = float(vp["pay_amount"].sum())
            if total >= cfg.approval_threshold:
                t = vp["trans_no"].tolist()
                out.append(
                    _f(
                        "T09",
                        severity="Medium",
                        title=f"New vendor '{name}' (created {c:%m/%d/%Y}) paid {money(total)}",
                        explanation=(
                            f"{name} was added to the vendor list on {c:%m/%d/%Y}, within {window_days} days of year end, "
                            f"and has already been paid {money(total)} in {len(t)} payment(s). Confirm who set up the vendor, "
                            f"that it was approved, and that goods or services were received."
                        ),
                        amount=total,
                        trans_nos=t,
                        evidence=gl_evidence(gl, t),
                        facts=dict(vendor=name, created=f"{c:%Y-%m-%d}", total=total),
                    )
                )
    return out


# ------------------------------------------------------------ bank rec
@dataclass
class BankRec:
    account: str
    statement: BankStatement
    book_balance: float
    bank_balance: float
    matched: int
    outstanding: pd.DataFrame  # GL items not yet on bank (normal, recent)
    stale: pd.DataFrame  # GL items not on bank and old
    unrecorded: pd.DataFrame  # bank items not in GL
    discrepancies: list  # (gl_row, bank_row, kind)

    @property
    def unexplained(self) -> float:
        adj_bank = (
            self.bank_balance
            + float(self.outstanding["amount"].sum())
            + float(self.stale["amount"].sum())
        )
        adj_book = (
            self.book_balance
            + float(self.unrecorded["amount"].sum())
            + sum(b["amount"] - g["amount"] for g, b, _ in self.discrepancies)
        )
        return round(adj_book - adj_bank, 2)


def reconcile(
    gl: pd.DataFrame, cash_account: str, stmt: BankStatement, cfg: Config, stale_days: int = 60
) -> BankRec:
    g = gl[(gl["account"] == cash_account) & (gl["amount"] != 0)].copy().reset_index(drop=True)
    b = stmt.lines.copy().reset_index(drop=True)
    g["m"] = -1
    b["m"] = -1
    disc = []
    # pass 1: check number
    for gi, gr in g[g["num"].str.fullmatch(r"\d+")].iterrows():
        cand = b[(b["check_no"] == gr["num"]) & (b["m"] < 0)]
        if len(cand):
            bi = cand.index[0]
            g.at[gi, "m"], b.at[bi, "m"] = bi, gi
            if round(b.at[bi, "amount"] - gr["amount"], 2) != 0:
                disc.append(
                    (gr.to_dict(), b.loc[bi].to_dict(), "Check cleared for a different amount")
                )
    # pass 2: amount + date window
    for gi, gr in g[g["m"] < 0].sort_values("date").iterrows():
        cand = b[
            (b["m"] < 0)
            & (b["amount"].round(2) == round(gr["amount"], 2))
            & (b["date"] >= gr["date"] - pd.Timedelta(days=3))
            & (b["date"] <= gr["date"] + pd.Timedelta(days=20))
        ]
        if gr["num"].isdigit():
            cand = cand[cand["check_no"] == ""]
        if len(cand):
            bi = (cand["date"] - gr["date"]).abs().idxmin()
            g.at[gi, "m"], b.at[bi, "m"] = bi, gi
    # pass 3: likely errors (transposition / slide) between leftovers on close dates
    for gi, gr in g[g["m"] < 0].iterrows():
        cand = b[
            (b["m"] < 0)
            & ((b["date"] - gr["date"]).abs() <= pd.Timedelta(days=3))
            & (b["amount"] * gr["amount"] > 0)
        ]
        for bi, br in cand.iterrows():
            diff = round(abs(br["amount"] - gr["amount"]), 2)
            if diff > 0 and round(diff * 100) % 9 == 0 and diff < 0.5 * abs(gr["amount"]):
                g.at[gi, "m"], b.at[bi, "m"] = bi, gi
                disc.append(
                    (
                        gr.to_dict(),
                        br.to_dict(),
                        "Amount differs by a multiple of 9 (likely transposition)",
                    )
                )
                break
    open_g = g[g["m"] < 0]
    old = open_g["date"] < pd.Timestamp(cfg.fy_end) - pd.Timedelta(days=stale_days)
    book = stmt.beginning_balance + float(g["amount"].sum())
    return BankRec(
        account=cash_account,
        statement=stmt,
        book_balance=round(book, 2),
        bank_balance=stmt.ending_balance,
        matched=int((g["m"] >= 0).sum()),
        outstanding=open_g[~old],
        stale=open_g[old],
        unrecorded=b[b["m"] < 0],
        discrepancies=disc,
    )


def match_statements(gl: pd.DataFrame, statements: list[BankStatement]) -> dict[str, BankStatement]:
    """Map GL cash account names to statements by the last four digits of the account number."""
    out = {}
    for acct in gl.loc[gl["is_cash"], "account"].unique():
        for s in statements:
            if s.last4 and s.last4 in acct:
                out[acct] = s
    return out


def t10_bank(gl, cfg, statements=None, recs=None, **_):
    out = []
    for acct, rec in (recs or {}).items():
        src = rec.statement.source_file
        for _, r in rec.unrecorded.iterrows():
            out.append(
                _f(
                    "T10",
                    severity="High" if abs(r.amount) >= cfg.trivial else "Medium",
                    title=f"Bank {'withdrawal' if r.amount < 0 else 'deposit'} of {money(abs(r.amount))} not in the books",
                    explanation=(
                        f"The {src} statement shows '{r.description}' for {money(r.amount)} on {r.date:%m/%d/%Y}, "
                        f"but no matching entry exists in {acct}. Unrecorded withdrawals can mean unauthorized transfers. "
                        f"Obtain the bank detail for this item and determine who initiated it."
                    ),
                    amount=abs(r.amount),
                    date=f"{r.date:%Y-%m-%d}",
                    evidence=[
                        dict(
                            kind="Bank",
                            ref=f"{src} p.{r.page} line {r.line_no}",
                            detail=f"{r.date:%m/%d/%Y} {r.description} {r.amount:,.2f}",
                        )
                    ],
                    qualitative=r.amount < 0,
                    facts=dict(account=acct, bank_amount=r.amount, bank_date=f"{r.date:%Y-%m-%d}"),
                )
            )
        for _, r in rec.stale.iterrows():
            age = (pd.Timestamp(cfg.fy_end) - r.date).days
            out.append(
                _f(
                    "T10",
                    severity="Medium",
                    title=f"{'Check #' + r.num if r.num.isdigit() else r.type} to {r['name']} never cleared ({age} days)",
                    explanation=(
                        f"{r.type} #{r.num} to {r['name']} for {money(abs(r.amount))} dated {r.date:%m/%d/%Y} has not cleared "
                        f"the bank in {age} days. Stale items may be lost, voided without being recorded, or fictitious. "
                        f"Contact the payee and inspect the voided check if applicable."
                    ),
                    amount=abs(r.amount),
                    date=f"{r.date:%Y-%m-%d}",
                    trans_nos=[r.trans_no],
                    evidence=gl_evidence(gl, [r.trans_no]),
                    facts=dict(account=acct, age_days=age),
                )
            )
        for gr, br, kind in rec.discrepancies:
            diff = round(br["amount"] - gr["amount"], 2)
            out.append(
                _f(
                    "T10",
                    severity="High" if abs(diff) >= cfg.trivial else "Medium",
                    title=f"Books show {money(abs(gr['amount']))}, bank shows {money(abs(br['amount']))}",
                    explanation=(
                        f"{gr['type']} on {gr['date']:%m/%d/%Y} ({gr['name']}) is recorded at {money(gr['amount'])} "
                        f"but the bank posted {money(br['amount'])} on {br['date']:%m/%d/%Y}, a difference of {money(diff)}. "
                        f"{kind}. Propose a correcting entry and check the deposit slip."
                    ),
                    amount=abs(diff),
                    date=f"{gr['date']:%Y-%m-%d}",
                    trans_nos=[gr["trans_no"]],
                    evidence=gl_evidence(gl, [gr["trans_no"]])
                    + [
                        dict(
                            kind="Bank",
                            ref=f"{src} p.{br['page']} line {br['line_no']}",
                            detail=f"{br['date']:%m/%d/%Y} {br['description']} {br['amount']:,.2f}",
                        )
                    ],
                    facts=dict(account=acct, book=gr["amount"], bank=br["amount"], difference=diff),
                )
            )
    return out


def budget_vs_actual(gl: pd.DataFrame, budget: pd.DataFrame) -> pd.DataFrame:
    exp = (
        gl[gl["account_class"] == "Expenditure"]
        .groupby(["account_code", "fund"], as_index=False)
        .agg(account=("account", "first"), actual=("amount", "sum"))
    )
    bva = exp.merge(budget[["account_code", "budget"]], on="account_code", how="outer")
    bva["actual"] = bva["actual"].fillna(0.0).round(2)
    bva["budget"] = bva["budget"].fillna(0.0)
    bva["variance"] = (bva["budget"] - bva["actual"]).round(2)
    bva["pct_used"] = (bva["actual"] / bva["budget"].where(bva["budget"] != 0)).round(3)
    return bva.sort_values("account_code").reset_index(drop=True)


def t11_budget(gl, cfg, budget=None, tolerance=0.10, **_):
    if budget is None or budget.empty:
        return []
    bva = budget_vs_actual(gl, budget)
    over = bva[
        (bva["actual"] > bva["budget"] * (1 + tolerance))
        & (bva["actual"] - bva["budget"] > cfg.trivial)
    ]
    out = []
    for r in over.itertuples():
        pct = (r.actual / r.budget - 1) if r.budget else 1
        lines = gl[gl["account_code"] == r.account_code]
        jes = lines[lines["type"].str.lower() == "general journal"]
        note = ""
        if len(jes):
            note = f" Note: {len(jes)} manual journal entr{'y' if len(jes) == 1 else 'ies'} also hit this line; review them."
        out.append(
            _f(
                "T11",
                severity="High" if r.actual - r.budget >= cfg.trivial * 4 else "Medium",
                title=f"{r.fund}: {r.account} over budget by {pct:.0%}",
                explanation=(
                    f"{r.account_code} {r.account} spent {money(r.actual)} against an adopted budget of "
                    f"{money(r.budget)} ({money(r.actual - r.budget)} or {pct:.0%} over). Municipalities generally may not "
                    f"spend beyond the adopted budget without a board-approved amendment. Request the amendment "
                    f"minutes; if none, report as a compliance finding.{note}"
                ),
                amount=float(r.actual - r.budget),
                trans_nos=jes["trans_no"].unique().tolist(),
                evidence=[
                    dict(
                        kind="Budget",
                        ref="budget.csv",
                        detail=f"{r.account_code} budget {r.budget:,.2f}",
                    )
                ]
                + gl_evidence(gl, jes["trans_no"].unique().tolist()),
                facts=dict(
                    account_code=r.account_code,
                    budget=r.budget,
                    actual=r.actual,
                    pct_over=round(pct, 3),
                ),
            )
        )
    return out


ALL_TESTS = [
    t01_duplicates,
    t02_sequence,
    t03_split,
    t04_round,
    t05_weekend,
    t06_post_close,
    t07_manual_revenue,
    t08_vendor_employee,
    t09_new_vendor,
    t10_bank,
    t11_budget,
]


@dataclass
class Results:
    findings: list
    recs: dict
    bva: pd.DataFrame | None
    tests_run: list


def run_all(gl, cfg: Config, vendors=None, employees=None, budget=None, statements=None) -> Results:
    statements = statements or []
    recs = {
        acct: reconcile(gl, acct, s, cfg) for acct, s in match_statements(gl, statements).items()
    }
    findings, ran = [], []
    for t in ALL_TESTS:
        tid = t.__name__[:3].upper()
        res = t(
            gl,
            cfg,
            vendors=vendors,
            employees=employees,
            budget=budget,
            statements=statements,
            recs=recs,
        )
        ran.append(tid)
        findings.extend(res)
    sev = {"High": 0, "Medium": 1, "Low": 2}
    findings.sort(key=lambda f: (f.test_id, sev[f.severity], f.date))
    counters = {}
    for f in findings:
        counters[f.test_id] = counters.get(f.test_id, 0) + 1
        f.ref = f"B-{f.test_id[1:]}.{counters[f.test_id]}"
    bva = budget_vs_actual(gl, budget) if budget is not None and not budget.empty else None
    return Results(findings=findings, recs=recs, bva=bva, tests_run=ran)


def benford(gl: pd.DataFrame) -> pd.DataFrame:
    """First-digit distribution of payment amounts vs Benford's expectation (informational)."""
    import math

    p = payments(gl)
    d = p["pay_amount"][p["pay_amount"] >= 10].astype(str).str.lstrip("0.").str[0].astype(int)
    obs = d.value_counts(normalize=True).reindex(range(1, 10), fill_value=0)
    exp = pd.Series({k: math.log10(1 + 1 / k) for k in range(1, 10)})
    return pd.DataFrame(
        {
            "digit": range(1, 10),
            "observed": obs.values,
            "expected": exp.values,
            "count": d.value_counts().reindex(range(1, 10), fill_value=0).values,
        }
    )
