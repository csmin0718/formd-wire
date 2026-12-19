#!/usr/bin/env python3
"""Build data/top20-institutions.json for the Top 20 Institutions monitor.

Source: the verified SEC EDGAR Q3 2026 13F-HR parse + recent Schedule 13G/13D
and Form 4 signals kept in /workspace/tmp13f (appdata.json, signals.json).
Only public filing facts are kept — the buy/sell "tilt" score is dropped so the
public site stays a factual SEC filings viewer (no signals, no recommendations).

Usage: python3 scripts/make_top20.py [SOURCE_DIR]
"""
import html
import json
import os
import sys

SRC = sys.argv[1] if len(sys.argv) > 1 else "/workspace/tmp13f"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "top20-institutions.json")

KIND = {
    "자산운용": ("asset", "Asset Managers", "자산운용"),
    "헤지펀드": ("hedge", "Hedge Funds", "헤지펀드"),
    "사모펀드": ("pe", "PE", "사모펀드(PE)"),
    "지주회사": ("holding", "Holding", "지주회사"),
}

EN = {
    "blackrock": dict(short="BlackRock", kindLabel="Global asset manager (passive + active)", manager="Larry Fink", role="Chair & CEO",
                      mgrNote="The world's largest asset manager. The 13F is filed under BlackRock, Inc."),
    "vanguard": dict(short="Vanguard", kindLabel="Global index funds", manager="Salim Ramji", role="CEO",
                     mgrNote="The 13F is filed by Vanguard Capital Management LLC (Vanguard's 13F filer, Malvern, PA)."),
    "berkshire": dict(short="Berkshire Hathaway", kindLabel="Holding company · insurance & industrial stakes", manager="Greg Abel", role="CEO (from Jan 2026)",
                      mgrNote="Former CEO and Chair Warren Buffett stepped down as CEO at end-2025 and died Dec 1, 2026 (age 96). Greg Abel is CEO and oversees the portfolio."),
    "bridgewater": dict(short="Bridgewater", kindLabel="Macro hedge fund", manager="Ray Dalio", role="Founder · CIO mentor",
                        mgrNote="Co-CIOs: Bob Prince, Greg Jensen, Karen Karniol-Tambour / CEO Nir Bar Dea."),
    "citadel": dict(short="Citadel", kindLabel="Multi-strategy hedge fund", manager="Ken Griffin", role="Founder & CEO",
                    mgrNote="13F filed under Citadel Advisors LLC."),
    "renaissance": dict(short="Renaissance Tech", kindLabel="Quant hedge fund", manager="Peter Brown", role="CEO",
                        mgrNote="Founder Jim Simons died in 2024."),
    "blackstone": dict(short="Blackstone", kindLabel="Private equity · private credit", manager="Stephen Schwarzman", role="Chair & CEO",
                       mgrNote="President Jonathan Gray runs day-to-day operations. The 13F is filed under Blackstone Inc. (its own listed equity stakes)."),
    "kkr": dict(short="KKR", kindLabel="Private equity · infrastructure", manager="Joseph Bae · Scott Nuttall", role="Co-CEOs",
                mgrNote="Co-founders Henry Kravis and George Roberts are co-executive chairmen. 13F filed under Kohlberg Kravis Roberts & Co. L.P."),
    "apollo": dict(short="Apollo", kindLabel="Private equity · private credit", manager="Marc Rowan", role="CEO",
                   mgrNote="13F filed under Apollo Management Holdings, L.P."),
    "pershing": dict(short="Pershing Square", kindLabel="Concentrated activist hedge fund", manager="Bill Ackman", role="CEO",
                     mgrNote="13F filed under the listed holding company Pershing Square Inc. (PS)."),
    "coatue": dict(short="Coatue", kindLabel="Tech-focused long/short hedge fund", manager="Philippe Laffont", role="Founder",
                   mgrNote="Coatue Management LLC."),
    "tigerglobal": dict(short="Tiger Global", kindLabel="Global growth hedge fund", manager="Chase Coleman", role="Founder",
                        mgrNote="Tiger Global Management LLC."),
    "point72": dict(short="Point72", kindLabel="Multi-strategy hedge fund", manager="Steven A. Cohen", role="Chair & CEO",
                    mgrNote="Point72 Asset Management, L.P."),
    "millennium": dict(short="Millennium", kindLabel="Multi-manager hedge fund", manager="Izzy Englander", role="Founder & CEO",
                       mgrNote="Millennium Management LLC."),
    "deshaw": dict(short="D.E. Shaw", kindLabel="Quant hedge fund", manager="David E. Shaw", role="Founder",
                   mgrNote="Filed under D. E. Shaw & Co., Inc."),
    "viking": dict(short="Viking Global", kindLabel="Long/short hedge fund", manager="Andreas Halvorsen", role="CEO & CIO",
                   mgrNote="Viking Global Investors L.P."),
    "lonepine": dict(short="Lone Pine", kindLabel="Concentrated long/short hedge fund", manager="Stephen Mandel Jr.", role="Founder",
                     mgrNote="Lone Pine Capital LLC."),
    "baupost": dict(short="Baupost", kindLabel="Deep value · event hedge fund", manager="Seth Klarman", role="CEO",
                    mgrNote="Baupost Group LLC/MA. The original 13F reports in thousands of dollars (amounts here are converted to dollars)."),
    "elliott": dict(short="Elliott", kindLabel="Activist hedge fund", manager="Paul Singer", role="Founder",
                    mgrNote="Elliott Investment Management L.P. / the 13F includes 22 option positions."),
    "thirdpoint": dict(short="Third Point", kindLabel="Event · activist hedge fund", manager="Daniel Loeb", role="CEO",
                       mgrNote="Third Point LLC."),
}


