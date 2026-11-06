"""AuditBridge API: a thin HTTP layer over the deterministic engine for the Next.js UI.

Run from engine/:  .venv/bin/uvicorn api.server:app --port 8000
The web app proxies /api/* here (see next.config.ts). Numbers are never computed by AI:
/api/ask turns a question into a visible filter spec and runs it with pandas.
"""

from __future__ import annotations

import glob
import json
from datetime import date
from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from auditbridge import llm
from auditbridge.audit_tests import Config, run_all
from auditbridge.ingest import (
    load_bank_statement,
    load_budget,
    load_general_ledger,
    load_table,
    transactions_view,
)
from auditbridge.query import ask
from auditbridge.workpaper import build_workpaper

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / "sample_data"
app = FastAPI(title="AuditBridge API", version="1.0")

STATUSES = {"Open", "Cleared", "Proposed adjustment", "Report as finding", "Passed"}


@lru_cache(maxsize=1)
def engagement():
    """Load and test the demo town once; every request reuses the same results."""
    gl, _ = load_general_ledger(DEMO / "general_ledger.csv")
    stmts = [load_bank_statement(f) for f in sorted(glob.glob(str(DEMO / "bank_*.pdf")))]
    cfg = Config(client="Town of Magnolia Springs")
    res = run_all(
        gl,
        cfg,
        vendors=load_table(DEMO / "vendors.csv"),
        employees=load_table(DEMO / "employees.csv"),
        budget=load_budget(DEMO / "budget.csv"),
        statements=stmts,
    )
    return cfg, res, transactions_view(gl)


class AskIn(BaseModel):
    question: str = Field(min_length=1, max_length=500)


class Disposition(BaseModel):
    status: str = "Open"
    note: str = ""


class WorkpaperIn(BaseModel):
    dispositions: dict[str, Disposition] = {}
    prepared_by: str = Field("", max_length=80)
    reviewed_by: str = Field("", max_length=80)


@app.get("/api/health")
def health():
    cfg, res, tv = engagement()
    return {
        "ok": True,
        "client": cfg.client,
        "findings": len(res.findings),
        "transactions": len(tv),
        "ai": llm.available(),
    }


@app.post("/api/ask")
def ask_ledger(body: AskIn):
    cfg, _, tv = engagement()
    spec, rows, engine = ask(body.question, tv, cfg.fy_start, cfg.fy_end, use_llm=llm.available())
    out = rows[
        ["date", "type", "num", "name", "memo", "amount", "fund", "user", "source_rows"]
    ].copy()
    out["date"] = out["date"].dt.strftime("%Y-%m-%d")
    return {
        "question": body.question,
        "engine": engine,
        "explanation": spec.get("explanation") or "",
        "spec": json.loads(json.dumps(spec, default=str)),
        "count": int(len(out)),
        "total": round(float(out["amount"].sum()), 2),
        "rows": json.loads(out.to_json(orient="records")),
    }


@app.post("/api/workpaper")
def workpaper(body: WorkpaperIn):
    cfg, res, _ = engagement()
    known = {f.ref for f in res.findings}
    disp = {}
    for ref, d in body.dispositions.items():
        if ref not in known or d.status not in STATUSES:
            raise HTTPException(422, f"Unknown exception {ref!r} or status {d.status!r}")
        disp[ref] = {"status": d.status, "note": d.note[:2000]}
    data = build_workpaper(cfg, res, disp, body.prepared_by.strip(), body.reviewed_by.strip())
    name = f"{cfg.client.replace(' ', '_')}_FY{cfg.fy_end:%Y}_workpaper_{date.today():%Y%m%d}.xlsx"
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )
