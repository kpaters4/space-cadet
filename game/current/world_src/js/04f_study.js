// ============================================================ TRIAGE: live shoot-or-skip against the model's rival pilot.
// S on the briefing (or the Study button) starts a round: 10 real objects from 2022 (GAME_POOL: objects the model never trained on, with their REAL outcomes) drift around you.
// Hold the aim on one for a second to SCAN it: a card shows, in plain words, how fast it is slipping down, how high it is, how old and how big. Then you decide, by what you do:
// SHOOT it (you are calling "it will stay up") or leave it ("it will fall by itself"). Pieces that really fall burn up on their own a little way in; pieces that really stay never leave.
// The HINT (O) is ONE peek per round at the winning model's answer for the piece you are aiming at (SURE or UNSURE, FALLS or STAYS). A hinted piece counts for the AI, not for you, because the hint IS the AI's answer.
// MODEL-9, a rival pilot that follows the model's advice, races you: the bar at the top counts correct clears for each of you. At the end you and the model are each scored on how many of the 10 you called right: more than the model is a win.
// Stars (1-3) come from what you shot, what you wasted and the time. The answer key is reality, never the model. Everything the screen says is meant for someone who has never heard of orbits: no jargon, no percentages.
const STUDY = { on: false, rows: [], pieces: [], ammo: 0, ammo0: 0, t: 0, fired: 0, lastFire: 0, consults: 0, done: false, oracle: 1, combo: 0, bestCombo: 0, cleared: 0, wasted: 0, goodSkips: 0, toast: null, scanT: 0, scanTarget: null,
  rival: { plan: [], k: 0, score: 0, wasted: 0 }, rec: { w: 0, l: 0, t: 0, best: 0 } };
