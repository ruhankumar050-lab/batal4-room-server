/* ============================================================================
   batal4-online-hero-split.js — بند ٤: تقسيم الأبطال (تاريخيون / أنمي / مارفل ودي سي)
   يُحقن بعد batalnet-sio.js. مستقل تمامًا.

   اللي بيعمله:
   - يضيف شريط تصنيفات فوق شبكة الأبطال في خطوة «أنا وشخصيتي».
   - كل تصنيف يفلتر الكروت حسب data-hero.
   - «الكل» يرجع الجميع.
   - إعادة التطبيق بعد كل إعادة رسم (MutationObserver) لأن الشبكة بتتبني من جديد.
   - التصنيف المختار بيفضل محفوظ بين الخطوات.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__b4HeroSplit) return;
  window.__b4HeroSplit = { v: 1, group: 'all', at: Date.now() };

  var GROUPS = {
    historical: ['salah', 'qutuz', 'baybars', 'mehmed', 'osman', 'alparslan', 'tariq', 'tashfin'],
    anime: ['goku', 'vegeta'],
    comics: ['spider', 'black', 'hulk', 'thor', 'ironman', 'batman', 'captain', 'superman', 'flash', 'venom', 'thanos', 'goblin']
  };
  var LABELS = [
    ['all', 'الكل'],
    ['historical', 'تاريخيون'],
    ['anime', 'أنمي'],
    ['comics', 'مارفل ودي سي']
  ];
  function groupOf(id) {
    for (var g in GROUPS) if (GROUPS[g].indexOf(id) >= 0) return g;
    return 'all';
  }
  function chipCss(on) {
    return 'border-radius:12px;padding:8px 16px;font:800 14px system-ui,Tahoma,sans-serif;cursor:pointer;' +
      (on ? 'background:#ffd166;color:#1a1a1a;border:1px solid #ffd166'
          : 'background:transparent;color:#cbd5e1;border:1px solid rgba(160,190,255,.35)');
  }
  function apply() {
    var st = window.__b4HeroSplit;
    var cards = [].slice.call(document.querySelectorAll('.v5-hero-card[data-hero]'));
    if (!cards.length) return;
    cards.forEach(function (c) {
      var g = groupOf(c.getAttribute('data-hero'));
      c.style.display = (st.group === 'all' || g === st.group) ? '' : 'none';
    });
    var bar = document.getElementById('b4HeroChips');
    if (bar) {
      [].slice.call(bar.querySelectorAll('button')).forEach(function (b) {
        b.style.cssText = chipCss(b.getAttribute('data-grp') === st.group);
      });
    }
  }
  function build() {
    var grid = document.querySelector('.v5-hero-grid');
    if (!grid || !grid.parentNode) return;
    var bar = document.getElementById('b4HeroChips');
    if (bar && bar.nextElementSibling === grid) { apply(); return; }
    if (bar) bar.parentNode.removeChild(bar);
    bar = document.createElement('div');
    bar.id = 'b4HeroChips';
    bar.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:0 0 12px';
    LABELS.forEach(function (pair) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-grp', pair[0]);
      b.textContent = pair[1];
      b.style.cssText = chipCss(window.__b4HeroSplit.group === pair[0]);
      b.onclick = function (ev) {
        ev.preventDefault();
        window.__b4HeroSplit.group = pair[0];
        apply();
      };
      bar.appendChild(b);
    });
    grid.parentNode.insertBefore(bar, grid);
    apply();
  }

  var mo = new MutationObserver(function () { try { build(); } catch (e) {} });
  try { mo.observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  setInterval(function () { try { build(); } catch (e) {} }, 1200);
  setTimeout(function () { try { build(); } catch (e) {} }, 800);
})();
