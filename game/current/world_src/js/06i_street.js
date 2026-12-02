// ============================================================ street scene: the real buildings, roads, water and parks around the spot, from OpenStreetMap, drawn flat-shaded in the game's retro style.
// Data: the public Overpass API (free, no key). When a place is chosen the game asks for everything within ST_R metres and draws it around the pad; if the service is unreachable or has nothing there, it falls back to
// a plain generic ground and says so on screen. The map data is (c) OpenStreetMap contributors (ODbL): the credit is shown on screen and under the game. Only the chosen coordinates are sent to the service.
// Buildings are extruded from their real footprints (height from the `height` or `building:levels` tag, else a plausible guess), roads are flat strips by road class, water and parks are flat fills.
// Everything is built in metres around the spot (x east, y north, z up) and placed on the Earth by a matrix; 1 m = 0.0001 world units.
const ST = { key: '', status: 'idle', nB: 0, nR: 0, nF: 0, group: null, timer: 0, abort: null, cache: new Map(), retried: new Set(), err: '', src: '', clear: null };
const ST_R = 280, ST_CLEAR = 75, ST_MAXB = 220;                                                  // radius fetched, the plaza kept clear for the pad and camera (m), most buildings drawn
const ST_ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const ST_WALL = ['#8c929b', '#a39a8f', '#7d8793', '#b0a79b', '#948f86', '#9aa1a8', '#a8a2a0', '#86909a'];
const ST_ROAD_W = { motorway: 14, trunk: 12, primary: 11, secondary: 9, tertiary: 8 };      // only the main streets: the small ones, paths and alleys cost triangles and show as clutter
const ST_GREEN = ['wood', 'scrub', 'grassland', 'forest', 'grass', 'meadow', 'recreation_ground', 'village_green', 'park', 'garden', 'pitch', 'playground'];
const sU = new V3(), sN = new V3(), sE = new V3(), sIn = new V3(), sT = new V3(), sMat = new THREE.Matrix4(), sScale = new V3(1e-4, 1e-4, 1e-4);

// the spot's own frame in world coordinates (same maths as groundFrame in 06f_ground.js, kept separate because the launch climb reuses gU for the ship)
function streetFrame(site) {
  const la = site[2] * D2R, lo = site[3] * D2R, a = earth.rotation.y, ca = Math.cos(a), sa = Math.sin(a);
  const xl = Math.cos(la) * Math.cos(lo), yl = Math.sin(la), zl = -Math.cos(la) * Math.sin(lo);
  sIn.set(xl * ca + zl * sa, yl, -xl * sa + zl * ca); sU.copy(sIn).applyQuaternion(envQ);
  sT.set(0, 1, 0).addScaledVector(sIn, -sIn.y).normalize(); sN.copy(sT).applyQuaternion(envQ); sE.crossVectors(sN, sU);
}
const stClear0 = () => [[0, 0, ST_CLEAR]], stBlocked = (x, y, r) => (ST.clear || stClear0()).some(z => Math.hypot(x - z[0], y - z[1]) < z[2] + r);      // zones kept free of buildings: the plaza around the camera, and (while launching) the pad and the line of sight
const stLabel = () => ST.status === 'loading' ? 'LOADING THE STREETS...' : '';                       // no building or street counts on screen: they mean nothing to the player
const stCredit = () => (ST.status === 'ready' ? '(C) OPENSTREETMAP CONTRIBUTORS' : '');

