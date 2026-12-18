#!/usr/bin/env python3
"""
FormD Wire — free sample workbook (Excel .xlsx + CSV)
====================================================

Builds the free lead magnet from data/data.json: the 100 most recent NEW
Form D filings (form D, not amendments) in the rolling window, reduced to
10 beginner-friendly columns.

Outputs
-------
  data/sample-100.xlsx  — 5-tab Excel workbook (the main download)
      1. Summary & Guide     key numbers, strategy table, plain-English column guide
      2. All 100 Filings     every row of the sample
      3. Venture & Tech      VC funds + tech & general company raises
      4. Funds & PE          pooled investment funds (PE, hedge, private credit, ...)
      5. Real Estate & Other real estate / REIT filings + remaining industries
  data/sample-100.csv   — same 10 columns, UTF-8 with BOM so Excel opens it cleanly

Columns (10) — the same headers are used in the Excel tabs and the CSV:
  Company / Fund Name, Date Filed, Filing Type, Investment Fund?, Business / Strategy,
  US State, Target Raise ($), Already Raised ($), SEC Rule, Official SEC Link

Amounts are as filed (self-reported). Every row links to the original EDGAR
filing. Not investment advice.

Usage
-----
  python3 scripts/make_sample_csv.py          # rebuild both sample files
  (also called automatically at the end of scripts/collect_formd.py)
"""

from __future__ import annotations

import csv
import json
import math
import re
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
SAMPLE_LIMIT = 100

# Beginner-friendly display headers (identical in every Excel tab and the CSV)
HEADERS = [
    "Company / Fund Name",
    "Date Filed",
    "Filing Type",
    "Investment Fund?",
    "Business / Strategy",
    "US State",
    "Target Raise ($)",
    "Already Raised ($)",
    "SEC Rule",
    "Official SEC Link",
]
COLUMNS = HEADERS  # kept for backwards compatibility with any caller importing COLUMNS

