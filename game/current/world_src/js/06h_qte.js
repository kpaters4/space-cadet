// ============================================================ the launch as a quick-time event, and its fades.
// Four moments ask for a SPACE press, each with a ring that closes onto a target at the right instant: IGNITION (engine start), MAX-Q (the shaking peak of the climb), BOOST BURN (hot staging) and DEPLOY (leaving the atmosphere).
// Press within 0.2 s of the moment for PERFECT (+3 ammo for the debris round), within 0.5 s for GOOD (+1), otherwise it is a MISS (+0). The launch goes on whatever you do, so nobody is stuck; ENTER still skips it all (no bonus).
// The picture also moves more smoothly: it fades in from black when the launch starts, dips to black as the camera goes from the pad into the cockpit, darkens through the climb and opens from white on entering space.
const QTE_DEFS = [{ id: 'ignite', t: LA_T.ign, label: 'IGNITION', lead: 2.2 }, { id: 'maxq', t: LA_T.rel + 10, label: 'MAX-Q', lead: 2.0 }, { id: 'boost', t: LA_T.stage, label: 'BOOST BURN', lead: 2.0 }, { id: 'deploy', t: LA_T.end - 2.2, label: 'DEPLOY', lead: 2.0 }];
const QTE = { sp: [], p3: [], shock: null, res: [], msg: null, applied: 0, kick: 0, flash: 0, ringT: -1e9, ringCol: '#fff', risen: {} };
function qteReset() { RADIO.beatOn = false; QTE.res = QTE_DEFS.map(d => ({ id: d.id, label: d.label, result: null, err: null })); QTE.msg = null; QTE.applied = 0; QTE.kick = 0; QTE.flash = 0; QTE.risen = {}; QTE.loss = 0; QTE.fail = null; avReset(); }
// A missed moment has a price, and the launch can end here: IGNITION misfires (-8 hull), MAX-Q stresses the frame (-15), BOOST BURN is a staging fault (-15), DEPLOY is a bad insertion (-10). Together with chunks of debris
// that hit on the climb, taking the hull to zero breaks the ship up: LAUNCH FAILED, and the session ends there.
const QTE_PRICE = { ignite: [8, 'ENGINE MISFIRE'], maxq: [15, 'STRUCTURAL STRESS'], boost: [15, 'STAGING FAULT'], deploy: [10, 'BAD ORBITAL INSERTION'] };
const laHull = () => Math.max(0, 100 - QTE.loss - AV.dmg);
function qteFail(id) { const q = QTE_PRICE[id]; if (!q) return; QTE.loss += q[0]; QTE.flash = Math.max(QTE.flash, 0.5); QTE.warn = { text: q[1] + '  -' + q[0] + ' HULL', t: performance.now() }; }
function launchCrashCheck() {
  if (QTE.fail || !LA.on || laHull() > 0) return; QTE.fail = { t: performance.now() }; LA.hold = true; sndStopLaunch(true); QTE.kick = 6; QTE.flash = 1;
  if (sndOk()) { sfxImpact(1.5); setTimeout(() => sfxImpact(1.2), 160); setTimeout(() => sfxImpact(1), 520); }
}
function launchCrashEnd() {
  for (const o of AV.obs) av3Drop(o); AV.obs = [];                                                                          // the wreck: back to normal rendering, then the finale with LAUNCH FAILED
  sndStopLaunch(true); LA.on = false; launchRestoreView(); streetHide(); GV.dome.visible = GV.disc.visible = false; earth.visible = atmo.visible = true; camera.near = 1; camera.fov = 62; camera.updateProjectionMatrix(); camera.up.set(0, 1, 0);
  ship.hull = 0; state = 'dead'; SESSION.launchFail = true; showFinale('dead');
}
const qteBonusOf = r => r === 'PERFECT' ? 3 : r === 'GOOD' ? 1 : 0;
function qteHit() {                                                                                // SPACE during the launch
  const t = LA.t;
  for (let i = 0; i < QTE_DEFS.length; i++) {
    const d = QTE_DEFS[i], r = QTE.res[i]; if (!r || r.result || t < d.t - d.lead || t > d.t + 0.5) continue;
    const e = Math.abs(t - d.t); r.err = +(t - d.t).toFixed(2); r.result = e < 0.2 ? 'PERFECT' : e < 0.5 ? 'GOOD' : 'MISS';
    QTE.msg = { text: r.label + ': ' + r.result + (qteBonusOf(r.result) ? '  +' + qteBonusOf(r.result) + ' AMMO' : ''), t: performance.now(), col: r.result === 'PERFECT' ? '#ffd060' : r.result === 'GOOD' ? '#7dffb0' : '#ff7a6a' };
    sfxQteResult(r.result, r.id); radioBeatHit(r.result); if (r.result === 'MISS') qteFail(r.id); qteSparks(r.result, d.id); QTE.kick = r.result === 'PERFECT' ? 2.2 : r.result === 'GOOD' ? 1.3 : 0.5; QTE.flash = r.result === 'MISS' ? 0 : 1; QTE.ringT = performance.now(); QTE.ringCol = QTE.msg.col; return;
  }
}
function qteTick(t) {
  for (const d of QTE_DEFS) if (!QTE.risen[d.id] && t >= d.t - d.lead && t < d.t) { QTE.risen[d.id] = 1; sfxQteRise(d.lead); }                                                                              // a window that closed unanswered is a miss
  for (let i = 0; i < QTE_DEFS.length; i++) { const d = QTE_DEFS[i], r = QTE.res[i]; if (r && !r.result && t > d.t + 0.5) { r.result = 'MISS'; r.err = null; sfxQteResult('MISS', r.id); qteFail(r.id); qteSparks('MISS', r.id); QTE.kick = 0.5; QTE.msg = { text: r.label + ': MISSED', t: performance.now(), col: '#ff7a6a' }; } }
}
const qteBonus = () => QTE.res.reduce((a, r) => a + qteBonusOf(r.result), 0);
function qteApply() {                                                                              // at the end of the launch: the ammo bonus goes into the debris round
  ship.hull = Math.max(15, laHull()); if (QTE.loss || AV.hits) setTimeout(() => toast('LAUNCH DAMAGE: HULL ' + Math.round(ship.hull) + '%', '#ff8a7a'), 5600);
  const b = qteBonus(); QTE.applied = b; if (!b) return; STUDY.ammo += b; STUDY.ammo0 += b; toast('LAUNCH BONUS: +' + b + ' AMMO', '#ffd060');
}
function drawQte(now) {
  if (!LA.on) return; const t = LA.t; QTE.kick *= 0.93; LA.fovKick = (LA.fovKick || 0) * 0.9; ship.hull = laHull();
  if (QTE.fail) { const age = (now - QTE.fail.t) / 1000; ctx.fillStyle = 'rgba(255,' + Math.round(200 - 140 * clamp(age, 0, 1)) + ',' + Math.round(120 - 100 * clamp(age, 0, 1)) + ',' + clamp(1.1 - age * 0.45, 0.25, 1).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H);
    ptext('LAUNCH FAILED', 240, 120, '#ffffff', 4, 'center', true); ptext('THE SHIP BROKE UP ON THE WAY TO ORBIT', 240, 160, '#ffd0c0', 1, 'center', true); if (age > 3.4) launchCrashEnd(); return; }
  if (QTE.warn && now - QTE.warn.t < 1800) { ctx.globalAlpha = clamp(1.8 - (now - QTE.warn.t) / 1000, 0, 1); ptext(QTE.warn.text, 240, 96, '#ff6a5a', 2, 'center', true); ctx.globalAlpha = 1; }
  launchCrashCheck();
  if (QTE.flash > 0.01) { ctx.fillStyle = 'rgba(255,240,200,' + (QTE.flash * 0.45).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); QTE.flash *= 0.82; }
  const since = now - QTE.ringT;
  if (since < 700) { const k = since / 700, rr = Math.round(20 + k * 160); ctx.globalAlpha = 1 - k; pcircle(372, 150, rr, QTE.ringCol); pcircle(372, 150, rr + 1, QTE.ringCol); pcircle(372, 150, Math.round(rr * 0.6), '#ffffff'); ctx.globalAlpha = 1; }   // a shockwave leaves the target
  for (let i = 0; i < QTE_DEFS.length; i++) {
    const d = QTE_DEFS[i], r = QTE.res[i]; if (!r || r.result || t < d.t - d.lead || t > d.t + 0.5) continue;
    QTE.kick = Math.max(QTE.kick, (d.id === 'ignite' ? 0.5 : 0.3) + (d.id === 'ignite' ? 2.2 : 1.2) * (1 - clamp((d.t - t) / d.lead, 0, 1)));          // the whole picture trembles harder as the moment nears
    if (d.id === 'ignite' && rand() < 0.5) qteEmber();
    const jit = 1 + Math.round(2 * (1 - clamp((d.t - t) / d.lead, 0, 1))), cx = 372 + Math.round((rand() - 0.5) * jit), cy = 150 + Math.round((rand() - 0.5) * jit), u = clamp((d.t - t) / d.lead, 0, 1), rad = Math.round(16 + u * 84), near = Math.abs(t - d.t) < 0.2, pulse = 0.5 + 0.5 * Math.sin(now / (near ? 45 : 140)), c1 = near ? '#ffd060' : '#8cc4ff';
    { const ph = (now / 900) % 1, th = now / 2500; ctx.lineWidth = 1;                                                      // a tunnel rushing toward the ring: octagon gates that grow as they come at you, and spokes from the edges
      for (let k = 0; k < 6; k++) { const f = (k + ph) / 6, rr = 18 + f * f * 340; ctx.globalAlpha = clamp(0.5 * (1 - f) + 0.1, 0, 0.6); ctx.strokeStyle = near ? '#ffd060' : '#8cc4ff'; ctx.beginPath(); for (let s = 0; s <= 8; s++) { const a = th + s * 0.7854 + k * 0.1; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.75); } ctx.stroke(); }
      for (let s = 0; s < 8; s++) { const a = th + s * 0.7854; ctx.globalAlpha = 0.28; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 30); ctx.lineTo(cx + Math.cos(a) * 360, cy + Math.sin(a) * 270); ctx.stroke(); } ctx.globalAlpha = 1; }
    ctx.globalAlpha = 0.18 + 0.2 * (1 - u); ctx.fillStyle = near ? '#ffd060' : '#4a90e0'; ctx.beginPath(); ctx.arc(cx, cy, 16 + 6 * pulse, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;                      // the glowing target
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283 + now / 900, rr2 = rad + 5; px(Math.round(cx + Math.cos(a) * rr2), Math.round(cy + Math.sin(a) * rr2), c1); }      // a dotted outer halo
    pcircle(cx, cy, 16, near ? '#ffffff' : '#c8dcff'); pcircle(cx, cy, 17, 'rgba(255,255,255,.35)'); pcircle(cx, cy, rad, near ? '#7dffb0' : '#ffffff'); pcircle(cx, cy, rad + 1, near ? '#7dffb0' : c1); pcircle(cx, cy, rad - 1, 'rgba(140,196,255,.5)');
    ptext(near ? 'NOW!' : 'PRESS SPACE', cx, cy - 4, near ? '#ffd060' : '#ffffff', near ? 2 : 1, 'center', true); ptext(d.label, cx, cy - 56 - Math.round(u * 6), c1, 2, 'center', true);
    ptext(['', 'AMMO FOR THE DEBRIS ROUND', ''][1], cx, cy + 64, 'rgba(255,255,255,.55)', 1, 'center', true);
    return;
  }
  qteSparkStep(); 
  if (QTE.msg && now - QTE.msg.t < 1600) { const age = now - QTE.msg.t, a = clamp(1 - age / 1600, 0, 1), sc = age < 160 ? 3 : 2; ctx.globalAlpha = Math.min(1, a * 2); ptext(QTE.msg.text, 372, 126, QTE.msg.col, sc, 'center', true); ctx.globalAlpha = 1; }
}
function drawLaunchFades(now, climbing) {                                                          // the smoothing overlays
  const t = LA.t; let black = 0;
  const since = SESSION.fadeT ? (now - SESSION.fadeT) / 1000 : 9; if (since < 1.3) black = Math.max(black, 1 - laSS(since / 1.3));                // fade in from black when the launch starts
  if (t > LA_T.cut - 0.7 && t < LA_T.cut + 0.9) black = Math.max(black, t < LA_T.cut ? laSS((t - (LA_T.cut - 0.7)) / 0.7) : 1 - laSS((t - LA_T.cut) / 0.9));   // a dip to black as the camera goes from the pad into the cockpit
  TX.fade = Math.min(TX.fade, 1 - clamp(black, 0, 1));
  if (black > 0.01) { ctx.fillStyle = 'rgba(0,0,0,' + black.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  if (climbing) {                                                                                  // through the climb the picture darkens towards the edges, then lets go in the last seconds
    const u = clamp((t - LA_T.cut) / (LA_T.end - LA_T.cut), 0, 1), dark = 0.62 * laSS(u / 0.55) * (1 - laSS((u - 0.88) / 0.12));
    if (dark > 0.01) { const gr = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 300); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,' + dark.toFixed(3) + ')'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }
  }
}
function drawEnterSpace(now) {
  if (state !== 'play') return;                                                                     // the first moment in space: it opens from white, with a short caption
  const since = SESSION.enterT ? (now - SESSION.enterT) / 1000 : 9; if (since > 2.2) return;
  const a = clamp(1 - since / 1.1, 0, 1); if (a > 0.01) { ctx.fillStyle = 'rgba(235,245,255,' + (a * a).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  if (since < 2.0) { ctx.globalAlpha = clamp(Math.min(since / 0.4, (2.0 - since) / 0.5), 0, 1); ptext('ENTERING SPACE', W / 2, 64, '#ffffff', 2, 'center', true); ctx.globalAlpha = 1; }
}
// ---- steering clear of debris on the way up: chunks of broken spacecraft come down the climb at the ship. W A S D (or the arrow keys) slide the ship sideways and up or down; a chunk that reaches you while it is close to the centre is a hit
// (hull damage carried into the debris round, a jolt and a crack); a clean miss is a DODGE. Only the climb has them; ENTER still skips the whole launch.
const AV_ON = false;                                                                                      // stray rocks on the climb are removed from the game
const AV = { obs: [], px: 0, py: 0, nextT: 0, hits: 0, dodged: 0, dmg: 0, flashT: -1e9, seed: 1 };
function avReset() { for (const o of AV.obs) av3Drop(o); AV.obs = []; AV.px = 0; AV.py = 0; AV.nextT = LA_T.cut + 1.6; AV.hits = 0; AV.dodged = 0; AV.dmg = 0; AV.flashT = -1e9; }
function avTick(t, dt) {
  if (t < LA_T.cut) return;
  const sx = ((hold('arrowright') || hold('d')) ? 1 : 0) - ((hold('arrowleft') || hold('a')) ? 1 : 0), sy = ((hold('arrowdown') || hold('s')) ? 1 : 0) - ((hold('arrowup') || hold('w')) ? 1 : 0);
  AV.px = clamp(AV.px + sx * 1.7 * dt, -1, 1); AV.py = clamp(AV.py + sy * 1.7 * dt, -1, 1);
  if (AV_ON && t >= AV.nextT && t < LA_T.end - 3.6) { AV.nextT = t + 1.9 + Math.random() * 0.9; const aim = Math.random() < 0.4; AV.obs.push({ mesh: av3Make(), ox: aim ? AV.px + (Math.random() - 0.5) * 0.5 : (Math.random() - 0.5) * 2, oy: aim ? AV.py + (Math.random() - 0.5) * 0.4 : (Math.random() - 0.5) * 1.4, z: 1, kind: Math.floor(Math.random() * 4), rot: Math.random() * 6.28, sp: (Math.random() - 0.5) * 4, hit: false, v: [0, 1, 2, 3, 4, 5].map(() => 0.6 + Math.random() * 0.6) }); }
  for (const o of AV.obs) {
    o.z -= dt / 2.7; o.rot += o.sp * dt;
    if (!o.hit && !o.done && o.z <= 0.06) { o.done = true; if (Math.hypot(o.ox - AV.px, (o.oy - AV.py) * 1.3) < 0.24) { o.hit = true; const d = 3 + Math.round(Math.random() * 3); AV.hits++; AV.dmg += d; AV.flashT = performance.now(); QTE.kick = Math.max(QTE.kick, 2.0); QTE.flash = Math.max(QTE.flash, 0.6); sfx('frag'); } else AV.dodged++; }
  }
  AV.obs = AV.obs.filter(o => { if (o.z > -0.12) return true; av3Drop(o); return false; });
  av3Place();
}
function drawAv(now, t) {
  if (t < LA_T.cut + 0.5 || t > LA_T.end - 2.5) return;
  const cx = W / 2, cy = H / 2 - 10;
  for (const o of AV.obs.slice().sort((a, b) => b.z - a.z)) {
    const s = clamp(1 - o.z, 0, 1.2), x = cx + (o.ox - AV.px) * s * 190, y = cy + (o.oy - AV.py) * s * 120, r = 2 + s * s * 30; if (s < 0.05) continue;
    const close = Math.hypot(o.ox - AV.px, (o.oy - AV.py) * 1.3) < 0.4 && o.z < 0.5;
    ctx.strokeStyle = 'rgba(200,210,225,' + (0.25 * s).toFixed(2) + ')'; ctx.beginPath(); ctx.moveTo(cx + (x - cx) * 0.55, cy + (y - cy) * 0.55); ctx.lineTo(x, y); ctx.stroke();            // a streak from the vanishing point
    if (close) { ctx.strokeStyle = 'rgba(255,90,70,.8)'; ctx.strokeRect(Math.round(x - r - 4) + .5, Math.round(y - r - 4) + .5, Math.round(r * 2 + 8), Math.round(r * 2 + 8)); }
    if (close) { ctx.strokeStyle = '#ff5a4d'; ctx.strokeRect(Math.round(x - r - 3) + .5, Math.round(y - r - 3) + .5, Math.round(r * 2 + 6), Math.round(r * 2 + 6)); }
  }
  pcircle(cx, cy, 5, 'rgba(125,255,176,.7)'); px(cx, cy, '#7dffb0');                                  // you
  if (AV.obs.length && !TIP.seen.launchmove && AV.obs.some(o => o.z < 0.8)) tipShow('launchmove', { head: 'STRAY DEBRIS!', lines: ['CHUNKS ARE COMING AT YOU.', 'SLIDE PAST THEM.', 'THE JETS HELP A LITTLE.'], keycaps: true, to: [240, 140], keys: ['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'], go: 'PRESS W A S D TO TRY IT', y: 150 });
  if (t < LA_T.cut + 4.5) ptext('DEBRIS AHEAD: MOVE AROUND WITH W A S D', cx, 108, '#ffb347', 1, 'center', true);
  if (now - AV.flashT < 900) { ctx.globalAlpha = 1 - (now - AV.flashT) / 900; ptext('IMPACT', cx, 124, '#ff5a4d', 2, 'center', true); ctx.globalAlpha = 1; }
  ptext('HULL ' + Math.round(laHull()) + '%   DODGED ' + AV.dodged + '   HITS ' + AV.hits, W - 16, H - 12, laHull() < 35 ? '#ff6a5a' : '#c8d4e6', 1, 'right', true);
}
function drawChunk(x, y, r, rot, kind, v) {                                                          // stray rocks: dark, jagged, with red-hot cracks and a warning glow (never a satellite or a piece of tracked junk)
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  const g = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.9); g.addColorStop(0, 'rgba(255,90,30,.45)'); g.addColorStop(1, 'rgba(255,60,20,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.9, 0, 6.283); ctx.fill();
  const n = 7 + (kind % 3); ctx.fillStyle = '#3b2a22'; ctx.beginPath(); for (let k = 0; k < n; k++) { const a = k / n * 6.283, rr = r * (0.7 + 0.55 * v[k % 6]) * (k % 2 ? 0.8 : 1.15); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.85); } ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ff6a24'; ctx.lineWidth = Math.max(1, r * 0.09); for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(Math.cos(k * 2.1) * r * 0.1, Math.sin(k * 2.1) * r * 0.1); ctx.lineTo(Math.cos(k * 2.1 + 0.5) * r * 0.8, Math.sin(k * 2.1 + 0.5) * r * 0.6); ctx.stroke(); }
  ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(r * 0.15, -r * 0.1, Math.max(1, r * 0.12), 0, 6.283); ctx.fill(); ctx.restore();
}

