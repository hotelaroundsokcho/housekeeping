/* 자동 배정 (관리자 전용) — 규칙 엔진 + 화면. 규칙 엔진은 순수 함수라 같은 입력이면 항상 같은 결과를 낸다. */
(function () {
'use strict';
/* 메이드 자동 배정 규칙 v2 — 정비 건수 지정(quotas) 지원
 * 1) 정비 대상(당일회전·퇴실만)은 호수순 연속 구간으로 배정. 건수를 지정한 메이드는 정확히 그 수만큼.
 * 2) 검수 전용(입실만) 객실은 '정비 부하가 낮은 메이드'부터 채워 총 부하를 평형화.
 */
const DEFAULT_MIN = { clean: [20, 30], inspect: [10, 15] };
const mid = r => (r[0] + r[1]) / 2;
function makeWeights(m) { const c = mid(m.clean), i = mid(m.inspect); return { turnover: c + i, checkoutOnly: c + i, arrivalOnly: i }; }
const DEFAULT_WEIGHTS = makeWeights(DEFAULT_MIN);
const PRIORITY = { turnover: 0, checkoutOnly: 1, arrivalOnly: 2 };
const norm = no => String(no == null ? '' : no).trim();
const byRoomNo = (a, b) => a.localeCompare(b, 'ko', { numeric: true });

function planAssignment(p) {
  const warnings = [];
  const mins = Object.assign({}, DEFAULT_MIN, p.minutes || {});
  const weights = Object.assign(makeWeights(mins), p.weights || {});
  const maids = Array.from(new Set((p.maids || []).map(s => String(s).trim()).filter(Boolean)));
  if (!maids.length) return { ok: false, error: '오늘 근무 메이드가 없습니다', plan: [], warnings };
  const idxOf = name => maids.findIndex(m => m.toLowerCase() === String(name).trim().toLowerCase());

  const roomMap = {};
  (p.rooms || []).forEach(r => { roomMap[norm(r.roomNo)] = r; });
  const co = new Set(), ar = new Set();
  (p.checkouts || []).forEach(n => { n = norm(n); if (n) co.add(n); });
  (p.arrivals || []).forEach(n => { n = norm(n); if (n) ar.add(n); });

  const unknown = [...co, ...ar].filter(n => !roomMap[n]);
  unknown.forEach(n => { co.delete(n); ar.delete(n); });
  if (unknown.length) warnings.push('존재하지 않는 호수 제외: ' + [...new Set(unknown)].sort(byRoomNo).join(', '));
  [...co, ...ar].forEach(n => {
    const st = roomMap[n].status;
    if (st === 'office' || st === 'broken') { co.delete(n); ar.delete(n); warnings.push(n + '호는 ' + (st === 'office' ? '사무실' : '고장') + ' 상태라 제외'); }
  });

  const tasks = [];
  new Set([...co, ...ar]).forEach(n => {
    const kind = co.has(n) && ar.has(n) ? 'turnover' : co.has(n) ? 'checkoutOnly' : 'arrivalOnly';
    tasks.push({ roomNo: n, kind, weight: weights[kind] });
  });
  tasks.sort((a, b) => byRoomNo(a.roomNo, b.roomNo));

  // 기존 수동 배정 유지
  const load = maids.map(() => 0), keptClean = maids.map(() => 0);
  const keep = [], todo = [];
  tasks.forEach(t => {
    const cur = String(roomMap[t.roomNo].maidName || '').split(',').map(s => s.trim()).filter(Boolean);
    if (cur.length) {
      keep.push(Object.assign({}, t, { maid: cur.join(','), kept: true }));
      cur.forEach(c => { const i = idxOf(c); if (i >= 0) { load[i] += t.weight / cur.length; if (t.kind !== 'arrivalOnly') keptClean[i] += 1 / cur.length; } });
    } else todo.push(t);
  });

  // 정비 건수 지정 검증
  const quota = maids.map(() => null);
  Object.keys(p.quotas || {}).forEach(name => {
    const i = idxOf(name), q = Number(p.quotas[name]);
    if (i < 0) { warnings.push('정비 건수를 지정한 "' + name + '"은(는) 오늘 근무자가 아닙니다. 무시합니다'); return; }
    if (!Number.isInteger(q) || q < 0) { warnings.push(name + '의 정비 건수가 올바르지 않아 무시합니다'); return; }
    quota[i] = q;
  });
  const cleanTodo = todo.filter(t => t.kind !== 'arrivalOnly');
  const inspTodo = todo.filter(t => t.kind === 'arrivalOnly');
  const need = quota.map((q, i) => {
    if (q === null) return null;
    if (keptClean[i] > q) warnings.push(maids[i] + '은(는) 이미 수동 배정 정비가 지정 건수(' + q + ')보다 많습니다');
    return Math.max(0, Math.round(q - keptClean[i]));
  });
  const sumQ = need.reduce((a, v) => a + (v || 0), 0);
  const rest = cleanTodo.length - sumQ;
  const free = maids.map((_, i) => i).filter(i => quota[i] === null);
  if (rest < 0) return { ok: false, error: '정비 지정 건수 합계(' + sumQ + ')가 배정할 정비 객실 수(' + cleanTodo.length + ')보다 많습니다', plan: [], warnings };
  if (rest > 0 && !free.length) return { ok: false, error: '지정 건수 합계가 모자라 정비 ' + rest + '실을 맡을 메이드가 없습니다', plan: [], warnings };

  const counts = maids.map((_, i) => need[i] === null ? 0 : need[i]);
  if (free.length) {
    const base = Math.floor(rest / free.length), extra = rest % free.length;
    free.forEach(i => { counts[i] = base; });
    free.slice().sort((a, b) => load[a] - load[b] || a - b).slice(0, extra).forEach(i => { counts[i] += 1; });
  }

  // 정비 대상: 메이드 순서대로 호수 연속 구간
  const assigned = [];
  let pos = 0;
  maids.forEach((m, i) => {
    cleanTodo.slice(pos, pos + counts[i]).forEach(t => { load[i] += t.weight; assigned.push(Object.assign({}, t, { maid: m, kept: false })); });
    pos += counts[i];
  });

  // 검수 전용: 부하가 가장 낮은 메이드에게, 동률이면 직전과 같은 메이드(동선)
  let prev = -1;
  inspTodo.forEach(t => {
    let best = 0;
    maids.forEach((_, i) => { if (load[i] < load[best] - 1e-9 || (Math.abs(load[i] - load[best]) < 1e-9 && i === prev)) best = i; });
    load[best] += t.weight; prev = best;
    assigned.push(Object.assign({}, t, { maid: maids[best], kept: false }));
  });

  const plan = keep.concat(assigned);
  maids.forEach(m => {
    plan.filter(t => t.maid === m).sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind] || byRoomNo(a.roomNo, b.roomNo)).forEach((t, i) => { t.order = i + 1; });
  });
  const summary = {
    maids: maids.map((m, i) => {
      const mine = plan.filter(t => t.maid === m);
      const rng = k => mine.reduce((a, t) => a + (t.kind === 'arrivalOnly' ? 0 : mins.clean[k]) + mins.inspect[k], 0);
      return { name: m, load: Math.round(load[i]), minLo: rng(0), minHi: rng(1), rooms: mine.length, clean: mine.filter(t => t.kind !== 'arrivalOnly').length, inspectOnly: mine.filter(t => t.kind === 'arrivalOnly').length };
    }),
    counts: { turnover: 0, checkoutOnly: 0, arrivalOnly: 0 },
  };
  plan.forEach(t => { summary.counts[t.kind]++; });
  const spread = Math.max(...load) - Math.min(...load);
  if (maids.length > 1 && spread > 15) warnings.push('메이드 간 부하 차이가 큽니다(' + Math.round(spread) + '분). 지정 건수를 조정하세요');
  return { ok: true, plan, summary, warnings };
}

  /* ───────────── 화면(관리자 전용) ───────────── */
  var AA = { busy: false, plan: null, sel: new Set(), quota: {}, statusMap: {}, inited: false, hints: {} };
  var KIND_LABEL = { turnover: '당일 회전', checkoutOnly: '퇴실', arrivalOnly: '검수만' };
  function el(id) { return document.getElementById(id); }
  function escH(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function parseRooms(text) { var m = String(text || '').match(/\d{3,4}/g) || []; return Array.from(new Set(m)); }
  function todayKst() { try { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }); } catch (e) { return ''; } }
  function normStatus(s) { return s === 'cleaned' ? 'inspection' : s; }

  function injectStyle() {
    if (el('aaStyle')) return;
    var st = document.createElement('style');
    st.id = 'aaStyle';
    st.textContent =
      '#aaModal{align-items:center;padding:16px;}' +
      '.aa-box{width:min(980px,100%) !important;max-width:980px !important;max-height:94vh;overflow-y:auto;border-radius:28px !important;margin:auto;padding:0 !important;display:flex;flex-direction:column;}' +
      '.aa-body{padding:26px 30px 8px;}' +
      '.aa-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:22px;}' +
      '.aa-title{font-size:26px;font-weight:800;letter-spacing:-.01em;}' +
      '.aa-sub{font-size:15px;color:var(--text2);margin-top:4px;}' +
      '.aa-x{min-width:56px;min-height:56px;border-radius:28px;border:1.5px solid var(--border);background:var(--surface);font-size:22px;font-weight:700;cursor:pointer;color:var(--ink);}' +
      '.aa-step{display:flex;align-items:center;gap:12px;margin:6px 0 12px;}' +
      '.aa-step i{font-style:normal;width:34px;height:34px;border-radius:50%;background:var(--ink);color:#fff;font-weight:800;font-size:16px;display:flex;align-items:center;justify-content:center;flex:none;}' +
      '.aa-step b{font-size:19px;}' +
      '.aa-step span{font-size:14px;color:var(--text2);}' +
      '.aa-maids{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-bottom:26px;}' +
      '.aa-mcard{border:2px solid var(--border);border-radius:20px;padding:14px 16px;background:var(--surface);}' +
      '.aa-mcard.on{border-color:var(--tide);background:#E3F0F1;}' +
      '.aa-mtop{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;background:none;border:none;cursor:pointer;text-align:left;padding:0;color:var(--ink);}' +
      '.aa-mchk{width:30px;height:30px;border-radius:50%;border:2px solid var(--border);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:17px;color:#fff;flex:none;background:var(--surface);}' +
      '.aa-mcard.on .aa-mchk{background:var(--tide);border-color:var(--tide);}' +
      '.aa-mname{font-size:20px;font-weight:800;flex:1;word-break:break-word;}' +
      '.aa-mstate{font-size:14px;color:var(--text2);font-weight:700;}' +
      '.aa-quota{margin-top:10px;padding-top:12px;border-top:1.5px dashed var(--tide-l);}' +
      '.aa-qlab{font-size:14px;font-weight:700;color:var(--text2);margin-bottom:8px;}' +
      '.aa-stepper{display:flex;align-items:center;gap:10px;}' +
      '.aa-sbtn{width:56px;height:56px;border-radius:16px;border:2px solid var(--tide);background:var(--surface);color:var(--tide);font-size:28px;font-weight:800;cursor:pointer;line-height:1;}' +
      '.aa-sbtn:disabled{opacity:.35;cursor:default;}' +
      '.aa-sval{min-width:92px;height:56px;border-radius:16px;background:var(--surface);display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:800;}' +
      '.aa-sval.auto{font-size:18px;color:var(--text2);}' +
      '.aa-hint{display:inline-block;margin-top:10px;font-size:14px;color:var(--vacant-s);background:var(--vacant-t);border-radius:999px;padding:4px 12px;font-weight:800;}' +
      '.aa-inputs{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;margin-bottom:12px;}' +
      '.aa-field{border-radius:20px;padding:16px;border:2px solid var(--border);background:var(--surface);}' +
      '.aa-field.co{border-color:#E7B5AC;} .aa-field.ar{border-color:var(--tide-l);}' +
      '.aa-fh{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;}' +
      '.aa-fh label{font-size:18px;font-weight:800;}' +
      '.aa-fh small{display:block;font-size:13px;font-weight:500;color:var(--text2);margin-top:2px;}' +
      '.aa-count{font-size:15px;font-weight:800;padding:6px 14px;border-radius:999px;background:var(--surface2);color:var(--text2);white-space:nowrap;}' +
      '.aa-count.has{background:var(--ink);color:#fff;}' +
      '.aa-ta{width:100%;min-height:150px;border:none;border-radius:14px;padding:14px;font-size:22px;line-height:1.7;letter-spacing:.04em;resize:vertical;background:var(--surface2);font-family:var(--font-num,inherit);font-weight:600;}' +
      '.aa-ta:focus{outline:3px solid var(--tide);outline-offset:1px;}' +
      '.aa-tip{font-size:14px;color:var(--text2);margin:2px 0 8px;}' +
      '.aa-bar{position:sticky;bottom:0;background:var(--surface);border-top:1.5px solid var(--border);padding:14px 30px calc(14px + env(safe-area-inset-bottom));display:flex;gap:10px;justify-content:flex-end;align-items:center;flex-wrap:wrap;}' +
      '.aa-bar .aa-sum{margin-right:auto;font-size:15px;color:var(--text2);font-weight:600;}' +
      '.aa-btn{min-height:58px;padding:0 26px;border-radius:18px;font-size:18px;font-weight:800;cursor:pointer;border:2px solid var(--border);background:var(--surface);color:var(--ink);}' +
      '.aa-btn.primary{background:var(--tide);border-color:var(--tide);color:#fff;min-width:200px;}' +
      '.aa-btn:disabled{opacity:.4;cursor:default;}' +
      '#aaOut{padding:0 30px 8px;}' +
      '.aa-actions{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin:10px 0 16px;}' +
      '.aa-metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:18px 0 14px;}' +
      '.aa-metric{background:var(--surface2);border-radius:18px;padding:14px 16px;}' +
      '.aa-metric b{display:block;font-size:34px;font-family:var(--font-num,inherit);}' +
      '.aa-metric span{font-size:15px;color:var(--text2);font-weight:700;}' +
      '.aa-warn{background:var(--cleaning-t);color:var(--cleaning-s);border-radius:14px;padding:12px 16px;font-size:16px;margin-bottom:8px;font-weight:700;line-height:1.5;}' +
      '.aa-err{background:var(--uncleaned-t);color:var(--uncleaned-s);border-radius:14px;padding:14px 16px;font-size:17px;margin:14px 0;font-weight:800;}' +
      '.aa-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin:14px 0;}' +
      '.aa-card{border:2px solid var(--border);border-radius:20px;padding:16px;}' +
      '.aa-card-h{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:10px;flex-wrap:wrap;}' +
      '.aa-card-h b{font-size:20px;}' +
      '.aa-card-h span{font-size:14px;color:var(--text2);font-weight:700;}' +
      '.aa-li{font-size:20px;line-height:1;display:flex;gap:12px;align-items:center;min-height:50px;border-top:1px solid var(--fog);font-family:var(--font-num,inherit);font-weight:800;}' +
      '.aa-li i{font-style:normal;color:var(--text2);width:22px;text-align:right;font-size:15px;font-weight:600;}' +
      '.aa-tag{font-size:14px;font-weight:800;padding:5px 12px;border-radius:999px;font-family:inherit;}' +
      '.aa-tag.turnover{background:var(--uncleaned-t);color:var(--uncleaned-s);}' +
      '.aa-tag.checkoutOnly{background:var(--cleaning-t);color:var(--cleaning-s);}' +
      '.aa-tag.arrivalOnly{background:var(--inspection-t);color:var(--inspection-s);}' +
      '.aa-keep{font-size:13px;color:var(--text2);font-weight:600;}' +
      '.aa-note{font-size:15px;color:var(--text2);margin:8px 0 12px;line-height:1.5;}' +
      '@media(max-width:640px){#aaModal{padding:0;align-items:stretch;}.aa-box{width:100% !important;max-height:100vh;height:100%;border-radius:0 !important;}.aa-body{padding:20px 16px 8px;}#aaOut{padding:0 16px 8px;}.aa-bar{padding:12px 16px calc(12px + env(safe-area-inset-bottom));}.aa-btn.primary{flex:1;min-width:0;white-space:nowrap;padding:0 12px;}.aa-bar .aa-sum{display:none;}.aa-title{font-size:22px;}.aa-step span{display:block;margin-top:2px;}.aa-step b{font-size:18px;}.aa-metrics{gap:8px;}.aa-metric b{font-size:28px;}}';
    document.head.appendChild(st);
  }

  function ensureModal() {
    if (el('aaModal')) return;
    injectStyle();
    var ov = document.createElement('div');
    ov.className = 'modal-overlay';
    ov.id = 'aaModal';
    ov.innerHTML =
      '<div class="modal-box aa-box" role="dialog" aria-modal="true" aria-labelledby="aaTitle">' +
      '<div class="aa-body">' +
      '<div class="aa-head"><div><div class="aa-title" id="aaTitle">오늘 객실 자동 배정</div><div class="aa-sub" id="aaDate"></div></div>' +
      '<button type="button" class="aa-x" id="aaClose" aria-label="닫기">✕</button></div>' +
      '<div class="aa-step"><i>1</i><div><b>오늘 근무하는 메이드</b> <span>눌러서 선택 · 정비 건수는 비워 두면 자동</span></div></div>' +
      '<div class="aa-maids" id="aaMaids"></div>' +
      '<div class="aa-step"><i>2</i><div><b>PMS 호수 붙여넣기</b> <span>숫자만 인식 · 띄어쓰기·줄바꿈·쉼표 모두 가능</span></div></div>' +
      '<div class="aa-inputs">' +
      '<div class="aa-field co"><div class="aa-fh"><label for="aaCo">오늘 퇴실<small>청소 + 점검 대상</small></label><span class="aa-count" id="aaCoN">0실</span></div><textarea class="aa-ta" id="aaCo" inputmode="numeric" placeholder="예) 301 302 303"></textarea></div>' +
      '<div class="aa-field ar"><div class="aa-fh"><label for="aaAr">오늘 입실<small>이미 청소된 객실은 검수만</small></label><span class="aa-count" id="aaArN">0실</span></div><textarea class="aa-ta" id="aaAr" inputmode="numeric" placeholder="예) 302 401 503"></textarea></div>' +
      '</div>' +
      '</div>' +
      '<div id="aaOut"></div>' +
      '<div class="aa-bar"><span class="aa-sum" id="aaSum"></span><button type="button" class="aa-btn primary" id="aaPreview">배정안 미리보기</button></div>' +
      '</div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeAA(); });
    document.body.appendChild(ov);
    el('aaClose').addEventListener('click', closeAA);
    el('aaPreview').addEventListener('click', onPreview);
    el('aaCo').addEventListener('input', updateCounts);
    el('aaAr').addEventListener('input', updateCounts);
  }

  function updateCounts() {
    var a = parseRooms(el('aaCo').value).length, b = parseRooms(el('aaAr').value).length;
    var ca = el('aaCoN'), cb = el('aaArN');
    ca.textContent = a + '실'; ca.className = 'aa-count' + (a ? ' has' : '');
    cb.textContent = b + '실'; cb.className = 'aa-count' + (b ? ' has' : '');
    var s = el('aaSum'); if (s) s.textContent = AA.sel.size ? ('메이드 ' + AA.sel.size + '명 · 퇴실 ' + a + ' · 입실 ' + b) : '메이드를 선택하세요';
  }

  function closeAA() { if (AA.busy) return; var m = el('aaModal'); if (m) m.classList.remove('open'); }

  function renderMaidControls() {
    var box = el('aaMaids'); box.innerHTML = '';
    var maids = Array.isArray(S.maids) ? S.maids : [];
    var hints = AA.hints || {};
    if (!maids.length) {
      var em = document.createElement('div'); em.className = 'aa-sub'; em.textContent = '등록된 메이드가 없습니다. 설정에서 메이드 승인을 먼저 진행하세요.'; box.appendChild(em);
    }
    maids.forEach(function (name) {
      var on = AA.sel.has(name);
      var card = document.createElement('div'); card.className = 'aa-mcard' + (on ? ' on' : '');
      var top = document.createElement('button'); top.type = 'button'; top.className = 'aa-mtop';
      top.setAttribute('aria-pressed', on ? 'true' : 'false');
      var chk = document.createElement('span'); chk.className = 'aa-mchk'; chk.textContent = on ? '✓' : '';
      var nm = document.createElement('span'); nm.className = 'aa-mname'; nm.textContent = name;
      var stt = document.createElement('span'); stt.className = 'aa-mstate'; stt.textContent = on ? '근무' : '쉼';
      top.appendChild(chk); top.appendChild(nm); top.appendChild(stt);
      top.addEventListener('click', function () {
        if (AA.sel.has(name)) AA.sel.delete(name); else AA.sel.add(name);
        AA.hints = {}; renderMaidControls(); updateCounts();
      });
      card.appendChild(top);
      if (on) {
        var q = AA.quota[name]; var isAuto = (q === '' || q == null);
        var qb = document.createElement('div'); qb.className = 'aa-quota';
        var lab = document.createElement('div'); lab.className = 'aa-qlab'; lab.textContent = '정비 건수 (선택)';
        var sp = document.createElement('div'); sp.className = 'aa-stepper';
        var minus = document.createElement('button'); minus.type = 'button'; minus.className = 'aa-sbtn'; minus.textContent = '−'; minus.disabled = isAuto;
        minus.setAttribute('aria-label', name + ' 정비 건수 줄이기');
        var val = document.createElement('div'); val.className = 'aa-sval' + (isAuto ? ' auto' : ''); val.textContent = isAuto ? '자동' : (q + '실');
        val.setAttribute('role', 'status');
        var plus = document.createElement('button'); plus.type = 'button'; plus.className = 'aa-sbtn'; plus.textContent = '+';
        plus.setAttribute('aria-label', name + ' 정비 건수 늘리기');
        minus.addEventListener('click', function () {
          var c = AA.quota[name];
          if (c === '' || c == null) return;
          AA.quota[name] = (Number(c) <= 0) ? '' : String(Number(c) - 1);
          renderMaidControls();
        });
        plus.addEventListener('click', function () {
          var c = AA.quota[name];
          AA.quota[name] = (c === '' || c == null) ? '1' : String(Number(c) + 1);
          renderMaidControls();
        });
        sp.appendChild(minus); sp.appendChild(val); sp.appendChild(plus);
        qb.appendChild(lab); qb.appendChild(sp);
        if (hints[name]) { var h = document.createElement('div'); h.className = 'aa-hint'; h.textContent = '균형 맞는 범위 ' + hints[name][0] + '~' + hints[name][1] + '건'; qb.appendChild(h); }
        card.appendChild(qb);
      }
      box.appendChild(card);
    });
  }

  function renderQuotaRows(hints) { AA.hints = hints || {}; renderMaidControls(); }

  function prepare() {
    var co = parseRooms(el('aaCo').value), ar = parseRooms(el('aaAr').value);
    var rooms = (S.rooms || []).map(function (r) { return { roomNo: String(r.roomNo), status: normStatus(r.status), maidName: r.maidName || '' }; });
    var st = {}; rooms.forEach(function (r) { st[r.roomNo] = r.status; });
    var warn = [];
    var coSet = new Set(co), arEff = [];
    var needClean = [], occ = [], vacCo = [];
    ar.forEach(function (no) {
      var s = st[no];
      if (s === undefined || coSet.has(no)) { arEff.push(no); return; }
      if (s === 'uncleaned' || s === 'cleaning') { coSet.add(no); needClean.push(no); arEff.push(no); return; }
      if (s === 'occupied') { occ.push(no); return; }
      arEff.push(no);
    });
    if (needClean.length) warn.push('입실 객실이 아직 정비 전 상태라 정비 대상으로 분류했습니다: ' + needClean.join(', '));
    if (occ.length) warn.push('재실 상태인데 퇴실 목록에 없어 제외했습니다(확인 필요): ' + occ.join(', '));
    co.forEach(function (no) { if (st[no] === 'vacant') vacCo.push(no); });
    if (vacCo.length) warn.push('퇴실 목록에 있으나 이미 공실완료 상태입니다(확인 필요): ' + vacCo.join(', '));
    // 앱 데이터와 대조
    var today = S.stayToday || todayKst();
    if (S.stays && today) {
      var onlyApp = [], onlyIn = [];
      Object.keys(S.stays).forEach(function (no) {
        var s = S.stays[no]; if (!s || !s.checkoutDate) return;
        if (s.checkoutDate === today && (st[no] === 'occupied') && !coSet.has(no)) onlyApp.push(no);
      });
      co.forEach(function (no) {
        var s = S.stays[no];
        if (st[no] === 'occupied' && s && s.checkoutDate && s.checkoutDate !== today) onlyIn.push(no + '(' + s.checkoutDate.slice(5).replace('-', '/') + ')');
      });
      if (onlyApp.length) warn.push('앱 퇴실예정은 오늘인데 입력에 없습니다: ' + onlyApp.sort(byRoomNo).join(', '));
      if (onlyIn.length) warn.push('입력에는 있으나 앱 퇴실예정일이 다릅니다(연장 확인): ' + onlyIn.join(', '));
    }
    var param = { checkouts: Array.from(coSet), arrivals: arEff, maids: Array.from(AA.sel), rooms: rooms };
    return { param: param, warnings: warn, statusMap: st };
  }

  function readQuotas() {
    var q = {};
    Array.from(AA.sel).forEach(function (name) {
      var v = AA.quota[name];
      if (v === '' || v == null) return;
      q[name] = Number(v);
    });
    return q;
  }

  function hintRanges(prep) {
    var hints = {};
    var names = Array.from(AA.sel);
    if (names.length < 2) return hints;
    var base = planAssignment(Object.assign({}, prep.param));
    if (!base.ok) return hints;
    var n = base.plan.filter(function (t) { return t.kind !== 'arrivalOnly'; }).length;
    names.forEach(function (name) {
      var lo = null, hi = null;
      for (var q = 0; q <= n; q++) {
        var quotas = {}; quotas[name] = q;
        var r = planAssignment(Object.assign({}, prep.param, { quotas: quotas }));
        if (!r.ok) continue;
        var L = r.summary.maids.map(function (m) { return m.load; });
        if (Math.max.apply(null, L) - Math.min.apply(null, L) <= 15) { if (lo === null) lo = q; hi = q; }
      }
      if (lo !== null) hints[name] = [lo, hi];
    });
    return hints;
  }

  function onPreview() {
    var out = el('aaOut');
    if (!AA.sel.size) { out.innerHTML = '<div class="aa-err">오늘 근무하는 메이드를 선택하세요.</div>'; return; }
    var prep = prepare();
    if (!prep.param.checkouts.length && !prep.param.arrivals.length) { out.innerHTML = '<div class="aa-err">퇴실 또는 입실 객실 번호를 입력하세요.</div>'; return; }
    var quotas = readQuotas();
    var bad = Object.keys(quotas).filter(function (k) { return !Number.isInteger(quotas[k]) || quotas[k] < 0; });
    if (bad.length) { out.innerHTML = '<div class="aa-err">정비 건수는 0 이상의 정수로 입력하세요: ' + escH(bad.join(', ')) + '</div>'; return; }
    var res = planAssignment(Object.assign({}, prep.param, { quotas: quotas }));
    AA.plan = res; AA.statusMap = prep.statusMap;
    renderQuotaRows(hintRanges(prep));
    renderPreview(res, prep.warnings);
    try { out.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
  }

  function renderPreview(res, extraWarn) {
    var out = el('aaOut'); var h = '';
    (extraWarn || []).concat(res.warnings || []).forEach(function (w) { h += '<div class="aa-warn">⚠ ' + escH(w) + '</div>'; });
    if (!res.ok) { out.innerHTML = h + '<div class="aa-err">' + escH(res.error) + '</div>'; return; }
    var c = res.summary.counts;
    h += '<div class="aa-metrics"><div class="aa-metric"><b>' + c.turnover + '</b><span>당일 회전</span></div>' +
      '<div class="aa-metric"><b>' + c.checkoutOnly + '</b><span>퇴실만</span></div>' +
      '<div class="aa-metric"><b>' + c.arrivalOnly + '</b><span>검수만</span></div></div>';
    h += '<div class="aa-cards">';
    res.summary.maids.forEach(function (m) {
      h += '<div class="aa-card"><div class="aa-card-h"><b>' + escH(m.name) + '</b><span>' + m.rooms + '실 · 예상 ' + m.minLo + '~' + m.minHi + '분</span></div>';
      res.plan.filter(function (t) { return t.maid === m.name; }).sort(function (a, b) { return a.order - b.order; }).forEach(function (t) {
        h += '<div class="aa-li"><i>' + t.order + '</i><span>' + escH(t.roomNo) + '</span><span class="aa-tag ' + t.kind + '">' + KIND_LABEL[t.kind] + '</span>' + (t.kept ? '<span class="aa-keep">기존 배정 유지</span>' : '') + '</div>';
      });
      h += '</div>';
    });
    var other = res.plan.filter(function (t) { return t.maid && res.summary.maids.every(function (m) { return m.name !== t.maid; }); });
    if (other.length) h += '<div class="aa-warn">⚠ 오늘 근무자가 아닌 메이드에게 이미 배정된 객실: ' + escH(other.map(function (t) { return t.roomNo + '(' + t.maid + ')'; }).join(', ')) + '</div>';
    var newItems = res.plan.filter(function (t) { return !t.kept; });
    var toInsp = newItems.filter(function (t) { return t.kind === 'arrivalOnly' && AA.statusMap[t.roomNo] === 'vacant'; }).length;
    h += '<div class="aa-note">확정하면 새로 배정되는 ' + newItems.length + '실이 앱에 반영됩니다.' + (toInsp ? ' 검수만 하는 ' + toInsp + '실은 인스펙션 상태로 바뀝니다.' : '') + ' 이미 배정된 객실은 그대로 둡니다.</div>';
    h += '<div class="aa-actions"><button type="button" class="aa-btn" id="aaCancel">취소</button><button type="button" class="aa-btn primary" id="aaApply"' + (newItems.length ? '' : ' disabled') + '>' + newItems.length + '실 배정 확정</button></div>';
    out.innerHTML = h;
    var cn = el('aaCancel'); if (cn) cn.addEventListener('click', function () { out.innerHTML = ''; AA.plan = null; });
    var ap = el('aaApply'); if (ap) ap.addEventListener('click', applyPlan);
  }

  async function applyPlan() {
    if (AA.busy || !AA.plan || !AA.plan.ok) return;
    var items = AA.plan.plan.filter(function (t) { return !t.kept; });
    if (!items.length) { toast('새로 배정할 객실이 없습니다'); return; }
    AA.busy = true;
    var failed = [], skipped = [], done = 0;
    showLoad('0 / ' + items.length + ' 처리 중...');
    try {
      for (var i = 0; i < items.length; i++) {
        var t = items[i];
        var fresh = (S.rooms || []).find(function (r) { return String(r.roomNo) === t.roomNo; });
        if (fresh && String(fresh.maidName || '').trim()) { skipped.push(t.roomNo); done++; continue; }
        try {
          var r = await api({ action: 'assignMaid', roomNo: t.roomNo, maidName: t.maid });
          if (r && r.ok === false) throw new Error(r.error || 'assignMaid');
          if (t.kind === 'arrivalOnly') {
            var cur = fresh ? normStatus(fresh.status) : AA.statusMap[t.roomNo];
            if (cur === 'vacant') {
              r = await api({ action: 'updateRoom', roomNo: t.roomNo, status: 'inspection', updaterName: S.name, updaterRole: S.role });
              if (r && r.ok === false) throw new Error(r.error || 'updateRoom');
            }
            r = await api({ action: 'assignInspector', roomNo: t.roomNo, inspectorName: t.maid });
            if (r && r.ok === false) throw new Error(r.error || 'assignInspector');
          }
        } catch (e) { failed.push(t.roomNo); }
        done++;
        var lm = el('loadingMsg'); if (lm) lm.textContent = done + ' / ' + items.length + ' 처리 중...';
      }
    } finally {
      hideLoad(); AA.busy = false;
    }
    var fullPlan = AA.plan.plan.slice();
    var m = el('aaModal'); if (m) m.classList.remove('open');
    AA.plan = null; var out = el('aaOut'); if (out) out.innerHTML = '';
    try { await loadRooms(true); } catch (e) {}
    /* 메이드 화면용 오늘 계획 저장. 실패해도 배정은 그대로 두고 경고만 한다 */
    var planSaved = await saveDailyPlan(fullPlan, failed.concat(skipped));
    var ok = items.length - failed.length - skipped.length;
    var msg = '✅ ' + ok + '실 배정 완료';
    if (skipped.length) msg += ' · 이미 배정되어 건너뜀 ' + skipped.length + '실(' + skipped.join(', ') + ')';
    if (failed.length) msg += ' · ⚠ 실패 ' + failed.length + '실(' + failed.join(', ') + ') 다시 확인하세요';
    if (!planSaved) msg += ' · ⚠ 메이드 화면 순서 저장 실패(배정은 완료)';
    toast(msg);
  }

  /* 계획 → DailyPlan 저장 항목. 배정 실패·건너뛴 객실은 빼고, 메이드별 순서를 1부터 다시 매긴다(빈 번호 방지).
   * 순서가 없는 항목(오늘 근무자가 아닌 메이드의 기존 배정)은 order 0 = 태그만 표시. */
  function buildPlanItems(plan, exclude) {
    var ex = {}; (exclude || []).forEach(function (n) { ex[String(n)] = 1; });
    var rows = (plan || []).filter(function (t) { return t && t.roomNo && !ex[String(t.roomNo)]; }).map(function (t) {
      return { roomNo: String(t.roomNo), kind: t.kind, order: t.order > 0 ? t.order : 0, maid: String(t.maid || '') };
    });
    var byMaid = {};
    rows.forEach(function (r) { if (r.order > 0) (byMaid[r.maid] = byMaid[r.maid] || []).push(r); });
    Object.keys(byMaid).forEach(function (k) {
      byMaid[k].sort(function (a, b) { return a.order - b.order; }).forEach(function (r, i) { r.order = i + 1; });
    });
    return rows;
  }

  async function saveDailyPlan(plan, exclude) {
    try {
      var items = buildPlanItems(plan, exclude);
      var r = await api({ action: 'setDailyPlan', date: todayKst(), items: items });
      return !!(r && r.ok);
    } catch (e) { return false; }
  }

  function openAutoAssign() {
    if (S.role !== 'admin') return;
    ensureModal();
    el('aaDate').textContent = (S.stayToday || todayKst());
    AA.inited = true; /* 오늘 근무자는 매번 직접 선택(미리 선택하지 않음) */
    AA.sel.forEach(function (n) { if (!(S.maids || []).includes(n)) AA.sel.delete(n); });
    AA.hints = {}; renderMaidControls(); updateCounts();
    el('aaOut').innerHTML = '';
    el('aaModal').classList.add('open');
  }

  window.openAutoAssign = openAutoAssign;
  window.AutoAssign = { planAssignment: planAssignment, buildPlanItems: buildPlanItems, DEFAULT_MIN: DEFAULT_MIN, DEFAULT_WEIGHTS: DEFAULT_WEIGHTS };
})();