# Old machine-style keys, in the same order as HEADERS (used to read data.json)
SOURCE_KEYS = [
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

# Sheet names (Excel allows at most 31 characters)
SHEET_SUMMARY = "1. Summary & Guide"
SHEET_ALL = "2. All 100 Filings"
SHEET_VENTURE = "3. Venture & Tech"
SHEET_FUNDS = "4. Funds & PE"
SHEET_REAL_ESTATE = "5. Real Estate & Other"

# --- Palette (matches the brief: navy header, zebra rows, thin gray borders) ---
NAVY = "0F172A"
NAVY_SOFT = "1E293B"
SLATE = "334155"
MUTED = "64748B"
LIGHT_MUTED = "94A3B8"
INK = "111827"
ZEBRA = "F8FAFC"
GRID = "D7DEE8"
SOFT_BLUE = "E8EEF7"
TILE_LABEL = "F1F5F9"
TOTAL_FILL = "E8EEF7"
LINK_BLUE = "1D4ED8"
ACCENT_GREEN = "0B6B4F"

MONEY_FMT = "$#,##0"
PCT_FMT = "0.0%"

# --- Plain-English guide shown on the Summary & Guide tab ---
COLUMN_GUIDE = [
    (
        "Company / Fund Name",
        "The name of the company or fund that filed this notice with the U.S. SEC (the 'issuer').",
        "미국 SEC에 이 공시를 제출한 회사 또는 펀드(발행사)의 이름입니다.",
    ),
    (
        "Date Filed",
        "The day this notice was submitted to the U.S. SEC.",
        "이 공시를 미국 SEC에 제출한 날짜입니다.",
    ),
    (
        "Filing Type",
        "New Filing = a brand-new notice (Form D). Amendment = a correction/update to an earlier filing (Form D/A).",
        "New Filing은 새 공시(Form D), Amendment는 기존 공시를 고친 정정 공시(Form D/A)입니다.",
    ),
    (
        "Investment Fund?",
        "Yes if the issuer is an investment fund (e.g. a VC, PE or hedge fund). No if it is a regular company.",
        "발행사가 투자펀드(벤처·사모·헤지펀드 등)면 Yes, 일반 회사면 No입니다.",
    ),
    (
        "Business / Strategy",
        "The kind of business or investment strategy — for example Venture capital, Private equity, Real estate or Technology.",
        "발행사의 업종이나 투자 전략입니다(예: 벤처캐피털, 사모펀드, 부동산, 테크).",
    ),
    (
        "US State",
        "The U.S. state where the issuer is located, as a 2-letter code (NY = New York, TX = Texas, CA = California).",
        "발행사가 있는 미국 주의 2자리 약자입니다(NY=뉴욕, TX=텍사스, CA=캘리포니아).",
    ),
    (
        "Target Raise ($)",
        "How much the issuer plans to raise in this offering, as reported in the filing. '-' means the amount was left blank.",
        "이번 공모에서 발행사가 모집하려는 목표 금액입니다. '-'는 공시에 금액을 적지 않았다는 뜻입니다.",
    ),
    (
        "Already Raised ($)",
        "How much has been sold so far. $0 means nothing has been sold yet at the time of filing.",
        "공시 시점까지 실제로 판매(모집)된 금액입니다. $0은 아직 판매 전이라는 뜻입니다.",
    ),
    (
        "SEC Rule",
        "The SEC exemption the issuer relies on: Rule 506(b) = private offering, no public ads; Rule 506(c) = public ads allowed to verified accredited investors. '3(c) fund' marks a private fund.",
        "발행사가 이용하는 SEC 면제 조항입니다. Rule 506(b)는 비공개 모집, Rule 506(c)는 공개 광고가 가능한 모집이며, '3(c) fund'는 비공개 펀드를 뜻합니다.",
    ),
    (
        "Official SEC Link",
        "Click 'Open SEC Filing' to see the original filing on SEC EDGAR, the SEC's public filing database.",
        "클릭하면 SEC의 공개 공시 시스템(EDGAR)에서 원문 공시를 바로 열 수 있습니다.",
    ),
]

TAB_GUIDE = [
    (SHEET_SUMMARY, "Key numbers, the business / strategy table and this plain-English column guide."),
    (SHEET_ALL, "All 100 newest new Form D filings in one list, with filters on every column."),
    (SHEET_VENTURE, "Venture capital funds plus technology and general companies raising private capital."),
    (SHEET_FUNDS, "Private equity, hedge fund, private credit, co-investment and other pooled investment funds."),
    (SHEET_REAL_ESTATE, "Real estate, REIT and the remaining industry filings."),
]

# --- Section classification (used by tabs 3-5) ---
FUND_STRATEGIES = {
    "Private equity",
    "Hedge fund",
    "Private credit",
    "Fund of funds",
    "Other pooled",
    "Co-investment",
    "Secondaries",
    "Infrastructure",
}
REAL_ESTATE_RE = re.compile(
    r"real\s*estate|reit|residential|commercial|lodging|apartment|propert(y|ies)|"
    r"construction|self[- ]storage|storage|mortgage|hotel|convention",
    re.I,
)
REAL_ESTATE_NAME_RE = re.compile(r"\bREIT\b|real\s*estate|realty", re.I)

SECTION_META = {
    SHEET_ALL: {
        "tab": NAVY,
        "title": "2. All 100 Filings — Latest 100 New Form D Filings",
        "blurb": "All 100 newest new filings in this sample, newest first",
    },
    SHEET_VENTURE: {
        "tab": "0EA5E9",
        "title": "3. Venture & Tech — VC, Tech & General Company Raises",
        "blurb": "Venture capital funds plus technology and general companies raising private capital",
    },
    SHEET_FUNDS: {
        "tab": "6366F1",
        "title": "4. Funds & PE — Private Equity, Hedge & Investment Funds",
        "blurb": "Pooled investment funds: private equity, other pooled funds, co-investments, hedge funds and funds of funds",
    },
    SHEET_REAL_ESTATE: {
        "tab": ACCENT_GREEN,
        "title": "5. Real Estate & Other — Real Estate, REITs & Other Industries",
        "blurb": "Real estate, REIT and remaining industry filings",
    },
}


# ---------------------------------------------------------------------------
# Data helpers
# ---------------------------------------------------------------------------

def sample_rows(payload: dict, limit: int = SAMPLE_LIMIT) -> list[dict]:
    """Latest new filings (form D, no amendments), newest first."""
    offerings = payload.get("offerings") or []
    new = [r for r in offerings if r.get("form") == "D" and not r.get("is_amendment")]
    # Newest filing date first; the accession number breaks ties inside a day.
    new.sort(key=lambda r: (r.get("filed") or "", r.get("accession") or ""), reverse=True)
    return new[:limit]


def filing_type_label(row: dict) -> str:
    form = str(row.get("form") or "D").upper()
    if row.get("is_amendment") or form.endswith("/A"):
        return "Amendment"
    return "New Filing"


def sec_rule_label(row: dict) -> str:
    """Turn SEC exemption codes into a beginner-friendly rule label.

    506B -> Rule 506(b); 506C -> Rule 506(c); 504 / 04.x -> Rule 504(b)(1);
    4A5 -> Sec. 4(a)(5); 3C / 3C.x -> a private-fund exclusion, e.g. 3(c)(7) fund.
    """
    raw = row.get("exemptions")
    if isinstance(raw, list):
        tokens = [str(x).strip().upper() for x in raw if str(x).strip()]
    else:
        tokens = [x.strip().upper() for x in str(raw or "").split("|") if x.strip()]

    parts: list[str] = []
    if "506B" in tokens:
        parts.append("Rule 506(b)")
    if "506C" in tokens:
        parts.append("Rule 506(c)")
    if "504" in tokens or any(t.startswith("04") for t in tokens):
        parts.append("Rule 504(b)(1)")
    if "4A5" in tokens or "46" in tokens:
        parts.append("Sec. 4(a)(5)")

    fund_nums: list[str] = []
    has_3c = False
    for t in tokens:
        if t == "3C":
            has_3c = True
        elif t.startswith("3C."):
            has_3c = True
            num = t.split(".", 1)[1]
            if num and num not in fund_nums:
                fund_nums.append(num)
    if has_3c:
        if fund_nums:
            parts.append("3(c)(" + ")/(".join(fund_nums) + ") fund")
        else:
            parts.append("3(c) fund")

    known = {"506B", "506C", "504", "4A5", "46", "3C"}
    for t in tokens:
        if t not in known and not t.startswith("3C.") and not t.startswith("04"):
            parts.append(t)

    return " · ".join(parts) if parts else "-"


def section_of(row: dict) -> str:
    """Bucket a filing into one of the three section tabs."""
    strategy = str(row.get("strategy") or "").strip()
    hay = " ".join(
        str(row.get(k) or "") for k in ("strategy", "industry_group", "fund_type")
    )
    name = str(row.get("entity_name") or "")

    if strategy == "Venture capital":
        return SHEET_VENTURE
    if REAL_ESTATE_RE.search(hay) or REAL_ESTATE_NAME_RE.search(name):
        return SHEET_REAL_ESTATE
    if row.get("is_pooled") or strategy in FUND_STRATEGIES:
        return SHEET_FUNDS
    return SHEET_VENTURE


def _yes_no(value) -> str:
    return "Yes" if bool(value) else "No"


def _as_date(value) -> date | str | None:
    if not value:
        return None
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return str(value)


def _fmt_money(value: int | None) -> str:
    return "$0" if not value else f"${value:,.0f}"


def _stamp(meta: dict) -> str:
    raw = meta.get("generated_at")
    if not raw:
        return ""
    try:
        dt = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
        return dt.strftime("%Y-%m-%d %H:%M UTC")
    except ValueError:
        return str(raw)


# ---------------------------------------------------------------------------
# CSV output (Excel-friendly: UTF-8 BOM, same beginner-friendly headers)
# ---------------------------------------------------------------------------

def _csv_value(row: dict, index: int):
    key = SOURCE_KEYS[index]
    if key == "entity_name":
        return row.get("entity_name") or ""
    if key == "filed":
        return row.get("filed") or ""
    if key == "form":
        return filing_type_label(row)
    if key == "is_pooled":
        return _yes_no(row.get("is_pooled"))
    if key == "strategy":
        return row.get("strategy") or ""
    if key == "state":
        return row.get("state") or ""
    if key == "offering":
        value = row.get("offering")
        return "" if value is None else int(value)
    if key == "sold":
        value = row.get("sold")
        return "" if value is None else int(value)
    if key == "exemptions":
        return sec_rule_label(row)
    if key == "edgar_url":
        return row.get("edgar_url") or ""
    return ""


def write_sample_csv(payload: dict, out_path: Path | None = None, limit: int = SAMPLE_LIMIT) -> Path:
    out = Path(out_path) if out_path else DATA_DIR / "sample-100.csv"
    out.parent.mkdir(parents=True, exist_ok=True)
    rows = sample_rows(payload, limit)
    with out.open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.writer(fh, lineterminator="\n")
        writer.writerow(HEADERS)
        for r in rows:
            writer.writerow([_csv_value(r, i) for i in range(len(HEADERS))])
    return out


# ---------------------------------------------------------------------------
# Excel (.xlsx) output
# ---------------------------------------------------------------------------

def _char_units(text: str) -> float:
    units = 0.0
    for ch in str(text):
        code = ord(ch)
        if code > 0x2E80:
            units += 2.0
        elif ch == " ":
            units += 0.55
        elif ch.isupper() or ch.isdigit():
            units += 0.93
        elif ch.islower():
            units += 0.78
        else:
            units += 0.6
    return units


def _line_count(text: str, width: float) -> int:
    if not text:
        return 1
    usable = max(width * 1.02, 1.0)
    lines = 0
    for paragraph in str(text).split("\n"):
        lines += max(1, math.ceil(_char_units(paragraph) / usable))
    return lines


def _column_widths(rows: list[dict]) -> list[float]:
    """Auto-fit each column to its content, clamped so nothing clips or runs away."""
    bounds = {
        0: (30.0, 58.0),   # Company / Fund Name
        1: (12.0, 13.0),   # Date Filed
        2: (14.0, 15.0),   # Filing Type
        3: (16.5, 18.0),   # Investment Fund?
        4: (22.0, 34.0),   # Business / Strategy
        5: (9.5, 11.0),    # US State
        6: (16.0, 19.0),   # Target Raise ($)
        7: (18.0, 21.0),   # Already Raised ($)
        8: (22.0, 32.0),   # SEC Rule
        9: (19.5, 22.0),   # Official SEC Link
    }
    widths: list[float] = []
    for idx in range(len(HEADERS)):
        widest = _char_units(HEADERS[idx])
        for row in rows:
            if idx == 0:
                text = row.get("entity_name") or ""
            elif idx == 1:
                text = row.get("filed") or ""
            elif idx == 2:
                text = filing_type_label(row)
            elif idx == 3:
                text = _yes_no(row.get("is_pooled"))
            elif idx == 4:
                text = row.get("strategy") or ""
            elif idx == 5:
                text = row.get("state") or ""
            elif idx == 6:
                value = row.get("offering")
                text = "-" if value is None else _fmt_money(int(value))
            elif idx == 7:
                value = row.get("sold")
                text = "-" if value is None else _fmt_money(int(value))
            elif idx == 8:
                text = sec_rule_label(row)
            else:
                text = "Open SEC Filing ↗"
            widest = max(widest, _char_units(text))
        lo, hi = bounds[idx]
        widths.append(max(lo, min(hi, widest + 2.4)))
    return widths


def write_sample_xlsx(payload: dict, out_path: Path | None = None, limit: int = SAMPLE_LIMIT) -> Path:
    """Build data/sample-100.xlsx — the 5-tab, beginner-friendly Excel workbook."""
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter

    out = Path(out_path) if out_path else DATA_DIR / "sample-100.xlsx"
    out.parent.mkdir(parents=True, exist_ok=True)

    rows = sample_rows(payload, limit)
    meta = payload.get("meta") or {}
    stats = payload.get("stats") or {}
    n = len(rows)

    # Shared style helpers ---------------------------------------------------
    def fill(color: str) -> PatternFill:
        return PatternFill("solid", fgColor=color)

    def thin(color: str = GRID) -> Side:
        return Side(style="thin", color=color)

    def box(top: str = "thin", top_color: str = GRID) -> Border:
        return Border(
            left=thin(),
            right=thin(),
            top=Side(style=top, color=top_color) if top else None,
            bottom=thin(),
        )

    def font(size: float = 10, bold: bool = False, color: str = INK, italic: bool = False,
             underline: str | None = None, name: str = "Calibri") -> Font:
        return Font(name=name, size=size, bold=bold, color=color, italic=italic, underline=underline)

    def align(horizontal: str = "left", vertical: str = "center", wrap: bool = False,
              indent: int = 0) -> Alignment:
        return Alignment(horizontal=horizontal, vertical=vertical, wrap_text=wrap, indent=indent)

    def style_range(ws, ref: str, fill_color: str | None = None, border: Border | None = None) -> None:
        for row_cells in ws[ref]:
            for cell in row_cells:
                if fill_color:
                    cell.fill = fill(fill_color)
                if border:
                    cell.border = border

    def banner(ws, ref: str, value: str, *, fill_color: str, font_color: str, size: float,
               bold: bool = True, italic: bool = False, height: float, h: str = "left",
               border: Border | None = None, wrap: bool = False) -> None:
        ws.merge_cells(ref)
        anchor = ws[ref.split(":")[0]]
        anchor.value = value
        anchor.font = font(size=size, bold=bold, color=font_color, italic=italic, name="Calibri")
        anchor.alignment = align(h, "center", wrap=wrap, indent=1 if h == "left" else 0)
        style_range(ws, ref, fill_color=fill_color, border=border)
        ws.row_dimensions[anchor.row].height = height

    # -----------------------------------------------------------------------
    wb = Workbook()

    # =======================================================================
    # Filing tabs (2-5)
    # =======================================================================
    def write_filing_sheet(sheet_name: str, section_rows: list[dict]) -> None:
        info = SECTION_META[sheet_name]
        ws = wb.create_sheet(sheet_name)
        ws.sheet_view.showGridLines = False
        ws.sheet_view.zoomScale = 100
        ws.sheet_properties.tabColor = info["tab"]

        widths = _column_widths(section_rows)
        for idx, w in enumerate(widths, start=1):
            ws.column_dimensions[get_column_letter(idx)].width = w

        last_col = get_column_letter(len(HEADERS))  # J
        total_target = sum(int(r["offering"]) for r in section_rows if r.get("offering") is not None)
        total_sold = sum(int(r["sold"]) for r in section_rows if r.get("sold") is not None)

        # Row 1: section title banner
        banner(
            ws, f"A1:{last_col}1", info["title"],
            fill_color=NAVY, font_color="FFFFFF", size=14, height=32,
            border=Border(bottom=Side(style="medium", color=NAVY)),
        )
        # Row 2: section summary line
        subtitle = (
            f"{info['blurb']} · {len(section_rows)} filings · "
            f"Target raise {_fmt_money(total_target)} · Already raised {_fmt_money(total_sold)} · "
            f"Click 'Official SEC Link' to open the original filing on SEC EDGAR"
        )
        banner(
            ws, f"A2:{last_col}2", subtitle,
            fill_color=SOFT_BLUE, font_color=SLATE, size=9.5, bold=False, italic=False,
            height=21, border=Border(bottom=thin()),
        )

        # Row 3: table header
        header_row = 3
        ws.row_dimensions[header_row].height = 30
        for idx, head in enumerate(HEADERS, start=1):
            cell = ws.cell(row=header_row, column=idx, value=head)
            cell.font = font(size=10, bold=True, color="FFFFFF")
            cell.fill = fill(NAVY)
            cell.alignment = align("center", "center", wrap=True)
            cell.border = Border(left=thin("334155"), right=thin("334155"), top=thin(NAVY), bottom=thin(NAVY))

        # Rows 4+: data
        first_data = 4
        if not section_rows:
            ws.merge_cells(f"A{first_data}:{last_col}{first_data}")
            cell = ws[f"A{first_data}"]
            cell.value = "No filings in this section this week. See '2. All 100 Filings' for the full sample."
            cell.font = font(size=10.5, italic=True, color=MUTED)
            cell.alignment = align("left", "center", indent=1)
            style_range(ws, f"A{first_data}:{last_col}{first_data}", fill_color=ZEBRA, border=box())
            ws.row_dimensions[first_data].height = 24
            last_row = first_data
        else:
            for i, row in enumerate(section_rows):
                excel_row = first_data + i
                striped = (i % 2 == 1)
                row_fill = fill(ZEBRA) if striped else None

                offering = row.get("offering")
                sold = row.get("sold")
                url = row.get("edgar_url") or ""
                values = [
                    row.get("entity_name") or "",
                    _as_date(row.get("filed")),
                    filing_type_label(row),
                    _yes_no(row.get("is_pooled")),
                    row.get("strategy") or "-",
                    row.get("state") or "-",
                    int(offering) if offering is not None else "-",
                    int(sold) if sold is not None else "-",
                    sec_rule_label(row),
                    "Open SEC Filing ↗",
                ]
                backgrounds = {0, 4, 8}
                text_alignment = {0: "left", 1: "center", 2: "center", 3: "center", 4: "left",
                                  5: "center", 6: "right", 7: "right", 8: "left", 9: "center"}
                wrap_cols = {0, 4, 8}

                # Row height: allow wrapped long company names / strategy / rule labels
                lines = 1
                for cidx in wrap_cols:
                    lines = max(lines, _line_count(str(values[cidx] if values[cidx] is not None else ""),
                                                   widths[cidx]))
                ws.row_dimensions[excel_row].height = max(20, lines * 13.5 + 6.5)

                for cidx, value in enumerate(values, start=1):
                    col_idx = cidx - 1
                    cell = ws.cell(row=excel_row, column=cidx)
                    cell.value = value
                    cell.font = font(size=10, color=INK)
                    cell.alignment = align(text_alignment[col_idx], "center",
                                           wrap=col_idx in wrap_cols,
                                           indent=1 if text_alignment[col_idx] == "left" else 0)
                    cell.border = box()
                    if row_fill:
                        cell.fill = row_fill

                    if col_idx == 1 and isinstance(value, date):
                        cell.number_format = "yyyy-mm-dd"
                    if col_idx in (6, 7):
                        if value == "-":
                            cell.font = font(size=10, color=LIGHT_MUTED)
                        else:
                            cell.number_format = MONEY_FMT
                            cell.font = font(size=10, bold=(col_idx == 6), color=INK)
                    if col_idx == 9 and url:
                        cell.hyperlink = url
                        cell.font = font(size=10, bold=True, color=LINK_BLUE, underline="single")

            last_row = first_data + len(section_rows) - 1
            ws.auto_filter.ref = f"A{header_row}:{last_col}{last_row}"

        ws.freeze_panes = f"A{first_data}"

        # Print setup: landscape, fit to one page wide, repeat banner + header rows
        ws.print_title_rows = f"1:{header_row}"
        ws.page_setup.orientation = "landscape"
        ws.page_setup.fitToWidth = 1
        ws.page_setup.fitToHeight = 0
        ws.sheet_properties.pageSetUpPr.fitToPage = True

    section_rows_map = {
        SHEET_ALL: rows,
        SHEET_VENTURE: [r for r in rows if section_of(r) == SHEET_VENTURE],
        SHEET_FUNDS: [r for r in rows if section_of(r) == SHEET_FUNDS],
        SHEET_REAL_ESTATE: [r for r in rows if section_of(r) == SHEET_REAL_ESTATE],
    }
    for sheet_name in (SHEET_ALL, SHEET_VENTURE, SHEET_FUNDS, SHEET_REAL_ESTATE):
        write_filing_sheet(sheet_name, section_rows_map[sheet_name])

    # =======================================================================
    # Sheet 1: Summary & Guide
    # =======================================================================
    ws = wb.active
    ws.title = SHEET_SUMMARY
    ws.sheet_view.showGridLines = False
    ws.sheet_view.zoomScale = 100
    ws.sheet_properties.tabColor = NAVY

    summary_widths = [34, 14, 16, 22, 22, 24]
    for idx, w in enumerate(summary_widths, start=1):
        ws.column_dimensions[get_column_letter(idx)].width = w

    LAST = "F"
    window_start = meta.get("window_start") or ""
    window_end = meta.get("window_end") or ""
    days = meta.get("days") or 7
    generated = _stamp(meta)

    total_target = sum(int(r["offering"]) for r in rows if r.get("offering") is not None)
    total_sold = sum(int(r["sold"]) for r in rows if r.get("sold") is not None)
    disclosed = sum(1 for r in rows if r.get("offering") is not None)
    blank_target = n - disclosed
    new_count = sum(1 for r in rows if not r.get("is_amendment") and str(r.get("form") or "D").upper() == "D")
    amend_count = n - new_count
    week_new = stats.get("new_filings")
    week_amend = stats.get("amendments")

    r = 1
    # Title banner
    banner(
        ws, f"A{r}:{LAST}{r}", f"FormD Wire — Weekly SEC Form D Sample ({n} Filings)",
        fill_color=NAVY, font_color="FFFFFF", size=18, height=42,
    )
    r += 1
    banner(
        ws, f"A{r}:{LAST}{r}",
        "Beginner-friendly Excel edition · latest 100 new Form D filings from U.S. SEC EDGAR · "
        "5 tabs: Summary & Guide, All 100 Filings, Venture & Tech, Funds & PE, Real Estate & Other",
        fill_color=NAVY_SOFT, font_color="E2E8F0", size=10, bold=False, height=24,
    )
    r += 1
    ws.row_dimensions[r].height = 8
    r += 1

    # --- Key numbers --------------------------------------------------------
    banner(ws, f"A{r}:{LAST}{r}", "KEY NUMBERS — what is in this sample at a glance",
           fill_color=SOFT_BLUE, font_color=NAVY, size=11.5, height=24,
           border=Border(bottom=Side(style="medium", color=NAVY)))
    r += 1

    kpi_labels = [
        "REPORT DATE / WINDOW",
        "FILINGS IN SAMPLE",
        "NEW vs AMENDMENT",
        "TOTAL TARGET RAISE ($)",
        "TOTAL ALREADY RAISED ($)",
    ]
    kpi_values: list[tuple[int | str, str | None, str]] = [
        (f"As of {window_end} · {window_start} → {window_end}", None, "text"),
        (n, None, "int"),
        (f"{new_count} new · {amend_count} amendments", None, "text"),
        (total_target, MONEY_FMT, "money"),
        (total_sold, MONEY_FMT, "money"),
    ]
    kpi_spans = [("A", "B"), ("C", "C"), ("D", "D"), ("E", "E"), ("F", "F")]

    def span_ref(start_col: str, end_col: str, row: int) -> str:
        return f"{start_col}{row}:{end_col}{row}"

    # labels
    label_row = r
    for (c0, c1), label in zip(kpi_spans, kpi_labels):
        ref = span_ref(c0, c1, label_row)
        if c0 != c1:
            ws.merge_cells(ref)
        anchor = ws[ref.split(":")[0]]
        anchor.value = label
        anchor.font = font(size=8.5, bold=True, color=SLATE)
        anchor.alignment = align("left", "center", wrap=True, indent=1)
        style_range(ws, ref, fill_color=TILE_LABEL, border=box())
    ws.row_dimensions[label_row].height = 20
    r += 1

    value_row = r
    for (c0, c1), (value, numfmt, kind) in zip(kpi_spans, kpi_values):
        ref = span_ref(c0, c1, value_row)
        if c0 != c1:
            ws.merge_cells(ref)
        anchor = ws[ref.split(":")[0]]
        anchor.value = value
        if kind in ("int", "money"):
            size = 13
        elif "new" in str(value):
            size = 10.5
        else:
            size = 11.5
        anchor.font = font(size=size, bold=True, color=NAVY)
        anchor.alignment = align("left", "center", indent=1)
        if numfmt:
            anchor.number_format = numfmt
        # paint the whole (possibly merged) span
        style_range(ws, ref, fill_color="FFFFFF")
        for row_cells in ws[ref]:
            for cell in row_cells:
                cell.border = Border(left=thin(), right=thin(), top=thin(),
                                     bottom=Side(style="medium", color=NAVY))
    ws.row_dimensions[value_row].height = 30
    r += 1

    footnote_bits = []
    if blank_target:
        footnote_bits.append(
            f"Totals include only filings that reported a target raise ({disclosed} of {n}; "
            f"{blank_target} left it blank)."
        )
    else:
        footnote_bits.append(f"All {n} filings reported a target raise.")
    if week_new is not None and week_amend is not None:
        footnote_bits.append(
            f"New vs amendment counts are for this sample; the full {days}-day window has "
            f"{week_new:,} new filings and {week_amend:,} amendments."
        )
    banner(ws, f"A{r}:{LAST}{r}", " ".join(footnote_bits),
           fill_color="FFFFFF", font_color=MUTED, size=8.5, bold=False, italic=True,
           height=18, wrap=False)
    r += 1
    ws.row_dimensions[r].height = 10
    r += 1

    # --- Strategy table -----------------------------------------------------
    banner(ws, f"A{r}:{LAST}{r}", "BY BUSINESS / STRATEGY — number of filings and money in this sample",
           fill_color=SOFT_BLUE, font_color=NAVY, size=11.5, height=24,
           border=Border(bottom=Side(style="medium", color=NAVY)))
    r += 1

    strat_headers = ["Business / Strategy", "Filings", "Share of Sample", "Target Raise ($)",
                     "Already Raised ($)", "Avg Target Raise ($)"]
    header_row = r
    ws.row_dimensions[header_row].height = 24
    for idx, head in enumerate(strat_headers, start=1):
        cell = ws.cell(row=header_row, column=idx, value=head)
        cell.font = font(size=10, bold=True, color="FFFFFF")
        cell.fill = fill(NAVY)
        cell.alignment = align("center", "center", wrap=True)
        cell.border = Border(left=thin("334155"), right=thin("334155"), top=thin(NAVY), bottom=thin(NAVY))
    r += 1

    by_strategy: dict[str, list[dict]] = {}
    for row in rows:
        by_strategy.setdefault(str(row.get("strategy") or "-"), []).append(row)
    ordered = sorted(
        by_strategy.items(),
        key=lambda kv: (-len(kv[1]), -sum(int(x["offering"]) for x in kv[1] if x.get("offering") is not None),
                        kv[0].lower()),
    )

    for i, (label, group) in enumerate(ordered):
        count = len(group)
        g_target = sum(int(x["offering"]) for x in group if x.get("offering") is not None)
        g_sold = sum(int(x["sold"]) for x in group if x.get("sold") is not None)
        g_disclosed = sum(1 for x in group if x.get("offering") is not None)
        avg_target = (g_target / g_disclosed) if g_disclosed else None
        striped = (i % 2 == 1)
        values = [label, count, count / n if n else 0, g_target, g_sold,
                  avg_target if avg_target is not None else "-"]
        for idx, value in enumerate(values, start=1):
            cell = ws.cell(row=r, column=idx, value=value)
            cell.font = font(size=10, bold=(idx == 1), color=INK if idx == 1 else INK)
            cell.alignment = align("left" if idx == 1 else ("center" if idx == 2 else "right"),
                                   "center", indent=1 if idx == 1 else 0)
            cell.border = box()
            if striped:
                cell.fill = fill(ZEBRA)
            if idx == 3:
                cell.number_format = PCT_FMT
            if idx in (4, 5, 6) and value != "-":
                cell.number_format = MONEY_FMT
            if value == "-":
                cell.font = font(size=10, color=LIGHT_MUTED)
        ws.row_dimensions[r].height = 19
        r += 1

    # TOTAL row
    total_avg = (total_target / disclosed) if disclosed else None
    total_values = [f"TOTAL — {n} filings", n, 1.0 if n else 0, total_target, total_sold,
                    total_avg if total_avg is not None else "-"]
    for idx, value in enumerate(total_values, start=1):
        cell = ws.cell(row=r, column=idx, value=value)
        cell.font = font(size=10, bold=True, color=NAVY)
        cell.alignment = align("left" if idx == 1 else ("center" if idx == 2 else "right"),
                               "center", indent=1 if idx == 1 else 0)
        cell.fill = fill(TOTAL_FILL)
        cell.border = Border(left=thin(), right=thin(), top=Side(style="medium", color=NAVY), bottom=thin())
        if idx == 3:
            cell.number_format = PCT_FMT
        if idx in (4, 5, 6) and value != "-":
            cell.number_format = MONEY_FMT
    ws.row_dimensions[r].height = 22
    r += 1
    ws.row_dimensions[r].height = 10
    r += 1

    # --- Column guide -------------------------------------------------------
    banner(ws, f"A{r}:{LAST}{r}", "HOW TO READ THIS FILE — column guide (plain English, no finance background needed)",
           fill_color=SOFT_BLUE, font_color=NAVY, size=11.5, height=24,
           border=Border(bottom=Side(style="medium", color=NAVY)))
    r += 1
    banner(ws, f"A{r}:{LAST}{r}",
           "Every filing tab (2-5) uses these same 10 columns. Here is what each one means in one line.",
           fill_color="FFFFFF", font_color=MUTED, size=9, bold=False, italic=True, height=18)
    r += 1

    # guide header: A | B:D merged | E:F merged
    guide_header_row = r
    ws.row_dimensions[guide_header_row].height = 24
    ws.merge_cells(f"B{guide_header_row}:D{guide_header_row}")
    ws.merge_cells(f"E{guide_header_row}:F{guide_header_row}")
    ws.cell(row=guide_header_row, column=1, value="Column in the filing tabs")
    ws.cell(row=guide_header_row, column=2, value="What it means — plain English")
    ws.cell(row=guide_header_row, column=5, value="한국어 설명 — 쉬운 뜻풀이")
    for col in range(1, 7):
        cell = ws.cell(row=guide_header_row, column=col)
        is_korean = (col in (5, 6))
        cell.font = font(size=10, bold=True, color="FFFFFF", name="Malgun Gothic" if is_korean else "Calibri")
        cell.fill = fill(NAVY)
        cell.alignment = align("left" if col in (1, 2, 5) else "center", "center", wrap=True, indent=1 if col in (1, 2, 5) else 0)
        cell.border = Border(left=thin("334155"), right=thin("334155"), top=thin(NAVY), bottom=thin(NAVY))
    r += 1

    eng_width = summary_widths[1] + summary_widths[2] + summary_widths[3]   # B:D
    kor_width = summary_widths[4] + summary_widths[5]                       # E:F
    for i, (col_name, english, korean) in enumerate(COLUMN_GUIDE):
        striped = (i % 2 == 1)
        ws.merge_cells(f"B{r}:D{r}")
        ws.merge_cells(f"E{r}:F{r}")
        c1 = ws.cell(row=r, column=1, value=col_name)
        c2 = ws.cell(row=r, column=2, value=english)
        c5 = ws.cell(row=r, column=5, value=korean)
        c1.font = font(size=10, bold=True, color=NAVY)
        c1.alignment = align("left", "center", wrap=True, indent=1)
        c2.font = font(size=10, color=INK)
        c2.alignment = align("left", "center", wrap=True, indent=1)
        c5.font = font(size=10, color=INK, name="Malgun Gothic")
        c5.alignment = align("left", "center", wrap=True, indent=1)
        for col in range(1, 7):
            cell = ws.cell(row=r, column=col)
            cell.border = box()
            if striped:
                cell.fill = fill(ZEBRA)
        lines = max(_line_count(english, eng_width - 2), _line_count(korean, kor_width - 2), 1)
        ws.row_dimensions[r].height = max(22, lines * 14.5 + 7)
        r += 1

    ws.row_dimensions[r].height = 10
    r += 1

    # --- What's in each tab -------------------------------------------------
    banner(ws, f"A{r}:{LAST}{r}", "WHAT'S IN EACH TAB — this workbook has 5 tabs",
           fill_color=SOFT_BLUE, font_color=NAVY, size=11.5, height=24,
           border=Border(bottom=Side(style="medium", color=NAVY)))
    r += 1

    tab_header_row = r
    ws.row_dimensions[tab_header_row].height = 22
    ws.merge_cells(f"B{tab_header_row}:F{tab_header_row}")
    ws.cell(row=tab_header_row, column=1, value="Tab")
    ws.cell(row=tab_header_row, column=2, value="What you'll find inside")
    for col in range(1, 7):
        cell = ws.cell(row=tab_header_row, column=col)
        cell.font = font(size=10, bold=True, color="FFFFFF")
        cell.fill = fill(NAVY)
        cell.alignment = align("left", "center", wrap=True, indent=1)
        cell.border = Border(left=thin("334155"), right=thin("334155"), top=thin(NAVY), bottom=thin(NAVY))
    r += 1
    tab_desc_width = sum(summary_widths[1:]) - 2
    for i, (tab_name, desc) in enumerate(TAB_GUIDE):
        striped = (i % 2 == 1)
        ws.merge_cells(f"B{r}:F{r}")
        c1 = ws.cell(row=r, column=1, value=tab_name)
        c2 = ws.cell(row=r, column=2, value=desc)
        c1.font = font(size=10, bold=True, color=ACCENT_GREEN)
        c1.alignment = align("left", "center", wrap=True, indent=1)
        c2.font = font(size=10, color=INK)
        c2.alignment = align("left", "center", wrap=True, indent=1)
        for col in range(1, 7):
            cell = ws.cell(row=r, column=col)
            cell.border = box()
            if striped:
                cell.fill = fill(ZEBRA)
        lines = _line_count(desc, tab_desc_width)
        ws.row_dimensions[r].height = max(20, lines * 14.5 + 6)
        r += 1

    ws.row_dimensions[r].height = 10
    r += 1

    # --- Disclaimer + footer ------------------------------------------------
    disclaimer = (
        "Disclaimer — Form D is a notice of a private offering, not a closing, a performance record, "
        "or an offer to sell securities. Amounts are self-reported by the filer; '-' means the filer "
        "left the amount blank and $0 means the filer reported no sales yet. This workbook is for "
        "information only and is not investment advice. FormD Wire is not affiliated with or endorsed "
        "by the U.S. SEC. Source: public Form D filings on SEC EDGAR (efts.sec.gov, data.sec.gov, "
        "sec.gov/Archives). Automatically generated by FormD Wire on "
        f"{generated or 'the latest refresh'} from the {days}-day window {window_start} to {window_end}."
    )
    ws.merge_cells(f"A{r}:{LAST}{r}")
    c = ws.cell(row=r, column=1, value=disclaimer)
    c.font = font(size=8.5, italic=True, color=MUTED)
    c.alignment = align("left", "top", wrap=True, indent=1)
    style_range(ws, f"A{r}:{LAST}{r}", fill_color=ZEBRA, border=box())
    ws.row_dimensions[r].height = max(40, _line_count(disclaimer, sum(summary_widths) - 2) * 12.5 + 10)
    r += 1

    ws.merge_cells(f"A{r}:{LAST}{r}")
    c = ws.cell(row=r, column=1, value="FormD Wire · https://csmin0718.github.io/formd-wire/ · Free sample files: data/sample-100.xlsx and data/sample-100.csv")
    c.font = font(size=8.5, color=LIGHT_MUTED)
    c.alignment = align("left", "center", indent=1)
    ws.row_dimensions[r].height = 18

    # Summary sheet print setup
    ws.page_setup.orientation = "portrait"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True

    # Move Summary & Guide to the front
    wb.move_sheet(SHEET_SUMMARY, offset=-wb.index(wb[SHEET_SUMMARY]))
    wb.active = 0

    wb.properties.creator = "FormD Wire"
    wb.properties.lastModifiedBy = "FormD Wire"
    wb.properties.title = f"FormD Wire — Weekly SEC Form D Sample ({n} Filings)"
    wb.properties.description = (
        "Free beginner-friendly sample of the latest 100 new SEC Form D filings: summary, "
        "column guide and section tabs (Venture & Tech, Funds & PE, Real Estate & Other)."
    )
    wb.properties.keywords = "SEC, Form D, EDGAR, private funds, venture capital, private equity"
    wb.properties.subject = "SEC EDGAR Form D sample"

    wb.save(out)
    return out


def write_samples(payload: dict, limit: int = SAMPLE_LIMIT) -> tuple[Path, Path]:
    """Write both the CSV and the Excel workbook. Returns (csv_path, xlsx_path)."""
    return write_sample_csv(payload, limit=limit), write_sample_xlsx(payload, limit=limit)


def main() -> None:
    payload = json.loads((DATA_DIR / "data.json").read_text(encoding="utf-8"))
    csv_path = write_sample_csv(payload)
    with csv_path.open(encoding="utf-8-sig", newline="") as fh:
        n = sum(1 for _ in csv.reader(fh)) - 1
    print(f"wrote {csv_path.relative_to(ROOT)} ({n} rows, {len(HEADERS)} columns, UTF-8 BOM)")

    xlsx_path = write_sample_xlsx(payload)
    rows = sample_rows(payload)
    counts = {
        SHEET_ALL: len(rows),
        SHEET_VENTURE: sum(1 for r in rows if section_of(r) == SHEET_VENTURE),
        SHEET_FUNDS: sum(1 for r in rows if section_of(r) == SHEET_FUNDS),
        SHEET_REAL_ESTATE: sum(1 for r in rows if section_of(r) == SHEET_REAL_ESTATE),
    }
    print(
        f"wrote {xlsx_path.relative_to(ROOT)} ({len(rows)} rows, 5 tabs: "
        f"Summary & Guide, All {counts[SHEET_ALL]}, Venture & Tech {counts[SHEET_VENTURE]}, "
        f"Funds & PE {counts[SHEET_FUNDS]}, Real Estate & Other {counts[SHEET_REAL_ESTATE]})"
    )


if __name__ == "__main__":
    main()
