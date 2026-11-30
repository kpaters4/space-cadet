// ============================================================ THE KESSLER RELIQUARY: the fight
// It stalks you: it closes the distance as it weakens, its head turns to watch you and its eyes burn, the halo spins faster and the wings spread. Every attack is telegraphed by a flare and a HUD call-out.
// Parry (F) sends projectiles back: spikes, orbs, wreckage and homing wisps. Beams and the lunge cannot be parried: move.
// Phase 1 THE VEIL: eight rosary beads shield the heart. Phase 2 THE HEART: the cage is open. Phase 3 THE LAMENTATION (heart under half): faster, with the lunge.
let B = null, bossDone = false;
const BP = [];                                               // boss projectiles: {kind, mesh, mats, pos, vel, hp, radius, dmg, life, returned}
const bq = new Q4(), bv1 = new V3(), bv2 = new V3(), bNull = new V3(0, 1, 0), bv3 = new V3();
const BOSS_NAME = 'THE KESSLER RELIQUARY', PHASE_NAME = ['', 'THE VEIL', 'THE HEART', 'THE LAMENTATION'];
const HEART_HP = 34, BEAD_HP = 3;
let BOSS_D = 1;                                              // boss strength: 1 normal; the session sets 0.6 (you called every piece right) to 1.5 (none right): health, attack rate and damage all follow
const bd = x => Math.max(3, Math.round(x * BOSS_D * 0.6));                // health: 0.6 of the old scale on top of the easier difficulty
const bdm = x => Math.max(1, Math.round(x * 0.62 * 0.5 * (0.6 + 0.4 * BOSS_D)));      // damage to your hull: half of the old value (the boss hits much more softly)        // damage to your hull grows more slowly than health and attack rate, so a hard boss is hard, not a one-hit kill
const projGeo = {
  shard: () => [C(new THREE.ConeGeometry(0.5, 3.0, 5), 0xe0b24a), C(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 5), 0xb02a2a, 0, -1.4, 0)],                                    // a brass spike of the halo
  hurl: () => [C(new THREE.SphereGeometry(2.4, 7, 5), 0x7a2a22), ...[[0, 0, 0], [Math.PI / 2, 0, 0], [0, 0, Math.PI / 2], [Math.PI, 0, 0], [-Math.PI / 2, 0, 0], [0, 0, -Math.PI / 2]].map(r => C(new THREE.ConeGeometry(1.5, 9, 5), 0xe04a30, Math.sin(r[2]) * -4.5, Math.cos(r[2]) * Math.cos(r[0]) * 4.5, Math.sin(r[0]) * 4.5, r))],                                    // thrown wreckage as a SPIKED mass: pointy on every side, so it reads as 'parry me', never as a target
  wisp: () => [C(new THREE.SphereGeometry(1.5, 8, 5), 0xffe6d8), C(new THREE.CylinderGeometry(2.4, 2.4, 0.25, 10), 0xff2a2a), C(new THREE.ConeGeometry(0.9, 6, 6), 0xff5a3a, 0, -3.6, 0, [Math.PI, 0, 0])],   // a homing wisp: a pale core in a red ring, a tail behind
  star: () => { const out = [C(new THREE.OctahedronGeometry(2.0, 0), 0xffe0d0)]; for (const r of [[0, 0, 0], [0, 0, Math.PI / 2], [Math.PI / 2, 0, 0]]) { out.push(C(new THREE.ConeGeometry(1.0, 9, 4), 0xff3a2a, 0, 0, 0, r)); out.push(C(new THREE.ConeGeometry(1.0, 9, 4), 0xff3a2a, 0, 0, 0, [r[0] + Math.PI, r[1], r[2]])); } for (const s of [[1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, 1], [1, 1, -1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1]]) out.push(C(new THREE.ConeGeometry(0.7, 5.5, 4), 0xff8a4a, s[0] * 2.4, s[1] * 2.4, s[2] * 2.4, [s[1] * 0.9, 0, -s[0] * 0.9])); return out; },       // a spiky red star: pointy all round, it comes at you from any direction: parry it
  dodge: () => [C(warp(new THREE.IcosahedronGeometry(5, 1), 0.7, 3), 0x4a3b3a), C(new THREE.TorusGeometry(5.4, 0.7, 6, 20), 0xff3a2a, 0, 0, 0, [Math.PI / 2, 0, 0]), C(new THREE.TorusGeometry(5.4, 0.5, 6, 20), 0xff8a4a, 0, 0, 0, [0.4, 0, 0])],       // a huge dark boulder with a red hot ring: don't shoot it, don't parry it, get out of its way
  chunk: () => [C(warp(new THREE.IcosahedronGeometry(3.4, 1), 0.5, 5), 0xe0b848), C(warp(new THREE.IcosahedronGeometry(2.1, 0), 0.3, 9), 0xfff0b0, 1.2, 0.8, 2.4), C(new THREE.BoxGeometry(2, 7, 2), 0xb8861b, 0, 0, 0, [0.5, 0.2, 0.3])],       // a big chunky gold lump: shoot it
  censer: () => [C(new THREE.SphereGeometry(2.2, 9, 6), 0xff6a3a), ...[0, 1, 2, 3, 4, 5, 6, 7].map(k => { const a = k * 0.785, x = Math.cos(a), y = Math.sin(a); return C(new THREE.ConeGeometry(0.7, 5, 5), 0xc79a3a, x * 3.4, y * 3.4, 0, [0, 0, a - Math.PI / 2]); })]
};
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const BRINGS = []; for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; scene.add(m); BRINGS.push({ m, age: 9 }); }
let bringI = 0;
function bossRing(at) { const r = BRINGS[bringI++ % BRINGS.length]; r.age = 0; r.m.position.copy(at); r.m.lookAt(ship.pos); r.m.visible = true; }       // a shockwave ring that spreads from the boss as it attacks
function projMesh(kind) { return finishMesh(cachedMerge('bp|' + kind, projGeo[kind], true), U); }
const toWorld = (m, x, y, z, out) => out.set(M(x), M(y), M(z)).applyMatrix4(m);       // boss-local metres -> world position
let bossBanner = -1e9; const bossFx = { pos: new V3() };

