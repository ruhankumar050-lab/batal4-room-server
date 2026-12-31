'use strict';
/* ============================================================
   رقع نصية على صفحة بطل المعرفة الحية، تُطبَّق بالترتيب قبل الحقن.
   fail-closed: لو أي استبدال مش مطابق (مرة واحدة بالظبط، إلا ما استُثني)
   بترجع خطأ ومفيش صفحة متعدّلة بتتقدم.
   ============================================================ */

// (1) رقع طبقة الشبكة: الكود من السيرفر + التحقق قبل شاشة الانتظار
const NET_PATCHES = require('./patches');

// (2) رقعة بند ١ من وكيل اللعبة (مولّدة من patch-item1.py المحدّث)
const { ITEM1 } = require('./item1-patches-v2');

const ARENAS_RE = /const ARENAS = \[\n([\s\S]*?)\n {2}\];/;

function countOf(hay, needle) {
  let n = 0, i = 0;
  while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; }
  return n;
}

function applyAll(html) {
  const report = [];
  let out = html;

  for (const p of NET_PATCHES) {
    const n = countOf(out, p.find);
    if (n !== 1) { report.push('FAIL net-patch (' + n + ' matches)'); return { error: 'net-patch', report }; }
    out = out.replace(p.find, p.replace);
    report.push('ok net-patch');
  }

  for (const p of ITEM1) {
    const n = countOf(out, p.old);
    if (n === 0) { report.push('FAIL ' + p.name + ': not found'); return { error: p.name, report }; }
    if (n > 1 && !p.allowMultiple) { report.push('FAIL ' + p.name + ': found ' + n + ' times'); return { error: p.name, report }; }
    out = out.split(p.old).join(p.new);
    report.push('ok ' + p.name + ' (x' + n + ')');
  }

  const m = ARENAS_RE.exec(out);
  if (!m) { report.push('FAIL arenas-order: block not found'); return { error: 'arenas-order', report }; }
  const entries = m[1].split('\n').filter((l) => l.trim().startsWith('{'));
  if (entries.length !== 4) { report.push('FAIL arenas-order: expected 4 entries, got ' + entries.length); return { error: 'arenas-order', report }; }
  entries.sort((a, b) => (a.includes("id: '3d-arena'") ? 0 : 1) - (b.includes("id: '3d-arena'") ? 0 : 1));
  const fixed = entries.map((e) => e.replace(/,+\s*$/, '') + ',');
  fixed[fixed.length - 1] = fixed[fixed.length - 1].replace(/,$/, '');
  out = out.slice(0, m.index) + 'const ARENAS = [\n' + fixed.join('\n') + '\n  ];' + out.slice(m.index + m[0].length);
  report.push('ok arenas-order (3d-arena first)');

  return { html: out, report };
}

module.exports = { applyAll };
