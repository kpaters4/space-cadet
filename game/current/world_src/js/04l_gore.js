// ============================================================ gore: flesh and bone thrown out of the boss's heart, and blood on the glass.
const GORE = [], BLOODFX = { drops: [], flash: 0, cover: 0, death: false, white: 0, cv: null, g: null, wipeA: null };
const goreGeo = warp(new THREE.IcosahedronGeometry(1, 0), 0.7, 4), goreCols = [0x7a0c14, 0xa3202b, 0x58081a, 0xd8a090, 0xeadcc4, 0x4b1f66];
function spawnGore(at, n, speed) {                                                                   // chunks of flesh and bone that tumble away and fade after a few seconds
  for (let k = 0; k < n; k++) {
    const m = new THREE.Mesh(goreGeo, new THREE.MeshBasicMaterial({ color: goreCols[k % goreCols.length], transparent: true, opacity: 1 })), s = 2.5 + Math.random() * 6;
    m.scale.set(s, s * (0.6 + Math.random() * 0.6), s * (0.6 + Math.random() * 0.6)); m.position.copy(at); m.frustumCulled = false; scene.add(m);
    GORE.push({ m, v: new V3(randn(), randn(), randn()).normalize().multiplyScalar(speed * (0.4 + Math.random())), spin: new V3(randn(), randn(), randn()).multiplyScalar(2), life: 5 + Math.random() * 2, t: 0 });
  }
}
// Blood on the lens, drawn on the smooth high-resolution overlay (not the pixel picture), so it looks wet: each splat is an irregular blob with a darker rim, a glossy highlight, thrown droplets (round near, stretched far),
// thin spikes where it hit, and a run that creeps down, tapering, with a bead at its tip. `stay` splats last 11 to 15 s.
function makeSplat(r, x, y, stay) {
  const lobes = [], drops = [], rays = [], nl = 9 + Math.floor(Math.random() * 4);
  for (let i = 0; i < nl; i++) lobes.push(0.72 + Math.random() * 0.55);
  const nd = Math.round(r * 0.9) + 2; for (let i = 0; i < nd; i++) { const a = Math.random() * 6.283, d = r * (1.25 + Math.random() * 2.4); drops.push({ a, d, r: r * (0.05 + Math.random() * 0.17), st: 1 + Math.random() * 1.8 }); }
  const nr = 5 + Math.floor(Math.random() * 6); for (let i = 0; i < nr; i++) rays.push({ a: Math.random() * 6.283, len: r * (1.3 + Math.random() * 1.2), w: r * (0.07 + Math.random() * 0.08) });
  return { x, y, r, lobes, drops, rays, t: 0, life: stay ? 11 + Math.random() * 4 : 3.5 + Math.random() * 2.5, run: { delay: 0.25 + Math.random() * 1.0, len: 0, max: r * (2.5 + Math.random() * 7), v: r * (1.2 + Math.random() * 1.5), w: r * (0.22 + Math.random() * 0.18) }, rot: Math.random() * 6.283 };
}
function spawnBlood(n, big, stay) {
  for (let k = 0; k < n; k++) BLOODFX.drops.push(makeSplat((big ? 5 : 1.8) + Math.random() * (big ? 17 : 5), 20 + Math.random() * 440, 40 + Math.random() * 190, stay));
  if (!stay) BLOODFX.flash = Math.max(BLOODFX.flash, big ? 0.75 : 0.16);
}
// the death: splats are painted once onto their own canvas and stay until a wiper sweeps them away (only where the blade passes)
function bloodCanvas() { if (!BLOODFX.cv) { BLOODFX.cv = document.createElement('canvas'); BLOODFX.cv.width = W * TXS; BLOODFX.cv.height = H * TXS; BLOODFX.g = BLOODFX.cv.getContext('2d'); } return BLOODFX.g; }
function deathSplat(n) {
  const g = bloodCanvas(); g.setTransform(TXS, 0, 0, TXS, 0, 0); g.lineJoin = 'round'; g.lineCap = 'round';
  for (let k = 0; k < n; k++) { const d = makeSplat(8 + Math.random() * 24, 10 + Math.random() * 460, 20 + Math.random() * 270, true); d.t = 99; d.run.len = d.run.max * (0.4 + 0.6 * Math.random()); paintSplat(g, d, 0.94); }
  BLOODFX.death = true;
}
const WIPER = { px: 240, py: 340, r0: 70, r1: 330, a0: -2.78, a1: -0.36 };                              // the pivot is below the picture; the blade sweeps an arc across it
function wiperStep(T0, T) {                                                                              // T0 is when the wiper starts; it goes right, then back left (about 2.2 s each way)
  const g = bloodCanvas(), u = (T - T0) / 2.2, ph = u < 0 ? -1 : u < 1 ? u : u < 2 ? 2 - u : -1; if (ph < 0) { BLOODFX.wipeA = null; return; }
  const e = ph * ph * (3 - 2 * ph), ang = WIPER.a0 + (WIPER.a1 - WIPER.a0) * e, prev = BLOODFX.wipeA === null || BLOODFX.wipeA === undefined ? ang : BLOODFX.wipeA; BLOODFX.wipeA = ang;
  g.save(); g.setTransform(TXS, 0, 0, TXS, 0, 0); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.96)'; const lo = Math.min(prev, ang) - 0.012, hi = Math.max(prev, ang) + 0.012;
  g.beginPath(); g.arc(WIPER.px, WIPER.py, WIPER.r1, lo, hi); g.arc(WIPER.px, WIPER.py, WIPER.r0, hi, lo, true); g.closePath(); g.fill(); g.restore();
}
function drawWiper() {                                                                                    // the arm and blade
  const a = BLOODFX.wipeA; if (a === null || a === undefined) return; tg.setTransform(TXS, 0, 0, TXS, 0, 0); tg.globalAlpha = 1; tg.lineCap = 'round';
  const x0 = WIPER.px + Math.cos(a) * WIPER.r0, y0 = WIPER.py + Math.sin(a) * WIPER.r0, x1 = WIPER.px + Math.cos(a) * WIPER.r1, y1 = WIPER.py + Math.sin(a) * WIPER.r1;
  tg.strokeStyle = '#0c1118'; tg.lineWidth = 4.5; tg.beginPath(); tg.moveTo(WIPER.px, WIPER.py); tg.lineTo(x0, y0); tg.stroke();                  // the arm
  tg.strokeStyle = '#1b2330'; tg.lineWidth = 3.4; tg.beginPath(); tg.moveTo(x0, y0); tg.lineTo(x1, y1); tg.stroke(); tg.strokeStyle = '#4a5666'; tg.lineWidth = 1; tg.beginPath(); tg.moveTo(x0, y0); tg.lineTo(x1, y1); tg.stroke();   // the blade
}
function paintSplat(g, d, a) {
    const pop = Math.min(1, d.t / 0.09), r = d.r * (0.4 + 0.6 * pop), x = d.x, y = d.y;
    g.globalAlpha = a;
    // the run down the glass: a tapering streak ending in a bead
    if (d.run.len > 0.5) { const L = d.run.len, w = d.run.w; g.fillStyle = 'rgba(92,2,10,.92)'; g.beginPath(); g.moveTo(x - w * 0.9, y + r * 0.2); g.lineTo(x + w * 0.9, y + r * 0.2); g.lineTo(x + w * 0.45, y + L); g.lineTo(x - w * 0.45, y + L); g.closePath(); g.fill();
      g.beginPath(); g.arc(x, y + L + w * 0.2, w * 0.95, 0, 6.283); g.fill(); g.fillStyle = 'rgba(255,190,190,.28)'; g.fillRect(x - w * 0.5, y + r * 0.3, Math.max(0.3, w * 0.25), L * 0.8); }
    // spikes
    g.fillStyle = 'rgba(100,2,10,.92)'; for (const q of d.rays) { const c = Math.cos(q.a), s = Math.sin(q.a), l = q.len * pop; g.beginPath(); g.moveTo(x + c * r * 0.6 - s * q.w, y + s * r * 0.6 + c * q.w); g.lineTo(x + c * l * 1.0, y + s * l * 1.0); g.lineTo(x + c * r * 0.6 + s * q.w, y + s * r * 0.6 - c * q.w); g.closePath(); g.fill(); }
    // thrown droplets
    for (const q of d.drops) { const dd = q.d * pop, cx = x + Math.cos(q.a) * dd, cy = y + Math.sin(q.a) * dd; g.save(); g.translate(cx, cy); g.rotate(q.a); g.beginPath(); g.ellipse(0, 0, q.r * q.st, q.r, 0, 0, 6.283); g.fillStyle = 'rgba(100,2,10,.95)'; g.fill(); g.restore(); }
    // the body: an irregular blob built from the lobes, dark rim and a lighter wet middle with a highlight
    const n = d.lobes.length; g.beginPath(); for (let i = 0; i <= n; i++) { const a0 = d.rot + (i % n) / n * 6.283, a1 = d.rot + ((i + 0.5) % n) / n * 6.283, rr = r * d.lobes[i % n], rm = r * (d.lobes[i % n] + d.lobes[(i + 1) % n]) * 0.46; const px = x + Math.cos(a0) * rr, py = y + Math.sin(a0) * rr, mx = x + Math.cos(a1) * rm, my = y + Math.sin(a1) * rm; if (i === 0) g.moveTo(px, py); else g.quadraticCurveTo(mx, my, px, py); } g.closePath();
    const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r * 1.15); gr.addColorStop(0, 'rgba(170,14,24,.95)'); gr.addColorStop(0.55, 'rgba(118,4,14,.96)'); gr.addColorStop(1, 'rgba(60,0,6,.97)'); g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(38,0,4,.7)'; g.lineWidth = Math.max(0.3, r * 0.08); g.stroke();
    g.fillStyle = 'rgba(255,205,205,.42)'; g.beginPath(); g.ellipse(x - r * 0.32, y - r * 0.38, r * 0.26, r * 0.14, -0.6, 0, 6.283); g.fill();
  g.globalAlpha = 1;
}
function updateGore(dt) {
  for (let i = GORE.length - 1; i >= 0; i--) {
    const g = GORE[i]; g.t += dt; g.m.position.addScaledVector(g.v, dt); g.m.rotation.x += g.spin.x * dt; g.m.rotation.y += g.spin.y * dt; g.m.rotation.z += g.spin.z * dt; g.v.multiplyScalar(Math.exp(-0.25 * dt));
    g.m.material.opacity = clamp(1 - (g.t - (g.life - 1.5)) / 1.5, 0, 1);
    if (g.t > g.life) { scene.remove(g.m); g.m.material.dispose(); GORE.splice(i, 1); }
  }
  BLOODFX.flash = Math.max(0, BLOODFX.flash - dt * 1.4); BLOODFX.white = Math.max(0, (BLOODFX.white || 0) - dt * 1.6);
  for (let i = BLOODFX.drops.length - 1; i >= 0; i--) { const d = BLOODFX.drops[i]; d.t += dt; if (d.t > d.run.delay && d.run.len < d.run.max) { d.run.len = Math.min(d.run.max, d.run.len + d.run.v * dt * (1 - d.run.len / d.run.max * 0.8)); } if (d.t > d.life) BLOODFX.drops.splice(i, 1); }
}
function drawBloodFx(t) {
  if (BLOODFX.white > 0.02) { ctx.fillStyle = 'rgba(255,255,255,' + (BLOODFX.white * 0.85).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  if (BLOODFX.cover > 0.01) { const gr = ctx.createRadialGradient(W / 2, H / 2, 30, W / 2, H / 2, 300); gr.addColorStop(0, 'rgba(90,0,6,' + (BLOODFX.cover * 0.25).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(70,0,4,' + (BLOODFX.cover * 0.95).toFixed(3) + ')'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }   // the glass fills with blood from the edges
  if (BLOODFX.flash > 0.02) { ctx.fillStyle = 'rgba(150,0,10,' + (BLOODFX.flash * 0.5).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
  if (BLOODFX.death && BLOODFX.cv) { tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalAlpha = 1; tg.drawImage(BLOODFX.cv, 0, 0); drawWiper(); }
  if (!BLOODFX.drops.length) return;
  tg.setTransform(TXS, 0, 0, TXS, 0, 0); tg.globalAlpha = 1; tg.lineJoin = 'round'; tg.lineCap = 'round';
  for (const d of BLOODFX.drops) { const a = clamp(1 - Math.max(0, d.t - (d.life - 1.5)) / 1.5, 0, 1) * 0.9; paintSplat(tg, d, a); }
  tg.globalAlpha = 1;
}
