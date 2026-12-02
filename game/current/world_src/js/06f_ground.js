// ============================================================ ground view: stand on the Earth and look up.
// Opens with G on the briefing, the Ground view button, or #ground=CITY[&az=deg][&el=deg][&fov=deg][&speed=0..2] (testing). Drag or arrows: look. Wheel: zoom. [ and ]: change city. T: clock speed. Esc or G: back.
// It is the same fixed moment as the rest of the game (10 Feb 2009, 17:00 UT). The Sun, Moon, planets and stars are the real sky for that minute; the satellites' orbit shapes (altitude, inclination, plane) are real
// but the phases of the five craft near the debris are illustrative, so the positions are representative of that sky, not a tracking list. The screen says so.
// The five craft and the debris cloud sit over the Caribbean (where the ship starts, 20N 79W, Sun 55 degrees up), so the first cities are there: that is where the debris is overhead, by day.
// The night-side cities (Asia, Australia) show the constellation satellites against a dark sky. Coordinates: Natural Earth populated places (public domain).
const GROUND_CITIES = [   // the shortlist: Charlotte NC is the base (index 0, where every session starts); the rest are the other launch sites worth visiting
  ['CHARLOTTE', 'USA', 35.2271, -80.8431], ['MIAMI', 'USA', 25.79, -80.23], ['HOUSTON', 'USA', 29.82, -95.34], ['NEW YORK', 'USA', 40.75, -73.98],
  ['MEXICO CITY', 'MEXICO', 19.44, -99.13], ['LONDON', 'UK', 51.50, -0.12], ['TOKYO', 'JAPAN', 35.69, 139.75], ['SYDNEY', 'AUSTRALIA', -33.92, 151.18]];
const GV = { city: 0, az: 180, el: 50, fov: 72, drag: null, speedI: 0, aim: null, objs: [], sunEl: 0, sunAz: 0, ready: false, lastT: 0, custom: null, eye: 0.0002 };           // the eye is 2 m above the ground: you are standing in the street
// the place you stand: a preset city, or any exact point (search, latitude and longitude, or a click on the map). [NAME, COUNTRY, latitude, longitude]
const gSite = () => GV.custom || GROUND_CITIES[GV.city];
const gNear = () => Math.max(0.00005, GV.eye / 5);          // the near plane follows the eye height: 200 m up for the sky view, 2 m for the launch pad
const GV_SPEED = [['REAL TIME', 1 / TS]];   // only the real-time clock is left: one second of orbit per second (the game-speed and paused clocks, and the T key, are gone)       // the game runs the orbits TS times faster than real life; REAL TIME is exactly 1 s per second
const gO = new V3(), gN = new V3(), gE = new V3(), gU = new V3(), gIn = new V3(), gT = new V3(), gT2 = new V3(), gT3 = new V3(), gV = new V3(), gRel = new V3();
const gCol = { zen0: new THREE.Color(0x01030a), zen1: new THREE.Color(0x2a6ad4), hor0: new THREE.Color(0x06101e), hor1: new THREE.Color(0x9cc8f0), gnd0: new THREE.Color(0x04060a), gnd1: new THREE.Color(0x34402e) };
let gSkyState = 'NIGHT';

// ---- the observer's frame: position on the surface and local east / north / up, all in world coordinates.
// The Earth mesh is turned by earth.rotation.y inside the inertial group `env` (which envQ turns), exactly as 06e_map.js assumes, so this is that code run backwards.
function groundFrame() {
  const c = gSite(), la = c[2] * D2R, lo = c[3] * D2R, a = earth.rotation.y, ca = Math.cos(a), sa = Math.sin(a);
  const xl = Math.cos(la) * Math.cos(lo), yl = Math.sin(la), zl = -Math.cos(la) * Math.sin(lo);       // the city in the Earth's own frame
  gIn.set(xl * ca + zl * sa, yl, -xl * sa + zl * ca);                                                  // up, in inertial coordinates
  gU.copy(gIn).applyQuaternion(envQ);
  gT.set(0, 1, 0).addScaledVector(gIn, -gIn.y).normalize(); gN.copy(gT).applyQuaternion(envQ);        // north: the pole's direction flattened onto the ground
  gE.crossVectors(gN, gU);                                                                             // east = north x up
  gO.copy(gU).multiplyScalar(R + GV.eye);                                                              // the eye: 200 m above the surface for the sky view (GV.eye = 0.02 units), 2 m on the launch pad
}
const gDir = (azR, elR, out) => { const ce = Math.cos(elR); return out.copy(gN).multiplyScalar(Math.cos(azR) * ce).addScaledVector(gE, Math.sin(azR) * ce).addScaledVector(gU, Math.sin(elR)); };
function gAzEl(p, o) {
  gRel.subVectors(p, gO); const e = gRel.dot(gE), n = gRel.dot(gN), u = gRel.dot(gU);
  o.az = (Math.atan2(e, n) / D2R + 360) % 360; o.el = Math.atan2(u, Math.hypot(e, n)) / D2R; o.range = gRel.length(); return o;
}
const gInShadow = p => { const L = U.uSun.value, s = p.dot(L); return s < 0 && gT2.copy(p).addScaledVector(L, -s).length() < R; };   // Earth's shadow is a cylinder behind the planet

