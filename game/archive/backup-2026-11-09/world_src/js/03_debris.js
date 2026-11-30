// ============================================================ retro debris and satellites: flat-shaded, stepped light, black outlines, ONE merged mesh per object
const VS_DEB = `attribute vec3 aColor; varying vec3 vN; varying vec3 vWp; varying vec3 vC;
  void main(){ vC = aColor; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vWp = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const VS_DEB_I = `attribute vec3 aColor; varying vec3 vN; varying vec3 vWp; varying vec3 vC;
  void main(){ vC = aColor; vN = normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal); vec4 w = modelMatrix*instanceMatrix*vec4(position,1.0); vWp = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const FS_DEB = `uniform vec3 uSun; uniform float uSteps, uFlash, uShadowOn; varying vec3 vN; varying vec3 vWp; varying vec3 vC;
  void main(){
    vec3 n = normalize(vN), L = normalize(uSun);
    float ndl = max(dot(n, L), 0.0);
    float l = uSteps > 0.5 ? floor(ndl*uSteps + 0.5)/uSteps : ndl;
    // Earth's shadow: a cylinder of radius R behind the planet along the sun line. Inside it only faint earthshine lights the craft.
    float s = dot(vWp, L), sh = (uShadowOn > 0.5 && s < 0.0) ? smoothstep(${R*0.985}, ${R*1.015}, length(vWp - L*s)) : 1.0;
    vec3 col = vC * (mix(0.2, 0.4 + 0.1*n.y, sh) + l*0.85*sh);
    col += vec3(0.08,0.13,0.26) * (1.0 - sh) * (0.5 + 0.5*n.y);
    if (uSteps < 0.5) { vec3 V = normalize(cameraPosition - vWp), H = normalize(L + V); col += pow(max(dot(n, H), 0.0), 40.0)*0.45; }
    gl_FragColor = vec4(col + vec3(1.0,0.85,0.5)*uFlash, 1.0);
  }`;
const edgeMat = new THREE.LineBasicMaterial({ color: 0x05070b });
const flatten = g => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; };
const warp = (g, amt, seed) => {
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i), s = Math.sin((x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453), f = 1 + (s - Math.floor(s) - 0.5) * amt;
    a.setXYZ(i, x * f, y * f, z * f);
  }
  return g;
};
// parts = [[geometry, hex colour, x, y, z, [rx, ry, rz]], ...]  ->  one BufferGeometry (positions, flat normals, vertex colours) plus one merged edge-line geometry
function mergeParts(parts, withEdges) {
  const pos = [], nor = [], col = [], epos = [];
  for (const [geo0, hex, x, y, z, rot] of parts) {
    const geo = flatten(geo0);
    geo.applyMatrix4(new THREE.Matrix4().compose(new V3(x || 0, y || 0, z || 0), new Q4().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))), new V3(1, 1, 1)));
    const c = new THREE.Color(hex), a = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < a.count; i++) { pos.push(a.getX(i), a.getY(i), a.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(c.r, c.g, c.b); }
    if (withEdges) { const eg = new THREE.EdgesGeometry(geo, 25), ea = eg.attributes.position; for (let i = 0; i < ea.count; i++) epos.push(ea.getX(i), ea.getY(i), ea.getZ(i)); eg.dispose(); }
    geo.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  let eg = null; if (withEdges && epos.length) { eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(epos, 3)); }
  return { g, eg };
}
const debMat = (US, instanced) => new THREE.ShaderMaterial({ vertexShader: instanced ? VS_DEB_I : VS_DEB, fragmentShader: FS_DEB, uniforms: { uSun: US.uSun, uSteps: US.uSteps, uShadowOn: US.uShadowOn || { value: 0 }, uFlash: { value: 0 } } });

