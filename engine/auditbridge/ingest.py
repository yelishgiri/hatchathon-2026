"""Ingest legacy accounting exports into one canonical schema.

The canonical general-ledger table (one row per posting line) loosely follows the
AICPA Audit Data Standard for GL detail:

    trans_no, line_id, type, date, num, name, memo, account_code, account,
    fund, debit, credit, amount (= debit - credit), entered_at, user,
    source_file, source_row

Two input shapes are supported:
  * QuickBooks Desktop "General Ledger" report exports (account section headers,
    'Total ...' rows, comma-formatted amounts). Detected automatically.
  * Any flat CSV/XLSX with one posting per row plus a column mapping.
"""

from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass, field
from pathlib import Path

import pandas as pd

CANONICAL = [
    "trans_no",
    "type",
    "date",
    "num",
    "name",
    "memo",
    "account_code",
    "account",
    "debit",
    "credit",
    "entered_at",
    "user",
]

# Header aliases for auto-mapping flat files from QuickBooks, Xero, Excel, etc.
ALIASES = {
    "trans_no": [
        "trans #",
        "trans no",
        "transaction id",
        "txn id",
        "journal no",
        "je no",
        "entry no",
    ],
    "type": ["type", "transaction type", "source", "txn type"],
    "date": ["date", "transaction date", "posting date", "gl date", "effective date"],
    "num": ["num", "number", "check no", "check #", "reference", "ref", "doc no"],
    "name": ["name", "vendor", "payee", "customer", "contact", "description"],
    "memo": ["memo", "memo/description", "line description", "narration", "details", "description"],
    "account": ["account", "account name", "gl account", "account description"],
    "account_code": ["account code", "account no", "account number", "gl code"],
    "debit": ["debit", "debits", "dr", "debit amount"],
    "credit": ["credit", "credits", "cr", "credit amount"],
    "entered_at": [
        "entered/last modified",
        "entered",
        "created",
        "entry date",
        "date entered",
        "created at",
    ],
    "user": ["last modified by", "user", "entered by", "created by", "posted by"],
}

FUND_NAMES = {"10": "General Fund", "20": "Street Fund", "40": "Water & Sewer Fund"}


def to_money(v) -> float:
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return 0.0
    s = str(v).strip().replace("$", "").replace(",", "")
    if s in ("", "-", "nan", "None"):
        return 0.0
    neg = s.startswith("(") and s.endswith(")")
    s = s.strip("()")
    try:
        x = float(s)
    except ValueError:
        return 0.0
    return -x if neg else x


def split_account(label: str) -> tuple[str, str]:
    """'10-5200 · Utilities' -> ('10-5200', 'Utilities')."""
    label = str(label).strip()
    m = re.match(r"^([0-9][0-9.\-]*)\s*(?:·|-|:|\s)\s*(.+)$", label)
    if m:
        return m.group(1).strip(), m.group(2).strip()
    return "", label


def fund_of(code: str) -> str:
    prefix = code.split("-")[0] if "-" in code else ""
    return FUND_NAMES.get(prefix, f"Fund {prefix}" if prefix else "Unassigned")


def account_class(code: str) -> str:
    """Classify by the first digit of the natural account (after the fund prefix)."""
    natural = code.split("-")[-1] if code else ""
    return {
        "1": "Asset",
        "2": "Liability",
        "3": "Equity/Fund Balance",
        "4": "Revenue",
        "5": "Expenditure",
        "6": "Expenditure",
        "7": "Expenditure",
    }.get(natural[:1], "Other")


@dataclass
class IngestReport:
    detected_format: str
    rows_in: int = 0
    rows_out: int = 0
    skipped_header_rows: int = 0
    skipped_total_rows: int = 0
    unbalanced_transactions: list = field(default_factory=list)
    notes: list = field(default_factory=list)


def _read_raw(src, filename: str | None = None) -> pd.DataFrame:
    name = (filename or getattr(src, "name", "") or str(src)).lower()
    if name.endswith((".xlsx", ".xls")):
        return pd.read_excel(src, header=None, dtype=str)
    if hasattr(src, "read"):
        data = src.read()
        if isinstance(data, bytes):
            data = data.decode("utf-8-sig", errors="replace")
    else:
        data = Path(src).read_text(encoding="utf-8-sig", errors="replace")
    # Legacy report exports are ragged (title rows have 1 cell, data rows have 13), so
    # read with the csv module and pad instead of trusting pandas' tokenizer.
    rows = list(csv.reader(io.StringIO(data)))
    width = max((len(r) for r in rows), default=0)
    return pd.DataFrame([r + [""] * (width - len(r)) for r in rows], dtype=str)


def _find_header_row(raw: pd.DataFrame) -> int:
    for i in range(min(len(raw), 30)):
        cells = [str(c).strip().lower() for c in raw.iloc[i].tolist()]
        if "date" in cells and ("debit" in cells or "amount" in cells):
            return i
    return 0


