"""Compare findings with a synthetic dataset's answer key (demo + tests)."""

from __future__ import annotations

import json
from pathlib import Path


def _hit(anomaly: dict, f) -> bool:
    if f.test_id != anomaly["expected_test"]:
        return False
    want = {str(t) for t in anomaly.get("trans_nos", [])}
    if want and want & {str(t) for t in f.trans_nos}:
        return True
    facts = f.facts
    if "check_no" in anomaly and anomaly["check_no"] in facts.get("missing", []):
        return True
    if (
        "bank_amount" in anomaly
        and abs(facts.get("bank_amount", 0) - anomaly["bank_amount"]) < 0.005
    ):
        return True
    if "account_code" in anomaly and facts.get("account_code") == anomaly["account_code"]:
        return True
    if "vendor" in anomaly and facts.get("vendor") == anomaly["vendor"] and not want:
        return True
    return False


def score(findings, answer_key: dict) -> dict:
    rows = []
    matched_findings = set()
    for a in answer_key["anomalies"]:
        hits = [f.ref for f in findings if _hit(a, f)]
        matched_findings.update(hits)
        rows.append(
            dict(
                id=a["id"],
                title=a["title"],
                expected_test=a["expected_test"],
                found=bool(hits),
                refs=hits,
            )
        )
    # findings that explain the same planted issue through another test are not false positives
    related = set()
    for a in answer_key["anomalies"]:
        want = {str(t) for t in a.get("trans_nos", [])}
        for f in findings:
            if want & {str(t) for t in f.trans_nos}:
                related.add(f.ref)
    other = [f.ref for f in findings if f.ref not in matched_findings and f.ref not in related]
    return dict(rows=rows, found=sum(r["found"] for r in rows), total=len(rows), unexpected=other)


def load_key(path) -> dict | None:
    p = Path(path)
    return json.loads(p.read_text()) if p.exists() else None
