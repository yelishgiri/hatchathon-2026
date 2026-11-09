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


def _ask(prompt: str) -> str | None:
    """One short rewrite or translation. None when Claude declines or can't be reached.

    Thinking is always on and counts toward max_tokens, so the ceiling is generous even
    though the answers are a few sentences; low effort keeps these quick and cheap.
    """
    import anthropic

    try:
        resp = _client().beta.messages.create(
            model=DEFAULT_MODEL,
            max_tokens=16000,
            output_config={"effort": "low"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            messages=[{"role": "user", "content": prompt}],
        )
    except anthropic.APIError:  # auth, rate limit, network: callers fall back to templates
        return None
    if resp.stop_reason == "refusal":
        return None
    text = "".join(b.text for b in resp.content if b.type == "text").strip()
    return text or None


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
        f"Do not conclude that fraud occurred; say what needs to be verified. "
        f"Write plain sentences with no Markdown, headings, bold or bullet points.\n\n"
        f"Test: {finding.test_name} (assertion: {finding.assertion})\n"
        f"Finding: {finding.title}\nDetail: {finding.explanation}\nFacts: {json.dumps(finding.facts, default=str)}"
    )
    text = _ask(prompt)
    # The panel shows plain text, so stray Markdown would appear as literal asterisks.
    return re.sub(r"[*#`]+", "", text).strip() if text else finding.explanation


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
    txt = _ask(prompt)
    m = re.search(r"\{.*\}", txt or "", re.S)
    try:
        return json.loads(m.group(0)) if m else None
    except json.JSONDecodeError:
        return None
