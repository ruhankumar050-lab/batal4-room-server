'use strict';
/* ============================================================
   بطل المعرفة 4.0 — خادم غرف Socket.IO
   - غرف بأكواد 6 أحرف يولّدها السيرفر (لا كود قبل تأكيد الاتصال)
   - تمرير حالة الغرفة (state) من المضيف مع تخزين آخر حالة (retained)
   - تمرير الأحداث (events) بين اللاعبين
   - حضور اللاعبين + رصد انقطاع المضيف + إعادة اتصال بنفس الهوية
   - توافق مع أسماء أحداث النسخة 3.0: room:create / room:join /
     room:ready / room:start / room:closed / match:*
   ============================================================ */
const http = require('http');
const path = require('path');
const express = require('express');
const zlib = require('zlib');
const { Server } = require('socket.io');

const PORT = Number(process.env.PORT || 3000);
const ROOM_TTL_MS = 10 * 60 * 1000;      // غرفة بلا أي لاعب متصل تُحذف بعد 10 دقائق
const HOST_OFFLINE_MS = 45 * 1000;       // بعدها يُعلن أن المضيف غير متصل
const PEER_STALE_MS = 3 * 60 * 1000;     // لاعب منقطع يُحذف من القائمة بعد 3 دقائق
const MAX_PEERS = 16;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GAME_URL = process.env.GAME_URL || 'https://alsoltaan.com/game/batal4/';

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  next();
});
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', etag: true }));
const NET_FILES = {
  'batalnet-sio.js': 'batalnet-sio.js',
  'batal4-online-server-hook.js': 'batal4-online-server-hook (2).js',
  'batal4-online-wizard-quick.js': 'wizard-quick-v4.js',
  'batal4-online-net-shield.js': 'batal4-online-net-shield.js',
  'batal4-online-mistakes.js': 'batal4-online-mistakes.js'
};
for (const [urlName, fileName] of Object.entries(NET_FILES)) {
  app.get('/net/' + urlName, (req, res) => {
    res.type('application/javascript');
    res.setHeader('cache-control', 'public, max-age=300');
    res.sendFile(path.join(__dirname, fileName));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true, credentials: false, methods: ['GET', 'POST'] },
  transports: ['websocket', 'polling'],
  pingInterval: 20000,
  pingTimeout: 25000,
  maxHttpBufferSize: 1e7,
  connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000, skipMiddlewares: true }
});

/* ---------------- أدوات ---------------- */
function newCode() {
  let s = '';
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return s;
}
function cleanCode(v) {
  return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}
