// ============================================================ input, style switch, main loop
const stageXY = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
const TIPS = { fire: 'Index finger: hold to fire (Space)', go: 'Hold to boost (Shift)', hatL: 'Thumb switch: pin previous hazard', hatR: 'Thumb switch: pin next hazard (Tab)', grip: 'Drag to steer', '': '' };
const advance = () => { if (state === 'brief' || state === 'win' || state === 'dead') { startGame(); return true; } return false; };
const release = () => { firing = false; boost = false; drag = null; };
cv.addEventListener('pointermove', e => {
  if (drag) { const r = cv.getBoundingClientRect(); drag.x = clamp((e.clientX - drag.x0) / (r.width * 0.09), -1, 1); drag.y = clamp(-(e.clientY - drag.y0) / (r.width * 0.09), -1, 1); return; }
  const p = stageXY(e); K.hover = pilotHit(p.x, p.y); cv.style.cursor = K.hover === 'grip' ? 'grab' : K.hover ? 'pointer' : (p.x > 368 && p.y < 72) ? 'pointer' : 'default'; cv.title = TIPS[K.hover] || '';
});
cv.addEventListener('pointerleave', () => { if (!drag) K.hover = ''; });
cv.addEventListener('pointerdown', e => {
  const p = stageXY(e);
  if (p.x > 368 && p.y < 72) { showBrief(); return; }
  if (advance()) { e.preventDefault(); return; }
  const h = pilotHit(p.x, p.y); if (!h) return;
  e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* capture not available */ }
  if (h === 'fire') firing = true; else if (h === 'go') { boost = true; K.goT = performance.now(); }
  else if (h === 'hatL') cyclePinned(-1); else if (h === 'hatR') cyclePinned(1);
  else { drag = { x0: e.clientX, y0: e.clientY, x: 0, y: 0 };  cv.style.cursor = 'grabbing'; }
});
cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
window.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k) || (k === 'tab' && state === 'play')) e.preventDefault();
  if (k === 'enter' || (k === ' ' && state !== 'play')) advance();
  if (k === 'tab' && state === 'play') cyclePinned(e.shiftKey ? -1 : 1);
  if (k === 'b') showBrief();
  if (k === 'n') labelsOn = !labelsOn;
  keys[k] = true;
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; release(); });

function setStyle(s) {
  style = s; U.uSteps.value = s === 'retro' ? 3 : s === 'hybrid' ? 4 : 0; fit();
  $('sRetro').setAttribute('aria-pressed', s === 'retro'); $('sHybrid').setAttribute('aria-pressed', s === 'hybrid'); $('sReal').setAttribute('aria-pressed', s === 'realistic');
}
$('sRetro').onclick = () => setStyle('retro'); $('sHybrid').onclick = () => setStyle('hybrid'); $('sReal').onclick = () => setStyle('realistic');
$('bFull').onclick = () => { const el = $('shell'); try { if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); } catch (err) { /* fullscreen unavailable */ } };

let last = performance.now(), hudT = 0;
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  K.tilt += (st.x * 0.3 - K.tilt) * Math.min(1, dt * 14); K.pitch += (st.y - K.pitch) * Math.min(1, dt * 14);
  update(dt, now);
  if (isRetro()) {
    camera.layers.set(LAYER_SKY); renderer.setRenderTarget(null); renderer.setClearColor(CLEAR, 1); renderer.render(scene, camera);   // smooth sky
    camera.layers.set(0); renderer.setRenderTarget(rt); renderer.setClearColor(CLEAR, 0); renderer.render(scene, camera);           // chunky Earth, debris, satellites
    renderer.setClearColor(CLEAR, 1); renderVdu(dt);
    renderer.setRenderTarget(null); renderer.autoClear = false; renderer.render(postScene, postCam); renderer.autoClear = true;
  } else { camera.layers.enableAll(); renderer.render(scene, camera); renderVdu(dt); }
  drawCockpit(now); drawOverlay();
  if ((hudT += dt) > 0.15) { hudT = 0; $('hLeft').textContent = alive().length; $('hShot').textContent = shotN + '/' + total; $('hHull').textContent = Math.round(ship.hull) + '%'; $('hCoins').textContent = coinsBank + (state === 'play' ? coinsRun : 0); }
  requestAnimationFrame(frame);
}

// ---- start: the briefing is up, the field is already in orbit behind it
buildCockpit(); fit(); setStyle('retro');
{ const m = /t=(\d+)/.exec(location.hash); if (m) updateEnv(+m[1]); }   // #t=seconds: jump the orbit clock (testing)
startGame();
if (/moon/.test(location.hash)) { updateEnv(0); const mb = bodyBy('Moon'); ship.q.setFromUnitVectors(new V3(0, 0, -1), mb.dirW.clone().normalize()); }   // #moon: face the Moon (testing)
if (/gc/.test(location.hash)) { updateEnv(0); ship.q.setFromUnitVectors(new V3(0, 0, -1), new V3(-0.0549, -0.8677, -0.4941).applyQuaternion(envQ).normalize()); }   // #gc: face the galactic centre (testing)
if (/gp/.test(location.hash)) { updateEnv(0); ship.q.setFromUnitVectors(new V3(0, 0, -1), new V3(0.4941, 0.7470, 0.4448).applyQuaternion(envQ).normalize()); }   // #gp: face the galactic plane (testing)
if (/nadir/.test(location.hash)) ship.q.setFromUnitVectors(new V3(0, 0, -1), ship.pos.clone().negate().normalize());   // #nadir: look straight down (testing)
if (/fire/.test(location.hash)) firing = true;   // #fire: hold the trigger (testing)
if (!/play/.test(location.hash)) { state = 'brief'; $('status').textContent = ''; }
window.__W = { ship, st, K, startGame, setStyle, update, drawCockpit, get state() { return state; }, get P() { return P; }, fire, killPiece, bodies, THREE };
requestAnimationFrame(frame);
