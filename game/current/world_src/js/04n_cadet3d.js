// ============================================================ the space cadet on the end page: a real 3D astronaut (three.js, its own small canvas), lit by a warm Sun from one side and the blue glow of the Earth from below.
// A weathered off-white suit with straps, patches and hoses, a backpack, a mirrored gold visor that reflects a sky made on a canvas (Earth, Sun, stars). On a win it floats relaxed and waves; on a loss the helmet is
// punctured: a dark hole with cracks, a cracked dim visor, and a stream of escaping air; the arms hang limp.
function cadet3D(host, hurt) {
  const w = host.clientWidth || 280, h = host.clientHeight || 380, R = new THREE.WebGLRenderer({ antialias: true, alpha: true }); R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); R.setSize(w, h); host.appendChild(R.domElement); R.domElement.style.position = 'static'; R.domElement.style.inset = 'auto'; R.domElement.style.display = 'block';
  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 50); cam.position.set(0.55, 0.15, 4.9); cam.lookAt(0, 0.05, 0);
  // the sky the visor reflects
  const sk = document.createElement('canvas'); sk.width = 512; sk.height = 256; { const c = sk.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#02030a'); g.addColorStop(0.55, '#0a1630'); g.addColorStop(0.62, '#2a78c8'); g.addColorStop(0.7, '#7fb8f0'); g.addColorStop(1, '#0b3a78'); c.fillStyle = g; c.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 160; i++) { c.fillStyle = 'rgba(255,255,255,' + (0.3 + Math.random() * 0.7) + ')'; c.fillRect(Math.random() * 512, Math.random() * 140, 1.5, 1.5); } const sg = c.createRadialGradient(110, 70, 2, 110, 70, 60); sg.addColorStop(0, '#fff'); sg.addColorStop(0.15, '#ffe9b0'); sg.addColorStop(1, 'rgba(255,200,100,0)'); c.fillStyle = sg; c.fillRect(0, 0, 512, 256); }
  const env = new THREE.CanvasTexture(sk); env.mapping = THREE.EquirectangularReflectionMapping;
  // a weathered suit texture: off-white with smudges and scuffs
  const tc = document.createElement('canvas'); tc.width = tc.height = 256; { const c = tc.getContext('2d'); c.fillStyle = '#d9d3c5'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 260; i++) { c.fillStyle = 'rgba(' + (90 + Math.random() * 40) + ',' + (80 + Math.random() * 30) + ',60,' + Math.random() * 0.13 + ')'; c.beginPath(); c.arc(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 16, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(70,60,45,.25)'; for (let i = 0; i < 30; i++) { c.beginPath(); c.moveTo(Math.random() * 256, Math.random() * 256); c.lineTo(Math.random() * 256, Math.random() * 256); c.stroke(); } }
  const tex = new THREE.CanvasTexture(tc), M = (c, m, r, extra) => new THREE.MeshStandardMaterial(Object.assign({ color: c, metalness: m, roughness: r }, extra || {}));
  const suit = M(0xffffff, 0.05, 0.85, { map: tex }), suit2 = M(0xe9e2d2, 0.05, 0.9, { map: tex }), dark = M(0x23272e, 0.5, 0.5), grey = M(0x8a929c, 0.7, 0.4), orange = M(0xe0702a, 0.2, 0.6), gold = M(0xd9a23a, 1, hurt ? 0.5 : 0.12, { envMap: env, envMapIntensity: hurt ? 0.5 : 1.35 }), red = M(0xb02a24, 0.2, 0.6);
  const A = new THREE.Group(); S.add(A);
  const add = (g, m, x, y, z, p) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); (p || A).add(o); return o; };
  const cyl = (r1, r2, hh, m, p) => add(new THREE.CylinderGeometry(r1, r2, hh, 20), m, 0, 0, 0, p), sph = (r, m, p, sx, sy, sz) => { const o = add(new THREE.SphereGeometry(r, 24, 18), m, 0, 0, 0, p); o.scale.set(sx || 1, sy || 1, sz || 1); return o; };
  // torso, hips, chest box, backpack
  const torso = new THREE.Group(); A.add(torso); torso.rotation.x = -0.12;
  const ch = cyl(0.3, 0.27, 0.62, suit, torso); ch.scale.z = 0.72; ch.position.y = 0.05; const hip = sph(0.27, suit2, torso, 1, 0.8, 0.8); hip.position.y = -0.3;
  add(new THREE.BoxGeometry(0.26, 0.17, 0.06), dark, 0, 0.12, 0.2, torso); add(new THREE.BoxGeometry(0.05, 0.03, 0.02), M(0x66ff99, 0, 0.3, { emissive: 0x33aa55 }), -0.07, 0.15, 0.24, torso); add(new THREE.BoxGeometry(0.05, 0.03, 0.02), M(0xffc040, 0, 0.3, { emissive: 0xaa7a10 }), 0.0, 0.15, 0.24, torso); add(new THREE.BoxGeometry(0.05, 0.03, 0.02), M(hurt ? 0xff3322 : 0x40c8ff, 0, 0.3, { emissive: hurt ? 0xaa1108 : 0x1a7aa0 }), 0.07, 0.15, 0.24, torso);
  add(new THREE.BoxGeometry(0.5, 0.64, 0.24), suit2, 0, 0.06, -0.26, torso).rotation.x = 0.04; add(new THREE.BoxGeometry(0.44, 0.1, 0.05), grey, 0, 0.32, -0.4, torso); add(new THREE.BoxGeometry(0.1, 0.5, 0.05), orange, -0.15, 0.04, -0.4, torso);
  [[-0.14, 0.02], [0.14, 0.02]].forEach(([x, z]) => { const s = add(new THREE.BoxGeometry(0.05, 0.62, 0.02), M(0x444a52, 0.3, 0.7), x, 0.05, 0.25, torso); s.rotation.z = x < 0 ? 0.1 : -0.1; });                // chest straps
  const hose = (p0, p1, p2, col) => { const crv = new THREE.CatmullRomCurve3([p0, p1, p2].map(v => new THREE.Vector3(...v))); add(new THREE.TubeGeometry(crv, 20, 0.022, 8), col, 0, 0, 0, torso); };
  hose([-0.18, 0.2, -0.22], [-0.3, 0.12, 0.05], [-0.1, 0.1, 0.2], grey); hose([0.18, 0.2, -0.22], [0.3, 0.1, 0.05], [0.1, 0.1, 0.2], orange);
  // helmet
  const head = new THREE.Group(); head.position.set(0, 0.52, 0.02); torso.add(head);
  sph(0.27, suit, head); const ring = add(new THREE.TorusGeometry(0.2, 0.035, 10, 24), grey, 0, -0.22, 0, head); ring.rotation.x = Math.PI / 2;
  const vis = add(new THREE.SphereGeometry(0.262, 28, 20, -0.2, Math.PI + 0.4, 0.5, 1.6), gold, 0, 0.0, 0.04, head); vis.rotation.y = -0.1; vis.scale.set(1, 0.9, 1);
  add(new THREE.BoxGeometry(0.2, 0.05, 0.06), dark, 0, 0.27, 0.12, head).rotation.x = -0.4; add(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), grey, 0.28, 0, 0, head).rotation.z = Math.PI / 2;
  let air = null;
  if (hurt) {                                                                                           // the puncture: a hole with cracks round it, and escaping air
    const hole = add(new THREE.CircleGeometry(0.045, 14), M(0x020204, 0, 1), -0.1, 0.12, 0.262, head); hole.rotation.y = -0.38; hole.rotation.x = -0.4;
    const pts = []; for (let i = 0; i < 9; i++) { const a = i * 0.7 + Math.random() * 0.4, l = 0.07 + Math.random() * 0.12; pts.push(new THREE.Vector3(-0.1, 0.12, 0.264), new THREE.Vector3(-0.1 + Math.cos(a) * l, 0.12 + Math.sin(a) * l, 0.262)); }
    head.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x15171c })));
    const n = 40, pos = new Float32Array(n * 3), vel = []; for (let i = 0; i < n; i++) vel.push([Math.random(), Math.random() * 0.6 + 0.2]); air = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.PointsMaterial({ color: 0xdff1ff, size: 0.03, transparent: true, opacity: 0.8 })); head.add(air); air.userData.v = vel;
  }
  // arms and legs: shoulder, upper arm, elbow, forearm, glove
  function limb(side, up) {
    const sh = new THREE.Group(); sh.position.set(side * 0.34, 0.26, 0); torso.add(sh); sph(0.1, suit, sh); const ua = new THREE.Group(); sh.add(ua); const u = cyl(0.075, 0.07, 0.3, suit, ua); u.position.y = -0.15; const el = sph(0.075, grey, ua); el.position.y = -0.31;
    const fa = new THREE.Group(); fa.position.y = -0.31; ua.add(fa); const f = cyl(0.07, 0.06, 0.28, suit, fa); f.position.y = -0.14; const cuff = cyl(0.075, 0.075, 0.04, hurt ? red : orange, fa); cuff.position.y = -0.28; const gl = sph(0.075, dark, fa, 1, 1.2, 0.9); gl.position.y = -0.36;
    const th = add(new THREE.BoxGeometry(0.03, 0.07, 0.04), dark, side * 0.05, -0.34, 0.04, fa); void th;
    return { sh, ua, fa };
  }
  const L = limb(-1), Rr = limb(1);
  function leg(side) { const hp = new THREE.Group(); hp.position.set(side * 0.14, -0.38, 0); torso.add(hp); const t = cyl(0.11, 0.09, 0.36, suit, hp); t.position.y = -0.18; const kn = sph(0.09, grey, hp); kn.position.y = -0.37; const sn = new THREE.Group(); sn.position.y = -0.37; hp.add(sn); const s = cyl(0.085, 0.075, 0.34, suit2, sn); s.position.y = -0.17; const bt = add(new THREE.BoxGeometry(0.14, 0.1, 0.24), dark, 0, -0.38, 0.04, sn); void bt; return { hp, sn }; }
  const l1 = leg(-1), l2 = leg(1);
  // patches
  add(new THREE.BoxGeometry(0.1, 0.06, 0.012), red, -0.3, 0.3, 0.1, torso).rotation.y = -0.6; add(new THREE.BoxGeometry(0.1, 0.06, 0.012), M(0x2850a0, 0, 0.7), 0.3, 0.3, 0.1, torso).rotation.y = 0.6;
  // pose
  if (hurt) { L.ua.rotation.z = -0.22; L.fa.rotation.x = -0.3; Rr.ua.rotation.z = 0.2; Rr.fa.rotation.x = -0.2; head.rotation.z = 0.25; head.rotation.x = 0.15; l1.hp.rotation.x = -0.5; l1.sn.rotation.x = 0.8; l2.hp.rotation.x = -0.2; l2.sn.rotation.x = 0.5; torso.rotation.z = 0.12; }
  else { L.ua.rotation.z = -0.28; L.fa.rotation.x = -0.4; Rr.ua.rotation.z = 2.5; Rr.fa.rotation.z = 0; l1.hp.rotation.x = -0.6; l1.sn.rotation.x = 0.9; l2.hp.rotation.x = -0.3; l2.sn.rotation.x = 0.6; head.rotation.y = -0.15; }
  // lights: a warm Sun from the upper left, the Earth's blue from below, a cool rim from behind
  S.add(new THREE.AmbientLight(0x8898b8, 0.45)); const sun = new THREE.DirectionalLight(0xfff0d8, 2.3); sun.position.set(-3, 3, 3); S.add(sun); const earth = new THREE.DirectionalLight(0x4a90e0, 1.0); earth.position.set(2, -3, 1.5); S.add(earth); const rim = new THREE.DirectionalLight(0x9ac8ff, 1.2); rim.position.set(2, 2, -3); S.add(rim);
  // the Astra-9 itself (the game's own model), flying behind the cadet; wrecked and smoking on a loss
  let shipG = null, smoke = null;
  try { const sm = finishMesh(cachedMerge('sat|ship', SAT_PARTS.ship, true), U); shipG = new THREE.Group(); shipG.add(sm.grp); S.add(shipG); const bb = new THREE.Box3().setFromObject(sm.grp), sz = bb.getSize(new THREE.Vector3()), k = 2.3 / Math.max(sz.x, sz.y, sz.z, 0.001), ct = bb.getCenter(new THREE.Vector3()); sm.grp.position.sub(ct); shipG.scale.setScalar(k); shipG.position.set(hurt ? 1.0 : 1.05, hurt ? -0.2 : 0.9, -1.1); shipG.rotation.set(hurt ? 0.5 : 0.25, hurt ? 2.2 : 2.6, hurt ? 0.7 : -0.25);
    if (hurt) { const n = 36, pos = new Float32Array(n * 3); smoke = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.PointsMaterial({ color: 0x555a62, size: 0.12, transparent: true, opacity: 0.7 })); S.add(smoke); } } catch (e) { console.warn('finale ship', e); }
  let on = true, t0 = performance.now(); host.dataset.ship = shipG ? '1' : '';
  (function loop() {
    if (!on || !document.body.contains(R.domElement)) { try { R.dispose(); } catch (e) { /* gone */ } return; } const t = (performance.now() - t0) / 1000;
    A.position.y = Math.sin(t * 0.9) * 0.05; A.rotation.y = Math.sin(t * 0.5) * 0.35 - 0.15; A.rotation.z = Math.sin(t * 0.7) * 0.03;
    if (!hurt) Rr.fa.rotation.z = Math.sin(t * 5) * 0.5;
    if (air) { const p = air.geometry.attributes.position, v = air.userData.v; for (let i = 0; i < v.length; i++) { const k = ((t * v[i][1] + v[i][0]) % 1); p.setXYZ(i, -0.1 - k * 0.5 * v[i][0], 0.12 + k * 0.4 * (v[i][0] - 0.3), 0.27 + k * 0.4); } p.needsUpdate = true; air.material.opacity = 0.85; }
    if (shipG) { shipG.position.y += Math.sin(t * 0.8) * 0.0015; if (!hurt) shipG.rotation.z = -0.25 + Math.sin(t * 0.6) * 0.06; else shipG.rotation.z = 0.7 + Math.sin(t * 6) * 0.03; }
    if (smoke && shipG) { const p = smoke.geometry.attributes.position; for (let i = 0; i < 36; i++) { const k = ((t * 0.5 + i / 36) % 1); p.setXYZ(i, shipG.position.x - k * 0.9 + Math.sin(i) * 0.06, shipG.position.y + 0.1 + k * 0.9, shipG.position.z + Math.cos(i) * 0.06); } p.needsUpdate = true; }
    R.render(S, cam); requestAnimationFrame(loop);
  })();
}
