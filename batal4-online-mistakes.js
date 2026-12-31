/* ============================================================================
   batal4-online-mistakes.js — بند ٨: حفظ أخطاء اللاعب وعرضها في آخر اللعبة
   يُحقن بعد batalnet-sio.js (مستقل عن باقي الباتشات).
   - بيراقب أسئلة المباراة الأونلاين (PH4 duel session) ويسجّل كل سؤال جاوبه
     اللاعب غلط: نص السؤال + إجابته + الإجابة الصحيحة + الدرس/الوحدة.
   - بيحفظهم في localStorage (آخر ٦٠ خطأ) عشان تفضل بعد الخروج.
   - أول ما شاشة النتيجة تظهر: بيضيف كارت «أخطاؤك في المباراة» فوق الأزرار،
     فيه الأخطاء + زرار «نسخ» + زرار «مسح».
   ========================================================================== */
(function () {
  'use strict';
  if (window.__b4Mistakes) return;
  window.__b4Mistakes = { v: 1, at: Date.now() };

  var KEY = 'batal-v5-mistakes';
  var MAX = 60;
  var seen = {};       // msgId/مفتاح السؤال عشان ميتسجلش مرتين
  var current = [];    // أخطاء المباراة الحالية

  function txt(n) { return (n && n.textContent || '').replace(/\s+/g, ' ').trim(); }
  function log() { try { console.log.apply(console, ['[mistakes]'].concat([].slice.call(arguments))); } catch (e) {} }

  function loadAll() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { return []; }
  }
  function saveAll(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch (e) {}
  }
  function myName() {
    try {
      var raw = localStorage.getItem('batal-v5-identity');
      if (raw) { var o = JSON.parse(raw); if (o && o.name) return String(o.name); }
    } catch (e) {}
    return '';
  }

  /* ---------- ١) تسجيل الأخطاء أثناء المباراة ---------- */
  function watchQuestions() {
    setInterval(function () {
      var PH4 = window.PH4;
      if (!PH4 || !PH4.session) return;
      var S = PH4.session();
      if (!S || !S.duel || !S.Q || !S.Q.done) return;
      var Q = S.Q, row = Q.row;
      if (!row) return;
      var me = myName();
      var who = (Q.P && Q.P.pl && Q.P.pl.name) || '';
      if (me && who && who !== me) return;              // مش دوري
      if (Q.picked === row.answerKey) return;            // صح
      var k = (row.prompt || '') + '|' + who;
      if (seen[k]) return;
      seen[k] = 1;
      var rec = {
        q: String(row.prompt || '').slice(0, 400),
        chosen: Q.picked >= 0 ? String(row.options[Q.picked] || '') : '(انتهى الوقت)',
        correct: String(row.options[row.answerKey] || ''),
        lesson: row.lesson || '',
        unit: row.unit || '',
        at: Date.now()
      };
      current.push(rec);
      var all = loadAll(); all.unshift(rec); saveAll(all);
      log('saved mistake', rec.q.slice(0, 40));
    }, 700);
  }

  /* ---------- ٢) كارت النتيجة ---------- */
  function isResultScreen() {
    var b = document.body ? txt(document.body) : '';
    return /الفائز|نتيجة المباراة|تعادل/.test(b) && /إعادة|مباراة جديدة|الرئيسية|خروج/.test(b);
  }

  function renderCard() {
    if (document.getElementById('b4MistakesCard')) return;
    if (!current.length) return;
    var host = document.querySelector('#v3-content') || document.body;
    var card = document.createElement('div');
    card.id = 'b4MistakesCard';
    card.style.cssText = 'margin:16px auto;max-width:720px;background:#101a33;border:1px solid #ff7b8a44;border-radius:18px;' +
      'padding:16px;color:#eef3ff;font-family:system-ui,Tahoma,sans-serif;text-align:start';
    var rows = current.map(function (m, i) {
      return '<li style="margin:0 0 10px;line-height:1.7"><b style="color:#ffd166">' + (i + 1) + ') </b>' +
        esc(m.q) + '<br><span style="color:#ff9aa6">إجابتك: ' + esc(m.chosen) + '</span> · ' +
        '<span style="color:#7ee2a8">الصح: ' + esc(m.correct) + '</span>' +
        (m.lesson ? '<br><small style="color:#8fa0bb">' + esc(m.lesson) + '</small>' : '') + '</li>';
    }).join('');
    card.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">' +
      '<b style="font-size:17px">📝 أخطاؤك في المباراة (' + current.length + ')</b>' +
      '<span style="display:flex;gap:8px">' +
      '<button id="b4MkCopy" style="background:#ffd166;color:#1a1a1a;border:0;border-radius:12px;padding:8px 14px;font-weight:800;cursor:pointer">نسخ</button>' +
      '<button id="b4MkClear" style="background:transparent;color:#cbd5e1;border:1px solid #7ea6ff55;border-radius:12px;padding:8px 14px;font-weight:700;cursor:pointer">مسح</button>' +
      '</span></div>' +
      '<ol style="margin:12px 0 0;padding-inline-start:0;list-style:none;max-height:320px;overflow:auto">' + rows + '</ol>';
    host.appendChild(card);

    var cp = document.getElementById('b4MkCopy');
    if (cp) cp.onclick = function () {
      var text = current.map(function (m, i) {
        return (i + 1) + ') ' + m.q + '\n   إجابتك: ' + m.chosen + '\n   الصح: ' + m.correct + (m.lesson ? '\n   الدرس: ' + m.lesson : '');
      }).join('\n\n');
      try { navigator.clipboard.writeText(text); cp.textContent = 'تم النسخ ✓'; setTimeout(function () { cp.textContent = 'نسخ'; }, 2000); } catch (e) {}
    };
    var cl = document.getElementById('b4MkClear');
    if (cl) cl.onclick = function () {
      current = [];
      card.remove();
      saveAll([]);
    };
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- ٣) دورة الحياة ---------- */
  setInterval(function () {
    // بداية مباراة جديدة: نصفّر أخطاء المباراة (مع الاحتفاظ بالمحفوظ الكلي)
    var PH4 = window.PH4;
    var S = PH4 && PH4.session ? PH4.session() : null;
    if (S && S.duel && S.round === 1 && S.state === 'pick' && current.length && !document.getElementById('b4MistakesCard')) {
      // جولة أولى ومفيش كارت — مفيش حاجة
    }
    if (isResultScreen()) renderCard();
  }, 1200);

  // تصفير أخطاء المباراة عند بدء مباراة جديدة
  var lastMatchKey = '';
  setInterval(function () {
    var o = window.BatalOnline;
    var ctx = null;
    try { ctx = o && o.getMatchContext ? o.getMatchContext() : null; } catch (e) {}
    if (!ctx) { lastMatchKey = ''; return; }
    var k = ctx.matchId || '';
    if (k && k !== lastMatchKey) {
      lastMatchKey = k;
      current = [];
      seen = {};
      var old = document.getElementById('b4MistakesCard');
      if (old) old.remove();
    }
  }, 2000);

  watchQuestions();
  log('installed');
})();
