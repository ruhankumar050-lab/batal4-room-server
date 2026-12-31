/* ============================================================================
   batal4-online-teams-ai.js — بند ٣ (الجزء الأول: الواجهة + الألوان)
   يُحقن بعد batalnet-sio.js. مستقل تمامًا.

   اللي بيعمله:
   ١) يضيف خيار ثالث في الويزارد جنب «معركة حرة» و«فريقان»: «كلكم ضد AI».
      اختياره = يختار «فريقان» فعليًا + يعلّم __b4AI.on = true.
   ٢) يلوّن علامات الفريق في اللوبي/الغرفة بلونين واضحين (أزرق / برتقالي)
      بدل الحلقة الرمادية الحالية، ويضيف نقطة لون قبل اسم الفريق.
   ٣) يضيف زرار «أضف AI» في اللوبي (يظهر في وضع الفرق بس) — بيبعت حدث
      `b4:addbot` على document؛ محرك الـAI (الجزء الثاني) هو اللي بيسمعه
      ويملّي المكان الفاضي في الفريق التاني.

   ملاحظة صريحة: محرك إجابة الـAI (٦٥٪ صح + تأخير ٢–٥ ثواني + اللعب على دوره)
   مش في الملف ده — ده الجزء التاني، ومحتاج مباراة حقيقية عشان يتأكد.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__b4TeamsAI) return;
  window.__b4AI = window.__b4AI || { on: false, pct: 65, minDelay: 2000, maxDelay: 5000, bots: [] };
  window.__b4TeamsAI = { v: 2, at: Date.now() };

  var TEAM_COLORS = ['#4ea8ff', '#ff8a5b'];

  function txt(n) { return (n && n.textContent || '').replace(/\s+/g, ' ').trim(); }
  function cardCss(on) {
    return 'text-align:start;border-radius:16px;padding:14px;cursor:pointer;display:flex;flex-direction:column;gap:6px;' +
      (on ? 'background:rgba(255,209,102,.14);border:2px solid #ffd166;color:#ffe9a8'
          : 'background:rgba(255,255,255,.04);border:1px solid rgba(160,190,255,.35);color:#dbe6ff');
  }

  /* ---------- ١) خيار «كلكم ضد AI» في الويزارد ---------- */
  function injectModeCard() {
    var grids = [].slice.call(document.querySelectorAll('.choice-grid'));
    var modeGrid = null;
    for (var i = 0; i < grids.length; i++) {
      if (grids[i].querySelector('[data-v5="wiz-mode"]')) { modeGrid = grids[i]; break; }
    }
    if (!modeGrid || modeGrid.querySelector('[data-mode="ai"]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'choice-card original';
    b.setAttribute('data-mode', 'ai');
    b.style.cssText = cardCss(!!window.__b4AI.on);
    b.innerHTML = '<span class="card-icon">🤖</span><strong>كلكم ضد AI</strong>' +
      '<span>اللاعبون الحقيقيون في فريق، والـAI بيملّي الفريق التاني. بيجاوب بنسبة ٦٥٪.</span>' +
      '<i>' + (window.__b4AI.on ? '✓ المختار' : 'اضغط للاختيار') + '</i>';
    b.onclick = function (ev) {
      ev.preventDefault();
      var teams = modeGrid.querySelector('[data-mode="teams"]');
      if (teams) teams.click();          // يخلّي النمط «فريقان» فعليًا في حالة الويزارد
      window.__b4AI.on = true;
      b.style.cssText = cardCss(true);
      var i = b.querySelector('i'); if (i) i.textContent = '✓ المختار';
      var free = modeGrid.querySelector('[data-mode="free"]');
      if (free) free.style.cssText = cardCss(false);
      var t = modeGrid.querySelector('[data-mode="teams"]');
      if (t) t.style.cssText = cardCss(false);
    };
    modeGrid.appendChild(b);
  }

  /* ---------- ٢) ألوان الفرق ---------- */
  function paintTeams() {
    var chips = [].slice.call(document.querySelectorAll('.v5-meta-chip'));
    chips.forEach(function (c) {
      var t = txt(c);
      var m = /الفريق\s*([١٢12])/.exec(t);
      if (!m) return;
      var idx = (m[1] === '١' || m[1] === '1') ? 0 : 1;
      var col = TEAM_COLORS[idx];
      c.style.borderColor = col;
      c.style.color = col;
      c.style.fontWeight = '800';
      if (!c.querySelector('.b4teamdot')) {
        var d = document.createElement('span');
        d.className = 'b4teamdot';
        d.style.cssText = 'display:inline-block;width:8px;height:8px;border-radius:50%;margin-left:6px;background:' + col;
        c.appendChild(d);
      }
      // لون حد الكارت الحاوي
      var card = c.closest('[class*="v5-"]');
      while (card && !/v5-(player|card|row|item|lobby)/.test(card.className || '')) {
        card = card.parentElement && card.parentElement.closest('[class*="v5-"]');
      }
      if (card) { card.style.borderRight = '6px solid ' + col; }
    });
  }

  /* ---------- ٣) زرار «أضف AI» في اللوبي ---------- */
  function injectAddBot() {
    return;   // الزرار بقى مسؤولية server-hook (بيظهر جوه غرفة فرق حقيقية بس)
    if (document.querySelector('.v5-step-pill')) return;   // الويزارد مفتوح — مش لوبي
    var body = document.body ? txt(document.body) : '';
    var inLobby = /اللاعبون في الغرفة|في انتظار|كود الغرفة/.test(body) || !!document.querySelector('.v5-lobby');
    var teamsMode = /فريقان/.test(body);
    var host = document.querySelector('.v5-lobby') || document.querySelector('#v3-content');
    if (!inLobby || !teamsMode || !host) return;
    if (document.getElementById('b4AddBot')) return;
    var b = document.createElement('button');
    b.id = 'b4AddBot';
    b.type = 'button';
    b.textContent = '🤖 أضف AI';
    b.style.cssText = 'margin:10px auto;display:block;border-radius:14px;padding:10px 20px;font:800 15px system-ui,Tahoma,sans-serif;cursor:pointer;background:#1b2a4a;color:#ffd166;border:1px solid #ffd166';
    b.onclick = function (ev) {
      ev.preventDefault();
      var evt = new CustomEvent('b4:addbot', { detail: { at: Date.now() } });
      document.dispatchEvent(evt);
      b.textContent = '🤖 جارٍ إضافة AI…';
      setTimeout(function () { b.textContent = '🤖 أضف AI'; }, 2500);
    };
    host.appendChild(b);
  }

  var mo = new MutationObserver(function () {
    try { injectModeCard(); paintTeams(); injectAddBot(); } catch (e) {}
  });
  try { mo.observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  setInterval(function () { try { injectModeCard(); paintTeams(); injectAddBot(); } catch (e) {} }, 1500);
})();
