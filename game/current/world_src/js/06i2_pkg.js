// ============================================================ saved street data: the baked US package and the browser's own cache, so a place never has to be drawn from the network twice.
// Order of lookup (06i_street.js streetFetch): 1) the package baked into this file (one place per US state, world_src/bake_us_buildings.py), 2) the browser cache (IndexedDB, filled by earlier live downloads),
// 3) the live download. Data: (c) OpenStreetMap contributors, ODbL.
const PKG_NEAR_M = 120;                                                                       // a baked place is used when the spot is within this many metres of it
const PKG = { mem: new Map(), db: null };
const pkgDist = (la1, lo1, la2, lo2) => { const k = 111320, dy = (la1 - la2) * k, dx = (lo1 - lo2) * k * Math.cos((la1 + la2) * Math.PI / 360); return Math.hypot(dx, dy); };
async function pkgInflate(b64) {                                                                // base64 -> gzip bytes -> JSON text -> array of ways in Overpass's own shape
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const text = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  return JSON.parse(text).map(w => ({ type: 'way', id: w.id, tags: w.tags, geometry: w.g.map(p => ({ lat: p[0], lon: p[1] })) }));
}
function pkgFind(site) {                                                                        // the baked place under this spot, if any
  if (typeof US_PKG === 'undefined') return null;
  let best = null, bd = PKG_NEAR_M;
  for (const s of US_PKG.sites) { const d = pkgDist(site[2], site[3], s[2], s[3]); if (d < bd) { bd = d; best = s; } }
  return best;
}
const pkgBaked = site => { const s = pkgFind(site); return s ? s[0] + ' / ' + s[1] : null; };
function idb() {                                                                                // the browser cache; null where the browser refuses (private windows, some file:// setups)
  if (PKG.db !== null) return PKG.db;
  PKG.db = new Promise(res => {
    try { const rq = indexedDB.open('spacecadet.street.v1', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('s'); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(false); } catch (e) { res(false); }
  });
  return PKG.db;
}
async function idbGet(key) { const db = await idb(); if (!db) return null; return new Promise(res => { try { const rq = db.transaction('s').objectStore('s').get(key); rq.onsuccess = () => res(rq.result || null); rq.onerror = () => res(null); } catch (e) { res(null); } }); }
async function idbPut(key, val) { const db = await idb(); if (!db) return; try { db.transaction('s', 'readwrite').objectStore('s').put(val, key); } catch (e) { /* cache full or blocked: not needed */ } }
// returns { elements, src } from the package or the browser cache, or null (then the caller downloads)
async function streetLocal(site, key) {
  const s = pkgFind(site);
  if (s) { try { const el = await pkgInflate(s[5]); return { elements: el, src: 'baked ' + s[0] }; } catch (e) { /* no DecompressionStream: fall through to the cache and the network */ } }
  const c = await idbGet(key); if (c && Array.isArray(c)) return { elements: c, src: 'saved' };
  return null;
}