def clean(s):
    return html.unescape(str(s or "")).replace("\xa0", " ").strip()


def en_note_from_signal(s):
    """Neutral English description of one structured EDGAR signal."""
    form = s.get("form", "")
    issuer = clean(s.get("issuer"))
    if form.startswith("SCHEDULE 13"):
        pct = s.get("pct")
        return issuer + ((" — " + str(pct) + "% stake") if pct else "") + " (" + form.replace("SCHEDULE ", "") + ")"
    if form in ("4", "4/A"):
        owner = clean(s.get("owner"))
        return (owner + " — " if owner else "") + issuer + " (Form 4)"
    return form + " filed " + str(s.get("date", ""))


def main():
    appdata = json.load(open(os.path.join(SRC, "appdata.json"), encoding="utf-8"))
    signals = json.load(open(os.path.join(SRC, "signals.json"), encoding="utf-8"))

    firms = []
    for f in appdata:
        fid = f["id"]
        en = EN[fid]
        kind_key, kind_en, kind_ko = KIND.get(f["kind"], ("other", f["kind"], f["kind"]))
        sig_by_url = {}
        for s in (signals.get(fid, {}).get("signals") or []):
            sig_by_url.setdefault(s.get("url"), s)
        sigs = []
        for s in f.get("sig", []):
            hits = sig_by_url.get(s.get("url"))
            note_en = en_note_from_signal(hits) if hits else (
                ("Schedule " + s.get("f", "").replace("SCHEDULE ", "")) if str(s.get("f", "")).startswith("SCHEDULE 13")
                else (s.get("f", "") + " filed " + s.get("d", ""))
            )
            sigs.append({"d": s.get("d"), "f": s.get("f"), "noteKo": s.get("note"), "noteEn": note_en, "url": s.get("url")})
        firms.append({
            "id": fid,
            "ko": f["ko"],
            "short": en["short"],
            "en": f["en"],
            "kindKey": kind_key,
            "kindKo": kind_ko,
            "kindEn": kind_en,
            "kindLabelKo": f["kindLabel"],
            "kindLabelEn": en["kindLabel"],
            "managerKo": f["manager"],
            "managerEn": en["manager"],
            "roleKo": f["role"],
            "roleEn": en["role"],
            "mgrNoteKo": f["mgrNote"],
            "mgrNoteEn": en["mgrNote"],
            "cik": f["cik"],
            "filingManager": clean(f["filingManager"]),
            "period": f["period"],
            "filed": f["filed"],
            "prevPeriod": f["prevPeriod"],
            "prevFiled": f["prevFiled"],
            "accession": f["accession"],
            "total": f["total"],
            "prevTotal": f["prevTotal"],
            "qoq": f["qoq"],
            "nPos": f["nPos"],
            "nOpt": f["nOpt"],
            "nAdd": f["nAdd"],
            "nTrim": f["nTrim"],
            "nNew": f["nNew"],
            "nExit": f["nExit"],
            "top": [{"n": clean(x["n"]), "t": x.get("t") or "", "cls": clean(x.get("cls")), "w": x.get("w"),
                     "v": x.get("v"), "sh": x.get("sh"), "chg": x.get("chg"), "kind": x.get("kind")} for x in f.get("top", [])],
            "buys": [{"n": clean(x["n"]), "t": x.get("t") or "", "v": x.get("v"), "pct": x.get("pct"), "w": x.get("w")} for x in f.get("buys", [])],
            "sells": [{"n": clean(x["n"]), "t": x.get("t") or "", "v": x.get("v"), "pct": x.get("pct"), "w": x.get("w")} for x in f.get("sells", [])],
            "newpos": [{"n": clean(x["n"]), "t": x.get("t") or "", "v": x.get("v"), "w": x.get("w"), "opt": x.get("opt") or ""} for x in f.get("newpos", [])],
            "closed": [{"n": clean(x["n"]), "t": x.get("t") or "", "v": x.get("v"), "opt": x.get("opt") or ""} for x in f.get("closed", [])],
            "sig": sigs,
            "sigTotal": len(signals.get(fid, {}).get("signals") or []),
            "recentCounts": f.get("recentCounts") or {},
            "secUrl": f["secUrl"],
            "edgarUrl": "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=" + str(int(f["cik"])) + "&type=&dateb=&owner=include&count=40",
        })

    out = {
        "meta": {
            "title": "Top 20 Institutions Monitor — SEC EDGAR filing facts",
            "asOf": "2026-12-19",
            "period": "2026-09-30",
            "filings": "Form 13F-HR (Q3 2026, filed Nov 2026) + recent Schedule 13G/13D and Form 4",
            "note": "Public SEC EDGAR filing data only. 13F is a quarter-end snapshot filed up to 45 days after quarter-end. Not investment advice.",
        },
        "firms": firms,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print("wrote", os.path.normpath(OUT), os.path.getsize(OUT), "bytes,", len(firms), "firms")
    for f in firms:
        print(f"{f['id']:12} {f['short']:18} {f['kindKey']:7} top={len(f['top'])} buys={len(f['buys'])} sells={len(f['sells'])} new={len(f['newpos'])} closed={len(f['closed'])} sig={len(f['sig'])}")


if __name__ == "__main__":
    main()
