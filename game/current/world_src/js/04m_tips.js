// ============================================================ first-time tips: the game stops at the moment a new situation first happens and shows one small window with an arrow, so the player learns each control when it matters
// (and not from a wall of instructions). A tip freezes the game (it uses the pause), and closes on the key it teaches (or ENTER). Each one shows once per page load.
// Debris round: 1) a stray chunk comes at the ship -> MOVE (W A S D);  2) a piece comes in front -> hold the aim on it to SCAN;  3) it is scanned -> DECIDE and SHOOT (SPACE).
// Boss: 1) at the start -> shoot the debris on Kessler (SPACE);  2) its first thrown debris -> PARRY (F).
const TIP = { seen: {} };
function tipShow(id, o) {
  if (TIP.seen[id] || PAUSE.on) return false; TIP.seen[id] = 1; PAUSE.tip = o; setPause(true); try { sfxChime('ui'); } catch (e) { /* ignore */ } return true;
}
function tipClose() { PAUSE.tip = null; setPause(false); }
function tipKey(k) {                                                                                  // returns true if the key was used by the tip window
  const o = PAUSE.tip; if (!o) return false;
  if (k === 'enter' || (o.keys && o.keys.includes(k))) tipClose();
  return true;
}
function tipDraw() {                                                                                    // drawn once, over the frozen picture
  const o = PAUSE.tip; if (!o) return; txClear(); ctx.fillStyle = 'rgba(0,6,14,.55)'; ctx.fillRect(0, 0, W, H);
  const lines = o.lines, w = 300, h = Math.max(34 + lines.length * 13 + 16, o.keycaps ? 112 : 0), x = (W - w) / 2, y = o.y || 112;
  rect(x, y, w, h, 'rgba(4,10,22,.96)'); ctx.strokeStyle = '#ffd060'; ctx.strokeRect(x + .5, y + .5, w - 1, h - 1); rect(x, y, w, 3, '#ffd060');
  ptext(o.head, x + 12, y + 10, '#ffd060', 2, 'left', true); if (o.keycaps) { const kx = x + w - 118, ky = y + 34; [['W', 1, 0], ['A', 0, 1], ['S', 1, 1], ['D', 2, 1]].forEach(([k, cx, cy]) => { const bx = kx + cx * 34, by = ky + cy * 30; rect(bx, by + 3, 30, 26, '#0b1626'); rect(bx, by, 30, 25, '#2c4766'); rect(bx + 2, by + 2, 26, 21, '#3d6086'); ctx.strokeStyle = '#ffd060'; ctx.strokeRect(bx + .5, by + .5, 29, 24); ptext(k, bx + 15, by + 6, '#ffffff', 2, 'center', true); }); }
  lines.forEach((l, i) => ptext(l, x + 12, y + 32 + i * 13, '#eaf2ff', 1.2, 'left', true));
  ptext(o.go || 'PRESS ENTER TO CONTINUE', x + w - 12, y + h - 14, '#8cc4ff', 1, 'right', true);
  if (o.to) { const fx = o.to[0] < x ? x : o.to[0] > x + w ? x + w : x + w / 2, fy = o.to[1] < y ? y : o.to[1] > y + h ? y + h : y + h / 2, tx = o.to[0], ty = o.to[1], a = Math.atan2(ty - fy, tx - fx);
    ctx.strokeStyle = '#ffd060'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(tx - Math.cos(a) * 8, ty - Math.sin(a) * 8); ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = '#ffd060'; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx - Math.cos(a - 0.45) * 11, ty - Math.sin(a - 0.45) * 11); ctx.lineTo(tx - Math.cos(a + 0.45) * 11, ty - Math.sin(a + 0.45) * 11); ctx.closePath(); ctx.fill(); }
}
// ---- the debris round's script
const TUT = { on: false, step: 0, t: 0 };
function tutReset() { TUT.on = !!SESSION.on; TUT.step = 0; TUT.t = 0; FR.calm = false; }
function tutTick() {                                                                                    // the debris round's lessons, each when it first matters
  if (!TUT.on || !STUDY.on || PAUSE.on) return; const a = studyAim();
  if (TUT.step === 0 && STUDY.t > 2.5) { TUT.t = STUDY.t; TUT.step = 2; tipShow('move', { head: 'FLY CLOSER', lines: ['MOVE UP TO A DEBRIS TO SCAN IT.', 'A D = LEFT RIGHT', 'W S = FORWARD BACK', 'ARROWS TURN'], keycaps: true, to: [240, 150], keys: ['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'], go: 'PRESS W A S D TO TRY IT' }); }
  else if (TUT.step === 2 && a && STUDY.t - TUT.t > 2) { TUT.step = 3; hintShow('scan', { head: 'SCAN IT', lines: ['HOLD THE AIM ON THE PIECE.', 'THE CARD SAYS IF IT FALLS OR STAYS.'], to: [400, 144] }, 8000); }
  else if (TUT.step === 3 && a && a.scanned) { TUT.step = 4; hintShow('decide', { head: 'DECIDE', lines: ['SHOOT! = IT STAYS UP: SHOOT IT (SPACE).', 'HOLD FIRE! = IT FALLS: LEAVE IT.'], to: [400, 144] }, 9000); }
}
function bossTipTick() {                                                                                // called from the boss HUD: one short lesson each, the first time it matters
  if (!B || PAUSE.on || SESSION.stage !== 'boss' || !SESSION.on || B.state === 'intro') return;
  if (!TIP.seen.b2 && BP.some(p => p.kind === 'hurl' || p.kind === 'wisp' || p.kind === 'censer')) tipShow('b2', { head: 'PARRY!', lines: ['PRESS F'], to: [240, 150], keys: ['f'], go: 'PRESS F' });
  else if (!TIP.seen.b3 && BP.some(p => p.kind === 'dodge')) tipShow('b3', { head: 'DODGE!', lines: ['PRESS A OR D'], to: [240, 150], keys: ['a', 'd'], go: 'PRESS A OR D' });
}
// a small non-blocking hint: it fades in and out, never stops the game
const HINT = { cur: null };
function hintShow(id, o, ms) { if (TIP.seen[id]) return; TIP.seen[id] = 1; try { sfxChime('ui'); } catch (e) { /* ignore */ } HINT.cur = Object.assign({ t: performance.now(), ms }, o); }
function hintDraw() {
  const h = HINT.cur; if (!h) return; const age = performance.now() - h.t; if (age > h.ms) { HINT.cur = null; return; }
  const a = clamp(Math.min(age / 300, (h.ms - age) / 500), 0, 1), x = 296, y = 172, w = 178, hh = 38; ctx.globalAlpha = a;
  rect(x, y, w, hh, 'rgba(4,10,22,.9)'); ctx.strokeStyle = '#ffd060'; ctx.strokeRect(x + .5, y + .5, w - 1, hh - 1); ptext(h.head, x + 6, y + 4, '#ffd060', 1, 'left', true);
  h.lines.forEach((l, i) => ptext(l, x + 6, y + 15 + i * 10, '#eaf2ff', 1, 'left', true));
  if (h.to) { const tx = h.to[0], ty = h.to[1], fx = x + w * 0.7, fy = y, ang = Math.atan2(ty - fy, tx - fx); ctx.strokeStyle = '#ffd060'; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(tx - Math.cos(ang) * 6, ty - Math.sin(ang) * 6); ctx.stroke(); ctx.fillStyle = '#ffd060'; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx - Math.cos(ang - 0.5) * 8, ty - Math.sin(ang - 0.5) * 8); ctx.lineTo(tx - Math.cos(ang + 0.5) * 8, ty - Math.sin(ang + 0.5) * 8); ctx.closePath(); ctx.fill(); }
  ctx.globalAlpha = 1;
}