function mkSection(sec, US) {                                                          // one animatable part: geometry re-centred on its pivot, the mesh sits at the pivot
  const m = mergeParts(sec.parts, true), pv = sec.pivot, t = [-M(pv[0]), -M(pv[1]), -M(pv[2])]; m.g.translate(...t); if (m.eg) m.eg.translate(...t);
  const b = finishMesh(m, US); b.grp.position.set(M(pv[0]), M(pv[1]), M(pv[2])); return b;
}
// a white border round every target (the Kessler's debris and the pieces of the debris round): an inverted-hull outline, a slightly bigger white copy drawn from the inside
const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });
function addOutline(grp, k) { grp.traverse(m => { if (m.isMesh && !m.userData.outl) { const o = new THREE.Mesh(m.geometry, OUTLINE_MAT); o.scale.setScalar(k || 1.09); o.userData.outl = true; m.userData.outl = true; m.add(o); } }); }
// everything left floating (the pieces you did not deal with, and the stray chunks) is dragged into the Kessler as it arrives, and each piece becomes shield: leaving debris behind makes it stronger
function pullDebris(dt) {
  const k = clamp((B.t - 0.8) / 2.5, 0, 1), sink = B.sink || B.pos;
  for (const p of ALIVE) {
    if (!p.alive) continue; const d = bv1.subVectors(sink, p.pos), L = d.length();
    if (L < 55) { p.alive = false; scene.remove(p.mesh); burst(p.pos, 30, 26, true); B.shield += 3; B.shieldMax = Math.max(B.shieldMax, B.shield); shakeAmp = Math.max(shakeAmp, 6); ship.shake = Math.max(ship.shake, 0.6); if (typeof sndTone === 'function' && sndOk()) sndTone(SND.ctx.currentTime, 240 + rand() * 200, 60, 0.3, 0.09, 'sine'); continue; }
    d.divideScalar(L); const tang = bv2.crossVectors(d, B.root.up).normalize();                                          // it falls in along a spiral, faster and faster the closer it gets, tumbling and stretching into streaks
    p.offVel.addScaledVector(d, (130 + 360 * (1 - Math.min(1, L / 600))) * k * dt).addScaledVector(tang, 70 * k * dt); p.mesh.rotation.x += dt * (4 + 40 / Math.max(1, L / 50)); p.mesh.rotation.y += dt * 3;
    const st = 1 + 1.8 * (1 - Math.min(1, L / 260)); p.s0 = p.s0 || p.mesh.scale.clone(); p.mesh.scale.set(p.s0.x, p.s0.y, p.s0.z * st);
    if (rand() < dt * 30) burst(p.pos, 2, 8, true);
  }
  if (ALIVE.some(p => p.alive) || (typeof FR !== 'undefined' && FR.on)) shakeAmp = Math.max(shakeAmp, 1.6 + 3.2 * k);
}
function spawnBoss() {
  const fw = new V3(0, 0, -1).applyQuaternion(ship.q);
  const posW = ship.pos.clone().addScaledVector(fw, 250).setLength(ship.pos.length());
  const qi = bq.copy(envQ).invert(), velW = new V3().crossVectors(N0, posW).normalize();
  const posIn = posW.clone().applyQuaternion(qi), velIn = velW.applyQuaternion(qi), n = new V3().crossVectors(posIn, velIn).normalize(), u = posIn.clone().normalize(), v = new V3().crossVectors(n, u).normalize();
  const root = new THREE.Group(), S = bossSections(), body = mkSection(S.body, U), head = mkSection(S.head, U), eyes = mkSection(S.eyes, U), halo = mkSection(S.halo, U), wL = mkSection(S.wingL, U), wR = mkSection(S.wingR, U);
  root.add(body.grp, head.grp, halo.grp, wL.grp, wR.grp); head.grp.add(eyes.grp); eyes.grp.position.set(0, 0, 0);
  eyes.mats.forEach(m => m.uniforms.uFlash.value = 1);
  const mats = [...body.mats, ...head.mats, ...halo.mats, ...wL.mats, ...wR.mats], beadMeshes = [];
  for (let k = 0; k < BEAD_N; k++) { const bd = finishMesh(cachedMerge('sat|bead', SAT_PARTS.bead, true), U); root.add(bd.grp); beadMeshes.push({ grp: bd.grp, mats: bd.mats, hp: BEAD_HP, alive: true, flash: 0 }); }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff7a3a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); glow.scale.setScalar(M(330)); glow.position.set(0, M(92), M(26)); root.add(glow);   // the halo's glow
  root.scale.setScalar(BOSS_X * 0.4); scene.add(root);
  B = { root, parts: { head: head.grp, halo: halo.grp, wingL: wL.grp, wingR: wR.grp, eyes: eyes.mats }, mats, beads: beadMeshes, u, v, r: posIn.length(), phi: 0, off: new V3(), offVel: new V3(), pos: posW.clone(), t: 0, state: 'intro', phase: 1, beadsLeft: BEAD_N,
    glow, banner: null, beatT: 0, heartHp: bd(HEART_HP), heartMax: bd(HEART_HP), atkT: 5, tele: null, flash: 0, heartFlash: 0, dieT: 0, atkN: 0, bodyMsgT: 0, timers: [], beam: null, lunge: null, beamCd: 0, spread: 0, haloSpd: 0.25 };
  { const hm = finishMesh(cachedMerge('sat|heart', SAT_PARTS.heart, true), U); hm.grp.position.set(M(HEART.x), M(HEART.y), M(HEART.z)); hm.grp.visible = false; root.add(hm.grp); B.heartMesh = hm.grp; B.heartMats = hm.mats; B.heartShow = 0; }   // the heart: hidden until the beads are broken
  B.beads.forEach(bd => addOutline(bd.grp, 1.1));
  { const SZ = [1.5, 0.7, 1.15, 0.85, 1.55, 0.75, 1.0, 0.9]; B.beads.forEach((bd, k) => { bd.size = SZ[k % SZ.length]; bd.hp = Math.round(BEAD_HP * bd.size * 0.9); bd.grp.scale.setScalar(0.001); bd.grp.visible = false; }); }       // big and small lumps: the big ones take more shots
  { const dark = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,.92)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: dark, transparent: true, depthWrite: false })), disc = new THREE.Mesh(new THREE.RingGeometry(0.55, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), disc2 = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    B.hole = new THREE.Group(); B.hole.add(core, disc, disc2); B.hole.core = core; B.hole.disc = disc; B.hole.disc2 = disc2; scene.add(B.hole); }   // the black hole it makes as it arrives
  B.introOff = new V3(0, 1, 0).applyQuaternion(ship.q).multiplyScalar(760); B.shield = 0; B.shieldMax = 12; B.off.copy(B.introOff);
  bossPlace(0); bossFx.pos.copy(B.pos);
  darkTarget = 0; B.mode = ''; B.modeT = 0; B.glowC = new THREE.Color(0xffd060); B.glowO = new THREE.Color(0xff7a3a);   // it arrives lit like a small gold sun; the eclipse (only your lamp, its glow and its fire light the scene) closes in as it settles
  say(BOSS_NAME, 4200); bossBanner = performance.now(); ship.shake = 1.2; stopT = 0.25; shakeAmp = 6; B.banner = { text: BOSS_NAME, sub: 'KEEPER OF THE DEAD ORBIT', t: performance.now(), long: true };
}
const BAND = { 1: [190, 290], 2: [140, 230], 3: [95, 180] };
function bossPlace(dt) {
  B.phi += Math.sqrt(GM / (B.r * B.r * B.r)) * dt;
  B.pos.copy(B.u).multiplyScalar(Math.cos(B.phi) * B.r).addScaledVector(B.v, Math.sin(B.phi) * B.r).applyQuaternion(envQ);
  B.off.addScaledVector(B.offVel, dt); B.pos.add(B.off);
  const minR = R + 100;                                                                      // the body hangs ~75 units below its centre: keep the whole of it above the atmosphere, and let it pass through everything else
  if (B.pos.length() < minR) { tmp.copy(B.pos).setLength(minR).sub(B.pos); B.pos.add(tmp); B.off.add(tmp); const up = bv3.copy(B.pos).normalize(), vr = B.offVel.dot(up); if (vr < 0) B.offVel.addScaledVector(up, -vr); }
  bossHittables(); const minD = hBody.radius * 1.4 + 30, band = [Math.max(BAND[B.phase][0], minD + 25), Math.max(BAND[B.phase][1], minD + 130)];   // never closer than its own body plus a margin
  const toShip = bv1.subVectors(ship.pos, B.pos), d = toShip.length();
  if (B.strafeT === undefined) { B.strafeT = 1.5; B.strafeDir = 1; B.dashT = 7; B.dash = null; B.dodgeCd = 0; }
  B.dodgeCd = Math.max(0, B.dodgeCd - dt);
  if (B.state === 'fight' && B.mode === 'parry' && !B.dash && !B.tele && !B.beam && !(B.lunge && B.lunge.state === 'go') && B.dodgeCd <= 0 && B.shotT && performance.now() - B.shotT < 260 && rand() < dt * 4.5) {      // it dodges your fire: a quick sidestep across the line of fire
    const side = new V3().crossVectors(B.shotDir, B.root.up).normalize(); B.dash = { t: 0.5, v: side.multiplyScalar((rand() < 0.5 ? -1 : 1) * 210) }; B.dodgeCd = 2.6 - 0.35 * B.phase; bossRing(B.pos);
  }
  if (B.lunge && B.lunge.state === 'go') { /* the lunge sets its own velocity */ }
  else if (B.beam && B.beam.state === 'fire') B.offVel.multiplyScalar(Math.exp(-6 * dt));                // it plants itself while the beam fires
  else if (B.state === 'dying') { B.offVel.multiplyScalar(Math.exp(-2 * dt)); B.offVel.addScaledVector(bv3.copy(B.pos).normalize(), -22 * dt); }      // it sags towards the Earth as it dies
  else {                                                                                             // it keeps its range, CIRCLES you, and now and then dashes to flank you
    const dirTo = bv2.copy(toShip).divideScalar(Math.max(d, 1)), want = new V3(), mode = B.state === 'fight' ? B.mode : '', holdD = Math.max(band[0], minD + 22);
    if (mode === 'chase') want.copy(dirTo).multiplyScalar(clamp((d - holdD) * 1.6, 0, 125));                                   // it comes for you: back away
    else if (mode === 'hold') want.copy(dirTo).multiplyScalar(clamp((d - holdD) * 1.8, -50, 70)).addScaledVector(ship.vel, 0.85);   // it hangs in front of you, heart on show
    else if (mode === 'retreat') want.copy(dirTo).multiplyScalar(-78);
    else {
    if (d > band[1]) want.copy(dirTo).multiplyScalar(clamp(36 + (d - band[1]) * 0.7 + ship.vel.length() * 0.9, 36, 150));      // chases: faster than you can run, and faster the further you get
    else if (d < band[0]) want.copy(dirTo).multiplyScalar(-34);                                                                // backs off when you are too close
    if (B.state === 'fight') {
      const side = new V3().crossVectors(dirTo, B.root.up).normalize();
      if ((B.strafeT -= dt) <= 0) { B.strafeDir = rand() < 0.5 ? -1 : 1; B.strafeT = 1.8 + rand() * 2.4; }
      want.addScaledVector(side, B.strafeDir * (B.mode === 'shoot' ? 9 : 16 + 6 * B.phase)).addScaledVector(B.root.up, Math.sin(B.t * 0.8) * (B.mode === 'shoot' ? 6 : 12));        // circling a little, and drifting up and down
      if (B.mode === 'parry' && !B.dash && !B.tele && (B.dashT -= dt) <= 0) { B.dash = { t: 0.7, v: side.clone().multiplyScalar(B.strafeDir * 190).addScaledVector(dirTo, 30) }; B.dashT = Math.max(3.5, 9.5 - 2 * B.phase) + rand() * 3; bossRing(B.pos); say('IT IS FLANKING', 900); }
      if (B.dash) { want.copy(B.dash.v); if ((B.dash.t -= dt) <= 0) B.dash = null; }
    }
    }
    B.offVel.lerp(want, 1 - Math.exp(-dt * (B.dash ? 8 : 2.5)));
  }
  const bob = Math.sin(B.t * 0.9) * 3;
  B.root.position.copy(B.pos).addScaledVector(bNull.copy(B.pos).normalize(), bob); B.root.up.copy(B.pos).normalize(); B.root.lookAt(bv2.copy(B.pos).multiplyScalar(2).sub(ship.pos));   // up is away from Earth, face the ship (model faces -z)
  if (B.roll) B.root.rotateZ(B.roll);
  B.root.updateMatrixWorld(true);
  bossKeepAway(dt);
}
// If the ship and the boss's body overlap (a lunge, or flying into it) the ship is eased out and the boss gives way and stops closing in: you are never left inside it.
function bossKeepAway(dt) {
  if (!B || B.state === 'dying') return;
  const c = hBody.pos, minD = hBody.radius * 1.4 + 30; tmp.subVectors(ship.pos, c); const d = tmp.length(); if (d >= minD) return;
  const n = tmp.divideScalar(Math.max(d, 1e-3)), over = minD - d;
  ship.pos.addScaledVector(n, over * Math.min(1, dt * 6)); const vn = ship.vel.dot(n); if (vn < 10) ship.vel.addScaledVector(n, 10 - vn);
  B.off.addScaledVector(n, -over * Math.min(1, dt * 3) * 0.6); const bv = B.offVel.dot(n); if (bv > 0) B.offVel.addScaledVector(n, -bv);
}
// ---- things the cannons can hit
const hHeart = { name: 'HEART', radius: 0, pos: new V3(), prio: 1 }, hBody = { name: 'BODY', radius: 0, pos: new V3(), prio: 0 };
function bossHittables() {
  if (!B || B.state === 'dying') return [];
  const out = [], m = B.root.matrixWorld;
  toWorld(m, HEART.x, HEART.y, HEART.z, hHeart.pos); hHeart.radius = M(HEART.r) * BOSS_X * 0.9 * B.root.scale.x / BOSS_X; hHeart.hit = hitHeart; out.push(hHeart);
  B.beads.forEach((b, k) => { if (!b.alive || !b.grp.visible) return; b.grp.getWorldPosition(b.pos || (b.pos = new V3())); b.radius = M(10) * B.root.scale.x * (b.size || 1) * 1.1; b.name = 'BEAD'; b.hit = d => hitBead(b, d); b.prio = 1; out.push(b); });
  for (const p of BP) if (!p.returned) out.push(p);
  hBody.pos.copy(B.pos).addScaledVector(bNull.copy(B.root.up), M(20) * B.root.scale.x); hBody.radius = M(70) * B.root.scale.x; hBody.hit = hitBody; out.push(hBody);
  return out;
}
function hitBead(b, d) {
  sfxBeadHit(b.hp - d <= 0);
  if (B.shield > 0) { const a = Math.min(B.shield, d); B.shield -= a; d -= a; b.flash = 1; burst(b.pos, 6, 8, false); if (d <= 0) return; }   // the debris it swallowed soaks up the first hits
  b.hp -= d; b.flash = 1; burst(b.pos, 6, 8, false);
  if (b.hp > 0) return;
  b.alive = false; b.grp.visible = false; B.beadsLeft--; burst(b.pos, 40, 16, true); coinsRun += 15; ship.shake = Math.max(ship.shake, 0.3);
  if (B.beadsLeft === 0) { B.phase = 2; B.mode = 'chase'; B.modeT = 3.6; sfxBell(1); sfxKesslerCharge(); B.atkT = 1.8; B.tele = null; B.haloSpd = 0.7; stopT = 0.3; ship.shake = 1; shakeAmp = 7; say('HEART OPEN!', 1800); } else say('A BEAD OF THE ROSARY BREAKS. ' + B.beadsLeft + ' LEFT', 1600);
}
function hitHeart(d) {
  if (B.beadsLeft > 0) { burst(hHeart.pos, 4, 5, false); sfx('heartHit', 0.9); B.bodyMsgT <= 0 && (say('THE ROSARY SHIELDS THE HEART. BREAK THE BEADS.', 2000), B.bodyMsgT = 2.5); return; }
  if (B.state === 'intro') return;
  if (B.mode === 'hold') d *= 2;                                                                    // when it hangs its heart in front of you, every hit counts double
  B.heartHp -= d; B.heartFlash = 1; bloodBurst(hHeart.pos, 22, 13); if (B.heartShow > 0.5) spawnBlood(1, false); sfx('heartHit', clamp(B.heartHp / B.heartMax, 0, 1));
  if (B.heartHp <= B.heartMax / 2 && B.phase === 2) { B.phase = 3; B.atkT = 1.0; B.tele = null; B.haloSpd = 1.6; stopT = 0.4; shakeAmp = 9; B.banner = { text: 'PHASE III', sub: 'THE LAMENTATION', t: performance.now() }; say('THE LAMENTATION BEGINS', 3000); ship.shake = 1.4; }
  if (B.heartHp <= 0) bossDie();
}
function hitBody(d) { burst(hBody.pos.clone().addScaledVector(fwdV, -M(60) * BOSS_X), 3, 4, false); if (B.bodyMsgT <= 0) { say('THE VEIL HOLDS. AIM AT THE HEART.', 1500); B.bodyMsgT = 3; } }
function bossDie() {
  if (B && B.epic) { B.epic.stop(); B.epic = null; }
  B.state = 'dying'; B.dieT = 0; B.tele = null; B.beam = null; B.lunge = null; B.timers.length = 0; for (const p of BP) scene.remove(p.mesh); BP.length = 0;
  say('THE RELIQUARY FALLS SILENT', 4000); coinsRun += 300; ship.shake = 1; bloodBurst(hHeart.pos, 120, 26); sfx('heartDie');
}
// ---- attacks
const K3 = { shard: [1, 4.4, 6, 'SPIKE', 1.7], censer: [4, 8, 24, 'CENSER', 1.4], hurl: [9, 10, 30, 'WRECKAGE', 3.0], wisp: [2, 5, 16, 'WISP', 1.8], chunk: [7, 10, 24, 'DEBRIS', 2.6], dodge: [999, 8, 28, 'BOULDER', 2.8], star: [999, 10, 20, 'STAR', 2.6] };      // smaller, so nothing fills the screen   // [hp, hit radius, damage, name, drawn scale]: about 1.7x bigger than before, so you can see them coming and they are harder to slip past
function shootProj(kind, from, dir, speed) {
  const b = projMesh(kind), k3 = K3[kind], pr = { kind, mesh: b.grp, mats: b.mats, pos: from.clone(), vel: dir.clone().setLength(kind === 'dodge' ? speed : speed * 1.15 * (1 + 0.4 * ((B.rage || 1) - 1))), hp: k3[0], hp0: k3[0], radius: k3[1], dmg: k3[2], life: kind === 'wisp' ? 14 : 16, flash: 0, name: k3[3], prio: 2, spin: rand() * 6, returned: false };
  pr.hit = d => { pr.hp -= d; pr.flash = 1; burst(pr.pos, 4, 6, false); if (pr.hp <= 0) killProj(pr, true); };
  b.grp.scale.setScalar(k3[4]); b.grp.position.copy(from); scene.add(b.grp); BP.push(pr); return pr;
}
function killProj(p, shot) {
  scene.remove(p.mesh); const i = BP.indexOf(p); if (i >= 0) BP.splice(i, 1); burst(p.pos, p.kind === 'hurl' ? 80 : p.kind === 'censer' ? 50 : p.kind === 'wisp' ? 24 : 14, p.kind === 'hurl' ? 24 : p.kind === 'censer' ? 18 : 9, true);
  if (shot) coinsRun += p.kind === 'censer' || p.kind === 'hurl' ? 8 : p.kind === 'wisp' ? 3 : 1;
}
function muzzle(out) { return toWorld(B.root.matrixWorld, 0, 70, -30, out); }                  // the halo's centre-front: where spikes leave from
const eyePos = out => toWorld(B.root.matrixWorld, 0, 94, -18, out);
const later_b = (t, fn) => B.timers.push({ t, fn });
function aimFrom(from, lead) { const d = new V3().subVectors(ship.pos, from); if (lead) d.addScaledVector(ship.vel, d.length() / 60); return d.normalize(); }
// thrown things must be on your screen: if the Kessler is not in front of you, they start from a point ahead of the ship inside the view instead, and they home on you so they stay in view as they come
function visFrom(from) {
  const fw = new V3(0, 0, -1).applyQuaternion(ship.q), rt = new V3(1, 0, 0).applyQuaternion(ship.q), up = new V3(0, 1, 0).applyQuaternion(ship.q), d = new V3().subVectors(from, ship.pos);
  if (d.length() > 1 && d.angleTo(fw) < 0.7) return from;
  return ship.pos.clone().addScaledVector(fw, 200).addScaledVector(rt, (rand() - 0.5) * 140).addScaledVector(up, (rand() - 0.5) * 70);
}
function bossAttack(kind) {
  sfxBossAttack(kind);
  const from = visFrom(muzzle(new V3())), aim = aimFrom(from), ph = B.phase;
  if (kind === 'tithe') {                                                                       // a fan of spikes
    const n = ph === 3 ? 8 : ph === 2 ? 6 : 5, right = new V3().crossVectors(aim, B.root.up).normalize(), up = new V3().crossVectors(right, aim).normalize();
    for (let k = 0; k < n; k++) { const a = (k - (n - 1) / 2) * 0.07, row = (k % 2) * 0.05; shootProj('shard', from, aim.clone().addScaledVector(right, a).addScaledVector(up, row).normalize(), 48 + (k % 3) * 5); }
  } else if (kind === 'stream') {                                                               // a rapid stream, each spike aimed afresh: ten chances to parry, if you keep still enough to
    for (let k = 0; k < (ph === 3 ? 8 : 6); k++) later_b(k * (ph === 3 ? 0.2 : 0.28), () => { const f = muzzle(new V3()), a = aimFrom(f, true); a.x += (rand() - 0.5) * 0.04; a.y += (rand() - 0.5) * 0.04; shootProj('shard', f, a.normalize(), 56); });
  } else if (kind === 'halo') {                                                                 // a ring of spikes peels off the halo, then all turn on you
    const right = new V3().crossVectors(aim, B.root.up).normalize(), up = new V3().crossVectors(right, aim).normalize(), n = ph === 3 ? 10 : 8;
    for (let k = 0; k < n; k++) { const a = k / n * 6.283, off = right.clone().multiplyScalar(Math.cos(a) * 34).addScaledVector(up, Math.sin(a) * 34); later_b(k * 0.05, () => { const f = muzzle(new V3()).add(off); shootProj('shard', f, aimFrom(f), 50); }); }
  } else if (kind === 'wisps') {                                                                // homing wisps: they curve after you
    const right = new V3().crossVectors(aim, B.root.up).normalize(); const n = ph === 3 ? 5 : 3;
    for (let k = 0; k < n; k++) { const f = from.clone().addScaledVector(right, (k - (n - 1) / 2) * 30); shootProj('wisp', f, aim.clone().addScaledVector(right, (k - (n - 1) / 2) * 0.3).normalize(), 34); }
  } else if (kind === 'spiral') {                                                               // a spiral of spikes: each one turns a little further round the aim, so the gaps keep moving
    const n = ph === 3 ? 14 : 10;
    for (let k = 0; k < n; k++) later_b(k * 0.1, () => { const f = muzzle(new V3()), a = aimFrom(f).clone(), right = new V3().crossVectors(a, B.root.up).normalize(), up = new V3().crossVectors(right, a).normalize(), ang = k * 0.72, rad = 0.05 + 0.1 * (k / n);
      shootProj('shard', f, a.addScaledVector(right, Math.cos(ang) * rad).addScaledVector(up, Math.sin(ang) * rad).normalize(), 46); });
  } else if (kind === 'barrage') {                                                              // three big chunks of wreckage in quick succession
    for (let k = 0; k < (ph === 3 ? 4 : 3); k++) later_b(k * 0.45, () => { const f = muzzle(new V3()), a = aimFrom(f).clone(); a.x += (rand() - 0.5) * 0.06; a.y += (rand() - 0.5) * 0.06; shootProj('hurl', f, a.normalize(), 30); });
  } else if (kind === 'chunks') {                                                               // SHOOT turn: one, two or three big chunky lumps, one after another, each aimed at you afresh
    const n = 1 + Math.floor(rand() * 3); for (let k = 0; k < n; k++) later_b(k * 0.8, () => { const f = visFrom(muzzle(new V3())), a = aimFrom(f).clone(); shootProj('chunk', f, a.normalize(), 33); });
  } else if (kind === 'dodge') {                                                                // DODGE turn: one huge boulder flying in from the left or the right, aimed at where you are NOW and not steered: slide out of its way (A / D)
    const fw = new V3(0, 0, -1).applyQuaternion(ship.q), rt = new V3(1, 0, 0).applyQuaternion(ship.q), side = rand() < 0.5 ? -1 : 1, f = ship.pos.clone().addScaledVector(fw, 230).addScaledVector(rt, side * 70), a = new V3().subVectors(ship.pos, f).normalize();                    // it appears in view, a little to the left or the right, and flies at where you are
    const pr = shootProj('dodge', f, a, 26); pr.life = 12; B.dodgeSide = side;
  } else if (kind === 'spikes') {                                                               // PARRY turn: three to five spiked stars arrive from different directions all round you (never stacked), one after another
    const n = 3 + Math.floor(rand() * 2), fw = new V3(0, 0, -1).applyQuaternion(ship.q), rt = new V3(1, 0, 0).applyQuaternion(ship.q), up = new V3(0, 1, 0).applyQuaternion(ship.q), spots = [[-95, 25], [95, -15], [0, 45], [-45, -40], [50, 38]].sort(() => rand() - 0.5);
    for (let k = 0; k < n; k++) later_b(k * 0.45, () => { const [lx, ly] = spots[k], f = ship.pos.clone().addScaledVector(fw, 200).addScaledVector(rt, lx).addScaledVector(up, ly), a = new V3().subVectors(ship.pos, f).normalize(); shootProj('star', f, a, 40); sfxBossAttack('spikes'); });          // all in your view, from different places (up, down, left, right), never stacked
  } else if (kind === 'hurl') shootProj('hurl', from, aim, 28);
  else if (kind === 'censer') { const n = ph === 3 ? 2 : 1; for (let k = 0; k < n; k++) { const off = new V3().crossVectors(aim, B.root.up).normalize().multiplyScalar((k - (n - 1) / 2) * 60); shootProj('censer', from.clone().add(off), aim.clone().add(off.clone().multiplyScalar(-0.002)).normalize(), 24); } }
  else if (kind === 'beam') {                                                                   // a beam sweeps across where you were: lock-on line first, then the sweep
    const f = eyePos(new V3()), a = aimFrom(f), right = new V3().crossVectors(a, B.root.up).normalize(), sg = rand() < 0.5 ? 1 : -1;
    B.beam = { state: 'warn', t: 0, warn: 1.0, fire: ph === 3 ? 1.7 : 1.3, sg, A: a.clone(), Bd: a.clone() };
  } else if (kind === 'lunge') { B.lunge = { state: 'go', t: 0, dir: aimFrom(B.pos).clone(), hit: false }; B.offVel.copy(B.lunge.dir).multiplyScalar(120); ship.shake = Math.max(ship.shake, 0.6); }
  burst(from, 30, 12, true); bossRing(from); ship.shake = Math.max(ship.shake, 0.3);
}
const PARRY_LIST = { 1: ['spikes'], 2: ['spikes'] };      // a parry turn is only the spiked stars: no beams, no charges, the Kessler keeps its distance    // what it throws in a PARRY turn: aimed straight at you
function bossNextMode() {
  if (BP.some(q => !q.returned) && (B.modeWaited = (B.modeWaited || 0) + 1) < 40) { B.modeT = 0.4; return; }                // one thing at a time: the next turn starts once nothing from this one is still in the air
  B.modeWaited = 0;
  if (B.beadsLeft > 0) { { const order = ['shoot', 'parry', 'dodge'], i = order.indexOf(B.mode); B.mode = order[(i + 1) % 3]; } B.modeT = (B.mode === 'shoot' ? 14 : 10) / Math.pow(B.rage, 0.3); ship.hull = Math.min(100, ship.hull + 8); B.promptT = performance.now(); B.atkT = B.mode === 'shoot' ? 1.5 : B.mode === 'dodge' ? 1.2 : 1.0; }
  else { const order = ['chase', 'hold', 'retreat', 'parry'], i = order.indexOf(B.mode); B.mode = order[(i + 1) % 4]; B.modeT = { chase: 3.6, hold: 6.5, retreat: 3.2, parry: 6.5 }[B.mode]; if (B.mode === 'parry') B.atkT = 1.5; if (B.mode === 'chase') sfxKesslerCharge(); else if (B.mode === 'hold') sfxBell(0.9); B.promptT = performance.now(); }
  B.tele = null; B.dash = null;
}
const ATTACKS = { 1: ['tithe', 'spiral', 'stream', 'hurl', 'halo', 'tithe', 'barrage'], 2: ['stream', 'wisps', 'spiral', 'beam', 'barrage', 'halo', 'censer', 'tithe', 'lunge'], 3: ['beam', 'spiral', 'wisps', 'barrage', 'lunge', 'stream', 'halo', 'beam', 'hurl', 'tithe', 'lunge'] };
const TELE = { dodge: 1.0, chunks: 0.9, spikes: 0.9, tithe: 0.8, stream: 0.7, halo: 0.9, wisps: 0.9, censer: 1.0, hurl: 1.3, beam: 0.5, lunge: 0.9, spiral: 0.9, barrage: 1.1 };
const CADENCE = { 1: 1.6, 2: 1.2, 3: 0.75 };
function updateBoss(dt) {
  if (!B) return;
  { const hpF = B.beadsLeft > 0 ? 0.5 + 0.5 * B.beadsLeft / BEAD_N : 0.5 * Math.max(0, B.heartHp / B.heartMax); B.rage = 1 + 0.8 * (1 - hpF); }                  // the closer it is to dying, the faster and the more often it attacks
  B.t += dt; B.bodyMsgT = Math.max(0, B.bodyMsgT - dt); B.beamCd = Math.max(0, B.beamCd - dt);
  // ---- the boss itself: rises at the start, then every part moves
  const intro = B.state === 'intro', rise = intro ? 0.4 + 0.6 * (1 - Math.pow(1 - Math.min(1, B.t / 13), 3)) : 1; B.root.scale.setScalar(BOSS_X * rise * 1.3);
  if (intro) {                                                                                       // the entrance: it comes down from above the screen, shining like a gold sun, and pulls everything left in the sky into itself; the ship is pulled a little too
    const e = clamp(B.t / 13, 0, 1), ee = 1 - Math.pow(1 - e, 3), e2 = clamp(B.t / 16, 0, 1); B.off.copy(B.introOff).multiplyScalar(1 - ee); B.offVel.set(0, 0, 0); pullDebris(dt);
    if (!B.suckSnd && B.t > 0.2) { B.suckSnd = true; sfxSuck(); }
    B.sink = (B.sink || new V3()).copy(B.pos).addScaledVector(bv1.subVectors(ship.pos, B.pos).normalize(), M(150) * B.root.scale.x);                                    // the black hole sits in front of the Kessler: everything is pulled INTO IT, not into the body
    if (B.hole) { const h = B.hole, hk = clamp(B.t / 3, 0, 1) * (1 - clamp((B.t - 13) / 3, 0, 1)); h.position.copy(B.sink); h.visible = hk > 0.01; h.core.scale.setScalar(M(190) * hk); h.disc.scale.setScalar(M(150) * hk); h.disc2.scale.setScalar(M(115) * hk); h.disc.lookAt(ship.pos); h.disc2.lookAt(ship.pos); h.disc.rotateZ(B.t * 0.02); h.disc2.rotateZ(-B.t * 0.03); h.disc.material.opacity = 0.8 * hk; h.disc2.material.opacity = 0.6 * hk; }
    B.beads.forEach((bd, k) => { const u = clamp((B.t - (3 + k * 1.0)) / 1.2, 0, 1); if (u > 0 && !bd.shown) { bd.shown = true; bd.grp.visible = true; burst(bd.pos || B.pos, 24, 18, true); shakeAmp = Math.max(shakeAmp, 3); if (typeof sndTone === 'function' && sndOk()) sndTone(SND.ctx.currentTime, 90 + k * 18, 55, 0.35, 0.12, 'sine'); } if (bd.shown) bd.grp.scale.setScalar(Math.max(0.001, u * bd.size)); });                  // the swallowed debris forms into its body, one lump at a time
    if (!B.bell1 && B.t > 5) { B.bell1 = true; sfxBell(0.8); }
    B.glow.material.color.copy(B.glowC).lerp(B.glowO, e2); B.glow.material.opacity = 0.95 - 0.45 * e2; B.glow.scale.setScalar(M(330) * (1 + 2.4 * (1 - e2) * (1 - e2))); darkTarget = 0.85 * clamp((B.t - 8) / 7, 0, 1);
    B.flash = 1.1 * (1 - e2) + 0.12;                                                                  // the body shines gold, then dims
    const pk = clamp((B.t - 2.5) / 5, 0, 1), dirB = bv1.subVectors(B.sink || B.pos, ship.pos), dB = dirB.length(); if (pk > 0) { dirB.divideScalar(dB); ship.vel.addScaledVector(dirB, (dB > 120 ? 22 : 5) * pk * dt); { const toK = bv2.subVectors(B.pos, ship.pos), dK = toK.length(); if (dK > 210) ship.pos.addScaledVector(toK.divideScalar(dK), (14 + 0.05 * (dK - 210)) * pk * dt); } const ang = Math.acos(clamp(dirB.dot(fwdV.set(0, 0, -1).applyQuaternion(ship.q)), -1, 1)); if (ang > 0.35 && B.t > 7) { qa.setFromUnitVectors(fwdV, dirB); _asQ.identity().slerp(qa, Math.min(1, 0.22 * pk * dt / ang)); ship.q.premultiply(_asQ); } }   // just enough of a pull to bring it into frame
    if (B.t >= 9 && !B.roared) { B.roared = true; sfxKesslerRoar(); sfxBell(1.0); shakeAmp = Math.max(shakeAmp, 6); ship.shake = Math.max(ship.shake, 0.8); }                    // up close it screams, heart on show: it does not hurt you yet
  }
  if (B.state !== 'dying' && B.t > 1.5) { B.aliveT = (B.aliveT === undefined ? 2.5 : B.aliveT) - dt; if (B.aliveT <= 0) { B.aliveT = 3.5 + rand() * 5; sfxAlive(); } if (B.state === 'fight' && (B.ringT = (B.ringT || 2) - dt) <= 0) { B.ringT = 3 + rand() * 2.5; bossRing(B.pos); } }   // it breathes, groans and pulses, so it feels alive and enormous
  bossPlace(dt);
  const P = B.parts, local = B.root.worldToLocal(bv3.copy(ship.pos)), yaw = clamp(Math.atan2(-local.x, -local.z), -0.8, 0.8), pitch = clamp(Math.atan2(local.y - M(92), Math.hypot(local.x, local.z)), -0.3, 0.3);
  P.head.rotation.y += (yaw - P.head.rotation.y) * (1 - Math.exp(-dt * 3)); P.head.rotation.x += (-pitch * 0.5 - P.head.rotation.x) * (1 - Math.exp(-dt * 3));      // the head turns to watch you
  P.halo.rotation.z += dt * B.haloSpd * (B.tele ? 3 : 1);
  B.spread += ((B.phase === 3 ? 0.42 : B.phase === 2 ? 0.14 : 0) - B.spread) * (1 - Math.exp(-dt * 1.5)); const flap = Math.sin(B.t * 0.9) * 0.06 + B.spread;
  P.wingL.rotation.z = -flap; P.wingR.rotation.z = flap;                                                                                                        // wings rise and flex
  const beat = 0.5 + 0.5 * Math.sin(B.t * (B.phase === 3 ? 7 : 3.4)), eye = 0.65 + 0.35 * Math.sin(B.t * 2.3) + (B.tele ? 0.3 : 0);
  P.eyes.forEach(m => m.uniforms.uFlash.value = clamp(eye, 0, 1.3));
  if (B.heartMesh) {                                                                                 // the heart shows itself once the beads are gone, and beats lub-dub: faster in the last phase, with the sound on the same beat
    const rev = (B.beadsLeft === 0 && !B.heartDead) || (B.state === 'intro' && B.t > 7.5) ? 1 : 0; B.heartShow += (rev - B.heartShow) * (1 - Math.exp(-dt * 2.2));
    const per = B.phase === 3 ? 0.87 : 1.24, beating = B.heartShow > 0.5 && B.state === 'fight';
    if (B.beatT0 === undefined) B.beatT0 = B.t;
    if (beating && B.t - B.beatT0 >= per) { B.beatT0 = B.t; sndHeartBeat(B.phase === 3); if (B.heartHp < B.heartMax * 0.7) { bloodBurst(hHeart.pos, 4, 5); if (B.heartHp < B.heartMax * 0.35) spawnBlood(1, false); } }
    const tb = B.t - B.beatT0, bump = (x, c, w) => Math.exp(-Math.pow((x - c) / w, 2)), throb = beating ? bump(tb, 0.1, 0.06) + 0.6 * bump(tb, 0.34, 0.07) : 0;
    const sc = (0.35 + 1.55 * B.heartShow) * (1 + 0.16 * throb + 0.2 * B.heartFlash);
    B.heartMesh.visible = B.heartShow > 0.03; B.heartMesh.scale.setScalar(sc); B.heartMesh.rotation.y += dt * 0.3;
    for (const m of B.heartMats) m.uniforms.uFlash.value = clamp(0.05 + 0.2 * throb + B.heartFlash * 0.8, 0, 1.2);
  }

  B.beads.forEach((b, k) => { if (!b.alive) return; const a = B.t * (B.phase === 3 ? 0.7 : 0.4) + k / BEAD_N * Math.PI * 2; b.grp.position.set(Math.sin(a) * M(BEAD_R), M(HEART.y) + Math.cos(a) * M(BEAD_R) * 0.2, Math.cos(a) * M(BEAD_R)); b.grp.rotation.y += dt; b.flash = Math.max(0, b.flash - dt * 5); for (const m of b.mats) m.uniforms.uFlash.value = b.flash; });
  B.heartFlash = Math.max(0, B.heartFlash - dt * 4);
  { const g = B.glow, pulse = 0.5 + 0.5 * Math.sin(B.t * (B.phase === 3 ? 6 : 2.4)); g.material.opacity = (0.28 + 0.22 * pulse + (B.tele ? 0.25 : 0)) * rise; g.material.color.setHex(B.phase === 3 ? 0xff2a1a : B.phase === 2 ? 0xff5a2a : 0xff9a4a); }   // the halo glows, redder and faster as it weakens
  for (const r of BRINGS) { if (r.age > 1) { r.m.visible = false; continue; } r.age += dt * 1.6; r.m.scale.setScalar(8 + r.age * 190); r.m.material.opacity = 0.8 * (1 - r.age); }
  if (state === 'play' && rand() < 0.3) burst(toWorld(B.root.matrixWorld, (rand() - 0.5) * 70, (rand() - 0.45) * 190, (rand() - 0.5) * 40, bv1), 1, 5, true);   // embers drift off it
  { const blink = B.state === 'fight' && B.mode === 'shoot' ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(B.t * 8)) : 0.2;                    // its debris blinks when it is time to shoot it, and the heart blinks when it is open
    for (const bd of B.beads) { if (!bd.alive) continue; bd.flash = Math.max(0, bd.flash - dt * 4); const f = Math.max(blink, bd.flash); for (const m of bd.mats) m.uniforms.uFlash.value = f; }
    if (B.heartMats && B.heartShow > 0.5) { const hb = B.state === 'fight' && (B.mode === 'hold' || B.mode === 'chase') ? 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(B.t * 9)) : 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(B.t * 5)); for (const m of B.heartMats) m.uniforms.uFlash.value = Math.max(hb, B.heartFlash); } }
  B.beatT += dt * (B.phase === 3 ? 1.1 : 0); if (B.beatT > 1 && B.phase === 3) { B.beatT = 0; shakeAmp = Math.max(shakeAmp, 2.2); }                                          // its heart thuds through the cockpit
  // ---- state
  if (intro) { if (B.t > 16) { B.state = 'fight'; B.mode = 'shoot'; B.modeT = 13; if (B.hole) { scene.remove(B.hole); B.hole = null; } for (const bd of B.beads) { bd.shown = true; bd.grp.visible = bd.alive; bd.grp.scale.setScalar(bd.size || 1); } B.glow.material.color.copy(B.glowO); B.glow.material.opacity = 0.5; B.glow.scale.setScalar(M(330)); darkTarget = 0.85; magReset(); sfxBell(1.5); } }
  else if (B.state === 'fight' && state === 'play') {                                                // the fight is a sequence, never everything at once: SHOOT its debris, then PARRY what it throws, in a random order; once the heart is open it chases you (REVERSE), holds its heart in front of you (SHOOT), pulls back, throws
    if (!B.mode) { B.mode = 'shoot'; B.modeT = 13; }
    B.modeT -= dt; if (B.modeT <= 0) bossNextMode();
    if (B.mode === 'chase' && (B.contactT = (B.contactT || 0) - dt) <= 0 && B.pos.distanceTo(ship.pos) < hBody.radius * 1.5 + 40) { B.contactT = 1.3; ship.hull -= 2; ship.hurt = 1; ship.shake = Math.max(ship.shake, 0.8); sfx('hit'); }      // if it catches you it only hurts a little
    if (B.mode === 'parry') {
      B.atkT -= dt * BOSS_D;
      if (!B.tele && B.atkT <= 0 && !B.beam && !(B.lunge && B.lunge.state === 'go')) { const list = PARRY_LIST[B.beadsLeft > 0 ? 1 : 2], kd = list[B.atkN++ % list.length]; B.tele = { kind: kd, t: TELE[kd] * 0.7 / Math.sqrt(B.rage) }; if (kd === 'lunge' || kd === 'beam') sfxBossCue(kd); }
      if (B.tele) { B.tele.t -= dt; B.flash = Math.abs(Math.sin(B.tele.t * 14)) * 0.9; if (B.tele.t <= 0) { const kd = B.tele.kind; bossAttack(kd); B.tele = null; B.atkT = 4.6 / Math.sqrt(B.rage); B.flash = 0; } }
      else B.flash = Math.max(0, B.flash - dt * 3);
    } else if (B.mode === 'dodge') {                                                                    // DODGE turn: one boulder at a time, a few seconds apart
      B.atkT -= dt * BOSS_D; if (!B.tele && B.atkT <= 0 && !BP.some(q => q.kind === 'dodge')) B.tele = { kind: 'dodge', t: TELE.dodge * 0.9 };
      if (B.tele) { B.tele.t -= dt; B.flash = Math.abs(Math.sin(B.tele.t * 14)) * 0.7; if (B.tele.t <= 0) { bossAttack('dodge'); B.tele = null; B.atkT = 4.4 / Math.sqrt(B.rage); B.flash = 0; } } else B.flash = Math.max(0, B.flash - dt * 3);
    } else if (B.mode === 'shoot') {                                                                    // SHOOT turn: it throws one to three chunky lumps you can shoot down, and its glowing body debris is open to fire
      B.atkT -= dt * BOSS_D; if (!B.tele && B.atkT <= 0) B.tele = { kind: 'chunks', t: TELE.chunks * 0.7 / Math.sqrt(B.rage) };
      if (B.tele) { B.tele.t -= dt; B.flash = Math.abs(Math.sin(B.tele.t * 14)) * 0.6; if (B.tele.t <= 0) { bossAttack('chunks'); B.tele = null; B.atkT = (3.4 + rand() * 1.0) / Math.sqrt(B.rage); B.flash = 0; } } else B.flash = Math.max(0, B.flash - dt * 3);
    } else { B.tele = null; B.flash = Math.max(0, B.flash - dt * 3); B.atkT = Math.max(B.atkT, 0.9); }
  } else if (B.state === 'dying') {                                                                  // THE DEATH: 0 to 2.4 s the heart fails (weakening, uneven beats, blood leaking); at 2.4 s it bursts; the body convulses, the halo stops, the eyes go dark and it sags and rolls; at 5.6 s it comes apart
    B.dieT += dt; const T = B.dieT; if (!B.die) { B.die = { beat: 0, burst: false, rattle: false, scream: false, music: false, gone: false, s0: B.root.scale.x, wipe0: 5.2 }; if (povMode !== 1) setPov(1); BLOODFX.drops.length = 0; }   // the death is seen from outside, in the chase view: the blood lands on the lens
    P.halo.rotation.z += dt * Math.max(0, 3 - T * 1.2); B.flash = 0.2 + 0.18 * Math.sin(T * 13); ship.shake = Math.max(ship.shake, 0.22 + 0.18 * Math.sin(T * 9)); shakeAmp = Math.max(shakeAmp, T < 2.4 ? 1.2 : 3);
    for (const m of P.eyes) m.uniforms.uFlash.value = clamp(0.9 - T * 0.28, 0, 1);
    if (T < 2.4) {
      if (T >= B.die.beat) { sfx('deathBeat', 1.25 - T * 0.2); B.die.beat += 0.8 + T * 0.45; B.heartFlash = 1; bloodBurst(hHeart.pos, 20, 10); spawnBlood(2, false); }
      if (rand() < dt * 10) bloodBurst(hHeart.pos, 4, 6);
    } else if (!B.die.burst) {
      B.die.burst = true; B.heartDead = true; B.heartShow = 0; B.heartMesh.visible = false; bloodBurst(hHeart.pos, 340, 34); spawnGore(hHeart.pos, 28, 38); deathSplat(26); ship.shake = 1.6; stopT = 0.3; shakeAmp = 10; sfx('heartBurst');
    }
    if (T > 2.9 && !B.die.rattle) { B.die.rattle = true; sfx('deathRattle'); }
    if (T >= 2.5 && !B.die.scream) { B.die.scream = true; try { sfxDeathScream(); } catch (e) { console.error('scream failed', e); } }                         // the scream: about five seconds, ending in a sub-bass drop
    if (T >= 2.4 && T < 5.2 && rand() < dt * 13) deathSplat(1 + Math.floor(rand() * 2));                   // more blood lands on the lens while the heart's contents are thrown out
    if (T >= B.die.wipe0) wiperStep(B.die.wipe0, T);                                                       // then a wiper sweeps across: it clears an arc and leaves the rest
    if (T > 7.6 && !B.die.music) { B.die.music = true; sfxEndingMusic(); }                           // after the silence, the ending music
    if (T >= 2.4) { B.roll = (B.roll || 0) + dt * 0.1; if (rand() < dt * 14) { const p = toWorld(B.root.matrixWorld, (rand() - 0.5) * 60, (rand() - 0.3) * 160, (rand() - 0.5) * 30, new V3()); bloodBurst(p, 30, 20); if (rand() < 0.4) burst(p, 14, 16, true); } }
    if (T > 5.0 && !B.die.gone) {                                                                    // THE IMPLOSION: it spins up and is dragged, stretched, into a black point; gore and debris stream into it; the light dies; then one flash and three shockwaves
      const u = clamp((T - 5.0) / 2.6, 0, 1), e = u * u * (3 - 2 * u), k = Math.max(0.002, 1 - Math.pow(e, 0.75)), s0 = B.die.s0;
      B.root.scale.set(s0 * k * (1 - 0.35 * e), s0 * k * (1 - 0.35 * e), s0 * k * (1 + 1.3 * e)); B.root.rotation.y += dt * (2 + 26 * e); B.root.rotation.z += dt * 6 * e; shakeAmp = Math.max(shakeAmp, 2 + 5 * e); ship.shake = Math.max(ship.shake, 0.4 + 0.8 * e);
      if (!B.die.sucked) { B.die.sucked = true; sfxImplode(); B.die.core = (() => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0x000000 })), halo = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.5, 48), new THREE.MeshBasicMaterial({ color: 0xff7a3a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); const g = new THREE.Group(); g.add(m, halo); g.halo = halo; scene.add(g); return g; })(); }
      if (B.die.core) { const c = B.die.core; c.position.copy(B.pos); c.scale.setScalar(M(10) + M(90) * e); c.halo.lookAt(ship.pos); c.halo.rotateZ(T * 3); c.halo.material.opacity = 0.9 * (1 - 0.4 * e); }
      for (const gr of GORE) { tmp.subVectors(B.pos, gr.m.position); const L = tmp.length(); if (L > 5) gr.v.addScaledVector(tmp.divideScalar(L), 160 * e * dt); }                       // everything is dragged in
      darkTarget = 0.85 * (1 - 0.6 * e) + 0.95 * 0.0; if (rand() < dt * 40 * (1 - e)) burst(B.pos, 5, 20 * (1 - e) + 4, true); if (rand() < dt * 8) bloodBurst(B.pos, 20, 18);
      if (u >= 1) { B.die.gone = true; scene.remove(B.root); if (B.die.core) { scene.remove(B.die.core); B.die.core = null; } burst(B.pos, 320, 90, false); burst(B.pos, 160, 40, true); spawnGore(B.pos, 22, 70); shakeAmp = 12; stopT = 0.3; BLOODFX.flash = 0; BLOODFX.white = 1; sfxImplodeEnd();
        B.die.rings = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), new THREE.MeshBasicMaterial({ color: i === 0 ? 0xffffff : 0xffb060, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.position.copy(B.pos); m.lookAt(ship.pos); scene.add(m); return { m, t: -i * 0.25 }; }); } }
    if (B.die && B.die.rings) { for (const r of B.die.rings) { r.t += dt; if (r.t < 0) { r.m.visible = false; continue; } r.m.visible = true; const f = r.t / 1.6; r.m.scale.setScalar(M(30) + f * M(900)); r.m.material.opacity = clamp(0.9 * (1 - f), 0, 0.9); if (f >= 1 && r.m.parent) scene.remove(r.m); } }
    if (T > 10.4) { B = null; bossDone = true; darkTarget = 0; endGame('win'); return; }              // 5.6 s: it breaks up; 5.6 to 7.6 s: blood and silence; 7.6 s: the ending music; 9 s: the stars
  }
  for (const m of B.mats) m.uniforms.uFlash.value = Math.max(B.flash, B.heartFlash * 0.6, 0.1 * beat * (B.phase === 3 ? 1.5 : 0.6));
  // ---- queued shots (streams, halo rings)
  for (let i = B.timers.length - 1; i >= 0; i--) { const e = B.timers[i]; e.t -= dt; if (e.t <= 0) { B.timers.splice(i, 1); if (B.state === 'fight' && state === 'play') e.fn(); } }
  // ---- the beam: a thin red lock-on line, then a thick sweep
  if (B.beam && state === 'play') {
    const bm = B.beam, f = eyePos(bv1.set(0, 0, 0)).clone(); bm.t += dt;
    if (bm.state === 'warn') {                                                                   // the lock-on line follows you; at the moment of firing the sweep line is frozen
      const a = aimFrom(f), right = bv3.crossVectors(a, B.root.up).normalize(); bm.A.copy(a).addScaledVector(right, 0.42 * bm.sg).normalize(); bm.Bd.copy(a).addScaledVector(right, -0.42 * bm.sg).normalize();
      spawnBeamFrame(f, bm.A, 900, 0.3, true); B.flash = 0.5 + 0.4 * Math.sin(bm.t * 30); if (bm.t >= bm.warn) { bm.state = 'fire'; bm.t = 0; ship.shake = Math.max(ship.shake, 0.7); } }
    else {
      const u = Math.min(1, bm.t / bm.fire), dir = bv2.copy(bm.A).lerp(bm.Bd, u).normalize(); spawnBeamFrame(f, dir, 900, 3.4, false); ship.shake = Math.max(ship.shake, 0.25);
      tmp.subVectors(ship.pos, f); const along = tmp.dot(dir), perp = tmp.addScaledVector(dir, -along).length();
      if (perp < 7 && along > 0 && B.beamCd <= 0) { B.beamCd = 0.45; ship.hull -= bdm(22); holoHit(ship.pos.clone().addScaledVector(dir, -5), 22); ship.shake = 1.1; ship.hurt = 1; say('BEAM. Hull -22. MOVE.', 1200); }
      if (bm.t >= bm.fire) B.beam = null;
    }
  }
  // ---- the lunge: it rushes you along a locked line
  if (B.lunge && B.lunge.state === 'go' && state === 'play') {
    const lg = B.lunge; lg.t += dt; B.flash = 0.7;
    if (!lg.hit && ship.pos.distanceTo(B.pos) < M(60) * B.root.scale.x) { lg.hit = true; ship.hull -= bdm(35); holoHit(B.pos, 35); ship.shake = 1.6; ship.hurt = 1; ship.vel.addScaledVector(tmp.subVectors(ship.pos, B.pos).normalize(), 60); stopT = 0.2; say('CRUSHED. Hull -35.', 1600); }
    if (lg.t > 1.25) { B.lunge = null; B.offVel.copy(tmp.subVectors(B.pos, ship.pos)).setLength(80); }                    // after a lunge it backs off
  }
  // ---- projectiles
  for (let i = BP.length - 1; i >= 0; i--) {
    const p = BP[i]; p.life -= dt;
    if ((p.kind === 'hurl' || p.kind === 'censer' || p.kind === 'chunk' || p.kind === 'star') && !p.returned) { const want = bv1.subVectors(ship.pos, p.pos).normalize(), sp = p.vel.length(); p.vel.normalize().lerp(want, 1 - Math.exp(-dt * 2.6)).normalize().multiplyScalar(sp); }   // thrown at you and steering after you: it keeps coming at the ship even if you move
    if (p.kind === 'wisp' && !p.returned) { const want = bv1.subVectors(ship.pos, p.pos).normalize(), sp = p.vel.length(); p.vel.normalize().lerp(want, 1 - Math.exp(-dt * 1.7)).normalize().multiplyScalar(sp); }   // homing
    p.pos.addScaledVector(p.vel, dt); p.mesh.position.copy(p.pos); p.mesh.rotation.y += dt * 6;
    if (p.kind === 'shard' || p.kind === 'wisp') p.mesh.quaternion.setFromUnitVectors(bNull.set(0, 1, 0), bv1.copy(p.vel).normalize());
    p.flash = Math.max(0, p.flash - dt * 5); for (const m of p.mats) m.uniforms.uFlash.value = p.kind === 'wisp' ? 0.6 + 0.3 * Math.sin(B.t * 20) : p.kind === 'chunk' ? 0.45 + 0.5 * Math.sin(B.t * 11) : Math.max(0.34, p.flash);      // lit up, so every projectile stands out
    if (p.life <= 0 || p.pos.length() < R + 3) { killProj(p, false); continue; }
    if (p.returned) { if (returnedHits(p)) killProj(p, false); continue; }                   // a parried projectile flies back at the boss
    if (state === 'play' && p.pos.distanceTo(ship.pos) < p.radius + 9) { const f = clamp(p.hp / p.hp0, 0.25, 1), dm = Math.round(p.dmg * f); ship.hull -= bdm(dm); holoHit(p.pos, dm); ship.shake = 1; ship.hurt = 1; killProj(p, false); say('HIT -' + dm, 900); }
  }
}
function resetBoss() { if (B && B.epic) { B.epic.stop(); B.epic = null; } if (B) { scene.remove(B.root); if (B.hole) scene.remove(B.hole); } B = null; darkTarget = 0; for (const p of BP) scene.remove(p.mesh); BP.length = 0; bossDone = false; }