// ---- ask for a place (called whenever the spot changes). Typing or clicking around must not hammer the service, so it waits a moment; answers are remembered.
function streetWant(site) {
  const key = site[2].toFixed(4) + ',' + site[3].toFixed(4);
  if (key === ST.key) return;
  ST.key = key; streetClear(); ST.status = 'loading'; clearTimeout(ST.timer);
  const hit = ST.cache.get(key); if (hit) { streetBuild(hit, site, key); return; }
  ST.timer = setTimeout(() => streetFetch(site, key), 120);
}
function streetClear() {
  if (ST.abort) { ST.abort.abort(); ST.abort = null; }
  if (ST.group) { scene.remove(ST.group); ST.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); ST.group = null; }
  ST.nB = ST.nR = ST.nF = 0; ST.err = ''; ST.src = '';
}
function streetHide() { if (ST.group) ST.group.visible = false; }
async function streetFetch(site, key) {
  let ac = new AbortController(); ST.abort = ac;
  const local = await streetLocal(site, key);                                                       // the baked US package, or an earlier download kept in this browser
  if (key !== ST.key) return;
  if (local) { ST.cache.set(key, local.elements); streetBuild(local.elements, site, key); ST.from = local.src; return; }
  streetGeneric(site, key); if (key === ST.key) ST.status = 'loading';                                 // a placeholder town at once (labelled LOADING) while the real data is on its way: no empty ground to wait in
  const A ='(around:' + ST_R + ',' + site[2] + ',' + site[3] + ')';
  // three separate batches, each with its own limit, so that in a dense city the roads cannot use up the whole allowance and starve the buildings
  const q = '[out:json][timeout:25];way["building"]' + A + ';out geom 1500;way["highway"~"^(' + Object.keys(ST_ROAD_W).join('|') + ')$"]' + A + ';out geom 1200;' +
    '(way["natural"~"^(water|wood|scrub|grassland)$"]' + A + ';way["landuse"~"^(forest|grass|meadow|recreation_ground|village_green)$"]' + A + ';way["leisure"~"^(park|garden|pitch|playground)$"]' + A + ';way["waterway"="riverbank"]' + A + ';);out geom 300;';
  // ask all the servers at once and take the first good answer (one after the other, a slow server cost up to 12 s each); the losers are cancelled
  let elements = null;
  { const cs = [], stop = () => cs.forEach(c => { try { c.abort(); } catch (e) { /* already done */ } });
    ST.abort = { abort: stop };
    const one = async url => {
      const c = new AbortController(); cs.push(c); const to = setTimeout(() => c.abort(), 9000);
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: c.signal });
        if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); if (!(j && Array.isArray(j.elements))) throw new Error('no elements');
        return { el: j.elements, url };
      } finally { clearTimeout(to); }
    };
    const win = await new Promise(res => { let left = ST_ENDPOINTS.length; for (const u of ST_ENDPOINTS) one(u).then(res, e => { ST.err = String(e && e.message || e); if (--left === 0) res(null); }); });
    stop(); if (win) { elements = win.el; ST.src = win.url.replace(/^https:\/\/([^/]+).*/, '$1'); }
  }
  if (key !== ST.key) return;                                                                      // the spot changed while we waited
  if (!elements) {                                                                                  // the free service sometimes refuses a request: show the generic ground now, and try once more a few seconds later
    streetGeneric(site, key);
    if (!ST.retried.has(key)) { ST.retried.add(key); setTimeout(() => { if (key === ST.key && ST.status === 'generic') streetFetch(site, key); }, 5000); }
    return;
  }
  const from = ST.src; ST.cache.set(key, elements); idbPut(key, elements); streetBuild(elements, site, key); ST.from = from;      // streetBuild clears ST.src, so keep which server answered
}

