#!/usr/bin/env python3
"""
FormD Wire — free sample CSV
============================

Builds data/sample-100.csv from data/data.json: the 100 most recent NEW
Form D filings (form D, not amendments) in the rolling window, reduced to
10 columns that are safe to hand out as a free sample.

Columns (10):
  entity_name, filed, form, is_pooled, strategy, state, offering, sold,
  exemptions, edgar_url

Amounts are as filed (self-reported). Every row links to the original EDGAR
filing. Not investment advice.

Usage
-----
  python3 scripts/make_sample_csv.py          # rebuild data/sample-100.csv
  (also called automatically at the end of scripts/collect_formd.py)
"""

from __future__ import annotations

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
SAMPLE_LIMIT = 100
COLUMNS = [
    "entity_name",
    "filed",
    "form",
    "is_pooled",
    "strategy",
    "state",
    "offering",
    "sold",
    "exemptions",
    "edgar_url",
]


def _cell(row: dict, key: str) -> str:
    value = row.get(key)
    if value is None:
        return ""
    if key == "exemptions":
        return "|".join(str(x) for x in value) if isinstance(value, list) else str(value)
    if isinstance(value, bool):
        return "true" if value else "false"
    return str(value)


def sample_rows(payload: dict, limit: int = SAMPLE_LIMIT) -> list[dict]:
    """Latest new filings (form D, no amendments), newest first."""
    offerings = payload.get("offerings") or []
    new = [r for r in offerings if r.get("form") == "D" and not r.get("is_amendment")]
    # Newest filing date first; the accession number breaks ties inside a day.
    new.sort(key=lambda r: (r.get("filed") or "", r.get("accession") or ""), reverse=True)
    return new[:limit]


def write_sample_csv(payload: dict, out_path: Path | None = None, limit: int = SAMPLE_LIMIT) -> Path:
    out = Path(out_path) if out_path else DATA_DIR / "sample-100.csv"
    out.parent.mkdir(parents=True, exist_ok=True)
    rows = sample_rows(payload, limit)
    with out.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh, lineterminator="\n")
        writer.writerow(COLUMNS)
        for r in rows:
            writer.writerow([_cell(r, c) for c in COLUMNS])
    return out


def main() -> None:
    payload = json.loads((DATA_DIR / "data.json").read_text(encoding="utf-8"))
    out = write_sample_csv(payload)
    with out.open(encoding="utf-8", newline="") as fh:
        n = sum(1 for _ in csv.reader(fh)) - 1
    print(f"wrote {out.relative_to(ROOT)} ({n} rows, {len(COLUMNS)} columns)")


if __name__ == "__main__":
    main()