const STUDY_PAR = 150, STUDY_COINS = [0, 30, 70, 150], STUDY_WIN_BONUS = 50, HP_OF = { LARGE: 8, MEDIUM: 4, SMALL: 2 }, STUDY_FREE_HINTS = 1, SCAN_S = 1.5;
try { Object.assign(STUDY.rec, JSON.parse(localStorage.getItem('spacecadet.study.v1') || '{}')); } catch (e) { /* storage unavailable: the record just is not kept */ }
const studyRecSave = () => { try { localStorage.setItem('spacecadet.study.v1', JSON.stringify(STUDY.rec)); } catch (e) { /* ignore */ } };
// plain words for the clues
const slipWord = s => s <= -0.5 ? 'FAST' : s <= -0.1 ? 'SLOWLY' : 'NOT AT ALL', slipCol = s => s <= -0.5 ? '#ff8a6a' : s <= -0.1 ? '#ffd060' : '#7dffb0';
const heightWord = km => km < 400 ? 'LOW' : km < 550 ? 'MIDDLE' : 'HIGH', sizeWord = s => s === 'LARGE' ? 'BIG' : s;
// The scan card in plain words. A rule of thumb from the same clues the card used to list (how fast it is sinking, how high it is), so the card says what to DO, not just "falling fast" (which made players shoot
// pieces that burn up on their own: wasted ammo). It is not the answer: mid cases say HARD TO TELL, and your one HINT (the winning model's answer) is there for those.
function scanVerdict(p) {
  if (p.lg !== undefined) {                                                                         // the SCANNER is the project's LOGISTIC model (the weaker tested model), fitted on the training years only (model/make_champion_pool.py)
    // stays if its score is 10% or lower, falls if 50% or higher, otherwise HARD TO TELL. On the 2022 objects it calls about two in three, and is right on about 83% of the ones it calls.
    if (p.lg <= 0.10) return { k: 'stay', head: 'STAYS UP FOR YEARS', why: 'THE SIMPLE SCANNER SEES NOTHING PULLING IT DOWN', act: 'SHOOT IT: CLEAR THE SKY', col: '#7dffb0' };
    if (p.lg >= 0.50) return { k: 'burn', head: 'FALLS WITHIN A YEAR', why: 'THE SIMPLE SCANNER SEES IT DROPPING', act: 'LEAVE IT: IT BURNS UP. SAVE AMMO', col: '#ffb347' };
    return { k: 'unsure', head: 'HARD TO TELL', why: 'THE SIMPLE SCANNER CANNOT TELL', act: 'USE YOUR HINT', col: '#c8d4e0' };
  }
  const fast = p.shrink <= -0.5, slow = !fast && p.shrink <= -0.1, low = p.perigee < 400, mid = !low && p.perigee < 550;
  const sink = fast ? 'SINKING FAST' : slow ? 'SINKING SLOWLY' : 'NOT SINKING', hgt = heightWord(p.perigee);
  const why = hgt + ' AND ' + sink + (p.size === 'SMALL' && (fast || low) ? ' (SMALL: BURNS FAST)' : '');
  if ((fast && (low || mid)) || (slow && low)) return { k: 'burn', head: 'FALLS WITHIN A YEAR', why, act: "LEAVE IT: IT BURNS UP. SAVE AMMO", col: '#ffb347' };
  if (!fast && !slow && !low) return { k: 'stay', head: 'STAYS UP FOR YEARS', why, act: 'SHOOT IT: CLEAR THE SKY', col: '#7dffb0' };
  return { k: 'unsure', head: 'HARD TO TELL', why, act: 'USE YOUR HINT', col: '#c8d4e0' };
}
function hintWord(p) { const fall = p.mp >= MODEL_CUT, sure = Math.abs(p.mp - 0.5) >= 0.3; return (sure ? 'SURE: ' : 'UNSURE: ') + (fall ? 'FALLS WITHIN A YEAR' : 'STAYS UP FOR YEARS'); }
function makeRound() {                                                                              // 5 that fell and 5 that stayed, about half of them ones the model is unsure about
  const pick = (a, n) => { const c = a.slice(), o = []; while (o.length < n && c.length) o.push(c.splice(Math.floor(Math.random() * c.length), 1)[0]); return o; };
  const all = [...GAME_POOL.easy.map(r => [r, 0]), ...GAME_POOL.hard.map(r => [r, 1])], out = [];
  for (const fell of [1, 0]) { const grp = all.filter(([r]) => r[7] === fell), hard = grp.filter(x => x[1]).map(x => x[0]), easy = grp.filter(x => !x[1]).map(x => x[0]); let g = [...pick(easy, 2), ...pick(hard, 3)]; if (g.length < 5) g = g.concat(pick(grp.map(x => x[0]).filter(r => !g.includes(r)), 5 - g.length)); out.push(...g); }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.map(r => ({ name: r[0], type: r[1], size: r[2], perigee: r[3], apogee: r[4], shrink: r[5], age: r[6], fell: r[7], days: r[8], mp: r[9], inc: r[10], bstar: r[11], f107: r[12], ap: r[13], per30: r[14], phys: r[15], lg: r[16], call: null, hint: false }));   // r[10..14]: the extra fields the team's API takes (04g_api.js)
}
const studyData = () => STUDY.rows.map(r => [r.name, r.type, r.size, r.perigee, r.apogee, r.fell, r.days]);       // in the same shape as the game's DATA rows
const enterStudy = async () => {                                                                     // S / the Study button: a fresh round, straight into the cockpit (scored by the API first, when there is one)
  const rows = makeRound(); if (API.url) { say('ASKING THE MODEL...', 4000); await apiScore(rows); }
  STUDY.rows = rows; startStudy();
};
function startStudy() {
  if (STUDY.rows.length < 10) return false;
  STUDY.on = true; STUDY.done = false; STUDY.rows.locked = true; STUDY.modelSrc = STUDY.rows.every(r => r.mpApi !== undefined) ? 'api' : 'bundled';   // which model scored this round (fixed once it starts)
  const hp = STUDY.rows.reduce((a, r) => a + HP_OF[r.size], 0); const hpStay = STUDY.rows.filter(r => !r.fell).reduce((a, r) => a + HP_OF[r.size], 0); STUDY.ammo0 = STUDY.ammo = hpStay + 12;      // enough for every piece that stays plus about three or four wasted shots: three or four bad choices and you run dry      // about 60% of the cloud's hit points: enough for the ones that stay, if you do not waste it
  Object.assign(STUDY, { wastedAmmo: 0, missAmmo: 0, lastCost: 1, t: 0, fired: 0, lastFire: 0, consults: 0, oracle: 1, combo: 0, bestCombo: 0, cleared: 0, wasted: 0, goodSkips: 0, toast: null, scanT: 0, scanTarget: null, pieces: [] });
  const modelStays = STUDY.rows.map((r, i) => [r, i]).filter(([r]) => r.mp < MODEL_CUT).map(([, i]) => i);       // MODEL-9 goes after the ones the model says stay, one at a time
  STUDY.rival = { plan: modelStays.sort(() => Math.random() - 0.5), k: 0, score: 0, wasted: 0 };
  startGame();                                                                                       // (startGame sees STUDY.on: only the round's objects, no working satellites, each filed in STUDY.pieces)
  tutReset(); setTimeout(() => { if (STUDY.on) showCard('CLEAR THE SKY', 'SHOOT WHAT STAYS UP', 'STAYS UP FOR YEARS: SHOOT IT.  FALLS WITHIN A YEAR: LEAVE IT.', 3000); }, 2300);
  return true;
}
function studyKey(k) {                                                                               // O: use your one hint on the piece you are aiming at
  if (!STUDY.on || k !== 'o') return false;
  const p = studyAim();
  if (!p) say('AIM AT A PIECE FIRST', 1200); else if (!p.scanned) say('SCAN IT FIRST: HOLD THE AIM ON IT', 1400); else if (p.hint) say('HINT: ' + hintWord(p), 1800);
  else if (STUDY.oracle <= 0) say('NO HINT LEFT: YOU GET ONE PER ROUND', 1800);
  else { p.hint = true; sfx('oracle'); STUDY.oracle--; STUDY.consults++; say('HINT: ' + hintWord(p), 2400); }
  return true;
}
const SCAN_RANGE = 150;                                                                                // you have to be this close to scan a piece
const studyAim = () => { const a = STUDY.forceAim || aim; return a && a.truthFell !== undefined && a.alive && a.pos.distanceTo(ship.pos) <= SCAN_RANGE ? a : null; };
const studyNearest = () => { let best = null, bd = 1e9; for (const p of ALIVE) if (p.alive && p.truthFell !== undefined) { const d = p.pos.distanceTo(ship.pos); if (d < bd) { bd = d; best = p; } } return best ? { p: best, d: bd } : null; };      // (forceAim is for tests)
const toast = (text, color) => { STUDY.toast = { text, color, t: performance.now() }; sfx(/CLEARED/.test(text) ? 'clear' : /WASTED/.test(text) ? 'wasted' : /BURNED/.test(text) ? 'burn' : /^SCANNED/.test(text) ? 'scan' : 'ui'); };
// called from fire(): returns false when out of ammo
function studyFire(lance) {
  const cost = lance ? 3 : 1; if (STUDY.ammo < cost) { cool = 0.3; if (STUDY.ammo <= 0) say('OUT OF AMMO', 1200); else say('NOT ENOUGH AMMO FOR A BLAST', 1200); return false; }
  STUDY.ammo -= cost; STUDY.lastCost = cost; STUDY.fired++; STUDY.lastFire = STUDY.t; return true;
}
function studyKill(p, byShot) {                                                                      // feedback the moment a piece is destroyed
  if (!STUDY.on || p.truthFell === undefined) return; p.fate = byShot ? 'SHOT' : 'RAMMED'; if (!byShot) return;
  if (p.truthFell) { STUDY.combo = 0; STUDY.wasted++; toast('WASTED: IT WAS FALLING ANYWAY', '#ff6a5a'); }
  else { STUDY.combo++; STUDY.cleared++; { const bonus = Math.min(1, 100 - STUDY.ammo); if (bonus > 0) { STUDY.ammo += bonus; STUDY.ammo0 += bonus; } }   // every piece shot down successfully earns 5 more shots, up to 100
  STUDY.bestCombo = Math.max(STUDY.bestCombo, STUDY.combo); toast('NICE! CLEARED  COMBO x' + (1 + Math.floor(STUDY.combo / 2)), '#7dffb0'); }
}
function studyFell(p) { if (STUDY.on && p.truthFell !== undefined) { p.fate = 'FELL'; STUDY.goodSkips++; toast('BURNED UP ON ITS OWN: GOOD CALL', '#58d6ff'); } }
// the scan as a 3D projection: a blue wire globe round the piece and a bright blue disc that sweeps up and down through it, drawn in the world (so it has depth and perspective), lingering a moment after the scan
const SCAN3D = { g: null, ring: null };
function scan3dBuild() {
  const g = new THREE.Group(), add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true };
  const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial(Object.assign({ color: 0x3aa0ff, wireframe: true, opacity: 0.5 }, add))); g.add(globe);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 2.2, 28, 6, true), new THREE.MeshBasicMaterial(Object.assign({ color: 0x2a78d8, wireframe: true, opacity: 0.22 }, add))); g.add(cyl);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.15, 1.1, 48), new THREE.MeshBasicMaterial(Object.assign({ color: 0x9fe4ff, opacity: 0.55, side: THREE.DoubleSide }, add))); ring.rotation.x = -Math.PI / 2; g.add(ring);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.025, 6, 64), new THREE.MeshBasicMaterial(Object.assign({ color: 0xeafaff, opacity: 0.95 }, add))); edge.rotation.x = Math.PI / 2; g.add(edge);
  g.visible = false; g.renderOrder = 20; scene.add(g); SCAN3D.g = g; SCAN3D.ring = ring; SCAN3D.edge = edge; SCAN3D.globe = globe; SCAN3D.cyl = cyl;
}
function scan3dUpdate(a) {
  if (!SCAN3D.g) scan3dBuild(); const g = SCAN3D.g, now = performance.now();
  const on = !!(STUDY.on && a && ((a === STUDY.scanTarget && STUDY.scanT > 0.02 && !a.scanned) || (a.scanned && a.scanDoneT && now - a.scanDoneT < 900)));
  g.visible = on; if (!on) return;
  const ph = a.scanned ? 1 : clamp(STUDY.scanT / SCAN_S, 0, 1), tri = 1 - Math.abs(((ph * 2) % 2) - 1), fadeOut = a.scanned ? clamp(1 - (now - a.scanDoneT) / 900, 0, 1) : 1, rad = Math.max(a.radius * 1.1, 4.5);
  g.position.copy(a.pos); g.quaternion.copy(ship.q); g.scale.setScalar(rad);
  const y = a.scanned ? 0 : (tri * 2 - 1) * 1.05; SCAN3D.ring.position.y = y; SCAN3D.edge.position.y = y; SCAN3D.ring.material.opacity = 0.55 * fadeOut; SCAN3D.edge.material.opacity = 0.95 * fadeOut; SCAN3D.globe.material.opacity = 0.4 * fadeOut; SCAN3D.globe.rotation.y += 0.02; SCAN3D.cyl.material.opacity = 0.22 * fadeOut;
}
function studyTick(dt) {                                                                             // every frame of the round, instead of the normal end-of-level logic
  if (STUDY.done) return;
  STUDY.t += dt;
  // scanning: hold the aim on a piece for a second
  { const tt = performance.now() / 1000; STUDY.pieces.forEach((q, i) => { if (q.alive && q.mats) { const f = q.scanned ? 0.1 : 0.15 + 0.5 * (0.5 + 0.5 * Math.sin(tt * 5 + i * 0.9)); for (const m of q.mats) m.uniforms.uFlash.value = Math.max(f, q.flash || 0); } }); }      // unscanned pieces shine and blink like targets
  const a = studyAim(); scan3dUpdate(a || STUDY.scanTarget);
  if (a && a === STUDY.scanTarget) { if (!a.scanned && !a.scanSnd && STUDY.scanT > 0) { a.scanSnd = true; sfxScanStart(); } if (!a.scanned && (STUDY.scanT += dt) >= SCAN_S) { a.scanned = true; a.scanDoneT = performance.now(); STUDY.lock = a; toast('SCANNED', '#8cc4ff'); if (STUDY.pieces.every(q => q.scanned || !q.alive)) STUDY.allScannedT = performance.now(); } } else { STUDY.scanTarget = a; STUDY.scanT = 0; }
  // MODEL-9, the rival, clears one of the pieces the model says stay, every 11 s after a 16 s start; it scores when that piece really stays
  const R = STUDY.rival; while (R.k < R.plan.length && STUDY.t >= 16 + R.k * 11) { if (!STUDY.rows[R.plan[R.k]].fell) R.score++; else R.wasted++; R.k++; }
  const stayLeft = STUDY.pieces.filter(p => !p.truthFell && p.fate === undefined && p.alive).length;     // (this uses the real outcome: it only decides when the round is over, never what the player sees)
  if (ship.hull <= 0) { ship.hull = 0; studyEnd('dead'); return; }
  if (stayLeft === 0) studyEnd('win');
  else if (STUDY.ammo <= 0 && STUDY.t - STUDY.lastFire > 1.6) studyEnd('win');
  else if (STUDY.t > STUDY_PAR * 2.4) studyEnd('win');
}
function studyEnd(kind) {
  if (SCAN3D.g) SCAN3D.g.visible = false;
  STUDY.done = true; STUDY.on = false;
  const stay = STUDY.pieces.filter(p => !p.truthFell), got = stay.filter(p => p.fate === 'SHOT').length, S = stay.length, missed = S - got;
  const wasted = STUDY.pieces.filter(p => p.truthFell && p.fate === 'SHOT').length;                  // shot before it burned up by itself
  STUDY.rows.forEach((r, i) => { const p = STUDY.pieces[i]; r.call = p && p.fate === 'SHOT' ? 'SHOOT' : 'SKIP'; });                // what you did is your call
  const assisted = i => !!(STUDY.pieces[i] && STUDY.pieces[i].hint);   // a piece you used your hint on is not your own call: the hint IS the model's answer, so it counts for the model, not for you
  const you = STUDY.rows.filter((r, i) => !assisted(i) && (r.call === 'SKIP') === !!r.fell).length, model = STUDY.rows.filter(r => (r.mp >= MODEL_CUT) === !!r.fell).length;
  let stars = 0;
  if (kind !== 'dead') {
    if (missed === 0 && wasted <= 1 && STUDY.consults <= STUDY_FREE_HINTS) stars = 3; else if (missed <= 1 && wasted <= 2) stars = 2; else if (got >= Math.ceil(S * 0.5)) stars = 1;
    if (STUDY.t > STUDY_PAR) stars = Math.min(stars, 2);                                           // slow: no third star
    if (STUDY.t > STUDY_PAR * 1.6) stars = Math.min(stars, 1);                                      // very slow: one star at most
  }
  const vs = you > model ? 'WIN' : you < model ? 'LOSS' : 'TIE', bonus = vs === 'WIN' ? STUDY_WIN_BONUS : 0, comboCoins = STUDY.bestCombo * 2, coins = STUDY_COINS[stars] + bonus + comboCoins; coinsBank += coins; bank();
  STUDY.rec[vs === 'WIN' ? 'w' : vs === 'LOSS' ? 'l' : 't']++; STUDY.rec.best = Math.max(STUDY.rec.best || 0, stars); studyRecSave();
  const review = STUDY.rows.map((r, i) => { const p = STUDY.pieces[i]; return { name: r.name, call: r.call, mp: r.mp, fell: r.fell, days: r.days, fate: p ? (p.fate || (p.alive ? 'LEFT' : '?')) : '?', youRight: !assisted(i) && (r.call === 'SKIP') === !!r.fell, assisted: assisted(i), modelRight: (r.mp >= MODEL_CUT) === !!r.fell }; });
  result = { kind, pct: S ? got / S : 0, shot: got, total: S, coins, bonus, hull: Math.round(ship.hull), study: { stars, got, S, wasted, missed, ammo: STUDY.ammo, ammo0: STUDY.ammo0, t: STUDY.t, coins, bonus, comboCoins, bestCombo: STUDY.bestCombo, you, model, vs, consults: STUDY.consults, rival: STUDY.rival.score, rec: Object.assign({}, STUDY.rec), review } };
  if (SESSION.on) SESSION.perf = { you, model, studyStars: stars, wasted, missed, got, S, burned: STUDY.pieces.filter(p => p.fate === 'FELL').length, ammo0: STUDY.ammo0, ammoUsed: STUDY.ammo0 - STUDY.ammo, wastedAmmo: STUDY.wastedAmmo, missAmmo: STUDY.missAmmo,
    timeS: Math.round(STUDY.t), consults: STUDY.consults, fragHits: FR.hits, fragDmg: FR.dmg, hullAfterRound: Math.round(ship.hull), kind };
  state = kind; firing = false; boost = false; sfx(kind === 'dead' ? 'lose' : 'win'); if (SESSION.on) { SESSION.vsT = performance.now(); SESSION.vsGone = false; }   // (a session shows a short you-versus-the-model banner, then the boss; the full duel report is not shown in the flow)
}

