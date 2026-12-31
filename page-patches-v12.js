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

// (3) شاشات بند ٣ + (4) اختيار الفريق + (5) الحلبة الرومانية + (6) أصول الإقلاع
const ITEM3 = require('./item3-patches-v4');
const ITEM3B = require('./item3b-patches');
const ITEM3C = require('./item3c-patches');
const ITEM3E = require('./item3e-patches');
const ITEM3F = require('./item3f-patches');
const ITEM3G = require('./item3g-patches');
const ITEM3H = require('./item3h-patches');
const ITEM3I = require('./item3i-patches');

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

  if (out.includes(ITEM3.MARK)) {
    report.push('ok item3-screens (already applied)');
  } else {
    const n_ITEM3 = countOf(out, ITEM3.ANCHOR);
    if (n_ITEM3 !== 1) { report.push('FAIL item3-screens: anchor found ' + n_ITEM3 + ' times'); return { error: 'item3-screens', report }; }
    out = out.replace(ITEM3.ANCHOR, ITEM3.BLOCK + '\n' + ITEM3.ANCHOR);
    report.push('ok item3-screens (x1)');
  }

  if (out.includes(ITEM3B.MARK)) {
    report.push('ok pick-team (already applied)');
  } else {
    const n_ITEM3B = countOf(out, ITEM3B.ANCHOR);
    if (n_ITEM3B !== 1) { report.push('FAIL pick-team: anchor found ' + n_ITEM3B + ' times'); return { error: 'pick-team', report }; }
    out = out.replace(ITEM3B.ANCHOR, ITEM3B.BLOCK + '\n' + ITEM3B.ANCHOR);
    report.push('ok pick-team (x1)');
  }

  if (out.includes(ITEM3C.MARK)) {
    report.push('ok roman-online (already applied)');
  } else {
    const n_ITEM3C = countOf(out, ITEM3C.ANCHOR);
    if (n_ITEM3C !== 1) { report.push('FAIL roman-online: anchor found ' + n_ITEM3C + ' times'); return { error: 'roman-online', report }; }
    out = out.replace(ITEM3C.ANCHOR, ITEM3C.NEW);
    report.push('ok roman-online (x1)');
  }

  if (out.includes(ITEM3E.MARK)) {
    report.push('ok boot-assets (already applied)');
  } else {
    const n_ITEM3E = countOf(out, ITEM3E.OLD);
    if (n_ITEM3E !== 1) { report.push('FAIL boot-assets: anchor found ' + n_ITEM3E + ' times'); return { error: 'boot-assets', report }; }
    out = out.replace(ITEM3E.OLD, ITEM3E.NEW);
    report.push('ok boot-assets (x1)');
  }

  // item3d: شيل موديلات خرايط الصحراء والملعب (بعد موافقة محمد)
  let d3saved = 0;
  for (const mid of ['geonosis', 'stadium']) {
    const re = new RegExp('<script[^>]*id="batal-map-' + mid + '"[^>]*>[\\s\\S]*?</script>');
    const m3 = re.exec(out);
    if (!m3) { report.push('skip map-' + mid + ': not found'); continue; }
    out = out.slice(0, m3.index) + '<script id="batal-map-' + mid + '" type="application/octet-stream"></script>' + out.slice(m3.index + m3[0].length);
    d3saved += m3[0].length - 70;
    report.push('ok removed map-' + mid + ' (' + m3[0].length + ' bytes)');
  }
  report.push('total saved ~' + d3saved + ' bytes');

  // item3f: طبقة رسوميات الفردي في الأونلاين
  if (out.includes(ITEM3F.MARK)) {
    report.push('ok online-gfx (already applied)');
  } else {
    for (const p of ITEM3F.PAIRS) {
      const nf = countOf(out, p.old);
      if (nf !== 1) { report.push('FAIL online-gfx/' + p.label + ': anchor found ' + nf + ' times'); return { error: 'online-gfx', report }; }
      out = out.split(p.old).join(p.new);
      report.push('ok online-gfx/' + p.label + ' (x1)');
    }
  }

  // solo-engine
  if (out.includes(ITEM3G.MARK)) {
    report.push('ok solo-engine (already applied)');
  } else {
    for (const p of ITEM3G.PAIRS) {
      const n_ITEM3G = countOf(out, p.old);
      if (n_ITEM3G !== 1) { report.push('FAIL solo-engine/' + p.label + ': anchor found ' + n_ITEM3G + ' times'); return { error: 'solo-engine', report }; }
      out = out.split(p.old).join(p.new);
      report.push('ok solo-engine/' + p.label + ' (x1)');
    }
  }

  // netplay-sync
  if (out.includes(ITEM3H.MARK)) {
    report.push('ok netplay-sync (already applied)');
  } else {
    for (const p of ITEM3H.PAIRS) {
      const n_ITEM3H = countOf(out, p.old);
      if (n_ITEM3H !== 1) { report.push('FAIL netplay-sync/' + p.label + ': anchor found ' + n_ITEM3H + ' times'); return { error: 'netplay-sync', report }; }
      out = out.split(p.old).join(p.new);
      report.push('ok netplay-sync/' + p.label + ' (x1)');
    }
  }

  // answers
  if (out.includes(ITEM3I.MARK)) {
    report.push('ok answers (already applied)');
  } else {
    for (const p of ITEM3I.PAIRS) {
      const n_ITEM3I = countOf(out, p.old);
      if (n_ITEM3I !== 1) { report.push('FAIL answers/' + p.label + ': anchor found ' + n_ITEM3I + ' times'); return { error: 'answers', report }; }
      out = out.split(p.old).join(p.new);
      report.push('ok answers/' + p.label + ' (x1)');
    }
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
