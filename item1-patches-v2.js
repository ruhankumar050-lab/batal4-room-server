'use strict';
/* رقعة بند ١ — مولّدة من patch-item1.py (نسخة 5373) */
const ITEM1 = [
  { name: "clamp", old: "Math.max(2, Math.min(8, Number(t.dataset.n) || 4))", new: "Math.max(3, Math.min(10, Number(t.dataset.n) || 4))" },
  { name: "options", old: "[2, 3, 4, 5, 6, 7, 8].map((n) =>", new: "[3, 4, 5, 6, 7, 8, 9, 10].map((n) =>" },
  { name: "labels", old: "(n === 2 ? 'لاعبان' : n + ' لاعبين')", new: "(n === 2 ? 'لاعبان' : n === 10 ? '١٠ لاعبين — ٥ ضد ٥' : n === 8 ? '٨ لاعبين — ٤ ضد ٤' : n + ' لاعبين')" },
  { name: "wizard-default-arena", old: "arenaId: '3d-geonosis',", new: "arenaId: '3d-arena',", allowMultiple: true },
  { name: "arena-name", old: "'الحلبة القديمة 3D'", new: "'الحلبة الرومانية 3D'" },
  { name: "arena-name-duel", old: "'الحلبة القديمة ثلاثية الأبعاد'", new: "'الحلبة الرومانية ثلاثية الأبعاد'" },
  { name: "wizard-default-mode", old: "      mode: 'free',\n      maxPlayers: ", new: "      mode: 'teams',\n      maxPlayers: " },
  { name: "wizard-default-max", old: "maxPlayers: 4,\n      name:", new: "maxPlayers: 10,\n      name:" },
  { name: "room-default-max", old: "maxPlayers: 8, updatedAt: 0", new: "maxPlayers: 10, updatedAt: 0" },
  { name: "room-default-mode", old: "style: 'classic', mode: 'free', lessonIds: null", new: "style: 'classic', mode: 'teams', lessonIds: null" },
  { name: "duel-camera", old: "} else if (S.state === 'pick' || S.state === 'qA') { const p = S.A; if (p) { const to = new V3(p.home.x, 0, p.home.z).normalize(); want.set(p.home.x + to.x * 4.4, S.ground + 2.4, p.home.z + to.z * 4.4); look.set(p.home.x * .15, S.ground + 1.5, p.home.z * .15); } }", new: "} else if (S.state === 'pick') { const RW = Math.max(9, (S.R || 6) * 1.15); want.set(Math.sin(S.cam.a * .6) * RW, S.ground + Math.max(4.6, RW * .55), Math.cos(S.cam.a * .6) * RW); look.set(0, S.ground + 1.2, 0); } else if (S.state === 'qA') { const p = S.A; if (p) { const to = new V3(p.home.x, 0, p.home.z).normalize(); const HH = (p.cfg && p.cfg.h) || 1.8; const DD = 2.9 + HH * 1.75; want.set(p.home.x + to.x * DD, S.ground + HH * .9 + 1.2, p.home.z + to.z * DD); look.set(p.home.x * .12, S.ground + HH * .5, p.home.z * .12); } }" },
  { name: "arena-caption", old: "cap.classList.remove('on'); bindD(S); resizeD(S); nextTurn(S);", new: "cap.classList.remove('on'); cap.textContent = ''; bindD(S); resizeD(S); nextTurn(S);" },
];
module.exports = { ITEM1 };
