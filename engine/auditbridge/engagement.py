"""Load a town's files, run every test, and keep the results together."""

from __future__ import annotations

import glob
import re
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

import pandas as pd

from .audit_tests import Config, Results, run_all
from .ingest import (
    IngestReport,
    load_bank_statement,
    load_budget,
    load_general_ledger,
    load_table,
    transactions_view,
)
from .snapshot import build_snapshot

DEMO = Path(__file__).resolve().parents[1] / "sample_data"


@dataclass
class Engagement:
    id: str
    state: str
    cfg: Config
    gl: pd.DataFrame
    rep: IngestReport
    res: Results
    tv: pd.DataFrame

    def snapshot(self) -> dict:
        return build_snapshot(self.gl, self.rep, self.cfg, self.res, self.id, self.state)


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "client"


def run(
    ledger,
    statements: list,
    *,
    client: str,
    state: str,
    fy_end: date,
    vendors=None,
    employees=None,
    budget=None,
    engagement_id: str | None = None,
) -> Engagement:
    """Each file argument is a path, or a (file object, filename) pair from an upload."""

    def unpack(x):
        return (x, None) if isinstance(x, (str, Path)) else x

    gl, rep = load_general_ledger(*unpack(ledger))
    stmts = [load_bank_statement(*unpack(s)) for s in statements]
    # Fiscal years run twelve months to the chosen year end, as Mississippi towns' do.
    fy_start = date(fy_end.year - 1, fy_end.month, fy_end.day) + timedelta(days=1)
    cfg = Config(client=client, fy_start=fy_start, fy_end=fy_end)
    res = run_all(
        gl,
        cfg,
        vendors=load_table(*unpack(vendors)) if vendors else None,
        employees=load_table(*unpack(employees)) if employees else None,
        budget=load_budget(*unpack(budget)) if budget else None,
        statements=stmts,
    )
    return Engagement(
        id=engagement_id or f"{slug(client)}-fy{fy_end.year}",
        state=state,
        cfg=cfg,
        gl=gl,
        rep=rep,
        res=res,
        tv=transactions_view(gl),
    )


def demo() -> Engagement:
    return run(
        DEMO / "general_ledger.csv",
        sorted(glob.glob(str(DEMO / "bank_*.pdf"))),
        client="Town of Magnolia Springs",
        state="Mississippi",
        fy_end=date(2026, 9, 30),
        vendors=DEMO / "vendors.csv",
        employees=DEMO / "employees.csv",
        budget=DEMO / "budget.csv",
        engagement_id="magnolia",
    )
