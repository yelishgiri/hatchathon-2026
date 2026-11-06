"""'Ask the ledger': plain-language questions -> validated filter spec -> pandas.

The spec is always shown to the user next to the results, so the auditor can see
exactly what was run (no black box). Claude produces the spec when an API key is
set; otherwise a rule-based parser handles the common question shapes.
"""

from __future__ import annotations

import re

import pandas as pd

from . import llm

FIELDS = {
    "date": "transaction date",
    "type": "Check, Deposit, General Journal...",
    "num": "check / reference number",
    "name": "payee or payer",
    "memo": "memo text",
    "amount": "transaction amount (positive)",
    "accounts": "account codes touched, comma separated",
    "fund": "fund name(s)",
    "user": "who entered it",
    "entered_at": "when it was keyed in",
    "weekday": "day name of the date",
}
OPS = {"=", "!=", ">", ">=", "<", "<=", "contains", "in", "between", "weekday_in"}
MONTHS = {
    m: i
    for i, m in enumerate(
        [
            "january",
            "february",
            "march",
            "april",
            "may",
            "june",
            "july",
            "august",
            "september",
            "october",
            "november",
            "december",
        ],
        start=1,
    )
}


def _num(s: str) -> float:
    s = s.lower().replace("$", "").replace(",", "").strip()
    mult = 1000 if s.endswith("k") else 1
    return float(s.rstrip("k")) * mult


def rule_based_spec(q: str, names: list[str], fy_start, fy_end) -> dict:
    ql = q.lower()
    f, notes = [], []
    if m := re.search(r"(?:over|above|more than|greater than|exceeding|>)\s*\$?([\d,\.]+k?)", ql):
        f.append({"field": "amount", "op": ">", "value": _num(m.group(1))})
        notes.append(f"amount > {m.group(1)}")
    if m := re.search(r"(?:under|below|less than|<)\s*\$?([\d,\.]+k?)", ql):
        f.append({"field": "amount", "op": "<", "value": _num(m.group(1))})
        notes.append(f"amount < {m.group(1)}")
    if m := re.search(r"between\s*\$?([\d,\.]+k?)\s*and\s*\$?([\d,\.]+k?)", ql):
        f.append(
            {"field": "amount", "op": "between", "value": [_num(m.group(1)), _num(m.group(2))]}
        )
    if "weekend" in ql or "saturday" in ql or "sunday" in ql:
        days = [d for d in ("Saturday", "Sunday") if d.lower() in ql] or ["Saturday", "Sunday"]
        f.append({"field": "weekday", "op": "weekday_in", "value": days})
        notes.append("on weekends")
    if re.search(r"journal|manual|\bje\b", ql):
        f.append({"field": "type", "op": "=", "value": "General Journal"})
        notes.append("journal entries")
    elif re.search(r"\bchecks?\b|payments?|paid|spent", ql):
        f.append({"field": "type", "op": "=", "value": "Check"})
        notes.append("payments")
    elif re.search(r"deposits?|receipts?|revenue", ql):
        f.append({"field": "type", "op": "=", "value": "Deposit"})
        notes.append("deposits")
    for fund in ("general", "street", "water"):
        if fund in ql:
            f.append({"field": "fund", "op": "contains", "value": fund.title()})
            notes.append(f"{fund} fund")
    for n in names:
        tokens = [
            t
            for t in re.findall(r"[a-z]+", n.lower())
            if len(t) > 3 and t not in ("services", "supply", "group")
        ]
        if n.lower() in ql or (tokens and tokens[0] in ql):
            f.append({"field": "name", "op": "contains", "value": n})
            notes.append(f"payee {n}")
            break
    for mname, mi in MONTHS.items():
        if re.search(rf"\b{mname}\b|\b{mname[:3]}\b", ql):
            y = fy_start.year if mi >= fy_start.month else fy_end.year
            start = pd.Timestamp(y, mi, 1)
            f.append(
                {
                    "field": "date",
                    "op": "between",
                    "value": [str(start.date()), str((start + pd.offsets.MonthEnd(0)).date())],
                }
            )
            notes.append(f"in {mname.title()} {y}")
            break
    if m := re.search(r"last (\d+) days", ql):
        end = pd.Timestamp(fy_end)
        f.append(
            {
                "field": "date",
                "op": ">=",
                "value": str((end - pd.Timedelta(days=int(m.group(1)))).date()),
            }
        )
        notes.append(f"in the last {m.group(1)} days of the year")
    if m := re.search(r"(?:by|entered by|user)\s+'?([a-z]+)'?", ql):
        if m.group(1) not in ("vendor", "fund", "the", "amount"):
            f.append({"field": "user", "op": "=", "value": m.group(1)})
    desc = "largest" in ql or "top" in ql or "biggest" in ql
    lim = int(m.group(1)) if (m := re.search(r"top (\d+)", ql)) else 200
    return {
        "filters": f,
        "sort": {"field": "amount" if desc else "date", "desc": desc},
        "limit": lim,
        "explanation": "Transactions: "
        + (", ".join(notes) if notes else "all (no filters recognized)"),
    }


def validate(spec: dict) -> dict:
    clean = []
    for flt in spec.get("filters", []):
        if flt.get("field") in FIELDS and flt.get("op") in OPS:
            clean.append(flt)
    sort = spec.get("sort") or {}
    if sort.get("field") not in FIELDS:
        sort = {"field": "date", "desc": False}
    lim = spec.get("limit") or 200
    return {
        "filters": clean,
        "sort": sort,
        "limit": max(1, min(int(lim), 1000)),
        "explanation": spec.get("explanation", ""),
    }


def execute(tv: pd.DataFrame, spec: dict) -> pd.DataFrame:
    df = tv
    for flt in spec["filters"]:
        col, op, v = df[flt["field"]], flt["op"], flt["value"]
        if flt["field"] in ("date", "entered_at"):
            v = [pd.Timestamp(x) for x in v] if isinstance(v, list) else pd.Timestamp(v)
        if op == "=":
            mask = (
                col.astype(str).str.lower() == str(v).lower()
                if col.dtype == object or isinstance(v, str)
                else col == v
            )
        elif op == "!=":
            mask = col.astype(str).str.lower() != str(v).lower()
        elif op == ">":
            mask = col > v
        elif op == ">=":
            mask = col >= v
        elif op == "<":
            mask = col < v
        elif op == "<=":
            mask = col <= v
        elif op == "contains":
            mask = col.astype(str).str.contains(str(v), case=False, regex=False)
        elif op in ("in", "weekday_in"):
            vals = [str(x).lower() for x in (v if isinstance(v, list) else [v])]
            mask = col.astype(str).str.lower().isin(vals)
        elif op == "between":
            mask = (col >= v[0]) & (col <= v[1])
        else:
            continue
        df = df[mask]
    s = spec["sort"]
    df = df.sort_values(s["field"], ascending=not s.get("desc", False))
    return df.head(spec["limit"])


def ask(
    question: str, tv: pd.DataFrame, fy_start, fy_end, use_llm: bool = True
) -> tuple[dict, pd.DataFrame, str]:
    names = sorted(n for n in tv["name"].unique() if n)
    spec, engine = None, "rules"
    if use_llm and llm.available():
        spec = llm.question_to_spec(question, FIELDS, names)
        engine = "claude" if spec else "rules"
    if spec is None:
        spec = rule_based_spec(question, names, fy_start, fy_end)
    spec = validate(spec)
    return spec, execute(tv, spec), engine
