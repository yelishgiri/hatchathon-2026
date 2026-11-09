import glob
import io
from pathlib import Path

import pytest

from auditbridge.audit_tests import Config, run_all, t01_duplicates, t02_sequence
from auditbridge.ingest import (
    load_bank_statement,
    load_budget,
    load_general_ledger,
    load_table,
    transactions_view,
)
from auditbridge.query import ask
from auditbridge.scorecard import load_key, score
from auditbridge.workpaper import build_workpaper

DATA = Path(__file__).resolve().parent.parent / "sample_data"


@pytest.fixture(scope="module")
def demo():
    gl, rep = load_general_ledger(DATA / "general_ledger.csv")
    stmts = [load_bank_statement(f) for f in sorted(glob.glob(str(DATA / "bank_*.pdf")))]
    cfg = Config(client="Town of Magnolia Springs")
    res = run_all(
        gl,
        cfg,
        load_table(DATA / "vendors.csv"),
        load_table(DATA / "employees.csv"),
        load_budget(DATA / "budget.csv"),
        stmts,
    )
    return gl, rep, cfg, res


def test_qb_export_parsed_and_balanced(demo):
    gl, rep, *_ = demo
    assert "QuickBooks" in rep.detected_format
    assert rep.unbalanced_transactions == []
    assert gl["amount"].sum() == pytest.approx(0, abs=0.01)
    assert set(gl["fund"]) == {"General Fund", "Street Fund", "Water & Sewer Fund"}


def test_every_planted_issue_found_with_no_false_positives(demo):
    *_, res = demo
    sc = score(res.findings, load_key(DATA / "answer_key.json"))
    missed = [r for r in sc["rows"] if not r["found"]]
    assert not missed, missed
    assert sc["unexpected"] == []


def test_bank_recs_fully_explained(demo):
    *_, res = demo
    assert len(res.recs) == 3
    for rec in res.recs.values():
        assert rec.unexplained == pytest.approx(0, abs=0.005)


def test_workpaper_exports(demo):
    _, _, cfg, res = demo
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(build_workpaper(cfg, res)))
    assert wb.sheetnames[:3] == ["A Index", "B Exceptions", "C Bank Recs"]


def test_flat_csv_with_amount_column():
    csv = (
        "Date,Account,Vendor,Description,Amount,Check No\n"
        "01/05/2026,1010 Cash,Acme,Inv 55,-500.00,101\n"
        "01/09/2026,1010 Cash,Acme,Invoice #55,-500.00,103\n"
    )
    gl, rep = load_general_ledger(io.StringIO(csv), "flat.csv")
    assert rep.detected_format.startswith("Flat")
    assert len(gl) == 2 and gl["amount"].sum() == -1000
    gl["type"] = "Check"
    gl["is_cash"] = True
    assert t01_duplicates(gl, Config())  # same invoice, 4 days apart
    gaps = t02_sequence(gl, Config())
    assert gaps and gaps[0].facts["missing"] == ["102"]


def test_rule_based_questions(demo):
    gl, _, cfg, _ = demo
    tv = transactions_view(gl)
    spec, res, engine = ask(
        "journal entries on weekends", tv, cfg.fy_start, cfg.fy_end, use_llm=False
    )
    assert engine == "rules" and len(res) == 1 and res.iloc[0]["amount"] == 25000
    spec, res, _ = ask("payments to Riverbend", tv, cfg.fy_start, cfg.fy_end, use_llm=False)
    assert len(res) == 3


def test_uploaded_files_match_the_demo():
    # The same files the upload page sends, as (file object, filename) pairs.
    def up(name):
        return (open(DATA / name, "rb"), name)

    from datetime import date

    from auditbridge import engagement

    e = engagement.run(
        up("general_ledger.csv"),
        [up(f.name) for f in sorted(DATA.glob("bank_*.pdf"))],
        client="Town of Pine Hill",
        state="Mississippi",
        fy_end=date(2026, 9, 30),
        vendors=up("vendors.csv"),
        employees=up("employees.csv"),
        budget=up("budget.csv"),
    )
    assert e.id == "town-of-pine-hill-fy2026"
    assert len(e.tv) == 481
    assert len(e.res.findings) == 16
    assert len(e.res.recs) == 3


def test_tests_without_their_file_are_not_run():
    gl, _ = load_general_ledger(DATA / "general_ledger.csv")
    res = run_all(gl, Config(client="Town of Magnolia Springs"))
    assert set(res.tests_run) == {f"T{i:02d}" for i in range(1, 8)}
    assert all(f.test_id in res.tests_run for f in res.findings)


def test_clerk_explanation_drops_markdown(demo, monkeypatch):
    from auditbridge import llm

    *_, res = demo
    monkeypatch.setattr(llm, "available", lambda: True)
    monkeypatch.setattr(llm, "_ask", lambda prompt: "**What we found:** a vendor. ## Next")
    assert llm.plain_english(res.findings[0], "clerk") == "What we found: a vendor.  Next"
