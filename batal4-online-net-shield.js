/* ============================================================================
   batal4-online-net-shield.js — بند ٧: درع انقطاع الشبكة + زرار «كمّل»
   يُحقن بعد batalnet-sio.js و batal4-online-server-hook.js.
   الفكرة:
   - أثناء المباراة لو الاتصال بالسيرفر اتقطع: اللعب بيتقفل بصريًا (مش بيتلغي)،
     وتظهر شاشة «انقطع الاتصال» بعدّاد ومحاولات إعادة الاتصال.
   - أول ما الاتصال يرجع: الشاشة بتتحول لـ«رجعت — اضغط كمّل».
   - زرار «كمّل» بيقفل الشاشة ويعيد مزامنة الحالة (المضيف يبعت الحالة، واللاعب يطلبها).
   - مفيش أي إلغاء تلقائي للمباراة، ومفيش خسارة نتيجة بسبب النت.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__b4NetShield) return;
  window.__b4NetShield = { v: 1, at: Date.now() };

  var POLL = 1000;
  var SHOW_AFTER = 1500;       // ما تظهرش الشاشة لأول ١.٥ ثانية (قطعة عابرة)
  var GIVE_UP_AFTER = 90000;   // بعد ٩٠ ثانية نضيف زرار «خروج للقائمة»

  var st = { inMatch: false, downSince: 0, overlay: null, waiting: false };

  function txt(n) { return (n && n.textContent || '').replace(/\s+/g, ' ').trim(); }
  function Net() { return window.BatalNet || null; }
  function Online() { return window.BatalOnline || null; }
  function connected() {
    var n = Net();
    if (!n) return false;
    if (n.sio && typeof n.sio.connected === 'boolean') return n.sio.connected;
    return !!(n.mqttReady || n.wsReady);
  }
  function inMatch() {
    var o = Online();
    try { return !!(o && o.isMatchActive && o.isMatchActive()); } catch (e) { return false; }
  }
  function log() { try { console.log.apply(console, ['[net-shield]'].concat([].slice.call(arguments))); } catch (e) {} }

  function buildOverlay() {
    if (st.overlay) return st.overlay;
    var wrap = document.createElement('div');
    wrap.id = 'b4Shield';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483550;display:flex;align-items:center;justify-content:center;' +
      'background:rgba(4,8,20,.82);backdrop-filter:blur(4px);font-family:system-ui,Tahoma,sans-serif;padding:20px';
    wrap.innerHTML =
      '<div style="max-width:440px;width:100%;background:#0e1730;border:1px solid rgba(160,190,255,.35);border-radius:22px;' +
      'padding:24px;text-align:center;color:#eef3ff;box-shadow:0 24px 70px #000b">' +
      '<div id="b4ShieldIco" style="font-size:42px;line-height:1">📡</div>' +
      '<h3 id="b4ShieldTitle" style="margin:10px 0 6px;font-size:21px">انقطع الاتصال</h3>' +
      '<p id="b4ShieldMsg" style="margin:0 0 16px;color:#a9b4cf;font-size:14px;line-height:1.8">المباراة متوقفة عندك بس — مش خسرت حاجة.<br>بنحاول نرجّع الاتصال…</p>' +
      '<div id="b4ShieldBtns" style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"></div>' +
      '<div id="b4ShieldFoot" style="margin-top:14px;color:#7b8aa6;font-size:12px"></div>' +
      '</div>';
    document.body.appendChild(wrap);
    st.overlay = wrap;
    return wrap;
  }

  function setState(kind) {
    var ico = document.getElementById('b4ShieldIco');
    var title = document.getElementById('b4ShieldTitle');
    var msg = document.getElementById('b4ShieldMsg');
    var btns = document.getElementById('b4ShieldBtns');
    if (!ico) return;
    if (kind === 'down') {
      ico.textContent = '📡';
      title.textContent = 'انقطع الاتصال';
      msg.innerHTML = 'المباراة متوقفة عندك بس — مش خسرت حاجة.<br>بنحاول نرجّع الاتصال…';
      btns.innerHTML = '';
    } else if (kind === 'back') {
      ico.textContent = '✅';
      title.textContent = 'رجعت للاتصال';
      msg.innerHTML = 'المباراة زي ما هي. اضغط «كمّل» عشان ترجع تكمل من نفس الدور.';
      btns.innerHTML = '<button id="b4ShieldResume" style="background:#ffd166;color:#1a1a1a;border:0;border-radius:14px;' +
        'padding:13px 26px;font-weight:900;font-size:16px;cursor:pointer">كمّل ▶</button>';
      var b = document.getElementById('b4ShieldResume');
      if (b) b.onclick = resume;
    }
  }

  function foot(extra) {
    var f = document.getElementById('b4ShieldFoot');
    if (f) f.textContent = extra || '';
  }

  function showDown() {
    var w = buildOverlay();
    w.style.display = 'flex';
    setState('down');
    // زرار خروج بعد مهلة طويلة
    setTimeout(function () {
      if (!st.overlay || st.overlay.style.display === 'none') return;
      if (connected()) return;
      var btns = document.getElementById('b4ShieldBtns');
      if (btns && !document.getElementById('b4ShieldQuit')) {
        btns.innerHTML = '<button id="b4ShieldQuit" style="background:transparent;color:#cbd5e1;border:1px solid rgba(160,190,255,.35);' +
          'border-radius:14px;padding:12px 18px;font-weight:700;cursor:pointer">خروج للقائمة</button>';
        var q = document.getElementById('b4ShieldQuit');
        if (q) q.onclick = function () {
          hide();
          try { if (Online() && Online().exitToHome) Online().exitToHome(); } catch (e) {}
        };
      }
    }, GIVE_UP_AFTER);
  }

  function showBack() {
    buildOverlay().style.display = 'flex';
    setState('back');
    foot('اتصال السيرفر رجع — الحالة هتتزامن بعد الضغط.');
  }

  function hide() {
    if (st.overlay) st.overlay.style.display = 'none';
    st.waiting = false;
  }

  function resume() {
    hide();
    try { syncNow(); } catch (e) { log('sync failed', e && e.message); }
    log('resumed by user');
  }

  /* إعادة المزامنة بعد الرجوع:
     - المضيف: يعيد نشر حالة الغرفة الحالية (عشان أي لاعب فاته أي حدث).
     - اللاعب: يطلب حالة من المضيف (MATCH_SYNC). */
  function syncNow() {
    var n = Net();
    if (!n || !n.roomCode) return;
    var o = Online();
    var ctx = null;
    try { ctx = o && o.getMatchContext ? o.getMatchContext() : null; } catch (e) {}
    if (ctx && ctx.isHost && n.localRetainedCache && n.localRetainedCache.get(n.roomCode)) {
      var cached = n.localRetainedCache.get(n.roomCode);
      try { n.publishState(n.roomCode, cached); } catch (e) {}
      log('host republished state');
    } else if (n.publishEvent) {
      try {
        n.publishEvent(n.roomCode, { type: 'MATCH_SYNC', peerId: n.peerId, matchId: ctx && ctx.matchId, at: Date.now() });
      } catch (e) {}
      log('requested MATCH_SYNC');
    }
  }

  /* الحلقة الرئيسية */
  setInterval(function () {
    var now = Date.now();
    var m = inMatch();
    if (!m) {
      if (st.inMatch) { st.inMatch = false; st.downSince = 0; hide(); }
      return;
    }
    if (!st.inMatch) { st.inMatch = true; st.downSince = 0; }

    if (!connected()) {
      if (!st.downSince) st.downSince = now;
      var forMs = now - st.downSince;
      if (forMs > SHOW_AFTER) {
        if (!st.overlay || st.overlay.style.display === 'none') showDown();
        foot('منقطع من ' + Math.round(forMs / 1000) + ' ثانية — بنحاول…');
        // محاولة إعادة اتصال يدوية كل ٨ ثواني
        if (forMs % 8000 < POLL) {
          try { if (Net() && Net().sio && Net().sio.socket && Net().sio.socket.connect) Net().sio.socket.connect(); } catch (e) {}
        }
      }
    } else if (st.downSince) {
      var wasDown = now - st.downSince;
      st.downSince = 0;
      if (wasDown > SHOW_AFTER) { showBack(); log('reconnected after', wasDown, 'ms'); }
      else if (st.overlay) hide();
    }
  }, POLL);

  /* لو الصفحة رجعت من الخلفية بعد انقطاع طويل، نعيد المحاولة فورًا */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    if (!connected()) { try { if (Net() && Net().sio && Net().sio.socket && Net().sio.socket.connect) Net().sio.socket.connect(); } catch (e) {} }
  });

  log('installed');
})();
