// ============================================================ input, style switch, main loop
const stageXY = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
const TIPS = { fire: 'Index finger: hold to fire (Space)', go: 'Hold to boost (Shift)', hatL: 'Thumb switch: pin previous hazard', hatR: 'Thumb switch: pin next hazard (Tab)', grip: 'Drag to steer', '': '' };
const advance = () => { if (SESSION.on && (state === 'win' || state === 'dead') && result && result.study) { if (SESSION.vsT && performance.now() - SESSION.vsT < 7400) return true;      // the you-versus-AI banner stays up long enough to read; a stray key press cannot skip it
 hideReport(); if (state === 'win') startSessionBoss(); else showFinale('dead'); return true; } if (state === 'brief' || state === 'win' || state === 'dead') { STUDY.on = false; startGame(); showCard('LEVEL 1', 'DEBRIS CLOUD', 'FIND THEM. SHOOT THEM DOWN. X SWITCHES WEAPON', 3600); return true; } return false; };
const release = () => { hg.drag = null; GV.drag = null; firing = false; boost = false; drag = null; };
cv.addEventListener('pointermove', e => {
  if (mouse.locked) return;
  if (state === 'bay') { if (hg.drag) { hg.yaw = hg.drag.yaw + (e.clientX - hg.drag.x) * 0.01; hg.pit = clamp(hg.drag.pit + (e.clientY - hg.drag.y) * 0.01, -1.2, 1.2); } return; }
  if (state === 'launch') return;
  if (state === 'ground') { if (GV.drag) { const k = 0.22 * GV.fov / 72; GV.az = ((GV.drag.az - (e.clientX - GV.drag.x) * k) % 360 + 360) % 360; GV.el = clamp(GV.drag.el + (e.clientY - GV.drag.y) * k, -8, 89.5); } return; }   // drag the sky
  if (drag) { const r = cv.getBoundingClientRect(); drag.x = clamp((e.clientX - drag.x0) / (r.width * 0.09), -1, 1); drag.y = clamp(-(e.clientY - drag.y0) / (r.width * 0.09), -1, 1); return; }
  const p = stageXY(e); K.hover = pilotHit(p.x, p.y); cv.style.cursor = K.hover === 'grip' ? 'grab' : K.hover ? 'pointer' : (p.x > 368 && p.y < 72) ? 'pointer' : 'default'; cv.title = TIPS[K.hover] || '';
});
cv.addEventListener('pointerleave', () => { if (!drag) K.hover = ''; });
cv.addEventListener('pointerdown', e => {
  if (mouse.locked) return;
  const p = stageXY(e);
  if (state === 'bay') { if (p.y < 22) TAB_X.forEach((x, i) => { if (p.x >= x && p.x < x + TAB_W) bayTab(i); }); else { hg.drag = { x: e.clientX, y: e.clientY, yaw: hg.yaw, pit: hg.pit }; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* capture not available */ } } return; }
  if (state === 'launch') return;
  if (state === 'ground') { const lw = twidth('LAUNCH FROM HERE  (L)', 1) + 12; if (p.x > W - lw - 4 && p.y > H - 38 && p.y < H - 24) { launchStart(); return; } if (p.y < 18 && p.x < 150) groundCity(p.x < 75 ? -1 : 1); else { GV.drag = { x: e.clientX, y: e.clientY, az: GV.az, el: GV.el }; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* capture not available */ } } return; }
  if (p.x > 368 && p.y < 72) { showBrief(); return; }
  if (advance()) { e.preventDefault(); return; }
  const h = pilotHit(p.x, p.y); if (!h) return;
  e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* capture not available */ }
  if (h === 'fire') firing = true; else if (h === 'go') { boost = true; K.goT = performance.now(); }
  else if (h === 'hatL') cyclePinned(-1); else if (h === 'hatR') cyclePinned(1);
  else { drag = { x0: e.clientX, y0: e.clientY, x: 0, y: 0 };  cv.style.cursor = 'grabbing'; }
});
cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
cv.addEventListener('wheel', e => { if (state !== 'ground') return; e.preventDefault(); GV.fov = clamp(GV.fov + e.deltaY * 0.04, 25, 100); }, { passive: false });   // zoom in the ground view
window.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;                 // typing in the site bar must not fly the ship
  const k = e.key.toLowerCase();
  if (PAUSE.tip) { tipKey(k); e.preventDefault(); return; }
  if (k === 'p' && (state === 'play' || state === 'launch' || PAUSE.on)) { setPause(!PAUSE.on); e.preventDefault(); return; }
  if (PAUSE.on) return;
  if (FIN.on) { if (k === 'enter' || k === ' ') location.reload(); e.preventDefault(); return; }               // the finale is up: Enter plays again
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k) || (k === 'tab' && state === 'play')) e.preventDefault();
  if (state === 'ground') { groundKey(k); keys[k] = true; return; }
  if (state === 'launch') { if (k === 'escape') launchAbort(); else if (k === 'enter') launchSkip(); else if (k === ' ') qteHit(); else if (k === 'c' && LA.phase === 'climb') setPov((povMode + 1) % POVS.length); else if (k === 'm') { sndStart(); sndMute(); } else if (k === 'r') radioToggle(); keys[k] = true; return; }
  if (state === 'play' && STUDY.on && studyKey(k)) return;                                       // O: use your one hint
  if (state === 'play' && STUDY.on && k === 'enter') { studyEnd('win'); return; }               // call it: end the study round
  if (k === 'enter' || (k === ' ' && state !== 'play')) advance();
  if (k === 'tab' && state === 'play') cyclePinned(e.shiftKey ? -1 : 1);
  if (k === 'b') showBrief();
  if (state === 'brief' && k === 'v') { bayEnter(); return; }
  if (state === 'brief' && k === 'g') { groundEnter(); return; }
  if (state === 'brief' && k === 's') { enterStudy(); return; }
  if ((state === 'win' || state === 'dead') && k === 's' && result && result.study) { enterStudy(); return; }
  if (state === 'bay') { if (k >= '1' && k <= '4') bayTab(+k - 1); if (k === 'enter' || k === 'escape') bayExit(); keys[k] = true; return; }
  if (k === 'r') radioToggle();
  if (k === 'n') labelsOn = !labelsOn;
  if (k === 'f' && state === 'play') doParry();
  if (k === 'l' && state === 'play') { lampMode = (lampMode + 1) % 3; say('HEADLAMP ' + ['AUTO: on in the dark', 'ON', 'OFF'][lampMode], 1400); }
  if (k === 'z' && state === 'play') { assist = !assist; say('STABILISER ' + (assist ? 'ON: the horizon levels itself' : 'OFF: full manual roll'), 1600); }
  if (k === 'm') { sndStart(); say('SOUND ' + (sndMute() ? 'OFF' : 'ON') + '  (M)', 1200); }
  if (k === 'c' && state !== 'bay') setPov((povMode + 1) % POVS.length);
  if (k === 'h' && state !== 'bay') holoMode = 1 - holoMode;
  // (X used to switch to the Lance: there is only the pulse now)
  keys[k] = true;
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; release(); });

