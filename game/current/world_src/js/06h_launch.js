// ============================================================ launch: from the ground view, lift off from the chosen spot, climb to orbit and carry on the game there.
// L or the Launch button in the ground view (or #launch=CITY, testing). The mission is moved to the spot you chose, at the moment you press the button: the ship's orbit, the debris cloud and the five craft are all
// placed relative to S0h / T0h / N0 / HOME, so re-anchoring those moves the whole scenario. After the climb the game is the normal Level 1, now above your spot. (Restarting after a loss stays at that spot.)
//
// The launch is staged like a modern heavy-lift webcast: a countdown with the water deluge boiling steam across the pad, ignition of the Astra-9's three engines on the launch mount, liftoff past a tower with catch arms,
// max-Q, the boost burn (the engines open up), then a cut into the cockpit for the climb to orbit and the deployment of the Astra-9.
// Timeline (seconds): 0-6 countdown, 6-9 ignition, 9 liftoff, 25 boost burn, 29 cut to the cockpit, 47 arrive at 790 km. Enter skips ahead, Esc goes back.
// The whole pad scene is modelled in metres in a frame of its own (x across the view, y away from the camera, z up) and placed on the Earth by a matrix, 1 m = 0.0001 world units. The player's own ship model is never touched.
const LA = { on: false, phase: 'pad', t: 0, hold: false, built: false, h: 0, h0: 0, v: 0, look: new V3(), focusW: new V3(), padAz: 0, site: null, dt: 0.016, flashK: 0, root: null, anim: null, tex: null };
const LA_T = { ign: 6, rel: 9, stage: 25, cut: 29, end: 47 }, LA_D = 230, LA_FOV = 52;                     // LA_D: metres from the camera to the launch mount
const LA_EV = [[0.3, 'AUTOMATED LAUNCH SEQUENCE'], [1.6, 'WATER DELUGE ACTIVE'], [LA_T.ign, 'ENGINE START'], [LA_T.rel, 'LIFTOFF'], [LA_T.rel + 5, 'TOWER CLEARED'], [LA_T.rel + 10, 'MAX-Q'], [LA_T.stage, 'BOOST BURN'],
  [LA_T.cut, 'ASCENT'], [LA_T.end - 8, 'ORBITAL INSERTION BURN'], [LA_T.end - 2.2, 'ASTRA-9 DEPLOYED']];
const laSS = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const laAlt = tau => 4 * tau * tau + 0.15 * tau * tau * tau, laVel = tau => 8 * tau + 0.45 * tau * tau, laLean = tau => 14 * D2R * laSS((tau - 3) / 14);     // metres gained since release, m/s, and the gravity turn
const _lq = new Q4(), _lm = new THREE.Matrix4(), _lf = new V3(), _lu = new V3(), _lr = new V3(), _lX = new V3(), _lY = new V3(), _lZ = new V3(), _lP = new V3();

// ---- move the mission to a spot on the Earth. All of it in the world frame, which is the inertial frame turned about the orbit normal N0 by -W0*tE (02_sky.js updateEnv).
// A rotation about N0 leaves N0 unchanged, so the orbit normal we compute in inertial space is also the world-frame one, and S0h / T0h are just the inertial spot and heading turned by the same rotation.
function setMissionSite(lat, lon, hdgDeg) {
  const la = lat * D2R, lo = lon * D2R, a = earth.rotation.y, ca = Math.cos(a), sa = Math.sin(a);
  const xl = Math.cos(la) * Math.cos(lo), yl = Math.sin(la), zl = -Math.cos(la) * Math.sin(lo);
  const up = new V3(xl * ca + zl * sa, yl, -xl * sa + zl * ca).normalize();                    // the spot, in inertial coordinates, right now
  const north = new V3(0, 1, 0).addScaledVector(up, -up.y).normalize(), east = new V3().crossVectors(north, up);
  const h = (hdgDeg === undefined ? 100 : hdgDeg) * D2R, tan = north.clone().multiplyScalar(Math.cos(h)).addScaledVector(east, Math.sin(h)).normalize();   // the same 100 degree heading the game has always used
  const n = new V3().crossVectors(up, tan).normalize();
  _lq.setFromAxisAngle(n, -W0 * tE);
  N0.copy(n); S0h.copy(up).applyQuaternion(_lq); T0h.copy(tan).applyQuaternion(_lq); HOME.copy(S0h).multiplyScalar(r0);
  updateEnv(0);                                                                                 // envQ, the Sun and the planets for the new frame
}

// ---- textures for the effects: a hot glow, a long exhaust gradient, and a soft cloud puff for the water-deluge steam
function laTextures() {
  if (LA.tex) return;
  const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return new THREE.CanvasTexture(c); };
  LA.tex = {
    glow: mk(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,235,1)'); r.addColorStop(0.25, 'rgba(255,190,90,.85)'); r.addColorStop(0.6, 'rgba(255,110,30,.35)'); r.addColorStop(1, 'rgba(255,80,10,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }),
    plume: mk(8, 128, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(255,255,245,1)'); l.addColorStop(0.1, 'rgba(255,228,160,.95)'); l.addColorStop(0.42, 'rgba(255,140,50,.55)'); l.addColorStop(1, 'rgba(255,70,10,0)'); g.fillStyle = l; g.fillRect(0, 0, w, h); }),
    puff: mk(64, 64, g => { for (let i = 0; i < 9; i++) { const x = 18 + Math.random() * 28, y = 18 + Math.random() * 28, r = 14 + Math.random() * 10, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(240,244,250,.55)'); gr.addColorStop(1, 'rgba(240,244,250,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); } })
  };
}

