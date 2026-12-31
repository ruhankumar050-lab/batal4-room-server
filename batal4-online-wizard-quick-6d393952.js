/* batal4-online-wizard-quick.js — v4 (v3 + تعريف st المفقود) */
(function () {
  'use strict';
  if (window.__b4WizardQuick) return;
  window.__b4WizardQuick = { v: 6, at: Date.now(), autoDone: false, subject: 'social', relabeled: false };
  var st = window.__b4WizardQuick; st.kicked = false;

  function txt(n) { return (n && n.textContent || '').replace(/\s+/g, ' ').trim(); }
  function log() { try { console.log.apply(console, ['[wizard-quick]'].concat([].slice.call(arguments))); } catch (e) {} }

  function visibleWizard() {
    var b = document.body ? txt(document.body) : '';
    return /إنشاء غرفة أونلاين/.test(b);
  }
  function pills() { return [].slice.call(document.querySelectorAll('.v5-step-pill')); }
  function stepIndex() {
    var p = pills();
    for (var i = 0; i < p.length; i++) if (p[i].classList.contains('active')) return i;
    return -1;
  }
  function isChosen(el) {
    if (!el) return false;
    var c = el.className || '';
    return /(^|\s)(on|social|active|selected)(\s|$)/.test(c);
  }
  function findBtn(re, root) {
    var list = [].slice.call((root || document).querySelectorAll('button'));
    for (var i = 0; i < list.length; i++) {
      if (list[i].offsetParent && re.test(txt(list[i]))) return list[i];
    }
    return null;
  }
  function clickVerify(re, tries, done) {
    var n = 0;
    var iv = setInterval(function () {
      n++;
      var b = findBtn(re);
      if (b) {
        if (isChosen(b)) { clearInterval(iv); return done && done(true); }
        b.click();
      }
      if (n >= (tries || 6)) { clearInterval(iv); done && done(false); }
    }, 220);
  }
  function pickNumber(n, done) {
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      var b = document.querySelector('.v5-grade-pill[data-n="' + n + '"]');
      if (!b) {
        var list = [].slice.call(document.querySelectorAll('.v5-grade-pill'));
        for (var i = 0; i < list.length; i++) {
          var s = list[i].querySelector('strong');
          if (s && String(s.textContent).trim() === String(n)) { b = list[i]; break; }
        }
      }
      if (b && b.offsetParent) {
        if (isChosen(b)) { clearInterval(iv); return done && done(true); }
        b.click();
      }
      if (tries >= 6) { clearInterval(iv); done && done(false); }
    }, 220);
  }

  var GRADE_SUBJECT = { s1: 'history', s2: 'history' };
  function btnCss(on) {
    return 'border-radius:14px;padding:10px 18px;font:800 15px system-ui,Tahoma,sans-serif;cursor:pointer;' +
      (on ? 'background:#ffd166;color:#1a1a1a;border:1px solid #ffd166'
          : 'background:transparent;color:#cbd5e1;border:1px solid rgba(160,190,255,.35)');
  }
  function applyFilter() {
    var bar = document.getElementById('b4SubjectBar');
    if (bar) {
      [].slice.call(bar.querySelectorAll('button')).forEach(function (b) {
        b.style.cssText = btnCss(b.getAttribute('data-sub') === st.subject);
      });
    }
    var list = [].slice.call(document.querySelectorAll('.v5-grade-pill[data-grade]'));
    var firstShown = null;
    list.forEach(function (p) {
      var g = p.getAttribute('data-grade');
      var sub = GRADE_SUBJECT[g] || 'social';
      var show = sub === st.subject;
      p.style.display = show ? '' : 'none';
      if (show && !firstShown) firstShown = p;
    });
    var active = document.querySelector('.v5-grade-pill.on[data-grade]');
    if ((!active || active.style.display === 'none') && firstShown) firstShown.click();
  }
  function injectSubjectBar() {
    if (document.getElementById('b4SubjectBar')) return;
    var host = document.querySelector('#v3-content .v5-grade-pills') || document.querySelector('.v5-grade-pills');
    if (!host || !host.parentNode) return;
    var bar = document.createElement('div');
    bar.id = 'b4SubjectBar';
    bar.style.cssText = 'display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:0 0 14px';
    bar.innerHTML = '<button type="button" data-sub="history">⌛ المسار التاريخي</button>' +
                    '<button type="button" data-sub="social">⌖ المسار الاجتماعي</button>';
    host.parentNode.insertBefore(bar, host);
    [].slice.call(bar.querySelectorAll('button')).forEach(function (b) {
      b.onclick = function (ev) { ev.preventDefault(); st.subject = b.getAttribute('data-sub'); applyFilter(); };
    });
    applyFilter();
    log('subject bar injected');
  }

  function relabelSteps() {
    var p = pills();
    if (p.length < 5) return;
    p[0].querySelector('span:last-child') && (p[0].querySelector('span:last-child').textContent = '١ النطاق الدراسي');
    p[1].style.display = 'none';
    p[2].style.display = 'none';
    var l3 = p[3].querySelector('span:last-child'); if (l3) l3.textContent = '٢ شخصيتك';
    var l4 = p[4].querySelector('span:last-child'); if (l4) l4.textContent = '٣ الإنشاء';
    var nums = [p[0], p[3], p[4]];
    nums.forEach(function (el, i) {
      var n = el.querySelector('.v5-step-num');
      if (n) n.textContent = (el.classList.contains('done') ? '✓' : String(i + 1));
    });
    st.relabeled = true;
  }

  function runQuickFlow() {
    st.autoDone = true;
    var phase = 0, guard = 0;
    var iv = setInterval(function () {
      guard++;
      if (guard > 80) { clearInterval(iv); return; }
      if (!visibleWizard()) { clearInterval(iv); return; }
      var s = stepIndex();
      if (s >= 3) { relabelSteps(); clearInterval(iv); return; }
      if (s === 1 && phase === 0) {
        phase = 1;
        clickVerify(/الحلبة القديمة/, 6, function () {
          clickVerify(/فريقان/, 6, function () {
            setTimeout(function () { var nx = findBtn(/^التالي/); if (nx) nx.click(); phase = 2; }, 450);
          });
        });
        return;
      }
      if (s === 2 && phase === 2) {
        phase = 3;
        pickNumber(10, function () {
          setTimeout(function () { var nx = findBtn(/^التالي/); if (nx) nx.click(); phase = 4; }, 450);
        });
        return;
      }
    }, 300);
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target;
    while (t && t !== document.body && t.tagName !== 'BUTTON') t = t.parentElement;
    if (!t || t.tagName !== 'BUTTON') return;
    if (!/^التالي/.test(txt(t))) return;
    if (!visibleWizard() || stepIndex() !== 0) return;
    st.autoDone = false;
    setTimeout(function () { if (!st.autoDone) runQuickFlow(); }, 600);
  }, true);

  function maybeKick() {
    try {
      if (!visibleWizard()) return;
      var s = stepIndex();
      if (s >= 1) { relabelSteps(); if (!st.kicked) { st.kicked = true; runQuickFlow(); } }
    } catch (e) {}
  }

  var mo = new MutationObserver(function () {
    try {
      if (!visibleWizard()) return;
      if (stepIndex() === 0) injectSubjectBar();
      maybeKick();
    } catch (e) {}
  });
  try { mo.observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  setTimeout(function () {
    if (visibleWizard()) { if (stepIndex() === 0) injectSubjectBar(); maybeKick(); }
  }, 1500);
  setTimeout(maybeKick, 60);
  log('installed v4');
})();