function setStyle() { style = 'retro'; U.uSteps.value = 3; fit(); }   // retro is the only style (hi-res and smooth removed 2026-11-27)
$('bFull').onclick = () => { const el = $('shell'); try { if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); } catch (err) { /* fullscreen unavailable */ } };

$('bStudy').onclick = () => { if (state === 'brief' || ((state === 'win' || state === 'dead') && result && result.study)) enterStudy(); $('bStudy').blur(); };
$('bGround').onclick = () => { if (state === 'ground') groundExit(); else if (state === 'brief') groundEnter(); $('bGround').blur(); };   // the Ground view button (also G on the briefing)
// the Boss fight button: restart, clear the debris, and begin the fight at once
$('bBoss').onclick = () => {
  if (hg && state === 'bay') { stage.classList.remove('lab'); }
  startGame(); for (const p of P) { p.alive = false; scene.remove(p.mesh); } P = []; ALIVE = []; spawnBoss(); state = 'play'; showCard('LEVEL 2', 'THE KESSLER RELIQUARY', 'IT HAS BEEN WAITING', 4200); $('bBoss').blur();
};
let last = performance.now(), hudT = 0;
let frameErrs = 0;
// P pauses and resumes (while flying or launching): the game freezes, the audio is suspended, and a PAUSED caption is drawn over the last picture.
const PAUSE = { on: false, drawn: false };
// (a tip window freezes the game but the sound keeps playing)
function setPause(on) { PAUSE.on = on; PAUSE.drawn = false; if (SND.ctx && !(on && PAUSE.tip)) { try { const r = on ? SND.ctx.suspend() : SND.ctx.resume(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* ignore */ } } if (!on) last = performance.now(); }
function frame(now) {
  if (PAUSE.on) { if (!PAUSE.drawn) { PAUSE.drawn = true; if (PAUSE.tip) tipDraw(); else { ctx.fillStyle = 'rgba(0,6,14,.6)'; ctx.fillRect(0, 0, W, H); ptext('PAUSED', 240, 118, '#ffffff', 4, 'center', true); ptext('PRESS P TO RESUME', 240, 154, '#8cc4ff', 1, 'center', true); } } requestAnimationFrame(frame); return; }                                                  // one bad frame must never freeze the game: log it, keep the loop alive, and drop back to the briefing if it keeps failing
  let lab = false; TX.fade = 1; txClear();
  try { lab = frameInner(now); if (tcv.dataset.f !== String(TX.fade)) { tcv.dataset.f = String(TX.fade); tcv.style.opacity = TX.fade; } frameErrs = Math.max(0, frameErrs - 0.02); }
  catch (err) { console.error('frame error', err); if (++frameErrs > 5) { frameErrs = 0; firing = false; boost = false; if (state === 'play') state = 'brief'; try { stage.style.transform = ''; renderer.setRenderTarget(null); renderer.autoClear = true; } catch (e2) { /* ignore */ } } }
  if (!lab) requestAnimationFrame(frame);
}
function frameInner(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  if (state === 'bay') { bayFrame(now); return false; }
  K.tilt += (st.x * 0.3 - K.tilt) * Math.min(1, dt * 14); K.pitch += (st.y - K.pitch) * Math.min(1, dt * 14);
  const gnd = state === 'ground', lau = state === 'launch', padv = gnd || (lau && LA.phase === 'pad');   // padv: the views that stand on the ground (no cockpit)
  if (lau) launchStep(dt, now);                                          // the launch runs its own clock (frozen on the pad, then easing up to game speed)
  else update(gnd ? dt * GV_SPEED[GV.speedI][1] : dt, now);              // the ground view can run the clock at game speed, real time, or paused
  { shakeAmp *= Math.exp(-dt * 5); const ampC = charge > 0.05 && state === 'play' ? 0.5 + 2.6 * Math.min(1, charge / 0.7) : 0, amp = RM ? 0 : Math.max(shakeAmp, ampC, ship.shake * 0.55, (boost || hold('shift')) && state === 'play' ? 0.3 : 0); stage.style.transform = amp > 0.12 ? 'translate(' + ((rand() - 0.5) * 2 * amp).toFixed(1) + 'px,' + ((rand() - 0.5) * 2 * amp).toFixed(1) + 'px)' : ''; }   // the whole cockpit trembles
  if (isRetro()) {
    camera.layers.set(LAYER_SKY); renderer.setRenderTarget(null); renderer.setClearColor(CLEAR, 1); renderer.render(scene, camera);   // smooth sky
    camera.layers.set(0); renderer.setRenderTarget(rt); renderer.setClearColor(CLEAR, 0); renderer.render(scene, camera);           // chunky Earth, debris, satellites
    if (povMode === 0 && !padv) ck3Render();                                                                                  // the 3D cockpit, drawn over the world in the same target
    renderer.setClearColor(CLEAR, 1); if (povMode === 0 && !padv) renderHolo(dt);   // the ship-status hologram (the cockpit's other screens are gone)
    renderer.setRenderTarget(null); renderer.autoClear = false; renderer.render(postScene, postCam); renderer.autoClear = true;
  } else { camera.layers.enableAll(); renderer.render(scene, camera); if (povMode === 0 && !padv) { ck3Render(); renderHolo(dt); } }
  if (padv) { if (gnd) drawGround(now); else drawLaunchPad(now); }
  else { if (povMode === 0) drawFirstPerson(now); else drawChaseHud(now); drawOverlay(); if (lau) drawLaunchClimb(now); }   // the same slim HUD in the first-person and the chase view
  if ((hudT += dt) > 0.15) { hudT = 0; $('hLeft').textContent = alive().length; $('hShot').textContent = shotN + '/' + total; $('hHull').textContent = Math.round(ship.hull) + '%'; $('hCoins').textContent = coinsBank + (state === 'play' ? coinsRun : 0); }
  if (labParams().name) { startLab(labParams()); return true; }
  return false;
}

// ---- start: the briefing is up, the field is already in orbit behind it
buildCockpit(); fit(); setStyle('retro');
{ const m = /t=(\d+)/.exec(location.hash); if (m) updateEnv(+m[1]); }   // #t=seconds: jump the orbit clock (testing)
startGame();
if (/moon/.test(location.hash)) { updateEnv(0); const mb = bodyBy('Moon'); ship.q.setFromUnitVectors(new V3(0, 0, -1), mb.dirW.clone().normalize()); }   // #moon: face the Moon (testing)
if (/gc/.test(location.hash)) { updateEnv(0); ship.q.setFromUnitVectors(new V3(0, 0, -1), new V3(-0.0549, -0.8677, -0.4941).applyQuaternion(envQ).normalize()); }   // #gc: face the galactic centre (testing)
if (/gp/.test(location.hash)) { updateEnv(0); ship.q.setFromUnitVectors(new V3(0, 0, -1), new V3(0.4941, 0.7470, 0.4448).applyQuaternion(envQ).normalize()); }   // #gp: face the galactic plane (testing)
if (/nadir/.test(location.hash)) ship.q.setFromUnitVectors(new V3(0, 0, -1), ship.pos.clone().negate().normalize());   // #nadir: look straight down (testing)
if (/chase/.test(location.hash)) setPov(1);   // #chase / #sideview: start in that view (testing)
if (/fastship/.test(location.hash)) ship.vel.set(0, 0, -60).applyQuaternion(ship.q);   // #fastship: start at speed (testing)
if (/#.*dark/.test(location.hash)) { U.uDark.value = darkTarget = 0.85; }   // #dark: start in the eclipse (testing)
if (/slowbolts/.test(location.hash)) BOLT_SPEED = 120;   // #slowbolts: slow the bolts so a screenshot can catch them (testing)
if (/lance/.test(location.hash)) weapon = 'lance';   // #lance: start with the lance (testing)
if (/fire/.test(location.hash)) firing = true;   // #fire: hold the trigger (testing)
if (/boss/.test(location.hash)) { for (const p of P) { p.alive = false; scene.remove(p.mesh); } P = []; ALIVE = []; spawnBoss(); if (/bosstest/.test(location.hash)) { B.state = 'fight'; B.t = 6; B.atkT = 0.2; const ph = /ph(\d)/.exec(location.hash); if (ph && +ph[1] >= 2) { for (const b of B.beads) { b.alive = false; b.grp.visible = false; } B.beadsLeft = 0; B.phase = +ph[1]; if (+ph[1] === 3) B.heartHp = 15; } } }   // #boss: skip straight to the boss; #bosstest[ph2|ph3]: skip its intro too (testing): skip straight to the boss (testing)
{ const sm = /sim(\d+)/.exec(location.hash); if (sm && state === 'play') for (let i = 0; i < +sm[1] * 20; i++) update(0.05, performance.now()); }   // #simN: fast-forward N seconds (testing)
if (/holotest/.test(location.hash)) { ship.heat = 0.8; holoHit(ship.pos.clone().add(new V3(-5, 0, 0).applyQuaternion(ship.q)), 40); holoHit(ship.pos.clone().add(new V3(0, 0, 6).applyQuaternion(ship.q)), 30); ship.hull = 62; if (/cut/.test(location.hash)) holoMode = 1; }   // #holotest[&cut]: heat + damage on the hologram (testing)
if (/holobig/.test(location.hash)) { HOLO.x = 90; HOLO.y = 70; HOLO.w = 300; HOLO.h = 170; }   // #holobig: show the hologram large (testing)
if (/weapontest/.test(location.hash) && B) {   // #weapontest: aim at the heart, fire pulse then lance, log the damage (testing)
  for (const b of B.beads) { b.alive = false; b.grp.visible = false; } B.beadsLeft = 0; B.state = 'fight'; B.atkT = 99; bossHittables();
  ship.q.setFromUnitVectors(new V3(0, 0, -1), hHeart.pos.clone().sub(ship.pos).normalize()); const h0 = B.heartHp, adv = s => { for (let i = 0; i < s * 20; i++) update(0.05, performance.now()); }; fire(false); adv(1); const h1 = B.heartHp; cool = 0; ship.heat = 0; fire(true); const hz = ship.heat; adv(1); console.log('WEAPONTEST', JSON.stringify({ start: h0, afterPulse: h1, afterLance: B.heartHp, beamLance, heat: hz }));
}
if (/heartview/.test(location.hash) && B) {   // #play&boss&bosstest&heartview: break the beads, face the heart, let it appear, then hit it twice (testing: to look at the heart and the blood)
  for (const b of B.beads) { b.alive = false; b.grp.visible = false; } B.beadsLeft = 0; B.state = 'fight'; B.atkT = 99; bossHittables();
  const adv = sec => { for (let i = 0; i < sec * 20; i++) update(0.05, performance.now()); }; adv(3); bossHittables(); ship.pos.copy(hHeart.pos).addScaledVector(ship.pos.clone().sub(hHeart.pos).normalize(), 190); ship.q.setFromUnitVectors(new V3(0, 0, -1), hHeart.pos.clone().sub(ship.pos).normalize()); adv(0.2); hitHeart(2); hitHeart(2); adv(0.15); if (/deathtest/.test(location.hash)) { adv(0.5); bossDie(); adv(/late/.test(location.hash) ? 3.4 : 2.7); }
}
if (/bosscheck/.test(location.hash) && B) {   // #play&boss&bosstest&bosscheck: (1) put the ship inside the boss and see it eased out, (2) press parry with nothing to parry, (3) fire 40 pulses at the exposed heart and count how many land (written into the status line; testing)
  const adv = sec => { for (let i = 0; i < sec * 20; i++) update(0.05, performance.now()); }, out = {};
  for (const b of B.beads) { b.alive = false; b.grp.visible = false; } B.beadsLeft = 0; B.state = 'fight'; B.atkT = 99; bossHittables(); adv(1);
  ship.pos.copy(hBody.pos).addScaledVector(bNull.set(0, 1, 0).applyQuaternion(ship.q), 10); const minD = hBody.radius * 1.4 + 30, d0 = ship.pos.distanceTo(hBody.pos); adv(2.5); bossHittables(); out.keepAway = { minD: Math.round(minD), before: Math.round(d0), after: Math.round(ship.pos.distanceTo(hBody.pos)) };
  parry.cd = 0; ship.heat = 0; doParry(); adv(0.6); out.whiff = { cooldown: +parry.cd.toFixed(1), heat: +ship.heat.toFixed(2), text: parry.text };
  bossHittables(); const hp0 = B.heartHp; let landed = 0, shots = 0; B.atkT = 99;
  for (let k = 0; k < 40; k++) { bossHittables(); ship.q.setFromUnitVectors(new V3(0, 0, -1), hHeart.pos.clone().sub(ship.pos).normalize()); cool = 0; ship.heat = 0; fire(false); shots++; adv(0.22); }
  out.dodge = { shots, heartHpLost: hp0 - B.heartHp, note: 'each landed pulse does 2' }; $('status').textContent = 'BOSSCHECK ' + JSON.stringify(out);
}
if (/clickboss/.test(location.hash)) { $('bBoss').click(); for (let i = 0; i < 40; i++) update(0.05, performance.now()); console.log('CLICKBOSS', JSON.stringify({ state, boss: !!B, phase: B && B.phase, debris: ALIVE.length })); }   // #clickboss: press the Boss fight button (testing)
if (/fovtest/.test(location.hash)) {   // #fovtest: boost, then brake, and log the field of view (testing)
  const out = { rest: Math.round(camera.fov * 10) / 10 }; let mx = 0, mn = 99; keys['shift'] = true; keys['w'] = true;
  for (let i = 0; i < 60; i++) { update(0.05, performance.now()); mx = Math.max(mx, camera.fov); } out.boostMax = Math.round(mx * 10) / 10; keys['shift'] = keys['w'] = false; keys['s'] = true;
  for (let i = 0; i < 60; i++) { update(0.05, performance.now()); mn = Math.min(mn, camera.fov); } keys['s'] = false; out.brakeMin = Math.round(mn * 10) / 10;
  console.log('FOVTEST', JSON.stringify(out));
}
if (/assisttest/.test(location.hash)) {   // #assisttest: boost while yawing and log how far the velocity strays from the nose (testing)
  const adv = s => { for (let i = 0; i < s * 20; i++) update(0.05, performance.now()); }, off = () => { const v = ship.vel.clone(); return v.length() < 1 ? 0 : Math.round(Math.acos(clamp(v.normalize().dot(new V3(0, 0, -1).applyQuaternion(ship.q)), -1, 1)) / D2R); }, out = {};
  keys['shift'] = true; keys['w'] = true; adv(3); out.straight = off(); keys['arrowright'] = true; adv(1.5); out.turning = off(); keys['arrowright'] = false; adv(1); out.after = off(); out.speed = Math.round(ship.vel.length());
  assist = false; ship.vel.set(0, 0, 0); keys['arrowright'] = false; adv(1); keys['arrowright'] = true; adv(1.5); out.noAssistTurning = off(); keys['arrowright'] = false; adv(1); out.noAssistAfter = off(); keys['shift'] = keys['w'] = false;
  console.log('ASSISTTEST', JSON.stringify(out));
}
if (/chasetest/.test(location.hash) && B) {   // #chasetest: push the boss into the Earth, then run away; log the altitude and the distance (testing)
  B.state = 'fight'; B.atkT = 99; const adv = s => { for (let i = 0; i < s * 20; i++) update(0.05, performance.now()); }, out = {};
  B.off.addScaledVector(B.pos.clone().normalize(), -900); adv(2); out.minR = Math.round(B.pos.length()); out.floor = Math.round(R + 100);
  B.off.set(0, 0, 0); B.offVel.set(0, 0, 0); adv(0.1); const up = B.pos.clone().normalize(), side = new V3().crossVectors(up, N0).normalize(); ship.pos.copy(B.pos).addScaledVector(side, 420).setLength(B.pos.length()); ship.vel.set(0, 0, 0);
  const d0 = B.pos.distanceTo(ship.pos); adv(3); const d1 = B.pos.distanceTo(ship.pos); adv(5); out.dist = [Math.round(d0), Math.round(d1), Math.round(B.pos.distanceTo(ship.pos))]; out.band = BAND[B.phase];
  console.log('CHASETEST', JSON.stringify(out));
}
if (/attacktest/.test(location.hash) && B) {   // #attacktest: stand still and let the boss's beam and lunge run; log the damage (testing)
  for (const b of B.beads) { b.alive = false; b.grp.visible = false; } B.beadsLeft = 0; B.phase = 3; B.state = 'fight'; B.atkT = 99; const adv = s => { for (let i = 0; i < s * 20; i++) update(0.05, performance.now()); };
  const out = {}; ship.hull = 100; bossAttack('beam'); adv(4); out.beamHull = ship.hull;  ship.hull = 100; B.beam = null; B.beamCd = 0; B.off.set(0, 0, 0); bossAttack('lunge'); adv(2); out.lungeHull = ship.hull; ship.hull = 100; B.timers.length = 0; bossAttack('stream'); adv(3); out.projectiles = BP.length; out.streamHull = ship.hull; out.wispSpeed = (() => { bossAttack('wisps'); adv(0.5); const w = BP.find(p => p.kind === 'wisp'); return w ? Math.round(w.vel.length()) : -1; })();
  console.log('ATTACKTEST', JSON.stringify(out));
}
if (/parrytest/.test(location.hash) && B) {   // #parrytest: throw wreckage at the ship, parry it, log what it did to the boss (testing)
  for (const b of B.beads) { b.alive = false; b.grp.visible = false; } B.beadsLeft = 0; B.state = 'fight'; B.atkT = 99; bossHittables();
  const from = hHeart.pos.clone(), aim = ship.pos.clone().sub(from).normalize(); const pr = shootProj('hurl', from, aim, 26); pr.pos.copy(ship.pos).addScaledVector(new V3(0, 0, -1).applyQuaternion(ship.q), 70); pr.vel.copy(aim).setLength(26);
  const h0 = B.heartHp; doParry(); for (let i = 0; i < 60; i++) update(0.05, performance.now()); console.log('PARRYTEST', JSON.stringify({ heart0: h0, heart1: B ? B.heartHp : 'dead', returned: pr.returned, text: parry.text, hull: ship.hull }));
}
if (/selftest/.test(location.hash) && B) {   // #selftest: drive the boss through every phase and log the result (testing)
  const log = []; const step = (s) => { for (let i = 0; i < s * 20; i++) update(0.05, performance.now()); };
  hHeart.hit && 0; step(1); bossHittables(); const beads = B.beads.slice(); beads.forEach(b => { hitBead(b, 4); }); log.push(['afterBeads', B.phase, B.beadsLeft]);
  hitHeart(18); log.push(['heart18', B.phase, B.heartHp]); hitHeart(18); log.push(['heartDead', B.state]); step(5); log.push(['end', state, !!B, bossDone, Math.round(coinsRun)]);
  console.log('SELFTEST', JSON.stringify(log));
}
if (!/play/.test(location.hash)) { state = 'brief'; $('status').textContent = ''; } else if (!/boss/.test(location.hash)) showCard('LEVEL 1', 'DEBRIS CLOUD', 'FIND THEM. SHOOT THEM DOWN. X SWITCHES WEAPON', 3600);
if (/bay/.test(location.hash)) { state = 'brief'; bayEnter(); const tb = /tab(\d)/.exec(location.hash); if (tb) bayTab(+tb[1]); }   // #bay[&tabN]: open the ship bay
if (/launch=/.test(location.hash)) {   // #launch=CITY[&sec=seconds][&hold]: start the launch from that city and run it forward to `sec` seconds; &hold freezes it there so a screenshot is exact (testing)
  groundFromHash(); launchStart(); const sm = /[&#]sec=([\d.]+)/.exec(location.hash), target = sm ? +sm[1] : 0; for (let i = 0; i < target * 30 && state === 'launch'; i++) launchStep(1 / 30, performance.now()); LA.hold = /hold/.test(location.hash);
} else if (/ground/.test(location.hash)) groundFromHash();   // #ground=CITY[&az=deg][&el=deg][&fov=deg][&speed=0|1|2]: open the ground view (testing)
else if (SESSION.on) groundFromHash();   // a plain page load starts the session on the ground
if (/fragtest/.test(location.hash) && state === 'play') {   // #session&launch=CITY&sec=100&fragtest: sit still for 60 s of game time and report the untracked-fragment hits (written into the status line; testing)
  const h0 = ship.hull; for (let i = 0; i < 1200 && state === 'play'; i++) update(0.05, performance.now()); $('status').textContent = 'FRAGTEST ' + JSON.stringify({ hits: FR.hits, hull0: Math.round(h0), hull: Math.round(ship.hull), state, studyT: Math.round(STUDY.t) });
}
if (/soundtest/.test(location.hash)) {   // #soundtest: start the audio engine, wait for the embedded recordings to decode, play every game sound once and report buffer lengths and any errors (written into the status line; testing; needs --autoplay-policy=no-user-gesture-required in headless Chrome)
  sndStart(); const t0 = Date.now();
  if (!SND.ctx) $('status').textContent = 'SOUNDTEST no audio engine';
  else SND.ctx.resume().then(() => { const w = setInterval(() => { if (Object.keys(SND.buf).length < Object.keys(AUDIO_PKG.mp3).length && Date.now() - t0 < 40000) return; clearInterval(w);
    const errs = [], secs = {}; for (const k of Object.keys(SND.buf)) secs[k] = +SND.buf[k].duration.toFixed(1);
    for (const k of Object.keys(SAMPLES)) { try { for (const [bn, o] of SAMPLES[k]()) { if (!SND.buf[bn]) errs.push(k + ': missing ' + bn); else play(bn, o); } } catch (e) { errs.push(k + ': ' + e.message); } }
    $('status').textContent = 'SOUNDTEST ' + JSON.stringify({ ctx: SND.ctx.state, ready: SND.ready, buffers: Object.keys(SND.buf).length, secs, events: Object.keys(SAMPLES).length, errors: errs }); }, 200); });
}
if (/soundflow/.test(location.hash)) {   // #session&launch=CITY&soundflow: start the audio engine and write what is playing into the status line once a second (testing; needs --autoplay-policy=no-user-gesture-required in headless Chrome)
  sndStart(); setInterval(() => { $('status').textContent = 'SOUNDFLOW ' + JSON.stringify({ state, ready: SND.ready, launchT: LA.on ? +LA.t.toFixed(1) : null, launchAudio: !!SND.launch, roar: !!(SND.launch && SND.launch.roar), music: !!SND.music, musicGain: SND.musicBus ? +SND.musicBus.gain.value.toFixed(2) : null, musicHz: SND.musicFilter ? Math.round(SND.musicFilter.frequency.value) : null, boss: !!SND.bossMusic, bossGain: SND.bossBus ? +SND.bossBus.gain.value.toFixed(2) : null }); }, 500);
}
if (/streettime/.test(location.hash)) {   // #ground=CITY&la=..&lo=..&streettime: report how long the street scene took (written into the status line; testing)
  const t0 = performance.now(), w = setInterval(() => { if (ST.status === 'ready' || ST.status === 'generic' || performance.now() - t0 > 30000) { clearInterval(w); $('status').textContent = 'STREETTIME ' + JSON.stringify({ status: ST.status, from: ST.from || null, buildings: ST.nB, roads: ST.nR, buildMs: ST.buildMs, totalMs: Math.round(performance.now() - t0) }); } }, 50);
}
if (/finaletest/.test(location.hash)) {   // #session&finaletest&right=N[&bosswin|&bossloss|&noboss]: show the finale for a made-up session (testing)
  const r = +((/right=(\d+)/.exec(location.hash) || [0, 7])[1]), h = location.hash; SESSION.perf = { you: r, model: 8, studyStars: r >= 8 ? 3 : r >= 5 ? 2 : 1, wasted: 2, missed: 10 - r, got: Math.min(5, r), S: 5, burned: 3, ammo0: 26, ammoUsed: 14, wastedAmmo: 2, missAmmo: 3, fragHits: 2, fragDmg: 18 };   // (made-up numbers, for looking at the layout only)
  if (!/noboss/.test(h)) { SESSION.stage = 'boss'; BOSS_D = bossDifficulty(r); } ship.hull = 64; showFinale(/bosswin/.test(h) ? 'win' : 'dead');
}
if (/bossscale/.test(location.hash)) {   // #session&bossscale&right=N: start the boss as the session would after a round with N right, and report its strength (written into the status line; testing)
  const r = +((/right=(\d+)/.exec(location.hash) || [0, 7])[1]); SESSION.perf = { you: r, model: 8, studyStars: 2, wasted: 0, missed: 0 }; startSessionBoss();
  $('status').textContent = 'BOSSSCALE ' + JSON.stringify({ right: r, D: +BOSS_D.toFixed(2), heartMax: B.heartMax, state });
}
if (/streetdemo/.test(location.hash) && (state === 'ground' || state === 'launch')) {   // #ground=CITY&streetdemo (or with #launch=): draw a sample neighbourhood in OpenStreetMap's own format instead of downloading one (testing; the screen says "SAMPLE")
  const s = gSite(); clearTimeout(ST.timer); streetClear(); ST.key = s[2].toFixed(4) + ',' + s[3].toFixed(4); ST.src = 'demo'; streetBuild(streetDemoElements(s[2], s[3]), s, ST.key);
}
if (/[&#]sci=(\d)/.test(location.hash)) { SCI.page = +RegExp.$1; SCI.auto = false; }   // #play&chase&sci=N: show science page N and stop it turning (testing)
if (/studyplay/.test(location.hash)) { STUDY.rows = makeRound(); startStudy(); if (/scan/.test(location.hash)) { const q = STUDY.pieces[0]; STUDY.forceAim = q; q.scanned = true; q.hint = /oracle|hint/.test(location.hash); STUDY.cleared = 2; STUDY.rival.score = 1; STUDY.combo = 2; toast('NICE! CLEARED  COMBO x2', '#7dffb0'); } }   // #studyplay: start a live triage round (testing)
if (/studydone/.test(location.hash)) {   // #studydone[&sloppy][&slow]: start a round, shoot what really stays (a sloppy run also wastes shots on two that fall and misses one), and show the result (testing)
  const sl = /sloppy/.test(location.hash); STUDY.rows = makeRound(); startStudy(); let miss = false, waste = 0;
  for (const p of STUDY.pieces) { const go = !p.truthFell ? !(sl && !miss && (miss = true)) : (sl && waste++ < 2); if (go) { STUDY.ammo -= 2; killPiece(p, true); } }
  STUDY.consults = 2; STUDY.t = /slow/.test(location.hash) ? 200 : 90; STUDY.rival.score = 3; ALIVE = P.filter(p => p.alive); studyTick(0); if (!STUDY.done) studyEnd('win');
}
if (/finaleaudit/.test(location.hash) && SESSION.perf) {   // #session&studydone[&sloppy]&finaleaudit: after the scripted round, recompute every number from the raw pieces, compare with what was recorded, and show the finale (written into the status line; testing)
  const bad = auditSession(); SESSION.stage = 'boss'; BOSS_D = bossDifficulty(SESSION.perf.you); SESSION.bossT0 = performance.now() - 61000; ship.hull = 72;
  $('status').textContent = 'FINALEAUDIT ' + JSON.stringify({ perf: SESSION.perf, mismatches: bad }); showFinale('win');
}
if (/firetest/.test(location.hash) && state === 'play' && STUDY.on) {   // #session&launch=CITY&sec=100&firetest: fire real shots at a piece that is falling, a piece that stays, and empty space; report the ammo accounting (written into the status line; testing)
  const aimAt = pos => ship.q.setFromUnitVectors(new V3(0, 0, -1), pos.clone().sub(ship.pos).normalize()), out = {}, a0 = STUDY.ammo, fall = STUDY.pieces.find(q => q.truthFell && q.alive), stay = STUDY.pieces.find(q => !q.truthFell && q.alive);
  cool = 0; aimAt(fall.pos); fire(false); out.afterFalling = [STUDY.ammo, STUDY.wastedAmmo, STUDY.missAmmo];
  cool = 0; aimAt(stay.pos); fire(false); out.afterStaying = [STUDY.ammo, STUDY.wastedAmmo, STUDY.missAmmo];
  cool = 0; ship.q.setFromUnitVectors(new V3(0, 0, -1), ship.pos.clone().normalize()); fire(false); out.afterNothing = [STUDY.ammo, STUDY.wastedAmmo, STUDY.missAmmo];   // straight at the Earth: nothing in the way
  $('status').textContent = 'FIRETEST ' + JSON.stringify({ ammoStart: a0, order: '[ammoLeft, wastedAmmo, missAmmo]', ...out });
}
if (/qtetest/.test(location.hash) && state === 'launch') {   // #session&launch=CITY&sec=5.9&hold&qtetest: press SPACE at exact moments and report how the quick-time events scored (written into the status line; testing)
  const out = {}; LA.t = LA_T.ign + 0.1; qteHit(); out.ignite = QTE.res[0].result + ' (' + QTE.res[0].err + ')';
  LA.t = LA_T.rel + 10 + 0.4; qteHit(); out.maxq = QTE.res[1].result + ' (' + QTE.res[1].err + ')';
  LA.t = LA_T.stage + 0.9; qteTick(LA.t); out.boost = QTE.res[2].result;                      // never pressed: a miss once the window closes
  LA.t = LA_T.end - 2.2 - 1.0; qteHit(); out.deployTooEarlyIgnored = QTE.res[3].result;       // outside the window? (1.0 s before: inside the 2 s lead, so it counts)
  $('status').textContent = 'QTETEST ' + JSON.stringify({ ...out, bonus: qteBonus() });
}
if (/colltest/.test(location.hash) && state === 'play') {   // #session&launch=CITY&sec=100&colltest: put one fragment on a collision course (70 units ahead, coming at the ship) so the warning panel shows (testing)
  update(0.05, performance.now()); fwdV.set(0, 0, -1).applyQuaternion(ship.q); const k = 0; FR_S.pos[k] = ship.pos.x + fwdV.x * 70 + 4; FR_S.pos[k + 1] = ship.pos.y + fwdV.y * 70; FR_S.pos[k + 2] = ship.pos.z + fwdV.z * 70; FR_S.vel[k] = -fwdV.x * 50; FR_S.vel[k + 1] = -fwdV.y * 50; FR_S.vel[k + 2] = -fwdV.z * 50;
}
if (/locktest/.test(location.hash) && state === 'ground') {   // #ground=MIAMI&aim=DEBRIS&locktest: report the lock-on state once a second (written into the status line; testing). Press nothing: it should lock after about 0.35 s.
  setInterval(() => { $('status').textContent = 'LOCKTEST ' + JSON.stringify({ aim: GV.aim ? gKey(GV.aim) : null, lock: GV.lock ? GV.lock.key : null, ignore: GV.lockIgnore || null, az: Math.round(GV.az), el: Math.round(GV.el) }); }, 400);
}
if (/assisttest/.test(location.hash) && state === 'play') {   // #session&launch=CITY&sec=100&assisttest: point 3 degrees off a piece, let the aim assist work for a second, then steer by hand and check it lets go (written into the status line; testing)
  const p = P.find(q => q.alive), ang = () => { tmp.subVectors(p.pos, ship.pos).normalize(); fwdV.set(0, 0, -1).applyQuaternion(ship.q); return +(Math.acos(clamp(tmp.dot(fwdV), -1, 1)) / D2R).toFixed(2); };
  const dir = p.pos.clone().sub(ship.pos).normalize(); ship.q.setFromUnitVectors(new V3(0, 0, -1), dir); ship.q.premultiply(new Q4().setFromAxisAngle(new V3(0, 1, 0), 1.6 * D2R));
  const out = { before: ang() }; for (let i = 0; i < 20; i++) update(0.05, performance.now()); out.after = ang(); out.locked = !!ASSIST.tgt;
  aimAssist(0.05, true); out.releasedOnManual = !ASSIST.tgt; out.cooldown = +ASSIST.cd.toFixed(2); $('status').textContent = 'ASSISTTEST ' + JSON.stringify(out);
}
if (/streetgeneric/.test(location.hash) && (state === 'ground' || state === 'launch')) {   // #ground=CITY&streetgeneric: draw the generic town used when there is no map data (testing)
  const s = gSite(); clearTimeout(ST.timer); streetClear(); ST.key = s[2].toFixed(4) + ',' + s[3].toFixed(4); streetGeneric(s, ST.key);
}
if (/streettest/.test(location.hash) && (state === 'ground' || state === 'launch')) {   // #ground=CITY&streettest: wait for the real download (or the fallback) and write what happened into the status line (testing)
  const t0 = performance.now(), iv = setInterval(() => { if (ST.status !== 'loading' || performance.now() - t0 > 90000) { clearInterval(iv); const kids = ST.group ? ST.group.children.map(m => { const c = m.geometry.attributes.color.array, p = m.geometry.attributes.position.array; let cmin = 9, cmax = -9, nan = 0, zmax = -1e9; for (const v of c) { if (v !== v) nan++; else { if (v < cmin) cmin = v; if (v > cmax) cmax = v; } } for (let i = 2; i < p.length; i += 3) if (p[i] > zmax) zmax = p[i]; return [p.length / 3, +cmin.toFixed(2), +cmax.toFixed(2), nan, +zmax.toFixed(1), m.material.polygonOffset]; }) : [];
        $('status').textContent = 'STREETTEST ' + JSON.stringify({ status: ST.status, nB: ST.nB, nR: ST.nR, nF: ST.nF, src: ST.src, err: ST.err, ms: Math.round(performance.now() - t0), vis: ST.group && ST.group.visible, n: ST.group && ST.group.children.length, dbg: ST.dbg, kids }); document.title = 'STREETTEST-DONE'; } }, 250);
}
if (/launchrun/.test(location.hash) && state === 'launch') {   // #launch=CITY&launchrun: run the real frame function (rendering included) at 20 frames a second until the launch ends (testing)
  let n = 0, tt = last; const trace = [];
  while (state === 'launch' && n < 900) { tt += 50; frameInner(tt); n++; if (n % 100 === 0) trace.push([n, LA.phase, Math.round(LA.t * 10) / 10]); }
  $('status').textContent = 'LAUNCHRUN ' + JSON.stringify({ frames: n, state, trace, card: lvlCard && lvlCard.n, hull: Math.round(ship.hull), alive: ALIVE.length }); document.title = 'LAUNCHRUN-DONE';
}
if (/sitetest/.test(location.hash) && state === 'ground') {   // #ground=CITY&sitetest: drive the site bar (search, latitude and longitude, map click, bad input, typing in the box, the Launch button)
  const out = [], log = tag => out.push([tag, gSite()[0], +gSite()[2].toFixed(3), +gSite()[3].toFixed(3), state]), sb = $('siteSearch');
  sb.value = 'Tokyo, Japan'; sb.dispatchEvent(new Event('change')); log('search Tokyo, Japan');
  sb.value = 'Cairo'; sb.dispatchEvent(new Event('change')); log('search Cairo');
  $('siteLat').value = '51.4779'; $('siteLon').value = '0.0015'; $('siteGo').click(); log('lat/lon Greenwich');
  const r = $('siteMap').getBoundingClientRect(); $('siteMap').dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + r.width * 0.25, clientY: r.top + r.height * 0.5 })); log('map click 25% across, middle');
  sb.value = 'Nowhereville'; sb.dispatchEvent(new Event('change')); log('unknown place (should not change)'); out.push(['status', $('status').textContent.slice(0, 70)]);
  $('siteLat').value = '99'; $('siteGo').click(); log('latitude 99 (should not change)'); out.push(['status', $('status').textContent.slice(0, 70)]);
  sb.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', bubbles: true })); log('typed g in the box (state must stay ground)');
  $('siteLaunch').click(); log('Launch button');
  $('status').textContent = 'SITETEST ' + JSON.stringify(out); document.title = 'SITETEST-DONE';
}
if (/launchtest/.test(location.hash) && state === 'launch') {   // #launch=CITY&launchtest: check the re-anchoring, fly the whole launch, then let the game run (written into the status line)
  const out = { cp: [] }, c = LA.site; groundFrame();
  out.spot = [c[0], c[2], c[3]]; out.homeLL = latLonW(HOME).map(v => +v.toFixed(3)); out.upDotS0 = +gU.dot(S0h).toFixed(6); out.s0DotN0 = +N0.dot(S0h).toFixed(6); out.t0DotN0 = +N0.dot(T0h).toFixed(6);
  const t0 = tE; let steps = 0; const marks = [3, 6, 9, 12, 17, 25, 29, 35, 46];
  while (state === 'launch' && steps < 3000) { launchStep(1 / 30, performance.now()); steps++; for (const m of marks) if (Math.abs(LA.t - m) < 1 / 62) out.cp.push([m, Math.round(LA.h), LA.phase, +(ship.pos.length() - R).toFixed(3)]); }
  out.end = [state, +ship.pos.distanceTo(HOME).toFixed(5), steps, P.length, ALIVE.length, +(tE - t0).toFixed(2)];
  const exp = new Q4().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(T0h, S0h), S0h, T0h.clone().negate())).multiply(new Q4().setFromAxisAngle(AX, -0.22));
  out.qDiff = +(2 * Math.acos(Math.min(1, Math.abs(exp.dot(ship.q)))) / D2R).toFixed(4);          // degrees between the launch's final orientation and what startGame would give
  for (let i = 0; i < 80; i++) update(0.05, performance.now());                                     // the game carries on from the hand-off
  out.after = [state, P.length, ALIVE.length, Math.round(ship.hull), +ship.pos.distanceTo(HOME).toFixed(3)];
  $('status').textContent = 'LAUNCHTEST ' + JSON.stringify(out); document.title = 'LAUNCHTEST-DONE';
}
if (/groundnav/.test(location.hash)) {   // #groundnav: drive the real key handlers (enter, change city, clock, leave) and check the game is restored (written into the status line)
  const key = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k })), log = [], snap = tag => log.push([tag, state, GV.city, GV.speedI, camera.near, earth.visible, atmo.visible, SATS.every(s => !s.mesh || s.mesh.visible), P.every(p => p.mesh.visible), GV.dome.visible, GV.disc.visible]);
  update(0, performance.now()); snap('hash'); key('Escape'); snap('esc'); key('g'); snap('g'); key(']'); snap(']'); key(','); key(','); snap('<<'); key('t'); snap('t'); key('Escape'); snap('esc2'); key('g'); key('g'); snap('g,g');
  $('status').textContent = 'GROUNDNAV ' + JSON.stringify(log); document.title = 'GROUNDNAV-DONE';
}
if (/groundtest/.test(location.hash)) {   // #groundtest: numbers to check the ground-view maths against an independent calculation (written into the status line)
  update(0, performance.now()); const out = { rt: [], sun: [], moon: [], over: [] }, tmp = { az: 0, el: 0, range: 0 }, mb = bodyBy('Moon');   // update(0) places the satellites and debris at the starting moment
  for (let i = 0; i < GROUND_CITIES.length; i++) {
    GV.city = i; groundFrame(); const c = GROUND_CITIES[i], [la, lo] = latLonW(gO), sun = U.uSun.value;
    GV.sunEl = Math.asin(clamp(sun.dot(gU), -1, 1)) / D2R; groundScan(); const isso = GV.objs.find(o => o.k === 'iss');
    out.over.push([c[0], GV.objs.filter(o => o.kind === 'sat').length, GV.objs.filter(o => o.kind === 'deb').length, GV.objs.filter(o => o.eye).length, isso ? [Math.round(isso.az), Math.round(isso.el), Math.round(isso.range)] : null]);
    out.rt.push([c[0], +(la - c[2]).toFixed(3), +((((lo - c[3]) % 360) + 540) % 360 - 180).toFixed(3)]);                                     // lat/lon -> world -> lat/lon must return the city
    out.sun.push([c[0], +(Math.asin(clamp(sun.dot(gU), -1, 1)) / D2R).toFixed(2), +((Math.atan2(sun.dot(gE), sun.dot(gN)) / D2R + 360) % 360).toFixed(2)]);
    out.moon.push([c[0], +(Math.asin(clamp(mb.dirW.dot(gU), -1, 1)) / D2R).toFixed(2), +((Math.atan2(mb.dirW.dot(gE), mb.dirW.dot(gN)) / D2R + 360) % 360).toFixed(2)]);
  }
  GV.city = 0; groundFrame(); const iss = SATS.find(s => s.kind === 'iss'); gAzEl(iss.pos, tmp); out.iss = [Math.round(tmp.az * 10) / 10, Math.round(tmp.el * 10) / 10, Math.round(tmp.range * 10)]; out.issAlt = Math.round((iss.pos.length() - R) * 10);
  $('status').textContent = 'GROUNDTEST ' + JSON.stringify(out); document.title = 'GROUNDTEST-DONE';
}
if (/flowtest/.test(location.hash)) {   // #play&flowtest: clear level 1 and watch the hand-off to the boss, then die and check the boss stops (testing)
  const log = [], step = s => { for (let i = 0; i < s * 20; i++) update(0.05, performance.now()); };
  for (const p of P) killPiece(p, false); step(1); log.push(['cleared', state, !!B, bossWait > 0, lvlCard && lvlCard.n]); step(4); log.push(['boss', state, !!B, lvlCard && lvlCard.n]);
  step(6); ship.hull = 0; step(1); const t0 = B && B.t; step(3); log.push(['dead', state, B ? B.t === t0 : 'none', BP.length]);
  console.log('FLOWTEST', JSON.stringify(log));
}
window.__W = { get B() { return B; }, BP, get weapon() { return weapon; }, spawnBoss, bossDie, ship, st, K, startGame, setStyle, update, drawCockpit, get state() { return state; }, get P() { return P; }, fire, killPiece, bodies, THREE };
if (labParams().name) startLab(labParams()); else requestAnimationFrame(frame);
if (/finalewin|finalelose/.test(location.hash)) setTimeout(() => { SESSION.perf = { you: 8, model: 7, wasted: 0, missed: 0, studyStars: 3, got: 5, S: 5, burned: 5, ammo0: 20, ammoUsed: 9, wastedAmmo: 0, missAmmo: 1, fragHits: 0, fragDmg: 0 }; SESSION.stage = 'boss'; ship.hull = 80; showFinale(/finalewin/.test(location.hash) ? 'win' : 'dead'); }, 600);   // #finalewin / #finalelose: look at the two end pages

// the way in: a full-screen title with one button. Clicking it (or pressing any key) goes full screen, starts the sound and plays. Test links (any #hash other than #session) skip it.
{ const en = $('enter'); if (en && location.hash.length < 2) {
  en.hidden = false;
  const go = () => { if (en.hidden) return; en.hidden = true; const el = $('shell'); try { const f = el.requestFullscreen || el.webkitRequestFullscreen; if (f) { const r = f.call(el); if (r && r.catch) r.catch(() => {}); } } catch (e) { /* the browser said no: the game still plays in the page */ } if (typeof sndStart === 'function') sndStart(); };
  en.addEventListener('click', go); window.addEventListener('keydown', e => { if (!en.hidden) { go(); e.preventDefault(); e.stopPropagation(); } }, true);
} }