const C = (g, hex, x, y, z, rot) => [g, hex, x, y, z, rot];
const iridiumParts = () => {          // Iridium bus: triangular prism, three flat antennas, two solar wings
  const p = [C(new THREE.CylinderGeometry(0.55, 0.55, 1.5, 3), 0xc79a3a)];
  for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3; p.push(C(new THREE.BoxGeometry(0.06, 1.6, 0.95), 0xb4bfca, Math.sin(a) * 0.82, 0, Math.cos(a) * 0.82, [0, a, 0])); }
  for (const s of [-1, 1]) { p.push(C(new THREE.BoxGeometry(2.2, 0.09, 0.7), 0x2b57a6, s * 1.9, 0.1, 0, [0.5, 0, 0])); p.push(C(new THREE.BoxGeometry(0.5, 0.05, 0.05), 0x7d8794, s * 0.75, 0.1, 0)); }
  p.push(C(new THREE.CylinderGeometry(0.18, 0.28, 0.4, 8), 0x4a525c, 0, -0.95, 0)); return p;
};
const SAT_PARTS = {
  iss: () => {
    const p = [C(new THREE.BoxGeometry(6.4, 0.14, 0.14), 0xd8dde4, 0, 0, 0),
      C(new THREE.CylinderGeometry(0.3, 0.3, 3.2, 8), 0xeeeeee, 0, -0.45, 0, [Math.PI / 2, 0, 0]), C(new THREE.CylinderGeometry(0.26, 0.26, 2.0, 8), 0xe2e2e2, 0, -0.45, 1.1, [0, 0, Math.PI / 2]),
      C(new THREE.CylinderGeometry(0.25, 0.25, 1.4, 8), 0xc79a3a, 0, -0.45, -1.9, [Math.PI / 2, 0, 0]), C(new THREE.BoxGeometry(0.05, 0.5, 0.5), 0xcfd6de, 0, -0.1, 0)];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { p.push(C(new THREE.BoxGeometry(0.9, 0.1, 2.6), 0xb8862d, sx * 3.1, 0, sz * 1.5, [0.5, 0, 0])); p.push(C(new THREE.BoxGeometry(0.06, 0.06, 0.8), 0x8b97a4, sx * 3.1, 0, sz * 0.05)); }
    for (const sx of [-1, 1]) p.push(C(new THREE.BoxGeometry(0.04, 0.8, 1.4), 0xf2f2f2, sx * 0.9, 0.5, -0.4));
    return p;
  },
  hubble: () => {
    const p = [C(new THREE.CylinderGeometry(0.5, 0.5, 2.4, 12), 0xc4ccd6, 0, 0, 0, [Math.PI / 2, 0, 0]), C(new THREE.CylinderGeometry(0.53, 0.53, 0.12, 12), 0x2a2f3a, 0, 0, -1.25, [Math.PI / 2, 0, 0]),
      C(new THREE.CylinderGeometry(0.64, 0.64, 0.9, 12), 0xc79a3a, 0, 0, 0.95, [Math.PI / 2, 0, 0]), C(new THREE.CylinderGeometry(0.3, 0.05, 0.5, 8), 0xe8e8e8, 0, 0.8, 0.2, [0, 0, 0])];
    for (const s of [-1, 1]) p.push(C(new THREE.BoxGeometry(2.6, 0.09, 0.9), 0x2b57a6, s * 1.95, 0, 0.9, [0.4, 0, 0]), C(new THREE.BoxGeometry(0.5, 0.05, 0.05), 0x7d8794, s * 0.8, 0, 0.9));
    return p;
  },
  envisat: () => [C(new THREE.BoxGeometry(1.0, 1.0, 2.6), 0xd8d0b0), C(new THREE.BoxGeometry(5.2, 0.1, 1.1), 0x2b57a6, 3.1, 0, 0.4, [0.5, 0, 0]), C(new THREE.BoxGeometry(0.15, 0.7, 3.4), 0xb4bfca, -0.7, 0, 0),
    C(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 10), 0xe8e8e8, 0, 0.6, -1.0)],
  terra: () => [C(new THREE.BoxGeometry(1.0, 1.2, 1.7), 0xc79a3a), C(new THREE.BoxGeometry(4.2, 0.1, 1.6), 0x2b57a6, 2.7, 0, 0, [0.5, 0, 0]), C(new THREE.CylinderGeometry(0.4, 0.15, 0.3, 10), 0xe8e8e8, 0, 0.8, 0.2)],
  aqua: () => [C(new THREE.BoxGeometry(1.0, 1.2, 1.7), 0xe0e0d0), C(new THREE.BoxGeometry(4.2, 0.1, 1.6), 0x2b57a6, 2.7, 0, 0, [0.5, 0, 0]), C(new THREE.CylinderGeometry(0.4, 0.15, 0.3, 10), 0xc79a3a, 0, 0.8, 0.2)],
  gps: () => { const p = [C(new THREE.BoxGeometry(0.9, 0.9, 1.0), 0xc79a3a), C(new THREE.BoxGeometry(0.15, 0.15, 0.4), 0xb4bfca, 0, -0.55, 0)]; for (const s of [-1, 1]) p.push(C(new THREE.BoxGeometry(2.0, 0.08, 0.7), 0x2b57a6, s * 1.6, 0, 0, [0.4, 0, 0])); for (let k = 0; k < 6; k++) p.push(C(new THREE.BoxGeometry(0.12, 0.12, 0.3), 0xe8e8e8, Math.cos(k) * 0.3, -0.5, Math.sin(k) * 0.3)); return p; },
  geo: () => [C(new THREE.BoxGeometry(1.0, 1.0, 1.2), 0xc79a3a), C(new THREE.BoxGeometry(3.2, 0.08, 0.9), 0x2b57a6, 2.2, 0, 0, [0.4, 0, 0]), C(new THREE.BoxGeometry(3.2, 0.08, 0.9), 0x2b57a6, -2.2, 0, 0, [0.4, 0, 0]), C(new THREE.CylinderGeometry(0.5, 0.1, 0.25, 10), 0xe8e8e8, 0, 0, -0.8, [Math.PI / 2, 0, 0])],
  iridium: iridiumParts
};
const cache = {};
function cachedMerge(key, parts, edges) { return cache[key] || (cache[key] = mergeParts(parts(), edges)); }
const finishMesh = (m, US) => { const mat = debMat(US), grp = new THREE.Group(); grp.add(new THREE.Mesh(m.g, mat)); if (m.eg) grp.add(new THREE.LineSegments(m.eg, edgeMat)); return { grp, mats: [mat] }; };
const satMesh = (kind, US) => finishMesh(cachedMerge('sat|' + kind, SAT_PARTS[kind], true), US || U);

