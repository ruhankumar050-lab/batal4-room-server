'use strict';
/* ============================================================
   رقع نصية على صفحة بطل المعرفة الحية، تُطبَّق بالترتيب قبل الحقن.
   fail-closed: لو أي استبدال مش مطابق (مرة واحدة بالظبط، إلا ما استُثني)
   بترجع خطأ ومفيش صفحة متعدّلة بتتقدم.
   ============================================================ */

// (1) رقع طبقة الشبكة: الكود من السيرفر + التحقق قبل شاشة الانتظار
const NET_PATCHES = require('./patches');

// (2) رقعة بند ١ من وكيل اللعبة: عدد اللاعبين ٣–١٠، الحلبة الرومانية افتراضيًا، كاميرا، نص الساحة
const ITEM1 = [
  { name: 'players-clamp', old: 'Math.max(2, Math.min(8, Number(t.dataset.n) || 4))', new: 'Math.max(3, Math.min(10, Number(t.dataset.n) || 4))' },
  { name: 'players-options', old: '[2, 3, 4, 5, 6, 7, 8].map((n) =>', new: '[3, 4, 5, 6, 7, 8, 9, 10].map((n) =>' },
  { name: 'players-labels', old: "(n === 2 ? 'لاعبان' : n + ' لاعبين')", new: "(n === 2 ? 'لاعبان' : n === 10 ? '١٠ لاعبين — ٥ ضد ٥' : n === 8 ? '٨ لاعبين — ٤ ضد ٤' : n + ' لاعبين')" },
  { name: 'wizard-default-arena', old: "arenaId: '3d-geonosis',", new: "arenaId: '3d-arena',", allowMultiple: true },
  { name: 'wizard-default-max', old: 'maxPlayers: 4,\n      name:', new: 'maxPlayers: 10,\n      name:' },
  { name: 'room-default-max', old: 'maxPlayers: 8, updatedAt: 0', new: 'maxPlayers: 10, updatedAt: 0' },
  {
    name: 'duel-camera',
    old: "} else if (S.state === 'pick' || S.state === 'qA') { const p = S.A; if (p) { const to = new V3(p.home.x, 0, p.home.z).normalize(); want.set(p.home.x + to.x * 4.4, S.ground + 2.4, p.home.z + to.z * 4.4); look.set(p.home.x * .15, S.ground + 1.5, p.home.z * .15); } }",
    new: "} else if (S.state === 'pick') { const RW = Math.max(9, (S.R || 6) * 1.15); want.set(Math.sin(S.cam.a * .6) * RW, S.ground + Math.max(4.6, RW * .55), Math.cos(S.cam.a * .6) * RW); look.set(0, S.ground + 1.2, 0); } else if (S.state === 'qA') { const p = S.A; if (p) { const to = new V3(p.home.x, 0, p.home.z).normalize(); const HH = (p.cfg && p.cfg.h) || 1.8; const DD = 2.9 + HH * 1.75; want.set(p.home.x + to.x * DD, S.ground + HH * .9 + 1.2, p.home.z + to.z * DD); look.set(p.home.x * .12, S.ground + HH * .5, p.home.z * .12); } }"
  },
  {
    name: 'arena-caption',
    old: "cap.classList.remove('on'); bindD(S); resizeD(S); nextTurn(S);",
    new: "cap.classList.remove('on'); cap.textContent = ''; bindD(S); resizeD(S); nextTurn(S);"
  }
];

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
