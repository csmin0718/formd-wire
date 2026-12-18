#!/usr/bin/env python3
"""
FormD Wire - data pipeline
==========================

Collects every Form D / Form D/A filing published by the U.S. SEC in a rolling
window, downloads and parses each offering document, enriches every issuer with
its filing history (first-time manager detection) and writes the JSON feed that
the web app reads.

No API key required. Everything comes from two public SEC endpoints:

  * https://efts.sec.gov/LATEST/search-index   (EDGAR full-text search index)
  * https://data.sec.gov/submissions/CIK##########.json  (filer history)
  * https://www.sec.gov/Archives/edgar/data/... (the primary_doc.xml itself)

SEC fair-access rules: identify yourself with a contact e-mail in the
User-Agent and stay below 10 requests/second. This script uses a shared token
bucket at 7 req/s.

Usage
-----
  python3 scripts/collect_formd.py                     # rolling 7-day window
  python3 scripts/collect_formd.py --days 3 --limit 50 # quick test run
  python3 scripts/collect_formd.py --no-cache          # ignore cached files
"""

from __future__ import annotations

import argparse
import gzip
import json
import os
import re
import statistics
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
CACHE_DIR = ROOT / "cache"
USER_AGENT = os.environ.get(
    "SEC_USER_AGENT", "FormDWire/1.0 (research; contact: hello@formdwire.com)"
)

EFTS = "https://efts.sec.gov/LATEST/search-index"
SUBMISSIONS = "https://data.sec.gov/submissions/CIK{cik}.json"
ARCHIVE = "https://www.sec.gov/Archives/edgar/data/{cik}/{accession}/{doc}"

RATE_LIMIT = 7.0  # requests per second, SEC caps at 10


# --------------------------------------------------------------------------- #
# HTTP with a shared token bucket
# --------------------------------------------------------------------------- #
class RateLimiter:
    def __init__(self, rate: float):
        self.min_interval = 1.0 / rate
        self.lock = threading.Lock()
        self.next_slot = time.monotonic()

    def wait(self) -> None:
        with self.lock:
            now = time.monotonic()
            if self.next_slot > now:
                delay = self.next_slot - now
            else:
                delay = 0.0
            self.next_slot = max(now, self.next_slot) + self.min_interval
        if delay:
            time.sleep(delay)


LIMITER = RateLimiter(RATE_LIMIT)


def http_get(url: str, retries: int = 3, timeout: int = 30) -> bytes:
    last_err: Exception | None = None
    for attempt in range(retries + 1):
        LIMITER.wait()
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": USER_AGENT,
                "Accept-Encoding": "gzip, deflate",
                "Accept": "application/json, text/xml, */*",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
                if resp.headers.get("Content-Encoding") == "gzip":
                    raw = gzip.decompress(raw)
                return raw
        except urllib.error.HTTPError as exc:
            last_err = exc
            if exc.code in (403, 429, 500, 502, 503, 504):
                time.sleep(1.5 * (attempt + 1))
                continue
            raise
        except Exception as exc:  # noqa: BLE001 - network flakiness
            last_err = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"GET failed: {url} ({last_err})")


def http_json(url: str):
    return json.loads(http_get(url).decode("utf-8", "replace"))


# --------------------------------------------------------------------------- #
# EDGAR full-text search metadata
# --------------------------------------------------------------------------- #
def search_form_d(start: date, end: date, forms: str = "D", max_hits: int = 20000):
    """Return EDGAR full-text-search hits for Form D in [start, end]."""
    hits = []
    offset = 0
    while True:
        url = (
            f"{EFTS}?q=&forms={urllib.parse.quote(forms)}&dateRange=custom"
            f"&startdt={start.isoformat()}&enddt={end.isoformat()}&from={offset}"
        )
        payload = http_json(url)
        block = payload.get("hits", {})
        page = block.get("hits", [])
        total = (block.get("total") or {}).get("value", 0)
        hits.extend(page)
        offset += len(page)
        if not page or offset >= total or offset >= max_hits:
            break
    return hits