function cleanPeer(v) {
  return String(v || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
}
function cleanName(v) {
  return String(v || '').replace(/[<>]/g, '').trim().slice(0, 24) || 'لاعب';
}
function cleanHero(v) {
  return String(v || '').replace(/[^a-z]/g, '').slice(0, 20) || 'spider';
}

/* ---------------- مخزن الغرف ---------------- */
/** rooms: code -> Room */
const rooms = new Map();
/**
 * Room = {
 *   code, hostPeerId, hostName, state, createdAt, lastActivity,
 *   peers: Map<peerId, {peerId, name, hero, socketId, connected, joinedAt, lastSeen}>,
 *   status: 'lobby'|'match'|'closed'
 * }
 */
function roomSummary(r) {
  return {
    code: r.code,
    hostPeerId: r.hostPeerId,
    status: r.status,
    count: [...r.peers.values()].filter((p) => p.connected).length,
    createdAt: r.createdAt
  };
}
function presenceOf(r) {
  return {
    code: r.code,
    hostPeerId: r.hostPeerId,
    status: r.status,
    peers: [...r.peers.values()].map((p) => ({
      peerId: p.peerId, name: p.name, hero: p.hero, connected: p.connected
    }))
  };
}
function touch(r) {
  r.lastActivity = Date.now();
}
function broadcastPresence(r) {
  io.to(r.code).emit('room:presence', presenceOf(r));
}
function hostOnline(r) {
  const h = r.peers.get(r.hostPeerId);
  return !!(h && h.connected);
}

/* ---------------- HTTP ---------------- */
app.get('/health', (req, res) => {
  let peers = 0;
  for (const r of rooms.values()) peers += [...r.peers.values()].filter((p) => p.connected).length;
  res.json({ ok: true, rooms: rooms.size, peers, uptime: Math.round(process.uptime()), version: 2, patches: patchReport, game: { raw: gameCache.raw, brotli: gameCache.brSize, gzip: gameCache.gzipSize } });
});
app.get('/stats', (req, res) => {
  res.json({ rooms: [...rooms.values()].map(roomSummary) });
});
app.post('/admin/clear-rooms', (req, res) => {
  const key = req.get('x-admin-key') || req.query.key || '';
  if (key !== (process.env.ADMIN_KEY || 'batal-admin-2026')) {
    res.status(403).json({ ok: false, error: 'forbidden' });
    return;
  }
  const all = req.query.all === '1';
  let removed = 0;
  for (const [code, room] of rooms) {
    const active = [...room.peers.values()].filter((p) => p.connected).length;
    if (all || active === 0) { rooms.delete(code); removed++; }
  }
  res.json({ ok: true, removed, left: rooms.size, all });
});

app.get('/net/config.json', (req, res) => {
  res.json({ socketUrl: process.env.PUBLIC_URL || '', gameUrl: GAME_URL });
});

/* ---------------- صفحة المعاينة: تحميل اللعبة الحية وحقن طبقة الشبكة ---------------- */
let gameCache = { at: 0, etag: '', origin: '', br: null, gzip: null, raw: 0, brSize: 0, gzipSize: 0 };
const GAME_TTL_MS = 30 * 60 * 1000;

const { applyAll } = require('./page-patches-v2');
let patchReport = { ok: false, report: [] };

const NET_SCRIPTS = [
  '<script src="/net/batalnet-sio.js" defer></script>',
  '<script src="/net/batal4-online-server-hook.js" defer></script>',
  '<script src="/net/batal4-online-wizard-quick.js" defer></script>',
  '<script src="/net/batal4-online-net-shield.js" defer></script>',
  '<script src="/net/batal4-online-mistakes.js" defer></script>'
];

function injectNet(html, origin) {
  // fail-closed: لو أي رقعة مش مطابقة مبنقدمش صفحة نص مزرّعة
  const res = applyAll(html);
  patchReport = { ok: !!res.html, report: res.report };
  if (!res.html) {
    console.warn('[patch] ABORTED:', res.report.join(' | '));
    return null;
  }
  const head =
    '<script>window.BATAL_SOCKET_URL=' + JSON.stringify(origin) + ';</script>' +
    NET_SCRIPTS.join('');
  let out = res.html;
  if (out.includes('</head>')) out = out.replace('</head>', head + '</head>');
  else out = head + out;
  return out;
}

app.get(['/game', '/game/', '/game/batal4', '/game/batal4/'], async (req, res) => {
  try {
    const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0];
    const origin = proto + '://' + (req.headers['x-forwarded-host'] || req.headers.host);
    const fresh = req.query.nocache === '1';

    // (أ) تجهيز + ضغط مرة واحدة، وبعدها بنخدم من النسخ المضغوطة فقط
    if (fresh || !gameCache.br || gameCache.origin !== origin || Date.now() - gameCache.at > GAME_TTL_MS) {
      const r = await fetch(GAME_URL, { headers: { 'user-agent': 'batal4-room-server/1.0' } });
      if (!r.ok) throw new Error('upstream ' + r.status);
      const html = await r.text();
      const out = injectNet(html, origin);
      if (!out) {
        res.status(500).type('text/html').send(
          '<meta charset="utf-8"><body style="font:16px system-ui;direction:rtl;padding:40px">' +
          'تعذر تجهيز صفحة اللعبة: رقعة مش مطابقة لنسخة الصفحة الحالية.' +
          '</body>'
        );
        return;
      }
      const buf = Buffer.from(out);
      const br = zlib.brotliCompressSync(buf, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length }
      });
      const gz = zlib.gzipSync(buf, { level: 5 });
      gameCache = {
        at: Date.now(), origin, br, gzip: gz, raw: out.length,
        brSize: br.length, gzipSize: gz.length,
        etag: 'W/"' + out.length.toString(16) + '-' + Date.now().toString(36) + '"'
      };
      console.log('[game] built', out.length, '-> br', br.length, 'gzip', gz.length);
    }

    const inm = req.headers['if-none-match'];
    if (inm && inm === gameCache.etag) { res.status(304).end(); return; }

    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.setHeader('cache-control', 'public, max-age=3600');
    res.setHeader('vary', 'Accept-Encoding');
    res.setHeader('etag', gameCache.etag);
    const ae = String(req.headers['accept-encoding'] || '');
    if (/\bbr\b/.test(ae)) {
      res.setHeader('content-encoding', 'br');
      res.setHeader('content-length', gameCache.br.length);
      res.end(gameCache.br);
    } else if (/\bgzip\b/.test(ae)) {
      res.setHeader('content-encoding', 'gzip');
      res.setHeader('content-length', gameCache.gzip.length);
      res.end(gameCache.gzip);
    } else {
      const plain = zlib.brotliDecompressSync(gameCache.br);
      res.setHeader('content-length', plain.length);
      res.end(plain);
    }
  } catch (e) {
    console.error('[game] error', e && e.message);
    res.status(502).type('text/html').send(
      '<meta charset="utf-8"><body style="font:16px system-ui;direction:rtl;padding:40px">' +
      'تعذر تحميل صفحة اللعبة من المصدر الآن. جرّب بعد قليل.' +
      '</body>'
    );
  }
});

