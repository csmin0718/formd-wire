/* Formatting and label helpers shared by the landing page and the feed. Language-aware (English default, Korean optional). */
(function () {
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const STRATEGY_KO = {
    "Venture capital": "벤처캐피털(VC)",
    "Private equity": "사모펀드(PE)",
    "Hedge fund": "헤지펀드",
    "Other pooled": "기타 펀드",
    "Other Technology": "기술(테크)",
    "Private credit": "사모대출(크레딧)",
    "Other": "기타",
    "REITS and Finance": "부동산투자신탁·금융(REITs)",
    "Other Real Estate": "기타 부동산",
    "Co-investment": "공동투자",
    "Real estate": "부동산",
    "Commercial": "상업용 부동산",
    "Other Health Care": "의료·헬스케어",
    "Residential": "주거용 부동산",
    "Infrastructure": "인프라",
    "Other Banking and Financial Services": "은행·금융 서비스",
    "Oil and Gas": "석유·가스",
    "Biotechnology": "바이오테크",
    "Manufacturing": "제조업",
    "Business Services": "비즈니스 서비스",
    "Investing": "투자",
    "Computers": "컴퓨터·하드웨어",
    "Crypto / digital assets": "가상자산(크립토)",
    "Secondaries": "세컨더리(구주 매입)",
    "Retailing": "소매업",
    "Insurance": "보험",
    "Pharmaceuticals": "제약",
    "Investment Banking": "투자은행",
    "Environmental Services": "환경 서비스",
    "Lodging and Conventions": "숙박·컨벤션",
    "Agriculture": "농업",
    "Commercial Banking": "상업은행",
    "Restaurants": "외식업",
    "Other Travel": "기타 여행",
    "Fund of funds": "펀드 오브 펀즈",
    "Telecommunications": "통신",
    "Tourism and Travel Services": "관광·여행 서비스",
    "Hospitals and Physicians": "병원·의료진",
    "Electric Utilities": "전력 유틸리티",
    "Construction": "건설",
    "Other Energy": "기타 에너지",
    "Pooled Investment Fund": "펀드(간접투자)"
  };

  const EXEMPTION_KO = {
    "506C": "506(c) 공개 모집",
    "506B": "506(b) 사적 모집",
    "3C": "3(c) 펀드",
    "3C.1": "3(c)(1) 펀드",
    "3C.7": "3(c)(7) 펀드",
    "3C.5": "3(c)(5) 펀드",
    "3C.6": "3(c)(6) 펀드",
    "504": "Rule 504",
    "4A5": "Rule 4(a)(5)"
  };

  const ENTITY_KO = {
    "Limited Partnership": "합자회사(LP)",
    "Limited Liability Company": "유한회사(LLC)",
    "Corporation": "주식회사(Corp.)",
    "Other": "기타",
    "Business Trust": "사업신탁",
    "General Partnership": "합명회사(GP)"
  };

  const FUND_TYPE_KO = {
    "Private Equity Fund": "사모펀드(PE)",
    "Venture Capital Fund": "벤처캐피털(VC) 펀드",
    "Hedge Fund": "헤지펀드",
    "Other Investment Fund": "기타 투자펀드"
  };

  const ROLE_KO = {
    "Executive Officer": "대표·집행임원",
    "Director": "이사",
    "Promoter": "설립 추진자"
  };

  const JURISDICTION_KO = {
    "DELAWARE": "델라웨어주",
    "CALIFORNIA": "캘리포니아주",
    "NEW YORK": "뉴욕주",
    "TEXAS": "텍사스주",
    "FLORIDA": "플로리다주",
    "NEVADA": "네바다주",
    "ILLINOIS": "일리노이주",
    "WASHINGTON": "워싱턴주",
    "MASSACHUSETTS": "매사추세츠주",
    "COLORADO": "콜로라도주",
    "GEORGIA": "조지아주",
    "MARYLAND": "메릴랜드주",
    "PENNSYLVANIA": "펜실베이니아주",
    "VIRGINIA": "버지니아주",
    "NEW JERSEY": "뉴저지주",
    "NORTH CAROLINA": "노스캐롤라이나주",
    "OHIO": "오하이오주",
    "MICHIGAN": "미시간주",
    "MINNESOTA": "미네소타주",
    "UTAH": "유타주",
    "ARIZONA": "애리조나주",
    "OREGON": "오리건주",
    "CONNECTICUT": "코네티컷주",
    "TENNESSEE": "테네시주"
  };

  const STRATEGY_SOURCE_KO = {
    "name": "펀드 이름 기준",
    "filing type": "SEC 펀드 유형 기준",
    "industry group": "SEC 산업 분류 기준"
  };

  function lang() {
    return (window.FDWI18n && window.FDWI18n.getLang) ? window.FDWI18n.getLang() : "en";
  }
  function isKo() { return lang() === "ko"; }

  function money(value, opts) {
    opts = opts || {};
    if (value === null || value === undefined || Number.isNaN(value)) return "—";
    if (value === 0 && opts.zeroDash) return "—";
    const abs = Math.abs(value);
    let out;
    if (abs >= 1e9) out = "$" + (value / 1e9).toFixed(abs >= 1e11 ? 1 : 2) + "B";
    else if (abs >= 1e6) out = "$" + (value / 1e6).toFixed(abs >= 1e8 ? 0 : 1) + "M";
    else if (abs >= 1e3) out = "$" + Math.round(value / 1e3) + "K";
    else out = "$" + value.toLocaleString("en-US");
    return out.replace(".0M", "M").replace(".0B", "B");
  }

  function num(value) {
    if (value === null || value === undefined) return "—";
    return Number(value).toLocaleString("en-US");
  }

  function shortDate(iso) {
    if (!iso) return "—";
    const [y, m, d] = iso.split("-").map(Number);
    if (isKo()) return (m || 1) + "월 " + (d || 1) + "일";
    return MONTHS[(m || 1) - 1] + " " + (d || 1);
  }

  function longDate(iso) {
    if (!iso) return "—";
    const [y, m, d] = iso.split("-").map(Number);
    if (isKo()) return (y || "") + "년 " + (m || 1) + "월 " + (d || 1) + "일";
    return MONTHS[(m || 1) - 1] + " " + (d || 1) + ", " + (y || "");
  }

  function relDate(iso, today) {
    if (!iso) return "—";
    const then = Date.parse(iso + "T00:00:00Z");
    const now = today ? Date.parse(today + "T00:00:00Z") : Date.now();
    const days = Math.round((now - then) / 86400000);
    if (isKo()) {
      if (days <= 0) return "오늘";
      if (days === 1) return "1일 전";
      if (days < 7) return days + "일 전";
      return shortDate(iso);
    }
    if (days <= 0) return "today";
    if (days === 1) return "1d ago";
    if (days < 7) return days + "d ago";
    return shortDate(iso);
  }

  function dateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    try {
      const formatted = new Intl.DateTimeFormat(isKo() ? "ko-KR" : "en-US", {
        timeZone: "Asia/Seoul",
        year: "numeric", month: isKo() ? "long" : "short", day: "numeric",
        hour: "2-digit", minute: "2-digit", hour12: false
      }).format(d);
      return formatted + (isKo() ? " (한국시간)" : " (KST)");
    } catch (e) {
      return d.toISOString().slice(0, 16).replace("T", " ") + " UTC";
    }
  }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function titleCase(s) {
    return String(s || "").toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
  }

  function koLabel(map, value) {
    if (value === null || value === undefined || value === "") return "—";
    return Object.prototype.hasOwnProperty.call(map, value) ? map[value] : String(value);
  }
  function keep(value) {
    return (value === null || value === undefined || value === "") ? "—" : String(value);
  }

  function strategyLabel(s) {
    if (s === null || s === undefined || s === "") return "—";
    return isKo() ? koLabel(STRATEGY_KO, s) : String(s);
  }
  function industryLabel(s) {
    if (s === null || s === undefined || s === "") return "—";
    return isKo() ? koLabel(STRATEGY_KO, s) : String(s);
  }
  function exemptionLabel(s) { return isKo() ? koLabel(EXEMPTION_KO, s) : keep(s); }
  function entityTypeLabel(s) { return isKo() ? koLabel(ENTITY_KO, s) : keep(s); }
  function fundTypeLabel(s) {
    if (!s) return (window.FDWI18n ? window.FDWI18n.t("app.fundTypeNone") : "None (operating company)");
    return isKo() ? koLabel(FUND_TYPE_KO, s) : String(s);
  }
  function roleLabel(s) { return isKo() ? koLabel(ROLE_KO, s) : keep(s); }
  function sourceLabel(s) { return isKo() ? koLabel(STRATEGY_SOURCE_KO, s) : keep(s); }
  function jurisdictionLabel(s) {
    if (!s) return "—";
    if (!isKo()) return titleCase(s);
    const key = String(s).toUpperCase();
    return Object.prototype.hasOwnProperty.call(JURISDICTION_KO, key) ? JURISDICTION_KO[key] : titleCase(s);
  }

  window.FDWUtil = {
    money, num, shortDate, longDate, relDate, dateTime, esc, titleCase,
    strategyLabel, industryLabel, exemptionLabel, entityTypeLabel, fundTypeLabel,
    roleLabel, sourceLabel, jurisdictionLabel
  };
})();