// ---- turn OpenStreetMap elements into meshes
const stHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
function stBuffers() { return { pos: [], col: [], uv: [] }; }
function stPush(store, geo, colorFn) {                                                             // append a geometry's triangles, one colour per vertex
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { store.pos.push(p.getX(i), p.getY(i), p.getZ(i)); const c = colorFn(n ? n.getZ(i) : 1, n ? n.getX(i) : 0, n ? n.getY(i) : 0, p.getZ(i), p.getX(i), p.getY(i)); store.col.push(c.r, c.g, c.b); }
  if (g !== geo) g.dispose(); geo.dispose();
}
// flat fills (roads, water, parks) must win over the ground disc (polygon offset -4) and its textured patch (-4.5) but sit under the launch pad (-6)
function stMesh(store, flat, tex) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(store.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(store.col, 3));
  if (tex) g.setAttribute('uv', new THREE.Float32BufferAttribute(store.uv, 2));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, map: tex || null, side: THREE.DoubleSide, polygonOffset: flat, polygonOffsetFactor: flat ? -5 : 0, polygonOffsetUnits: flat ? -5 : 0 })); m.frustumCulled = false;
  return m;
}
// ---- how buildings look. Windows are a tiled texture (grey, so each building's own colour tints it): glass towers, brick blocks with small windows, and plain sheds. One cell = one floor by one bay.
const ST_TEX = {}, ST_CELL = { glass: 3.4, brick: 3.6, plain: 6 };
function stTex(kind) {
  if (ST_TEX[kind]) return ST_TEX[kind];
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  if (kind === 'glass') { g.fillStyle = '#c4cbd3'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#3d5878'; g.fillRect(1, 3, 30, 20); g.fillStyle = '#7f9dc0'; g.fillRect(1, 3, 30, 5); g.fillStyle = '#58769a'; g.fillRect(15, 3, 2, 20); g.fillStyle = '#e8ecf0'; g.fillRect(0, 26, 32, 2); }
  else if (kind === 'brick') { g.fillStyle = '#e6e2dc'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#d2cdc5'; for (let y = 2; y < 32; y += 4) g.fillRect(0, y, 32, 1); g.fillStyle = '#3a4656'; g.fillRect(10, 7, 12, 15); g.fillStyle = '#8fa8c4'; g.fillRect(10, 7, 12, 4); g.fillStyle = '#f2efe9'; g.fillRect(8, 22, 16, 2); g.fillStyle = '#2b3440'; g.fillRect(15, 7, 2, 15); }
  else { g.fillStyle = '#ecebe8'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#d9d7d3'; g.fillRect(0, 28, 32, 4); g.fillStyle = '#4d5866'; g.fillRect(11, 11, 10, 9); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.repeat.set(1 / ST_CELL[kind], 1 / ST_CELL[kind]);
  return (ST_TEX[kind] = t);
}
const ST_WALL_BRICK = ['#b9714f', '#a85f45', '#c98a63', '#9d6b55', '#b5a58f', '#c9bfa8'], ST_WALL_GLASS = ['#8aa0b8', '#7f97b2', '#9fb3c8', '#6f8aa6'], ST_WALL_PLAIN = ['#c9c5bc', '#bfc4c8', '#d3c7b0', '#a9b0b6'], ST_ROOFS = ['#8a4b3c', '#6e6a66', '#7a5a4a', '#5c6670'];
// a set of mesh stores for one scene: walls by window style (each its own texture), roofs and rooftop detail with plain vertex colours
const stSet = () => ({ glass: stBuffers(), brick: stBuffers(), plain: stBuffers(), roof: stBuffers() });
function stSetMeshes(S, grp) { for (const k of ['glass', 'brick', 'plain']) if (S[k].pos.length) grp.add(stMesh(S[k], false, stTex(k))); if (S.roof.pos.length) grp.add(stMesh(S.roof, false)); }
// extrude one footprint into walls (textured, in metres) and a flat roof; returns nothing. `hz` fades colours towards the horizon haze with distance, so far buildings do not shimmer.
function stWalls(S, kind, shape, z0, h, wallC, roofC, light, hz) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 1, steps: 1 }).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, W = S[kind], R_ = S.roof;
  for (let i = 0; i < p.count; i += 3) {
    const nz = n.getZ(i);
    if (nz < -0.8) continue;                                                                        // the underside is never seen
    const roof = nz > 0.8, st = roof ? R_ : W;
    for (let k = 0; k < 3; k++) { const j = i + k, x = p.getX(j), y = p.getY(j), z = p.getZ(j) + z0, c = (roof ? roofC : wallC).clone(); c.multiplyScalar(light(n.getZ(j), n.getX(j), n.getY(j))); hz(c, x, y);
      st.pos.push(x, y, z); st.col.push(c.r, c.g, c.b); if (!roof) st.uv.push(uv.getX(j), uv.getY(j)); }
  }
  g.dispose();
}
// pyramid-style roof for houses
function stHip(S, pts, z, rise, roofC, light, hz) {
  let cx = 0, cy = 0; for (const q of pts) { cx += q[0]; cy += q[1]; } cx /= pts.length; cy /= pts.length;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ux = b[0] - a[0], uy = b[1] - a[1], vx = cx - a[0], vy = cy - a[1], vz = rise;
    let nx = uy * vz, ny = -ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L; if (nx * (a[0] - cx) + ny * (a[1] - cy) < 0) { nx = -nx; ny = -ny; nz = -nz; }
    for (const [x, y, zz] of [[a[0], a[1], z], [b[0], b[1], z], [cx, cy, z + rise]]) { const c = roofC.clone().multiplyScalar(light(nz, nx, ny)); hz(c, x, y); S.roof.pos.push(x, y, zz); S.roof.col.push(c.r, c.g, c.b); }
  }
}
// one building, whatever its source: footprint points in metres, height, a seed for its colours. Picks the style from the height and size: houses (pitched roof), blocks (brick, windows), towers (glass, stepped crown), sheds.
function stBuilding(S, pts, h, seed, light, hz, tags) {
  let cx = 0, cy = 0, area = 0; for (const q of pts) { cx += q[0]; cy += q[1]; } cx /= pts.length; cy /= pts.length;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; } area = Math.abs(area) / 2;
  const r1 = stHash('a' + seed), r2 = stHash('b' + seed), pick = a => a[Math.floor(r1 * a.length) % a.length], vec = pts.map(q => new THREE.Vector2(q[0], q[1]));
  // what OpenStreetMap says about this building (kind, material, colours, roof shape) wins over the guesses from height and size, so a place looks like its own buildings
  const tg = tags || {}, bt = String(tg.building || ''), mat = String(tg['building:material'] || ''), tryCol = v => { if (!v) return null; const c = new THREE.Color(); try { c.set(String(v)); } catch (e) { return null; } return isFinite(c.r + c.g + c.b) ? c : null; };
  const houseTag = /^(house|detached|semidetached_house|residential|bungalow|terrace|cabin|farm|static_caravan)$/.test(bt), shedTag = /^(industrial|warehouse|garage|garages|shed|barn|hangar|service|retail|supermarket|carport|roof)$/.test(bt), blockTag = /^(apartments|dormitory|hotel|office|commercial|hospital|school|university|civic|public|government|church|cathedral|stadium)$/.test(bt);
  const house = houseTag ? area < 600 : !shedTag && !blockTag && h <= 10 && area < 220, tower = h >= 30 && !houseTag, shed = shedTag || (!house && !tower && (area > 900 || h < 7));
  const kind = /glass/.test(mat) ? 'glass' : /^(brick|stone|sandstone)$/.test(mat) ? 'brick' : /^(concrete|metal|steel|plaster|cement_block)$/.test(mat) ? 'plain' : tower ? 'glass' : shed ? 'plain' : 'brick';
  const bc = tryCol(tg['building:colour']), rc = tryCol(tg['roof:colour']);
  const wallC = bc ? bc.clone().lerp(new THREE.Color('#9aa1a8'), 0.15) : new THREE.Color(pick(ST.pal && kind !== 'glass' ? ST.pal : kind === 'glass' ? ST_WALL_GLASS : kind === 'plain' ? ST_WALL_PLAIN : ST_WALL_BRICK)), roofC = rc ? rc.clone() : new THREE.Color(house ? pick(ST_ROOFS) : '#6f757c');
  if (ST.snowy) roofC.lerp(new THREE.Color('#f4f8fc'), 0.88);                                         // snow on the roofs at snowy places
  const flatRoof = /^(flat)$/.test(String(tg['roof:shape'] || ''));
  const top = tower && pts.length <= 10 ? h * 0.82 : h, shape = new THREE.Shape(vec);
  stWalls(S, kind, shape, 0, top, wallC, roofC, light, hz);
  if (top < h) {                                                                                   // a stepped crown on towers: a narrower block on top
    const sc = 0.7, inner = new THREE.Shape(pts.map(q => new THREE.Vector2(cx + (q[0] - cx) * sc, cy + (q[1] - cy) * sc)));
    stWalls(S, kind, inner, top, h - top, wallC.clone().multiplyScalar(1.08), roofC, light, hz);
  }
  if (house && !flatRoof) stHip(S, pts, h, 1.8 + 1.6 * r2, roofC, light, hz);
  else if (h > 10 && area > 60) {                                                                  // rooftop plant: a box or two
    const nb = 1 + Math.floor(r2 * 2.99);
    for (let i = 0; i < nb; i++) { const bx = cx + (stHash('x' + seed + i) - 0.5) * Math.sqrt(area) * 0.4, by = cy + (stHash('y' + seed + i) - 0.5) * Math.sqrt(area) * 0.4, g = new THREE.BoxGeometry(2 + 2.4 * stHash('w' + seed + i), 2 + 2 * stHash('d' + seed + i), 1.6 + 1.4 * stHash('e' + seed + i)); g.translate(bx, by, h + 0.9);
      stPush(S.roof, g, (nz, nx, ny, z, x, y) => { const c = new THREE.Color('#8b9097').multiplyScalar(light(nz, nx, ny)); hz(c, x, y); return c; }); }
  }
}
function streetBuild(elements, site, key) {
  if (key !== ST.key) return; const t0 = performance.now();
  const demo = ST.src === 'demo'; streetClear(); streetFrame(site);
  const lat0 = site[2], lon0 = site[3], kx = 111320 * Math.cos(lat0 * D2R), ky = 110574, sun = U.uSun.value;
  const sl = { x: sun.dot(sE), y: sun.dot(sN), z: sun.dot(sU) }, sunEl = Math.asin(clamp(sl.z, -1, 1)) / D2R, day = clamp((sunEl + 8) / 16, 0.16, 1);
  const light = (nz, nx, ny) => { const d = Math.max(0, nx * sl.x + ny * sl.y + nz * sl.z), l = Math.round((0.55 + 0.45 * d) * 3) / 3; return clamp(l * day + 0.06, 0, 1); };    // stepped light, like the game's own shading
  const toM = pt => [(pt.lon - lon0) * kx, (pt.lat - lat0) * ky];
  const B = stSet(), F = stBuffers(), R_ = stBuffers(); let nB = 0, nR = 0, nF = 0;
  const hazeC = new THREE.Color('#aebfd2').multiplyScalar(0.3 + 0.7 * day), hz = (c, x, y) => c.lerp(hazeC, clamp((Math.hypot(x, y) - 110) / 330, 0, 1) * 0.55);      // far things fade towards the horizon haze
  const bl = [], rs = [];                                                                          // rs: road segments [x1, y1, x2, y2, half width], so added buildings stay off the roads
  for (const e of elements) {
    if (e.type !== 'way' || !e.geometry || e.geometry.length < 2 || !e.tags) continue;
    const t = e.tags, pts = e.geometry.map(toM);
    if (t.building) {
      if (pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.01) pts.pop();
      if (pts.length < 3) continue;
      let cx = 0, cy = 0, near = 1e9; for (const p of pts) { cx += p[0]; cy += p[1]; near = Math.min(near, Math.hypot(p[0], p[1])); }
      if (near < ST_CLEAR || pts.some(p => stBlocked(p[0], p[1], 0)) || stBlocked(cx / pts.length, cy / pts.length, 0)) continue;       // keep the plaza, and the pad area, clear
      if (Math.hypot(cx / pts.length, cy / pts.length) > 260) continue;                                // beyond the haze nobody can see it
      bl.push({ e, pts, d: Math.hypot(cx / pts.length, cy / pts.length) });
    } else if (t.highway && ST_ROAD_W[t.highway]) {
      const w = ST_ROAD_W[t.highway], col0 = new THREE.Color('#3b4047').multiplyScalar(day * 0.9 + 0.1);
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1]; if (Math.hypot(a[0], a[1]) > 260 || Math.hypot(b[0], b[1]) > 260) continue;
        const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 0.1) continue; rs.push([a[0], a[1], b[0], b[1], w / 2]); const px = -dy / L * w / 2, py = dx / L * w / 2, z = 0.06;
        const vs = [[a[0] + px, a[1] + py], [a[0] - px, a[1] - py], [b[0] + px, b[1] + py], [b[0] + px, b[1] + py], [a[0] - px, a[1] - py], [b[0] - px, b[1] - py]]; for (const v of vs) { const c = col0.clone(); hz(c, v[0], v[1]); R_.pos.push(v[0], v[1], z); R_.col.push(c.r, c.g, c.b); } nR++;
      }
    } else if ((t.natural === 'water' || t.waterway === 'riverbank' || ST_GREEN.includes(t.natural) || ST_GREEN.includes(t.landuse) || ST_GREEN.includes(t.leisure)) && pts.length >= 4) {
      if (pts.every(p => Math.hypot(p[0], p[1]) > ST_R * 1.6)) continue;
      const water = t.natural === 'water' || t.waterway === 'riverbank', col = new THREE.Color(water ? '#2f6f9c' : '#4f7d47').multiplyScalar(day * 0.9 + 0.1);
      try { const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])))); g.translate(0, 0, 0.03); stPush(F, g, (nz, nx, ny, z, x, y) => { const c = col.clone(); hz(c, x, y); return c; }); nF++; } catch (err) { /* a degenerate polygon: skip it */ }
    }
  }
  bl.sort((a, b) => a.d - b.d);
  for (const b of bl.slice(0, ST_MAXB)) {
    const t = b.e.tags; let h = parseFloat(t.height); if (!(h > 0)) { const lv = parseFloat(t['building:levels']); h = lv > 0 ? lv * 3.2 : 6 + 9 * stHash(String(b.e.id)); } h = clamp(h, 3, 300);
    try { stBuilding(B, b.pts, h, b.e.id, light, hz, t); nB++; } catch (err) { /* a degenerate footprint: skip it */ }
  }
  ST.filled = 0; ST.style = '';
  if (!demo && nB < 90) {                                                                          // thin map data (a baked place can be a park or a river): add buildings in the style of the place, clear of the real ones and the roads
    const prof = stProfile(site), cents = bl.map(b => { let x = 0, y = 0; for (const p of b.pts) { x += p[0]; y += p[1]; } return [x / b.pts.length, y / b.pts.length]; });
    const nearRoad = (x, y, r) => rs.some(q => { const dx = q[2] - q[0], dy = q[3] - q[1], L2 = dx * dx + dy * dy || 1, t = clamp(((x - q[0]) * dx + (y - q[1]) * dy) / L2, 0, 1); return Math.hypot(x - (q[0] + t * dx), y - (q[1] + t * dy)) < q[4] + r * 0.6 + 3; });
    const add = stGenBlocks(B, light, hz, key + 'fill', prof, (x, y, r) => stBlocked(x, y, r) || cents.some(c => Math.hypot(c[0] - x, c[1] - y) < r + 16) || nearRoad(x, y, r), 110 - nB);
    nB += add; ST.filled = add; ST.style = prof.label;
  }
  if (nB + nR + nF === 0) { streetGeneric(site, key); return; }
  ST.dbg = [B.glass.pos.length + B.brick.pos.length + B.plain.pos.length + B.roof.pos.length, F.pos.length, R_.pos.length, nB, nR, nF];
  const grp = new THREE.Group(); grp.matrixAutoUpdate = false;
  if (F.pos.length) grp.add(stMesh(F, true)); if (R_.pos.length) grp.add(stMesh(R_, true)); stSetMeshes(B, grp);
  grp.visible = false; scene.add(grp); ST.group = grp; ST.nB = nB; ST.nR = nR; ST.nF = nF; ST.status = demo ? 'demo' : 'ready'; ST.buildMs = Math.round(performance.now() - t0);
}
// ---- each place its own look. A place profile decides how tall and dense the generic buildings are and what colours they wear: New York and Chicago get a crowded skyline of glass and stone towers, Miami pastel
// high-rises, Phoenix low sand-coloured blocks, a small town low houses. It is a rule of thumb from the place's size (its rank in the places list) and the region, not the real buildings. It is used for the
// placeholder town while real data loads, where there is no map data, and to fill in thin map data (a baked place with few mapped buildings): those are labelled as added, never passed off as real.
const ST_SKY = { 'CHARLOTTE': 0.8, 'NEW YORK': 1, 'CHICAGO': 0.95, 'TOKYO': 1, 'SHANGHAI': 0.95, 'BEIJING': 0.85, 'MIAMI': 0.85, 'HOUSTON': 0.8, 'SAN FRANCISCO': 0.8, 'SEATTLE': 0.75, 'BOSTON': 0.75, 'LOS ANGELES': 0.7, 'DALLAS': 0.7, 'ATLANTA': 0.7,
  'PHILADELPHIA': 0.7, 'SAO PAULO': 0.85, 'SYDNEY': 0.75, 'LONDON': 0.65, 'MOSCOW': 0.65, 'DENVER': 0.55, 'MINNEAPOLIS': 0.55, 'DETROIT': 0.5, 'MEXICO CITY': 0.55, 'NEW DELHI': 0.5, 'CAIRO': 0.45, 'HONOLULU': 0.55, 'PHOENIX': 0.45, 'LAS VEGAS': 0.5 };