/* تمرير أصول اللعبة (مجسمات/خرائط) من الموقع الأصلي حتى تعمل الساحات ثلاثية الأبعاد في المعاينة */
const GAME_BASE = GAME_URL.endsWith('/') ? GAME_URL : GAME_URL + '/';
app.get(['/assets/*', '/models/*', '/maps/*', '/game/*.js', '/game/*.css', '/game/assets/*', '/game/models/*', '/game/maps/*'], async (req, res) => {
  try {
    let upstream;
    if (/^\/game\/(assets|models|maps)\//.test(req.path) || !/^\/game\//.test(req.path)) {
      const rel = req.path.replace(/^\/game/, '').replace(/^\/+/, '');
      upstream = new URL(rel, GAME_BASE).toString();
    } else {
      // ملفات بجانب الصفحة نفسها (مثل /game/batal4-patch.js)
      upstream = new URL(req.path, 'https://alsoltaan.com').toString();
    }
    const r = await fetch(upstream, { headers: { 'user-agent': 'batal4-room-server/1.0' } });
    if (!r.ok) { res.status(r.status).end(); return; }
    res.setHeader('content-type', r.headers.get('content-type') || 'application/octet-stream');
    res.setHeader('cache-control', 'public, max-age=86400');
    const buf = Buffer.from(await r.arrayBuffer());
    res.end(buf);
  } catch (e) {
    res.status(502).end();
  }
});