// ---- the pad's own frame in world coordinates: x across the view, y away from the camera, z up (right-handed). The camera is at the spot, the mount LA_D metres away in the direction you were facing.
function laBasis() {
  streetFrame(LA.site);
  const sa = Math.sin(LA.padAz), ca = Math.cos(LA.padAz);
  _lY.copy(sE).multiplyScalar(sa).addScaledVector(sN, ca);                                      // away from the camera
  _lX.copy(sE).multiplyScalar(ca).addScaledVector(sN, -sa);                                     // across the view
  _lZ.copy(sU);
  _lP.copy(sU).multiplyScalar(R).addScaledVector(_lY, LA_D * 1e-4);                             // the mount
}
function laRootSync() { laBasis(); LA.root.matrix.makeBasis(_lX, _lY, _lZ).scale(sScale).setPosition(_lP); LA.root.matrixWorldNeedsUpdate = true; }

// ---- build the launch vehicle, tower and pad (fresh each launch, because the baked lighting depends on which way the pad faces)
const laC = h => new THREE.Color(h);
function laPart(store, geo, base, L, band) { stPush(store, geo, (nz, nx, ny, z) => { const c = base.clone(); if (band && Math.abs(nz) < 0.5) c.multiplyScalar(0.92 + 0.08 * (Math.floor(z / band) % 2)); return c.multiplyScalar(L(nz, nx, ny)); }); }
function laCyl(store, base, L, r, h, x, y, z0, rTop, seg, band) { const g = new THREE.CylinderGeometry(rTop === undefined ? r : rTop, r, h, seg || 24, 1, false); g.rotateX(Math.PI / 2); g.translate(x, y, z0 + h / 2); laPart(store, g, base, L, band); }
function laBox(store, base, L, sx, sy, sz, cx, cy, cz, rotZ) { const g = new THREE.BoxGeometry(sx, sy, sz); if (rotZ) g.rotateZ(rotZ); g.translate(cx, cy, cz); laPart(store, g, base, L, 0); }
function laCone(r, len, color, tex) {                                                          // an exhaust cone: apex at the nozzle (z = 0), widening downwards to z = -len, fading to nothing
  const g = new THREE.ConeGeometry(r, len, 18, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, -len / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0 })); m.frustumCulled = false; return m;
}
function laFlame(r, len, color, tex) {                                                          // an exhaust flame: starts as wide as the nozzle, swells a little, then tapers to a point (a teardrop); apex of the texture (white) at the nozzle
  const pts = [], N = 16; for (let i = N; i >= 0; i--) { const t = i / N, rad = r * (0.92 + 0.34 * Math.sin(Math.min(1, t * 2.4) * Math.PI / 2)) * Math.pow(1 - t, 0.78); pts.push(new THREE.Vector2(Math.max(0.0001, rad), -t * len)); }
  const g = new THREE.LatheGeometry(pts, 22); g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0 })); m.frustumCulled = false; return m;
}
function laSprite(tex, color, blend) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity: 0, depthWrite: false, blending: blend || THREE.NormalBlending })); s.frustumCulled = false; return s; }
function laDispose() {
  if (!LA.root) return; scene.remove(LA.root);
  LA.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  LA.root = null; LA.anim = null;
}
function laBuildModels() {
  laDispose(); laBasis();
  const sun = U.uSun.value, sl = { x: sun.dot(_lX), y: sun.dot(_lY), z: sun.dot(_lZ) }, dayK = clamp((Math.asin(clamp(sl.z, -1, 1)) / D2R + 8) / 16, 0.2, 1);
  const L = (nz, nx, ny) => { const d = Math.max(0, nx * sl.x + ny * sl.y + nz * sl.z), l = Math.round((0.55 + 0.45 * d) * 4) / 4; return clamp(l * dayK + 0.5 * (1 - dayK), 0.12, 1); };      // stepped light; at night the pad is floodlit
  const steel = laC('#cfd4da'), steel2 = laC('#d9dde2'), dark = laC('#2c2f35'), engine = laC('#23262b'), fin = laC('#99a0a9'), conc = laC('#555b64'), plate = laC('#343a42'), tower = laC('#8d949d'), arm = laC('#a7aeb7'), tank = laC('#c8cdd3');
  const root = new THREE.Group(); root.matrixAutoUpdate = false; scene.add(root); LA.root = root;
  const A = LA.anim = { steam: [] };
  // -- pad, launch mount, tower, tanks, masts (static)
  const S = stBuffers();
  laCyl(S, conc, L, 11, 15, 0, 0, 0, 11, 28, 5);                                                // the launch mount: a table 15 m up
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.5; laBox(S, conc, L, 2.2, 2.2, 15, Math.cos(a) * 12.5, Math.sin(a) * 12.5, 7.5, a); }
  for (const [cx, cy] of [[-35, -5], [-35, 5], [-25, -5], [-25, 5]]) laBox(S, tower, L, 1.4, 1.4, 145, cx, cy, 72.5, 0);                 // the tower: four columns and cross-bracing
  for (let z = 6; z < 140; z += 9) { for (const cy of [-5, 5]) laBox(S, tower, L, 11.4, 0.6, 0.8, -30, cy, z, 0); for (const cx of [-35, -25]) laBox(S, tower, L, 0.6, 11.4, 0.8, cx, 0, z, 0); }
  laBox(S, dark, L, 13, 13, 8, -30, 0, 141, 0); laBox(S, tower, L, 1, 1, 14, -30, 0, 152, 0);                                         // the top block and a mast
  laCyl(S, tank, L, 6, 28, -62, 38, 0, 6, 20, 0); laCyl(S, tank, L, 6, 28, -62, 62, 0, 6, 20, 0); laCyl(S, tank, L, 4.5, 20, -80, 50, 0, 4.5, 20, 0);          // propellant tanks
  for (const [cx, cy] of [[60, 70], [-90, 90]]) laCyl(S, tower, L, 0.6, 110, cx, cy, 0, 0.6, 8, 0);                                       // lightning masts
  root.add(stMesh(S, false));
  const P = stBuffers(); laCyl(P, plate, L, 62, 0.4, 0, 0, 0, 62, 40, 0);                                                              // the concrete apron
  const plateMesh = stMesh(P, false); plateMesh.material.polygonOffset = true; plateMesh.material.polygonOffsetFactor = -9; plateMesh.material.polygonOffsetUnits = -9; root.add(plateMesh);
  // -- the catch arms (they swing open at liftoff)
  A.arm = [];
  for (const sy of [-1, 1]) { const B = stBuffers(); laBox(B, arm, L, 22, 1.6, 2.2, 11, 0, 0, 0); laBox(B, tower, L, 2.4, 5.5, 3, 22.5, 0, 0, 0); const m = stMesh(B, false), pv = new THREE.Group(); pv.position.set(-25, sy * 5, 46); pv.add(m); root.add(pv); A.arm.push([pv, sy]); }
  // -- the vehicle: a two-stage stack like a modern heavy-lift launcher. A 66 m steel booster (an orange band on the interstage and one at the base, 19 engines, grid fins) carries our own Astra-9 Mk2, drawn at LK times its
  // real size and brightened so it reads against the sky. The booster lights first; at hot staging the ship lights its engines, the booster flips away and burns back, and the ship climbs on alone.
  const stack = new THREE.Group(); root.add(stack); A.stack = stack;
  const HB = 66, LS = 6.4, LK = LS * SHIP_K, orange = laC('#e08435'), orange2 = laC('#a9561c'), white = laC('#eef1f4');
  const Bo = stBuffers(); laCyl(Bo, steel, L, 4.6, HB, 0, 0, -HB / 2, 4.6, 32, 5);                                                               // booster body (origin at mid-height)
  laCyl(Bo, dark, L, 4.75, 2.6, 0, 0, HB / 2 - 2.6, 4.75, 32, 0);                                                                              // the hot-staging ring
  laCyl(Bo, orange, L, 4.66, 2.0, 0, 0, HB / 2 - 9, 4.66, 32, 0); laCyl(Bo, orange2, L, 4.67, 0.5, 0, 0, HB / 2 - 9.6, 4.67, 32, 0);              // an orange band just under it
  laCyl(Bo, white, L, 4.64, 7, 0, 0, HB / 2 - 20, 4.64, 32, 0);                                                                                // a white paint panel
  laCyl(Bo, orange, L, 4.66, 1.6, 0, 0, -HB / 2 + 7, 4.66, 32, 0); laCyl(Bo, dark, L, 4.7, 7, 0, 0, -HB / 2, 4.7, 32, 0);                          // the base: a heat-shield skirt with an orange line
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.2; laBox(Bo, fin, L, 0.5, 0.5, 40, Math.cos(a) * 4.75, Math.sin(a) * 4.75, -HB / 2 + 24, 0); }   // cable runs up the side
  const ring = (n, rad, ph) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + ph; laCyl(Bo, engine, L, 0.55, 1.6, Math.cos(a) * rad, Math.sin(a) * rad, -HB / 2 - 1.0, 0.36, 10, 0); } };
  ring(1, 0, 0); ring(6, 1.9, 0.2); ring(12, 3.55, 0.1);                                                                                          // 1 + 6 + 12 engines
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; laBox(Bo, fin, L, 3.4, 0.5, 4.0, Math.cos(a) * 5.9, Math.sin(a) * 5.9, HB / 2 - 7, a + Math.PI / 2); laBox(Bo, dark, L, 0.5, 0.7, 4.0, Math.cos(a) * 5.0, Math.sin(a) * 5.0, HB / 2 - 7, a + Math.PI / 2); }   // grid fins on their arms
  const boosterMesh = stMesh(Bo, false), booster = new THREE.Group(); booster.add(boosterMesh); booster.position.set(0, 0, HB / 2); stack.add(booster); A.booster = booster;
  // the ship: the shared Astra-9 geometry, copied so its colours can be brightened for the launch (the dark steel read as a silhouette)
  const baseShip = cachedMerge('sat|ship', SAT_PARTS.ship, true), sg = baseShip.g.clone(), col = sg.attributes.aColor; for (let i = 0; i < col.array.length; i++) col.array[i] = Math.min(1, col.array[i] * 2.15); col.needsUpdate = true;
  const shipMat = debMat(U), shipFM = { grp: new THREE.Group(), mats: [shipMat] }; shipFM.grp.add(new THREE.Mesh(sg, shipMat)); if (baseShip.eg) shipFM.grp.add(new THREE.LineSegments(baseShip.eg, edgeMat)); A.shipMat = shipMat; shipMat.uniforms.uFlash.value = 0.0;
  const shipLaunch = shipFM.grp; shipLaunch.traverse(o => { o.frustumCulled = false; });
  shipLaunch.scale.setScalar(LS / M(1)); shipLaunch.rotation.y = Math.PI; shipLaunch.position.z = 10.6 * LK;                                         // its forward axis (-z) becomes up (+z); the engines sit on the ship group's origin
  const ship = new THREE.Group(); ship.add(shipLaunch); ship.position.set(0, 0, HB + 0.6); stack.add(ship); A.ship = ship;
  // -- exhaust: a teardrop flame per engine group, sized to its nozzles (not a wide cone), plus a glow and a few shock diamonds
  const mkPlume = (r, len, seed) => { const g = new THREE.Group(), c1 = laFlame(r, len, 0xff6a20, LA.tex.plume), c2 = laFlame(r * 0.66, len * 0.78, 0xffb050, LA.tex.plume), c3 = laFlame(r * 0.34, len * 0.55, 0xfff4d8, LA.tex.plume), gl = laSprite(LA.tex.glow, 0xffd8a0, THREE.AdditiveBlending), dia = [];
    g.add(c1, c2, c3, gl); for (let j = 0; j < 4; j++) { const d = laSprite(LA.tex.glow, 0xfff0c8, THREE.AdditiveBlending); d.position.z = -len * (0.1 + 0.11 * j); g.add(d); dia.push(d); } return { g, cones: [c1, c2, c3], gl, dia, r, len, seed: seed || 0 }; };
  A.bPlume = mkPlume(4.3, 120, 0); A.bPlume.g.position.set(0, 0, -HB / 2 - 1.6); booster.add(A.bPlume.g);                                        // one plume for the booster's engine cluster, as wide as the cluster
  A.sPlumes = [];
  for (const [ex, ey, ez, sd] of [[-3.0 * LK, -0.2 * LK, 0.6 * LK, 1], [3.0 * LK, -0.2 * LK, 0.6 * LK, 2], [0, 0.1 * LK, 0, 3]]) { const pl = mkPlume(1.7, 58, sd); pl.g.position.set(ex, ey, ez - 0.9); ship.add(pl.g); A.sPlumes.push(pl); }
  A.flash = laSprite(LA.tex.glow, 0xffffff, THREE.AdditiveBlending); A.flash.position.set(0, 0, HB + 2); stack.add(A.flash);                    // the hot-staging flash
  A.glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: LA.tex.glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -11, polygonOffsetUnits: -11 }));
  A.glow.position.set(0, 0, 0.6); A.glow.frustumCulled = false; root.add(A.glow);                                                          // the light the engines throw on the pad
  // -- the water deluge: soft clouds of steam boiling out around the mount
  for (let i = 0; i < 30; i++) { const s = laSprite(LA.tex.puff, 0xe4eaf2), a = Math.random() * Math.PI * 2, r0 = 12 + Math.random() * 55; root.add(s); A.steam.push({ s, a, r0, z0: 1 + Math.random() * 14, sz: 28 + Math.random() * 46, ph: Math.random() * 6.28, dr: 0.6 + Math.random() * 1.6 }); }
  LA.built = true;
}

