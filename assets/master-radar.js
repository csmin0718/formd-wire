/* ==========================================================================
   FormD Wire — Radar (owner Master Radar + Pro Radar) gated view.

   Access rules (default = general visitor: only the top-right Login button):
   - No popup ever opens by itself on page load (URL params/hashes included).
     The top-right "로그인 / Login" button (static in the header) opens a
     modal with three tabs: 로그인 (email + password + optional Polar key),
     회원가입 (name, email, password, confirm, terms), 마스터 코드 (owner).
   - Master (owner): the "마스터 코드" tab (or typing the master code in the
     login password box, or tapping the header logo 3× within 1.5 s) checks
     the code by SHA-256 hash only (no plaintext in source). On success the
     "🔐 미니앱" menu item appears right next to "🏛️ 상위 20개 기관 감시"
     and the Master Radar opens; the top-right button becomes "마스터 · 로그아웃":
       ① live US market session clock & countdown (ET / KST)
       ② market composite buy/sell % + key assets + checkpoints (owner-only payload;
          omitted from the public data/master-radar.json, so a notice pointing to
          the private mini-app is shown when those sections are absent)
       ③ S&P 500 503 forecast (T+1) with previous-day accuracy verification
       ④ owner mini-app deep link (pickle://mini-app?id=…)
   - General member: sign-up stores {name, email, passHash (SHA-256), createdAt}
     under localStorage "fdw:users" and logs the member in ("fdw:member"). The
     top-right button shows "{name}님 · 로그아웃". A valid Polar Pro/Studio
     licence key entered at login turns on the "📊 Pro Radar" item.
       ① live US market session clock & countdown (ET / KST)
       ② market composite buy/sell % + key assets + checkpoints (same owner-only payload)
       ③ S&P 500 503 forecast (T+1) with previous-day accuracy verification
       ④ owner mini-app deep link (pickle://mini-app?id=…)
   - Polar Pro licence holder: when a saved FormD Wire Pro/Studio licence key
     validates against Polar's public endpoint (same flow as app.html), the
     "📊 Pro Radar" item appears in the same place and opens the AUP-safe view:
     session clock + S&P 500 volatility / macro / SEC Form D statistics
     snapshot + "Public data & statistical volatility indicators only — not
     investment advice." No buy/sell %, no price forecasts, no recommendations.
   ========================================================================== */