def load_general_ledger(
    src, filename: str | None = None, mapping: dict | None = None
) -> tuple[pd.DataFrame, IngestReport]:
    raw = _read_raw(src, filename).fillna("")
    hdr = _find_header_row(raw)
    headers = [str(c).strip() for c in raw.iloc[hdr].tolist()]
    body = raw.iloc[hdr + 1 :].reset_index(drop=True)
    body.columns = [h if h else f"_col{i}" for i, h in enumerate(headers)]
    src_name = filename or Path(str(getattr(src, "name", src))).name

    is_qb = headers[0] == "" and "Split" in headers and "Account" not in headers
    if is_qb:
        df, rep = _parse_qb_gl(body, hdr, src_name)
    else:
        df, rep = _parse_flat(body, hdr, src_name, mapping)
    df = _finish(df)
    rep.rows_out = len(df)
    bal = df.groupby("trans_no")["amount"].sum().round(2)
    rep.unbalanced_transactions = bal[bal.abs() > 0.005].index.tolist()
    if rep.unbalanced_transactions:
        rep.notes.append(
            f"{len(rep.unbalanced_transactions)} transactions do not balance (debits ≠ credits) "
            "- the export may be filtered to some accounts."
        )
    return df, rep


def _parse_qb_gl(body: pd.DataFrame, hdr: int, src_name: str):
    rep = IngestReport(
        detected_format="QuickBooks Desktop - General Ledger report", rows_in=len(body)
    )
    first = body.columns[0]
    current = None
    rows = []
    for i, r in body.iterrows():
        label = str(r[first]).strip()
        rest = [str(r[c]).strip() for c in body.columns[1:]]
        if label and not any(rest):
            if label.upper() == "TOTAL":
                rep.skipped_total_rows += 1
            else:
                current = label
                rep.skipped_header_rows += 1
            continue
        if label.lower().startswith("total") or label.upper() == "TOTAL":
            rep.skipped_total_rows += 1
            continue
        if not str(r.get("Date", "")).strip():
            continue
        code, name = split_account(current or "")
        rows.append(
            dict(
                trans_no=str(r.get("Trans #", "")).strip(),
                type=r.get("Type", ""),
                date=r.get("Date", ""),
                num=str(r.get("Num", "")).strip(),
                name=r.get("Name", ""),
                memo=r.get("Memo", ""),
                account_code=code,
                account=name,
                debit=to_money(r.get("Debit")),
                credit=to_money(r.get("Credit")),
                entered_at=r.get("Entered/Last Modified", ""),
                user=r.get("Last modified by", ""),
                source_file=src_name,
                source_row=hdr + 2 + i,  # 1-based spreadsheet row
            )
        )
    return pd.DataFrame(rows), rep


def auto_mapping(columns) -> dict:
    cols = {str(c).strip().lower(): c for c in columns}
    m, used = {}, set()
    for field_, names in ALIASES.items():
        for n in names:
            if n in cols and cols[n] not in used:
                m[field_] = cols[n]
                used.add(cols[n])
                break
    return m


def _parse_flat(body: pd.DataFrame, hdr: int, src_name: str, mapping: dict | None):
    rep = IngestReport(detected_format="Flat ledger (one posting per row)", rows_in=len(body))
    mapping = mapping or auto_mapping(body.columns)
    rep.notes.append("Column mapping: " + ", ".join(f"{k}←'{v}'" for k, v in mapping.items()))
    out = pd.DataFrame(index=body.index)
    for f in CANONICAL:
        out[f] = body[mapping[f]] if f in mapping else ""
    amt_col = next((c for c in body.columns if str(c).strip().lower() == "amount"), None)
    if "debit" not in mapping and amt_col is not None:
        a = body[amt_col].map(to_money)
        out["debit"], out["credit"] = a.clip(lower=0), (-a).clip(lower=0)
    else:
        out["debit"] = out["debit"].map(to_money)
        out["credit"] = out["credit"].map(to_money)
    if (out["account_code"] == "").all():
        split = out["account"].map(split_account)
        out["account_code"] = split.map(lambda x: x[0])
        out["account"] = split.map(lambda x: x[1])
    if (out["trans_no"] == "").all():
        out["trans_no"] = [str(i + 1) for i in range(len(out))]
        rep.notes.append("No transaction id column - each row treated as its own transaction.")
    out["source_file"] = src_name
    out["source_row"] = [hdr + 2 + i for i in range(len(out))]
    out = out[out["date"].astype(str).str.strip() != ""]
    return out, rep


