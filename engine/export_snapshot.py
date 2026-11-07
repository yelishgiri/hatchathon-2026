"""Write the demo engagement as data/magnolia.json for the web app.

Run from engine/:  .venv/bin/python export_snapshot.py
The app falls back to this file when the engine isn't running.
"""

import json
from pathlib import Path

from auditbridge.engagement import demo

OUT = Path(__file__).resolve().parent.parent / "data" / "magnolia.json"


def main() -> None:
    data = demo().snapshot()
    OUT.write_text(json.dumps(data, indent=2, default=str))
    print(f"wrote data/{OUT.name}: {len(data['findings'])} findings, {len(data['recs'])} recs")


if __name__ == "__main__":
    main()