// ---- on-screen: the live HUD (both the cockpit and the chase view) and the result
function drawStudyHud(t) {
  if (!STUDY.on) return;
  tutTick(); hintDraw();
  const low = STUDY.ammo <= 6, left = STUDY.pieces.filter(p => !p.truthFell && p.fate === undefined && p.alive).length, mult = 1 + Math.floor(STUDY.combo / 2);
  // top bar: ammo, combo, the hint, time; then the race against MODEL-9
  rect(138, 19, 204, 30, 'rgba(4,10,18,.8)'); ctx.strokeStyle = PAL.crtMd; ctx.strokeRect(138.5, 19.5, 203, 29);
  ptext('AMMO ' + STUDY.ammo, 144, 23, low ? PAL.alert : '#ffd060', 1, 'left', true); 
  ptext('HINT', 144, 32, '#b79cff', 1, 'left', true); rect(168, 33, 5, 5, STUDY.oracle > 0 ? '#b79cff' : '#2a3644'); ptext('LEFT ' + left, 336, 23, left ? '#ffb347' : '#7dffb0', 1, 'right', true);
  { const tot = STUDY.pieces.length, n = STUDY.pieces.filter(q => q.scanned).length, all = n >= tot && tot > 0; rect(22, 22, 96, 18, 'rgba(4,10,22,.85)'); ctx.strokeStyle = all ? '#6dff9a' : '#7fdcff'; ctx.strokeRect(22.5, 22.5, 95, 17); ptext('SCANNED', 28, 27, '#9fb0c4', 1, 'left', true); ptext(n + '/' + tot, 112, 26, all ? '#6dff9a' : '#ffffff', 1.5, 'right', true);
    if (all && STUDY.allScannedT && performance.now() - STUDY.allScannedT < 4500) ptext('ALL SCANNED: NOW DECIDE', 70, 46, '#6dff9a', 1, 'center', true); }
  // scanning: far away you are told to get close; aimed at a piece in range, a blue beam sweeps it up and down; then one big verdict word with three colour-coded clues
  const a = studyAim(), nr = studyNearest();
  const calm = !(lvlCard && performance.now() - lvlCard.t < lvlCard.ms) && performance.now() - (SESSION.enterT || 0) > 2600;      // one message at a time: not over the card or the ENTERING SPACE caption
  const farAim = (STUDY.forceAim || aim) && (STUDY.forceAim || aim).truthFell !== undefined && (STUDY.forceAim || aim).alive && !a;
  if (!calm) { /* the card or the caption has the screen */ } else if (farAim || (!a && (!nr || nr.d > SCAN_RANGE))) comicPrompt('GET CLOSER!!', '#7fdcff', 150);
  else if (!a) ptext('AIM AT A PIECE TO SCAN IT', 240, 98, '#7fdcff', 1, 'center', true);
  if (a && calm) {
    const v = scanVerdict(a), word = v.k === 'stay' ? 'SHOOT!' : v.k === 'burn' ? 'HOLD FIRE!' : 'UNSURE', col = v.k === 'stay' ? '#ff5a4d' : v.k === 'burn' ? '#6dff9a' : '#ffd060', x = 292, y = 74, w = 182, sc = a.scanned;
    const ch = sc ? (v.k === 'unsure' ? 102 : 92) : 30; rect(x, y, w, ch, 'rgba(4,10,22,.9)'); ctx.strokeStyle = sc ? col : '#7fdcff'; ctx.strokeRect(x + .5, y + .5, w - 1, ch - 1); if (sc) rect(x, y, w, 3, col);
    ptext(a.name.slice(0, 22), x + 6, y + 6, '#ffffff', 1, 'left', true); ptext(sizeWord(a.size), x + w - 6, y + 6, '#a9b8c8', 1, 'right', true);
    if (!sc) { ptext('SCANNING...', x + 6, y + 18, '#7fdcff', 1, 'left', true); }
    else {
      ptext(word, x + w / 2, y + 17, col, 2.8, 'center', true); if (a.lg !== undefined) ptext('SIMPLE SCANNER MODEL', x + w / 2, y + 38, '#6f7f95', 1, 'center', true);
      const fast = a.shrink <= -0.5, slow = !fast && a.shrink <= -0.1, low = a.perigee < 400, mid = !low && a.perigee < 550, RED = '#ff5a4d', YEL = '#ffd060', GRN = '#6dff9a';
      const rows = [['SINKING', fast ? 'FAST' : slow ? 'SLOWLY' : 'NO', fast ? GRN : slow ? YEL : RED], ['HEIGHT', low ? 'LOW' : mid ? 'MIDDLE' : 'HIGH', low ? GRN : mid ? YEL : RED], ['TIME UP', fast ? 'WEEKS' : slow ? 'MONTHS' : 'YEARS', fast ? GRN : slow ? YEL : RED]];
      rows.forEach(([lab, val, c], i) => { const yy = y + 48 + i * 13; ptext(lab, x + 8, yy, '#9fb0c4', 1, 'left', true); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + w - 62, yy + 4, 3.5, 0, 6.283); ctx.fill(); ptext(val, x + w - 54, yy, c, 1, 'left', true); });
      if (v.k === 'unsure') { if (a.hint) ptext('HINT: ' + hintWord(a), x + 6, y + 90, '#b79cff', 1, 'left', true); else ptext('[O] USE YOUR ONE HINT', x + 6, y + 90, STUDY.oracle > 0 ? '#b79cff' : '#4a5a6c', 1, 'left', true); }
    }
  }
  // the feedback toast
  const tt = STUDY.toast; if (tt) { const age = performance.now() - tt.t; if (age > 2200) STUDY.toast = null; else { const f = age < 200 ? age / 200 : age > 1700 ? (2200 - age) / 500 : 1; ctx.globalAlpha = clamp(f, 0, 1); rect(110, 196, 260, 14, 'rgba(0,4,10,.8)'); ptext(tt.text, 240, 200, tt.color, 1, 'center', true); ctx.globalAlpha = 1; } }
}
const STAR_PX = ['...X...', '...X...', '..XXX..', 'XXXXXXX', '.XXXXX.', '.XX.XX.', '.X...X.'];      // a pixel star, for the rating
function drawStar(cx, y, px, c) { STAR_PX.forEach((row, j) => { for (let i = 0; i < 7; i++) if (row[i] === 'X') rect(Math.round(cx - 3.5 * px + i * px), y + j * px, px, px, c); }); }
function drawStudyResult(t) {
  const s = result.study; rect(0, 0, W, H, 'rgba(0,4,10,.88)');
  const x0 = 8, w = W - 16; rect(x0, 4, w, 292, 'rgba(0,8,18,.95)'); ctx.strokeStyle = PAL.crtMd; ctx.strokeRect(x0 + .5, 4.5, w - 1, 291);
  ptext(result.kind === 'dead' ? 'HULL BREACHED' : 'ROUND COMPLETE', 240, 8, result.kind === 'dead' ? PAL.alert : PAL.amber, 2, 'center', true);
  if (!SESSION.on) for (let i = 0; i < 3; i++) drawStar(206 + i * 34, 24, 3, i < s.stars ? '#ffd060' : '#2a3644');   // (in a session the stars are shown once, smooth, in the finale)
  const vc = s.vs === 'WIN' ? '#7dffb0' : s.vs === 'LOSS' ? PAL.alert : '#ffd060';
  ptext(s.stars + (s.stars === 1 ? ' STAR' : ' STARS') + '   COINS +' + s.coins + (s.bonus ? ' (+' + s.bonus + ' FOR BEATING THE MODEL' + (s.comboCoins ? ', +' + s.comboCoins + ' COMBO' : '') + ')' : s.comboCoins ? ' (+' + s.comboCoins + ' COMBO)' : ''), 240, 48, '#ffffff', 1, 'center', true);
  ptext('YOU WERE RIGHT ON ' + s.you + ' OF 10.  THE MODEL WAS RIGHT ON ' + s.model + ' OF 10.   ' + (s.vs === 'WIN' ? 'YOU BEAT THE MODEL!' : s.vs === 'LOSS' ? 'THE MODEL WINS THIS ONE.' : 'A TIE.'), 240, 59, vc, 1, 'center', true);
  ptext('CLEARED ' + s.got + ' OF ' + s.S + ' THAT STAY   WASTED ' + s.wasted + '   LEFT IN ORBIT ' + s.missed + '   HINT USED ' + s.consults + '   BEST COMBO ' + s.bestCombo + '   TIME ' + Math.round(s.t) + ' S', 240, 69, '#cfe6f2', 1, 'center', true);
  const cx = [x0 + 6, x0 + 128, x0 + 190, x0 + 262, x0 + 330, x0 + 380, x0 + 428];
  ['PIECE', 'YOU', 'AI SAID', 'REALLY', 'YOU', 'AI'].forEach((h, i) => ptext(h, cx[i], 83, '#6f7f95', 1, 'left'));
  rect(x0 + 4, 91, w - 8, 1, PAL.crtMd);
  s.review.forEach((r, i) => {
    const y = 96 + i * 13; if (i % 2) rect(x0 + 4, y - 2, w - 8, 12, 'rgba(255,255,255,.04)');
    ptext(r.name.slice(0, 20), cx[0], y, '#e8f0f8', 1, 'left'); ptext(r.call === 'SHOOT' ? 'SHOT IT' : 'LEFT IT', cx[1], y, '#a9b8c8', 1, 'left'); ptext(r.mp >= MODEL_CUT ? 'FALLS' : 'STAYS', cx[2], y, '#a9b8c8', 1, 'left');
    ptext(r.fell ? (r.days ? 'FELL IN ' + r.days + 'D' : 'FELL') : 'STAYED UP', cx[3], y, '#ffffff', 1, 'left'); ptext(r.youRight ? 'RIGHT' : 'WRONG', cx[4], y, r.youRight ? '#7dffb0' : PAL.alert, 1, 'left', true); ptext(r.modelRight ? 'RIGHT' : 'WRONG', cx[5], y, r.modelRight ? '#7dffb0' : PAL.alert, 1, 'left', true);
  });
  ptext('RECORD VS THE MODEL: ' + s.rec.w + ' WON  ' + s.rec.l + ' LOST  ' + s.rec.t + ' TIED', 240, 232, '#7dffb0', 1, 'center', true);
  ptext('THE RULE OF THUMB IS QUICK. THE AI IS BETTER. NEITHER IS PERFECT.', 240, 243, '#8cc4ff', 1, 'center', true);
  ptext('REALLY = WHAT HAPPENED IN 2022 IN THE TEAM DATA. THE MODEL IS A GUIDE, NOT A CRYSTAL BALL.', 240, 253, '#6f7f95', 1, 'center', true);
  if (Math.floor(t / 500) % 2) ptext(SESSION.on ? (state === 'win' ? '[ENTER] FACE THE BOSS: IT GETS WEAKER FOR EVERY RIGHT CALL' : '[ENTER] SEE YOUR RESULT') : '[S] NEW ROUND   [ENTER] FLY THE FULL MISSION', 240, 270, '#ffffff', 1, 'center', true);
}