// type: DEBRIS | ROCKET BODY | UNKNOWN | PAYLOAD. US = the light uniforms to use (the world's, or the target display's).
function buildMesh(type, size, seed, US, name) {
  US = US || U; name = name || '';
  const sq = seed % 7, hero = type === 'PAYLOAD' ? (/IRIDIUM/.test(name) ? 'I' : 'C') : '';
  const parts = () => {
    if (size === 'SHARD') return [C(warp(new THREE.TetrahedronGeometry(1), 0.5, sq * 131 + 7), sq % 2 ? 0xa8a294 : 0x8d96a3)];
    if (hero === 'I') return iridiumParts();
    if (hero === 'C') return [C(new THREE.CylinderGeometry(0.6, 0.6, 2.0, 10), 0x93a392), C(new THREE.CylinderGeometry(0.62, 0.62, 0.22, 10), 0xe58a2d, 0, 0.35, 0), C(new THREE.SphereGeometry(0.6, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0x7d8a7c, 0, 1.0, 0),
      ...[0, 1, 2, 3].map(k => C(new THREE.BoxGeometry(0.28, 0.5, 0.28), 0x5b6670, Math.sin(k * Math.PI / 2) * 0.68, -0.4, Math.cos(k * Math.PI / 2) * 0.68)), C(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 4), 0xcfd6de, 0.3, 1.9, 0, [0, 0, 0.12])];
    if (type === 'ROCKET BODY') return [C(new THREE.CylinderGeometry(0.42, 0.42, 2.2, 8), 0xb4bfca), C(new THREE.CylinderGeometry(0.44, 0.44, 0.24, 8), 0xe58a2d, 0, 0.55, 0), C(new THREE.CylinderGeometry(0.26, 0.5, 0.7, 8), 0x4a525c, 0, -1.4, 0), C(new THREE.SphereGeometry(0.42, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0x8b97a4, 0, 1.1, 0)];
    if (type === 'UNKNOWN') return [C(new THREE.BoxGeometry(1, 0.9, 1.2), 0xa49bc4), C(new THREE.BoxGeometry(2.3, 0.09, 1), 0x2b57a6, 1.75, 0, 0, [0.4, 0, 0]), C(new THREE.BoxGeometry(2.3, 0.09, 1), 0x2b57a6, -1.75, 0, 0, [0.4, 0, 0]), C(new THREE.ConeGeometry(0.4, 0.35, 8), 0xd8d8e0, 0, 0.62, 0)];
    const p = [C(warp(new THREE.IcosahedronGeometry(1, 0), 0.45, sq * 131 + 7).scale(1, 0.55 + (sq % 3) * 0.12, 0.8), 0xb7ad98), C(new THREE.BoxGeometry(1.6, 0.05, 1), sq % 2 ? 0xc79a3a : 0x7d8794, 0.5, 0.3, 0.2, [0.4, 0.3, 0.2])];
    if (sq > 3) p.push(C(new THREE.BoxGeometry(0.08, 1.4, 0.08), 0x4a525c, -0.7, -0.2, 0.1, [0.2, 0, 0.5]));
    return p;
  };
  return finishMesh(cachedMerge(['deb', type, size, sq, hero].join('|'), parts, size !== 'SHARD'), US);
}

// ---- real debris rows from the merged pool (name, type, size, perigee km, apogee km, reenters within 365 d, days remaining when it fell)
// The two payloads are the actual collision victims; everything else is a real catalogue row.
const DATA = [
  ['IRIDIUM 33', 'PAYLOAD', 'LARGE', 786, 790, 0, null], ['COSMOS 2251', 'PAYLOAD', 'LARGE', 792, 796, 0, null],
  ['CZ-4B R/B', 'ROCKET BODY', 'LARGE', 560, 780, 0, null],
  ['IRIDIUM 33 DEB', 'DEBRIS', 'MEDIUM', 395, 400, 1, 17], ['COSMOS 2251 DEB', 'DEBRIS', 'MEDIUM', 452, 598, 0, null],
  ['FENGYUN 1C DEB', 'DEBRIS', 'MEDIUM', 505, 804, 0, null], ['OBJECT A', 'UNKNOWN', 'MEDIUM', 610, 640, 0, null],
  ['CBERS 1 DEB', 'DEBRIS', 'SMALL', 481, 485, 1, 308], ['COSMOS 2251 DEB', 'DEBRIS', 'SMALL', 503, 537, 1, 183],
  ['RESURS O1 DEB', 'DEBRIS', 'SMALL', 570, 580, 1, 167], ['FENGYUN 1C DEB', 'DEBRIS', 'SMALL', 575, 929, 0, null],
  ['DMSP 5D-2 DEB', 'DEBRIS', 'SMALL', 582, 598, 1, 214]
];
const SIZES = { LARGE: { r: 8, hp: 8, dmg: 18, coin: 20 }, MEDIUM: { r: 5, hp: 4, dmg: 10, coin: 10 }, SMALL: { r: 3.2, hp: 2, dmg: 5, coin: 6 }, SHARD: { r: 1.7, hp: 1, dmg: 0, coin: 3 } };
const KIDS = { LARGE: ['MEDIUM', 'SMALL', 'SMALL'], MEDIUM: ['SMALL', 'SHARD', 'SHARD'], SMALL: ['SHARD', 'SHARD'], SHARD: [] };

// ---- VDU: a live close-up of whatever the reticle is on (debris, planet, Moon or Sun), drawn into a hole in the dash
const VDU = { x: 91, y: 257, w: 54, h: 38 };
const vduScene = new THREE.Scene(); vduScene.background = new THREE.Color(0x031109);
const vduCam = new THREE.PerspectiveCamera(32, VDU.w / VDU.h, 0.1, 100);
const UV = { uSun: { value: new V3(-0.5, 0.6, 0.65).normalize() }, uSteps: { value: 3 } };
let vduObj = null, vduKey = null, vduSpin = true;
function vduSet(t) {
  const key = !t ? null : t.friendly ? 's' + t.name : t.id ? 'p' + t.id : 'b' + t.name;
  if (key === vduKey) return; vduKey = key;
  if (vduObj) { vduScene.remove(vduObj); vduObj = null; }
  if (!t) return;
  if (t.id || t.friendly) {
    const b = t.friendly ? satMesh(t.kind, UV) : buildMesh(t.type, t.size, t.seed, UV, t.name), box = new THREE.Box3().setFromObject(b.grp), s = box.getBoundingSphere(new THREE.Sphere());
    b.grp.scale.setScalar(1.15 / s.radius); b.grp.position.copy(s.center).multiplyScalar(-1.15 / s.radius);
    const wrap = new THREE.Group(); wrap.add(b.grp); vduObj = wrap; vduSpin = true; vduCam.position.set(0, 0.4, 4.6); vduCam.up.set(0, 1, 0); vduCam.lookAt(0, 0, 0);
  } else {
    const L = { value: t.lightIn.clone() };
    const mat = t.kind === 'sun' ? new THREE.ShaderMaterial({ vertexShader: VS_BODY, fragmentShader: FS_SUN, uniforms: { uTime: U.uTime } })
      : new THREE.ShaderMaterial({ vertexShader: VS_BODY, fragmentShader: FS_BODY(ALBEDO[t.kind], t.kind === 'moon' ? MOON_PRE : ''), uniforms: { uLight: L } });
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), mat); m.quaternion.copy(t.quat);
    if (t.kind === 'saturn') {
      const rg = new THREE.RingGeometry(1.24, 2.27, 96, 1); rg.rotateX(-Math.PI / 2);
      m.add(new THREE.Mesh(rg, new THREE.ShaderMaterial({ vertexShader: VS_BODY, fragmentShader: FS_RING, transparent: true, side: THREE.DoubleSide, depthWrite: false,
        uniforms: { uLight: L, uCenter: { value: new V3() }, uRad: { value: 1 } } })));
    }
    vduObj = m; vduSpin = false;
    const dist = t.kind === 'saturn' ? 8 : 4.6;                         // look at it from Earth, north up
    vduCam.position.copy(t.dirIn).multiplyScalar(-dist); vduCam.up.set(0, 1, 0); vduCam.lookAt(0, 0, 0);
  }
  vduScene.add(vduObj);
}
function renderVdu(dt) {
  if (!vduObj) return;
  if (vduSpin) { vduObj.rotation.y += dt * 0.9; vduObj.rotation.x = 0.35; }
  vduCam.aspect = VDU.w / VDU.h; vduCam.updateProjectionMatrix();
  if (isRetro()) {
    const x = VDU.x, y = H - (VDU.y + VDU.h);
    rt.viewport.set(x, y, VDU.w, VDU.h); rt.scissor.set(x, y, VDU.w, VDU.h); rt.scissorTest = true;
    renderer.setRenderTarget(rt); renderer.render(vduScene, vduCam);
    rt.scissorTest = false; rt.viewport.set(0, 0, W, H); rt.scissor.set(0, 0, W, H);
  } else {
    const k = cssW / W, x = VDU.x * k, y = (H - VDU.y - VDU.h) * k, w = VDU.w * k, h = VDU.h * k;
    renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); renderer.setScissorTest(true);
    renderer.render(vduScene, vduCam);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, cssW, cssH);
  }
}
