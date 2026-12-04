/* ============================================================
 * portal-sso.js — 직원 포털 로그인 이어받기 (정비관리·출근관리 공용)
 * 같은 주소(hotelaroundsokcho.github.io)의 포털 Firebase 로그인이 있으면
 * 매번 새로 발급한 ID 토큰을 돌려준다. 없거나 실패하면 null (fail-closed).
 * 토큰은 주소창·저장소에 남기지 않고 요청 본문으로만 서버에 보낸다.
 * ============================================================ */
(function () {
  'use strict';
  var CFG = {
    apiKey: 'AIzaSyBq8Bl5dxD2P_0PJhRfJ7w4mPLpJI8Wo8Q',
    authDomain: 'hotel-around-rsv.firebaseapp.com',
    projectId: 'hotel-around-rsv',
    appId: '1:937935595319:web:6f48d003c308b98f521cb2'
  };
  var VER = '10.14.1';
  var TIMEOUT_MS = 8000;

  function withTimeout(p, ms) {
    return Promise.race([p, new Promise(function (res) { setTimeout(function () { res(null); }, ms); })]);
  }

  async function fetchToken() {
    var base = 'https://www.gstatic.com/firebasejs/' + VER + '/';
    var mods = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js')]);
    var A = mods[0], F = mods[1];
    var app = A.getApps().filter(function (a) { return a.name === '[DEFAULT]'; })[0] || A.initializeApp(CFG);
    var auth = F.getAuth(app);
    var user = await new Promise(function (res) {
      var un = F.onAuthStateChanged(auth, function (u) { un(); res(u || null); }, function () { res(null); });
    });
    if (!user) return null;
    return await user.getIdToken(true); // 강제 갱신: 서버는 같은 토큰을 두 번 받지 않는다
  }

  window.PortalSSO = {
    getIdToken: function () {
      return withTimeout(fetchToken().catch(function () { return null; }), TIMEOUT_MS);
    }
  };
})();