# --------------------------------------------------------------------------- #
# XML parsing helpers
# --------------------------------------------------------------------------- #
def txt(node, path: str) -> str | None:
    found = node.find(path)
    if found is None or found.text is None:
        return None
    value = found.text.strip()
    return value or None


def compact_city(value: str | None) -> str | None:
    """EDGAR cities are usually SHOUTED; make them readable without breaking Mc/Mac."""
    if not value:
        return value
    words = []
    for word in value.lower().split():
        if word.startswith("mc") and len(word) > 3:
            words.append("Mc" + word[2:].capitalize())
        elif word.startswith("mac") and len(word) > 4:
            words.append("Mac" + word[3:].capitalize())
        elif word.startswith("o'"):
            words.append("O'" + word[2:].capitalize())
        else:
            words.append(word.capitalize())
    return " ".join(words)


EXEMPTION_LABELS = {"06B": "506B", "06C": "506C", "06B.1": "506B", "04": "504"}


def normalize_exemption(raw: str) -> str:
    """Form D XML encodes 506(b) as 06B and 506(c) as 06C."""
    key = raw.upper().replace(" ", "")
    return EXEMPTION_LABELS.get(key, key)


def money(value: str | None) -> int | None:
    """Form D amounts are plain integers, sometimes 'Indefinite' or blank."""
    if not value:
        return None
    cleaned = re.sub(r"[^0-9]", "", value)
    if not cleaned:
        return None
    try:
        return int(cleaned)
    except ValueError:
        return None


STRATEGY_RULES = [
    ("Venture capital", r"\bven(ture)?\b|\bseed\b|\bseries [a-d]\b|\bpre-?seed\b|\bstartup"),
    ("Private credit", r"\bcredit\b|\bdebt\b|\blend(ing)?\b|\bloan|\bspecial situations\b|\bdistressed\b|\bmezzanine\b|\basset[- ]based\b"),
    ("Real estate", r"\breal estate\b|\brealty\b|\bproperty\b|\bproperties\b|\bapartment|\bindustrial (park|logistics)\b|\bself[- ]storage\b|\bdata cent(er|re)\b"),
    ("Infrastructure", r"\binfrastructure\b|\benergy transition\b|\brenewable|\bsolar\b|\bwind (farm|energy)\b|\butilit(y|ies)\b|\bpower\b"),
    ("Secondaries", r"\bsecondar(y|ies)\b|\bcontinuation\b|\bcv\b"),
    ("Co-investment", r"\bco-?invest"),
    ("Crypto / digital assets", r"\bcrypto|\bdigital asset|\bblockchain\b|\btoken\b|\bweb3\b|\bdefi\b"),
    ("Hedge fund", r"\bhedge\b|\blong[- /]short\b|\bmulti-?strat|\bmacro\b|\bquant\b|\barbitrage\b"),
    ("Fund of funds", r"\bfund of funds\b|\bfof\b|\bportfolio of funds\b"),
    ("Private equity", r"\bbuyout\b|\bprivate equity\b|\bgrowth equity\b|\bcontrol\b"),
]

FUND_TYPE_MAP = {
    "Venture Capital Fund": "Venture capital",
    "Private Equity Fund": "Private equity",
    "Hedge Fund": "Hedge fund",
    "Real Estate Fund": "Real estate",
    "Business Development Company": "Private credit",
    "Commodity Pool": "Other pooled",
    "Other Investment Fund": "Other pooled",
}

ROMAN = re.compile(r"\b(i{1,3}|iv|v|vi{1,3}|ix|x)\b", re.I)


def strategy_of(name: str, fund_type: str | None, industry: str | None) -> tuple[str, str]:
    """Return (strategy, how it was determined)."""
    haystack = f" {name.lower()} "
    for label, pattern in STRATEGY_RULES:
        if re.search(pattern, haystack):
            return label, "name"
    if fund_type and fund_type in FUND_TYPE_MAP:
        return FUND_TYPE_MAP[fund_type], "filing type"
    if industry and industry != "Pooled Investment Fund":
        return industry, "industry group"
    return "Other pooled", "filing type"