// ---- start, abort, finish
function launchStart() {
  if (state !== 'ground') return;
  qteReset(); SESSION.fadeT = performance.now();
  if (SESSION.on && typeof makeRound === 'function') { STUDY.next = makeRound(); apiScore(STUDY.next); }   // the study round is chosen now and scored by the API while the launch plays (a cold container needs the time)
  const s = gSite(); LA.site = s; LA.padAz = GV.az * D2R;                                       // the pad goes where you are looking (the compass direction survives the change of frame below)
  setMissionSite(s[2], s[3]);
  startGame(); state = 'launch';                                                                // a fresh cloud and fresh craft around the new ship
  groundVisibility(true); sitebarShow(false);
  GV.eye = 0.0002; groundFrame();                                                               // a 2 m eye on the ground
  laTextures(); laBuildModels();
  ST.clear = [[0, 0, 45], [Math.sin(LA.padAz) * LA_D, Math.cos(LA.padAz) * LA_D, 150], [Math.sin(LA.padAz) * LA_D * 0.5, Math.cos(LA.padAz) * LA_D * 0.5, 70]]; streetRebuild(s);   // keep the buildings off the pad and out of the line of sight
  LA.on = true; LA.phase = 'pad'; LA.t = 0; LA.hold = false; LA.h = 0; LA.v = 0; LA.flashK = 0;
  laRootSync(); LA.look.set(0, 0, 0); { const v = new V3(0, 0, 60).applyMatrix4(LA.root.matrix); LA.look.copy(v); }
  laPad(0, 0.016);
  camera.near = gNear(); camera.fov = LA_FOV; camera.updateProjectionMatrix(); camera.clearViewOffset();
  ship.vel.set(0, 0, 0);
}
function launchRestoreView() {
  if (LA.root) LA.root.visible = false; GV.eye = 0.0002; gDiscOpacity(1); stage.style.transform = '';
}
function launchAbort() {                                                                         // back to the ground view at the same spot (the mission stays moved there)
  if (state !== 'launch') return;
  sfxRumble(0); LA.on = false; state = 'ground'; launchRestoreView(); groundVisibility(true); GV.lastT = performance.now();
  camera.near = gNear(); camera.fov = GV.fov; camera.updateProjectionMatrix(); camera.clearViewOffset(); groundAutoLook(); sitebarShow(true);
}
function launchSkip() { if (LA.t < LA_T.cut) LA.t = LA_T.cut; else LA.t = LA_T.end - 1e-4; }
function launchEnd() {
  for (const o of AV.obs) av3Drop(o); AV.obs = [];
  sndStopLaunch(true); LA.on = false; launchRestoreView(); streetHide();
  GV.dome.visible = GV.disc.visible = false; if (sunBody && sunBody.mesh && sunBody.mesh.material) sunBody.mesh.material.transparent = !!GV.sunWasTransparent;
  earth.visible = atmo.visible = true; camera.near = 1; camera.fov = 62; camera.updateProjectionMatrix(); camera.up.set(0, 1, 0);
  ship.pos.copy(HOME); ship.vel.set(0, 0, 0);
  const back = T0h.clone().negate(), right = new V3().crossVectors(T0h, S0h);                  // exactly the orientation startGame gives the ship, so the hand-off is seamless
  ship.q.setFromRotationMatrix(_lm.makeBasis(right, S0h, back)); ship.q.multiply(qa.setFromAxisAngle(AX, -0.22));
  state = 'play'; applyPov();
  if (SESSION.on && typeof makeRound === 'function') { STUDY.rows = STUDY.next || makeRound(); STUDY.next = null; SESSION.stage = 'study'; if (startStudy()) { qteApply(); SESSION.enterT = performance.now(); return; } }   // the session goes on from the launch into the live study round
  showCard('LEVEL 1', 'DEBRIS CLOUD', 'FIND THEM. SHOOT THEM DOWN. X SWITCHES WEAPON', 3600);
}