/* ---------------- Socket.IO ---------------- */
io.on('connection', (socket) => {
  socket.data.rooms = new Set();

  const reply = (ack, payload, eventName) => {
    if (typeof ack === 'function') { try { ack(payload); } catch (e) { } }
    if (eventName) socket.emit(eventName, payload);
  };

  /* --- إنشاء غرفة: السيرفر وحده يولّد الكود --- */
  socket.on('room:create', (data, ack) => {
    data = data || {};
    const peerId = cleanPeer(data.peerId) || cleanPeer(socket.id);
    const name = cleanName(data.name);
    const hero = cleanHero(data.hero);
    // الكود ممكن ييجي من العميل (التطبيق بيولّده ويعرضه في الواجهة واللينك)،
    // وإلا السيرفر يولّده. لو العميل بعت كود غير صالح أو مستخدم بنرفض بوضوح
    // بدل ما نغيّر الكود عليه من غير ما يعرف.
    const wantsCode = String(data.code || '').trim().length > 0;
    let code;
    if (wantsCode) {
      code = cleanCode(data.code);
      if (code.length !== 6) {
        return reply(ack, { ok: false, code: 'BAD_CODE', error: 'كود الغرفة لازم يكون ٦ حروف أو أرقام.' }, 'room:error');
      }
      const existing = rooms.get(code);
      if (existing) {
        // إنشاء متكرر لنفس اللاعب بنفس الكود = نجاح (مش خطأ)
        if (existing.hostPeerId === peerId) {
          existing.peers.set(peerId, existing.peers.get(peerId) || {
            peerId, name, hero, socketId: socket.id, connected: true, joinedAt: Date.now(), lastSeen: Date.now()
          });
          const me = existing.peers.get(peerId);
          me.socketId = socket.id; me.connected = true; me.lastSeen = Date.now();
          socket.join(code);
          socket.data.rooms.add(code);
          socket.data.peerId = peerId;
          touch(existing);
          return reply(ack, { ok: true, code, peerId, reused: true, presence: presenceOf(existing) }, 'room:created');
        }
        const suggestion = newCode();
        return reply(ack, {
          ok: false, code: 'CODE_TAKEN', suggested: suggestion,
          error: 'الكود ده مستخدم في غرفة شغالة — جرّب كود تاني.'
        }, 'room:error');
      }
    } else {
      code = newCode();
      while (rooms.has(code)) code = newCode();
    }

    const room = {
      code,
      hostPeerId: peerId,
      hostName: name,
      state: data.state && typeof data.state === 'object' ? data.state : null,
      status: 'lobby',
      createdAt: Date.now(),
      lastActivity: Date.now(),
      peers: new Map()
    };
    room.peers.set(peerId, {
      peerId, name, hero, socketId: socket.id, connected: true, joinedAt: Date.now(), lastSeen: Date.now()
    });
    rooms.set(code, room);
    socket.join(code);
    socket.data.rooms.add(code);
    socket.data.peerId = peerId;
    console.log('[room:create]', code, name);
    reply(ack, { ok: true, code, peerId, presence: presenceOf(room) }, 'room:created');
    socket.to(code).emit('room:presence', presenceOf(room));
  });

  /* --- انضمام --- */
  socket.on('room:join', (data, ack) => {
    data = data || {};
    const code = cleanCode(data.code);
    const peerId = cleanPeer(data.peerId) || cleanPeer(socket.id);
    const name = cleanName(data.name);
    const hero = cleanHero(data.hero);
    const room = rooms.get(code);
    if (!room) {
      return reply(ack, { ok: false, code, error: 'الغرفة غير موجودة أو انتهت — تأكد من الكود أو اطلب كودًا جديدًا من صاحب الغرفة.' }, 'room:error');
    }
    const known = room.peers.get(peerId);
    if (!known && room.status !== 'lobby') {
      return reply(ack, { ok: false, code, error: 'المباراة بدأت بالفعل — انتظر الجولة القادمة.' }, 'room:error');
    }
    const activeCount = [...room.peers.values()].filter((p) => p.connected).length;
    if (!known && activeCount >= MAX_PEERS) {
      return reply(ack, { ok: false, code, error: 'الغرفة ممتلئة.' }, 'room:error');
    }
    if (known) {
      known.socketId = socket.id;
      known.connected = true;
      known.lastSeen = Date.now();
      known.name = name || known.name;
      known.hero = hero || known.hero;
    } else {
      room.peers.set(peerId, {
        peerId, name, hero, socketId: socket.id, connected: true, joinedAt: Date.now(), lastSeen: Date.now()
      });
    }
    socket.join(code);
    socket.data.rooms.add(code);
    socket.data.peerId = peerId;
    touch(room);
    console.log('[room:join]', code, name, room.peers.size);
    reply(ack, {
      ok: true, code, peerId, hostPeerId: room.hostPeerId, status: room.status,
      state: room.state, presence: presenceOf(room)
    }, 'room:joined');
    socket.to(code).emit('room:presence', presenceOf(room));
  });

  /* --- حالة الغرفة من المضيف (retained) --- */
  socket.on('state:update', (data) => {
    data = data || {};
    const room = rooms.get(cleanCode(data.code));
    if (!room || !data.state || typeof data.state !== 'object') return;
    const peerId = cleanPeer(data.peerId) || socket.data.peerId;
    if (peerId !== room.hostPeerId) return;           // المضيف وحده يكتب الحالة
    room.state = data.state;
    if (data.state.status === 'match') room.status = 'match';
    else if (data.state.status === 'lobby') room.status = 'lobby';
    else if (data.state.status === 'finished') room.status = 'finished';
    touch(room);
    socket.to(room.code).emit('room:state', data.state);
  });

  /* --- الأحداث --- */
  socket.on('event:send', (data) => {
    data = data || {};
    const room = rooms.get(cleanCode(data.code));
    if (!room || !data.event || typeof data.event !== 'object') return;
    touch(room);
    socket.to(room.code).emit('room:event', data.event);
  });

  /* --- توافق 3.0 --- */
  socket.on('room:ready', (data) => {
    data = data || {};
    const room = rooms.get(cleanCode(data.code));
    if (!room) return;
    touch(room);
    socket.to(room.code).emit('room:event', {
      type: 'READY_TOGGLE', peerId: cleanPeer(data.peerId) || socket.data.peerId, ready: !!data.ready
    });
  });
  socket.on('room:start', (data) => {
    data = data || {};
    const room = rooms.get(cleanCode(data.code));
    if (!room) return;
    if ((cleanPeer(data.peerId) || socket.data.peerId) !== room.hostPeerId) {
      socket.emit('room:error', { error: 'المضيف وحده يبدأ المباراة' });
      return;
    }
    room.status = 'match';
    touch(room);
    socket.to(room.code).emit('room:event', { type: 'MATCH_START' });
  });
  socket.on('room:close', (data) => {
    data = data || {};
    const room = rooms.get(cleanCode(data.code));
    if (!room) return;
    const peerId = cleanPeer(data.peerId) || socket.data.peerId;
    if (peerId !== room.hostPeerId) return;
    closeRoom(room, 'أغلق المضيف الغرفة.', peerId);
  });
  socket.on('match:leave', (data) => {
    data = data || {};
    const room = rooms.get(cleanCode(data.code));
    if (!room) return;
    socket.to(room.code).emit('room:event', { type: 'MATCH_FORFEIT', peerId: cleanPeer(data.peerId) || socket.data.peerId });
  });

  /* --- مغادرة صريحة --- */
  socket.on('room:leave', (data) => {
    data = data || {};
    const code = cleanCode(data.code);
    const room = rooms.get(code);
    if (!room) return;
    const peerId = cleanPeer(data.peerId) || socket.data.peerId;
    socket.leave(code);
    socket.data.rooms.delete(code);
    if (peerId === room.hostPeerId) {
      closeRoom(room, 'أغلق المضيف الغرفة.', peerId);
      return;
    }
    room.peers.delete(peerId);
    touch(room);
    broadcastPresence(room);
  });

  /* --- نبضة العميل (تحديث آخر ظهور) --- */
  socket.on('room:ping', (data) => {
    data = data || {};
    const room = rooms.get(cleanCode(data.code));
    if (room) {
      const p = room.peers.get(cleanPeer(data.peerId) || socket.data.peerId);
      if (p) p.lastSeen = Date.now();
    }
    socket.emit('room:pong', { t: Date.now() });
  });

  socket.on('disconnect', () => {
    for (const code of [...socket.data.rooms]) {
      const room = rooms.get(code);
      if (!room) continue;
      let changed = false;
      for (const p of room.peers.values()) {
        if (p.socketId === socket.id && p.connected) {
          p.connected = false;
          p.lastSeen = Date.now();
          changed = true;
          if (p.peerId === room.hostPeerId) {
            io.to(code).emit('room:host_status', { code, online: false });
          }
        }
      }
      if (changed) broadcastPresence(room);
    }
  });
});

