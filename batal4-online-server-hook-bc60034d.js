/* ============================================================================
   batal4-online-server-hook.js — بند ٢ (العميل): ربط صفحة اللعبة بسيرفر الغرف
   يتطلب: batalnet-sio.js محقون قبله (يعرّف BatalNet.createRoom / joinRoom / sio)
   لا يعتمد على مكتبات. آمن لو اتحقن أكتر من مرة.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__b4ServerHook) return;
  window.__b4ServerHook = { v: 2, at: Date.now() };

  var CREATE_WAIT = 70000;   // السيرفر بيصحى من النوم
  var JOIN_WAIT = 45000;
  var GATE_WAIT = 15000;     // أقصى انتظار للاتصال قبل رسالة الخطأ
  var state = { bypass: false, mapping: {}, gateTimer: null, joinBusy: false, lastState: {}, lastCode: '', bots: [] };

  function txt(n) { return (n && n.textContent || '').replace(/\s+/g, ' ').trim(); }
  function Net() { return window.BatalNet || null; }
  function sio() { return Net() && Net().sio ? Net().sio : null; }
  function ready() { var s = sio(); return !!(s && s.connected); }
  function log() { try { console.log.apply(console, ['[server-hook]'].concat([].slice.call(arguments))); } catch (e) {} }

  /* ---------- واجهة صغيرة للرسائل ---------- */
  function toast(msg, kind) {
    var id = 'b4HookToast';
    var old = document.getElementById(id); if (old) old.remove();
    var d = document.createElement('div');
    d.id = id;
    d.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:24px;z-index:2147483600;max-width:min(92vw,520px);' +
      'background:' + (kind === 'err' ? '#3a1020' : '#0e1730') + ';border:1px solid ' + (kind === 'err' ? '#ff7b8a77' : '#7ea6ff55') + ';' +
      'color:' + (kind === 'err' ? '#ffe3e8' : '#e8efff') + ';border-radius:16px;padding:14px 18px;font:700 15px/1.6 system-ui,Tahoma,sans-serif;' +
      'box-shadow:0 18px 44px #000a;text-align:center';
    d.textContent = msg;
    document.body.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.remove(); }, kind === 'err' ? 6000 : 3200);
  }

  function gateOverlay(text) {
    var id = 'b4HookGate';
    var old = document.getElementById(id); if (old) old.remove();
    var b = document.createElement('div');
    b.id = id;
    b.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:rgba(4,8,20,.74);display:flex;align-items:center;justify-content:center;padding:20px';
    b.innerHTML = '<div style="max-width:420px;width:100%;background:#0e1730;border:1px solid #7ea6ff55;border-radius:20px;padding:22px;text-align:center;color:#eef3ff;font:600 15px/1.7 system-ui,Tahoma,sans-serif">' +
      '<div style="font-size:36px">📡</div><h3 style="margin:8px 0 6px;font-size:19px">' + text + '</h3>' +
      '<p id="b4HookGateMsg" style="margin:0;color:#a9b4cf;font-size:14px">بنحاول نتصل بسيرفر الغرف…</p></div>';
    document.body.appendChild(b);
    return b;
  }
  function closeGate() { var g = document.getElementById('b4HookGate'); if (g) g.remove(); }

  /* ---------- 1) بوابة الاتصال ---------- */
  function waitForConnection(cb) {
    if (ready()) return cb(true);
    var box = gateOverlay('جارٍ الاتصال بسيرفر الغرف…');
    var started = Date.now();
    var iv = setInterval(function () {
      if (ready()) {
        clearInterval(iv);
        var m = document.getElementById('b4HookGateMsg');
        if (m) m.textContent = 'تم الاتصال ✓';
        setTimeout(closeGate, 350);
        return cb(true);
      }
      var m2 = document.getElementById('b4HookGateMsg');
      if (m2) m2.textContent = 'محاولة ' + ((sio() && sio().attempts) || 1) + ' — السيرفر ممكن يكون بيصحى من النوم (٤٥ ثانية)';
      if (Date.now() - started > GATE_WAIT) {
        clearInterval(iv);
        box.innerHTML = '<div style="max-width:430px;width:100%;background:#2a1020;border:1px solid #ff7b8a55;border-radius:20px;padding:22px;text-align:center;color:#ffe3e8;font:600 15px/1.7 system-ui,Tahoma,sans-serif">' +
          '<div style="font-size:36px">🔌</div><h3 style="margin:8px 0 6px;font-size:19px">تعذّر الاتصال بسيرفر الغرف</h3>' +
          '<p style="margin:0 0 14px;color:#ffc2cb;font-size:14px">اتأكد من الإنترنت وجرّب تاني. الغرفة مش هتتعمل غير لما الاتصال يرجع.</p>' +
          '<button id="b4HookRetry" style="background:#ffd166;color:#1a1a1a;border:0;border-radius:14px;padding:12px 20px;font-weight:800;cursor:pointer">إعادة المحاولة</button></div>';
        var btn = document.getElementById('b4HookRetry');
        if (btn) btn.onclick = function () {
          closeGate();
          try { if (Net() && Net().sio && Net().sio.socket && Net().sio.socket.connect) Net().sio.socket.connect(); } catch (e) {}
          waitForConnection(cb);
        };
        cb(false);
      }
    }, 800);
  }

  /* ---------- 2) إنشاء الغرفة على السيرفر ---------- */
  function adoptCode(localCode, serverCode) {
    if (!localCode || !serverCode || localCode === serverCode) return;
    state.mapping[localCode] = serverCode;
    var n = Net();
    if (n && n.roomCode === localCode) n.roomCode = serverCode;
    // استبدال الكود واللينك الظاهرين في اللوبي
    var walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    while (walk.nextNode()) {
      var v = walk.currentNode.nodeValue || '';
      if (v.indexOf(localCode) !== -1) nodes.push(walk.currentNode);
    }
    nodes.forEach(function (nd) { nd.nodeValue = nd.nodeValue.split(localCode).join(serverCode); });
    var links = document.querySelectorAll('a[href*="' + localCode + '"],input[value*="' + localCode + '"]');
    for (var i = 0; i < links.length; i++) {
      if (links[i].tagName === 'A') links[i].href = links[i].href.split(localCode).join(serverCode);
      else links[i].value = String(links[i].value).split(localCode).join(serverCode);
    }
    log('adopted server code', serverCode, 'instead of', localCode);
  }

  function registerRoomOnServer(localCode, info) {
    var n = Net();
    if (!n || !ready()) return Promise.resolve(localCode);
    if (n.__b4Registered && n.__b4Registered[localCode]) return Promise.resolve(localCode);
    n.__b4Registered = n.__b4Registered || {};
    n.__b4Registered[localCode] = true;
    var sock = n.sio && n.sio.socket;
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return; done = true;
        delete n.__b4Registered[localCode];
        var m = 'السيرفر ماردّش في الوقت المناسب — جرّب تاني.';
        toast(m, 'err'); reject(new Error(m));
      }, CREATE_WAIT);
      function finish(err, code) {
        if (done) return; done = true; clearTimeout(timer);
        if (err) { delete n.__b4Registered[localCode]; toast('تعذّر إنشاء الغرفة على السيرفر — ' + err, 'err'); return reject(new Error(err)); }
        adoptCode(localCode, code);
        resolve(code);
      }
      try {
        if (sock && sock.emit) {
          // بنبعت الكود بنفسنا عشان المحول مش بيمرره
          sock.emit('room:create', { peerId: n.peerId, name: info.name || '', hero: info.hero || '', code: localCode }, function (res) {
            if (res && res.ok && res.code) finish(null, res.code);
            else finish((res && res.error) || 'السيرفر رفض إنشاء الغرفة');
          });
        } else if (n.createRoom) {
          n.createRoom({ name: info.name, hero: info.hero, code: localCode }).then(function (c) { finish(null, c); }, function (e) { finish(e && e.message || 'فشل'); });
        } else {
          finish('مفيش اتصال بسيرفر الغرف');
        }
      } catch (e) { finish(e && e.message || 'خطأ'); }
    });
  }

  /* ---------- 3) ربط أزرار الويزارد ---------- */
  function hookClicks() {
    document.addEventListener('click', function (ev) {
      if (state.bypass) return;
      var t = ev.target;
      while (t && t !== document.body && t.tagName !== 'BUTTON') t = t.parentElement;
      if (!t || t.tagName !== 'BUTTON') return;
      var label = txt(t);

      // إنشاء الغرفة
      if (/أنشئ الغرفة|احصل على الرابط/.test(label)) {
        if (ready()) { registerRoomOnServerSoon(); return; }
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation && ev.stopImmediatePropagation();
        waitForConnection(function (ok) {
          if (ok) {
            registerRoomOnServerSoon();
            // إعادة تنفيذ الضغطة بعد نجاح الاتصال
            setTimeout(function () {
              state.bypass = true;
              try { t.click(); } catch (e) {}
              setTimeout(function () { state.bypass = false; }, 400);
            }, 300);
          }
        });
        return;
      }

      // الدخول بكود
      if (/دخول الغرفة/.test(label)) {
        var n = Net();
        if (!n || !n.joinRoom) return;
        if (state.joinBusy) { ev.preventDefault(); ev.stopPropagation(); return; }
        var code = '';
        var inputs = document.querySelectorAll('input');
        for (var i = 0; i < inputs.length; i++) {
          var v = String(inputs[i].value || '').trim().toUpperCase();
          if (/^[A-Z0-9]{6}$/.test(v)) { code = v; break; }
        }
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation && ev.stopImmediatePropagation();
        if (!code) { toast('اكتب كود الغرفة الأول (٦ حروف/أرقام)', 'err'); return; }
        state.joinBusy = true;
        var heroEl = document.querySelector('.v5-hero-card.on b');
        var info = { code: code, name: (document.getElementById('v5WizName') || {}).value || '', hero: '' };
        n.joinRoom(info).then(function (res) {
          state.joinBusy = false;
          state.bypass = true;
          try { t.click(); } catch (e) {}
          setTimeout(function () { state.bypass = false; }, 500);
        }).catch(function (e) {
          state.joinBusy = false;
          toast((e && e.message) || 'تعذّر الدخول للغرفة', 'err');
        });
        return;
      }
    }, true);
  }

  // إنشاء الغرفة على السيرفر بعد ما التطبيق يولّد الكود (نلتقط أول نشر حالة)
  function registerRoomOnServerSoon() {
    var n = Net(); if (!n) return;
    if (n.__b4PublishHooked) return;
    n.__b4PublishHooked = true;
    var prev = n.publishState.bind(n);
    n.publishState = function (code, obj) {
      try { if (obj) { state.lastState[code] = obj; state.lastCode = code; } } catch (e) {}
      var isFirst = !n.__b4Seen || !n.__b4Seen[code];
      n.__b4Seen = n.__b4Seen || {};
      n.__b4Seen[code] = true;
      if (isFirst && obj && obj.hostPeerId === n.peerId) {
        var hero = (obj.players && obj.players[0] && obj.players[0].hero) || '';
        var nm = (obj.players && obj.players[0] && obj.players[0].name) || '';
        // ١) الواجهة تتحدّث فورًا بالكود المحلي (السيرفر بيقبل نفس الكود)
        var res = prev(code, obj);
        // ٢) التسجيل على السيرفر في الخلفية
        registerRoomOnServer(code, { name: nm, hero: hero }).then(function (serverCode) {
          if (serverCode && serverCode !== code) { prev(serverCode, obj); }
        }).catch(function () { /* الرسالة ظهرت بالفعل */ });
        return res;
      }
      var mapped = state.mapping[code] || code;
      return prev(mapped, obj);
    };
    // الأحداث كذلك تتبعت بالكود الصح
    var prevEv = n.publishEvent.bind(n);
    n.publishEvent = function (code, obj) {
      return prevEv(state.mapping[code] || code, obj);
    };
  }

  /* ---------- 4) إضافة بوتات (بند ٣) ---------- */
  var botSeq = 0;
  function isBotId(id) { return String(id || '').indexOf('bot_') === 0; }

  function addBot() {
    try {
      var n = Net();
      if (!n || !n.publishState) return false;
      // لو الشاشات الجديدة أنشأت الغرفة مباشرة (من غير زرار الويزارد القديم)
      // لازم نتأكد إن غلاف publishState متثبّت عشان نحتفظ بآخر حالة.
      try { if (!n.__b4PublishHooked) registerRoomOnServerSoon(); } catch (e) {}
      var code = n.roomCode || state.lastCode;
      var st = code && state.lastState[code];
      if (!st || !st.players) { toast('افتح الغرفة الأول عشان تضيف AI', 'err'); return false; }
      if (st.mode !== 'teams') { toast('«أضف AI» بيشتغل في وضع الفرق بس', 'err'); return false; }
      if (st.hostPeerId && n.peerId && st.hostPeerId !== n.peerId) { toast('المضيف بس هو اللي يضيف AI', 'err'); return false; }
      var cap = Number(st.maxPlayers || 8) || 8;
      var bots = st.players.filter(function (p) { return isBotId(p.peerId); });
      var humans = st.players.filter(function (p) { return !isBotId(p.peerId); });
      var maxBots = Math.floor(cap / 2);
      if (bots.length >= maxBots) { toast('وصلت للحد الأقصى من الـAI (' + maxBots + ')', 'err'); return false; }
      if (st.players.length >= cap) { toast('الغرفة مليانة', 'err'); return false; }
      var t0 = humans.filter(function (p) { return (p.team | 0) === 0; }).length;
      var t1 = humans.filter(function (p) { return (p.team | 0) === 1; }).length;
      var forced = (window.__b4AI && (window.__b4AI.forceTeam === 0 || window.__b4AI.forceTeam === 1)) ? window.__b4AI.forceTeam : null;
      var team = (forced !== null) ? forced : (t0 <= t1 ? 0 : 1);
      botSeq++;
      var heroes = ['black', 'hulk', 'thor', 'ironman', 'batman', 'captain', 'superman', 'flash', 'venom', 'goku', 'vegeta', 'spider'];
      var bot = {
        peerId: 'bot_' + Date.now().toString(36) + '_' + botSeq,
        name: 'AI ' + (bots.length + 1),
        hero: heroes[Math.floor(Math.random() * heroes.length)],
        color: '', team: team, ready: true, isBot: true
      };
      // نضيف من خلال جسر الشاشات لو موجود (بيعدّي على publishRoomState نفسها ويعيد الرسم)
      var applied = false;
      try { if (window.__b4RoomBridge && window.__b4RoomBridge.addPlayers) applied = window.__b4RoomBridge.addPlayers([bot]); } catch (e) {}
      if (!applied) {
        var next = Object.assign({}, st);
        next.players = st.players.concat([bot]);
        next.updatedAt = Date.now();
        n.publishState(code, next);
      }
      state.bots.push(bot);
      window.__b4AI = window.__b4AI || { on: true, pct: 65, minDelay: 2000, maxDelay: 5000, bots: [] };
      window.__b4AI.on = true;
      window.__b4AI.bots = (window.__b4AI.bots || []).concat([bot.peerId]);
      toast('تمت إضافة ' + bot.name + ' للفريق ' + (team + 1));
      log('bot added', bot.peerId, 'team', team);
      return true;
    } catch (e) {
      try { console.warn('[server-hook] addBot failed', e); } catch (_) {}
      toast('تعذّر إضافة AI — الغرفة شغالة عادي', 'err');
      return false;
    }
  }

  function botButtonTick() {
    try {
      var n = Net();
      if (!n || !n.publishState) return;
      if (!n.__b4PublishHooked) { try { registerRoomOnServerSoon(); } catch (e) {} }
      if (!n.roomCode) return;
      var st = state.lastState[n.roomCode];
      if (!st || st.mode !== 'teams') return;
      if (document.getElementById('b4AddBot') || document.getElementById('b4AddBotHook')) return;
      var host = document.querySelector('#v3-content') || document.body;
      if (!host) return;
      var b = document.createElement('button');
      b.id = 'b4AddBotHook';
      b.type = 'button';
      b.textContent = '🤖 أضف AI';
      b.style.cssText = 'margin:10px auto;display:block;border-radius:14px;padding:10px 20px;font:800 15px system-ui,Tahoma,sans-serif;cursor:pointer;background:#1b2a4a;color:#ffd166;border:1px solid #ffd166';
      b.onclick = function (ev) { ev.preventDefault(); addBot(); };
      host.appendChild(b);
    } catch (e) {}
  }
  document.addEventListener('b4:addbot', function () { addBot(); });
  setInterval(botButtonTick, 1500);

  /* ---------- تشغيل ---------- */
  function boot() {
    var n = Net();
    if (!n) return setTimeout(boot, 400);
    if (!n.createRoom) return setTimeout(boot, 800); // استنى batalnet-sio.js
    hookClicks();
    // ثبّت غلاف النشر بدري (قبل إنشاء أي غرفة) عشان آخر حالة تتسجّل من أول نشر
    // BatalNet بيظهر متأخر (batalnet-sio.js) — نستنى لحد ما يبقى موجود ونتثبّت الغلاف
    try { window.__b4HookState = state; } catch (e) {}
    try {
      var tHook = setInterval(function () {
        try {
          var nn = Net();
          if (nn && nn.publishState) { registerRoomOnServerSoon(); clearInterval(tHook); }
        } catch (e) {}
      }, 300);
      if (Net() && Net().publishState) { registerRoomOnServerSoon(); clearInterval(tHook); }
    } catch (e) {}
    log('hook installed; sio connected =', ready());
    // لو الاتصال لسه جاي، بلّغ المستخدم بهدوء في شريط الحالة
    setTimeout(function () { if (!ready()) toast('سيرفر الغرف بيصحى… أول اتصال ممكن ياخد ٤٥ ثانية'); }, 4000);
  }
  boot();
})();