// ---- the pad scene at time t: the vehicle, the plumes, the steam, the arms, and where the camera should look
function laPlumeSet(p, thr, tm, alt) {                                                          // thrust 0..1.25, the clock, and the altitude in metres: the flame lengthens with thrust and spreads as the air thins
  const k = clamp(thr, 0, 1.25); p.g.visible = k > 0.02; if (!p.g.visible) return;
  const vac = laSS(alt / 2600), fl = 1 + 0.025 * Math.sin(tm * 41 + p.seed * 2.3) + 0.015 * Math.sin(tm * 67 + p.seed);          // a small, smooth flicker (not random jumps)
  const wid = (0.78 + 0.22 * clamp(k, 0, 1)) * (1 + 1.1 * vac), len = Math.max(0.06, k) * fl * (1 - 0.18 * vac);
  p.cones.forEach((c, i) => { c.scale.set(wid, wid, len); c.material.opacity = clamp(k, 0, 1) * (0.5 + 0.17 * i) * (1 - 0.4 * vac); });
  p.gl.material.opacity = clamp(k, 0, 1) * (1 - 0.3 * vac); p.gl.scale.setScalar((p.r * 3.4 + 2) * (0.6 + 0.4 * k) * (1 + 0.6 * vac));
  p.dia.forEach((d, j) => { d.material.opacity = clamp(k - 0.3, 0, 1) * (0.28 + 0.2 * Math.sin(tm * 53 + j * 1.9)) * (1 - vac); d.scale.setScalar(p.r * (1.5 - 0.22 * j) * (0.7 + 0.3 * k)); });
}
function laPad(t, dt) {
  const A = LA.anim; if (!A) return;
  const tau = Math.max(0, t - LA_T.rel), ts = Math.max(0, t - LA_T.stage), staged = t >= LA_T.stage, flick = 0;
  const h = laAlt(tau), phi = laLean(tau); LA.h = h; LA.v = laVel(tau);
  const thr = t < LA_T.ign ? 0 : t < LA_T.rel ? 0.35 + 0.65 * (t - LA_T.ign) / (LA_T.rel - LA_T.ign) : 1 + 0.04 * flick;
  // the stack: held down on the mount until release, then up the gravity turn
  const hold = (t >= LA_T.ign && t < LA_T.rel) ? 0.12 * flick : 0;
  A.stack.rotation.y = phi; A.stack.position.set(Math.sin(phi * 0.5) * h, 0, LV_MOUNT + Math.cos(phi * 0.5) * h + hold);
  A.ship.position.z = HB_ + 0.6 + (staged ? 5 * ts + 1.6 * ts * ts : 0);
  A.booster.position.z = HB_ / 2 - (staged ? 3 * ts + 1.0 * ts * ts : 0); A.booster.rotation.y = staged ? Math.min(2.9, 0.5 * ts + 0.12 * ts * ts) : 0;      // after separation the booster flips over
  const bThr = !staged ? thr : ts < 1 ? Math.max(0, 1 - ts) : clamp((ts - 1) * 0.8, 0, 0.55), sThr = staged ? clamp(ts * 2.5, 0, 1) : 0;                      // the booster cuts off, relights for the boostback; the ship lights its engines
  laPlumeSet(A.bPlume, bThr, t, LA.h); for (const pl of A.sPlumes) laPlumeSet(pl, sThr, t, LA.h);
  A.flash.material.opacity = staged && ts < 0.9 ? 1 - ts / 0.9 : 0; A.flash.scale.setScalar(30 + 110 * ts);
  // catch arms open as the vehicle leaves
  const open = laSS((tau - 0.4) / 3.5); for (const [pv, sy] of A.arm) pv.rotation.z = -sy * open * 1.25;
  // pad glow and the steam
  const gl = A.glow; gl.material.opacity = clamp(thr, 0, 1) * 0.9 * (1 - laSS((h - 40) / 260)); gl.scale.setScalar(26 + 34 * thr); gl.visible = gl.material.opacity > 0.01;
  const sk = t < LA_T.ign ? laSS((t - 1.6) / (LA_T.ign - 1.6)) * 0.55 : t < LA_T.rel ? 0.55 + 0.45 * (t - LA_T.ign) / (LA_T.rel - LA_T.ign) : 1 - 0.65 * laSS(tau / 14);
  for (const q of A.steam) { const spread = 1 + 0.05 * Math.max(0, t - 1.6) + 0.12 * tau, a = q.a + 0.02 * (t * q.dr), rr = q.r0 * spread; q.s.position.set(Math.cos(a) * rr, Math.sin(a) * rr, q.z0 + 0.8 * Math.max(0, t - LA_T.ign) + 1.4 * tau);
    q.s.scale.setScalar(q.sz * (0.6 + 0.5 * sk + 0.03 * tau)); q.s.material.opacity = clamp(sk * (0.5 + 0.18 * Math.sin(t * 0.9 + q.ph)), 0, 0.85); }
  // screen flashes and shake
  shakeAmp = Math.max(shakeAmp, QTE.kick);
  LA.flashK = Math.max(t >= LA_T.ign && t < LA_T.ign + 0.35 ? 0.6 * (1 - (t - LA_T.ign) / 0.35) : 0, staged && ts < 0.3 ? 0.9 * (1 - ts / 0.3) : 0);
  if (t >= LA_T.ign) shakeAmp = Math.max(shakeAmp, (0.25 + 1.0 * clamp(thr, 0, 1)) * (t < LA_T.rel + 14 ? 1 : 0.4));
  // where the camera looks: the middle of the ship
  const zz = staged ? (A.ship.position.z + A.booster.position.z) / 2 + 14 : 48, c = Math.cos(phi), s = Math.sin(phi), bx = A.stack.position.x, bz = A.stack.position.z;
  _lu.set(bx + s * zz, 0, bz + c * zz);
  LA.focusW.copy(_lu).applyMatrix4(LA.root.matrix); LA.focusL = LA.focusL || new V3(); LA.focusL.copy(_lu);
}
const HB_ = 66;                                                                                    // booster height in metres (the same HB as in laBuildModels)
const LV_MOUNT = 15;                                                                              // the vehicle stands on the 15 m launch mount