def manager_key(name: str) -> str:
    """Normalise an issuer name so sibling funds collapse to one manager."""
    s = name.lower()
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    s = re.sub(
        r"\b(fund|funds|partners|partnership|capital|management|mgmt|investments?|"
        r"holdings?|group|llc|l ?p|lp|ltd|inc|corp|company|co|series|trust|"
        r"opportunit(y|ies)|vehicle|spv|feeder|parallel|offshore|onshore|"
        r"a|b|c|the)\b",
        " ",
        s,
    )
    s = ROMAN.sub(" ", s)
    s = re.sub(r"\b\d+\b", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def parse_form_d(xml_bytes: bytes) -> dict:
    root = ET.fromstring(xml_bytes)
    issuer = root.find("primaryIssuer")
    offering = root.find("offeringData")
    if issuer is None or offering is None:
        return {}

    industry_node = offering.find("industryGroup")
    industry = txt(industry_node, "industryGroupType") if industry_node is not None else None
    fund_type = txt(industry_node, "investmentFundInfo/investmentFundType") if industry_node is not None else None

    amounts = offering.find("offeringSalesAmounts")
    total_offering = money(txt(amounts, "totalOfferingAmount")) if amounts is not None else None
    total_sold = money(txt(amounts, "totalAmountSold")) if amounts is not None else None
    total_remaining = money(txt(amounts, "totalRemaining")) if amounts is not None else None

    exemptions = []
    exc_node = offering.find("federalExemptionsExclusions")
    if exc_node is not None:
        exemptions = [normalize_exemption((item.text or "").strip()) for item in exc_node.findall("item")]
        exemptions = [e for e in exemptions if e]

    persons = []
    for person in root.findall("relatedPersonsList/relatedPersonInfo"):
        first = txt(person, "relatedPersonName/firstName") or ""
        last = txt(person, "relatedPersonName/lastName") or ""
        roles = [
            (r.text or "").strip()
            for r in person.findall("relatedPersonRelationshipList/relationship")
            if (r.text or "").strip()
        ]
        name = f"{first} {last}".strip()
        if name:
            persons.append({"name": name, "roles": roles})

    commissions = money(txt(offering, "salesCommissionsFindersFees/salesCommissions/dollarAmount")) or 0
    finders = money(txt(offering, "salesCommissionsFindersFees/findersFees/dollarAmount")) or 0

    is_amendment = (txt(offering, "typeOfFiling/newOrAmendment/isAmendment") or "").lower() == "true"
    first_sale_pending = (txt(offering, "typeOfFiling/dateOfFirstSale/yetToOccur") or "").lower() == "true"

    return {
        "entity_name": txt(issuer, "entityName"),
        "entity_type": txt(issuer, "entityType"),
        "year_of_inc": txt(issuer, "yearOfInc/value"),
        "city": compact_city(txt(issuer, "issuerAddress/city")),
        "state": txt(issuer, "issuerAddress/stateOrCountry"),
        "jurisdiction": txt(issuer, "jurisdictionOfInc"),
        "industry_group": industry,
        "fund_type": fund_type,
        "is_pooled": industry == "Pooled Investment Fund",
        "offering": total_offering,
        "sold": total_sold,
        "remaining": total_remaining,
        "investors": money(txt(offering, "investors/totalNumberAlreadyInvested")),
        "non_accredited": (txt(offering, "investors/hasNonAccreditedInvestors") or "").lower() == "true",
        "min_investment": money(txt(offering, "minimumInvestmentAccepted")),
        "exemptions": exemptions,
        "is_amendment": is_amendment,
        "first_sale_pending": first_sale_pending,
        "commissions": commissions,
        "finders": finders,
        "persons": persons,
        "signer_title": txt(offering, "signatureBlock/signature/signatureTitle"),
    }


# --------------------------------------------------------------------------- #
# Enrichment: issuer filing history
# --------------------------------------------------------------------------- #
def filing_history(cik: str, use_cache: bool = True) -> dict | None:
    cache_file = CACHE_DIR / "subs" / f"{int(cik):010d}.json"
    payload = None
    if use_cache and cache_file.exists():
        try:
            payload = json.loads(cache_file.read_text())
        except json.JSONDecodeError:
            payload = None
    if payload is None:
        try:
            payload = http_json(SUBMISSIONS.format(cik=f"{int(cik):010d}"))
        except Exception:
            return None
        cache_file.parent.mkdir(parents=True, exist_ok=True)
        cache_file.write_text(json.dumps(payload))
    recent = payload.get("filings", {}).get("recent", {})
    dates = recent.get("filingDate", [])
    forms = recent.get("form", [])
    form_d = [(d, f) for d, f in zip(dates, forms) if f in ("D", "D/A")]
    return {
        "name": payload.get("name"),
        "sic": payload.get("sicDescription"),
        "form_d_dates": [d for d, _ in form_d],
        "total_filings": len(forms),
        "older_files": len(payload.get("filings", {}).get("files", []) or []),
    }


# --------------------------------------------------------------------------- #
# Scoring and narrative
# --------------------------------------------------------------------------- #
def fmt_money(value: int | None) -> str:
    if value is None:
        return "not stated"
    if value >= 1_000_000_000:
        return f"${value/1_000_000_000:.2f}B"
    if value >= 100_000_000:
        return f"${value/1_000_000:.0f}M"
    if value >= 1_000_000:
        return f"${value/1_000_000:.1f}M"
    if value >= 1_000:
        return f"${value/1_000:.0f}K"
    return f"${value:,}"


def lead_score(rec: dict) -> int:
    """Transparent 0-100 fit score for fund-service providers.

    The score answers one question: how likely is this filing to be a *new
    mandate* (a manager who needs an administrator, auditor, prime broker,
    placement agent or compliance provider right now)?
    """
    score = 0
    offering = rec.get("offering") or 0
    if offering >= 100_000_000:
        score += 28
    elif offering >= 25_000_000:
        score += 22
    elif offering >= 5_000_000:
        score += 14
    elif offering > 0:
        score += 7
    if rec.get("first_time"):
        score += 25
    elif rec.get("prior_form_d_count") == 0:
        score += 8
    else:
        score += 4
    if "506C" in rec.get("exemptions", []):
        score += 15  # general solicitation: the manager is openly marketing
    if rec.get("first_sale_pending"):
        score += 8  # nothing raised yet: earliest possible entry
    if rec.get("has_external_marketer"):
        score += 6
    if rec.get("year_of_inc") and rec["year_of_inc"].isdigit():
        age = 2026 - int(rec["year_of_inc"])
        score += 6 if age <= 3 else 0
    if rec.get("is_amendment"):
        score -= 10
    return max(0, min(100, score))


def lead_tier(score: int) -> str:
    if score >= 65:
        return "A"
    if score >= 45:
        return "B"
    return "C"


def headline(rec: dict) -> str:
    """Short factual one-liner. Deliberately rule-based so nothing is invented."""
    bits = []
    strategy = rec["strategy"]
    bits.append(f"{strategy} fund" if rec.get("is_pooled") else f"{rec.get('industry_group') or 'issuer'} offering")
    if rec.get("offering"):
        bits.append(f"targeting {fmt_money(rec['offering'])}")
    if rec.get("first_time"):
        bits.append("first Form D on record")
    if rec.get("sold"):
        bits.append(f"{fmt_money(rec['sold'])} already sold")
    if rec.get("first_sale_pending"):
        bits.append("first sale not yet made")
    if "506C" in rec.get("exemptions", []):
        bits.append("506(c) general solicitation")
    return ", ".join(bits)


# --------------------------------------------------------------------------- #
# Main build
# --------------------------------------------------------------------------- #
def build(days: int, limit: int | None, use_cache: bool, workers: int) -> dict:
    today = datetime.now(timezone.utc).date()
    lookback_start = today - timedelta(days=days + 14)

    print(f"[1/4] EDGAR full-text index: Form D filings {lookback_start} .. {today}")
    meta_hits = search_form_d(lookback_start, today, forms="D")
    meta_hits += search_form_d(lookback_start, today, forms="D/A")
    print(f"      {len(meta_hits)} hits")

    def hit_date(h):
        return h.get("_source", {}).get("file_date")

    dates = sorted({hit_date(h) for h in meta_hits if hit_date(h)})
    if not dates:
        raise SystemExit("No Form D filings returned; check connectivity or date range.")
    latest = date.fromisoformat(dates[-1])
    window_start = latest - timedelta(days=days - 1)
    print(f"      latest filing date in index: {latest} -> window {window_start} .. {latest}")

    window_hits = [h for h in meta_hits if window_start.isoformat() <= (hit_date(h) or "") <= latest.isoformat()]
    # de-duplicate by accession + document
    seen = set()
    unique_hits = []
    for h in window_hits:
        key = h.get("_id")
        if key in seen:
            continue
        seen.add(key)
        unique_hits.append(h)
    if limit:
        unique_hits = unique_hits[:limit]
    print(f"      window filings: {len(unique_hits)}")

    # daily trend over the full lookback
    trend_map: dict[str, int] = {}
    for h in meta_hits:
        d = hit_date(h)
        if d:
            trend_map[d] = trend_map.get(d, 0) + 1
    trend = [{"date": d, "filings": trend_map[d]} for d in sorted(trend_map)]

    print(f"[2/4] downloading and parsing {len(unique_hits)} offering documents")
    records: list[dict] = []
    failures = 0

    def work(hit):
        src = hit["_source"]
        accession = src.get("adsh") or hit["_id"].split(":")[0]
        doc = hit["_id"].split(":", 1)[1] if ":" in hit["_id"] else "primary_doc.xml"
        cik = (src.get("ciks") or ["0"])[0]
        cache_file = CACHE_DIR / "xml" / f"{accession}.xml"
        if use_cache and cache_file.exists():
            raw = cache_file.read_bytes()
        else:
            url = ARCHIVE.format(cik=int(cik), accession=accession.replace("-", ""), doc=doc)
            raw = http_get(url)
            cache_file.parent.mkdir(parents=True, exist_ok=True)
            cache_file.write_bytes(raw)
        parsed = parse_form_d(raw)
        if not parsed:
            return None
        parsed.update(
            {
                "accession": accession,
                "cik": cik,
                "filed": src.get("file_date"),
                "form": src.get("file_type"),
                "location": (src.get("biz_locations") or [None])[0],
                "ticker": None,
                "doc_url": ARCHIVE.format(cik=int(cik), accession=accession.replace("-", ""), doc=doc),
                "edgar_url": f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/",
            }
        )
        return parsed

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(work, h): h for h in unique_hits}
        done = 0
        for fut in as_completed(futures):
            done += 1
            try:
                rec = fut.result()
            except Exception as exc:  # noqa: BLE001
                failures += 1
                if failures <= 5:
                    print(f"      ! {exc}")
                continue
            if rec:
                records.append(rec)
            if done % 100 == 0:
                print(f"      parsed {done}/{len(unique_hits)}")

    print(f"      parsed {len(records)} records ({failures} failures)")

    print("[3/4] enriching issuers with filing history")
    ciks = sorted({r["cik"] for r in records})
    history: dict[str, dict | None] = {}
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(filing_history, cik, use_cache): cik for cik in ciks}
        for fut in as_completed(futures):
            cik = futures[fut]
            try:
                history[cik] = fut.result()
            except Exception:  # noqa: BLE001
                history[cik] = None
    print(f"      history for {sum(1 for v in history.values() if v)}/{len(ciks)} issuers")

    print("[4/4] scoring, stats and writing feed")
    for rec in records:
        hist = history.get(rec["cik"]) or {}
        prior = [d for d in hist.get("form_d_dates", []) if d < window_start.isoformat()]
        rec["prior_form_d_count"] = len(prior)
        rec["last_prior_filing"] = max(prior) if prior else None
        rec["first_time"] = len(prior) == 0 if hist else None
        rec["manager_key"] = manager_key(rec.get("entity_name") or "")
        rec["strategy"], rec["strategy_source"] = strategy_of(
            rec.get("entity_name") or "", rec.get("fund_type"), rec.get("industry_group")
        )
        rec["has_external_marketer"] = bool((rec.get("commissions") or 0) + (rec.get("finders") or 0))
        # A stale "yet to occur" flag survives in some amendments; sales on the
        # same document prove otherwise.
        if (rec.get("sold") or 0) > 0:
            rec["first_sale_pending"] = False
        rec["persons"] = (rec.get("persons") or [])[:5]
        rec["principal"] = rec["persons"][0]["name"] if rec.get("persons") else None
        rec["score"] = lead_score(rec)
        rec["tier"] = lead_tier(rec["score"])
        rec["headline"] = headline(rec)

    records.sort(key=lambda r: (r.get("filed") or "", r.get("offering") or 0), reverse=True)

    manager_counts: dict[str, int] = {}
    for rec in records:
        manager_counts[rec["manager_key"]] = manager_counts.get(rec["manager_key"], 0) + 1
    for rec in records:
        rec["sibling_filings"] = manager_counts[rec["manager_key"]] - 1

    new_records = [r for r in records if not r.get("is_amendment")]
    pooled = [r for r in new_records if r.get("is_pooled")]
    operating = [r for r in new_records if not r.get("is_pooled")]
    emerging = [r for r in pooled if r.get("first_time")]
    capital = sum(r.get("offering") or 0 for r in new_records)
    pooled_capital = sum(r.get("offering") or 0 for r in pooled)

    def group(rows, key, capital_key="offering"):
        out: dict[str, dict] = {}
        for r in rows:
            k = r.get(key) or "Unknown"
            slot = out.setdefault(k, {"label": k, "count": 0, "capital": 0})
            slot["count"] += 1
            slot["capital"] += r.get(capital_key) or 0
        return sorted(out.values(), key=lambda x: (-x["capital"], -x["count"]))

    def exemption_mix(rows):
        labels = {
            "506B": "Rule 506(b)",
            "506C": "Rule 506(c) general solicitation",
            "504": "Rule 504",
            "4A5": "Rule 4(a)(5)",
            "3C": "3(c) fund",
            "3C.1": "3(c)(1) fund",
            "3C.7": "3(c)(7) fund",
        }
        counts: dict[str, int] = {}
        for r in rows:
            for item in r.get("exemptions") or ["Unstated"]:
                key = labels.get(item, item)
                counts[key] = counts.get(key, 0) + 1
        return [
            {"label": k, "count": v}
            for k, v in sorted(counts.items(), key=lambda kv: -kv[1])[:6]
        ]

    sizes = [(r.get("offering") or 0) for r in pooled if r.get("offering")]
    buckets = [
        ("Under $1M", 0, 1_000_000),
        ("$1M-$5M", 1_000_000, 5_000_000),
        ("$5M-$25M", 5_000_000, 25_000_000),
        ("$25M-$100M", 25_000_000, 100_000_000),
        ("$100M+", 100_000_000, 10**13),
    ]
    size_mix = []
    for label, lo, hi in buckets:
        rows = [r for r in pooled if r.get("offering") and lo <= r["offering"] < hi]
        size_mix.append({"label": label, "count": len(rows)})
    unstated = len([r for r in pooled if not r.get("offering")])
    if unstated:
        size_mix.append({"label": "Not stated", "count": unstated})

    stats = {
        "filings_total": len(records),
        "new_filings": len(new_records),
        "amendments": len(records) - len(new_records),
        "pooled_new": len(pooled),
        "operating_new": len(operating),
        "emerging_managers": len(emerging),
        "general_solicitation": len([r for r in pooled if "506C" in (r.get("exemptions") or [])]),
        "external_marketer": len([r for r in pooled if r.get("has_external_marketer")]),
        "stated_capital": capital,
        "pooled_capital": pooled_capital,
        "median_offering": int(statistics.median(sizes)) if sizes else 0,
        "by_strategy": group(pooled, "strategy"),
        "by_industry": group(operating, "industry_group")[:8],
        "by_state": group(new_records, "state")[:12],
        "by_exemption": exemption_mix(pooled),
        "size_mix": size_mix,
        "tiers": {
            "A": len([r for r in new_records if r.get("tier") == "A"]),
            "B": len([r for r in new_records if r.get("tier") == "B"]),
            "C": len([r for r in new_records if r.get("tier") == "C"]),
        },
    }

    def slim(rec: dict) -> dict:
        keys = [
            "accession", "cik", "entity_name", "entity_type", "year_of_inc", "city", "state",
            "jurisdiction", "industry_group", "fund_type", "is_pooled", "offering", "sold",
            "remaining", "investors", "min_investment", "exemptions", "is_amendment",
            "first_sale_pending", "has_external_marketer", "strategy", "strategy_source",
            "first_time", "prior_form_d_count", "last_prior_filing", "manager_key",
            "principal", "persons", "signer_title", "score", "tier", "headline", "filed",
            "form", "location", "doc_url", "edgar_url", "non_accredited", "sibling_filings",
        ]
        return {k: rec.get(k) for k in keys}

    generated = datetime.now(timezone.utc)
    payload = {
        "meta": {
            "product": "FormD Wire",
            "generated_at": generated.isoformat(timespec="seconds"),
            "window_start": window_start.isoformat(),
            "window_end": latest.isoformat(),
            "days": days,
            "records": len(records),
            "failures": failures,
            "source": "SEC EDGAR Form D filings (efts.sec.gov, data.sec.gov, sec.gov/Archives)",
            "source_url": "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&type=D",
            "disclaimer": "Form D is a notice of a private offering, not a closing or a performance record. "
                          "Amounts are self-reported. Not investment advice.",
        },
        "stats": stats,
        "trend": trend,
        "offerings": [slim(r) for r in records],
    }
    return payload