function groundBuild() {
  if (GV.ready) return;
  GV.domeMat = new THREE.ShaderMaterial({
    uniforms: { uUp: { value: new V3(0, 1, 0) }, uZen: { value: new THREE.Color(0x2a6ad4) }, uHor: { value: new THREE.Color(0x9cc8f0) }, uA: { value: 0 }, uHaze: { value: 0.22 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vD; uniform vec3 uUp, uZen, uHor; uniform float uA, uHaze; void main(){ float h = clamp(dot(normalize(vD), uUp), 0.0, 1.0); vec3 c = mix(uHor, uZen, pow(h, 0.5)); float a = max(uA, uHaze*exp(-h*16.0)); gl_FragColor = vec4(c, a); }',
    side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false });
  GV.dome = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 20), GV.domeMat);          // a daytime sky: drawn over the stars (renderOrder -1), under the Sun and Moon, fading in with the Sun's height
  GV.dome.frustumCulled = false; GV.dome.renderOrder = -1; GV.dome.layers.set(LAYER_SKY); GV.dome.visible = false; scene.add(GV.dome);
  GV.discMat = new THREE.MeshBasicMaterial({ color: 0x05070a, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });   // pulled toward the camera so it wins over the Earth sphere that sits at the same radius during the climb
  GV.disc = new THREE.Mesh(new THREE.CircleGeometry(3000, 48), GV.discMat);                // the ground: a flat disc, so the horizon is exact and the Sun and Moon set behind it
  GV.disc.frustumCulled = false; GV.disc.visible = false; scene.add(GV.disc);
  // a textured patch of ground (grass, dirt and gravel in a repeating pixel pattern) over the flat disc out to 2.5 km: it gives the ground something to read against while you look around, and its mipmaps smooth to the plain ground colour with distance, so nothing shimmers
  { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    g.fillStyle = '#cccccc'; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 220; i++) { const v = 150 + Math.floor(rnd() * 90), w = 1 + Math.floor(rnd() * 3), h = 1 + Math.floor(rnd() * 2); g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), w, h); }
    for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(70,70,70,.55)'; g.fillRect(Math.floor(rnd() * 62), Math.floor(rnd() * 62), 2, 2); }            // dark pebbles and gaps
    for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(245,245,245,.6)'; g.fillRect(Math.floor(rnd() * 60), Math.floor(rnd() * 62), 3 + Math.floor(rnd() * 3), 1); }    // dry streaks
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.repeat.set(5000 / 6, 5000 / 6);
    GV.patchMat = new THREE.MeshBasicMaterial({ map: t, color: 0x05070a, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4.5, polygonOffsetUnits: -4.5 });
    GV.grassTex = t;
    { const c2 = document.createElement('canvas'); c2.width = c2.height = 64; const g2 = c2.getContext('2d'); let s2 = 11; const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;          // snow: white drifts with soft blue shadows and a few glints
      g2.fillStyle = '#f4f8fc'; g2.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 90; i++) { g2.fillStyle = 'rgba(176,196,222,' + (0.18 + r2() * 0.25) + ')'; g2.fillRect(Math.floor(r2() * 62), Math.floor(r2() * 62), 2 + Math.floor(r2() * 5), 1 + Math.floor(r2() * 2)); }
      for (let i = 0; i < 40; i++) { g2.fillStyle = 'rgba(255,255,255,.9)'; g2.fillRect(Math.floor(r2() * 63), Math.floor(r2() * 63), 1, 1); }
      const t2 = new THREE.CanvasTexture(c2); t2.wrapS = t2.wrapT = THREE.RepeatWrapping; t2.magFilter = THREE.NearestFilter; t2.minFilter = THREE.LinearMipmapLinearFilter; t2.anisotropy = 8; t2.repeat.set(5000 / 6, 5000 / 6); GV.snowTex = t2; }
    GV.patch = new THREE.Mesh(new THREE.CircleGeometry(0.25, 48), GV.patchMat); GV.patch.frustumCulled = false; GV.disc.add(GV.patch); }
  GV.ready = true;
}
// models are drawn as markers instead (at 3500 times life size the ISS would be 380 km wide), and the Earth itself is the flat ground
function groundVisibility(on) {
  const show = !on;
  earth.visible = show; atmo.visible = show; irMesh.visible = show; mkPts.visible = show;
  for (const s of SATS) if (s.mesh) s.mesh.visible = show;
  for (const p of P) if (p.mesh) p.mesh.visible = show;
  if (sunBody && sunBody.mesh && sunBody.mesh.material) sunBody.mesh.material.transparent = on || !!GV.sunWasTransparent;   // so the Sun is drawn after the daytime sky, not before it
  GV.dome.visible = on; GV.disc.visible = on;
}
function groundEnter(city) {
  groundBuild();
  if (city !== undefined) GV.city = city;
  if (sunBody && sunBody.mesh && sunBody.mesh.material && GV.sunWasTransparent === undefined) GV.sunWasTransparent = sunBody.mesh.material.transparent;
  if (SESSION.on && !GV.helped) { GV.help = true; GV.helped = true; }
  state = 'ground'; firing = false; boost = false; drag = null; GV.drag = null; GV.lastT = performance.now(); GV.eye = 0.0002;
  groundVisibility(true); camera.near = gNear(); camera.fov = GV.fov; camera.updateProjectionMatrix(); camera.clearViewOffset(); groundAutoLook(); sitebarShow(true); streetWant(gSite());
}
function groundExit() {
  if (state !== 'ground') return;
  state = 'brief'; GV.drag = null; groundVisibility(false); sitebarShow(false); streetHide();
  camera.near = 1; camera.updateProjectionMatrix(); applyPov(); camera.up.set(0, 1, 0);
}
// any exact place: the search box, the latitude and longitude boxes and a click on the map all end up here
function groundSetSite(name, country, lat, lon) {
  GV.custom = [String(name).toUpperCase().slice(0, 24), String(country).toUpperCase().slice(0, 24), clamp(+lat, -89.9, 89.9), ((+lon + 540) % 360) - 180];
  if (state === 'ground') groundAutoLook(); sitebarSync(); streetWant(gSite());
}
// look at the most interesting thing above the horizon: the debris cloud if there is one, else the highest named craft, else the southern sky
function groundAutoLook() {
  groundFrame(); const sun = U.uSun.value; GV.sunEl = Math.asin(clamp(sun.dot(gU), -1, 1)) / D2R; groundScan();
  const debris = GV.objs.filter(o => o.kind === 'deb'), named = GV.objs.filter(o => o.kind === 'sat' && REAL[o.k] && !['iridium', 'gps', 'geo'].includes(o.k)).sort((a, b) => b.el - a.el);
  const pts = debris.length ? debris : named.length ? [named[0]] : [];
  if (!pts.length) { GV.az = 180; GV.el = 50; return; }
  let x = 0, y = 0, z = 0; for (const o of pts) { const a = o.az * D2R, e = o.el * D2R; x += Math.sin(a) * Math.cos(e); y += Math.cos(a) * Math.cos(e); z += Math.sin(e); }
  GV.az = (Math.atan2(x, y) / D2R + 360) % 360; GV.el = clamp(Math.asin(z / Math.hypot(x, y, z)) / D2R, 5, 80);
}
const gKey = o => o.kind === 'deb' ? 'd' + (o.p && o.p.id !== undefined ? o.p.id : o.name) : 's' + o.name;                       // a name for an object that stays the same from frame to frame
const groundCity = d => { GV.lock = null; GV.lockIgnore = null; GV.custom = null; GV.city = (GV.city + d + GROUND_CITIES.length) % GROUND_CITIES.length; groundAutoLook(); sitebarSync(); streetWant(gSite()); };
function groundKey(k) {
  if (GV.help) { GV.help = false; return; }                                                          // the first key closes the instruction panel
  if (k === 'l') launchStart();
  else if (k === 'escape' || k === 'g' || k === 'enter') groundExit();
  else if (k === '[' || k === ',') groundCity(-1);
  else if (k === ']' || k === '.') groundCity(1);
  else if (k === '=' || k === '+') GV.fov = clamp(GV.fov - 6, 25, 100);
  else if (k === '-') GV.fov = clamp(GV.fov + 6, 25, 100);
}
function groundFromHash() {
  update(0, performance.now());                          // at page load nothing has been placed yet: one zero-length step puts the satellites and debris where they start
  const h = location.hash, m = /(?:ground|launch)=([^&]+)/.exec(h); let ci = 0;   // a plain page load starts the session at the base: Charlotte, NC
  if (m) { const want = decodeURIComponent(m[1]).replace(/_/g, ' ').toUpperCase(), i = GROUND_CITIES.findIndex(c => c[0] === want); if (i >= 0) ci = i; }
  groundEnter(ci);
  const la = /[&#]la=(-?[\d.]+)/.exec(h), lo = /[&#]lo=(-?[\d.]+)/.exec(h);              // &la=78.2&lo=15.6: any exact spot (a shareable link). Not "lat=": the old #t= test hash would match its last two letters.
  if (la && lo) groundSetSite('CUSTOM SPOT', '', +la[1], +lo[1]);
  const am = /aim=([^&]+)/.exec(h);                      // &aim=hubble: point at the first object above the horizon whose name or kind matches (also a handy demo link)
  if (am) { const q = decodeURIComponent(am[1]).toUpperCase(), o = GV.objs.find(x => x.name.toUpperCase().includes(q) || x.k.toUpperCase().includes(q) || (q === 'DEBRIS' && x.kind === 'deb')); if (o) { GV.az = o.az; GV.el = clamp(o.el, -8, 89.5); } }
  for (const [k, f] of [['az', v => GV.az = v], ['el', v => GV.el = clamp(v, -8, 89.5)], ['fov', v => GV.fov = clamp(v, 25, 100)], ['speed', v => GV.speedI = 0]]) { const mm = new RegExp('[&#]' + k + '=(-?[\\d.]+)').exec(h); if (mm) f(+mm[1]); }
}

// ---- called by placeCamera every frame while state === 'ground'
function placeGround() {
  const now = performance.now(), dtR = Math.min(0.05, (now - GV.lastT) / 1000); GV.lastT = now;
  const az0 = GV.az, el0 = GV.el, kx = (hold('arrowright') ? 1 : 0) - (hold('arrowleft') ? 1 : 0), ky = (hold('arrowup') ? 1 : 0) - (hold('arrowdown') ? 1 : 0);
  GV.az = (GV.az + kx * 70 * dtR + 360) % 360; GV.el = clamp(GV.el + ky * 50 * dtR, -8, 89.5);
  // ---- lock-on: point the cross hair at a piece of junk or a satellite for a third of a second and the camera locks onto it and follows it across the sky. Dragging or the arrow keys let go (and that object is
  // not locked again until you have pointed away); pointing at the next one locks onto that. Launching or changing city also ends it.
  if (kx || ky || GV.drag) { if (GV.lock) GV.lockIgnore = GV.lock.key; GV.lock = null; GV.dwell = 0; GV.dwellKey = null; }
  else if (GV.lock) {
    const o = GV.objs.find(q => gKey(q) === GV.lock.key);
    if (!o) GV.lock = null; else { const f = 1 - Math.exp(-dtR * 6), da = ((o.az - GV.az + 540) % 360) - 180; GV.az = (GV.az + da * f + 360) % 360; GV.el = clamp(GV.el + (o.el - GV.el) * f, -8, 89.5); }
  } else if (GV.aim && gKey(GV.aim) !== GV.lockIgnore) {
    if (GV.dwellKey !== gKey(GV.aim)) { GV.dwellKey = gKey(GV.aim); GV.dwell = 0; } else if ((GV.dwell += dtR) >= 0.35) { GV.lock = { key: gKey(GV.aim) }; GV.dwell = 0; }
  } else { GV.dwell = 0; GV.dwellKey = null; if (!GV.aim) GV.lockIgnore = null; }
  { const dAz = Math.abs(((GV.az - az0 + 540) % 360) - 180), omega = (dAz * Math.cos(GV.el * D2R) + Math.abs(GV.el - el0)) / Math.max(dtR, 0.001); sfxTurn(state === 'ground' ? omega : 0); }       // the camera turning hums like an electric motor
  groundFrame();
  gDir(GV.az * D2R, GV.el * D2R, gT3);
  camera.position.copy(gO); camera.up.copy(gU); camera.lookAt(gT.copy(gO).addScaledVector(gT3, 100));
  if (Math.abs(camera.fov - GV.fov) > 0.01 || camera.near !== gNear()) { camera.near = gNear(); camera.fov = GV.fov; camera.updateProjectionMatrix(); }
  groundSky(1); streetSync();
}
// ---- clouds: soft cumulus drifting 1.2 to 3 km up, 2 to 7 km out, around the spot. How many depends on the place (lots in humid Miami, few in the desert, a grey overcast over snow), they dim at night, and the launch
// rises up through them. They are scenery: not map data.
const CLOUDS = { N: 30, spr: null, tex: null, last: 0 };
function cloudTexture() {
  const c = document.createElement('canvas'); c.width = 160; c.height = 90; const g = c.getContext('2d'); let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const puff = (x, y, r, a, shade) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(' + shade + ',' + a + ')'); gr.addColorStop(0.55, 'rgba(' + shade + ',' + a * 0.7 + ')'); gr.addColorStop(1, 'rgba(' + shade + ',0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  for (let i = 0; i < 9; i++) puff(26 + rnd() * 108, 52 + rnd() * 8 - 4, 20 + rnd() * 14, 0.75, '196,210,228');                    // the shaded underside
  for (let i = 0; i < 11; i++) puff(24 + rnd() * 112, 40 - rnd() * 14, 15 + rnd() * 17, 0.95, '255,255,255');                         // the bright, lumpy top
  const t = new THREE.CanvasTexture(c); return t;
}
function cloudStep(on, cover, day, tint) {
  if (!CLOUDS.spr) {
    CLOUDS.tex = cloudTexture(); CLOUDS.spr = [];
    for (let i = 0; i < CLOUDS.N; i++) {
      const m = new THREE.SpriteMaterial({ map: CLOUDS.tex, transparent: true, depthWrite: false, opacity: 0 }), sp = new THREE.Sprite(m); sp.frustumCulled = false;
      sp.userData = { az: Math.random() * Math.PI * 2, dist: 2000 + Math.random() * 5200, h: 1200 + Math.random() * 1800, w: 1700 + Math.random() * 2900, o: 0.55 + Math.random() * 0.4, rank: i / CLOUDS.N };
      scene.add(sp); CLOUDS.spr.push(sp);
    }
  }
  const now = performance.now(), dt = Math.min(0.05, (now - CLOUDS.last) / 1000); CLOUDS.last = now;
  for (const sp of CLOUDS.spr) {
    const u = sp.userData, show = on && u.rank < cover; sp.visible = show; if (!show) continue;
    u.az += dt * 0.0016; const x = Math.sin(u.az) * u.dist * 1e-4, y = Math.cos(u.az) * u.dist * 1e-4, z = u.h * 1e-4;
    sp.position.set(gO.x + gE.x * x + gN.x * y + gU.x * z, gO.y + gE.y * x + gN.y * y + gU.y * z, gO.z + gE.z * x + gN.z * y + gU.z * z);
    sp.scale.set(u.w * 1e-4, u.w * 0.46e-4, 1); sp.material.opacity = u.o * clamp(day * 1.1, 0.12, 1); sp.material.color.copy(tint).multiplyScalar(0.35 + 0.65 * day);
  }
}
const gCloudTint = new THREE.Color(0xffffff);
// ---- falling snow: flakes drifting down around the camera, only at snowy places
const SNOW = { N: 520, pts: null, loc: new Float32Array(520 * 3), pos: new Float32Array(520 * 3), last: 0 };
function snowStep(on) {
  if (!SNOW.pts) return; SNOW.pts.visible = false; return;   // no falling snow (it rendered as large white squares in Safari); the ground and roofs stay white
  if (!SNOW.pts) {
    for (let i = 0; i < SNOW.N; i++) { SNOW.loc[i * 3] = (Math.random() - 0.5) * 80; SNOW.loc[i * 3 + 1] = (Math.random() - 0.5) * 80; SNOW.loc[i * 3 + 2] = Math.random() * 32; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(SNOW.pos, 3));
    SNOW.pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0.92, depthWrite: false })); SNOW.pts.frustumCulled = false; scene.add(SNOW.pts);
  }
  SNOW.pts.visible = !!on; if (!on) return;
  const now = performance.now(), dt = Math.min(0.05, (now - SNOW.last) / 1000); SNOW.last = now;
  for (let i = 0; i < SNOW.N; i++) {
    const k = i * 3; SNOW.loc[k + 2] -= (1.1 + (i % 5) * 0.3) * dt; SNOW.loc[k] += Math.sin(now / 900 + i) * 0.5 * dt; SNOW.loc[k + 1] += Math.cos(now / 1100 + i * 1.7) * 0.4 * dt;
    if (SNOW.loc[k + 2] < -2) { SNOW.loc[k + 2] = 30; SNOW.loc[k] = (Math.random() - 0.5) * 80; SNOW.loc[k + 1] = (Math.random() - 0.5) * 80; }
    const x = SNOW.loc[k] * 1e-4, y = SNOW.loc[k + 1] * 1e-4, z = SNOW.loc[k + 2] * 1e-4;
    SNOW.pos[k] = gO.x + gE.x * x + gN.x * y + gU.x * z; SNOW.pos[k + 1] = gO.y + gE.y * x + gN.y * y + gU.y * z; SNOW.pos[k + 2] = gO.z + gE.z * x + gN.z * y + gU.z * z;
  }
  SNOW.pts.geometry.attributes.position.needsUpdate = true;
}
// The ground colour follows the place, so Phoenix, Anchorage and Miami do not look alike. A rough regional rule, on the game's fixed date (10 Feb): snow on the cold north and the high interior, sand
// and rust in the desert south-west, lush green in the humid south and the tropics, the temperate green elsewhere. It tints the flat ground; the real buildings, roads and parks on top come from the map data.
const gBiomes = { temperate: 0x34402e, snow: 0xe9eff7, desert: 0x6d5a3c, lush: 0x2c5a2a, dry: 0x5c5a38 };
function gBiome(la, lo) {
  const us = la > 24 && la < 72 && lo > -170 && lo < -66;
  if (us) {
    if (la > 60) return 'snow';                                                                                   // Alaska
    if (la > 31 && la < 42.5 && lo > -121 && lo < -102.5 && !(la > 36.5 && lo < -119)) return 'desert';             // AZ, NV, UT, NM, inland south-west
    if (la < 36.5 && lo > -118.5 && lo < -102 && la > 25 && !(lo > -106 && la > 33)) return 'desert';               // west Texas and the Mexican border country
    if (la > 42) return 'snow';                                                                                  // north of about 42 N: snow cover in February
    if (la > 39.5 && lo > -105 && lo < -66) return 'snow';                                                         // the north-east and the plains
    if (la < 31.5 && lo > -98 && lo < -80) return 'lush';                                                          // Gulf coast, Florida
    if (la < 35.5 && lo > -92 && lo < -75) return 'lush';                                                          // the humid south-east
    if (la < 22.5 && lo < -154) return 'lush';                                                                     // Hawaii
    if (la > 36 && lo > -125 && lo < -100) return 'dry';                                                           // Rockies and basin: dry brown
    return 'temperate';
  }
  if (Math.abs(la) < 23) return 'lush';                                                                           // the tropics
  if (la > 50) return 'snow'; if (la < -50) return 'snow';
  if (Math.abs(la) < 35 && Math.abs(lo) < 60 && la > 15) return 'desert';                                          // the Sahara and Arabia belt
  return 'temperate';
}
const gBiomeColour = new THREE.Color(0x34402e);
// the sky and the ground colour: how high is the Sun? that sets the blue of the dome, whether stars show, and the colour of the ground. `fade` (0..1) thins the dome and the ground out during the launch climb.
function groundSky(fade) {
  const sun = U.uSun.value; GV.sunEl = Math.asin(clamp(sun.dot(gU), -1, 1)) / D2R; GV.sunAz = (Math.atan2(sun.dot(gE), sun.dot(gN)) / D2R + 360) % 360;
  const day = clamp((GV.sunEl + 8) / 16, 0, 1);
  GV.domeMat.uniforms.uUp.value.copy(gU); GV.domeMat.uniforms.uA.value = Math.pow(day, 1.2) * 0.97 * fade; GV.domeMat.uniforms.uHaze.value = 0.22 * fade;
  GV.domeMat.uniforms.uZen.value.lerpColors(gCol.zen0, gCol.zen1, day); GV.domeMat.uniforms.uHor.value.lerpColors(gCol.hor0, gCol.hor1, day);
  { const sI = gSite(), bm = gBiome(sI[2], sI[3]); gBiomeColour.setHex(gBiomes[bm]); const wantTex = bm === 'snow' ? GV.snowTex : GV.grassTex; if (GV.patchMat.map !== wantTex) { GV.patchMat.map = wantTex; GV.patchMat.needsUpdate = true; } GV.snowy = bm === 'snow'; ST.snowy = GV.snowy; { const cover = { desert: 0.12, dry: 0.28, temperate: 0.5, lush: 0.68, snow: 0.6 }[bm]; gCloudTint.set(bm === 'snow' ? 0xdfe5ee : 0xffffff); cloudStep(state === 'ground' || (state === 'launch' && LA.phase === 'pad'), cover, day, gCloudTint); } snowStep(GV.snowy && (state === 'ground' || state === 'launch')); } GV.discMat.color.lerpColors(gCol.gnd0, gBiomeColour, day); GV.patchMat.color.copy(GV.discMat.color).multiplyScalar(1.22);   // the patch's pattern averages about 0.82, so it blends into the plain disc around it
  GV.dome.position.copy(gO); GV.disc.position.copy(gU).multiplyScalar(R); GV.disc.quaternion.setFromUnitVectors(AZ, gU);   // the ground is at the surface, GV.eye below the camera
  gSkyState = GV.sunEl > 0 ? 'DAYLIGHT' : GV.sunEl > -6 ? 'CIVIL TWILIGHT' : GV.sunEl > -12 ? 'TWILIGHT' : 'NIGHT';
}