// ---- one step of the launch (called from the main loop instead of update). The orbit clock stays frozen on the pad and through the first of the climb, so the ship goes straight up;
// then it eases up to full game speed, which is what makes the Earth start to slide away beneath you, like gaining orbital speed.
function launchStep(dt, now) {
  if (!LA.hold) LA.t += dt; LA.dt = dt; sfxLaunch(LA.t); qteTick(LA.t); if (!LA.hold) avTick(LA.t, dt);
  const t = LA.t; let rate = 0;
  if (t < LA_T.cut) { LA.phase = 'pad'; laRootSync(); laPad(t, dt); }
  else {
    if (LA.phase !== 'climb') launchClimbBegin();
    const u = clamp((t - LA_T.cut) / (LA_T.end - LA_T.cut), 0, 1);
    launchClimb(u); rate = laSS((u - 0.45) / 0.5);
    if (u < 0.5) shakeAmp = Math.max(shakeAmp, 1.2 * (1 - u * 2)); else if (u > 0.9) shakeAmp = Math.max(shakeAmp, 0.4);
    LA.flashK = t > LA_T.end - 2.2 && t < LA_T.end - 1.7 ? 0.5 : 0;
    if (t >= LA_T.end) { launchEnd(); return; }
  }
  update(dt * rate, now);
}
function launchClimbBegin() {
  LA.phase = 'climb'; LA.h0 = LA.h / 10000;
  groundVisibility(false); GV.dome.visible = GV.disc.visible = true; if (sunBody && sunBody.mesh && sunBody.mesh.material) sunBody.mesh.material.transparent = true;   // the models and the Earth come back; the sky and the ground stay until we are high
  if (LA.root) LA.root.visible = false;
  camera.fov = 62; camera.updateProjectionMatrix(); applyPov();
}
function launchClimb(u) {
  const e = laSS(u), h = LA.h0 + (ALT0 - LA.h0) * e;                                            // altitude above the surface, in 10 km units
  const pu = laSS((u - 0.2) / 0.7), th = (Math.PI / 2) * pu;                                    // pitch over from straight up (0) to level flight (90 degrees)
  _lf.copy(S0h).multiplyScalar(Math.cos(th)).addScaledVector(T0h, Math.sin(th));                // nose
  _lu.copy(S0h).multiplyScalar(Math.sin(th)).addScaledVector(T0h, -Math.cos(th));               // the ship's top
  _lr.crossVectors(_lf, _lu);
  ship.q.setFromRotationMatrix(_lm.makeBasis(_lr, _lu, _lf.negate()));
  ship.q.multiply(qa.setFromAxisAngle(AX, -0.22 * laSS((u - 0.8) / 0.2)));                      // the same look-a-little-down the game starts with
  ship.pos.copy(S0h).multiplyScalar(R + h); LA.h = h * 10000;
}