function closeRoom(room, reason, byPeerId) {
  rooms.delete(room.code);
  io.to(room.code).emit('room:closed', { code: room.code, reason: reason || 'أُغلقت الغرفة.', byPeerId: byPeerId || room.hostPeerId });
  io.in(room.code).socketsLeave(room.code);
}

/* ---------------- التنظيف الدوري ---------------- */
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const active = [...room.peers.values()].filter((p) => p.connected);
    if (!active.length && now - room.lastActivity > ROOM_TTL_MS) {
      rooms.delete(code);
      continue;
    }
    for (const [peerId, p] of room.peers) {
      if (!p.connected && now - p.lastSeen > PEER_STALE_MS) room.peers.delete(peerId);
    }
    if (now - room.lastActivity > HOST_OFFLINE_MS && !hostOnline(room)) {
      io.to(code).emit('room:host_status', { code, online: false });
    }
  }
}, 30000).unref?.();

server.listen(PORT, () => {
  console.log('batal4-room-server listening on', PORT);
  // تسخين الصفحة في الخلفية بعد الإقلاع: أول زائر ما يدفعش تكلفة الجلب والضغط
  setTimeout(() => {
    const selfOrigin = process.env.PUBLIC_URL || ('http://127.0.0.1:' + PORT);
    fetch(selfOrigin + '/game?nocache=1').then((r) => r.arrayBuffer()).then((b) => {
      console.log('[warmup] page ready', b.byteLength, 'bytes');
    }).catch((e) => console.warn('[warmup] failed', e && e.message));
  }, 1500);
});