def _finish(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"], errors="coerce", format="mixed")
    df["entered_at"] = pd.to_datetime(df["entered_at"], errors="coerce", format="mixed")
    df = df[df["date"].notna()]
    for c in ("type", "num", "name", "memo", "account", "account_code", "user", "trans_no"):
        df[c] = df[c].astype(str).str.strip().replace({"nan": ""})
    df["debit"] = df["debit"].astype(float).round(2)
    df["credit"] = df["credit"].astype(float).round(2)
    df["amount"] = (df["debit"] - df["credit"]).round(2)
    df["fund"] = df["account_code"].map(fund_of)
    df["account_class"] = df["account_code"].map(account_class)
    df["is_cash"] = (df["account_class"] == "Asset") & df["account"].str.contains(
        r"\bcash\b|\bbank\b|checking", case=False, regex=True
    )
    df["line_id"] = range(1, len(df) + 1)
    return df.reset_index(drop=True)


def transactions_view(gl: pd.DataFrame) -> pd.DataFrame:
    """One row per transaction (for plain-language queries and display)."""
    g = gl.groupby("trans_no", sort=False)
    tv = pd.DataFrame(
        {
            "trans_no": g["trans_no"].first(),
            "date": g["date"].first(),
            "type": g["type"].first(),
            "num": g["num"].first(),
            "name": g["name"].first(),
            "memo": g["memo"].first(),
            "amount": g["debit"].sum().round(2),
            "accounts": g["account_code"].apply(lambda s: ", ".join(sorted(set(s)))),
            "fund": g["fund"].apply(lambda s: ", ".join(sorted(set(s)))),
            "user": g["user"].first(),
            "entered_at": g["entered_at"].first(),
            "source_rows": g["source_row"].apply(lambda s: ", ".join(str(x) for x in s)),
        }
    ).reset_index(drop=True)
    tv["weekday"] = tv["date"].dt.day_name()
    return tv.sort_values(["date", "trans_no"]).reset_index(drop=True)


# ------------------------------------------------------------------ masters
def load_table(src, filename: str | None = None) -> pd.DataFrame:
    name = (filename or getattr(src, "name", "") or str(src)).lower()
    if name.endswith((".xlsx", ".xls")):
        return pd.read_excel(src, dtype=str).fillna("")
    return pd.read_csv(src, dtype=str, keep_default_na=False)


def load_budget(src, filename: str | None = None) -> pd.DataFrame:
    b = load_table(src, filename)
    cols = {c.lower(): c for c in b.columns}
    acct = cols.get("account") or cols.get("account code") or list(b.columns)[1]
    amt = next((cols[c] for c in cols if "budget" in c), list(b.columns)[-1])
    out = pd.DataFrame({"account_code": b[acct].str.strip(), "budget": b[amt].map(to_money)})
    desc = cols.get("description") or cols.get("account name")
    out["description"] = b[desc] if desc else ""
    return out


# ------------------------------------------------------------- bank statements
LINE_RE = re.compile(r"^(\d{2}/\d{2}/\d{4})\s+(.+?)\s+(-?[\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})$")
ACCT_RE = re.compile(r"Account Number:\s*\**(\d{4})")
BEGIN_RE = re.compile(r"Beginning Balance\s+(-?[\d,]+\.\d{2})")
END_RE = re.compile(r"Ending Balance\s+(-?[\d,]+\.\d{2})")
CHECK_RE = re.compile(r"\bCHECK\s*#?\s*(\d+)", re.I)


@dataclass
class BankStatement:
    last4: str
    source_file: str
    beginning_balance: float
    ending_balance: float
    lines: pd.DataFrame  # date, description, check_no, amount, page, line_no


def load_bank_statement(src, filename: str | None = None) -> BankStatement:
    name = filename or Path(str(getattr(src, "name", src))).name
    if name.lower().endswith(".pdf"):
        return _bank_pdf(src, name)
    df = load_table(src, name)
    cols = {c.lower(): c for c in df.columns}
    amt = cols.get("amount")
    lines = pd.DataFrame(
        {
            "date": pd.to_datetime(df[cols["date"]], errors="coerce", format="mixed"),
            "description": df[cols.get("description", list(df.columns)[1])],
            "amount": df[amt].map(to_money)
            if amt
            else df[cols["deposits"]].map(to_money) - df[cols["withdrawals"]].map(to_money),
        }
    )
    lines["check_no"] = lines["description"].str.extract(CHECK_RE)[0].fillna("")
    lines["page"] = 1
    lines["line_no"] = range(2, len(lines) + 2)
    m = re.search(r"(\d{4})", name)
    return BankStatement(m.group(1) if m else "", name, 0.0, float(lines["amount"].sum()), lines)


def _bank_pdf(src, name: str) -> BankStatement:
    import pdfplumber

    rows, last4, begin, end = [], "", 0.0, None
    with pdfplumber.open(src) as pdf:
        for pno, page in enumerate(pdf.pages, start=1):
            text = page.extract_text() or ""
            for lno, line in enumerate(text.splitlines(), start=1):
                line = line.strip()
                if not last4 and (m := ACCT_RE.search(line)):
                    last4 = m.group(1)
                if m := BEGIN_RE.search(line):
                    begin = to_money(m.group(1))
                if m := END_RE.search(line):
                    end = to_money(m.group(1))
                if m := LINE_RE.match(line):
                    desc = m.group(2)
                    cm = CHECK_RE.search(desc)
                    rows.append(
                        dict(
                            date=pd.to_datetime(m.group(1), format="%m/%d/%Y"),
                            description=desc,
                            check_no=cm.group(1) if cm else "",
                            amount=to_money(m.group(3)),
                            page=pno,
                            line_no=lno,
                        )
                    )
    lines = pd.DataFrame(
        rows, columns=["date", "description", "check_no", "amount", "page", "line_no"]
    )
    if end is None:
        end = begin + float(lines["amount"].sum())
    return BankStatement(last4, name, begin, round(end, 2), lines)