def write_outputs(payload: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    (DATA_DIR / "data.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    new_offers = [r for r in payload["offerings"] if not r.get("is_amendment")]
    # Landing: the side tape shows what is newest, the table shows what is most
    # actionable (highest mandate score, then largest stated offering).
    ranked = sorted(
        new_offers,
        key=lambda r: (-(r.get("score") or 0), -(r.get("offering") or 0), r.get("filed") or ""),
    )
    meta = {
        "meta": payload["meta"],
        "stats": payload["stats"],
        "trend": payload["trend"][-21:],
        "preview": ranked[:8],
        "latest": payload["offerings"][:4],
    }
    (DATA_DIR / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    size_kb = (DATA_DIR / "data.json").stat().st_size / 1024
    print(f"      wrote data/data.json ({size_kb:.0f} KB) and data/meta.json")
    # Free lead magnet: the 100 newest new Form D filings in 10 beginner-friendly
    # columns — data/sample-100.csv plus the 5-tab Excel workbook
    # data/sample-100.xlsx. A failure in either sample writer must never block
    # the feed itself.
    try:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from make_sample_csv import write_sample_csv, write_sample_xlsx
    except Exception as exc:  # noqa: BLE001 - keep the feed job alive
        print(f"      could not load the free sample builder: {exc}")
    else:
        for writer, name in (
            (write_sample_csv, "data/sample-100.csv"),
            (write_sample_xlsx, "data/sample-100.xlsx"),
        ):
            try:
                sample = writer(payload)
                print(f"      wrote {sample.relative_to(ROOT)} (free sample: {name})")
            except Exception as exc:  # noqa: BLE001 - keep the feed job alive
                print(f"      could not write {name}: {exc}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the FormD Wire feed from SEC EDGAR.")
    parser.add_argument("--days", type=int, default=7, help="rolling window length in days (default 7)")
    parser.add_argument("--limit", type=int, default=None, help="cap the number of documents parsed")
    parser.add_argument("--workers", type=int, default=6, help="parallel downloads (default 6)")
    parser.add_argument("--no-cache", action="store_true", help="ignore cached XML/submission files")
    args = parser.parse_args()

    payload = build(args.days, args.limit, not args.no_cache, args.workers)
    write_outputs(payload)
    stats = payload["stats"]
    print(
        "done: "
        f"{stats['new_filings']} new filings, "
        f"{stats['emerging_managers']} first-time managers, "
        f"{fmt_money(stats['stated_capital'])} stated capital, "
        f"window {payload['meta']['window_start']}..{payload['meta']['window_end']}"
    )


if __name__ == "__main__":
    main()
