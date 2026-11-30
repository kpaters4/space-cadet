// ============================================================ the team's reentry API (D4), as the HINT and as MODEL-9's brain.
// Contract: Hayden's api/serve.py on the final-site branch (POST /predict with perigee_km, apogee_km, perigee_km_30d_ago, inclination_deg, bstar, object_type, rcs_size, age_days, f107_81d_mean, ap_27d_mean;
// answers probability, reenters_within_365d, threshold, out_of_training_range, model_version).
// Where the URL comes from: ?api=https://... on the page address, or window.SPACE_CADET_API set by the page that embeds the game. With neither, or when the service does not answer, the game keeps the model
// that is bundled in this file (model_game.js / pool_game.js) and says so on screen. A round is scored while the launch plays, so a cold Modal container has about a minute to wake up.
const API = { url: '', state: 'none', version: '', n: 0, err: '' };      // state: none (no URL) | loading | live | offline (URL set, but no answer: bundled model)
{ const q = /[?&]api=([^&#]+)/.exec(location.search); API.url = (q ? decodeURIComponent(q[1]) : (typeof window.SPACE_CADET_API === 'string' ? window.SPACE_CADET_API : '')).replace(/\/+$/, ''); if (/^https?:\/\//.test(API.url)) API.state = 'idle'; else API.url = ''; }
const API_TYPES = ['DEBRIS', 'ROCKET BODY', 'UNKNOWN', 'TBA'], API_SIZES = ['SMALL', 'MEDIUM', 'LARGE'];
const apiLabel = () => STUDY.on && STUDY.modelSrc ? (STUDY.modelSrc === 'api' ? 'AI: TEAM API LIVE' : API.url ? 'AI: TEAM MODEL, SAVED (API NOT READY)' : 'AI: TEAM MODEL, SAVED') : API.state === 'live' ? 'AI: TEAM API LIVE' : API.state === 'loading' ? 'AI: CONNECTING TO API...' : API.state === 'offline' ? 'AI: TEAM MODEL, SAVED (API OFFLINE)' : 'AI: TEAM MODEL, SAVED';
function apiBody(r) {                                                                                  // one study row -> the API's fields, clamped into the ranges it accepts
  const per = clamp(r.perigee, 100, 2000);
  return { perigee_km: per, apogee_km: clamp(Math.max(r.apogee, per), 100, 50000), perigee_km_30d_ago: clamp(r.per30, 100, 2000), inclination_deg: clamp(r.inc, 0, 180), bstar: clamp(r.bstar, -1, 1),
    object_type: API_TYPES.includes(r.type) ? r.type : 'UNKNOWN', rcs_size: API_SIZES.includes(r.size) ? r.size : 'UNKNOWN', age_days: clamp(r.age * 365.25, 0, 30000), f107_81d_mean: clamp(r.f107, 50, 400), ap_27d_mean: clamp(r.ap, 0, 400) };
}
const apiToGame = (p, thr) => thr > 0 && thr < 1 ? (p >= thr ? 0.5 + 0.5 * (p - thr) / (1 - thr) : 0.5 * p / thr) : p;   // the API's own yes/no threshold becomes the game's 50% line, so MODEL_CUT and "sure/unsure" keep their meaning
async function apiPost(body, ms) {
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(API.url + '/predict', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json();
  } finally { clearTimeout(to); }
}
// Score a round's rows with the API. Fills each row's mp (the game's own scale) and keeps the bundled score in mpBundled. Returns true when every row was scored; otherwise leaves the rows untouched.
async function apiScore(rows) {
  if (!API.url) return false;
  API.state = 'loading'; API.err = '';
  try {
    const out = new Array(rows.length); let next = 0;                                              // four requests at a time, each tried up to 3 times (a cold container may refuse the first ones)
    const worker = async () => { while (next < rows.length) { const i = next++; let last; for (let a = 0; a < 3; a++) { try { out[i] = await apiPost(apiBody(rows[i]), 45000); last = null; break; } catch (e) { last = e; await new Promise(r => setTimeout(r, 600 * (a + 1))); } } if (last) throw last; } };
    await Promise.all([worker(), worker(), worker(), worker()]);
    out.forEach((j, i) => {
      if (!(j && typeof j.probability === 'number' && typeof j.threshold === 'number')) throw new Error('unexpected answer');
      if (rows.locked) return;                                                                      // the round has already started with the bundled scores: never change them mid-round
      const r = rows[i]; r.mpBundled = r.mp; r.mpApi = j.probability; r.mp = apiToGame(j.probability, j.threshold); r.outOfRange = !!j.out_of_training_range;
    });
    API.state = 'live'; API.version = out[0].model_version || ''; API.n += rows.length; return true;
  } catch (e) { API.state = 'offline'; API.err = String(e && e.message || e); console.warn('reentry API not used:', API.err, '(' + API.url + ')'); return false; }
}