const ST_PAL = { desert: ['#d3b58a', '#c39a68', '#e0c9a0', '#b48a58', '#cdb08a'], lush: ['#f2dcc8', '#eab9bd', '#c4e6d9', '#f4e7b0', '#c9dbf1', '#f6c8a6'], snow: ['#c9ccd2', '#aeb4bd', '#b9a89a', '#9aa1a8'] };
function stProfile(site) {
  const la = site[2], lo = site[3]; let best = null, bd = 80000, rank = 9999;
  for (let i = 0; i < GROUND_PLACES.length; i++) { const q = GROUND_PLACES[i], dy = (q[2] - la) * 111000, dx = (q[3] - lo) * 111000 * Math.cos(la * D2R), d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = q; rank = i; } }
  const names = [String(site[0] || '').toUpperCase(), best ? best[0].toUpperCase() : ''], hit = names.find(n => ST_SKY[n] !== undefined);
  const T = hit ? ST_SKY[hit] : rank < 15 ? 1 : rank < 60 ? 0.78 : rank < 150 ? 0.58 : rank < 350 ? 0.38 : rank < 700 ? 0.22 : 0.1, biome = gBiome(la, lo);
  const low = biome === 'desert' ? T < 0.6 : T < 0.2;
  const label = T >= 0.75 ? 'SKYLINE' : T >= 0.5 ? 'HIGH-RISE' : T >= 0.3 ? 'MID-RISE' : low ? 'LOW-RISE' : 'TOWN';
  return { T, low, pal: ST_PAL[biome === 'lush' && T < 0.4 ? 'snow' : biome] || null, label, biome };
}
function stGenHeight(prof, kb, i, dist) {                                                          // a building's height from the place: tall in the middle of a big city, low on the edge and in small places
  const r = stHash(kb + 'h' + i), u = stHash(kb + 't' + i), core = Math.max(0, 1 - dist / (110 + 170 * prof.T));
  if (prof.low) return 3.5 + r * 6;
  if (u < prof.T * (0.12 + 0.75 * core)) return 45 + (40 + 260 * prof.T) * core * stHash(kb + 'u' + i) + 30 * r;                  // a tower
  return 7 + r * (12 + 26 * prof.T * core);
}
// a block of one to four buildings in each cell of a street grid; `avoid(x, y, r)` says where not to build. Returns how many were made.
function stGenBlocks(B, light, hz, sd, prof, avoid, maxN) {
  const rot = stHash(sd + 'rot') * Math.PI, cr = Math.cos(rot), sr = Math.sin(rot), PITCH = 64, RW = 8; let n = 0;
  ST.pal = prof.pal;
  for (let bi = -4; bi < 4; bi++) for (let bj = -4; bj < 4; bj++) {
    const kb = sd + 'b' + bi + '_' + bj, dist = Math.hypot(bi + 0.5, bj + 0.5) * PITCH, cnt = 1 + Math.floor(stHash(kb + 'n') * 4 * (0.6 + 0.6 * prof.T));
    for (let i = 0; i < cnt && n < maxN; i++) {
      const ox = (stHash(kb + 'x' + i) - 0.5) * (PITCH - RW - 22), oy = (stHash(kb + 'y' + i) - 0.5) * (PITCH - RW - 22), w = 12 + stHash(kb + 'w' + i) * 22, d = 12 + stHash(kb + 'd' + i) * 22;
      const lx = bi * PITCH + PITCH / 2 + ox, ly = bj * PITCH + PITCH / 2 + oy, x = lx * cr - ly * sr, y = lx * sr + ly * cr;
      if (avoid(x, y, Math.max(w, d) * 0.7)) continue;
      const house = stHash(kb + 'k' + i) < (prof.low ? 0.8 : 0.45 * (1 - 0.7 * prof.T)) && dist > (prof.low ? 30 : 90), h = house ? 4.5 + stHash(kb + 'h' + i) * 4.5 : stGenHeight(prof, kb, i, dist);
      const tower = h >= 45, ww = house ? 8 + stHash(kb + 'w' + i) * 6 : tower ? 14 + stHash(kb + 'w' + i) * 14 : w, dd = house ? 7 + stHash(kb + 'd' + i) * 5 : tower ? 14 + stHash(kb + 'd' + i) * 14 : d;
      const pts = [[-ww / 2, -dd / 2], [ww / 2, -dd / 2], [ww / 2, dd / 2], [-ww / 2, dd / 2]].map(([u, v]) => [x + u * cr - v * sr, y + u * sr + v * cr]);
      stBuilding(B, pts, h, kb + i, light, hz); n++;
    }
  }
  ST.pal = null; return n;
}
// no data (service unreachable, or nothing mapped here): build a generic town (a street grid with blocks of buildings) plus low rocks and shrubs, so the place is never an empty plain.
// Seeded by the spot, so it is the same each time. It says GENERIC TOWN on screen, because these are not the real buildings.
function streetGeneric(site, key) {
  if (key !== ST.key) return;
  streetClear(); streetFrame(site);
  const sun = U.uSun.value, sl = { x: sun.dot(sE), y: sun.dot(sN), z: sun.dot(sU) }, day = clamp((Math.asin(clamp(sl.z, -1, 1)) / D2R + 8) / 16, 0.16, 1);
  const light = (nz, nx, ny) => { const d = Math.max(0, nx * sl.x + ny * sl.y + nz * sl.z), l = Math.round((0.55 + 0.45 * d) * 3) / 3; return clamp(l * day + 0.06, 0, 1); };
  const B = stSet(), R_ = stBuffers(), sd = key, rot = stHash(sd + 'rot') * Math.PI, cr = Math.cos(rot), sr = Math.sin(rot), PITCH = 64, RW = 8; let n = 0;
  const rc = new THREE.Color('#3b4047').multiplyScalar(day * 0.9 + 0.1), hazeC = new THREE.Color('#aebfd2').multiplyScalar(0.3 + 0.7 * day), hz = (c, x, y) => c.lerp(hazeC, clamp((Math.hypot(x, y) - 110) / 330, 0, 1) * 0.55);
  for (let gi = -4; gi <= 4; gi++) for (const horiz of []) {                              // (no street grid: only buildings)
    const c = gi * PITCH + PITCH / 2, a = [-290, c], b = [290, c], q = horiz ? [a, b] : [[a[1], a[0]], [b[1], b[0]]];
    const P = q.map(v => [v[0] * cr - v[1] * sr, v[0] * sr + v[1] * cr]), dx = P[1][0] - P[0][0], dy = P[1][1] - P[0][1], L = Math.hypot(dx, dy), px = -dy / L * RW / 2, py = dx / L * RW / 2;
    R_.pos.push(P[0][0] + px, P[0][1] + py, 0.06, P[0][0] - px, P[0][1] - py, 0.06, P[1][0] + px, P[1][1] + py, 0.06, P[1][0] + px, P[1][1] + py, 0.06, P[0][0] - px, P[0][1] - py, 0.06, P[1][0] - px, P[1][1] - py, 0.06);
    for (const v of [[P[0][0] + px, P[0][1] + py], [P[0][0] - px, P[0][1] - py], [P[1][0] + px, P[1][1] + py], [P[1][0] + px, P[1][1] + py], [P[0][0] - px, P[0][1] - py], [P[1][0] - px, P[1][1] - py]]) { const c = rc.clone(); hz(c, v[0], v[1]); R_.col.push(c.r, c.g, c.b); }
  }
  const prof = stProfile(site); ST.style = prof.label; n = stGenBlocks(B, light, hz, sd, prof, (x, y, r) => stBlocked(x, y, r), 400);
  for (let i = 0; i < 70; i++) {                                                                      // low rocks and shrubs in the open
    const a = stHash(sd + 'a' + i) * Math.PI * 2, r = 22 + Math.sqrt(stHash(sd + 'r' + i)) * 200, w = 0.5 + stHash(sd + 'w' + i) * 2.2, h = 0.3 + stHash(sd + 'h' + i) * 1.6, shrub = stHash(sd + 's' + i) < 0.55;
    if (stBlocked(Math.cos(a) * r, Math.sin(a) * r, 2)) continue;
    const c = new THREE.Color(shrub ? '#4d6b3f' : '#8a857b').multiplyScalar(0.5 + 0.5 * stHash(sd + 'k' + i));
    const g = new THREE.BoxGeometry(w, w * (0.8 + stHash(sd + 'd' + i) * 0.5), h * (shrub ? 1.6 : 1)); g.translate(Math.cos(a) * r, Math.sin(a) * r, h * (shrub ? 0.8 : 0.5));
    stPush(B.roof, g, (nz, nx, ny, z, x, y) => { const c2 = c.clone().multiplyScalar(0.55 + 0.45 * (nz > 0.5 ? 1 : 0.7)); hz(c2, x, y); return c2; });
  }
  const grp = new THREE.Group(); grp.matrixAutoUpdate = false; if (R_.pos.length) grp.add(stMesh(R_, true)); stSetMeshes(B, grp); grp.visible = false; scene.add(grp);
  ST.group = grp; ST.nB = n; ST.status = 'generic';
}
// rebuild the scenery for the current spot (the keep-clear zones changed): from the cache if the real data came, else the generic town
function streetRebuild(site) {
  const key = ST.key || (site[2].toFixed(4) + ',' + site[3].toFixed(4)), hit = ST.cache.get(key); ST.key = key;
  if (hit) streetBuild(hit, site, key); else if (ST.status === 'generic' || ST.status === 'town') streetGeneric(site, key);
}