// ---- what is above the horizon, from here, right now
const EYE_KINDS = ['iss', 'hubble', 'envisat', 'terra', 'aqua', 'iridium'];      // big enough to see without a telescope when sunlit against a dark sky
// The debris cloud is a feature of the mission's start (the Caribbean, where the Iridium 33 / Cosmos 2251 collision cloud is): only a place within 400 km of Miami shows the junk. Everywhere else the ground view shows
// the working satellites only.
const gJunkHere = () => true;   // the debris cloud is anchored over wherever you stand (see gAnchorDebris), so every site shows it
let gAnchorKey = '';
function gAnchorDebris() {   // re-seed the cloud over the current site (as the launch does) whenever the site changes
  const s = gSite(), key = s[2].toFixed(3) + ',' + s[3].toFixed(3); if (key === gAnchorKey) return; gAnchorKey = key;
  const st = state; setMissionSite(s[2], s[3]); startGame(); state = st;
  for (const p of P) if (p.mesh) p.mesh.visible = false;                                          // the new pieces are only markers in the ground view: never the 3D models
}
function groundScan() {
  gAnchorDebris();
  const L = [], dark = GV.sunEl < -6, tmp = { az: 0, el: 0, range: 0 };
  for (const s of SATS) {
    gAzEl(s.pos, tmp); if (tmp.el <= 0) continue;
    const sunlit = !gInShadow(s.pos);
    L.push({ kind: 'sat', s, name: s.name, desc: s.desc, k: s.kind, pos: s.pos, alt: Math.round((s.pos.length() - R) * 10), az: tmp.az, el: tmp.el, range: tmp.range * 10, sunlit, eye: dark && sunlit && EYE_KINDS.includes(s.kind), sx: -1, sy: -1 });
  }
  if (gJunkHere()) for (const p of ALIVE) {
    gAzEl(p.pos, tmp); if (tmp.el <= 0) continue;
    L.push({ kind: 'deb', p, name: p.name || 'DEBRIS', desc: String(p.type || 'DEBRIS'), k: String(p.size || ''), pos: p.pos, alt: Math.round((p.pos.length() - R) * 10), az: tmp.az, el: tmp.el, range: tmp.range * 10, sunlit: !gInShadow(p.pos), eye: false, sx: -1, sy: -1 });
  }
  GV.objs = L;
}