// ---- called by placeCamera while state === 'launch'
function placeLaunch() {
  if (LA.phase === 'pad') {
    groundFrame(); laRootSync(); LA.look.lerp(LA.focusW, 1 - Math.exp(-LA.dt * (LA.t < LA_T.rel ? 8 : 7)));    // the camera operator trails the vehicle a little, so it climbs through the frame
    // the camera follows the vehicle up (a crane), keeping the same distance, so it never shrinks away into the sky; it only slides in height and across, the standoff stays LA_D
    { const F = LA.focusL || _lu.set(0, 0, 60), target = _lP.set(F.x, -LA_D * 1.12, Math.max(2, F.z - 52)); LA.camL = LA.camL ? LA.camL.lerp(target, 1 - Math.exp(-LA.dt * 6)) : target.clone(); camera.position.copy(LA.camL).applyMatrix4(LA.root.matrix); camera.up.copy(gU); }
    const sh = LA.t >= LA_T.ign ? 0.00001 * (0.3 + 0.7 * Math.min(1, (LA.t - LA_T.ign) / 3)) : 0; if (sh) camera.position.add(_lP.set(randn(), randn(), randn()).multiplyScalar(sh));
    camera.lookAt(LA.look);
    const tau = Math.max(0, LA.t - LA_T.rel), fv = LA_FOV - 6 * laSS(tau / 14) + (LA.fovKick || 0);       // and zooms in as it rises
    if (Math.abs(camera.fov - fv) > 0.01 || camera.near !== gNear()) { camera.near = gNear(); camera.fov = fv; camera.updateProjectionMatrix(); }
    groundSky(1); streetSync();
  } else {
    camera.position.copy(ship.pos); camera.quaternion.copy(ship.q);
    { const fk = 62 + (LA.fovKick || 0); if (Math.abs(camera.fov - fk) > 0.05) { camera.fov = fk; camera.updateProjectionMatrix(); } }
    if (povMode !== 0) {                                                                         // the chase view works on the climb too: behind and above the ship, looking at it
      const o = POV_OFF[povMode]; camera.position.copy(ship.pos).add(_lP.set(M(o[0]), M(o[1]), M(o[2])).applyQuaternion(ship.q)); camera.up.set(0, 1, 0).applyQuaternion(ship.q); camera.lookAt(ship.pos);
      povShip.grp.visible = true; povShip.grp.position.copy(ship.pos); povShip.grp.quaternion.copy(ship.q); const thr = 1.1; flames.forEach((f, i) => { const L = M((i === 2 ? 5 : 4) * SHIP_K) * thr; f.scale.y = L; f.position.z = M((i === 2 ? 10.6 : 10.0) * SHIP_K) + L / 2; f.material.opacity = 0.55 + 0.35 * Math.random(); });
    } else povShip.grp.visible = false;
    const hh = Math.max(0.0005, ship.pos.length() - R), nr = clamp(hh * 0.3, 0.0005, 1);        // keep the near plane inside the altitude so the ground never clips
    if (Math.abs(nr - camera.near) > camera.near * 0.05) { camera.near = nr; camera.updateProjectionMatrix(); }
    gU.copy(S0h); gO.copy(ship.pos);                                                    // the ground stays where it is, at the launch site (it falls away below the ship); only the sky dome travels with the ship
    const fd = 1 - laSS((hh - 2) / 18), fg = 1 - laSS((hh - 0.5) / 3.5);                         // the blue sky thins out by ~200 km; the flat ground gives way to the Earth sphere by ~40 km
    groundSky(fd); gDiscOpacity(fg); GV.disc.visible = fg > 0.01; GV.dome.visible = fd > 0.01; streetSync();
  }
}

