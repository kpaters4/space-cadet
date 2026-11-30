// ============================================================ UNTRACKED FRAGMENTS: the debris that is not in the dataset.
// The catalogue (Space-Track) lists only objects about 10 cm and larger: roughly 36,000 of them. Space agencies estimate about 1 million more pieces of 1 to 10 cm and over 100 million of 1 mm to 1 cm (ESA Space
// Environment Report; NASA Orbital Debris Program Office). They are too small to track and too small to target, but at orbital speed they can still puncture a hull. In the game they are the obstacles:
// tumbling chunks of broken spacecraft (jagged shards of foil and panel, lumps of burnt metal, snapped struts), lit by the same Sun as everything else, streaming past in a loose cloud. They are not on the radar and
// cannot be aimed at or shot: you see them and dodge them. A hit costs hull. Sizes and counts here are for the game, not measurements.
// Only a plain page load (the session) or #frags has them, so the older test links behave exactly as before.
const FR = { on: SESSION.on, N: 520, R: 260, warn: 0, hits: 0, dmg: 0, seen: false, cool: 0, dir: new V3(), speed: 6, aimed: 0, volleyT: 5 };
const Bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cy = (r1, r2, h, n) => new THREE.CylinderGeometry(r1, r2, h, n || 10);
// Stray chunks are deliberately NOT satellites or tracked junk: they are dark, jagged, glowing rocks and slag with red-hot veins, so nobody mistakes a hazard for something to scan. (The pieces you scan and shoot are spacecraft parts.)
// A background field of drifting rock, grey-brown like real asteroid chips (never red, never a spacecraft part): it is there from the moment you reach space, it cannot touch the ship (it is pushed out of the way), and
// the Kessler drags all of it in when it arrives. It is scenery, not a hazard.
const FR_KINDS = [
  ['rock', () => [C(warp(new THREE.IcosahedronGeometry(0.85, 2), 0.9, 7), '#5a534c', 0, 0, 0, [0, 0, 0]), C(warp(new THREE.IcosahedronGeometry(0.5, 0), 0.5, 3), '#6f675f', 0.25, 0.1, 0.35, [0, 0, 0])], '', [0.45, 1.5]],
  ['crag', () => [C(warp(new THREE.OctahedronGeometry(1.0, 0), 0.9, 11), '#4b453f', 0, 0, 0, [0, 0, 0]), C(Bx(0.5, 1.2, 0.4), '#645c54', 0.2, 0, 0.3, [0, 0, 0.5])], '', [0.45, 1.6]],
  ['slag', () => [C(warp(Bx(1.6, 0.7, 1.2), 0.8, 5), '#463f39', 0, 0, 0, [0.2, 0.3, 0]), C(warp(new THREE.IcosahedronGeometry(0.45, 0), 0.6, 9), '#5d554d', 0.5, 0.2, -0.3, [0, 0, 0])], '', [0.45, 1.5]],
  ['shard', () => [C(warp(new THREE.ConeGeometry(0.6, 2.2, 6), 0.7, 13), '#625a52', 0, 0, 0, [0.6, 0.2, 0.4]), C(warp(new THREE.IcosahedronGeometry(0.4, 0), 0.5, 2), '#4f4841', 0.1, -0.6, 0.2, [0, 0, 0])], '', [0.45, 1.5]],
];
const FR_PER = Math.floor(FR.N / FR_KINDS.length);
const FR_TUT = FR_PER * 3;                                                                      // the tutorial's chunk is a solar panel
const FR_MESH = FR_KINDS.map(([name, parts]) => { const m = new THREE.InstancedMesh(cachedMerge('inst|frag|' + name, parts, false).g, debMat(U, true), FR_PER); m.frustumCulled = false; m.visible = false; scene.add(m); return m; });
const FR_S = { pos: new Float32Array(FR_PER * FR_KINDS.length * 3), vel: new Float32Array(FR_PER * FR_KINDS.length * 3), rot: new Float32Array(FR_PER * FR_KINDS.length * 3), spin: new Float32Array(FR_PER * FR_KINDS.length * 3), sc: new Float32Array(FR_PER * FR_KINDS.length) };
const frM = new THREE.Matrix4(), frE = new THREE.Euler(), frQ = new Q4(), frP = new V3(), frSc = new V3();
function frPlace(i, anywhere) {                                                                  // put fragment i in the cloud (anywhere in it, or at its edge, ahead of where you are going)
  const v = new V3(randn(), randn(), randn()).normalize(), r = FR.R * (anywhere ? Math.cbrt(rand()) : 0.75 + 0.25 * rand());
  if (!anywhere) { const sp = ship.vel.length(); if (sp > 3 && v.dot(ship.vel) < 0) v.negate(); }
  FR_S.pos[i * 3] = ship.pos.x + v.x * r; FR_S.pos[i * 3 + 1] = ship.pos.y + v.y * r; FR_S.pos[i * 3 + 2] = ship.pos.z + v.z * r;
  // the cloud itself drifts past in a common stream; the real danger is the volleys (see updateFrags): a few fragments at a time, fired fast at where your ship is now.
  if (rand() < FR.aimed) { const to = new V3(ship.pos.x - FR_S.pos[i * 3], ship.pos.y - FR_S.pos[i * 3 + 1], ship.pos.z - FR_S.pos[i * 3 + 2]).normalize(), sp = 45 + rand() * 50;
    FR_S.vel[i * 3] = to.x * sp + randn() * 1.2; FR_S.vel[i * 3 + 1] = to.y * sp + randn() * 1.2; FR_S.vel[i * 3 + 2] = to.z * sp + randn() * 1.2; }
  else { const s = FR.speed * (0.5 + rand()); FR_S.vel[i * 3] = FR.dir.x * s + randn() * 5; FR_S.vel[i * 3 + 1] = FR.dir.y * s + randn() * 5; FR_S.vel[i * 3 + 2] = FR.dir.z * s + randn() * 5; }
  for (let k = 0; k < 3; k++) { FR_S.rot[i * 3 + k] = rand() * 6.28; FR_S.spin[i * 3 + k] = randn() * 1.4; }      // each one tumbles on its own
  const rng = FR_KINDS[Math.floor(i / FR_PER) % FR_KINDS.length][3]; FR_S.sc[i] = rng[0] + (rng[1] - rng[0]) * rand();
}
function frTutSpawn() {                                                                          // the tutorial's chunk: it appears ahead and a little to the side, drifting at the ship; it arrives in about 8 s unless you slide away
  const fw = new V3(0, 0, -1).applyQuaternion(ship.q), rt = new V3(1, 0, 0).applyQuaternion(ship.q), up = new V3(0, 1, 0).applyQuaternion(ship.q), p0 = ship.pos.clone().addScaledVector(fw, 150).addScaledVector(rt, 14).addScaledVector(up, 4), to = new V3().subVectors(ship.pos, p0).normalize();
  const k = FR_TUT * 3; FR_S.pos[k] = p0.x; FR_S.pos[k + 1] = p0.y; FR_S.pos[k + 2] = p0.z; FR_S.vel[k] = to.x * 19; FR_S.vel[k + 1] = to.y * 19; FR_S.vel[k + 2] = to.z * 19; FR_S.sc[FR_TUT] = 2.2;
}
function frSeed() { FR.dir.set(randn(), randn(), randn()).normalize(); FR.hits = 0; FR.dmg = 0; FR.warn = 0; FR.cool = 0; FR.volleyT = 5; for (let i = 0; i < FR_PER * FR_KINDS.length; i++) frPlace(i, true); }
let frSeeded = false;
function updateFrags(dt) {
  const live = FR.on && state === 'play' && (!B || B.state === 'intro');                                                  // not in the boss fight, not in the briefing or on the pad
  for (const m of FR_MESH) m.visible = live; if (!live) { FR.warn = 0; return; }
  if (!frSeeded) { frSeed(); frSeeded = true; }
  if (B && !B.fragFrozen) { B.fragFrozen = true; FR_S.vel.fill(0); }                                      // the stray chunks stop dead when the Kessler arrives
  FR.cool = Math.max(0, FR.cool - dt); let near = 1e9; const total = FR_PER * FR_KINDS.length;
  // a volley every 3.5 to 6.5 s: two to four fragments from one direction, aimed at where the ship is now, about 2.5 s away. Sit still and some hit; keep moving and they miss.
  if (false) {
    FR.volleyT = 7 + rand() * 4; const vdir = new V3(randn(), randn(), randn()).normalize(), n = 1 + Math.floor(rand() * 2);
    for (let j = 0; j < n; j++) {
      const i = Math.floor(rand() * total), k3 = i * 3, p0 = frP.copy(ship.pos).addScaledVector(vdir, FR.R * 0.95).add(frSc.set(randn() * 9, randn() * 9, randn() * 9)), to = new V3().subVectors(ship.pos, p0).normalize(), sp = 32 + rand() * 14;
      FR_S.pos[k3] = p0.x; FR_S.pos[k3 + 1] = p0.y; FR_S.pos[k3 + 2] = p0.z; FR_S.vel[k3] = to.x * sp + randn() * 0.8; FR_S.vel[k3 + 1] = to.y * sp + randn() * 0.8; FR_S.vel[k3 + 2] = to.z * sp + randn() * 0.8;
    }
  }
  for (let i = 0; i < total; i++) {
    if (FR.calm && i !== FR_TUT) { FR_MESH[Math.floor(i / FR_PER)].setMatrixAt(i % FR_PER, frM.compose(frP.set(0, 0, 0), frQ.identity(), frSc.setScalar(0))); continue; }                  // (during the tutorial only the one scripted chunk exists)
    if (B) {                                                                                      // the Kessler is arriving: the chunks are dragged into it and swallowed (and make it stronger)
      const k3 = i * 3, bx = (B.sink || B.pos).x - FR_S.pos[k3], by = (B.sink || B.pos).y - FR_S.pos[k3 + 1], bz = (B.sink || B.pos).z - FR_S.pos[k3 + 2], L = Math.hypot(bx, by, bz) || 1;
      if (L < 55) { if (FR_S.sc[i] > 0) { B.shield += 0.35; B.shieldMax = Math.max(B.shieldMax, B.shield); } FR_S.sc[i] = 0; }
      else { const a = 120 * clamp((B.t - 0.8) / 2.5, 0, 1) * dt; FR_S.vel[k3] += bx / L * a; FR_S.vel[k3 + 1] += by / L * a; FR_S.vel[k3 + 2] += bz / L * a; }
    }
    const k = i * 3; FR_S.pos[k] += FR_S.vel[k] * dt; FR_S.pos[k + 1] += FR_S.vel[k + 1] * dt; FR_S.pos[k + 2] += FR_S.vel[k + 2] * dt;
    FR_S.rot[k] += FR_S.spin[k] * dt; FR_S.rot[k + 1] += FR_S.spin[k + 1] * dt; FR_S.rot[k + 2] += FR_S.spin[k + 2] * dt;
    const dx = FR_S.pos[k] - ship.pos.x, dy = FR_S.pos[k + 1] - ship.pos.y, dz = FR_S.pos[k + 2] - ship.pos.z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > FR.R * FR.R || (!B && d2 < 22 * 22)) frPlace(i, false);                              // out of range, or too close to the ship: it is put back at the edge, so rock never passes through you
    else {
      if (d2 < near) near = d2;
      const hit = 4.2 + 0.9 * FR_S.sc[i];
      if (false) {                                                      // a hit: small damage, a jolt, and a short grace period so one pass is not several hits
        const dmg = 3 + Math.round(rand() * 3); ship.hull -= dmg; FR.dmg += dmg; ship.shake = Math.max(ship.shake, 0.7); ship.hurt = 1; holoHit(new V3(FR_S.pos[k], FR_S.pos[k + 1], FR_S.pos[k + 2]), dmg);
        FR.hits++; FR.cool = 1.4; burst(frP.set(FR_S.pos[k], FR_S.pos[k + 1], FR_S.pos[k + 2]), 10, 8, true); frPlace(i, false); sfx('frag');
      }
    }
    const m = FR_MESH[Math.floor(i / FR_PER)], j = i % FR_PER;
    frE.set(FR_S.rot[k], FR_S.rot[k + 1], FR_S.rot[k + 2]); frQ.setFromEuler(frE); frP.set(FR_S.pos[k], FR_S.pos[k + 1], FR_S.pos[k + 2]); frSc.setScalar(FR_S.sc[i]);
    m.setMatrixAt(j, frM.compose(frP, frQ, frSc));
  }
  for (const m of FR_MESH) m.instanceMatrix.needsUpdate = true;
  FR.warn = near < 95 * 95 ? 1 : 0;                                                              // one close: the warning shows (and sounds) about a second before it arrives
  if (!FR.seen && STUDY.on && STUDY.t > 12) { FR.seen = true; toast('STEER CLEAR OF THE UNTRACKED DEBRIS', '#ffb347'); }
}
// the on-screen warning (drawn from the HUD): a small blinking line while one is close
// A small collision warning in a side panel, no sound (the player is told once about untracked debris, see updateFrags): it shows only while a fragment is on course to hit the ship within about three seconds, with the
// side it is coming from and the seconds to impact, so you can steer clear. It disappears the moment you are off its path.
const _frInv = new Q4(), _frR = new V3(), _frV = new V3(), _frC = new V3();
function drawFragWarn(t) {
  return;                                                                                          // (the rock is scenery: no collision warnings)
  if (!FR.on || !FR_MESH[0].visible) return;
  _frInv.copy(ship.q).invert(); let best = null; const total = FR_PER * FR_KINDS.length;
  for (let i = 0; i < total; i++) {
    const k = i * 3; _frR.set(FR_S.pos[k] - ship.pos.x, FR_S.pos[k + 1] - ship.pos.y, FR_S.pos[k + 2] - ship.pos.z); _frV.set(FR_S.vel[k] - ship.vel.x, FR_S.vel[k + 1] - ship.vel.y, FR_S.vel[k + 2] - ship.vel.z);
    const vv = _frV.lengthSq(); if (vv < 1e-6) continue; const tca = -_frR.dot(_frV) / vv; if (tca < 0.05 || tca > 3.4) continue;
    _frC.copy(_frR).addScaledVector(_frV, tca); if (_frC.length() < (3 + 1.4 * FR_S.sc[i]) * 1.7 && (!best || tca < best.tca)) best = { tca, l: _frR.clone().applyQuaternion(_frInv) };
  }
  if (!best) return;
  const l = best.l, ax = Math.abs(l.x), ay = Math.abs(l.y), ahead = l.z < 0 && -l.z > Math.max(ax, ay), dir = ahead ? 'AHEAD' : ax >= ay ? (l.x > 0 ? 'THE RIGHT' : 'THE LEFT') : (l.y > 0 ? 'ABOVE' : 'BELOW');
  const x0 = 24, y0 = 118, w = 92, h = 33; rect(x0, y0, w, h, 'rgba(26,6,10,.82)'); rect(x0, y0, 3, h, '#ff5a4d'); ctx.strokeStyle = '#c8453a'; ctx.strokeRect(x0 + .5, y0 + .5, w - 1, h - 1);
  ptext('COLLISION', x0 + 8, y0 + 3, '#ff8a7a', 1, 'left', true); ptext('FROM ' + dir, x0 + 8, y0 + 13, '#f4d6cf', 1, 'left', true); ptext('IMPACT IN ' + best.tca.toFixed(1) + ' S', x0 + 8, y0 + 22, '#ffd9a0', 1, 'left', true);
}
