// ============================================================ the first-person cockpit as a real 3D model (three.js), replacing the old pixel-art cockpit frame.
// It lives in its own scene and camera (62 degrees, the angle the layout was drawn for), is drawn into the same low-resolution target right after the world (so it gets the same palette and dither), and is lit by the real
// Sun: the Sun's direction is turned into the cockpit's own axes every frame, so struts and consoles are bright on the sunlit side and dark on the other. Parts: two diagonal A-pillars from the dash to the canopy corners
// (with ribs and hazard blocks), the canopy bar and side rails, a faceted dash built from the old dash outline, the two cannons
// (they recoil, and their tips are exactly where the beams start). The instrument plates, gauges, lamps and the ship hologram are still drawn flat on top of the dash.
const CK3 = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(62, W / H, 0.05, 30), ready: false };
const CK3_TH = Math.tan(31 * D2R), CK3_TW = CK3_TH * W / H;                                          // half-height and half-width of the view at depth 1
const ckP = (px_, py_, d) => new V3((px_ - 240) / 240 * CK3_TW * d, (AXIS_Y - py_) / 150 * CK3_TH * d, -d);   // the point at screen pixel (px_, py_) at depth d
const _ckq = new Q4();
function ckBeam(a, b, w, h, mat) {                                                                       // a box of section w x h running from a to b
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, a.distanceTo(b)), mat); m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); return m;
}
const put = (S_, m, p_) => { m.position.copy(p_); S_.add(m); return m; };
function ck3Build() {
  CK3.ready = true; const S = CK3.scene;
  const lam = (c, f) => new THREE.MeshLambertMaterial({ color: c });
  const steel = lam(0x6d7f97), steelDk = lam(0x3d4a5c), steelLt = lam(0x9fb2c9), orange = new THREE.MeshBasicMaterial({ color: 0xff9a3c }), black = lam(0x10151c);
  CK3.amb = new THREE.AmbientLight(0xa4b2c6, 0.62); S.add(CK3.amb); CK3.sun = new THREE.DirectionalLight(0xfff0dc, 0.95); CK3.sun.position.set(1, 1, 1); S.add(CK3.sun); S.add(CK3.sun.target);
  CK3.lamp = new THREE.PointLight(0xffa860, 0.5, 2.2); CK3.lamp.position.set(0, -0.2, -0.35); S.add(CK3.lamp);                  // the glow of the instruments on the underside of the canopy and the pillars
  for (const sgn of [-1, 1]) {                                                                          // A-pillars: from the dash up to the top corners
    const a = ckP(sgn < 0 ? 188 : 292, 252, 0.95), b = ckP(sgn < 0 ? 16 : 464, 2, 1.5), g = new THREE.Group(); S.add(g);
    const main = ckBeam(a, b, 0.06, 0.05, steel); g.add(main);
    const inner = ckBeam(a.clone().add(new V3(-sgn * 0.034, 0, 0.01)), b.clone().add(new V3(-sgn * 0.034, 0, 0.01)), 0.014, 0.034, steelDk); g.add(inner);                       // a conduit along the inner edge
    const edge = ckBeam(a.clone().add(new V3(sgn * 0.032, 0, 0)), b.clone().add(new V3(sgn * 0.032, 0, 0)), 0.01, 0.055, steelLt); g.add(edge);                                      // a lit outer lip
    for (const t of [0.12, 0.3, 0.5, 0.7, 0.88]) { const c = a.clone().lerp(b, t), rib = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.062, 0.02), t === 0.5 ? orange : steelDk); rib.position.copy(c); rib.quaternion.copy(main.quaternion); g.add(rib); }   // ribs, one hazard block
    for (const t of [0.2, 0.4, 0.6, 0.8]) { const c = a.clone().lerp(b, t).add(new V3(sgn * 0.04, 0, 0.03)), r = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 4), steelLt); r.position.copy(c); g.add(r); }   // rivet heads
  }
  put(S, new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 0.1), steel), ckP(240, 5, 1.0));                        // the canopy bar
  put(S, new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.02, 0.08), steelDk), ckP(240, 14, 0.99));
  for (let x = 40; x < 480; x += 80) put(S, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.085, 0.12), steelDk), ckP(x, 5, 1.0));
  for (const sgn of [-1, 1]) {
    put(S, new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.7, 0.09), steel), ckP(sgn < 0 ? 3 : 477, 140, 1.0));    // the side rails
    put(S, new THREE.Mesh(new THREE.BoxGeometry(0.012, 1.7, 0.1), steelLt), ckP(sgn < 0 ? 8 : 472, 140, 0.99));
    const gus = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.1), steelDk); gus.rotation.z = Math.PI / 4; gus.position.copy(ckP(sgn < 0 ? 8 : 472, 12, 1.0)); S.add(gus);     // corner gussets
  }
  {   // the dash: the old outline, extruded toward the pilot, so its top faces catch the Sun
    const pts = DASH.map(([x, y]) => new THREE.Vector2((x - 240) / 240 * CK3_TW, (AXIS_Y - y) / 150 * CK3_TH)), geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.75, bevelEnabled: false });
    const dash = new THREE.Mesh(geo, steel); dash.position.z = -1.0; S.add(dash);
    const lip = []; for (let i = 1; i < DASH.length - 1; i++) { const q = DASH[i]; if (q[1] < 268) lip.push(ckP(q[0], q[1] - 0.5, 1.0)); }
    S.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(lip), new THREE.LineBasicMaterial({ color: 0xff9a3c })));
  }
  CK3.guns = [];   // the two cannons: the base on the side mount, the tip where the beam starts (MUZ_REL, put at depth 1.4)
  for (let i = 0; i < 2; i++) {
    const r = MUZ_REL[i], tip = new V3(r.x, r.y, r.z).multiplyScalar(1.4 / -r.z), base = ckP(i ? W - 22 : 22, 186, 0.95), grp = new THREE.Group(); S.add(grp);
    const barrel = ckBeam(base, tip, 0.026, 0.026, steelLt); grp.add(barrel);
    const sleeve = ckBeam(base, base.clone().lerp(tip, 0.45), 0.048, 0.048, steel); grp.add(sleeve);
    const ring = ckBeam(base.clone().lerp(tip, 0.9), tip, 0.034, 0.034, orange); grp.add(ring);
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.12), steelDk); mount.position.copy(base).add(new V3(i ? 0.03 : -0.03, -0.02, 0.03)); grp.add(mount);
    CK3.guns.push({ grp, dir: tip.clone().sub(base).normalize() });
  }
  CK3.cam.setViewOffset(W, H, 0, H / 2 - AXIS_Y, W, H); CK3.cam.updateProjectionMatrix();
}
function ck3Render() {                                                                                   // called right after the world is drawn into the low-resolution target
  if (!CK3.ready) ck3Build();
  _ckq.copy(ship.q).invert(); const s = U.uSun.value.clone().normalize().applyQuaternion(_ckq); CK3.sun.position.copy(s).multiplyScalar(4);
  const hurt = clamp(ship.hurt || 0, 0, 1); CK3.amb.color.setRGB(0.68 + 0.32 * hurt, 0.74 - 0.4 * hurt, 0.82 - 0.5 * hurt); CK3.lamp.intensity = 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(performance.now() / 700));
  const rec = (K.recoil || 0) * 0.035; for (const g of CK3.guns) g.grp.position.copy(g.dir).multiplyScalar(-rec);
  // (the depth mask can be left off by the last transparent object, which would make the clear do nothing, so switch it on first)
  renderer.autoClear = false; renderer.state.buffers.depth.setMask(true); renderer.clearDepth(); renderer.render(CK3.scene, CK3.cam); renderer.autoClear = true;
}