// the end of the debris round in a session: a banner across the top with a tug-of-war bar (calls you got right against the model's), who won in one small line, then the boss after a few seconds
function drawSessionVs(t) {                                                                              // the end of the debris round: you and the AI model side by side, a dot for each of the 10 pieces, who won
  const P_ = SESSION.perf; if (!P_ || !SESSION.vsT) return; const age = performance.now() - SESSION.vsT, you = P_.you, mod = P_.model, k = laSS(clamp(age / 1400, 0, 1));
  const rev = (result && result.study && result.study.review) || [], x0 = 70, w = 340, y0 = 26, h = 150, win = you > mod, tie = you === mod;
  const verdict = tie ? 'A TIE' : win ? 'YOU BEAT THE AI!' : 'THE AI WINS THIS ONE', vcol = tie ? '#ffd060' : win ? '#7dffb0' : '#ff9a8a';
  rect(x0, y0, w, h, 'rgba(4,10,22,.9)'); ctx.strokeStyle = vcol; ctx.strokeRect(x0 + .5, y0 + .5, w - 1, h - 1); rect(x0, y0, w, 3, vcol);
  ptext(result && result.kind === 'dead' ? 'HULL BREACHED' : 'ROUND OVER', 240, y0 + 8, '#ffd060', 2, 'center', true);
  for (const [cx, lab, n, col, key] of [[x0 + 90, 'YOU', you, '#7dffb0', 'youRight'], [x0 + w - 90, 'THE AI', mod, '#ff9a8a', 'modelRight']]) {
    ptext(lab, cx, y0 + 30, col, 1.4, 'center', true); ptext(String(Math.round(n * k)), cx, y0 + 44, '#ffffff', 4, 'center', true); ptext('RIGHT OUT OF 10', cx, y0 + 80, '#9fb0c4', 1, 'center', true);
    for (let i = 0; i < 10; i++) { const dx = cx - 45 + i * 10, dy = y0 + 98, ok = rev[i] ? rev[i][key] : false, shown = i < Math.round(10 * k); ctx.fillStyle = ok && shown ? col : '#1c2736'; ctx.beginPath(); ctx.arc(dx + 4, dy, 3.6, 0, 6.283); ctx.fill(); ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(dx + 4, dy, 3.6, 0, 6.283); ctx.stroke(); }
  }
  ptext('VS', 240, y0 + 56, '#6f7f95', 2, 'center', true);
  if (age > 1500) ptext(verdict, 240, y0 + 118, vcol, 2, 'center', true);
  if (age > 1500 && P_.consults) ptext('THE HINT PIECE COUNTS FOR THE AI, NOT FOR YOU', 240, y0 + h - 12, '#b79cff', 1, 'center', true);
  if (age > 7500 && !SESSION.vsGone) { SESSION.vsGone = true; SESSION.vsT = 0; advance(); }
}