// ---- the stray rocks of the launch are real 3D objects (the same four rock models as in space), coming straight down the view: they grow with perspective, tumble and are lit by the same Sun
function av3Make() {
  try { const k = Math.floor(Math.random() * FR_KINDS.length), m = new THREE.Mesh(cachedMerge('inst|frag|' + FR_KINDS[k][0], FR_KINDS[k][1], false).g, debMat(U, true)); m.frustumCulled = false; m.visible = false; scene.add(m); return m; } catch (e) { return null; }
}
function av3Drop(o) { if (o.mesh) { scene.remove(o.mesh); o.mesh = null; } }
const _a3F = new V3(), _a3R = new V3(), _a3U = new V3();
function av3Place() {
  if (!AV.obs.length) return; _a3F.set(0, 0, -1).applyQuaternion(ship.q); _a3R.set(1, 0, 0).applyQuaternion(ship.q); _a3U.set(0, 1, 0).applyQuaternion(ship.q);
  for (const o of AV.obs) { if (!o.mesh) continue; const d = 14 + Math.max(0, o.z) * 250; o.mesh.position.copy(ship.pos).addScaledVector(_a3F, d).addScaledVector(_a3R, (o.ox - AV.px) * d * 0.55).addScaledVector(_a3U, (o.oy - AV.py) * d * 0.33); o.mesh.rotation.set(o.rot * 1.3, o.rot, o.rot * 0.7); o.mesh.scale.setScalar(3.4 + 1.5 * o.v[0]); o.mesh.visible = !o.done || o.z > -0.05; }
}

