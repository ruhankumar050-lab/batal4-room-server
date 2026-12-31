/* ============================================================
   بطل المعرفة 4.0 — طبقة سيرفر الغرف (Socket.IO) فوق BatalNet
   Socket.IO هو القناة الأساسية، وMQTT يبقى احتياطيًا لو فشل السوكيت.
   - لا يُعرض كود غرفة قبل أن يؤكده السيرفر (createRoom)
   - إعادة اتصال تلقائية بتراجع تدريجي (backoff)
   - رسالة خطأ واضحة بدل الانتظار للأبد
   - حالة الاتصال المعروضة تتبع الواقع
   ============================================================ */
(function () {
  'use strict';
  if (window.__batalSioLoaded) return;
  window.__batalSioLoaded = true;

  var SOCKET_URL = String(window.BATAL_SOCKET_URL || '').replace(/\/$/, '');
  if (!SOCKET_URL && /^https?:$/.test(location.protocol)) SOCKET_URL = location.origin;
  var JOIN_TIMEOUT_MS = 45000;
  var CREATE_TIMEOUT_MS = 70000;
  var WARMUP_AFTER_MS = 6000;

  var state = {
    socket: null,
    connected: false,
    connecting: false,
    attempts: 0,
    lastError: '',
    everConnected: false,
    joining: null
  };

  function notify(msg) {
    state.lastError = msg || '';
    try { if (typeof window.toast3 === 'function') window.toast3(msg); } catch (e) { }
    try { if (typeof window.toast === 'function') window.toast(msg); } catch (e) { }
  }

  function loadClient(cb) {
    if (window.io && window.io.connect) return cb(null);
    if (!SOCKET_URL) return cb(new Error('no-socket-url'));
    var existing = document.getElementById('batalSioLib');
    if (existing) {
      existing.addEventListener('load', function () { cb(null); });
      existing.addEventListener('error', function () { cb(new Error('sio-lib-failed')); });
      return;
    }
    var s = document.createElement('script');
    s.id = 'batalSioLib';
    s.src = SOCKET_URL + '/socket.io/socket.io.js';
    s.async = true;
    s.onload = function () { cb(null); };
    s.onerror = function () { cb(new Error('sio-lib-failed')); };
    document.head.appendChild(s);
  }

  function statusText() {
    if (state.connected) return 'متصل بسيرفر الغرف';
    if (state.connecting) return state.attempts > 1 ? 'السيرفر بيصحّى… جارٍ إعادة المحاولة' : 'جارٍ الاتصال بسيرفر الغرف…';
    if (state.everConnected) return 'انقطع الاتصال — جارٍ إعادة المحاولة…';
    if (state.lastError === 'sio-lib-failed') return 'تعذر تحميل عميل السيرفر — تحقق من الإنترنت';
    return 'جارٍ الاتصال بسيرفر الغرف…';
  }

  function emitStatus() {
    try { if (Net && typeof Net._emitStatus === 'function') Net._emitStatus(); } catch (e) { }
  }

  function connect() {
    if (state.connecting || state.connected || !SOCKET_URL) return;
    state.connecting = true;
    clearTimeout(state.warmupTimer);
    state.warmupTimer = setTimeout(function () {
      if (!state.connected) notify('السيرفر بيصحّى من النوم… استنى لحظة (ممكن توصل نص دقيقة).');
    }, WARMUP_AFTER_MS);
    loadClient(function (err) {
      if (err) {
        state.connecting = false;
        state.lastError = 'sio-lib-failed';
        emitStatus();
        setTimeout(connect, 5000);
        return;
      }
      try {
        var socket = window.io(SOCKET_URL, {
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionDelay: 800,
          reconnectionDelayMax: 8000,
          randomizationFactor: 0.4,
          timeout: 10000,
          forceNew: true
        });
        state.socket = socket;

        socket.on('connect', function () {
          clearTimeout(state.warmupTimer);
          state.connected = true;
          state.connecting = false;
          state.attempts = 0;
          state.everConnected = true;
          state.lastError = '';
          emitStatus();
          // إعادة الانضمام للغرفة الحالية بعد أي انقطاع
          if (Net && Net.roomCode) sioJoin(Net.roomCode, true);
        });

        socket.on('disconnect', function (reason) {
          state.connected = false;
          emitStatus();
        });

        socket.on('connect_error', function (e) {
          state.connected = false;
          state.connecting = true;
          state.attempts++;
          state.lastError = (e && e.message) || 'connect_error';
          emitStatus();
        });

        socket.on('room:state', function (payload) {
          if (Net && payload) Net._dispatchIncoming('state', payload);
        });

        socket.on('room:event', function (payload) {
          if (Net && payload) Net._dispatchIncoming('events', payload);
        });

        socket.on('room:closed', function (payload) {
          if (!Net) return;
          Net._dispatchIncoming('events', {
            type: 'ROOM_CLOSED',
            byPeerId: (payload && payload.byPeerId) || '',
            msgId: 'closed_' + Date.now()
          });
        });

        socket.on('room:presence', function (p) {
          if (!Net || !p) return;
          state.presence = p;
        });

        socket.on('room:host_status', function (p) {
          if (!Net || !p) return;
          if (p.online === false) {
            Net._dispatchIncoming('events', {
              type: 'HOST_MSG', toPeerId: Net.peerId, kind: 'host-offline',
              text: 'المضيف انقطع عن الاتصال — انتظر قليلًا أو اخرج وادخل بكود جديد.',
              msgId: 'hostoff_' + Date.now()
            });
          }
        });

        socket.on('room:error', function (p) {
          if (p && p.error) notify(p.error);
        });
      } catch (e) {
        state.connecting = false;
        setTimeout(connect, 4000);
      }
    });
  }

  /* ------------ الانضمام عبر السوكيت ------------ */
  function sioJoin(code, silent) {
    var socket = state.socket;
    if (!socket || !socket.connected) return;
    var clean = String(code || '').trim().toUpperCase();
    if (!clean) return;
    state.joining = clean;
    socket.emit('room:join', {
      code: clean,
      peerId: Net.peerId,
      name: (window.__batalIdentity && window.__batalIdentity.name) || '',
      hero: (window.__batalIdentity && window.__batalIdentity.hero) || ''
    }, function (res) {
      state.joining = null;
      if (!res) return;
      if (res.ok) {
        if (res.state) Net._dispatchIncoming('state', res.state);
      } else if (!silent) {
        notify(res.error || 'تعذر الدخول إلى الغرفة.');
        state.lastError = res.error || 'join-failed';
      }
    });
  }

  /* ------------ التركيب على BatalNet ------------ */
  function install() {
    var Net = window.BatalNet;
    if (!Net || Net.__sioInstalled) return false;
    Net.__sioInstalled = true;

    var origPublishState = Net.publishState.bind(Net);
    var origPublishEvent = Net.publishEvent.bind(Net);
    var origSubscribeRoom = Net.subscribeRoom.bind(Net);
    var origGetStatus = Net.getStatus.bind(Net);

    Net.sio = state;
    // القناة القديمة /ws بترمي 502 وتزحم الكونسول — السوكيت بقى الأساسي
    Net._connectLocalServerWs = function () { };

    Net.getStatus = function () {
      var base = origGetStatus();
      if (state.connected) {
        return {
          connected: true,
          serverOk: true,
          sio: true,
          cloudOk: !!base.cloudOk,
          label: base.cloudOk ? 'متصل بسيرفر الغرف (السحابي احتياطي جاهز)' : statusText()
        };
      }
      return {
        connected: !!base.connected,
        serverOk: false,
        sio: false,
        cloudOk: !!base.cloudOk,
        label: base.connected ? (statusText() + ' — يعمل على الاحتياطي') : statusText()
      };
    };

    Net.subscribeRoom = function (code, handler) {
      origSubscribeRoom(code, handler);
      if (state.connected) sioJoin(code);
    };

    Net.publishState = function (code, stateObj) {
      var clean = String(code || Net.roomCode || '').trim().toUpperCase();
      if (!clean || !stateObj) return;
      if (!state.connected) return origPublishState(code, stateObj); // احتياطي MQTT
      var payload = Object.assign({}, stateObj, {
        msgId: 'st_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
        senderPeerId: Net.peerId,
        sentAt: Date.now()
      });
      Net.localRetainedCache.set(clean, payload);
      try {
        state.socket.emit('state:update', { code: clean, peerId: Net.peerId, state: payload });
      } catch (e) { }
      Net._dispatchIncoming('state', payload);
    };

    Net.publishEvent = function (code, eventObj) {
      var clean = String(code || Net.roomCode || '').trim().toUpperCase();
      if (!clean || !eventObj) return;
      if (!state.connected) return origPublishEvent(code, eventObj); // احتياطي MQTT
      var payload = Object.assign({}, eventObj, {
        msgId: eventObj.msgId || ('ev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8)),
        senderPeerId: Net.peerId,
        sentAt: Date.now()
      });
      try {
        state.socket.emit('event:send', { code: clean, peerId: Net.peerId, event: payload });
      } catch (e) { }
      Net._dispatchIncoming('events', payload);
    };

    Net.leaveRoom = function () {
      if (Net.roomCode && state.connected) {
        try { state.socket.emit('room:leave', { code: Net.roomCode, peerId: Net.peerId }); } catch (e) { }
      }
      return Net.__origLeave ? Net.__origLeave() : undefined;
    };

    /* ------------ إنشاء غرفة: الكود من السيرفر فقط ------------ */
    Net.createRoom = function (info) {
      info = info || {};
      return new Promise(function (resolve, reject) {
        if (!state.connected) {
          var msg = state.connecting ? 'السيرفر لسه بيتصل — جرّب تاني بعد لحظة.' : 'مفيش اتصال بسيرفر الغرف. تحقق من الإنترنت وأعد المحاولة.';
          notify(msg);
          return reject(new Error(msg));
        }
        var done = false;
        var timer = setTimeout(function () {
          if (done) return;
          done = true;
          var m = 'السيرفر ماردّش في الوقت المناسب — جرّب مرة أخرى.';
          notify(m);
          reject(new Error(m));
        }, CREATE_TIMEOUT_MS);
        try {
          state.socket.emit('room:create', {
            peerId: Net.peerId,
            name: info.name || '',
            hero: info.hero || '',
            code: info.code || ''
          }, function (res) {
            if (done) return;
            done = true;
            clearTimeout(timer);
            if (res && res.ok && res.code) {
              if (res.state) Net.localRetainedCache.set(res.code, res.state);
              resolve(res.code);
            } else {
              var m2 = (res && res.error) || 'تعذر إنشاء الغرفة على السيرفر.';
              notify(m2);
              reject(new Error(m2));
            }
          });
        } catch (e) {
          clearTimeout(timer);
          reject(e);
        }
      });
    };

    /* ------------ التحقق من الغرفة قبل عرض شاشة الانتظار ------------ */
    Net.joinRoom = function (info) {
      info = info || {};
      var code = String(info.code || '').trim().toUpperCase();
      return new Promise(function (resolve, reject) {
        if (!state.connected) {
          var msg = 'مفيش اتصال بسيرفر الغرف — تحقق من الإنترنت ثم جرّب تاني.';
          notify(msg);
          return reject(new Error(msg));
        }
        var done = false;
        var timer = setTimeout(function () {
          if (done) return;
          done = true;
          var m = 'السيرفر ماردّش — جرّب الكود تاني.';
          notify(m);
          reject(new Error(m));
        }, JOIN_TIMEOUT_MS);
        state.socket.emit('room:join', {
          code: code,
          peerId: Net.peerId,
          name: info.name || '',
          hero: info.hero || ''
        }, function (res) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (res && res.ok) {
            if (res.state) Net.localRetainedCache.set(code, res.state);
            resolve(res);
          } else {
            var m2 = (res && res.error) || 'الغرفة غير موجودة.';
            notify(m2);
            reject(new Error(m2));
          }
        });
      });
    };

    return true;
  }

  /* ------------ الإقلاع ------------ */
  var Net = window.BatalNet;
  if (Net) { install(); connect(); }
  else {
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      if (window.BatalNet) { clearInterval(t); install(); connect(); }
      else if (tries > 40) { clearInterval(t); }
    }, 250);
  }

  // تحديث الشارة المعروضة كلما تغيّرت حالة السوكيت
  setInterval(function () {
    var pill = document.getElementById('v5NetPill');
    if (!pill || !window.BatalNet) return;
    var st = window.BatalNet.getStatus();
    var txt = String(st.label || '');
    var inner = pill.innerHTML || '';
    if (inner.indexOf(txt) === -1) {
      pill.innerHTML = '<span class="v5-dot ' + (st.connected ? '' : 'connecting') + '"></span><span>' + txt + '</span>';
    }
  }, 2000);
})();
