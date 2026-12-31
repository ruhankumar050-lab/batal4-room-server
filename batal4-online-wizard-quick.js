/* ============================================================================
   batal4-online-wizard-quick.js — بند ١ (الويزارد زي ٣)
   يُحقن بعد batalnet-sio.js (وبعد server-hook إن وُجد). مستقل.
   اللي بيعمله:
   ١) يضيف اختيار «المادة» (تاريخي / اجتماعي) في أول خطوة زي بطل المعرفة ٣،
      وبيفلتر صفوف المرحلة على المادة المختارة.
   ٢) بيقصّر الويزارد: بعد اختيار الصف والدروس والضغط «التالي»، بيختار تلقائيًا
      (الحلبة الرومانية + فريقان + ١٠ لاعبين) وبيعدّي على طول لخطوة الشخصية —
      يعني المسار بيبقى: النطاق → أنا وشخصيتي → المراجعة والإنشاء (٣ خطوات).
   كل حاجة بتتعمل بالضغط على أزرار التطبيق نفسها — مفيش أي لمس للكود الداخلي.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__b4WizardQuick) return;
  window.__b4WizardQuick = { v: 1, at: Date.now(), autoDone: false, subject: 'social' };

  function txt(n) { return (n && n.textContent || '').replace(/\s+/g, ' ').trim(); }
  function clickRe(re, root) {
    var list = [].slice.call((root || document).querySelectorAll('button'));
    for (var i = 0; i < list.length; i++) {
      if (list[i].offsetParent && re.test(txt(list[i]))) { list[i].click(); return list[i]; }
    }
    return null;
  }
  function visibleWizard() {
    var b = document.body ? txt(document.body) : '';
    return /إنشاء غرفة أونلاين/.test(b);
  }
  function stepIndex() {
    var pills = document.querySelectorAll('.v5-step-pill');
    for (var i = 0; i < pills.length; i++) if (pills[i].classList.contains('active')) return i;
    return -1;
  }

  /* ---------- ١) اختيار المادة ---------- */
  var GRADE_SUBJECT = { s1: 'history', s2: 'history' }; // الباقي اجتماعي

  function injectSubjectBar() {
    if (document.getElementById('b4SubjectBar')) return;
    var host = document.querySelector('#v3-content .v5-grade-pills') || document.querySelector('.v5-grade-pills');
    if (!host) return;
    var bar = document.createElement('div');
    bar.id = 'b4SubjectBar';
    bar.style.cssText = 'display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:0 0 14px';
    bar.innerHTML =
      '<button type="button" data-sub="history" style="' + btnCss(st.subject === 'history') + '">⌛ المسار التاريخي</button>' +
      '<button type="button" data-sub="social" style="' + btnCss(st.subject === 'social') + '">⌖ المسار الاجتماعي</button>';
    host.parentNode.insertBefore(bar, host);
    bar.querySelectorAll('button').forEach(function (b) {
      b.onclick = function (ev) {
        ev.preventDefault();
        st.subject = b.getAttribute('data-sub');
        injectSubjectBar.refresh = true;
        applyFilter();
      };
    });
    applyFilter();
  }
  function btnCss(on) {
    return 'border-radius:14px;padding:10px 18px;font:800 15px system-ui,Tahoma,sans-serif;cursor:pointer;' +
      (on ? 'background:#ffd166;color:#1a1a1a;border:1px solid #ffd166' : 'background:transparent;color:#cbd5e1;border:1px solid rgba(160,190,255,.35)');
  }
  function applyFilter() {
    var bar = document.getElementById('b4SubjectBar');
    if (bar) {
      bar.querySelectorAll('button').forEach(function (b) {
        var on = b.getAttribute('data-sub') === st.subject;
        b.style.cssText = btnCss(on);
      });
    }
    var pills = document.querySelectorAll('.v5-grade-pill[data-grade]');
    var shown = 0, firstShown = null;
    pills.forEach(function (p) {
      var g = p.getAttribute('data-grade');
      var sub = GRADE_SUBJECT[g] || 'social';
      var show = sub === st.subject;
      p.style.display = show ? '' : 'none';
      if (show) { shown++; if (!firstShown) firstShown = p; }
    });
    // لو الصف المختار حاليًا مخفي، اختر أول صف في المادة
    var active = document.querySelector('.v5-grade-pill.on[data-grade]');
    if ((!active || active.style.display === 'none') && firstShown) firstShown.click();
    return shown;
  }

  /* ---------- ٢) تقصير الويزارد ---------- */
  function pickNumber(n) {
    var byData = document.querySelector('.v5-grade-pill[data-n="' + n + '"]');
    if (byData && byData.offsetParent) { byData.click(); return true; }
    var list = [].slice.call(document.querySelectorAll('.v5-grade-pill'));
    for (var i = 0; i < list.length; i++) {
      var num = list[i].querySelector('strong');
      if (num && String(num.textContent).trim() === String(n)) { list[i].click(); return true; }
    }
    return false;
  }

  function runQuickFlow() {
    if (st.autoDone) return;
    st.autoDone = true;
    var ticks = 0;
    var iv = setInterval(function () {
      ticks++;
      if (ticks > 40) { clearInterval(iv); return; }   // ~١٠ ثواني أقصى
      if (!visibleWizard()) { clearInterval(iv); return; }
      var step = stepIndex();
      if (step === 1) {                                // الحلبة والنمط
        clickRe(/الحلبة القديمة/);
        clickRe(/فريقان/);
        clickRe(/^التالي/);
        return;
      }
      if (step === 2) {                                // عدد اللاعبين
        if (!pickNumber(10)) pickNumber(8);
        clickRe(/^التالي/);
        return;
      }
      if (step >= 3) { clearInterval(iv); }             // وصلنا للشخصية
    }, 250);
  }

  /* ---------- حقن شريط المادة لما الويزارد يظهر ---------- */
  var mo = new MutationObserver(function () {
    try {
      if (!visibleWizard()) return;
      if (stepIndex() === 0 && !document.getElementById('b4SubjectBar')) injectSubjectBar();
    } catch (e) {}
  });
  mo.observe(document.body, { childList: true, subtree: true });
  setTimeout(function () { if (visibleWizard() && stepIndex() === 0) injectSubjectBar(); }, 1500);
})();