(function () {
  'use strict';try{var fdwZoomStyle=document.createElement('style');fdwZoomStyle.textContent='html,body{touch-action:pan-x pan-y pinch-zoom}';document.head.appendChild(fdwZoomStyle);}catch(e){}

  var MASTER_HASH = '224bfbb4dc1a70afbac53ee0b19d5b1090fb9d73c85843df03011696aa6bbc5b';
  var K_MASTER = 'fdw:master';
  var K_LICENSE = 'fdw:license';
  var K_PLAN = 'fdw:plan';
  var MASTER_DATA_URL = 'data/master-radar.json';
  var PRO_DATA_URL = 'data/pro-radar.json';
  var MINI_APP_URL = 'pickle://mini-app?id=ab03c231-c1bc-4a5a-90ad-8dc2d13a70e1';
  var IS_APP = /\/app\.html$/i.test(location.pathname);

  var I = window.FDWI18n;
  var role = null;            /* null | 'pro' | 'master' */
  var view = null;            /* null | 'pro' | 'master' */
  var masterData = null;
  var proData = null;
  var clockTimer = null;
  var overlay = null;
  var modal = null;
  var menuBtn = null;
  var menuNav = null;
  var licenseChecked = false;
  var brandTaps = [];
  var brandTimer = null;
  var loginBtn = null;
  var authTab = 'login';     /* 'login' | 'signup' | 'master' */
  var K_MEMBER = 'fdw:member';
  var K_USERS = 'fdw:users';
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var fcState = { q: '', sector: 'all', sort: 'up', open: null, qTimer: null };
  var lastFocus = null;

  function isKo() { return I && I.getLang ? I.getLang() === 'ko' : false; }
  function T(ko, en) { return isKo() ? ko : en; }
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function getStore(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function setStore(k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function pad2(n) { n = Number(n); return (n < 10 ? '0' : '') + n; }

  function num(v, dp) {
    if (v === null || v === undefined || v === '' || isNaN(Number(v))) return '—';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  }
  function fmt2(v) { return num(v, 2); }
  function fmtSignedPct(v, dp) {
    if (v === null || v === undefined || isNaN(Number(v))) return '—';
    var n = Number(v); dp = dp == null ? 1 : dp;
    if (Math.abs(n) < 0.05) return (0).toFixed(dp) + '%';
    return (n > 0 ? '+' : '−') + Math.abs(n).toFixed(dp) + '%';
  }
  function signClass(v, eps) {
    eps = eps == null ? 0.049 : eps;
    var n = Number(v);
    if (isNaN(n)) return 'flat';
    if (n > eps) return 'up';
    if (n < -eps) return 'down';
    return 'flat';
  }
  function money(v) {
    var n = Number(v);
    if (isNaN(n)) return '—';
    var a = Math.abs(n);
    if (a >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + n.toFixed(0);
  }
  function intFmt(v) {
    if (v === null || v === undefined || v === '' || isNaN(Number(v))) return '—';
    return Number(v).toLocaleString('en-US');
  }
  function sha256Hex(str) {
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)).then(function (buf) {
        var a = new Uint8Array(buf), s = '';
        for (var i = 0; i < a.length; i++) s += ('00' + a[i].toString(16)).slice(-2);
        return s;
      });
    }
    return Promise.reject(new Error('crypto.subtle unavailable'));
  }

  /* ------------------------------------------------------------ role state */
  function isMasterStored() { return getStore(K_MASTER) === '1'; }
  function planNow() {
    var B = window.FDWBilling;
    if (B && B.getPlan) return B.getPlan();
    return getStore(K_PLAN) || 'free';
  }
  function hasProPlan() {
    var plan = planNow();
    return !!getStore(K_LICENSE) && (plan === 'pro' || plan === 'studio');
  }
  function validateStoredLicense() {
    if (licenseChecked || IS_APP) return;
    var key = getStore(K_LICENSE);
    if (!key) return;
    licenseChecked = true;
    var cfg = window.FDW || {};
    var polar = cfg.polar || {};
    var endpoint = cfg.licenseApi || 'https://api.polar.sh/v1/customer-portal/license-keys/validate';
    function chk(benefitId) {
      if (!polar.organizationId || !benefitId) return Promise.resolve({ ok: false, reason: 'not_configured' });
      return fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: key, organization_id: polar.organizationId, benefit_id: benefitId })
      }).then(function (res) {
        if (res.status === 404) return { ok: false, reason: 'not_found' };
        if (!res.ok) return { ok: false, reason: 'http' };
        return res.json().then(function (d) { return (d && d.status === 'granted') ? { ok: true } : { ok: false, reason: 'not_found' }; });
      }).catch(function () { return { ok: false, reason: 'network' }; });
    }
    chk(polar.studioBenefitId).then(function (st) {
      if (st.ok) return { ok: true, plan: 'studio' };
      if (st.reason === 'network' || st.reason === 'not_configured') return st;
      return chk(polar.proBenefitId).then(function (pr) { return pr.ok ? { ok: true, plan: 'pro' } : pr; });
    }).then(function (r) {
      if (r.ok) {
        if (window.FDWBilling && window.FDWBilling.setPlan && planNow() !== r.plan) window.FDWBilling.setPlan(r.plan);
        refreshRole();
        return;
      }
      if (r.reason === 'not_found') {
        setStore(K_LICENSE, null);
        if (window.FDWBilling && window.FDWBilling.setPlan) window.FDWBilling.setPlan('free');
        refreshRole();
      }
      /* network / server errors: keep the current plan, retry next load (same as app.js) */
    });
  }
  function refreshRole() {
    if (isMasterStored()) { setRole('master'); return; }
    if (hasProPlan()) { setRole('pro'); validateStoredLicense(); return; }
    setRole(null);
  }
  function setRole(r) {
    if (role === r) { updateRadarMenus(); return; }
    role = r;
    if (!r && overlay && !overlay.hidden) closeOverlay();
    if (overlay && !overlay.hidden && view && role && view !== role) closeOverlay();
    updateRadarMenus();
  }

  /* ----------------------------------------------------- header menu slots */
  function ensureMenus() {
    if (!menuBtn) {
      var top20Btn = $('top20-btn');
      if (top20Btn && top20Btn.parentNode) {
        menuBtn = document.createElement('button');
        menuBtn.type = 'button';
        menuBtn.id = 'radar-menu-btn';
        menuBtn.className = 'btn accent monitor-btn radar-slot';
        menuBtn.setAttribute('aria-haspopup', 'dialog');
        menuBtn.addEventListener('click', openRadar);
        top20Btn.parentNode.insertBefore(menuBtn, top20Btn.nextSibling);
      }
    }
    if (!menuNav) {
      var navT20 = document.querySelector('.topbar .nav .nav-t20');
      if (navT20 && navT20.parentNode) {
        menuNav = document.createElement('a');
        menuNav.id = 'radar-nav-link';
        menuNav.className = 'nav-radar radar-slot';
        menuNav.setAttribute('href', '#radar');
        menuNav.setAttribute('role', 'button');
        menuNav.addEventListener('click', function (e) { e.preventDefault(); openRadar(); });
        navT20.parentNode.insertBefore(menuNav, navT20.nextSibling);
      }
    }
  }
  function updateRadarMenus() {
    updateLoginButton();
    if (!role) {
      /* General visitor: keep the DOM exactly as the original page — no radar nodes at all. */
      if (menuBtn && menuBtn.parentNode) menuBtn.parentNode.removeChild(menuBtn);
      if (menuNav && menuNav.parentNode) menuNav.parentNode.removeChild(menuNav);
      menuBtn = null;
      menuNav = null;
      return;
    }
    ensureMenus();
    var icon = role === 'master' ? '🔐' : '📊';
    var label = role === 'master' ? T('미니앱', 'Pro Radar') : 'Pro Radar';
    [menuBtn, menuNav].forEach(function (el) {
      if (!el) return;
      el.classList.add('radar-slot-on');
      el.innerHTML = '<span aria-hidden="true">' + icon + '</span> <span>' + esc(label) + '</span>';
      el.setAttribute('aria-label', role === 'master' ? T('미니앱 (Master Radar) 열기', 'Open Pro Radar (master)') : 'Pro Radar');
    });
  }
  function openRadar() {
    if (role === 'master') openOverlay('master');
    else if (role === 'pro') openOverlay('pro');
    else openAuth('login');
  }

  /* ------------------------------------------- top-right Login / account btn */
  function normEmail(s) { return String(s || '').trim().toLowerCase(); }
  function getUsers() {
    try {
      var raw = localStorage.getItem(K_USERS);
      var d = raw ? JSON.parse(raw) : {};
      return (d && typeof d === 'object' && !Array.isArray(d)) ? d : {};
    } catch (e) { return {}; }
  }
  function saveUsers(map) {
    try { localStorage.setItem(K_USERS, JSON.stringify(map)); } catch (e) {}
  }
  function getMember() {
    try {
      var raw = getStore(K_MEMBER);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || !d.email) return null;
      var u = getUsers()[normEmail(d.email)];
      if (!u) { setStore(K_MEMBER, null); return null; }
      return { email: u.email, name: u.name };
    } catch (e) { return null; }
  }
  function setMember(m) {
    setStore(K_MEMBER, m ? JSON.stringify({ email: m.email, name: m.name, at: Date.now() }) : null);
  }
  function isLoggedIn() { return isMasterStored() || !!getMember(); }
  function toast(msg, ms) {
    var B = window.FDWBilling;
    if (B && B.toast) { B.toast(msg, ms || 3200); return; }
    var el = document.createElement('div');
    el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, ms || 3200);
  }
  function ensureLoginBtn() {
    if (loginBtn) return loginBtn;
    loginBtn = $('fdw-login-btn');
    if (!loginBtn) {
      var host = document.querySelector('.topbar .topbar-actions') || document.querySelector('.topbar-inner') || document.querySelector('.topbar');
      if (!host) return null;
      loginBtn = document.createElement('button');
      loginBtn.type = 'button';
      loginBtn.id = 'fdw-login-btn';
      loginBtn.className = 'btn ghost small fdw-login-btn';
      host.appendChild(loginBtn);
    }
    loginBtn.addEventListener('click', onLoginBtnClick);
    return loginBtn;
  }
  function onLoginBtnClick() {
    if (isLoggedIn()) { logoutSession(); return; }
    openAuth('login');
  }
  function loginLabel() {
    if (isMasterStored()) return T('마스터 · 로그아웃', 'Master · Log out');
    var m = getMember();
    if (m) return T(m.name + '님 · 로그아웃', m.name + ' · Log out');
    return T('로그인', 'Login');
  }
  function updateLoginButton() {
    var b = ensureLoginBtn();
    if (!b) return;
    var logged = isLoggedIn();
    var label = loginLabel();
    b.textContent = label;
    b.classList.toggle('is-on', logged);
    b.classList.toggle('ghost', !logged);
    b.setAttribute('aria-label', logged ? T(label + ' — 클릭하면 로그아웃', label + ' — click to log out') : T('로그인 · 회원가입 · 마스터 코드', 'Log in / Sign up / Master code'));
    b.title = logged ? T('클릭하면 로그아웃', 'Click to log out') : T('로그인 / 회원가입 / 마스터 코드', 'Log in / Sign up / Master code');
  }

  /* ------------------------------------------- login / signup / master modal */
  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'fdwMrModal';
    modal.className = 'mr-modal';
    modal.hidden = true;
    document.body.appendChild(modal);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal && !modal.hidden) closeModal();
    });
    return modal;
  }
  function buildModal() {
    ensureModal();
    modal.innerHTML =
      '<div class="mr-modal-card mr-auth-card" role="dialog" aria-modal="true" aria-labelledby="fdwMrModalTitle">' +
        '<button type="button" class="mr-x" id="fdwMrX" aria-label="' + esc(T('닫기', 'Close')) + '">✕</button>' +
        '<div class="mr-modal-k">FORM D WIRE ACCOUNT</div>' +
        '<h3 id="fdwMrModalTitle">' + esc(T('로그인 · 회원가입', 'Log in · Sign up')) + '</h3>' +
        '<div class="mr-tabs" role="tablist" aria-label="' + esc(T('로그인 / 회원가입 / 마스터 코드', 'Login / Sign up / Master code')) + '">' +
          '<button type="button" class="mr-tab" role="tab" id="fdwTabLogin" data-auth-tab="login" aria-selected="false">' + esc(T('로그인', 'Login')) + '</button>' +
          '<button type="button" class="mr-tab" role="tab" id="fdwTabSignup" data-auth-tab="signup" aria-selected="false">' + esc(T('회원가입', 'Sign up')) + '</button>' +
          '<button type="button" class="mr-tab" role="tab" id="fdwTabMaster" data-auth-tab="master" aria-selected="false">' + esc(T('마스터 코드', 'Master code')) + '</button>' +
        '</div>' +

        /* --- tab 1: general member login (+ optional Pro licence key) --- */
        '<form class="mr-form" id="fdwLoginForm" role="tabpanel" aria-labelledby="fdwTabLogin" novalidate>' +
          '<label class="mr-lab" for="fdwLoginEmail">' + esc(T('이메일', 'Email')) + ' <span>' + esc(T('일반 회원', 'member account')) + '</span></label>' +
          '<input id="fdwLoginEmail" class="mr-input" type="email" autocomplete="email" inputmode="email" spellcheck="false" placeholder="you@example.com">' +
          '<label class="mr-lab" for="fdwLoginPass">' + esc(T('비밀번호', 'Password')) + '</label>' +
          '<input id="fdwLoginPass" class="mr-input" type="password" autocomplete="current-password" spellcheck="false" placeholder="' + esc(T('비밀번호 (대표님은 마스터 코드도 가능)', 'Password (master code also works)')) + '">' +
          '<label class="mr-lab" for="fdwLoginLicense">' + esc(T('Polar 라이선스 키', 'Polar license key')) + ' <span>' + esc(T('선택 · Pro Radar 활성화', 'optional · unlocks Pro Radar')) + '</span></label>' +
          '<input id="fdwLoginLicense" class="mr-input mr-input-key" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="FDWPRO-XXXX-XXXX-XXXX">' +
          '<div id="fdwLoginErr" class="mr-err" role="alert"></div>' +
          '<div class="mr-modal-actions">' +
            '<button type="button" class="btn ghost" data-auth-close="1">' + esc(T('닫기', 'Cancel')) + '</button>' +
            '<button type="submit" class="btn accent" id="fdwLoginSubmit">' + esc(T('로그인', 'Log in')) + '</button>' +
          '</div>' +
          '<p class="mr-alt">' + esc(T('계정이 없으신가요?', 'New here?')) + ' <button type="button" class="mr-link" data-auth-tab="signup">' + esc(T('회원가입', 'Create an account')) + '</button></p>' +
        '</form>' +

        /* --- tab 2: sign up --- */
        '<form class="mr-form" id="fdwSignupForm" role="tabpanel" aria-labelledby="fdwTabSignup" hidden novalidate>' +
          '<label class="mr-lab" for="fdwSignupName">' + esc(T('① 이름 / 닉네임', '① Name / nickname')) + '</label>' +
          '<input id="fdwSignupName" class="mr-input" type="text" maxlength="40" autocomplete="nickname" placeholder="' + esc(T('사이트에 표시할 이름', 'Display name')) + '">' +
          '<label class="mr-lab" for="fdwSignupEmail">' + esc(T('② 이메일 주소', '② Email address')) + '</label>' +
          '<input id="fdwSignupEmail" class="mr-input" type="email" autocomplete="email" inputmode="email" spellcheck="false" placeholder="you@example.com">' +
          '<div class="mr-row2">' +
            '<div><label class="mr-lab" for="fdwSignupPass">' + esc(T('③ 비밀번호', '③ Password')) + '</label>' +
            '<input id="fdwSignupPass" class="mr-input" type="password" autocomplete="new-password" placeholder="' + esc(T('8자 이상', '8+ characters')) + '"></div>' +
            '<div><label class="mr-lab" for="fdwSignupPass2">' + esc(T('④ 비밀번호 확인', '④ Confirm password')) + '</label>' +
            '<input id="fdwSignupPass2" class="mr-input" type="password" autocomplete="new-password" placeholder="' + esc(T('다시 입력', 'Repeat password')) + '"></div>' +
          '</div>' +
          '<label class="mr-check"><input type="checkbox" id="fdwSignupAgree"> <span>' + esc(T('⑤ 이용약관 및 개인정보 처리방침에 동의합니다. (필수)', '⑤ I agree to the Terms of Service and Privacy Policy. (required)')) + '</span></label>' +
          '<div id="fdwSignupErr" class="mr-err" role="alert"></div>' +
          '<div class="mr-modal-actions">' +
            '<button type="button" class="btn ghost" data-auth-close="1">' + esc(T('닫기', 'Cancel')) + '</button>' +
            '<button type="submit" class="btn accent" id="fdwSignupSubmit">' + esc(T('가입하기', 'Sign up')) + '</button>' +
          '</div>' +
          '<p class="mr-alt">' + esc(T('이미 계정이 있으신가요?', 'Already have an account?')) + ' <button type="button" class="mr-link" data-auth-tab="login">' + esc(T('로그인', 'Log in')) + '</button></p>' +
        '</form>' +

        /* --- tab 3: master code (owner only) --- */
        '<form class="mr-form" id="fdwMasterForm" role="tabpanel" aria-labelledby="fdwTabMaster" hidden novalidate>' +
          '<p class="mr-modal-p">' + T(
            '대표님 전용 마스터 코드를 입력하면 Master Radar — 실시간 미국장 세션 시계 · 시장 종합 · 주요 자산 매수/매도 % · S&amp;P 500 503종목 T+1 예측이 열립니다.',
            'Enter the owner master code to open Master Radar — live US session clock, market composite, key-asset buy/sell %, and the S&amp;P 500 503 T+1 forecast.'
          ) + '</p>' +
          '<label class="mr-lab" for="fdwMasterCode">' + esc(T('마스터 코드', 'Master code')) + '</label>' +
          '<input id="fdwMasterCode" class="mr-input" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + esc(T('마스터 코드를 입력하세요', 'Enter the master code')) + '">' +
          '<div id="fdwMasterErr" class="mr-err" role="alert"></div>' +
          '<div class="mr-modal-actions">' +
            '<button type="button" class="btn ghost" data-auth-close="1">' + esc(T('닫기', 'Cancel')) + '</button>' +
            '<button type="submit" class="btn accent" id="fdwMasterSubmit">' + esc(T('열기', 'Open')) + '</button>' +
          '</div>' +
        '</form>' +

        /* --- sign-up success + Pro guide --- */
        '<div class="mr-form" id="fdwAuthDone" hidden></div>' +
      '</div>';
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
    $('fdwMrX').addEventListener('click', closeModal);
    modal.querySelectorAll('[data-auth-close]').forEach(function (b) { b.addEventListener('click', closeModal); });
    modal.querySelectorAll('[data-auth-tab]').forEach(function (b) {
      b.addEventListener('click', function () { setAuthTab(b.getAttribute('data-auth-tab')); });
    });
    $('fdwLoginForm').addEventListener('submit', function (e) { e.preventDefault(); submitLogin(); });
    $('fdwSignupForm').addEventListener('submit', function (e) { e.preventDefault(); submitSignup(); });
    $('fdwMasterForm').addEventListener('submit', function (e) { e.preventDefault(); submitMasterCode(); });
  }
  function setAuthTab(tab) {
    if (tab !== 'login' && tab !== 'signup' && tab !== 'master') tab = 'login';
    authTab = tab;
    var map = { login: 'fdwLoginForm', signup: 'fdwSignupForm', master: 'fdwMasterForm' };
    modal.querySelectorAll('.mr-tab').forEach(function (b) {
      var on = b.getAttribute('data-auth-tab') === tab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    Object.keys(map).forEach(function (k) {
      var f = $(map[k]);
      if (f) f.hidden = (k !== tab);
    });
    ['fdwLoginErr', 'fdwSignupErr', 'fdwMasterErr'].forEach(function (id) { var e = $(id); if (e) e.textContent = ''; });
    var first = { login: 'fdwLoginEmail', signup: 'fdwSignupName', master: 'fdwMasterCode' }[tab];
    setTimeout(function () { var i = $(first); if (i) i.focus(); }, 30);
  }
  function openAuth(tab) {
    ensureModal();
    buildModal();
    var done = $('fdwAuthDone'); if (done) done.hidden = true;
    var tabs = modal.querySelector('.mr-tabs'); if (tabs) tabs.hidden = false;
    var title = $('fdwMrModalTitle'); if (title) title.textContent = T('로그인 · 회원가입', 'Log in · Sign up');
    setAuthTab(tab || 'login');
    modal.hidden = false;
    document.documentElement.classList.add('mr-open');
  }
  /* kept name for the logo 3-tap path: opens the modal on the login tab */
  function openMasterAuth() { openAuth('login'); }
  function closeModal() {
    if (!modal) return;
    modal.hidden = true;
    if (!overlay || overlay.hidden) document.documentElement.classList.remove('mr-open');
  }
  function showAuthErr(id, msg) { var e = $(id); if (e) e.textContent = msg || ''; }
  function licenseErrText(r) {
    if (r.reason === 'network') return T('라이선스 서버에 연결하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.', "Couldn't reach the license server. Check your connection and try again.");
    if (r.reason === 'http') return T('라이선스 확인에 실패했습니다 (' + r.status + '). 잠시 후 다시 시도해 주세요.', 'The license check failed (' + r.status + '). Please try again in a moment.');
    if (r.reason === 'not_configured') return T('라이선스 확인 설정이 완료되지 않았습니다.', 'License checking is not configured.');
    return T('유효하지 않거나 더 이상 활성 상태가 아닌 라이선스 키입니다. Polar 영수증이나 이메일의 키를 확인해 주세요.', "That license key isn't valid or is no longer active. Check the key in your Polar receipt or email.");
  }
  function validateLicense(key) {
    var cfg = window.FDW || {};
    var polar = cfg.polar || {};
    var endpoint = cfg.licenseApi || 'https://api.polar.sh/v1/customer-portal/license-keys/validate';
    function chk(benefitId) {
      if (!polar.organizationId || !benefitId) return Promise.resolve({ ok: false, reason: 'not_configured' });
      return fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: key, organization_id: polar.organizationId, benefit_id: benefitId })
      }).then(function (res) {
        if (res.status === 404) return { ok: false, reason: 'not_found' };
        if (!res.ok) return { ok: false, reason: 'http', status: res.status };
        return res.json().then(function (d) { return (d && d.status === 'granted') ? { ok: true } : { ok: false, reason: 'not_found' }; });
      }).catch(function () { return { ok: false, reason: 'network' }; });
    }
    return chk(polar.studioBenefitId).then(function (st) {
      if (st.ok) return { ok: true, plan: 'studio' };
      if (st.reason === 'network' || st.reason === 'not_configured') return st;
      return chk(polar.proBenefitId).then(function (pr) { return pr.ok ? { ok: true, plan: 'pro' } : pr; });
    });
  }
  function completeMasterLogin() {
    setStore(K_MASTER, '1');
    setStore(K_MEMBER, null);
    closeModal();
    role = 'master';
    updateRadarMenus();
    openOverlay('master');
  }
  function completeMemberLogin(user, fromSignup) {
    setStore(K_MASTER, null);
    setMember(user);
    refreshRole();
    updateLoginButton();
    if (fromSignup) {
      showSignupDone(user);
      toast(T(user.name + '님, 회원가입과 로그인이 완료되었습니다.', 'Welcome to FormD Wire, ' + user.name + '.'));
    } else {
      closeModal();
      toast(T(user.name + '님, 로그인되었습니다.', 'Welcome back, ' + user.name + '.'));
    }
  }
  function submitMasterCode() {
    var inp = $('fdwMasterCode'), btn = $('fdwMasterSubmit');
    if (!inp || !btn) return;
    var v = inp.value.trim();
    showAuthErr('fdwMasterErr', '');
    if (!v) { showAuthErr('fdwMasterErr', T('마스터 코드를 입력하세요.', 'Enter the master code.')); inp.focus(); return; }
    btn.disabled = true;
    sha256Hex(v).then(function (h) {
      btn.disabled = false;
      if (h === MASTER_HASH) completeMasterLogin();
      else { showAuthErr('fdwMasterErr', T('마스터 코드가 일치하지 않습니다.', 'That master code does not match.')); inp.select(); }
    }).catch(function () {
      btn.disabled = false;
      showAuthErr('fdwMasterErr', T('이 브라우저에서는 코드를 확인할 수 없습니다.', 'Cannot verify the code in this browser.'));
    });
  }
  function submitLogin() {
    var emailEl = $('fdwLoginEmail'), passEl = $('fdwLoginPass'), licEl = $('fdwLoginLicense'), btn = $('fdwLoginSubmit');
    if (!passEl || !btn) return;
    showAuthErr('fdwLoginErr', '');
    var email = normEmail(emailEl ? emailEl.value : '');
    var pass = passEl.value;
    var lic = String((licEl && licEl.value) || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!pass) { showAuthErr('fdwLoginErr', T('비밀번호를 입력하세요.', 'Enter your password.')); passEl.focus(); return; }
    btn.disabled = true;
    sha256Hex(pass).then(function (h) {
      /* master code in the password box still works as a convenience */
      if (h === MASTER_HASH) { btn.disabled = false; completeMasterLogin(); return; }
      if (!email) {
        btn.disabled = false;
        showAuthErr('fdwLoginErr', T('이메일 주소를 입력하세요. 대표님은 ‘마스터 코드’ 탭을 이용하세요.', 'Enter your email address, or use the Master code tab.'));
        if (emailEl) emailEl.focus();
        return;
      }
      if (!EMAIL_RE.test(email)) {
        btn.disabled = false;
        showAuthErr('fdwLoginErr', T('이메일 형식이 올바르지 않습니다.', 'Enter a valid email address.'));
        if (emailEl) emailEl.focus();
        return;
      }
      var u = getUsers()[email];
      if (!u || u.passHash !== h) {
        btn.disabled = false;
        showAuthErr('fdwLoginErr', T('이메일 또는 비밀번호가 일치하지 않습니다.', 'That email and password do not match.'));
        passEl.select();
        return;
      }
      if (!lic) { btn.disabled = false; completeMemberLogin(u, false); return; }
      btn.textContent = T('라이선스 확인 중…', 'Checking license…');
      validateLicense(lic).then(function (r) {
        btn.disabled = false;
        btn.textContent = T('로그인', 'Log in');
        if (!r.ok) { showAuthErr('fdwLoginErr', licenseErrText(r)); if (licEl) licEl.focus(); return; }
        setStore(K_LICENSE, lic);
        if (window.FDWBilling && window.FDWBilling.setPlan) window.FDWBilling.setPlan(r.plan);
        completeMemberLogin(u, false);
      });
    }).catch(function () {
      btn.disabled = false;
      showAuthErr('fdwLoginErr', T('이 브라우저에서는 비밀번호를 확인할 수 없습니다.', 'Cannot verify the password in this browser.'));
    });
  }
  function submitSignup() {
    var nameEl = $('fdwSignupName'), emailEl = $('fdwSignupEmail'), passEl = $('fdwSignupPass'),
        pass2El = $('fdwSignupPass2'), agreeEl = $('fdwSignupAgree'), btn = $('fdwSignupSubmit');
    if (!nameEl || !btn) return;
    showAuthErr('fdwSignupErr', '');
    var name = nameEl.value.trim();
    var email = normEmail(emailEl.value);
    var pass = passEl.value, pass2 = pass2El.value;
    if (!name) { showAuthErr('fdwSignupErr', T('이름(닉네임)을 입력하세요.', 'Enter your name or nickname.')); nameEl.focus(); return; }
    if (!email) { showAuthErr('fdwSignupErr', T('이메일 주소를 입력하세요.', 'Enter your email address.')); emailEl.focus(); return; }
    if (!EMAIL_RE.test(email)) { showAuthErr('fdwSignupErr', T('이메일 형식이 올바르지 않습니다. 예: you@example.com', 'Enter a valid email address, e.g. you@example.com.')); emailEl.focus(); return; }
    if (pass.length < 8) { showAuthErr('fdwSignupErr', T('비밀번호는 8자 이상이어야 합니다.', 'Password must be at least 8 characters.')); passEl.focus(); return; }
    if (pass !== pass2) { showAuthErr('fdwSignupErr', T('비밀번호 확인이 일치하지 않습니다.', 'Passwords do not match.')); pass2El.focus(); return; }
    if (!agreeEl.checked) { showAuthErr('fdwSignupErr', T('이용약관 및 개인정보 처리방침에 동의해 주세요.', 'Please agree to the Terms and Privacy Policy.')); agreeEl.focus(); return; }
    if (getUsers()[email]) { showAuthErr('fdwSignupErr', T('이미 가입된 이메일입니다. 로그인 탭에서 로그인하세요.', 'This email is already registered. Please log in instead.')); emailEl.focus(); return; }
    btn.disabled = true;
    sha256Hex(pass).then(function (h) {
      btn.disabled = false;
      var all = getUsers();
      if (all[email]) { showAuthErr('fdwSignupErr', T('이미 가입된 이메일입니다. 로그인 탭에서 로그인하세요.', 'This email is already registered. Please log in instead.')); return; }
      all[email] = { name: name, email: email, passHash: h, createdAt: new Date().toISOString() };
      saveUsers(all);
      completeMemberLogin({ name: name, email: email }, true);
    }).catch(function () {
      btn.disabled = false;
      showAuthErr('fdwSignupErr', T('이 브라우저에서는 가입 정보를 저장할 수 없습니다.', 'Cannot save the account in this browser.'));
    });
  }
  function showSignupDone(user) {
    if (!modal) return;
    var tabs = modal.querySelector('.mr-tabs'); if (tabs) tabs.hidden = true;
    ['fdwLoginForm', 'fdwSignupForm', 'fdwMasterForm'].forEach(function (id) { var f = $(id); if (f) f.hidden = true; });
    var title = $('fdwMrModalTitle'); if (title) title.textContent = T('회원가입 완료', 'You are signed up');
    var done = $('fdwAuthDone');
    if (!done) return;
    done.innerHTML =
      '<div class="mr-done">' +
        '<div class="mr-done-ic" aria-hidden="true">🎉</div>' +
        '<p class="mr-done-hi">' + esc(T(user.name + '님, 회원가입과 로그인이 완료되었습니다.', 'Welcome to FormD Wire, ' + user.name + '. You are signed up and logged in.')) + '</p>' +
        '<p class="mr-modal-p">' + esc(T('우측 상단 버튼이 ‘' + user.name + '님 · 로그아웃’으로 바뀝니다.', 'The top-right button now shows “' + user.name + ' · Log out”.')) + '</p>' +
        '<div class="mr-pro-guide">' +
          '<b>📊 ' + esc(T('유료 Pro Radar 이용 안내', 'Want the paid Pro Radar?')) + '</b>' +
          '<p>' + esc(T('Pro Radar(시장 통계 · 변동성 · 거시 · SEC Form D 공시 스냅샷)는 Polar Pro 결제 후 받은 라이선스 키를 등록하면 이 브라우저에서 바로 열립니다. 공개 SEC·시장 데이터만 제공하며 투자 조언이 아닙니다.',
            'Pro Radar (market statistics, volatility, macro and SEC Form D filing snapshots) unlocks in this browser when you add the license key from your Polar Pro purchase. Public SEC and market data only — not investment advice.')) + '</p>' +
          '<div class="mr-guide-actions">' +
            '<button type="button" class="btn accent small" id="fdwGoCheckout">' + esc(T('Pro 결제하기 · $79/월', 'Get Pro · $79/mo')) + '</button>' +
            '<button type="button" class="btn ghost small" id="fdwGoLicense">' + esc(T('라이선스 키 등록', 'Enter license key')) + '</button>' +
            '<button type="button" class="btn ghost small" id="fdwAddKeyAtLogin">' + esc(T('로그인 탭에서 키 입력', 'Add key at login')) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="mr-modal-actions">' +
          '<button type="button" class="btn accent" id="fdwDoneClose">' + esc(T('확인', 'Done')) + '</button>' +
        '</div>' +
      '</div>';
    done.hidden = false;
    $('fdwDoneClose').addEventListener('click', closeModal);
    $('fdwGoLicense').addEventListener('click', function () { window.location.href = 'app.html?license=1'; });
    $('fdwAddKeyAtLogin').addEventListener('click', function () {
      openAuth('login');
      setTimeout(function () { var li = $('fdwLoginLicense'); if (li) li.focus(); }, 80);
    });
    var go = $('fdwGoCheckout');
    if (go) go.addEventListener('click', function () {
      if (window.FDWBilling && window.FDWBilling.startCheckout) window.FDWBilling.startCheckout('pro', 'monthly');
      else window.location.href = 'index.html#pricing';
    });
  }

  /* ----------------------------------------------------- triggers & logout */
  function bindBrandTap() {
    var brand = document.querySelector('.topbar .brand');
    if (!brand) return;
    brand.addEventListener('click', function (e) {
      var now = Date.now();
      brandTaps = brandTaps.filter(function (t) { return now - t <= 1500; });
      brandTaps.push(now);
      if (brandTaps.length >= 3) {
        e.preventDefault();
        brandTaps = [];
        if (brandTimer) { clearTimeout(brandTimer); brandTimer = null; }
        if (isMasterStored()) openOverlay('master');
        else openMasterAuth();
        return;
      }
      if (IS_APP) {
        /* app.html: let a single click navigate to the landing page, unless it becomes a 3-tap */
        e.preventDefault();
        if (brandTimer) clearTimeout(brandTimer);
        brandTimer = setTimeout(function () {
          brandTimer = null;
          if (brandTaps.length < 3) window.location.href = brand.getAttribute('href') || 'index.html';
        }, 340);
      } else {
        /* index.html: a plain click scrolls to top instead of reloading, so 3 taps within 1.5 s register */
        e.preventDefault();
        try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (err) { window.scrollTo(0, 0); }
      }
    });
  }
  function logoutSession() {
    var was = isLoggedIn();
    setStore(K_MASTER, null);
    setStore(K_MEMBER, null);
    closeOverlay();
    closeModal();
    refreshRole();
    updateLoginButton();
    if (was) toast(T('로그아웃되었습니다.', 'Logged out.'));
  }
  function logoutMaster() { logoutSession(); }
  function bindOverlayControls() {
    $('fdwMrClose').addEventListener('click', closeOverlay);
    $('fdwMrLogout').addEventListener('click', logoutMaster);
    var mini = $('fdwMrMini');
    if (mini) mini.setAttribute('href', MINI_APP_URL);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && overlay && !overlay.hidden && !(modal && !modal.hidden)) closeOverlay();
    });
  }

  /* ---------------------------------------------------------------- overlay */
  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'fdwMrOverlay';
    overlay.className = 'mr-overlay';
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'fdwMrTitle');
    overlay.innerHTML =
      '<div class="mr-shell">' +
        '<header class="mr-top">' +
          '<div class="mr-top-l">' +
            '<span class="mr-chip3 is-master" id="fdwMrRoleChip">MASTER</span>' +
            '<h2 id="fdwMrTitle">Master Radar</h2>' +
            '<span class="mr-asof" id="fdwMrAsOf"></span>' +
          '</div>' +
          '<div class="mr-top-r">' +
            '<a class="btn accent small mr-mini" id="fdwMrMini" href="' + MINI_APP_URL + '"><span aria-hidden="true">📱</span> <span>' + T('피클 미니앱 열기', 'Open Pickle mini-app') + '</span></a>' +
            '<button class="btn ghost small" type="button" id="fdwMrLogout">' + T('로그아웃', 'Log out') + '</button>' +
            '<button class="btn small" type="button" id="fdwMrClose">' + T('닫기 ✕', 'Close ✕') + '</button>' +
          '</div>' +
        '</header>' +
        '<div class="mr-body" id="fdwMrBody"></div>' +
      '</div>';
    document.body.appendChild(overlay);
    bindOverlayControls();
    return overlay;
  }
  function loadMasterData() {
    if (masterData) return Promise.resolve(masterData);
    return fetch(MASTER_DATA_URL, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) { masterData = d; return d; });
  }
  function loadProData() {
    if (proData) return Promise.resolve(proData);
    return fetch(PRO_DATA_URL, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) { proData = d; return d; });
  }
  function openOverlay(which) {
    if (which === 'master' && role !== 'master') return;
    if (which === 'pro' && role !== 'pro' && role !== 'master') return;
    ensureOverlay();
    lastFocus = document.activeElement;
    view = which;
    var isMasterView = which === 'master';
    $('fdwMrRoleChip').textContent = isMasterView ? 'MASTER' : 'PRO';
    $('fdwMrRoleChip').className = 'mr-chip3 ' + (isMasterView ? 'is-master' : 'is-pro');
    $('fdwMrTitle').textContent = isMasterView ? 'Master Radar' : 'Pro Radar';
    $('fdwMrMini').style.display = isMasterView ? '' : 'none';
    $('fdwMrLogout').style.display = isMasterView ? '' : 'none';
    $('fdwMrAsOf').textContent = '';
    overlay.hidden = false;
    document.documentElement.classList.add('mr-open');
    $('fdwMrBody').innerHTML = '<div class="mr-loading">' + T('불러오는 중…', 'Loading…') + '</div>';
    setTimeout(function () { var c = $('fdwMrClose'); if (c) c.focus(); }, 40);
    if (isMasterView) {
      loadMasterData().then(function (D) {
        if (view !== 'master') return;
        $('fdwMrAsOf').textContent = (D.meta.as_of_kst || '') + ' · ' + (D.meta.target_label || '');
        renderMaster(D);
      }).catch(function (e) {
        if (view === 'master') $('fdwMrBody').innerHTML = '<div class="mr-loading">' + T('데이터를 불러오지 못했습니다: ', 'Could not load data: ') + esc(e && e.message || e) + '</div>';
      });
    } else {
      loadProData().then(function (P) {
        if (view !== 'pro') return;
        $('fdwMrAsOf').textContent = String(P.meta.generated_at || '').slice(0, 16).replace('T', ' ');
        renderPro(P);
      }).catch(function (e) {
        if (view === 'pro') $('fdwMrBody').innerHTML = '<div class="mr-loading">' + T('데이터를 불러오지 못했습니다: ', 'Could not load data: ') + esc(e && e.message || e) + '</div>';
      });
    }
  }
  function closeOverlay() {
    if (!overlay) return;
    overlay.hidden = true;
    view = null;
    stopClock();
    if (!modal || modal.hidden) document.documentElement.classList.remove('mr-open');
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }

  /* ------------------------------------------------------- session clock  */
  var SESS = {
    night: {
      ko: '야간 선물', en: 'Overnight futures',
      dKo: 'CME 지수선물·유가·금·달러선물과 24시간 암호화폐가 아시아·유럽 시간대에 먼저 반응합니다.',
      dEn: 'CME index futures, oil, gold, dollar futures and 24h crypto react first during Asia/Europe hours.'
    },
    pre: {
      ko: '프리마켓', en: 'Pre-market',
      dKo: '개별주 시간외 거래 구간. 22:30 KST(08:30 ET) 경제지표와 주말 헤드라인에 먼저 반응합니다.',
      dEn: 'Single-stock pre-market. Reacts first to 08:30 ET data and weekend headlines.'
    },
    regular: {
      ko: '정규장', en: 'Regular session',
      dKo: 'NYSE·나스닥 본장. 전 종목·ETF·옵션이 열리고 유동성이 가장 큽니다.',
      dEn: 'NYSE / Nasdaq main session. All stocks, ETFs and options trade with the deepest liquidity.'
    },
    after: {
      ko: '애프터마켓', en: 'After-hours',
      dKo: '실적 발표·시간외 뉴스 반응 구간. 다음 거래일 갭의 출발점입니다.',
      dEn: 'After-hours earnings and news reaction — where the next session gap begins.'
    },
    weekend: {
      ko: '주말 휴장', en: 'Weekend · closed',
      dKo: '주식·선물 휴장. 일요일 18:00 ET(월요일 08:00 KST)에 CME 선물이 재개됩니다.',
      dEn: 'Equities and futures closed. CME futures reopen Sunday 18:00 ET (Monday 08:00 KST).'
    }
  };
  /* NYSE full-day holidays & 13:00 ET early closes (2026–2027) */
  var HOLIDAYS = {
    '2026-01-01': 1, '2026-01-19': 1, '2026-02-16': 1, '2026-04-03': 1, '2026-05-25': 1,
    '2026-06-19': 1, '2026-07-03': 1, '2026-09-07': 1, '2026-11-26': 1, '2026-12-25': 1,
    '2027-01-01': 1, '2027-01-18': 1, '2027-02-15': 1, '2027-03-26': 1, '2027-05-31': 1,
    '2027-06-18': 1, '2027-07-05': 1, '2027-09-06': 1, '2027-11-25': 1, '2027-12-24': 1
  };
  var EARLY = { '2026-11-27': 1, '2026-12-24': 1, '2027-11-26': 1 };
  var WD_KO = ['일', '월', '화', '수', '목', '금', '토'];
  var WD_EN = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  var _dtfEt = null, _dtfKst = null;
  try {
    _dtfEt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    _dtfKst = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', hourCycle: 'h23', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch (e) { _dtfEt = null; _dtfKst = null; }
  function tzParts(fmt, date, fallbackMin) {
    if (fmt) {
      try {
        var o = {}, ps = fmt.formatToParts(date);
        for (var i = 0; i < ps.length; i++) { if (ps[i].type !== 'literal') o[ps[i].type] = ps[i].value; }
        if (o.year && o.hour) {
          var wd = WD_EN[o.weekday];
          if (wd == null) wd = new Date(Date.UTC(+o.year, +o.month - 1, +o.day)).getUTCDay();
          return { y: +o.year, mo: +o.month, d: +o.day, wd: wd, hh: (+o.hour) % 24, mi: +o.minute, ss: +o.second };
        }
      } catch (e2) {}
    }
    var t = new Date(date.getTime() + fallbackMin * 60000);
    return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate(), wd: t.getUTCDay(), hh: t.getUTCHours(), mi: t.getUTCMinutes(), ss: t.getUTCSeconds() };
  }
  function etParts(date) { return tzParts(_dtfEt, date, -300); }
  function kstParts(date) { return tzParts(_dtfKst, date, 540); }
  function sessByMins(m) {
    if (m < 240) return 'night';
    if (m < 570) return 'pre';
    if (m < 960) return 'regular';
    if (m < 1200) return 'after';
    return 'night';
  }
  function isoKey(y, mo, d) { return y + '-' + pad2(mo) + '-' + pad2(d); }
  function sessionOf(y, mo, d, wd, m) {
    var iso = isoKey(y, mo, d);
    if (HOLIDAYS[iso]) return 'weekend';
    if (wd === 6) return 'weekend';
    if (wd === 0) return m < 1080 ? 'weekend' : 'night';
    if (EARLY[iso]) {
      if (m < 240) return 'night';
      if (m < 570) return 'pre';
      if (m < 780) return 'regular';
      if (m < 1020) return 'after';
      return 'night';
    }
    if (wd === 5) return m >= 1200 ? 'weekend' : sessByMins(m);
    return sessByMins(m);
  }
  function sessOfPseudo(ms) {
    var d = new Date(ms);
    return sessionOf(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCDay(), d.getUTCHours() * 60 + d.getUTCMinutes());
  }
  function hms(sec) {
    sec = Math.max(0, Math.floor(sec));
    return pad2(Math.floor(sec / 3600)) + ':' + pad2(Math.floor((sec % 3600) / 60)) + ':' + pad2(sec % 60);
  }
  function sessionState(now) {
    var et = etParts(now), ks = kstParts(now);
    var pseudo = Date.UTC(et.y, et.mo - 1, et.d, et.hh, et.mi, et.ss);
    var key = sessOfPseudo(pseudo);
    var base = Math.floor(pseudo / 60000) * 60000;
    var nextKey = key, nextMs = pseudo + 60000;
    for (var k = 1; k <= 4 * 1440; k++) {
      var t = base + k * 60000;
      var s = sessOfPseudo(t);
      if (s !== key) { nextKey = s; nextMs = t; break; }
    }
    var cd = Math.max(0, Math.round((nextMs - pseudo) / 1000));
    var etOff = pseudo - now.getTime();
    var nextActual = new Date(nextMs - etOff);
    var nEt = new Date(nextMs), nKs = kstParts(nextActual);
    var wd = isKo() ? WD_KO : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var nextName = nextKey === 'weekend' ? (SESS.weekend[isKo() ? 'ko' : 'en']) : SESS[nextKey][isKo() ? 'ko' : 'en'];
    var nextBit = (key === 'weekend' && nextKey === 'night') ? T('선물 재개', 'futures reopen') : (nextName + T(' 시작', ' opens'));
    var nextFull = nextBit + ' · ET ' + (nEt.getUTCMonth() + 1) + '/' + nEt.getUTCDate() + '(' + wd[nEt.getUTCDay()] + ') ' +
      pad2(nEt.getUTCHours()) + ':' + pad2(nEt.getUTCMinutes()) + ' = KST ' + nKs.mo + '/' + nKs.d + '(' + wd[nKs.wd] + ') ' + pad2(nKs.hh) + ':' + pad2(nKs.mi);
    var todayIso = isoKey(et.y, et.mo, et.d);
    var isHoliday = !!HOLIDAYS[todayIso];
    var name = isHoliday ? T('미국 공휴일 휴장', 'U.S. holiday · closed') : SESS[key][isKo() ? 'ko' : 'en'];
    var desc = isHoliday
      ? T('미국 공휴일이라 주식·선물 정규 세션이 없습니다. 다음 선물 재개 시각을 확인하세요.', 'U.S. holiday — no regular equity/futures session. See the next futures reopen time.')
      : SESS[key][isKo() ? 'dKo' : 'dEn'];
    return {
      key: key, isHoliday: isHoliday, name: name, desc: desc, et: et, kst: ks,
      etStr: pad2(et.hh) + ':' + pad2(et.mi) + ':' + pad2(et.ss),
      kstStr: pad2(ks.hh) + ':' + pad2(ks.mi) + ':' + pad2(ks.ss),
      etDate: et.mo + '/' + et.d + ' (' + wd[et.wd] + ')',
      kstDate: ks.mo + '/' + ks.d + ' (' + wd[ks.wd] + ')',
      mins: et.hh * 60 + et.mi + et.ss / 60,
      cdSec: cd, cdStr: hms(cd), nextKey: nextKey, nextBit: nextBit, nextFull: nextFull
    };
  }
  function clockHTML() {
    var segs = [
      ['night', 240], ['pre', 330], ['regular', 390], ['after', 240], ['night', 240]
    ];
    var bar = segs.map(function (s) { return '<i class="mr-seg mr-seg-' + s[0] + '" style="flex:' + s[1] + '"></i>'; }).join('');
    return '<section class="mr-card mr-clock" aria-label="US market session clock">' +
      '<div class="mr-clock-row">' +
        '<span class="mr-chip2 mr-sess s-none" id="mrSessChip"><i class="mr-dot"></i><span id="mrSessName">—</span></span>' +
        '<div class="mr-clock-time"><span class="mr-k">ET</span><b class="mono" id="mrEt">--:--:--</b><span class="mr-sub" id="mrEtDate"></span></div>' +
        '<div class="mr-clock-time"><span class="mr-k">KST</span><b class="mono" id="mrKst">--:--:--</b><span class="mr-sub" id="mrKstDate"></span></div>' +
        '<div class="mr-clock-next"><span class="mr-k" id="mrNextLab">' + T('다음 전환까지', 'Next change in') + '</span><b class="mono" id="mrCd">--:--:--</b><span class="mr-sub" id="mrNextAt"></span></div>' +
      '</div>' +
      '<div class="mr-track" role="img" aria-label="24h US session track">' + bar + '<span class="mr-mark" id="mrMark"></span></div>' +
      '<div class="mr-legend">' +
        '<span><i class="mr-dot mr-dot-night"></i>' + T('야간 선물 18–04 ET', 'Overnight 18–04 ET') + '</span>' +
        '<span><i class="mr-dot mr-dot-pre"></i>' + T('프리마켓 04–09:30', 'Pre 04–09:30') + '</span>' +
        '<span><i class="mr-dot mr-dot-regular"></i>' + T('정규장 09:30–16:00', 'Regular 09:30–16:00') + '</span>' +
        '<span><i class="mr-dot mr-dot-after"></i>' + T('애프터 16–20 ET', 'After 16–20 ET') + '</span>' +
        '<span class="mr-legend-kst">' + T('KST 08–18 / 18–23:30 / 23:30–06 / 06–10', 'KST 08–18 / 18–23:30 / 23:30–06 / 06–10') + '</span>' +
      '</div>' +
      '<p class="mr-desc" id="mrSessDesc"></p>' +
    '</section>';
  }
  function setText(id, txt) { var el = $(id); if (el && el.textContent !== txt) el.textContent = txt; }
  function updateClock() {
    if (!overlay || overlay.hidden) return;
    if (!$('mrSessName')) return;
    var st = sessionState(new Date());
    setText('mrSessName', st.name);
    setText('mrEt', st.etStr);
    setText('mrKst', st.kstStr);
    setText('mrEtDate', st.etDate);
    setText('mrKstDate', st.kstDate);
    setText('mrCd', st.cdStr);
    setText('mrNextAt', st.nextFull);
    setText('mrSessDesc', st.desc);
    var chip = $('mrSessChip');
    if (chip) chip.className = 'mr-chip2 mr-sess s-' + st.key;
    var mark = $('mrMark');
    if (mark) mark.style.left = (st.mins / 1440 * 100).toFixed(3) + '%';
  }
  function startClock() {
    stopClock();
    updateClock();
    clockTimer = setInterval(updateClock, 1000);
  }
  function stopClock() { if (clockTimer) { clearInterval(clockTimer); clockTimer = null; } }

  /* ----------------------------------------------------------- master view */
  function statCard(label, value, sub) {
    return '<div class="mr-stat"><span class="mr-k">' + esc(label) + '</span><b>' + esc(value) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
  }
  function accuracyHTML(acc) {
    if (!acc) return '';
    if (acc.status === 'baseline_day1' || acc.hit_rate_pct === null || acc.hit_rate_pct === undefined) {
      var msg = acc.message || T('기준일 — 내일부터 전일 예측 vs 실제 마감 비교가 표시됩니다.', 'Baseline day — the previous-day forecast vs actual comparison appears from tomorrow.');
      return '<section class="mr-card mr-acc mr-acc-base" id="mrAccuracy">' +
        '<div class="mr-h"><h3>🎯 ' + T('전일(T-1) 예측 적중 검증', 'Previous-day (T-1) forecast accuracy') + '</h3><span class="mr-pill">' + T('기준일 · Day 1', 'Baseline · Day 1') + '</span></div>' +
        '<p class="mr-acc-msg">📌 ' + esc(msg) + '</p>' +
        '<p class="mr-note">' + T('상태', 'Status') + ' <code>baseline_day1</code> · ' + T('기준 스냅샷', 'baseline snapshot') + ' ' + esc(acc.forecast_date || '') +
          ' → ' + T('목표 종가일', 'target date') + ' ' + esc(acc.target_date || '') + ' · ' + esc(acc.total_count || 0) + T('종목', ' tickers') + '</p>' +
      '</section>';
    }
    return '<section class="mr-card mr-acc mr-acc-ok" id="mrAccuracy">' +
      '<div class="mr-h"><h3>🎯 ' + T('전일(T-1) 예측 적중 검증', 'Previous-day (T-1) forecast accuracy') + '</h3><span class="mr-pill">' + esc(acc.forecast_date || '') + ' → ' + esc(acc.target_date || '') + '</span></div>' +
      '<div class="mr-stats">' +
        statCard(T('방향 적중률', 'Direction hit rate'), Number(acc.hit_rate_pct).toFixed(1) + '%', acc.direction_hits + ' / ' + acc.total_count) +
        statCard(T('평균 절대오차 ($)', 'MAE ($)'), '±$' + Number(acc.mae_usd).toFixed(2)) +
        statCard(T('평균 절대오차 (%p)', 'MAE (%p)'), '±' + Number(acc.mae_pct).toFixed(2) + '%p') +
        statCard(T('검증 종목', 'Verified'), intFmt(acc.total_count)) +
      '</div>' +
      (acc.message ? '<p class="mr-note">' + esc(acc.message) + '</p>' : '') +
    '</section>';
  }
  function summaryHTML(D) {
    var S = D.market_summary;
    var buy = (S && typeof S.buy === 'number' && isFinite(S.buy)) ? S.buy : null;
    var sell = (S && typeof S.sell === 'number' && isFinite(S.sell)) ? S.sell : null;
    var hasGauge = buy !== null && sell !== null;
    var assets = (Array.isArray(D.assets) ? D.assets : []).filter(function (a) {
      return a && typeof a.buy === 'number' && isFinite(a.buy) && typeof a.sell === 'number' && isFinite(a.sell);
    });
    var checkpoints = (Array.isArray(D.checkpoints) ? D.checkpoints : []).filter(function (c) {
      return c && (c.time_kst || c.event || c.action);
    });
    var h = '<section class="mr-card" id="mrSummary">';
    /* Public data/master-radar.json carries no owner-only buy/sell % payload (Polar AUP).
       When those private sections are absent, show a pointer to the owner mini-app. */
    if (!hasGauge && !assets.length && !checkpoints.length) {
      h += '<div class="mr-h"><h3>② ' + T('시장 종합 — 매수·매도 참고 %', 'Market composite — buy / sell reference %') + '</h3><span class="mr-pill">' + T('비공개', 'Private') + '</span></div>';
      h += '<p class="mr-acc-msg">🔒 ' + T('매수·매도 비중 게이지와 주요 자산 체크포인트는 대표님 전용 비공개 미니앱에서만 확인할 수 있습니다. 공개 페이지에는 SEC 공시·T+1 시장 예측·전일 적중률 검증 데이터만 게시됩니다.', 'The buy/sell weight gauge and key-asset checkpoints are available only in the owner\'s private mini-app. This public page carries only SEC filings, the T+1 market forecast and the previous-day accuracy check.') + '</p>';
      h += '<p class="mr-note"><a class="btn accent small mr-mini" href="' + MINI_APP_URL + '"><span aria-hidden="true">📱</span> <span>' + T('피클 미니앱 열기', 'Open Pickle mini-app') + '</span></a></p>';
      h += '</section>';
      return h;
    }
    h += '<div class="mr-h"><h3>② ' + T('시장 종합 — 매수·매도 참고 %', 'Market composite — buy / sell reference %') + '</h3><span class="mr-pill">' + T('비공개', 'Private') + '</span></div>';
    if (hasGauge) {
      var prev = (typeof S.prev_buy === 'number' && isFinite(S.prev_buy)) ? S.prev_buy : null;
      var delta = prev !== null ? buy - prev : null;
      h += '<div class="mr-gauge">';
      h += '<div class="mr-gauge-top"><span class="up">' + T('매수 참고', 'Buy ref') + ' <b>' + buy + '%</b></span><span class="down">' + T('매도·축소 참고', 'Sell / reduce ref') + ' <b>' + sell + '%</b></span></div>';
      h += '<div class="mr-gbar" role="img" aria-label="buy ' + buy + ' percent, sell ' + sell + ' percent"><i class="mr-gbuy" style="width:' + buy + '%"></i><i class="mr-gsell" style="width:' + sell + '%"></i>' + (prev !== null ? '<span class="mr-gprev" style="left:' + prev + '%" title="' + T('전일', 'Prev') + ' ' + prev + '%"></span>' : '') + '</div>';
      h += '<div class="mr-gfoot"><span>' + (delta !== null ? T('전일', 'Prev') + ' ' + prev + '% → ' + T('오늘', 'Today') + ' ' + buy + '% (' + (delta <= 0 ? '−' : '+') + Math.abs(delta) + '%p)' : T('오늘', 'Today') + ' ' + buy + '%') + '</span><span class="mono">' + esc(S.formula || '') + '</span></div>';
      h += '</div>';
      if (S.one_liner) h += '<p class="mr-one">' + esc(S.one_liner) + '</p>';
      if (Array.isArray(S.factors) && S.factors.length) {
        h += '<details class="mr-det"><summary>' + T('산정 요인 ' + S.factors.length + '개 (가중치 · 방향 · 근거)', S.factors.length + ' weighted factors (weight · direction · rationale)') + '</summary>';
        h += '<div class="mr-tw"><table class="mr-tbl"><thead><tr><th>' + T('요인', 'Factor') + '</th><th>' + T('가중치', 'Weight') + '</th><th>' + T('방향', 'Dir') + '</th><th>' + T('근거', 'Rationale') + '</th></tr></thead><tbody>';
        S.factors.forEach(function (f) {
          var cls = signClass(f.direction, 0.001);
          h += '<tr><td><b>' + esc(f.name) + '</b></td><td class="mono">' + f.weight + '</td><td class="mono ' + cls + '">' + (f.direction > 0 ? '+' : f.direction < 0 ? '−' : '') + Math.abs(f.direction).toFixed(2) + '</td><td>' + esc(f.basis) + '</td></tr>';
        });
        h += '</tbody></table></div></details>';
      }
    }
    if (assets.length) {
      h += '<h4 class="mr-h4">' + T('주요 자산 — 매수·매도 참고 % · 근거 · 체크포인트', 'Key assets — buy/sell reference % · rationale · checkpoint') + '</h4>';
      h += '<div class="mr-assets">';
      assets.forEach(function (a) {
        var cls = a.buy >= 55 ? 'up' : a.buy <= 45 ? 'down' : 'flat';
        h += '<article class="mr-asset">' +
          '<div class="mr-asset-h"><b>' + esc(a.name) + '</b><span class="mr-asset-pct"><span class="up">' + T('매수', 'Buy') + ' ' + a.buy + '%</span><span class="down">' + T('매도', 'Sell') + ' ' + a.sell + '%</span></span></div>' +
          '<div class="mr-ab"><i class="mr-ab-buy ' + cls + '" style="width:' + a.buy + '%"></i></div>' +
          '<p class="mr-asset-r"><span class="mr-k2">' + T('근거', 'Why') + '</span>' + esc(a.reason) + '</p>' +
          '<p class="mr-asset-c"><span class="mr-k2">' + T('체크포인트', 'Checkpoint') + '</span>' + esc(a.checkpoint) + '</p>' +
        '</article>';
      });
      h += '</div>';
    }
    if (checkpoints.length) {
      h += '<details class="mr-det"><summary>' + T('변동성 체크포인트 ' + checkpoints.length + '건', checkpoints.length + ' volatility checkpoints') + '</summary>';
      h += '<div class="mr-tw"><table class="mr-tbl"><thead><tr><th>' + T('시점(KST)', 'When (KST)') + '</th><th>' + T('이벤트', 'Event') + '</th><th>' + T('기대변동 1일 σ', 'Expected 1d σ') + '</th><th>' + T('상방/하방 레벨', 'Levels') + '</th><th>' + T('대응(참고)', 'Playbook (ref)') + '</th></tr></thead><tbody>';
      checkpoints.forEach(function (c) {
        h += '<tr><td class="mono mr-nowrap">' + esc(c.time_kst) + '</td><td>' + esc(c.event) + '</td><td class="mono">' + esc(c.sigma) + '</td><td>' + esc(c.levels) + '</td><td>' + esc(c.action) + '</td></tr>';
      });
      h += '</tbody></table></div></details>';
    }
    h += '</section>';
    return h;
  }
  function fmtAssetPrice(v, a) {
    if (v === null || v === undefined || isNaN(Number(v))) return '—';
    var n = Number(v), dec = (a && a.dec != null) ? a.dec : 2, unit = a && a.unit;
    if (unit === 'usd') return '$' + n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    if (unit === 'yield') return n.toFixed(dec) + '%';
    return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  function fmtAssetAmt(v, a) {
    var dec = (a && a.dec != null) ? a.dec : 2, unit = a && a.unit;
    if (unit === 'usd') return '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    if (unit === 'yield') return Number(v).toFixed(dec) + '%p';
    if (unit === 'pt') return Number(v).toFixed(dec) + ' pt';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  function forecast22HTML(fc) {
    if (!fc || !fc.assets || !fc.assets.length) return '';
    var h = '<section class="mr-card" id="mrF22"><div class="mr-h"><h3>📌 ' + T('주요 22개 자산 T+1(12/22 화) 예측', '22 key assets · T+1 (Dec 22) forecast') + '</h3><span class="mr-sub2">' + esc(fc.as_of || '') + '</span></div><div class="mr-f22">';
    fc.assets.forEach(function (a) {
      var up = a.pct >= 0, cls = up ? 'up' : 'down';
      var tgt = (a.target !== null && a.target !== undefined) ? a.target : (a.base + a.amt);
      h += '<article class="mr-f22c">' +
        '<div class="mr-f22-h"><b>' + esc(a.nm) + '</b> <span class="mr-tk">' + esc(a.tk) + '</span><span class="mr-f22-pct ' + cls + ' mono">' + (up ? '+' : '−') + Math.abs(a.pct).toFixed(1) + '%</span></div>' +
        '<div class="mr-f22-px mono">' + fmtAssetPrice(a.base, a) + ' → ' + fmtAssetPrice(tgt, a) + ' <span class="' + cls + '">(' + (a.amt >= 0 ? '+' : '−') + fmtAssetAmt(Math.abs(a.amt), a) + ', ' + (up ? '+' : '−') + Math.abs(a.pct).toFixed(1) + '%)</span></div>' +
        '<p class="mr-f22-w">' + esc(a.why || '') + '</p>' +
      '</article>';
    });
    h += '</div>';
    if (fc.note) h += '<p class="mr-note">' + esc(fc.note) + '</p>';
    h += '</section>';
    return h;
  }
  function namePrimary(r) { return isKo() ? (r.ko || r.nm || r.t) : (r.nm || r.ko || r.t); }
  function prevCheckHTML(r) {
    if (r.prev_actual_price === null || r.prev_actual_price === undefined) {
      return '<span class="mr-prev-na">' + T('기준일 · 내일부터', 'baseline · from tomorrow') + '</span>';
    }
    var hit = r.hit === true;
    var txt = T('전일 예측', 'Prev') + ' $' + fmt2(r.prev_forecast_price) + ' (' + fmtSignedPct(r.prev_forecast_pct, 1) + ') vs ' +
      T('실제', 'actual') + ' $' + fmt2(r.prev_actual_price) + ' (' + fmtSignedPct(r.prev_actual_pct, 1) + ')' +
      ' · ' + T('오차', 'err') + ' ±$' + fmt2(Math.abs(r.diff_usd)) + ' (±' + Math.abs(Number(r.diff_pct)).toFixed(1) + '%p) · ' +
      '<b class="' + (hit ? 'mr-hit' : 'mr-miss') + '">' + (hit ? '✅ ' + T('적중', 'Hit') : '❌ ' + T('빗나감', 'Miss')) + '</b>';
    return '<span class="mr-prev-txt mono">' + txt + '</span>';
  }
  function fcRowHTML(r, i, secMap) {
    var cls = signClass(r.p, 0.049);
    var arrow = cls === 'up' ? '▲' : cls === 'down' ? '▼' : '■';
    var secLabel = isKo() ? (secMap[r.sec] || r.sec) : r.sec;
    var px = '<div class="mr-px mono">$' + fmt2(r.b) + ' → $' + fmt2(r.tg) + '</div>' +
      '<div class="mr-chg ' + cls + ' mono">' + arrow + ' ' + (r.a >= 0 ? '+$' : '−$') + fmt2(Math.abs(r.a)) + ' (' + fmtSignedPct(r.p, 1) + ')</div>';
    return '<tr class="mr-fcr" data-i="' + i + '" tabindex="0">' +
      '<td><div class="mr-name"><b>' + esc(namePrimary(r)) + '</b> <span class="mr-tk">' + esc(r.t) + '</span></div><div class="mr-sub2">' + esc(secLabel) + ' · ' + T('비중', 'wt') + ' ' + Number(r.w).toFixed(2) + '%</div></td>' +
      '<td>' + px + '</td>' +
      '<td class="mono mr-num">' + Math.round(r.c) + '%</td>' +
      '<td class="mono mr-num">' + Math.round(r.pu) + '%</td>' +
      '<td class="mono mr-num ' + signClass(r.wa, 0.049) + '">' + fmtSignedPct(r.wa, 1) + '</td>' +
      '<td class="mono mr-num ' + signClass(r.mr, 0.049) + '">' + fmtSignedPct(r.mr, 1) + '</td>' +
      '<td class="mono mr-num ' + signClass(r.cp, 0.049) + '">' + fmtSignedPct(r.cp, 1) + '</td>' +
      '<td class="mr-prev">' + prevCheckHTML(r) + '</td>' +
    '</tr>';
  }
  function forecastHTML(D) {
    return '<section class="mr-card mr-fc-sec" id="mrFcSec">' +
      '<div class="mr-h"><h3>③ ' + T('S&amp;P 500 전종목(503) T+1(12/22 화) 예측', 'S&amp;P 500 full universe (503) · T+1 (Dec 22) forecast') + '</h3>' +
        '<span class="mr-sub2">' + T('기준 12/18 종가 → 예상 12/22 종가', 'base Dec 18 close → Dec 22 close') + '</span></div>' +
      '<p class="mr-legend-line">' + T('행 형식: 종목명 / 기준→예상가 (±$, ±%) / 콜옵션 % / 풋옵션 % / 전쟁 % / 물가·금리 % / 기업·정책 % — 행을 누르면 근거가 펼쳐집니다.',
        'Row format: name / base→target (±$, ±%) / call % / put % / war % / inflation·rates % / corp·policy % — tap a row to expand the rationale.') + '</p>' +
      '<div class="mr-tools">' +
        '<input id="mrQ" class="mr-input" type="search" placeholder="' + T('티커·종목명·업종 검색 (NVDA, 엔비디아, 에너지…)', 'Search ticker, name, sector (NVDA, energy…)') + '" autocomplete="off" spellcheck="false">' +
        '<select id="mrSort" class="mr-select" aria-label="' + T('정렬', 'Sort') + '">' +
          '<option value="up">' + T('▲ 상승 순 (예상 +%)', '▲ Gainers first (+%)') + '</option>' +
          '<option value="down">' + T('▼ 하락 순 (예상 −%)', '▼ Losers first (−%)') + '</option>' +
          '<option value="weight">' + T('비중 순 (S&amp;P 가중)', 'Weight (S&amp;P weight)') + '</option>' +
          '<option value="ticker">' + T('티커 순 (A→Z)', 'Ticker (A→Z)') + '</option>' +
        '</select>' +
        '<span id="mrCount" class="mr-count"></span>' +
      '</div>' +
      '<div class="mr-chips" id="mrChips"></div>' +
      '<div class="mr-tw"><table class="mr-tbl mr-fct"><thead><tr>' +
        '<th>' + T('종목명', 'Name') + '</th>' +
        '<th>' + T('기준→예상가 (±$, ±%)', 'Base → target (±$, ±%)') + '</th>' +
        '<th class="mr-num">' + T('콜옵션 %', 'Call %') + '</th>' +
        '<th class="mr-num">' + T('풋옵션 %', 'Put %') + '</th>' +
        '<th class="mr-num">' + T('전쟁 %', 'War %') + '</th>' +
        '<th class="mr-num">' + T('물가·금리 %', 'Inflation·rates %') + '</th>' +
        '<th class="mr-num">' + T('기업·정책 %', 'Corp·policy %') + '</th>' +
        '<th>' + T('전일 검증', 'Prev-day check') + '</th>' +
      '</tr></thead><tbody id="mrRows"></tbody></table></div>' +
    '</section>';
  }
  function chipsHTML(D) {
    var h = '<button type="button" class="mr-chipbtn" data-sector="all">' + T('전체', 'All') + ' <span>' + D.count + '</span></button>';
    (D.sectors || []).forEach(function (s) {
      h += '<button type="button" class="mr-chipbtn" data-sector="' + esc(s.key) + '">' + esc(isKo() ? s.ko : s.key) + ' <span>' + s.count + '</span></button>';
    });
    return h;
  }
  function renderFcRows() {
    if (!masterData || !masterData.sp500) return;
    var D = masterData.sp500, secMap = D.sector_ko || {};
    var q = String(fcState.q || '').trim().toLowerCase();
    var sec = fcState.sector, sort = fcState.sort;
    var list = [];
    for (var i = 0; i < D.rows.length; i++) {
      var r = D.rows[i];
      if (sec !== 'all' && r.sec !== sec) continue;
      if (q) {
        var hay = (r.t + ' ' + r.nm + ' ' + r.ko + ' ' + r.sub + ' ' + r.sec + ' ' + (secMap[r.sec] || '')).toLowerCase();
        if (hay.indexOf(q) < 0) continue;
      }
      list.push(i);
    }
    if (sort === 'up') list.sort(function (a, b) { return (D.rows[b].p - D.rows[a].p) || (D.rows[b].w - D.rows[a].w); });
    else if (sort === 'down') list.sort(function (a, b) { return (D.rows[a].p - D.rows[b].p) || (D.rows[b].w - D.rows[a].w); });
    else if (sort === 'weight') list.sort(function (a, b) { return D.rows[b].w - D.rows[a].w; });
    else if (sort === 'ticker') list.sort(function (a, b) { return D.rows[a].t < D.rows[b].t ? -1 : D.rows[a].t > D.rows[b].t ? 1 : 0; });
    var html = '';
    for (var k = 0; k < list.length; k++) html += fcRowHTML(D.rows[list[k]], list[k], secMap);
    var tbody = $('mrRows');
    if (tbody) tbody.innerHTML = html || '<tr><td colspan="8" class="mr-empty">' + T('검색 결과가 없습니다.', 'No matches.') + '</td></tr>';
    setText('mrCount', T('표시', 'Showing') + ' ' + list.length + ' / ' + D.count + T('종목', ' tickers'));
    var chips = $('mrChips');
    if (chips) {
      Array.prototype.forEach.call(chips.querySelectorAll('button[data-sector]'), function (b) {
        b.classList.toggle('active', b.getAttribute('data-sector') === sec);
      });
    }
    fcState.open = null;
  }
  function bindForecast() {
    var qEl = $('mrQ'), sEl = $('mrSort'), chips = $('mrChips'), rows = $('mrRows');
    if (!qEl || !sEl || !chips || !rows) return;
    qEl.value = fcState.q;
    sEl.value = fcState.sort;
    qEl.addEventListener('input', function () {
      fcState.q = this.value;
      if (fcState.qTimer) clearTimeout(fcState.qTimer);
      fcState.qTimer = setTimeout(renderFcRows, 90);
    });
    sEl.addEventListener('change', function () { fcState.sort = this.value; renderFcRows(); });
    chips.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-sector]') : null;
      if (!b) return;
      fcState.sector = b.getAttribute('data-sector');
      renderFcRows();
    });
    rows.addEventListener('click', function (e) {
      var tr = e.target.closest ? e.target.closest('tr.mr-fcr') : null;
      if (!tr) return;
      toggleRowDetail(tr);
    });
    rows.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var tr = e.target.closest ? e.target.closest('tr.mr-fcr') : null;
      if (!tr) return;
      e.preventDefault();
      toggleRowDetail(tr);
    });
  }
  function toggleRowDetail(tr) {
    var rows = $('mrRows'); if (!rows || !masterData) return;
    var i = +tr.getAttribute('data-i');
    var next = tr.nextElementSibling;
    var wasOpen = next && next.classList && next.classList.contains('mr-detail');
    var old = rows.querySelector('tr.mr-detail');
    if (old) old.parentNode.removeChild(old);
    if (wasOpen) { fcState.open = null; return; }
    fcState.open = i;
    var r = masterData.sp500.rows[i];
    var det = document.createElement('tr');
    det.className = 'mr-detail';
    det.innerHTML = '<td colspan="8"><div class="mr-det-box">' +
      '<p><b>' + esc(namePrimary(r)) + ' (' + esc(r.t) + ')</b> · ' + esc(r.sub) + ' · β ' + Number(r.bt).toFixed(2) + ' · 1σ ' + Number(r.sg).toFixed(2) + '% · 52주 ' + fmt2(r.lo) + '–' + fmt2(r.hi) + ' (' + Number(r.ps).toFixed(0) + '%) · 5/10/20일 ' + fmtSignedPct(r.r5, 2) + ' / ' + fmtSignedPct(r.r10, 2) + ' / ' + fmtSignedPct(r.r20, 2) + '</p>' +
      '<p class="mr-why">' + esc(r.rs) + '</p>' +
      (r.prev_actual_price !== null && r.prev_actual_price !== undefined ? '<p class="mr-why">' + prevCheckHTML(r) + '</p>' : '') +
    '</div></td>';
    tr.parentNode.insertBefore(det, tr.nextSibling);
  }
  function masterFooter(meta) {
    var src = (meta.sources || []).map(function (s) {
      return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.label) + '</a>';
    }).join(' · ');
    return '<p class="mr-foot">' + esc(meta.disclaimer || '') + (src ? ' · ' + T('데이터', 'Data') + ': ' + src : '') + '</p>';
  }
  function renderMaster(D) {
    var body = $('fdwMrBody');
    if (!body) return;
    var html = clockHTML();
    html += summaryHTML(D);
    html += accuracyHTML(D.accuracy_summary || (D.sp500 && D.sp500.accuracy_summary));
    html += forecast22HTML(D.forecast22);
    html += forecastHTML(D.sp500);
    html += masterFooter(D.meta || {});
    body.innerHTML = html;
    var chips = $('mrChips');
    if (chips) chips.innerHTML = chipsHTML(D.sp500);
    bindForecast();
    renderFcRows();
    startClock();
  }

  /* -------------------------------------------------------------- pro view */
  function renderPro(P) {
    var body = $('fdwMrBody');
    if (!body) return;
    var V = P.volatility || {}, F = P.filings || {}, M = P.macro || {}, meta = P.meta || {};
    var html = clockHTML();
    html += '<section class="mr-card mr-notice" id="mrProNotice">' +
      '<b>' + esc(meta.notice_en || 'Public data & statistical volatility indicators only — not investment advice.') + '</b>' +
      '<span>' + esc(meta.notice_ko || '') + '</span>' +
      '<small>' + esc(meta.universe || '') + ' · ' + esc(meta.base_date || '') + '</small>' +
    '</section>';
    html += '<section class="mr-card" id="mrVol">' +
      '<div class="mr-h"><h3>' + T('S&amp;P 500 변동성 통계 스냅샷', 'S&amp;P 500 volatility statistics snapshot') + '</h3><span class="mr-sub2">' + T('기준', 'base') + ' ' + esc(meta.base_date || '') + '</span></div>' +
      '<div class="mr-stats">' +
        statCard(T('대상 종목', 'Constituents'), V.count != null ? intFmt(V.count) : '—') +
        statCard(T('평균 1일 σ', 'Avg 1-day σ'), '±' + V.avg_sigma1d + '%') +
        statCard(T('중앙값 1일 σ', 'Median 1-day σ'), '±' + V.median_sigma1d + '%') +
        statCard(T('1일 σ 범위', '1-day σ range'), '±' + V.min_sigma1d + '–' + V.max_sigma1d + '%') +
        statCard(T('평균 베타', 'Avg beta'), String(V.avg_beta)) +
        statCard(T('평균 20일 실현변동성', 'Avg 20d realized vol'), V.avg_vol20 + '%') +
        statCard(T('평균 60일 실현변동성', 'Avg 60d realized vol'), V.avg_vol60 + '%') +
      '</div>';
    html += '<h4 class="mr-h4">' + T('1일 변동성(σ) 분포', '1-day σ distribution') + '</h4><div class="mr-bins">';
    var maxc = 0;
    (V.bins || []).forEach(function (b) { if (b.count > maxc) maxc = b.count; });
    (V.bins || []).forEach(function (b) {
      html += '<div class="mr-bin"><span class="mr-bin-lab mono">' + esc(b.label) + '</span><div class="mr-bin-bar"><i style="width:' + (maxc ? (b.count / maxc * 100) : 0) + '%"></i></div><span class="mr-bin-val mono">' + b.count + ' (' + b.pct + '%)</span></div>';
    });
    html += '</div>';
    html += '<h4 class="mr-h4">' + T('섹터별 평균 변동성 (11 GICS)', 'Sector average volatility (11 GICS)') + '</h4>';
    html += '<div class="mr-tw"><table class="mr-tbl"><thead><tr><th>' + T('섹터', 'Sector') + '</th><th>' + T('종목', 'N') + '</th><th>' + T('평균 1일 σ', 'Avg 1d σ') + '</th><th>' + T('평균 베타', 'Avg β') + '</th><th>' + T('평균 20일 변동성', 'Avg 20d vol') + '</th></tr></thead><tbody>';
    (V.sectors || []).forEach(function (s) {
      html += '<tr><td><b>' + esc(isKo() ? s.ko : s.key) + '</b></td><td class="mono">' + s.count + '</td><td class="mono">±' + s.avg_sigma1d + '%</td><td class="mono">' + s.avg_beta + '</td><td class="mono">' + s.avg_vol20 + '%</td></tr>';
    });
    html += '</tbody></table></div>';
    html += '<h4 class="mr-h4">' + T('1일 변동성 상위 15종목 (통계적 변동성 지표)', 'Top 15 by 1-day σ (statistical volatility indicator)') + '</h4>';
    html += '<div class="mr-tw"><table class="mr-tbl"><thead><tr><th>' + T('종목', 'Ticker') + '</th><th>' + T('섹터', 'Sector') + '</th><th>' + T('1일 σ', '1d σ') + '</th><th>β</th><th>' + T('20일 변동성', '20d vol') + '</th><th>' + T('60일 변동성', '60d vol') + '</th><th>' + T('52주 위치', '52w pos') + '</th><th>' + T('비중', 'Weight') + '</th></tr></thead><tbody>';
    (V.top_vol || []).forEach(function (r) {
      html += '<tr><td><b>' + esc(r.t) + '</b> <span class="mr-sub2">' + esc(r.ko) + '</span></td><td>' + esc(r.sec) + '</td><td class="mono">±' + Number(r.sg).toFixed(2) + '%</td><td class="mono">' + Number(r.bt).toFixed(2) + '</td><td class="mono">' + Number(r.v20).toFixed(1) + '%</td><td class="mono">' + Number(r.v60).toFixed(1) + '%</td><td class="mono">' + Number(r.ps).toFixed(0) + '%</td><td class="mono">' + Number(r.w).toFixed(2) + '%</td></tr>';
    });
    html += '</tbody></table></div>';
    html += '<p class="mr-note">' + esc(V.method || '') + '</p></section>';

    html += '<section class="mr-card" id="mrMacro">' +
      '<div class="mr-h"><h3>' + T('거시 · 시장 통계 스냅샷 (공개 데이터)', 'Macro & market statistics snapshot (public data)') + '</h3><span class="mr-sub2">' + esc(M.as_of_kst || '') + '</span></div>' +
      '<div class="mr-idx">';
    (M.indices || []).forEach(function (it) {
      var cls = it.dir === 'up' ? 'up' : it.dir === 'down' ? 'down' : 'flat';
      html += '<div class="mr-idxc"><span class="mr-k">' + esc(it.symbol) + '</span><b class="mono">' + esc(it.value) + '</b><span class="' + cls + ' mono">' + esc(it.change || '') + '</span><small>' + esc(it.name || '') + '</small></div>';
    });
    html += '</div><h4 class="mr-h4">' + T('12/18 S&amp;P 500 섹터 등락 (공개 종가)', 'Dec 18 S&amp;P 500 sector moves (public close)') + '</h4><div class="mr-chips">';
    (M.breadth_sectors || []).forEach(function (s) {
      var cls = s.pct >= 0 ? 'up' : 'down';
      html += '<span class="mr-chip2 ' + cls + '">' + esc(isKo() ? s.ko : s.en) + ' ' + fmtSignedPct(s.pct, 2) + '</span>';
    });
    html += '</div></section>';

    html += '<section class="mr-card" id="mrFilings">' +
      '<div class="mr-h"><h3>' + T('SEC Form D 공시 통계 (공개 EDGAR)', 'SEC Form D filing statistics (public EDGAR)') + '</h3><span class="mr-sub2">' + esc(F.window_start || '') + ' ~ ' + esc(F.window_end || '') + '</span></div>' +
      '<div class="mr-stats">' +
        statCard(T('총 공시', 'Filings'), F.filings_total != null ? intFmt(F.filings_total) : '—') +
        statCard(T('신규', 'New'), F.new_filings != null ? intFmt(F.new_filings) : '—') +
        statCard(T('정정', 'Amendments'), F.amendments != null ? intFmt(F.amendments) : '—') +
        statCard(T('신생 운용사', 'First-time managers'), F.emerging_managers != null ? intFmt(F.emerging_managers) : '—') +
        statCard(T('신고 모집액', 'Stated capital'), money(F.stated_capital)) +
        statCard(T('중앙값 모집액', 'Median offering'), money(F.median_offering)) +
      '</div>' +
      '<div class="mr-tw" style="margin-top:12px"><table class="mr-tbl"><thead><tr><th>' + T('전략', 'Strategy') + '</th><th>' + T('건수', 'Filings') + '</th><th>' + T('모집액', 'Capital') + '</th></tr></thead><tbody>';
    (F.by_strategy || []).forEach(function (s) {
      html += '<tr><td>' + esc(s.label) + '</td><td class="mono">' + s.count + '</td><td class="mono">' + money(s.capital) + '</td></tr>';
    });
    html += '</tbody></table></div>';
    if (F.trend && F.trend.length) {
      var maxt = 0;
      F.trend.forEach(function (t) { if (t.filings > maxt) maxt = t.filings; });
      html += '<h4 class="mr-h4">' + T('일별 Form D 공시 건수', 'Daily Form D filings') + '</h4><div class="mr-bins">';
      F.trend.forEach(function (t) {
        html += '<div class="mr-bin"><span class="mr-bin-lab mono">' + esc(String(t.date).slice(5)) + '</span><div class="mr-bin-bar"><i style="width:' + (maxt ? (t.filings / maxt * 100) : 0) + '%"></i></div><span class="mr-bin-val mono">' + t.filings + '</span></div>';
      });
      html += '</div>';
    }
    html += '<p class="mr-note">' + esc(F.disclaimer || '') + '</p></section>';
    html += '<p class="mr-foot"><b>' + esc(meta.notice_en || '') + '</b> ' + esc(meta.disclaimer || '') + '</p>';
    body.innerHTML = html;
    startClock();
  }

  /* ------------------------------------------------------------------ init */
  function init() {
    /* No auto popup on load (no ?master=1 / #master trigger): login is opened
       only from the top-right button (or a 3-tap on the header logo). */
    refreshRole();
    updateLoginButton();
    bindBrandTap();
    document.addEventListener('fdw:lang', function () {
      updateRadarMenus();
      if (view === 'master' && masterData) renderMaster(masterData);
      else if (view === 'pro' && proData) renderPro(proData);
    });
    document.addEventListener('fdw:plan', function () { refreshRole(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
