// ============================================================ mission science panel (chase view): the team's research, in plain English, on the glass.
// R shows or hides it; it turns a page every 10 seconds on its own. Every number here is from the team's Phase 4 evaluation (docs/results/junk_only_run in the space-cadet repo, VALIDATION split, run 2026-11-16):
// object-disjoint chronological splits, train 2015-2020, validation 2022, test 2024+ (the test split has not been read). Nothing here is invented or rounded up: where a figure is rounded it is done against the model: catches rounded down, false alarms rounded up.
// The last page is live: it reads the piece you have pinned (or the most urgent one) from the game itself.
const SCI = { on: false, page: 0, t0: 0, auto: true };
const SCI_PAGES = [
  { h: 'THE QUESTION', p: ['WILL THIS PIECE OF SPACE JUNK FALL BACK TO EARTH WITHIN ONE YEAR?', '', 'DEAD SATELLITES AND ROCKET PARTS CANNOT STEER. THIN UPPER AIR DRAGS THEM DOWN VERY SLOWLY, SO WE TRY TO PREDICT WHICH ONES COME DOWN SOON.'] },
  { h: 'THE DATA', p: ['ABOUT 4,300 TRACKED JUNK OBJECTS (DEBRIS, ROCKET BODIES, UNKNOWN) FROM SPACE-TRACK.ORG.', '', 'ONE SNAPSHOT A MONTH SINCE 2015, ABOUT 135,000 ROWS. EACH ROW SAYS HOW HIGH THE OBJECT WAS, ITS SIZE AND AGE, AND HOW ACTIVE THE SUN WAS.'] },
  { h: 'THE FAIR TEST', p: ['TRAIN ON 2015-2020. PICK THE BEST MODEL ON 2022. KEEP 2024 AND LATER LOCKED AWAY FOR THE FINAL EXAM.', '', 'NO OBJECT IS IN TWO GROUPS, SO THE MODEL CANNOT JUST REMEMBER ONE.'] },
  { h: 'THE RESULT', bars: true, note: 'VALIDATION 2022. FINAL TEST NOT RUN YET.' },
  { h: 'THE GAMES OWN MODEL', p: ['THE PIECES YOU SEE CARRY ONLY FOUR CLUES: TYPE, SIZE, PERIGEE (LOWEST POINT) AND APOGEE (HIGHEST POINT). SO THE MODEL ON YOUR DASH USES JUST THOSE, TRAINED ON THE TEAMS 2015-2020 ROWS.', '', '2022 TEST ON OBJECTS IT NEVER SAW: RIGHT 73 TIMES IN 100. CATCHES 72 OF 100 FALLERS, 26 FALSE ALARMS. (RANKING SCORE 0.84, GUESSING 0.30.)', '', 'ITS SCORES WERE RESCALED ON HALF OF 2022 (FALL RATE JUMPED FROM 5% TO 30%). THE GAME SKY IS 2009, THE MODEL LEARNED 2015 ON.'], note: 'VALIDATION 2022. FINAL TEST NOT RUN YET.' },
  { h: 'DOES THE SUN HELP?', p: ['SOLAR STORMS PUFF UP THE UPPER AIR AND DRAG JUNK DOWN FASTER.', '', 'FOR THE YES/NO QUESTION, ADDING SUN DATA MOVED THE SCORE BY LESS THAN HALF A POINT EITHER WAY (+0.2 / -0.1). THE ORBIT ITSELF DOES MOST OF THE WORK.'], note: 'VALIDATION 2022.' },
  { h: 'HOW MANY DAYS LEFT?', p: ['TYPICAL ERROR WHEN GUESSING THE DAY OF REENTRY:', '', 'BOOSTED TREES: ABOUT 377 DAYS', 'ALWAYS GUESS THE AVERAGE: ABOUT 1,119 DAYS', '', 'ONLY OBJECTS THAT DID FALL ARE SCORED.'], note: 'VALIDATION 2022.' },
  { h: 'IN THE GAME', live: true }
];
const SCI_BARS = [['PHYSICS RULE', 46, 52, '#ffb347'], ['LOGISTIC MODEL', 85, 13, '#8cc4ff'], ['BOOSTED TREES', 96, 16, '#7dffb0']];       // (caught of 100 real fallers, rounded down; false alarms of 100 that stayed up, rounded up): validation, orbit + size + age only
function sciWrap(s, width) {                                                                       // wrap text to a pixel width at the 4 px font
  if (!s) return [''];
  const out = []; let line = '';
  for (const w of s.split(' ')) { const t = line ? line + ' ' + w : w; if (twidth(t, 1) > width && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out;
}
function sciLive() {                                                                               // the piece you are tracking, from the running game
  const p = pinned && pinned.alive ? pinned : (THREATS[0] && THREATS[0].p) || null, L = [];
  if (!p) return ['AIM AT A PIECE OR PRESS TAB TO PIN ONE.', '', 'THEN THIS PAGE SHOWS WHAT THE GAME KNOWS ABOUT IT.'];
  const alt = Math.max(0, (p.pos.length() - R) * 10), fall = isFinite(p.tFall) ? Math.max(0, p.tFall - tG) : Infinity;
  if (STUDY.on && p.truthFell !== undefined) return p.scanned ? [(p.name || 'PIECE').toUpperCase() + '  (' + sizeWord(p.size) + ')', '', 'SLIPPING DOWN: ' + slipWord(p.shrink), 'HEIGHT: ' + heightWord(p.perigee), 'AGE: ' + Math.round(p.age) + ' YEARS', '', p.hint ? 'HINT: ' + hintWord(p) : 'USE YOUR ONE HINT WITH O'] : ['HOLD THE AIM ON IT FOR A SECOND TO SCAN IT.'];
  const mp = modelP(p), c = p.cat;
  L.push((p.name || 'PIECE').toUpperCase() + '  (' + (p.size || '?') + ')', '', 'LOW POINT ' + Math.round(p.perigee) + ' KM, HIGH POINT ' + Math.round(p.apogee == null ? p.perigee : p.apogee) + ' KM');
  if (mp === null) L.push('NOT SCORED: THE MODEL ONLY COVERS JUNK, NOT WORKING SATELLITES OR NEW SHARDS.');
  else L.push('MODEL SAYS ' + Math.round(mp * 100) + '% IT FALLS WITHIN A YEAR  ->  ' + (mp >= MODEL_CUT ? 'LIKELY TO FALL' : 'LIKELY TO STAY UP'));
  if (c && mp !== null) L.push('CATALOGUE: ' + (c.reenters ? (c.days == null ? 'REENTERED WITHIN A YEAR' : 'REENTERED AFTER ' + c.days + ' DAYS') : 'STILL UP A YEAR LATER') + '  ' + ((mp >= MODEL_CUT) === !!c.reenters ? '(MODEL RIGHT)' : '(MODEL WRONG)'));
  L.push(fall === Infinity ? 'GAME PHYSICS: STAYS UP THIS MISSION' : 'GAME PHYSICS: FALLS IN ABOUT ' + Math.round(fall) + ' S');
  return L;
}
function drawScience(t) {
  if (!SCI.on) return;   // the mission-science panel is switched off (2026-11-27): the game itself carries the research now
  if (STUDY.on) return;                                                                            // during a triage round the top of the screen belongs to the round's own HUD
  const now = performance.now(); if (SCI.auto && now - SCI.t0 > 10000) { SCI.page = (SCI.page + 1) % SCI_PAGES.length; SCI.t0 = now; }
  const pg = SCI_PAGES[SCI.page], W0 = 176, X = 6, Y = 18, lines = [];
  if (pg.live) for (const s of sciLive()) lines.push(...sciWrap(s, W0 - 12)); else if (pg.p) for (const s of pg.p) lines.push(...sciWrap(s, W0 - 12));
  const barsH = pg.bars ? 3 * 22 + 24 : 0, noteH = pg.note ? 10 : 0, h = 22 + lines.length * 8 + barsH + noteH + 10;
  rect(X, Y, W0, h, 'rgba(4,10,18,.78)'); ctx.strokeStyle = PAL.crtMd; ctx.strokeRect(X + 0.5, Y + 0.5, W0 - 1, h - 1);
  ptext('MISSION SCIENCE', X + 6, Y + 5, '#ffd060', 1, 'left', true); ptext((SCI.page + 1) + '/' + SCI_PAGES.length, X + W0 - 6, Y + 5, '#6f7f95', 1, 'right', true);
  rect(X + 6, Y + 14, W0 - 12, 1, PAL.crtMd); ptext(pg.h, X + 6, Y + 18, PAL.crt, 1, 'left', true);
  let y = Y + 29;
  for (const s of lines) { ptext(s, X + 6, y, '#d8e4f0', 1, 'left', true); y += 8; }
  if (pg.bars) {
    ptext('OF 100 OBJECTS THAT REALLY FELL, HOW MANY DID IT CATCH?', X + 6, y, '#d8e4f0', 1, 'left', true); y += 11;
    for (const [n, caught, fa, c] of SCI_BARS) {
      ptext(n, X + 6, y, c, 1, 'left', true); ptext(caught + '', X + W0 - 6, y, '#ffffff', 1, 'right', true);
      rect(X + 6, y + 8, 164, 3, '#16212e'); rect(X + 6, y + 8, Math.round(164 * caught / 100), 3, c);
      ptext('FALSE ALARMS: ' + fa + ' OF 100', X + 6, y + 13, '#8a98ad', 1, 'left', true); y += 23;
    }
  }
  if (pg.note) ptext(pg.note, X + 6, y + 1, '#ffb347', 1, 'left', true);
  ptext('R: HIDE', X + W0 - 6, Y + h - 8, '#6f7f95', 1, 'right', true);
}