// ---- called every frame by the ground view and the launch: put the scenery on the Earth at the spot, and hide it once we are high
function streetSync() {
  if (!ST.group) return;
  streetFrame(gSite());
  sMat.makeBasis(sE, sN, sU).scale(sScale).setPosition(sT.copy(sU).multiplyScalar(R)); ST.group.matrix.copy(sMat); ST.group.matrixWorldNeedsUpdate = true;
  const high = state === 'launch' && LA.phase === 'climb' && ship.pos.length() - R > 0.6;          // ~6 km up the streets are just a smudge
  ST.group.visible = (state === 'ground' || state === 'launch') && !high && true;      // B hides the buildings in the sky view; they always show on the launch pad
}

// ---- a sample neighbourhood in OpenStreetMap's exact response format, for tests (#streetdemo): a street grid, blocks of buildings of different heights, a park and a pond
function streetDemoElements(lat0, lon0) {
  const kx = 111320 * Math.cos(lat0 * D2R), ky = 110574, ll = (x, y) => ({ lat: lat0 + y / ky, lon: lon0 + x / kx }), els = []; let id = 1;
  const way = (tags, pts) => els.push({ type: 'way', id: id++, tags, geometry: pts.map(p => ll(p[0], p[1])) });
  for (const x of [-210, -70, 70, 210]) way({ highway: x === 70 ? 'primary' : 'residential' }, [[x, -280], [x, 280]]);
  for (const y of [-210, -70, 70, 210]) way({ highway: y === -70 ? 'secondary' : 'residential' }, [[-280, y], [280, y]]);
  way({ leisure: 'park' }, [[100, 90], [190, 90], [190, 190], [100, 190], [100, 90]]); way({ natural: 'water' }, [[-190, 90], [-120, 90], [-120, 150], [-190, 150], [-190, 90]]);
  for (let bx = -280; bx < 280; bx += 70) for (let by = -280; by < 280; by += 70) {
    const x0 = bx + 12, y0 = by + 12, w = 46, c = Math.hypot(x0 + 23, y0 + 23); if (c < 90) continue; if (x0 > 95 && x0 < 195 && y0 > 85 && y0 < 195) continue; if (x0 < -115 && x0 > -195 && y0 > 85 && y0 < 155) continue;
    const tags = { building: 'yes' }, r = stHash('b' + bx + ',' + by); if (r < 0.3) tags['building:levels'] = String(2 + Math.floor(r * 30)); else if (r < 0.45) tags.height = String(30 + Math.floor(r * 90));
    way(tags, [[x0, y0], [x0 + w, y0], [x0 + w, y0 + w * 0.8], [x0, y0 + w * 0.8], [x0, y0]]);
  }
  return els;
}
