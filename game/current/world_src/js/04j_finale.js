// ============================================================ the session's second half: the boss, scaled by how well the debris round went, and the finale with smooth (not pixel) stars.
// Flow of a session: ground view -> launch -> study round (STUDY) -> boss fight -> finale. SESSION.stage is 'study' then 'boss'. SESSION.perf keeps what the study round showed.
// Boss strength follows the round: calling all 10 pieces right gives the weakest boss, calling none right the strongest (2.5 times as strong); even the weakest is tough.
const bossDifficulty = right => 0.55 + 0.45 * clamp(1 - right / 10, 0, 1);                          // 0.55 (all ten right) to 1.0 (none right). Was 0.93 to 2.33: the boss is now MUCH easier at every level (about a third of the health, slower attacks, about a quarter of the damage)
function startSessionBoss() {                                                                          // the boss comes into the scene exactly as the round left it: same ship, same sky, same leftover debris
  const you = SESSION.perf ? SESSION.perf.you : 5; BOSS_D = bossDifficulty(you); SESSION.stage = 'boss';
  resetBoss(); holoReset(); lvlCard = null; bossWait = -1; weapon = 'pulse'; charge = 0; firing = false;
  for (const p of ALIVE) { p.tFall = 1e9; p.fp = p.pos.clone().sub(p.off); p.frozen = true; }       // everything still up there stops dead and hangs until the Kessler drags it in
  magReset();
  state = 'play'; msg.t = -1e9; spawnBoss();
  SESSION.bossT0 = performance.now(); SESSION.bossHeartMax = B ? B.heartMax : 0; SESSION.bossFadeStart = 0; SESSION.bossFadeEnd = 0;
  setTimeout(() => { if (SESSION.stage === 'boss') showCard('LEVEL 2', 'KESSLER', you >= 6 ? 'WEAKENED' : 'FULL POWER', 3200); }, 400);
}
// ---- the finale
const FIN = { on: false };
function finStars(n) {                                                                                   // three smooth stars: n of them lit gold, the rest dim
  const pts = (cx, cy, R, r) => { const o = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r : R; o.push((cx + Math.cos(a) * k).toFixed(2) + ',' + (cy + Math.sin(a) * k).toFixed(2)); } return o.join(' '); };
  let out = '';
  for (let i = 0; i < 3; i++) {
    const on = i < n, id = 'fs' + i;
    out += '<svg viewBox="0 0 100 100" class="st' + (on ? ' fin-glow' : ' off') + '" aria-hidden="true"><defs>' +
      '<linearGradient id="' + id + 'a" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="' + (on ? '#fff6c2' : '#4a5d78') + '"/><stop offset=".5" stop-color="' + (on ? '#ffcf45' : '#2b3a52') + '"/><stop offset="1" stop-color="' + (on ? '#e08a00' : '#1a2536') + '"/></linearGradient>' +
      '<linearGradient id="' + id + 'b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="' + (on ? '.75' : '.15') + '"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>' +
      '<polygon points="' + pts(50, 53, 44, 20) + '" fill="url(#' + id + 'a)" stroke="' + (on ? '#b86e00' : '#53677f') + '" stroke-width="3.2" stroke-linejoin="round"/>' +
      '<polygon points="' + pts(47, 50, 30, 13) + '" fill="url(#' + id + 'b)"/>' + (on ? '<circle cx="66" cy="32" r="2.2" fill="#fff" opacity=".9"/>' : '') + '</svg>';
  }
  return out;
}
// Every number on the finale comes from a counter the game kept while you played (SESSION.perf, filled in by studyEnd, plus the boss and hull at the end). Nothing is estimated or made up.
// Stars: the round's stars (0-3, from what you cleared, wasted and the time) + 3 if the boss is defeated + 1 if you finish with at least half your hull. 6 or more points = 3 stars, 4-5 = 2, 2-3 = 1.
function finaleScore(win, hull) {
  const study = SESSION.perf ? SESSION.perf.studyStars : 0, boss = win ? 3 : 0, hullPt = win && hull >= 50 ? 1 : 0, pts = study + boss + hullPt;
  return { study, boss, hullPt, pts, stars: pts >= 6 ? 3 : pts >= 4 ? 2 : pts >= 2 ? 1 : 0 };
}
// Recompute the round's numbers from the raw pieces and compare them with what was recorded. Returns the list of mismatches (empty = the finale is telling the truth).
function auditSession() {
  const p = SESSION.perf, bad = []; if (!p) return ['no round recorded'];
  const stay = STUDY.pieces.filter(q => !q.truthFell), got = stay.filter(q => q.fate === 'SHOT').length, burned = STUDY.pieces.filter(q => q.fate === 'FELL').length;
  const wastedPieces = STUDY.pieces.filter(q => q.truthFell && q.fate === 'SHOT').length, you = STUDY.rows.filter((r, i) => !(STUDY.pieces[i] && STUDY.pieces[i].hint) && ((STUDY.pieces[i] && STUDY.pieces[i].fate === 'SHOT') ? 'SHOOT' : 'SKIP') === 'SKIP' === !!r.fell).length;
  const model = STUDY.rows.filter(r => (r.mp >= MODEL_CUT) === !!r.fell).length;
  const chk = (n, a, b) => { if (a !== b) bad.push(n + ': recorded ' + a + ', recomputed ' + b); };
  chk('cleared', p.got, got); chk('pieces that stay', p.S, stay.length); chk('missed', p.missed, stay.length - got); chk('wasted pieces', p.wasted, wastedPieces); chk('burned up', p.burned, burned); chk('your calls', p.you, you); chk('model calls', p.model, model);
  chk('ammo accounting', p.ammoUsed, p.ammo0 - STUDY.ammo); if (p.wastedAmmo + p.missAmmo > p.ammoUsed) bad.push('ammo: wasted + missed (' + (p.wastedAmmo + p.missAmmo) + ') is more than used (' + p.ammoUsed + ')');
  return bad;
}
// ---- the finale's two characters, drawn as small SVGs: the Astra-9 and the space cadet. On a win the ship flies past the screen and the cadet waves; on a loss the ship is wrecked and smoking and the cadet's helmet is punctured.
function shipSVG(broken) {
  const flame = broken ? '' : '<path class="fl" d="M18 52 L-6 46 L18 40 Z M18 62 L-14 56 L18 50 Z" fill="#ffb347"/><path class="fl" d="M18 50 L2 48 L18 46 Z" fill="#fff3c0"/>';
  const wingTop = broken ? '<path d="M86 30 L66 6 L58 8 L70 34 Z" fill="#3f566f" transform="rotate(-28 70 34) translate(-4 -8)"/>' : '<path d="M86 30 L62 0 L52 2 L66 34 Z" fill="#4d6a8a"/>';
  const cracks = broken ? '<path d="M92 34 L102 44 L96 50 L108 60 M120 38 L112 48 L118 56" stroke="#0b1118" stroke-width="1.6" fill="none"/><path d="M80 52 L100 50 L88 58 Z" fill="#161b22"/><circle cx="116" cy="34" r="6" fill="#161b22"/><path d="M70 50 L82 44" stroke="#ff9a3c" stroke-width="1.6"/>' : '<rect x="76" y="40" width="26" height="3" fill="#ff9a3c"/>';
  const smoke = broken ? '<g class="smk"><circle cx="100" cy="26" r="7" fill="#4a4f57"/><circle cx="108" cy="14" r="9" fill="#3a3e45"/><circle cx="118" cy="2" r="11" fill="#2f3339"/></g><g class="spk"><path d="M84 46 L78 40 M90 60 L84 66 M110 58 L116 64" stroke="#ffd060" stroke-width="2"/></g>' : '';
  return '<svg viewBox="-20 -20 180 110" class="art-ship' + (broken ? ' broken' : '') + '" aria-hidden="true">' + flame + wingTop +
    '<path d="M86 70 L62 98 L52 96 L66 66 Z" fill="' + (broken ? '#2b3b4d' : '#4d6a8a') + '"/><path d="M18 40 L120 30 L150 50 L120 70 L18 62 Z" fill="' + (broken ? '#566a82' : '#7f9bbb') + '" stroke="#1d2a3a" stroke-width="2"/>' +
    '<path d="M120 30 L150 50 L120 70 L126 50 Z" fill="' + (broken ? '#3d4d60' : '#a9c1dc') + '"/><ellipse cx="116" cy="43" rx="14" ry="8" fill="' + (broken ? '#1b2736' : '#58d6ff') + '" stroke="#1d2a3a" stroke-width="2"/>' + (broken ? '<path d="M108 38 L124 48 M118 36 L112 50" stroke="#aab" stroke-width="1"/>' : '<ellipse cx="112" cy="40" rx="5" ry="2.5" fill="#d8f6ff"/>') +
    '<rect x="18" y="44" width="60" height="4" fill="' + (broken ? '#7a4a22' : '#ff9a3c') + '"/>' + cracks + smoke + '</svg>';
}
function cadetSVG(hurt) {
  return '<svg viewBox="0 0 120 150" class="art-cadet' + (hurt ? ' hurt' : '') + '" aria-hidden="true">' +
    '<rect x="30" y="76" width="60" height="58" rx="18" fill="#dfe6ee" stroke="#8d9bad" stroke-width="3"/><rect x="42" y="92" width="36" height="22" rx="6" fill="#26405c"/><circle cx="52" cy="103" r="4" fill="' + (hurt ? '#ff5a4d' : '#7dffb0') + '"/><circle cx="66" cy="103" r="4" fill="#ffd060"/>' +
    '<rect x="34" y="128" width="20" height="18" rx="6" fill="#c7d1dc" stroke="#8d9bad" stroke-width="3"/><rect x="66" y="128" width="20" height="18" rx="6" fill="#c7d1dc" stroke="#8d9bad" stroke-width="3"/>' +
    (hurt ? '<path d="M32 90 L14 110" stroke="#c7d1dc" stroke-width="14" stroke-linecap="round"/><path d="M88 90 L104 112" stroke="#c7d1dc" stroke-width="14" stroke-linecap="round"/>' :
      '<path d="M32 90 L14 112" stroke="#c7d1dc" stroke-width="14" stroke-linecap="round"/><g class="wave"><path d="M88 88 L108 62" stroke="#c7d1dc" stroke-width="14" stroke-linecap="round"/><circle cx="110" cy="58" r="8" fill="#ff9a3c"/></g>') +
    '<circle cx="60" cy="48" r="36" fill="#eef2f7" stroke="#8d9bad" stroke-width="4"/><ellipse cx="60" cy="50" rx="25" ry="21" fill="' + (hurt ? '#2a2f3a' : '#1b2f4d') + '"/>' +
    (hurt ? '<path d="M50 40 L58 52 L50 60 M58 52 L72 46 M58 52 L66 66" stroke="#9fb0c4" stroke-width="2" fill="none"/><circle cx="58" cy="52" r="5" fill="#05070a"/><circle class="puff" cx="58" cy="52" r="3" fill="#cfe3ff"/><path d="M44 54 L50 54 M70 54 L76 54" stroke="#ff9a8a" stroke-width="2.5"/>' :
      '<ellipse cx="50" cy="42" rx="9" ry="5" fill="rgba(255,255,255,.55)" transform="rotate(-25 50 42)"/><circle cx="52" cy="52" r="3" fill="#fff"/><circle cx="68" cy="52" r="3" fill="#fff"/><path d="M52 60 Q60 67 68 60" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/>') +
    '<rect x="52" y="82" width="16" height="6" fill="#ff9a3c"/></svg>';
}
function showFinale(kind) {
  const el = $('finale'); if (!el) return;
  const P_ = SESSION.perf || { you: 0, model: 0, wasted: 0, missed: 0, studyStars: 0, got: 0, S: 0, burned: 0, ammo0: 0, ammoUsed: 0, wastedAmmo: 0, missAmmo: 0, fragHits: 0, fragDmg: 0 };
  const reachedBoss = SESSION.stage === 'boss', win = reachedBoss && kind === 'win', hull = Math.max(0, Math.round(ship.hull)), D = reachedBoss ? BOSS_D : 1;
  const sc = finaleScore(win, hull), bad = auditSession(); if (bad.length) console.warn('finale audit:', bad.join('; '));
  const bossSecs = SESSION.bossT0 ? Math.round((performance.now() - SESSION.bossT0) / 1000) : 0;
  const title = win ? 'MISSION COMPLETE' : SESSION.launchFail ? 'LAUNCH FAILED' : 'MISSION FAILED';
  const sub = SESSION.launchFail ? 'The ship broke up on the way up.' : win ? 'You cleared the debris and beat the Kessler.' : reachedBoss ? 'The Kessler won this time.' : 'Your hull gave out in the debris.';
  const conf = win ? Array.from({ length: 36 }, (_, i) => '<i class="conf" style="left:' + (i * 2.8 + (i % 5)) + '%;background:' + ['#ffd060', '#7dffb0', '#7fdcff', '#ff9a8a', '#b79cff'][i % 5] + ';animation-delay:' + ((i * 0.17) % 3).toFixed(2) + 's;animation-duration:' + (3 + (i % 4) * 0.5) + 's"></i>').join('') : '';
  const tile = (v, l, cls) => '<div class="tile ' + (cls || '') + '"><b>' + v + '</b><span>' + l + '</span></div>';
  const vs = P_.you > P_.model ? 'good' : P_.you < P_.model ? 'bad' : '';
  el.innerHTML = conf + '<div class="fin-in"><h2>' + title + (win ? '!' : '') + '</h2><p class="fin-sub">' + sub + '</p><div class="fin-stars">' + finStars(sc.stars) + '</div>' +
    '<div class="fin-tiles">' + tile(P_.got + '/' + P_.S, 'Debris cleared') + tile(P_.you > P_.model ? 'WON' : P_.you < P_.model ? 'LOST' : 'DRAW', 'Against the AI', vs) + tile(reachedBoss ? (win ? 'Defeated' : 'Standing') : '-', 'Kessler', win ? 'good' : reachedBoss ? 'bad' : '') + tile(hull + '%', 'Hull left') + '</div>' +
    '<p class="fin-how">The model is right about 91% of the time on pieces it never saw. This round, out of 10: you ' + P_.you + ', the AI ' + P_.model + '.</p><a class="fin-about" href="#about">How this game relates to the project, and the tech stack</a><div class="fin-chars"><div class="cadet"><div class="cadet3d"></div></div><button class="fin-btn" type="button">PLAY AGAIN</button><div class="shipbox' + (win ? '"></div>' : ' stuck">' + shipSVG(true) + '</div>') + '</div></div>' + (win ? '<div class="flyby">' + shipSVG(false) + '<i></i></div>' : '');
  el.hidden = false; FIN.on = true; { const ab = el.querySelector('.fin-about'); if (ab) ab.onclick = ev => { ev.stopPropagation(); ev.preventDefault(); try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { /* ignore */ } const t = document.getElementById('about'); if (t) setTimeout(() => t.scrollIntoView({ behavior: 'smooth' }), 150); }; } { const art = typeof END_ART !== 'undefined' && END_ART[win ? 'win' : 'lose']; el.classList.toggle('has-art', !!art); el.style.backgroundImage = art ? 'linear-gradient(180deg, rgba(2,6,14,.55), rgba(2,6,14,.1) 40%, rgba(2,6,14,.75)), url(' + art + ')' : ''; if (art) { for (const sel of ['.cadet', '.shipbox', '.flyby']) { const n = el.querySelector(sel); if (n) n.style.display = 'none'; } } }
  if (!el.classList.contains('has-art')) try { cadet3D(el.querySelector('.cadet3d'), !win); const h3 = el.querySelector('.cadet3d'); if (h3 && h3.dataset.ship) { const sb = el.querySelector('.shipbox'); if (sb) sb.style.display = 'none'; } } catch (e) { console.error('cadet', e); } el.onclick = () => location.reload();
  if (typeof sfx === 'function') sfx(win ? 'win' : 'lose'); if (win) setTimeout(() => { try { sfxFlyby(); } catch (e) { /* sound is optional */ } }, 250);
}
