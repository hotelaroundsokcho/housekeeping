/* ============================================================
 * auth.js v32 — 로그인 · 가입 신청 · 승인 · 임시 비밀번호 강제 변경 · 활동 기록 UI
 * index.html 에서 app.js 보다 먼저 로드한다.
 * app.js 의 전역(S, go, logout, api, showLoad, hideLoad, $)을 호출 시점에 참조한다.
 * ============================================================ */
(function () {
  'use strict';

  var KEY = 'hk_auth';
  var A = window.AUTH = {
    st: { token: '', exp: 0, id: '', name: '', role: '', isOwner: false, rank: '', canApprove: false, mustChange: false },
    pending: 0,
    tab: 'login'
  };
  var pollTimer = null;
  var denying = false;

  /* ── 저장소 (접근 불가 환경 대비 try/catch) ── */
  function lsGet() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function lsSet(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  function lsDel() { try { localStorage.removeItem(KEY); } catch (e) {} }
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }

  /* ── 암호화: 비밀번호는 평문으로 전송하지 않고 아이디를 섞어 SHA-256 ── */
  A.sha = async function (s) {
    if (!(window.crypto && window.crypto.subtle)) throw new Error('이 브라우저는 지원되지 않습니다 / Browser not supported');
    var buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  };
  A.pre = function (id, pw) { return A.sha('hk:' + String(id).toLowerCase() + ':' + pw); };

  /* ── 출근 명단 연동 결과 안내 (서버 응답의 att). 연동 미설정(ATT_BOOK_ID_NOT_SET)이면 아무것도 보이지 않는다 ── */
  function devNotice(dev) {
    if (!dev) return;
    if (dev.ok === false) {
      alert(dev.code === 'DEV_NOT_LINKED'
        ? '출근 명단 연결이 끝나지 않아 폰 등록을 보류했습니다.\n연결한 뒤 \'기기 요청\' 탭에서 승인하세요.\n(계정 처리는 완료되었습니다)'
        : '폰 등록에 실패했습니다 (' + (dev.code || '알 수 없음') + ').\n\'기기 요청\' 탭에서 다시 승인하세요.\n(계정 처리는 완료되었습니다)');
    } else if (dev.state === 'APPROVED' && dev.replaced) {
      alert('이 메이드의 기존 승인 폰이 가입 때 보낸 폰으로 교체되었습니다.');
    }
  }
  function attNotice(att) {
    if (!att || att.ok !== false || att.code === 'ATT_BOOK_ID_NOT_SET') return;
    var msg;
    if (att.code === 'ATT_NAME_EXISTS') msg = '출근 명단에 같은 이름의 메이드가 이미 있어 새로 만들지 않았습니다.\n같은 사람이면 목록의 \'기존 출근 명단과 연결\' 을 누르세요.\n(계정 처리는 완료되었습니다)';
    else if (att.code === 'ATT_UNAVAILABLE') msg = '출근 시스템에 연결하지 못했습니다. 계정 처리는 완료되었습니다.\n잠시 후 목록의 \'출근 명단 연동\' 을 눌러 다시 시도하세요.';
    else msg = '출근 명단 연동에 실패했습니다 (' + (att.code || '알 수 없음') + '). 계정 처리는 완료되었습니다.\n목록의 \'출근 명단 연동\' 으로 다시 시도하세요.';
    alert(msg);
  }

  /* ── api() 연동 (app.js 의 api 에서 호출) ── */
  A.decorate = function (p) {
    var q = Object.assign({}, p);
    if (A.st.token && !q.token) q.token = A.st.token;
    return q;
  };
  A.denied = function () {
    if (denying) return;
    denying = true;
    A.clear();
    try { logout(); } catch (e) {}
    setTimeout(function () { denying = false; A.msg('세션이 만료되었습니다. 다시 로그인하세요 / Session expired', 'err'); }, 0);
  };
  A.clear = function () {
    A.lastRole = A.st && A.st.role || A.lastRole || '';
    A.st = { token: '', exp: 0, id: '', name: '', role: '', isOwner: false, rank: '', canApprove: false, mustChange: false };
    A.pending = 0;
    var fc = document.getElementById('authForce'); if (fc) fc.parentNode.removeChild(fc);
    lsDel();
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  };
  /* logout() 시작부에서 호출: 서버 세션 폐기 후 화면 초기화 */
  A.onLogout = function () {
    var tok = A.st.token;
    var role = A.st.role || A.lastRole || '';
    var why = A.reason || '';
    A.reason = '';
    if (tok) { try { api({ action: 'logout', token: tok }); } catch (e) {} }
    A.clear();
    A.unmount();
    A.lastRole = '';
    /* 직원(메이드 제외)이 로그아웃·만료되면 직원 포털로 보낸다. 주소에 ?direct=1 이 있으면 이 화면의 로그인을 그대로 쓴다(비상 접속). */
    if (role && role !== 'maid' && window.HaBridge && window.HaBridge.toPortal(why)) return;
    setTimeout(function () { A.showLogin('login'); }, 0);
  };

  /* ── DOM 헬퍼 ── */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') el.className = attrs[k];
      else if (k === 'text') el.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  /* ── 몽골어 병기 (한국어 / English / Монгол). 몽골어는 현장 확인 전 초안 ── */
  var MN = {
  "8자 이상 / 8+ characters": "8-аас дээш тэмдэгт",
  "가입 신청 / Request access": "Бүртгүүлэх хүсэлт илгээх",
  "가입 신청 / Sign up": "Бүртгүүлэх",
  "가입 신청이 접수되었습니다. 승인 후 로그인할 수 있습니다. / Request received. Sign in after approval.": "Хүсэлт хүлээн авлаа. Зөвшөөрсний дараа нэвтэрнэ үү.",
  "로그인 / Sign in": "Нэвтрэх",
  "로그인 실패 / Sign-in failed": "Нэвтэрч чадсангүй",
  "모든 항목을 입력하세요 / Fill in all fields": "Бүх талбарыг бөглөнө үү",
  "변경 실패 / Failed": "Өөрчилж чадсангүй",
  "본명 / Full name": "Бүтэн нэр",
  "비밀번호 / Password": "Нууц үг",
  "비밀번호 변경 / Change password": "Нууц үг солих",
  "비밀번호 확인 / Confirm password": "Нууц үгээ давтан оруулна уу",
  "비밀번호 확인 / Confirm": "Нууц үг давтах",
  "비밀번호 확인이 일치하지 않습니다 / Passwords do not match": "Нууц үг таарахгүй байна",
  "비밀번호는 8자 이상이어야 합니다 / Password must be 8+ characters": "Нууц үг 8-аас дээш тэмдэгттэй байх ёстой",
  "비밀번호에 아이디를 포함할 수 없습니다 / Must not contain the ID": "Нууц үгэнд нэвтрэх нэрийг оруулж болохгүй",
  "비밀번호에 아이디를 포함할 수 없습니다 / Password must not contain the ID": "Нууц үгэнд нэвтрэх нэрийг оруулж болохгүй",
  "새 비밀번호 (8자 이상) / New password": "Шинэ нууц үг (8-аас дээш тэмдэгт)",
  "새 비밀번호 확인 / Confirm": "Шинэ нууц үг давтах",
  "새 비밀번호 확인이 일치하지 않습니다 / Passwords do not match": "Шинэ нууц үг таарахгүй байна",
  "새 비밀번호는 8자 이상이어야 합니다 / 8+ characters": "Шинэ нууц үг 8-аас дээш тэмдэгттэй байх ёстой",
  "신청 실패 / Failed": "Хүсэлт илгээж чадсангүй",
  "지금 쓰는 이 폰으로 신청하세요. 승인되면 이 폰이 출근에 사용됩니다. / Apply from the phone you will use. After approval, this phone is used for check-in.": "Өөрийн ашиглах утсаараа хүсэлт илгээнэ үү. Зөвшөөрсний дараа энэ утсаар ирцээ бүртгүүлнэ.",
  "신청 후 관리자 승인이 완료되어야 이용할 수 있습니다. / You can sign in after approval.": "Хүсэлт илгээсний дараа менежер зөвшөөрөх хүртэл нэвтэрч болохгүй.",
  "아이디 / ID (영문 소문자·숫자·_ 4~20)": "Нэвтрэх нэр (жижиг латин үсэг, тоо, _ ; 4–20)",
  "아이디 / ID": "Нэвтрэх нэр",
  "아이디는 영문 소문자·숫자·밑줄 4~20자입니다 / ID: 4-20 chars (a-z, 0-9, _)": "Нэвтрэх нэр: жижиг латин үсэг, тоо, _ ; 4–20 тэмдэгт",
  "아이디와 비밀번호를 입력하세요 / Enter ID and password": "Нэвтрэх нэр, нууц үгээ оруулна уу",
  "임시 비밀번호 / Temporary password": "Түр нууц үг",
  "임시 비밀번호를 입력하세요 / Enter the temporary password": "Түр нууц үгээ оруулна уу",
  "임시 비밀번호와 다른 비밀번호를 입력하세요 / Must differ from the temporary password": "Түр нууц үгээс өөр нууц үг оруулна уу"
};
  var MN_SRV = {
  "이미 사용 중인 아이디입니다": "Энэ нэвтрэх нэр аль хэдийн ашиглагдаж байна",
  "이미 등록된 이름입니다. 관리자에게 문의하세요": "Энэ нэр бүртгэгдсэн байна. Менежертэй холбогдоно уу",
  "사용할 수 없는 아이디입니다": "Энэ нэвтрэх нэрийг ашиглах боломжгүй"
};
  function tr(s) { var m = MN[s]; return m ? s + ' / ' + m : s; }
  function trSrv(s) { var m = MN_SRV[String(s || '').trim()]; return m ? s + ' / ' + m : s; }

  /* 승인 기기 확인용 값: 출근앱과 같은 도메인이라 같은 저장 키를 공유한다. 서버에는 이 값의 해시만 남는다. */
  A.devToken = function () {
    try {
      var v = localStorage.getItem('attn_device_token');
      if (v && /^[A-Za-z0-9_\-]{8,64}$/.test(v)) return v;
      v = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : (Date.now() + '-' + Math.random().toString(16).slice(2));
      localStorage.setItem('attn_device_token', v); return v;
    } catch (e) { return ''; }
  };

  function busy(on, msg) {
    if (on && typeof showLoad === 'function') showLoad(msg || '처리 중...');
    if (!on && typeof hideLoad === 'function') hideLoad();
  }

  /* ── 스타일 ── */
  function injectCss() {
    if (document.getElementById('authCss')) return;
    var css = '' +
      '#maidPwBtn{display:none!important}' +
      '.auth-tabs{display:flex;gap:6px;margin-bottom:14px}' +
      '.auth-tab{flex:1;padding:9px 0;border-radius:10px;border:1px solid var(--border);background:var(--surface2);color:var(--text2);font-size:13px;cursor:pointer}' +
      '.auth-tab.on{border-color:var(--accent);color:var(--text);background:var(--surface)}' +
      '.auth-note{font-size:11.5px;color:var(--text2);line-height:1.5;margin:2px 0 12px}' +
      '.auth-msg{min-height:18px;font-size:12.5px;margin-top:10px}' +
      '.auth-msg.err{color:#ef4444}.auth-msg.ok{color:#4ade80}.auth-msg.info{color:#f59e0b}' +
      '#authFab{position:fixed;left:12px;bottom:12px;z-index:900;width:40px;height:40px;border-radius:50%;border:1px solid var(--border);background:var(--surface);color:var(--text);font-size:18px;cursor:pointer;display:none;align-items:center;justify-content:center}' +
      '#authFab .bd{position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;border-radius:9px;background:#ef4444;color:#fff;font-size:11px;line-height:18px;text-align:center;padding:0 4px}' +
      '#authPanel{position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.6);display:none;align-items:flex-end;justify-content:center}' +
      '#authPanel.open{display:flex}' +
      '.auth-sheet{background:var(--surface);border:1px solid var(--border);border-radius:16px 16px 0 0;width:100%;max-width:520px;max-height:86vh;overflow:auto;padding:16px}' +
      '.auth-sheet h3{margin:0 0 4px;font-size:16px;color:var(--text)}' +
      '.auth-sub{font-size:12px;color:var(--text2);margin-bottom:12px}' +
      '.auth-row{border:1px solid var(--border);border-radius:10px;padding:10px;margin-bottom:8px;background:var(--surface2)}' +
      '.auth-row .t{font-size:13.5px;color:var(--text)}.auth-row .s{font-size:11.5px;color:var(--text2);margin:2px 0 8px}' +
      '.auth-row .ctl{display:flex;gap:6px;flex-wrap:wrap;align-items:center}' +
      '.auth-sheet input,.auth-sheet select{background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:8px;font-size:13px}' +
      '.auth-btn{padding:8px 12px;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--text);font-size:13px;cursor:pointer}' +
      '.auth-btn.pri{background:var(--accent);border-color:var(--accent);color:#0f1117;font-weight:600}' +
      '.auth-btn.dng{color:#ef4444}' +
      '.auth-sec{margin:14px 0 6px;font-size:12px;color:var(--text2)}' +
      '#authForce{position:fixed;inset:0;z-index:1100;background:var(--bg);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto}' +
      '.auth-force-box{width:100%;max-width:420px}' +
      '.auth-force-box h3{margin:0 0 6px;font-size:17px;color:var(--text)}' +
      '.auth-force-box input{background:var(--surface2);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:10px;font-size:14px}' +
      '.auth-btn:focus-visible,.auth-tab:focus-visible,#authFab:focus-visible,.auth-force-box input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}' +
      '.auth-audit{font-size:11.5px;line-height:1.5;color:var(--text2);border-bottom:1px solid var(--border);padding:6px 0;word-break:break-all}';
    document.head.appendChild(h('style', { id: 'authCss', text: css }));
  }

  /* ── 로그인 / 가입 화면 ── */
  A.msg = function (t, kind) {
    var el = document.getElementById('authMsg');
    if (el) { el.className = 'auth-msg ' + (kind || ''); el.textContent = trSrv(t || ''); }
  };

  A.showLogin = function (tab) {
    injectCss();
    A.tab = tab || 'login';
    var root = document.getElementById('authRoot');
    if (!root) return;
    var ls = document.getElementById('loginScreen');
    if (ls) ls.style.display = 'flex';
    var appEl = document.getElementById('app');
    if (appEl && !(typeof S !== 'undefined' && S && S.role)) appEl.style.display = 'none';
    root.textContent = '';

    var tabs = h('div', { class: 'auth-tabs' }, [
      h('button', { type: 'button', class: 'auth-tab' + (A.tab === 'login' ? ' on' : ''), text: tr('로그인 / Sign in'), onclick: function () { A.showLogin('login'); } }),
      h('button', { type: 'button', class: 'auth-tab' + (A.tab === 'register' ? ' on' : ''), text: tr('가입 신청 / Sign up'), onclick: function () { A.showLogin('register'); } })
    ]);
    root.appendChild(tabs);

    var fId = h('input', { type: 'text', id: 'authId', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: '20', placeholder: 'abc1234' });
    var fPw = h('input', { type: 'password', id: 'authPw', autocomplete: A.tab === 'login' ? 'current-password' : 'new-password', placeholder: A.tab === 'login' ? tr('비밀번호 / Password') : tr('8자 이상 / 8+ characters') });
    var group = function (label, input) { return h('div', { class: 'form-group' }, [h('label', { text: label }), input]); };

    if (A.tab === 'register') {
      var fName = h('input', { type: 'text', id: 'authName', autocomplete: 'name', maxlength: '30', placeholder: tr('본명 / Full name') });
      var fPw2 = h('input', { type: 'password', id: 'authPw2', autocomplete: 'new-password', placeholder: tr('비밀번호 확인 / Confirm') });
      root.appendChild(group(tr('본명 / Full name'), fName));
      root.appendChild(group(tr('아이디 / ID (영문 소문자·숫자·_ 4~20)'), fId));
      root.appendChild(group(tr('비밀번호 / Password'), fPw));
      root.appendChild(group(tr('비밀번호 확인 / Confirm password'), fPw2));
      root.appendChild(h('div', { class: 'auth-note', text: tr('신청 후 관리자 승인이 완료되어야 이용할 수 있습니다. / You can sign in after approval.') }));
      root.appendChild(h('div', { class: 'auth-note', text: tr('지금 쓰는 이 폰으로 신청하세요. 승인되면 이 폰이 출근에 사용됩니다. / Apply from the phone you will use. After approval, this phone is used for check-in.') }));
      root.appendChild(h('button', { type: 'button', class: 'btn-primary', id: 'authSubmit', text: tr('가입 신청 / Request access'), onclick: A.submitRegister }));
      [fName, fId, fPw, fPw2].forEach(function (el) { el.addEventListener('keydown', function (e) { if (e.key === 'Enter') A.submitRegister(); }); });
    } else {
      root.appendChild(group(tr('아이디 / ID'), fId));
      root.appendChild(group(tr('비밀번호 / Password'), fPw));
      root.appendChild(h('button', { type: 'button', class: 'btn-primary', id: 'authSubmit', text: tr('로그인 / Sign in'), onclick: A.submitLogin }));
      [fId, fPw].forEach(function (el) { el.addEventListener('keydown', function (e) { if (e.key === 'Enter') A.submitLogin(); }); });
    }
    root.appendChild(h('div', { class: 'auth-msg', id: 'authMsg' }));
  };

  function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }

  A.submitRegister = async function () {
    var name = val('authName').trim(), id = val('authId').trim().toLowerCase(), pw = val('authPw'), pw2 = val('authPw2');
    if (!name || !id || !pw) return A.msg(tr('모든 항목을 입력하세요 / Fill in all fields'), 'err');
    if (!/^[a-z0-9_]{4,20}$/.test(id)) return A.msg(tr('아이디는 영문 소문자·숫자·밑줄 4~20자입니다 / ID: 4-20 chars (a-z, 0-9, _)'), 'err');
    if (pw.length < 8) return A.msg(tr('비밀번호는 8자 이상이어야 합니다 / Password must be 8+ characters'), 'err');
    if (pw.toLowerCase().indexOf(id) !== -1) return A.msg(tr('비밀번호에 아이디를 포함할 수 없습니다 / Password must not contain the ID'), 'err');
    if (pw !== pw2) return A.msg(tr('비밀번호 확인이 일치하지 않습니다 / Passwords do not match'), 'err');
    busy(true, '신청 중...');
    try {
      var r = await api({ action: 'register', name: name, id: id, password: await A.pre(id, pw), deviceToken: A.devToken(), ua: String(navigator.userAgent || '').slice(0, 120) });
      busy(false);
      if (r && r.ok) {
        A.showLogin('login');
        var idEl = document.getElementById('authId'); if (idEl) idEl.value = id;
        A.msg(tr('가입 신청이 접수되었습니다. 승인 후 로그인할 수 있습니다. / Request received. Sign in after approval.'), 'ok');
      } else A.msg((r && r.error) || tr('신청 실패 / Failed'), 'err');
    } catch (e) { busy(false); A.msg(String(e.message || e), 'err'); }
  };

  A.submitLogin = async function () {
    var id = val('authId').trim().toLowerCase(), pw = val('authPw');
    if (!id || !pw) return A.msg(tr('아이디와 비밀번호를 입력하세요 / Enter ID and password'), 'err');
    busy(true, '인증 중...');
    try {
      var r = await api({ action: 'login', id: id, password: await A.pre(id, pw) });
      busy(false);
      if (r && r.ok) {
        var pwEl = document.getElementById('authPw'); if (pwEl) pwEl.value = '';
        A.apply(r, r.token, new Date(r.expiresAt).getTime());
      } else if (r && r.code === 'PENDING') A.msg(r.error + ' / Waiting for approval / Зөвшөөрөл хүлээж байна', 'info');
      else A.msg((r && r.error) || tr('로그인 실패 / Sign-in failed'), 'err');
    } catch (e) { busy(false); A.msg(String(e.message || e), 'err'); }
  };

  /* ── 로그인 성공 처리: 기존 submitLogin 과 동일한 상태 세팅 ── */
  A.apply = function (r, token, expMs) {
    /* 로그인 시각: 같은 토큰을 복원하는 경우 처음 로그인한 시각을 유지한다 (매일 20:30 만료 판정용) */
    var prev = lsGet();
    var at = (prev && prev.token === token && prev.at) ? prev.at : Date.now();
    A.st = { token: token, exp: expMs, at: at, id: r.id || '', name: r.name, role: r.role, isOwner: !!r.isOwner, rank: r.rank || '', canApprove: !!(r.canApprove || r.isOwner), mustChange: !!r.mustChange };
    lsSet({ token: token, exp: expMs, at: at });
    /* 임시 비밀번호로 로그인한 계정: 비밀번호를 바꾸기 전에는 앱에 들어가지 못한다 (서버도 me·changePassword·logout 외 모두 차단) */
    if (A.st.mustChange) { A.forceChange(r); return; }
    A.enter(r);
  };
  A.enter = function (r) {
    S.role = r.role; S.name = r.name;
    S.isInspector = !!r.isInspector; S.maidPasswordSet = true; S.lang = r.lang || '';
    ssSet('hk_role', r.role); ssSet('hk_name', r.name);
    ssSet('hk_inspector', r.isInspector ? '1' : '0'); ssSet('hk_maid_pwset', '1');
    if (r.role === 'maid') ssSet('hk_maid_lang', S.lang);
    A.pending = r.pendingCount || 0;
    go();
    A.mount();
  };

  /* ── 임시 비밀번호 강제 변경 화면 ── */
  A.forceChange = function (r) {
    injectCss();
    var old = document.getElementById('authForce'); if (old) old.parentNode.removeChild(old);
    var ov = h('div', { id: 'authForce', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'authForceT' });
    var box = h('div', { class: 'auth-force-box' });
    var cur = h('input', { type: 'password', autocomplete: 'current-password', placeholder: tr('임시 비밀번호 / Temporary password') });
    var n1 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: tr('새 비밀번호 (8자 이상) / New password') });
    var n2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: tr('새 비밀번호 확인 / Confirm') });
    var msg = h('div', { class: 'auth-msg', id: 'authForceMsg' });
    var set = function (t, k) { msg.className = 'auth-msg ' + (k || ''); msg.textContent = t || ''; };
    var go2 = h('button', { type: 'button', class: 'auth-btn pri', text: tr('비밀번호 변경 / Change password') });
    var submit = async function () {
      if (!cur.value) return set(tr('임시 비밀번호를 입력하세요 / Enter the temporary password'), 'err');
      if (n1.value.length < 8) return set(tr('새 비밀번호는 8자 이상이어야 합니다 / 8+ characters'), 'err');
      if (n1.value.toLowerCase().indexOf(String(A.st.id).toLowerCase()) !== -1) return set(tr('비밀번호에 아이디를 포함할 수 없습니다 / Must not contain the ID'), 'err');
      if (n1.value === cur.value) return set(tr('임시 비밀번호와 다른 비밀번호를 입력하세요 / Must differ from the temporary password'), 'err');
      if (n1.value !== n2.value) return set(tr('새 비밀번호 확인이 일치하지 않습니다 / Passwords do not match'), 'err');
      go2.disabled = true;
      busy(true, '변경 중...');
      try {
        var rr = await api({ action: 'changePassword', oldPassword: await A.pre(A.st.id, cur.value), newPassword: await A.pre(A.st.id, n1.value) });
        busy(false);
        if (rr && rr.ok) {
          cur.value = n1.value = n2.value = '';
          A.st.mustChange = false;
          if (ov.parentNode) ov.parentNode.removeChild(ov);
          A.enter(r);
        } else { go2.disabled = false; set((rr && rr.error) || tr('변경 실패 / Failed'), 'err'); }
      } catch (e) { busy(false); go2.disabled = false; set(String(e.message || e), 'err'); }
    };
    go2.addEventListener('click', submit);
    [cur, n1, n2].forEach(function (el) { el.style.cssText = 'display:block;width:100%;margin-bottom:8px;box-sizing:border-box'; el.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); }); });
    box.appendChild(h('h3', { id: 'authForceT', text: '비밀번호를 먼저 변경하세요 / Set your own password' }));
    box.appendChild(h('div', { class: 'auth-sub', text: '임시 비밀번호로 로그인했습니다. 본인만 아는 비밀번호로 바꾼 뒤 이용할 수 있습니다. / You signed in with a temporary password. Choose your own to continue.' }));
    [cur, n1, n2].forEach(function (el) { box.appendChild(el); });
    box.appendChild(go2);
    box.appendChild(msg);
    box.appendChild(h('div', { style: 'height:10px' }));
    box.appendChild(h('button', { type: 'button', class: 'auth-btn', text: '로그아웃 / Sign out', onclick: function () { A.onLogout(); } }));
    ov.appendChild(box);
    document.body.appendChild(ov);
    setTimeout(function () { try { cur.focus(); } catch (e) {} }, 0);
  };

  /* ── 앱 시작 시: 저장된 토큰 검증 후 복귀 ── */
  A.restore = async function () {
    injectCss();
    A.showLogin('login');
    var o = lsGet();
    if (!(o && o.token && o.exp > Date.now())) { lsDel(); await A.trySso(); return; }
    A.st.token = o.token;
    busy(true, '인증 확인 중...');
    var r;
    try { r = await api({ action: 'me' }); } catch (e) { r = { ok: false, error: String(e) }; }
    busy(false);
    if (r && r.ok) {
      /* 매일 저녁 8시 30분(한국시간) 만료: 어제 이전에 로그인한 직원 세션은 PC를 켜는 순간 버린다. 로그인 시각이 없는 이전 세션도 같다. 메이드는 제외 */
      var C = window.HaBridge && window.HaBridge.cutoff;
      if (C && r.role !== 'maid' && C.expired(o.at || 0, Date.now())) {
        try { api({ action: 'logout', token: o.token }); } catch (e) {}
        A.st.token = ''; lsDel();
        var ok = await A.trySso();
        if (!ok) { if (window.HaBridge.toPortal('cut')) return; A.msg(C.MSG, 'info'); }
        return;
      }
      A.apply(r, o.token, o.exp); return;
    }
    A.st.token = '';
    if (r && r.code === 'AUTH_REQUIRED') { lsDel(); await A.trySso(); return; }
    A.msg('서버에 연결할 수 없습니다. 잠시 후 다시 시도하세요 / Cannot reach server', 'err');
  };

  /* ── 직원 포털 로그인 이어받기: 실패하면 아이디·비번 화면을 그대로 둔다 ── */
  A.trySso = async function () {
    if (!(window.PortalSSO && typeof window.PortalSSO.getIdToken === 'function')) return false;
    var idt = null;
    try { idt = await window.PortalSSO.getIdToken(); } catch (e) { idt = null; }
    if (!idt) return false;                                   // 포털에 로그인하지 않은 상태: 조용히 기존 화면
    busy(true, '포털 계정 확인 중...');
    var r;
    try { r = await api({ action: 'ssoLogin', idToken: idt }); } catch (e) { r = null; }
    busy(false);
    if (r && r.ok && r.token && r.expiresAt) {
      var exp = new Date(r.expiresAt).getTime();
      if (exp > Date.now()) { A.apply(r, r.token, exp); return true; }
    }
    if (r && r.code === 'SSO_NOT_LINKED') A.msg('포털 계정이 정비관리 계정과 아직 연결되지 않았어요. 아이디·비밀번호로 들어가 주세요 / Portal account not linked', 'info');
    else if (r && r.code === 'SSO_FORBIDDEN') A.msg('포털에서 이 앱을 쓸 수 없는 계정이에요 / Not allowed', 'err');
    else if (r && r.error && r.code !== 'SSO_NOT_CONFIGURED') A.msg(r.error, 'info');
    return false;
  };
  /* 앱을 켜 둔 채 20:30 이 지나는 경우, 그리고 절전에서 깨어난 경우를 잡는다 (메이드 제외) */
  A.dailyCheck = function () {
    var C = window.HaBridge && window.HaBridge.cutoff;
    if (!C || !A.st.token || A.st.role === 'maid' || !A.st.at) return;
    if (!C.expired(A.st.at, Date.now())) return;
    A.reason = 'cut';
    try { logout(); } catch (e) {}
    setTimeout(function () { A.msg(C.MSG, 'info'); }, 0);
  };
  setInterval(A.dailyCheck, 30000);
  document.addEventListener('visibilitychange', A.dailyCheck);
  window.addEventListener('focus', A.dailyCheck);
  window.addEventListener('pageshow', A.dailyCheck);
  A.initLogin = function () { /* 구 로그인 카드 로딩 대체: 복원 로직이 화면을 그린다 */ };

  /* ── 계정 버튼 / 패널 ── */
  A.mount = function () {
    injectCss();
    var fab = document.getElementById('authFab');
    if (!fab) {
      fab = h('button', { id: 'authFab', type: 'button', title: '내 계정 / My account', onclick: A.openPanel });
      document.body.appendChild(fab);
    }
    fab.style.display = 'flex';
    A.renderFab();
    if (pollTimer) clearInterval(pollTimer);
    if (A.st.canApprove) {
      pollTimer = setInterval(async function () {
        if (!A.st.token) return;
        var r = await api({ action: 'me' });
        if (r && r.ok) { A.pending = r.pendingCount || 0; A.renderFab(); }
      }, 60000);
    }
  };
  A.unmount = function () {
    var fab = document.getElementById('authFab'); if (fab) fab.style.display = 'none';
    var pn = document.getElementById('authPanel'); if (pn) pn.classList.remove('open');
  };
  A.renderFab = function () {
    var fab = document.getElementById('authFab'); if (!fab) return;
    fab.textContent = '👤';
    if (A.st.canApprove && A.pending > 0) fab.appendChild(h('span', { class: 'bd', text: String(A.pending) }));
  };

  A.openPanel = function () {
    var pn = document.getElementById('authPanel');
    if (!pn) {
      pn = h('div', { id: 'authPanel', onclick: function (e) { if (e.target === pn) pn.classList.remove('open'); } });
      document.body.appendChild(pn);
    }
    pn.classList.add('open');
    A.renderPanel(A.st.canApprove ? 'pending' : 'me');
  };

  function roleLabel(role) { return { owner: '보스 / Owner', head: '점장 / General Manager', vice: '부점장 / Deputy Manager', manager: '매니저 / Manager', admin: '관리자(구) / Admin', maid: '메이드 / Maid' }[role] || '-'; }
  /* 직급 선택지: 메이드 외 직급(매니저·부점장·점장) 지정은 보스만 (서버도 동일하게 강제). 부점장·점장은 메이드만 */
  function rankOptions() {
    var o = [['maid', '메이드 / Maid']];
    if (A.st.isOwner) o.push(['manager', '매니저 / Manager'], ['vice', '부점장 / Deputy Manager'], ['head', '점장 / General Manager']);
    return o.map(function (x) { return h('option', { value: x[0], text: x[1] }); });
  }
  function statusLabel(s) { return { pending: '승인 대기', active: '사용 중', rejected: '거절됨', disabled: '중지됨' }[s] || s; }

  A.renderPanel = async function (tab) {
    var pn = document.getElementById('authPanel'); if (!pn) return;
    pn.textContent = '';
    var sheet = h('div', { class: 'auth-sheet' });
    pn.appendChild(sheet);
    sheet.appendChild(h('h3', { text: A.st.name || '계정' }));
    sheet.appendChild(h('div', { class: 'auth-sub', text: roleLabel(A.st.isOwner ? 'owner' : (A.st.rank || A.st.role)) + (A.st.id ? '  ·  ' + A.st.id : '') }));

    if (A.st.canApprove) {
      var tabs = h('div', { class: 'auth-tabs' }, [
        h('button', { type: 'button', class: 'auth-tab' + (tab === 'pending' ? ' on' : ''), text: '승인 대기' + (A.pending ? ' (' + A.pending + ')' : ''), onclick: function () { A.renderPanel('pending'); } }),
        h('button', { type: 'button', class: 'auth-tab' + (tab === 'all' ? ' on' : ''), text: '전체 계정', onclick: function () { A.renderPanel('all'); } }),
        h('button', { type: 'button', class: 'auth-tab' + (tab === 'dev' ? ' on' : ''), text: '기기 요청', onclick: function () { A.renderPanel('dev'); } }),
        h('button', { type: 'button', class: 'auth-tab' + (tab === 'me' ? ' on' : ''), text: '내 계정', onclick: function () { A.renderPanel('me'); } })
      ]);
      if (A.st.isOwner) tabs.insertBefore(h('button', { type: 'button', class: 'auth-tab' + (tab === 'audit' ? ' on' : ''), text: '활동 기록', onclick: function () { A.renderPanel('audit'); } }), tabs.lastChild);
      sheet.appendChild(tabs);
    }

    if (tab === 'me') A.renderMe(sheet);
    else if (tab === 'audit' && A.st.isOwner) await A.renderAudit(sheet);
    else if (tab === 'dev' && A.st.canApprove) await A.renderDevices(sheet);
    else await A.renderAccounts(sheet, tab === 'audit' ? 'pending' : tab);

    sheet.appendChild(h('div', { style: 'height:10px' }));
    sheet.appendChild(h('button', { type: 'button', class: 'auth-btn', text: '닫기 / Close', onclick: function () { pn.classList.remove('open'); } }));
  };

  /* ── 기기 요청: 가입 때 등록한 폰, 새 폰 요청을 승인·거절하고 확인 방식(관찰/차단)을 본다 ── */
  A.renderDevices = async function (sheet) {
    var holder = h('div', {});
    sheet.appendChild(holder);
    holder.appendChild(h('div', { class: 'auth-sub', text: '불러오는 중...' }));
    var r = null;
    try { r = await api({ action: 'devList' }); } catch (e) { r = null; }
    holder.textContent = '';
    if (!r || !r.ok) { holder.appendChild(h('div', { class: 'auth-sub', text: (r && r.error) || '불러오지 못했습니다. 잠시 후 다시 시도하세요' })); return; }
    var label = { observe: '관찰 중 (다른 폰으로도 출근되고, 기록만 남습니다)', enforce: '차단 중 (승인된 폰으로만 출근할 수 있습니다)', off: '꺼짐' }[r.mode] || r.mode;
    holder.appendChild(h('div', { class: 'auth-sec', text: '기기 확인 상태' }));
    holder.appendChild(h('div', { class: 'auth-sub', text: label + (r.observeStarted ? ' · 관찰 시작 ' + r.observeStarted : '') + ' · 최근 14일 미승인 폰 기록 ' + r.unknownLast14d + '건' }));
    if (A.st.isOwner) {
      var modes = h('div', { class: 'ctl' });
      [['observe', '관찰로'], ['enforce', '차단으로'], ['off', '끄기']].forEach(function (m) {
        if (m[0] === r.mode) return;
        modes.appendChild(h('button', { type: 'button', class: 'auth-btn' + (m[0] === 'enforce' ? ' dng' : ''), text: m[1], onclick: async function () {
          var warn = m[0] === 'enforce' ? '승인되지 않은 폰은 출근이 거절됩니다.\n최근 14일 미승인 폰 기록이 ' + r.unknownLast14d + '건 있습니다. 정말 차단으로 바꿉니까?' : '확인 방식을 바꿉니까?';
          if (!confirm(warn)) return;
          var rr = await api({ action: 'devSetMode', mode: m[0] });
          if (rr && rr.ok) A.renderPanel('dev'); else alert((rr && rr.error) || '실패');
        } }));
      });
      holder.appendChild(modes);
    }
    holder.appendChild(h('div', { class: 'auth-sec', text: '승인 대기 폰' }));
    if (!r.rows.length) holder.appendChild(h('div', { class: 'auth-sub', text: '승인 대기 중인 폰이 없습니다.' }));
    r.rows.forEach(function (d) {
      var row = h('div', { class: 'auth-row' });
      row.appendChild(h('div', { class: 't', text: (d.maidName || d.accountId || d.maidId || '?') }));
      row.appendChild(h('div', { class: 's', text: (d.status === 'signup' ? '가입 때 등록한 폰' : '새 폰 요청') + ' · ' + String(d.requestedAt || '').slice(0, 16).replace('T', ' ') + ' · ' + String(d.ua || '').slice(0, 60) }));
      var ctl = h('div', { class: 'ctl' });
      ctl.appendChild(h('button', { type: 'button', class: 'auth-btn pri', text: '승인', onclick: async function () {
        if (!confirm((d.maidName || '이 메이드') + ' 님의 폰을 승인합니까?\n기존에 승인된 폰이 있으면 교체됩니다.\n본인이 아는 사람인지 확인한 뒤 승인하세요.')) return;
        var rr = await api({ action: 'devApprove', requestId: d.requestId });
        if (rr && rr.ok) { if (rr.replaced) alert('기존 승인 폰이 이 폰으로 교체되었습니다.'); A.renderPanel('dev'); } else alert((rr && rr.error) || '실패');
      } }));
      ctl.appendChild(h('button', { type: 'button', class: 'auth-btn dng', text: '거절', onclick: async function () {
        if (!confirm('이 폰 요청을 거절합니까?')) return;
        var rr = await api({ action: 'devReject', requestId: d.requestId });
        if (rr && rr.ok) A.renderPanel('dev'); else alert((rr && rr.error) || '실패');
      } }));
      row.appendChild(ctl);
      holder.appendChild(row);
    });
  };

  A.renderMe = function (sheet) {
    var o = h('input', { type: 'password', id: 'cpOld', autocomplete: 'current-password', placeholder: '현재 비밀번호 / Current' });
    var n1 = h('input', { type: 'password', id: 'cpNew', autocomplete: 'new-password', placeholder: '새 비밀번호 (8자 이상) / New' });
    var n2 = h('input', { type: 'password', id: 'cpNew2', autocomplete: 'new-password', placeholder: '새 비밀번호 확인 / Confirm' });
    var msg = h('div', { class: 'auth-msg', id: 'cpMsg' });
    var btn = h('button', { type: 'button', class: 'auth-btn pri', text: '비밀번호 변경 / Change password', onclick: async function () {
      var set = function (t, k) { msg.className = 'auth-msg ' + k; msg.textContent = t; };
      if (n1.value.length < 8) return set('새 비밀번호는 8자 이상이어야 합니다', 'err');
      if (n1.value.toLowerCase().indexOf(A.st.id) !== -1) return set('비밀번호에 아이디를 포함할 수 없습니다', 'err');
      if (n1.value !== n2.value) return set('새 비밀번호 확인이 일치하지 않습니다', 'err');
      busy(true);
      try {
        var r = await api({ action: 'changePassword', oldPassword: await A.pre(A.st.id, o.value), newPassword: await A.pre(A.st.id, n1.value) });
        busy(false);
        if (r && r.ok) { o.value = n1.value = n2.value = ''; set('변경되었습니다. 다른 기기는 로그아웃됩니다', 'ok'); }
        else set((r && r.error) || '변경 실패', 'err');
      } catch (e) { busy(false); set(String(e.message || e), 'err'); }
    } });
    sheet.appendChild(h('div', { class: 'auth-sec', text: '비밀번호 변경' }));
    [o, n1, n2].forEach(function (el) { el.style.cssText = 'display:block;width:100%;margin-bottom:8px;box-sizing:border-box'; sheet.appendChild(el); });
    sheet.appendChild(btn);
    sheet.appendChild(msg);
    sheet.appendChild(h('div', { class: 'auth-sec', text: '이 계정으로 로그인된 모든 기기에서 로그아웃' }));
    sheet.appendChild(h('button', { type: 'button', class: 'auth-btn dng', text: '로그아웃 / Sign out', onclick: function () { document.getElementById('authPanel').classList.remove('open'); logout(); } }));
  };

  /* 활동 기록(보스 전용): 계정 승인·생성·수정·삭제·중지·비밀번호 발급/변경 이력. 서버가 보스에게만 내려준다 */
  var AUDIT_LABEL = { approveAccount: '가입 승인', rejectAccount: '가입 거절', createAccount: '계정 생성', updateAccount: '이름 수정', deleteAccount: '계정 삭제', setAccountStatus: '사용 상태 변경', resetAccountPassword: '임시 비밀번호 발급', setAccountRole: '직급 변경', passwordChanged: '비밀번호 변경', forcedChangeDone: '임시 비밀번호 변경 완료' };
  A.renderAudit = async function (sheet) {
    var holder = h('div', { text: '불러오는 중...' });
    sheet.appendChild(holder);
    var r = await api({ action: 'listAudit' });
    holder.textContent = '';
    if (!(r && r.ok)) { holder.textContent = (r && r.error) || '불러오기 실패'; return; }
    var rows = r.rows || [];
    if (!rows.length) { holder.appendChild(h('div', { class: 'auth-sub', text: '기록이 없습니다.' })); return; }
    holder.appendChild(h('div', { class: 'auth-sub', text: '최근 ' + rows.length + '건 (최신순)' }));
    rows.forEach(function (x) {
      var who = (x.actor || '-') + (x.actorRole ? ' (' + roleLabel(x.actorRole).split(' / ')[0] + ')' : '');
      var to = x.target ? ' → ' + x.target + (x.targetRole ? ' (' + roleLabel(x.targetRole).split(' / ')[0] + ')' : '') : '';
      holder.appendChild(h('div', { class: 'auth-audit', text: String(x.ts || '').slice(0, 19).replace('T', ' ') + '  ' + who + '  ' + (AUDIT_LABEL[x.action] || x.action) + to + (x.detail ? '  [' + x.detail + ']' : '') }));
    });
  };

  A.renderAccounts = async function (sheet, tab) {
    var holder = h('div', { text: '불러오는 중...' });
    sheet.appendChild(holder);
    var r = await api({ action: 'listAccounts' });
    holder.textContent = '';
    if (!(r && r.ok)) { holder.textContent = (r && r.error) || '불러오기 실패'; return; }
    var list = r.accounts || [];
    A.pending = list.filter(function (x) { return x.status === 'pending'; }).length;
    A.renderFab();


    /* 계정 직접 추가 — 전체 계정 탭, 승인 권한자(점장·보스)만. 서버도 동일하게 강제한다 */
    if (tab === 'all' && A.st.canApprove) {
      var addWrap = h('div', { style: 'margin-bottom:12px' });
      var addForm = h('div', { class: 'auth-row', style: 'display:none' });
      var fId = h('input', { type: 'text', placeholder: '아이디 (영문 소문자·숫자·밑줄 4~20자)', maxlength: '20', autocomplete: 'off', style: 'width:100%;box-sizing:border-box;margin-bottom:6px' });
      var fName = h('input', { type: 'text', placeholder: '본명 (2~30자)', maxlength: '30', autocomplete: 'off', style: 'width:100%;box-sizing:border-box;margin-bottom:6px' });
      var fRole = h('select', { style: 'width:100%;box-sizing:border-box;margin-bottom:6px' }, rankOptions());
      var fMaid = h('input', { type: 'text', placeholder: '메이드 표시명 (2~20자, 비우면 본명)', maxlength: '20', autocomplete: 'off', style: 'width:100%;box-sizing:border-box;margin-bottom:6px;display:none' });
      var fPw = h('input', { type: 'password', placeholder: '임시 비밀번호 (8자 이상, 아이디 미포함)', autocomplete: 'new-password', style: 'width:100%;box-sizing:border-box;margin-bottom:6px' });
      var fMsg = h('div', { class: 'auth-sub', text: '임시 비밀번호는 본인에게 직접 전달하세요. 첫 로그인 때 본인 비밀번호로 바꾸도록 강제되며, 생성 기록이 남습니다.' });
      fRole.addEventListener('change', function () { fMaid.style.display = fRole.value === 'maid' ? '' : 'none'; });
      var fBtn = h('button', { type: 'button', class: 'auth-btn pri', text: '계정 만들기' });
      fBtn.addEventListener('click', async function () {
        var id = fId.value.trim().toLowerCase(), nm = fName.value.trim(), pw = fPw.value;
        if (!/^[a-z0-9_]{4,20}$/.test(id)) return alert('아이디는 영문 소문자·숫자·밑줄 4~20자입니다');
        if (nm.length < 2) return alert('본명을 입력하세요');
        if (pw.length < 8 || pw.toLowerCase().indexOf(id) !== -1) return alert('비밀번호는 8자 이상이며 아이디를 포함하지 않아야 합니다');
        var rl = fRole.options[fRole.selectedIndex].text;
        if (!confirm(nm + ' (' + id + ') 계정을 ' + rl + ' 직급으로 바로 만듭니다.\n본인 확인이 끝난 경우에만 진행하세요.')) return;
        fBtn.disabled = true;
        try {
          var r3 = await api({ action: 'createAccount', id: id, name: nm, role: fRole.value, maidName: fMaid.value.trim(), password: await A.pre(id, pw) });
          if (r3 && r3.ok) { try { if (window.syncMaids) window.syncMaids(); } catch (e2) { /* 무시 */ } attNotice(r3.att); A.renderPanel('all'); } else { fBtn.disabled = false; alert((r3 && r3.error) || '계정 생성 실패'); }
        } catch (e) { fBtn.disabled = false; alert(String(e.message || e)); }
      });
      [fId, fName, fRole, fMaid, fPw, fBtn, fMsg].forEach(function (el) { addForm.appendChild(el); });
      var addToggle = h('button', { type: 'button', class: 'auth-btn pri', text: '+ 계정 직접 추가' });
      addToggle.addEventListener('click', function () { addForm.style.display = addForm.style.display === 'none' ? '' : 'none'; });
      addWrap.appendChild(addToggle);
      addWrap.appendChild(addForm);
      holder.appendChild(addWrap);
    }

    /* 보스가 아니면 메이드 계정과 승인 대기·거절 신청만 보인다 (서버도 같은 범위만 내려준다) */
    if (!A.st.isOwner) list = list.filter(function (x) { return x.role === 'maid' || x.status === 'pending' || x.status === 'rejected'; });
    var rows = tab === 'pending' ? list.filter(function (x) { return x.status === 'pending'; }) : list;
    if (!rows.length) holder.appendChild(h('div', { class: 'auth-sub', text: tab === 'pending' ? '승인 대기 중인 신청이 없습니다.' : '계정이 없습니다.' }));

    rows.forEach(function (a) {
      var row = h('div', { class: 'auth-row' });
      row.appendChild(h('div', { class: 't', text: a.name + '  (' + a.id + ')' }));
      row.appendChild(h('div', { class: 's', text: statusLabel(a.status) + (a.role ? ' · ' + roleLabel(a.role) : '') + (a.createdAt ? ' · 신청 ' + a.createdAt.slice(0, 16).replace('T', ' ') : '') + (a.lastLogin ? ' · 최근 ' + a.lastLogin.slice(0, 16).replace('T', ' ') : '') + (a.att ? ' · 출근명단 ' + (a.att === 'linked' ? '연동' : '미연동') : '') }));
      var ctl = h('div', { class: 'ctl' });
      var done = function (r2, okMsg) { if (r2 && r2.ok) { try { if (window.syncMaids) window.syncMaids(); if (typeof loadRooms === 'function') loadRooms(true); } catch (e) { /* 목록 갱신 실패는 무시 */ } attNotice(r2.att); devNotice(r2.dev); A.renderPanel(tab); } else alert((r2 && r2.error) || '실패'); };

      if (a.status === 'pending' || a.status === 'rejected') {
        var sel = h('select', {}, rankOptions());
        var mk = h('input', { type: 'text', placeholder: '메이드 표시명', value: a.name.toLowerCase().replace(/\s+/g, ''), maxlength: '20', style: 'width:130px' });
        sel.addEventListener('change', function () { mk.style.display = sel.value === 'maid' ? '' : 'none'; });
        ctl.appendChild(sel); ctl.appendChild(mk);
        ctl.appendChild(h('button', { type: 'button', class: 'auth-btn pri', text: '승인', onclick: async function () {
          if (!confirm(a.name + ' (' + a.id + ') 님을 ' + sel.options[sel.selectedIndex].text + ' 직급으로 승인합니까?\n본인 확인이 끝난 신청만 승인하세요.')) return;
          done(await api({ action: 'approveAccount', id: a.id, role: sel.value, maidName: mk.value }));
        } }));
        if (a.status === 'pending') ctl.appendChild(h('button', { type: 'button', class: 'auth-btn dng', text: '거절', onclick: async function () {
          if (confirm(a.name + ' 신청을 거절합니까?')) done(await api({ action: 'rejectAccount', id: a.id }));
        } }));
      } else if (a.role !== 'owner' && !(a.role === 'head' && !A.st.isOwner)) {
        if (a.status === 'active') ctl.appendChild(h('button', { type: 'button', class: 'auth-btn dng', text: '사용 중지', onclick: async function () {
          if (confirm(a.name + ' 계정을 중지합니까? 모든 기기에서 즉시 로그아웃됩니다.')) done(await api({ action: 'setAccountStatus', id: a.id, status: 'disabled' }));
        } }));
        if (a.status === 'disabled') ctl.appendChild(h('button', { type: 'button', class: 'auth-btn', text: '다시 사용', onclick: async function () {
          done(await api({ action: 'setAccountStatus', id: a.id, status: 'active' }));
        } }));
        if (a.status === 'active') {
          ctl.appendChild(h('button', { type: 'button', class: 'auth-btn', text: '임시 비밀번호', onclick: async function () {
            var t = prompt(a.name + ' 님의 임시 비밀번호 (8자 이상). 본인에게 직접 전달하세요.\n본인은 다음 로그인 때 비밀번호를 바꿔야 하며, 이 작업은 기록됩니다.');
            if (!t) return;
            if (t.length < 8 || t.toLowerCase().indexOf(a.id) !== -1) return alert('8자 이상이며 아이디를 포함하지 않아야 합니다');
            done(await api({ action: 'resetAccountPassword', id: a.id, newPassword: await A.pre(a.id, t) }));
          } }));
          /* 직급 변경은 보스만. 부점장·점장에게는 보이지 않으며 서버도 거부한다 */
          if (A.st.isOwner) {
            var rsel = h('select', {}, rankOptions());
            rsel.value = a.role;
            if (rsel.value !== a.role) rsel.selectedIndex = 0;
            ctl.appendChild(rsel);
            ctl.appendChild(h('button', { type: 'button', class: 'auth-btn', text: '직급 변경', onclick: async function () {
              if (rsel.value === a.role) return alert('현재 직급과 같습니다');
              if (confirm(a.name + ' 의 직급을 ' + rsel.options[rsel.selectedIndex].text + '(으)로 변경합니까?\n다른 기기는 로그아웃됩니다.')) done(await api({ action: 'setAccountRole', id: a.id, role: rsel.value }));
            } }));
          }
        }
      }
      /* 이름 수정 · 삭제 — owner 계정과 (보스가 아닐 때) 점장 계정은 제외. 서버도 동일하게 강제한다 */
      if (a.role !== 'owner' && !(a.role === 'head' && !A.st.isOwner)) {
        if (a.status === 'active' || a.status === 'disabled') {
          ctl.appendChild(h('button', { type: 'button', class: 'auth-btn', text: '이름 수정', onclick: async function () {
            var nn = prompt('본명 (2~30자)', a.name);
            if (nn === null) return;
            nn = nn.trim();
            var mm = '';
            if (a.role === 'maid') {
              mm = prompt('메이드 표시명 (2~20자, 한글·영문 소문자·숫자)\n바꾸면 배정 객실·인스펙터·언어 설정도 함께 바뀝니다', a.maidKey || '');
              if (mm === null) return;
              mm = mm.trim();
            }
            if (nn === a.name && (a.role !== 'maid' || mm === (a.maidKey || ''))) return alert('변경된 내용이 없습니다');
            if (confirm(a.name + ' 계정 정보를 수정합니까?\n해당 계정은 모든 기기에서 로그아웃됩니다.')) done(await api({ action: 'updateAccount', id: a.id, name: nn, maidName: mm }));
          } }));
        }
        if (String(a.id).toLowerCase() !== String(A.st.id).toLowerCase()) {
          ctl.appendChild(h('button', { type: 'button', class: 'auth-btn dng', text: '삭제', onclick: async function () {
            var extra = a.role === 'maid' ? '\n배정된 객실과 인스펙터 지정도 함께 해제됩니다.' : '';
            if (!confirm(a.name + ' (' + a.id + ') 계정을 삭제합니까?' + extra + '\n삭제하면 되돌릴 수 없고 모든 기기에서 로그아웃됩니다.')) return;
            if (!confirm('정말 삭제합니다. 계속하시겠습니까?')) return;
            done(await api({ action: 'deleteAccount', id: a.id }));
          } }));
        }
      }
      /* 출근 명단 미연동 메이드: 재시도 / 같은 이름의 기존 출근 명단과 연결 (서버가 연동 상태를 내려줄 때만 표시) */
      if (a.role === 'maid' && a.status === 'active' && a.att === 'unlinked') {
        ctl.appendChild(h('button', { type: 'button', class: 'auth-btn', text: '출근 명단 연동', onclick: async function () {
          done(await api({ action: 'attSyncAccount', id: a.id }));
        } }));
        ctl.appendChild(h('button', { type: 'button', class: 'auth-btn', text: '기존 출근 명단과 연결', onclick: async function () {
          if (!confirm(a.name + ' 님을 출근 명단의 같은 이름 메이드와 같은 사람으로 연결합니까?\n본인이 맞는 경우에만 진행하세요. 연결하면 기존 출근 기록이 이어집니다.')) return;
          done(await api({ action: 'attLinkExisting', id: a.id }));
        } }));
      }
      row.appendChild(ctl);
      holder.appendChild(row);
    });
  };
})();
