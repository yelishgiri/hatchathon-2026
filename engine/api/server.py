"""AuditBridge API: a thin HTTP layer over the deterministic engine for the Next.js UI.

Run from engine/:  .venv/bin/uvicorn api.server:app --port 8000
The web app proxies /api/* here (see next.config.ts). Numbers are never computed by AI:
/api/ask turns a question into a visible filter spec and runs it with pandas, and
/api/explain only rewords facts the tests already found.
"""

from __future__ import annotations

import io
import json
import zipfile
from datetime import date

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field

from auditbridge import engagement, llm
from auditbridge.query import ask
from auditbridge.workpaper import build_workpaper

app = FastAPI(title="AuditBridge API", version="1.1")

STATUSES = {"Open", "Cleared", "Proposed adjustment", "Report as finding", "Passed"}
MAX_UPLOAD = 25 * 1024 * 1024  # a town's year of ledger and statements is a few MB

# One engagement at a time, held in memory. Restarting the engine returns to the demo.
current = engagement.demo()


class AskIn(BaseModel):
    question: str = Field(min_length=1, max_length=500)


class ExplainIn(BaseModel):
    ref: str = Field(max_length=20)
    audience: str = Field("clerk", pattern="^(clerk|auditor)$")


class Disposition(BaseModel):
    status: str = "Open"
    note: str = ""


class WorkpaperIn(BaseModel):
    dispositions: dict[str, Disposition] = {}
    prepared_by: str = Field("", max_length=80)
    reviewed_by: str = Field("", max_length=80)


def _finding(ref: str):
    for f in current.res.findings:
        if f.ref == ref:
            return f
    raise HTTPException(404, f"No exception {ref!r} in this engagement")


async def _file(upload: UploadFile | None, kinds: tuple[str, ...]):
    if upload is None or not upload.filename:
        return None
    if not upload.filename.lower().endswith(kinds):
        raise HTTPException(422, f"{upload.filename}: expected a {' or '.join(kinds)} file")
    if upload.size and upload.size > MAX_UPLOAD:
        raise HTTPException(413, f"{upload.filename} is over 25 MB")
    return (upload.file, upload.filename)


@app.get("/api/health")
def health():
    return {
        "ok": True,
        "id": current.id,
        "client": current.cfg.client,
        "findings": len(current.res.findings),
        "transactions": len(current.tv),
        "ai": llm.available(),
    }


@app.get("/api/engagement")
def get_engagement():
    return Response(json.dumps(current.snapshot(), default=str), media_type="application/json")


@app.post("/api/engagement")
async def upload_engagement(
    client: str = Form(min_length=2, max_length=120),
    state: str = Form("Mississippi", max_length=40),
    fy_end: date = Form(),
    ledger: UploadFile = File(),
    statements: list[UploadFile] = File(default=[]),
    vendors: UploadFile | None = File(None),
    employees: UploadFile | None = File(None),
    budget: UploadFile | None = File(None),
):
    global current
    tables = (".csv", ".xlsx", ".xls")
    try:
        loaded = engagement.run(
            await _file(ledger, tables),
            [s for s in [await _file(u, (".pdf", ".csv")) for u in statements] if s],
            client=client.strip(),
            state=state.strip(),
            fy_end=fy_end,
            vendors=await _file(vendors, tables),
            employees=await _file(employees, tables),
            budget=await _file(budget, tables),
        )
    except HTTPException:
        raise
    except Exception as e:  # unreadable files: tell the user which step failed
        raise HTTPException(422, f"Couldn't read the files: {e}") from e
    current = loaded
    return {
        "id": current.id,
        "client": current.cfg.client,
        "findings": len(current.res.findings),
        "transactions": len(current.tv),
        "accounts_reconciled": len(current.res.recs),
    }


@app.get("/api/sample-files")
def sample_files():
    # The answer key lists the planted issues, so it stays out of the files a tester uploads.
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(engagement.DEMO.iterdir()):
            if f.suffix in (".csv", ".pdf"):
                z.write(f, f"magnolia-springs/{f.name}")
    return Response(
        buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="magnolia-springs-files.zip"'},
    )


@app.delete("/api/engagement")
def reset_engagement():
    global current
    current = engagement.demo()
    return {"id": current.id, "client": current.cfg.client}


@app.post("/api/ask")
def ask_ledger(body: AskIn):
    cfg, tv = current.cfg, current.tv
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


@app.post("/api/explain")
def explain(body: ExplainIn):
    f = _finding(body.ref)
    if not llm.available():  # a normal state, not an error: the panel says how to turn it on
        return {
            "ref": f.ref,
            "audience": body.audience,
            "ai": False,
            "detail": "Set ANTHROPIC_API_KEY on the engine to turn on plain-English rewrites.",
        }
    text = llm.plain_english(f, body.audience)
    # plain_english falls back to the template when Claude declines or can't be reached.
    return {"ref": f.ref, "audience": body.audience, "text": text, "ai": text != f.explanation}


@app.post("/api/workpaper")
def workpaper(body: WorkpaperIn):
    cfg, res = current.cfg, current.res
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