// ---- drawing
const gScreen = wp => { const s = toScreen(wp, gV); return (s.behind || s.x < -6 || s.x > W + 6 || s.y < -6 || s.y > H + 6) ? null : s; };
const gSigned = (v, p, n) => Math.abs(v).toFixed(1) + (v >= 0 ? p : n);
// a small compass dial at the side: the letters turn as you turn, the little mark at the top is the way you are facing, and the number is your heading in degrees (0 = north, 90 = east)
function drawCompass() {
  const cx = 448, cy = 98, r = 21, az = GV.az;
  pcircle(cx, cy, r + 2, 'rgba(4,10,18,.78)'); pcircle(cx, cy, r, 'rgba(120,170,220,.55)');
  for (let a = 0; a < 360; a += 30) { const ang = (a - az) * D2R, sn = Math.sin(ang), cs = Math.cos(ang), r0 = a % 90 ? r - 3 : r - 5; rect(Math.round(cx + sn * r0), Math.round(cy - cs * r0), 1, 1, a % 90 ? '#6f8aa8' : '#ffffff'); rect(Math.round(cx + sn * (r - 1)), Math.round(cy - cs * (r - 1)), 1, 1, '#6f8aa8'); }
  for (const [l, a] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) { const ang = (a - az) * D2R; ptext(l, Math.round(cx + Math.sin(ang) * (r - 9)), Math.round(cy - Math.cos(ang) * (r - 9)) - 3, l === 'N' ? '#ff6a5a' : '#ffd060', 1, 'center', true); }
  rect(cx - 1, cy - r - 5, 3, 2, '#7dffb0'); rect(cx, cy - r - 3, 1, 2, '#7dffb0');
  ptext(String(Math.round(az) % 360).padStart(3, '0') + ' DEG', cx, cy + r + 5, '#cfe6f2', 1, 'center', true);
}
function drawScanWindow(o, locked, t) {
  const sx = Math.round(o.sx), sy = Math.round(o.sy), col = locked ? '#ff6a5a' : '#ffd060', junk = o.kind === 'deb';
  // the reticle: a ring and corner brackets on the target, and a closing ring while the scan is building
  pcircle(sx, sy, 9, col); pcircle(sx, sy, 10, 'rgba(0,0,0,.55)');
  if (!locked && GV.dwell > 0) pcircle(sx, sy, 9 + Math.round(10 * (1 - GV.dwell / 0.35)), 'rgba(255,208,96,.55)');
  // the data panel on the right
  const w = 160, x0 = W - w - 5, y0 = 132, lines = [], p = o.p, real = REAL[o.k];
  const add = (txt, c) => lines.push([txt, c || '#f4d6cf']);
  const wrap = (txt, c) => pwrap(String(txt).toUpperCase(), (w - 12), 1).forEach(l => add(l, c));
  add('NAME', '#ff8a7a'); add(o.name.slice(0, 36), '#fff0c0');
  add('STATUS', '#ff8a7a'); add(junk ? (/ROCKET/.test(o.desc) ? 'SPACE JUNK: A SPENT ROCKET BODY' : 'SPACE JUNK: A DEAD PIECE') : 'WORKING SATELLITE: DO NOT SHOOT', junk ? '#ffb347' : '#58d6ff');
  lines.push(null);
  add('Background_', '#ff8a7a');
  wrap(junk ? 'FROM THE SPACE-TRACK CATALOGUE. IT NO LONGER WORKS AND CANNOT STEER: IT JUST DRIFTS' + (p && p.size ? ' (RADAR SIZE: ' + String(p.size).toUpperCase() + ')' : '') + '.' : (real ? real.note : o.desc), '#f4d6cf');
  add('Orbit_', '#ff8a7a');
  wrap('HEIGHT ' + o.alt + ' KM. RANGE ' + Math.round(o.range).toLocaleString('en-US') + ' KM. ' + (o.sunlit ? 'IN SUNLIGHT.' : "IN EARTH'S SHADOW."), '#f4d6cf');
  if (junk) {
    const mp = p ? modelP(p) : null; add('Outlook_', '#ff8a7a');
    if (mp === null) wrap('NO ESTIMATE FOR THIS KIND OF OBJECT.', '#f4d6cf');
    else wrap(mp >= MODEL_CUT ? 'LIKELY TO FALL WITHIN A YEAR AND BURN UP IN THE ATMOSPHERE: LEAVE IT, DO NOT WASTE AMMO. (' + Math.round(mp * 100) + '% CHANCE)' : 'LIKELY TO STAY UP FOR YEARS: A DANGER TO CLEAR. (' + Math.round((1 - mp) * 100) + '% CHANCE)', mp >= MODEL_CUT ? '#ffd9a0' : '#9dffc4');
  }
  const h = lines.length * 8 + 22;
  rect(x0, y0, w, h, 'rgba(26,6,10,.86)'); ctx.strokeStyle = locked ? '#ff6a5a' : '#c8453a'; ctx.strokeRect(x0 + .5, y0 + .5, w - 1, h - 1);
  rect(x0, y0, 36, 11, '#c8453a'); ptext('DATA', x0 + 18, y0 + 2, '#1a0608', 1, 'center'); ptext('SCAN RESULTS', x0 + 42, y0 + 2, '#ff8a7a', 1, 'left', true);
  ptext(locked ? 'LOCKED' : 'SCANNING', x0 + w - 5, y0 + 2, locked ? '#7dffb0' : '#ffd060', 1, 'right', true);
  lines.forEach((l, i) => { const y = y0 + 15 + i * 8; if (l === null) rect(x0 + 5, y + 3, w - 10, 1, 'rgba(200,69,58,.55)'); else ptext(l[0], x0 + 6, y, l[1], 1, 'left', true); });
  pline(sx, sy, x0, y0 + 6, 'rgba(255,106,90,.5)');
}
function drawGround(t) {
  ctx.clearRect(0, 0, W, H); ctx.imageSmoothingEnabled = false;
  groundScan();
  // (the dotted horizon rings and the N E S W letters on the sky are gone: they shimmered whenever the view moved. The compass at the side shows the direction instead.)
  drawCompass();
  // the Sun, Moon and bright planets (drawn by the sky itself; these are just labels)
  for (const b of bodies) {
    if (b.kind !== 'sun' && b.kind !== 'moon' && (!(b.mag < 1.5) || GV.sunEl > -3)) continue;      // planets are only labelled when the sky is dark enough to see them
    if (b.dirW.dot(gU) <= 0.01) continue;
    gT3.copy(b.dirW).multiplyScalar(5000).add(gO); const s = gScreen(gT3); if (s) ptext(String(b.name).toUpperCase(), s.x + 8, s.y - 3, b.kind === 'sun' ? '#ffe9a0' : '#cfd8e8', 1, 'left', true);
  }
  // markers: debris first (small, amber), then satellites (cyan; the named ones get labels, and a bright flare if the eye could see them)
  let junkOn = 0; const junkAll = GV.objs.filter(q => q.kind === 'deb'), junkN = junkAll.length;
  for (const pass of ['deb', 'sat']) for (const o of GV.objs) {
    if (o.kind !== pass) continue;
    const s = gScreen(o.pos); if (!s) continue; o.sx = s.x; o.sy = s.y; const x = Math.round(s.x), y = Math.round(s.y), dim = !o.sunlit;
    if (o.kind === 'deb') {                                                                                                                   // space junk: a clear amber marker with a ring and its name, readable against a bright daytime sky too
      const big = /ROCKET/.test(o.desc), w = big ? 6 : 5, col = dim ? '#c88a3a' : '#ffb347'; junkOn++;
      rect(x, y, w, w, col); pcircle(x + (w >> 1), y + (w >> 1), 8, 'rgba(0,0,0,.7)'); pcircle(x + (w >> 1), y + (w >> 1), 7, col);
      continue;
    }
    const named = REAL[o.k] && o.k !== 'iridium' && o.k !== 'gps' && o.k !== 'geo', col = o.eye ? '#ffffff' : dim ? '#3f8aa5' : '#58d6ff';
    if (named) { rect(x - 3, y - 1, 7, 3, '#000'); rect(x - 1, y - 3, 3, 7, '#000'); rect(x - 2, y, 5, 1, col); rect(x, y - 2, 1, 5, col); if (o.eye) { pcircle(x, y, 5, '#ffffff'); } }
    else if (o.k === 'iridium') { rect(x - 1, y - 1, 4, 4, '#000'); rect(x, y, 2, 2, col); } else { rect(x - 2, y - 1, 5, 3, '#000'); rect(x - 1, y - 2, 3, 5, '#000'); rect(x - 1, y, 3, 1, col); rect(x, y - 1, 1, 3, col); }
  }
  // where the junk is: a legend, and an arrow when none of it is on screen
  if (junkN) {
    ptext('AMBER = SPACE JUNK (' + junkN + ')   CYAN = SATELLITE', 4, 246, '#ffb347', 1, 'left', true);
    if (!junkOn) { let x = 0, y = 0, z = 0; for (const o of junkAll) { const a = o.az * D2R, e = o.el * D2R; x += Math.sin(a) * Math.cos(e); y += Math.cos(a) * Math.cos(e); z += Math.sin(e); }
      const cAz = (Math.atan2(x, y) / D2R + 360) % 360, cEl = Math.asin(z / Math.hypot(x, y, z)) / D2R, rel = ((cAz - GV.az + 540) % 360) - 180, up = cEl - GV.el;
      const txt = Math.abs(rel) < 8 ? (up > 0 ? 'SPACE JUNK: LOOK UP' : 'SPACE JUNK: LOOK DOWN') : (rel < 0 ? '<< SPACE JUNK: TURN LEFT ' + Math.round(-rel) + ' DEG' : 'SPACE JUNK: TURN RIGHT ' + Math.round(rel) + ' DEG >>');
      if (Math.floor(performance.now() / 400) % 2) ptext(txt, W / 2, 120, '#ffb347', 1, 'center', true); }
  }
  // what is under the cross hair
  let best = null, bd = 18 * 18; for (const o of GV.objs) { if (o.sx < 0) continue; const d = (o.sx - W / 2) * (o.sx - W / 2) + (o.sy - H / 2) * (o.sy - H / 2); if (d < bd) { bd = d; best = o; } }
  GV.aim = best;
  const cx = W / 2, cy = H / 2, hot = !!best, rc = hot ? '#ffd060' : 'rgba(255,255,255,.55)';
  rect(cx - 7, cy, 4, 1, rc); rect(cx + 4, cy, 4, 1, rc); rect(cx, cy - 7, 1, 4, rc); rect(cx, cy + 4, 1, 4, rc);
  if (best) { pcircle(Math.round(best.sx), Math.round(best.sy), 8, '#ffd060'); pline(cx, cy, best.sx, best.sy, 'rgba(255,208,96,.6)'); }
  // top left: where you stand
  const c = gSite(), d = new Date(Date.parse(BAKED.T0) + tE * TS * 1000), hh = d.getUTCHours() + d.getUTCMinutes() / 60, sol = ((hh + c[3] / 15) % 24 + 24) % 24;
  rect(0, 0, 150, 38, 'rgba(4,10,18,.72)'); ptext('<', 4, 4, '#ffd060', 2, 'left', true); ptext('>', 140, 4, '#ffd060', 2, 'left', true);
  ptext(c[0], 75, 5, '#ffd060', 1, 'center', true); ptext((c[1] ? c[1].slice(0, 9) + '  ' : '') + Math.abs(c[2]).toFixed(3) + (c[2] >= 0 ? 'N ' : 'S ') + Math.abs(c[3]).toFixed(3) + (c[3] >= 0 ? 'E' : 'W'), 75, 14, '#8cc4ff', 1, 'center', true);
  ptext('SUN ' + (GV.sunEl >= 0 ? '+' : '-') + Math.abs(Math.round(GV.sunEl)) + ' ' + gSkyState, 4, 32, GV.sunEl > 0 ? '#ffe9a0' : '#8cc4ff', 1, 'left', true);
  // top right: when, and how fast
  const stl = stLabel(), stc = stCredit(); rect(W - 204, 0, 204, stl ? (stc ? 46 : 37) : 28, 'rgba(4,10,18,.72)');
  ptext(d.toISOString().slice(0, 10) + ' ' + d.toISOString().slice(11, 16) + ' UTC', W - 4, 4, '#ffffff', 1, 'right', true);
  ptext('REAL-TIME CLOCK', W - 4, 13, '#8cc4ff', 1, 'right', true);
  ptext(GV.objs.length + ' ABOVE THE HORIZON', W - 4, 21, '#8cc4ff', 1, 'right', true);
  if (stl) ptext(stl, W - 4, 30, ST.status === 'ready' ? '#7dffb0' : '#ffb347', 1, 'right', true); if (stc) ptext(stc, W - 4, 39, '#8a98ad', 1, 'right', true);
  // daylight warning
  if (GV.sunEl > -6 && GV.objs.some(o => o.k !== 'deb')) ptext(GV.sunEl > 0 ? 'DAYLIGHT: SATELLITES CANNOT BE SEEN BY EYE. TRY A NIGHT CITY.' : 'TWILIGHT: ONLY THE BRIGHTEST CRAFT SHOW.', W / 2, 44, '#ffb347', 1, 'center', true);
  // the scan window on the side (the object you are pointing at or locked on to); it goes away when you move
  { const tg = GV.lock ? GV.objs.find(q => gKey(q) === GV.lock.key) : (best && gKey(best) !== GV.lockIgnore ? best : null); if (tg && tg.sx >= 0) drawScanWindow(tg, !!GV.lock, t); }
  ptext('POSITIONS ILLUSTRATIVE  10 FEB 2009', 4, H - 9, '#8a98ad', 1, 'left', true);
  drawChipRow([['< >', 'LOOK'], ['+ -', 'ZOOM'], [', .', 'CITY'], ['L', 'LAUNCH'], ['ESC', 'BACK']], W - 6, H - 18);
  if (GV.help) drawGroundHelp();
  const lb = 'LAUNCH FROM HERE  (L)', lw = twidth(lb, 1) + 12, lx = W - lw - 4, lon = Math.floor(t / 450) % 2;           // the launch button (clicked in 07_main.js, same rectangle)
  rect(lx, H - 38, lw, 14, '#101a28'); ctx.strokeStyle = lon ? '#ffd060' : '#b58a2a'; ctx.strokeRect(lx + .5, H - 37.5, lw - 1, 13); ptext(lb, lx + lw / 2, H - 34, '#ffd060', 1, 'center', true);
}

