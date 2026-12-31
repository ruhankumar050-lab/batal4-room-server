/* ============================================================================
   batal4-online-ai-engine.js — بند ٣ (الجزء الثاني: محرك إجابة الـAI)
   يُحقن بعد batalnet-sio.js. مستقل: مش محتاج أي ملف تاني.

   اللي بيعمله:
   - يراقب مباراة الساحة ثلاثية الأبعاد (PH4.session()).
   - لما يكون الدور على لاعب معلّم isBot: يستنى ٢–٥ ثواني، يختار خصم عشوائي،
     ويضرب عليه.
   - لما يبقى السؤال على بوت: يستنى ٢–٥ ثواني ويجاوب — صح بنسبة ٦٥٪، وغير كده
     اختيار غلط عشوائي.
   - بيستخدم نفس بنك الأسئلة اللي في المباراة (S.Q.row) — مفيش أسئلة من عنده.
   - **أمان:** كل حاجة في try/catch، وكل بوت بيلعب مرة واحدة بس في كل دور/سؤال.
     لو حصل أي خطأ، البوت بيسيب الدور ينتهي بمؤقت اللعبة والمباراة بتكمل.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__b4AIEngine) return;
  window.__b4AI = window.__b4AI || { on: false, pct: 65, minDelay: 2000, maxDelay: 5000, bots: [] };
  var CFG = window.__b4AI;
  if (!CFG.pct) CFG.pct = 65;
  if (!CFG.minDelay) CFG.minDelay = 2000;
  if (!CFG.maxDelay) CFG.maxDelay = 5000;
  window.__b4AIEngine = { v: 1, at: Date.now(), acts: 0, errors: 0, last: null };

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function isBot(p) {
    if (!p || !p.pl) return false;
    if (p.pl.isBot) return true;
    var id = String(p.pl.peerId || '');
    if (id.indexOf('bot_') === 0) return true;
    var list = CFG.bots || [];
    for (var i = 0; i < list.length; i++) if (list[i] === p.pl.peerId || list[i] === p.pl.name) return true;
    return false;
  }
  function foesOf(S, A) {
    return S.P.filter(function (p) { return p.hp > 0 && p !== A && (A.team < 0 || p.team !== A.team); });
  }

  var done = {};       // مفاتيح الأدوار اللي البوت خلصها
  var pending = {};    // مفاتيح جارية (مستنية التأخير)

  function schedule(key, delay, fn) {
    if (done[key] || pending[key]) return;
    pending[key] = true;
    setTimeout(function () {
      delete pending[key];
      done[key] = true;
      try { fn(); window.__b4AIEngine.acts++; window.__b4AIEngine.last = key; }
      catch (e) { window.__b4AIEngine.errors++; try { console.warn('[ai-engine]', e); } catch (_) {} }
    }, delay);
  }

  function tick() {
    try {
      var PH4 = window.PH4;
      if (!PH4 || typeof PH4.session !== 'function') return;
      var S = PH4.session();
      if (!S || !S.duel || !S.P || !S.P.length) return;
      if (S.state === 'failed' || S.state === 'end' || S.state === 'loading') return;

      // ١) دور بوت: يختار خصم
      if (S.state === 'pick' && S.A && isBot(S.A)) {
        var key = 'pick:' + S.round + ':' + S.turn;
        schedule(key, rnd(CFG.minDelay, CFG.maxDelay), function () {
          var f = foesOf(S, S.A);
          if (!f.length) return;
          var t = f[Math.floor(Math.random() * f.length)];
          PH4.duelPick(t.i);
        });
        return;
      }

      // ٢) سؤال على بوت: يجاوب
      if ((S.state === 'qA' || S.state === 'qD') && S.Q && !S.Q.done && S.Q.P && isBot(S.Q.P)) {
        var key2 = 'ans:' + S.round + ':' + S.state + ':' + (S.Q.row && S.Q.row.prompt || '').length;
        schedule(key2, rnd(CFG.minDelay, CFG.maxDelay), function () {
          var row = S.Q && S.Q.row;
          if (!row || !row.options || !row.options.length) return;
          var n = row.options.length;
          var correct = Math.random() * 100 < CFG.pct;
          var pick = correct ? row.answerKey : (function () {
            var cand = [];
            for (var i = 0; i < n; i++) if (i !== row.answerKey) cand.push(i);
            return cand.length ? cand[Math.floor(Math.random() * cand.length)] : row.answerKey;
          })();
          if (pick < 0 || pick >= n) pick = 0;
          PH4.duelAnswer(pick);
        });
      }
    } catch (e) {
      window.__b4AIEngine.errors++;
    }
  }

  // تنظيف المفاتيح القديمة عشان الذاكرة ما تكبرش
  function gc() {
    var k = Object.keys(done);
    if (k.length > 400) { done = {}; pending = {}; }
  }

  setInterval(function () { tick(); gc(); }, 350);
  window.__b4AIEngine.tick = tick;
})();