// ---- overlays: a launch-webcast look. Letterbox bars, the clock, speed and altitude, and a ticker of call-outs.
function laTele() {                                                                               // webcast-style numbers (the pad scene is a compressed timeline, so these follow a real-launch profile, not the model's metres)
  if (LA.phase === 'pad') { const f = clamp((LA.t - LA_T.rel) / (LA_T.cut - LA_T.rel), 0, 1); return [5400 * Math.pow(f, 1.7), 70 * f * f]; }
  const u = clamp((LA.t - LA_T.cut) / (LA_T.end - LA_T.cut), 0, 1), e = laSS(u);
  return [5400 + (27600 - 5400) * e, 70 + (ALT0 * 10 - 70) * e];
}
function laCallout(t) { let out = null; for (const [t0, s] of LA_EV) if (t >= t0 && t < t0 + 3.4) out = [s, t - t0]; return out; }
function laTelemetry(y0, big) {
  const [kmh, km] = laTele(), t = LA.t, stg = t < LA_T.stage ? 'ASTRA-9   3 ENGINES' : 'ASTRA-9   BOOST BURN';
  rect(0, y0 - 2, 142, 30, 'rgba(0,0,0,.6)');
  ptext('SPEED', 5, y0, '#8a98ad', 1, 'left', true); ptext(Math.round(kmh).toLocaleString('en-US') + ' KM/H', 137, y0, '#ffffff', 1, 'right', true);
  ptext('ALTITUDE', 5, y0 + 9, '#8a98ad', 1, 'left', true); ptext(km.toFixed(km < 10 ? 2 : 1) + ' KM', 137, y0 + 9, '#ffffff', 1, 'right', true);
  ptext(stg, 5, y0 + 19, t < LA_T.stage ? '#ffd060' : '#7dffb0', 1, 'left', true);
}
function drawLaunchPad(now) {
  ctx.clearRect(0, 0, W, H); ctx.imageSmoothingEnabled = false;
  const t = LA.t, s = LA.site || gSite();
  rect(0, 0, W, 12, '#000'); rect(0, H - 12, W, 12, '#000');                                     // cinematic bars
  ptext('ASTRA LAUNCH SYSTEM  FLIGHT 1', 6, 3, '#ffd060', 1, 'left'); ptext(s[0] + (s[1] ? ', ' + s[1].slice(0, 14) : ''), W - 6, 3, '#8cc4ff', 1, 'right');
  const T = t < LA_T.rel ? 'T-' + String(Math.max(0, Math.ceil((LA_T.rel - t) * 10 / LA_T.rel))).padStart(2, '0') : 'T+' + String(Math.floor(t - LA_T.rel)).padStart(2, '0');
  ptext(T, W - 8, 16, t < LA_T.rel ? '#ffffff' : '#7dffb0', 3, 'right', true);
  const sl = stLabel(); if (sl) ptext(sl, 6, 16, ST.status === 'ready' ? '#7dffb0' : '#ffb347', 1, 'left', true); const stc = stCredit(); if (stc) ptext(stc, 6, 25, '#8a98ad', 1, 'left', true);
  laTelemetry(H - 44);
  const co = laCallout(t); if (co) { const a = co[1] < 0.3 ? co[1] / 0.3 : co[1] > 2.9 ? (3.4 - co[1]) / 0.5 : 1; if (a > 0.05) ptext(co[0], W / 2, H - 28, a > 0.6 ? '#ffffff' : '#8a98ad', 2, 'center', true); }
  if (LA.flashK > 0.02) { ctx.fillStyle = 'rgba(255,240,220,' + Math.min(0.85, LA.flashK).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
  ptext('SPACE: QUICK-TIME EVENTS', W - 8, 44, '#8cc4ff', 1, 'right', true); ptext('ENTER: SKIP   ESC: BACK', W - 8, 53, '#6f7f95', 1, 'right', true);
  drawQte(now); drawLaunchFades(now, false);
}
function drawLaunchClimb(now) {                                                                  // on top of the cockpit during the climb
  if (!LA.on) return;
  const [kmh, km] = laTele(), s = LA.site || gSite(), co = laCallout(LA.t);
  ptext('ASCENT  ' + km.toFixed(km < 100 ? 1 : 0) + ' KM   ' + Math.round(kmh).toLocaleString('en-US') + ' KM/H', W / 2, 66, '#ffd060', 1, 'center', true);
  ptext('FROM ' + s[0], W / 2, 75, '#8cc4ff', 1, 'center', true);
  if (co) { const a = co[1] < 0.3 ? co[1] / 0.3 : co[1] > 2.9 ? (3.4 - co[1]) / 0.5 : 1; if (a > 0.05) ptext(co[0], W / 2, 86, a > 0.6 ? '#ffffff' : '#8a98ad', 1, 'center', true); }
  if (LA.flashK > 0.02) { ctx.fillStyle = 'rgba(255,240,220,' + Math.min(0.85, LA.flashK).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
  drawAv(now, LA.t); drawQte(now); drawLaunchFades(now, true);
}

// ---- the site bar under the stage: search a place, type an exact latitude and longitude, or click the map; the ground view follows, and Launch goes from there
const sbEl = { bar: $('sitebar'), search: $('siteSearch'), lat: $('siteLat'), lon: $('siteLon'), go: $('siteGo'), map: $('siteMap'), launch: $('siteLaunch'), list: $('sitePlaces') };
const sbMask = { img: null, ready: false };
function sitebarShow(on) { if (sbEl.bar) { sbEl.bar.hidden = !on; if (on) sitebarSync(); } }
function sitebarSync() {
  if (!sbEl.bar || sbEl.bar.hidden) return;
  const s = gSite(); sbEl.lat.value = s[2].toFixed(4); sbEl.lon.value = s[3].toFixed(4); sbEl.search.value = '';
  const c = sbEl.map.getContext('2d'), w = sbEl.map.width, h = sbEl.map.height;
  c.fillStyle = '#0b1a2c'; c.fillRect(0, 0, w, h); if (sbMask.ready) c.drawImage(sbMask.img, 0, 0, w, h);
  const x = (s[3] + 180) / 360 * w, y = (90 - s[2]) / 180 * h; c.strokeStyle = '#ffd060'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 7, y); c.lineTo(x + 7, y); c.moveTo(x, y - 7); c.lineTo(x, y + 7); c.stroke(); c.strokeRect(x - 2.5, y - 2.5, 5, 5);
}
if (sbEl.bar) {
  const im = new Image();                                                                      // the land from the game's own Earth texture (red = land, as 06e_map.js reads it)
  im.onload = () => {
    const c = document.createElement('canvas'); c.width = sbEl.map.width; c.height = sbEl.map.height; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height), out = g.createImageData(c.width, c.height);
    for (let i = 0; i < c.width * c.height; i++) { const land = d.data[i * 4] > 100; out.data.set(land ? [58, 120, 96, 255] : [11, 26, 44, 255], i * 4); }
    g.putImageData(out, 0, 0); sbMask.img = c; sbMask.ready = true; sitebarSync();
  };
  im.src = BAKED.tex;
  const frag = document.createDocumentFragment();
  for (const p of GROUND_PLACES) { const o = document.createElement('option'); o.value = p[0] + ', ' + p[1]; frag.appendChild(o); }
  sbEl.list.appendChild(frag);
  const goLatLon = () => { const la = parseFloat(sbEl.lat.value), lo = parseFloat(sbEl.lon.value); if (isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180) groundSetSite('CUSTOM SPOT', '', la, lo); else $('status').textContent = 'Latitude must be -90 to 90 and longitude -180 to 180.'; };
  sbEl.go.onclick = goLatLon; for (const el of [sbEl.lat, sbEl.lon]) el.addEventListener('keydown', e => { if (e.key === 'Enter') goLatLon(); });
  const pick = () => { const v = sbEl.search.value.trim().toLowerCase(); if (!v) return; const p = GROUND_PLACES.find(q => (q[0] + ', ' + q[1]).toLowerCase() === v) || GROUND_PLACES.find(q => q[0].toLowerCase() === v) || GROUND_PLACES.find(q => q[0].toLowerCase().startsWith(v)); if (p) groundSetSite(p[0], p[1], p[2], p[3]); else $('status').textContent = 'No place called "' + sbEl.search.value + '". Try a bigger city, or type a latitude and longitude.'; };
  sbEl.search.addEventListener('change', pick); sbEl.search.addEventListener('keydown', e => { if (e.key === 'Enter') pick(); });
  sbEl.map.addEventListener('pointerdown', e => { const r = sbEl.map.getBoundingClientRect(); groundSetSite('MAP SPOT', '', 90 - (e.clientY - r.top) / r.height * 180, (e.clientX - r.left) / r.width * 360 - 180); });
  sbEl.launch.onclick = () => { launchStart(); sbEl.launch.blur(); };
}