function gDiscOpacity(o) { GV.discMat.opacity = o; GV.patchMat.opacity = o; GV.discMat.transparent = GV.patchMat.transparent = o < 1; }

// the instruction panel when the ground view opens: how to look around the sky, zoom, change the city and launch; any key closes it
function drawGroundHelp() {
  const x = 70, y = 66, w = 340, h = 158; rect(0, 0, W, H, 'rgba(0,4,12,.45)'); rect(x, y, w, h, 'rgba(4,10,22,.95)'); ctx.strokeStyle = '#ffd060'; ctx.strokeRect(x + .5, y + .5, w - 1, h - 1); rect(x, y, w, 3, '#ffd060');
  ptext('LOOK AT THE SKY', x + 12, y + 9, '#ffd060', 2, 'left', true);
  const rows = [[['<', '>', '^', 'v'], 'LOOK AROUND  (OR DRAG)'], [['+', '-'], 'ZOOM  (OR THE WHEEL)'], [[',', '.'], 'CHANGE THE CITY'], [['L'], 'LAUNCH FROM HERE']];
  rows.forEach(([caps, txt], i) => { let cx = x + 14; const yy = y + 34 + i * 24; for (const c of caps) cx += keyCap(cx, yy, c); ptext(txt, x + 108, yy + 3, '#eaf2ff', 1.2, 'left', true); });
  ptext('AMBER RINGS ARE SPACE JUNK.  CYAN ARE WORKING SATELLITES.', x + w / 2, y + 132, '#9fb0c4', 1, 'center', true);
  if (Math.floor(performance.now() / 500) % 2) ptext('PRESS ANY KEY', x + w - 12, y + h - 12, '#8cc4ff', 1, 'right', true);
}