// sparks on the screen: embers rising from the bottom while the engine is about to light, and a burst of sparks from the ring when you press (gold and white for PERFECT, green for GOOD, a few dull red embers for a miss)
function qteEmber() { QTE.sp.push({ x: 40 + Math.random() * 400, y: H + 2, vx: (Math.random() - 0.5) * 20, vy: -(60 + Math.random() * 90), life: 0.7 + Math.random() * 0.5, col: Math.random() < 0.5 ? '#ffb347' : '#ff7a3a' }); if (QTE.sp.length > 260) QTE.sp.shift(); }
function qteSparks(res, id) {
  const big = id === 'ignite' && res !== 'MISS', n = res === 'PERFECT' ? (big ? 320 : 150) : res === 'GOOD' ? (big ? 200 : 90) : 24, cols = res === 'PERFECT' ? ['#ffffff', '#ffd060', '#ffb347', '#ff7a3a'] : res === 'GOOD' ? ['#7dffb0', '#c8ffe0', '#ffffff', '#7fdcff'] : ['#ff6a4d', '#a8301f', '#ffb347'];
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, sp = 14 + Math.random() * (res === 'MISS' ? 30 : 90), up = (Math.random() - 0.3) * sp; QTE.p3.push({ x: 0, y: 0, z: 40 + Math.random() * 30, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + up * 0.2, vz: -(20 + Math.random() * (res === 'MISS' ? 30 : 140)), life: 0.7 + Math.random() * 0.9, col: cols[i % cols.length], px: 372, py: 150 }); }
  if (QTE.p3.length > 700) QTE.p3.splice(0, QTE.p3.length - 700);
  if (res !== 'MISS') { QTE.shock = { t: performance.now(), big }; if (typeof LA !== 'undefined') LA.fovKick = big ? 10 : 5; }
  if (big) { for (let i = 0; i < 70; i++) qteEmber(); QTE.flash = 1; QTE.kick = Math.max(QTE.kick, 6); }
}
function qteSparkStep() {
  const dt = 1 / 60, F = 230;
  for (let i = QTE.p3.length - 1; i >= 0; i--) { const s = QTE.p3[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.life <= 0 || s.z < 6) { QTE.p3.splice(i, 1); continue; }
    const sx = 372 + s.x * F / s.z, sy = 150 + s.y * F / s.z, sz = clamp(F * 0.5 / s.z, 1, 5); ctx.globalAlpha = clamp(s.life * 2, 0, 1); pline(s.px, s.py, sx, sy, s.col); ctx.fillStyle = s.col; ctx.fillRect(Math.round(sx - sz / 2), Math.round(sy - sz / 2), Math.round(sz), Math.round(sz)); s.px = sx; s.py = sy; }
  ctx.globalAlpha = 1;
  if (QTE.shock) { const age = (performance.now() - QTE.shock.t) / 900; if (age > 1) QTE.shock = null; else for (let k = 0; k < (QTE.shock.big ? 4 : 2); k++) { const r = Math.round((age * 1.4 - k * 0.12) * (QTE.shock.big ? 420 : 240)); if (r > 2) { ctx.globalAlpha = clamp(1 - age, 0, 1); pcircle(372, 150, r, k % 2 ? '#ffd060' : '#ffffff'); pcircle(372, 150, r + 1, 'rgba(255,200,120,.6)'); } } ctx.globalAlpha = 1; }
  const dt0 = 1 / 60; for (let i = QTE.sp.length - 1; i >= 0; i--) { const s = QTE.sp[i]; s.life -= dt; if (s.life <= 0) { QTE.sp.splice(i, 1); continue; } s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 150 * dt; ctx.globalAlpha = clamp(s.life * 2, 0, 1); pline(s.x, s.y, s.x - s.vx * 0.04, s.y - s.vy * 0.04, s.col); }
  ctx.globalAlpha = 1;
}
