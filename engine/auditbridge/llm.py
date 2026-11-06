"""Optional Claude layer.

Rules this module enforces:
  * The model never computes numbers. It only rewords findings whose facts were
    computed by audit_tests.py, or translates a question into a filter spec that
    query.py validates and executes deterministically.
  * Everything works without an API key: callers fall back to templates / the
    rule-based parser.

Set ANTHROPIC_API_KEY to enable. Override the model with AUDITBRIDGE_MODEL.
"""

from __future__ import annotations

import json
import os
import re

DEFAULT_MODEL = os.environ.get("AUDITBRIDGE_MODEL", "claude-sonnet-5-5")


def available() -> bool:
    return bool(os.environ.get("ANTHROPIC_API_KEY"))


def _client():
    import anthropic

    return anthropic.Anthropic()


def _text(resp) -> str:
    return "".join(b.text for b in resp.content if getattr(b, "type", "") == "text").strip()


def plain_english(finding, audience: str = "auditor") -> str:
    """Rewrite a finding for an auditor or for a town clerk. Falls back to the template text."""
    if not available():
        return finding.explanation
    who = (
        "an experienced CPA reviewing a small-town audit file"
        if audience == "auditor"
        else "a part-time town clerk with no accounting training"
    )
    prompt = (
        f"Rewrite this audit exception for {who}. 3-4 sentences: what was found, why it matters, "
        f"what to do next. Use ONLY the facts below. Do not add, change or calculate any numbers, dates or names. "
        f"Do not conclude that fraud occurred; say what needs to be verified.\n\n"
        f"Test: {finding.test_name} (assertion: {finding.assertion})\n"
        f"Finding: {finding.title}\nDetail: {finding.explanation}\nFacts: {json.dumps(finding.facts, default=str)}"
    )
    try:
        resp = _client().messages.create(
            model=DEFAULT_MODEL, max_tokens=400, messages=[{"role": "user", "content": prompt}]
        )
        return _text(resp) or finding.explanation
    except Exception as e:  # network, auth, model errors: never break the app
        return finding.explanation + f"\n\n_(AI rewrite unavailable: {type(e).__name__})_"


def question_to_spec(question: str, fields: dict, names: list[str]) -> dict | None:
    """Translate a plain-language question into a JSON filter spec (see query.py)."""
    if not available():
        return None
    schema = {
        "filters": [
            {
                "field": "<one of fields>",
                "op": "= != > >= < <= contains in between weekday_in",
                "value": "<scalar or list>",
            }
        ],
        "sort": {"field": "<field>", "desc": True},
        "limit": 100,
        "explanation": "<one sentence restating the question as the filter>",
    }
    prompt = (
        "You translate an auditor's question about a general ledger into a JSON filter spec. "
        "Return ONLY JSON, no prose.\n"
        f"Fields (one row per transaction): {json.dumps(fields)}\n"
        f"Known payee names: {json.dumps(names[:80])}\n"
        f"Spec format: {json.dumps(schema)}\n"
        "Dates are ISO strings (YYYY-MM-DD). 'amount' is positive. For weekday filters use op weekday_in with "
        "day names. Use 'contains' for partial text.\n\n"
        f"Question: {question}"
    )
    try:
        resp = _client().messages.create(
            model=DEFAULT_MODEL, max_tokens=600, messages=[{"role": "user", "content": prompt}]
        )
        txt = _text(resp)
        m = re.search(r"\{.*\}", txt, re.S)
        return json.loads(m.group(0)) if m else None
    except Exception:
        return None
