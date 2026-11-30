// ============================================================ sound. Real recordings, embedded in the page (audio_game.js, made by world_src/bake_audio.py):
//   launch: NASA's Apollo 11 countdown on the pad, then the STS-131 launch roar from ignition to the edge of space (NASA audio, public domain)
//   effects: lasers, explosions and warp sounds (Bfxr space sound effects, CC0)   music: Eclipse Legion (orchestral, CC0), which starts the moment the ship reaches space, just before shooting begins
// If the files cannot be loaded or decoded (old browser), the older synthesised sounds below are used instead, so the game is never silent by accident.
// Browsers only allow sound after a key press or click, so the audio engine starts on the first one. M mutes (remembered in this browser).
const SND = { ctx: null, master: null, sfxBus: null, musicBus: null, noise: null, buf: {}, ready: false, muted: false, lastWarn: 0, lastT: -1, launch: null, music: null, musicTarget: 0 };
try { SND.muted = localStorage.getItem('spacecadet.muted') === '1'; } catch (e) { /* storage blocked: sound stays on */ }
function sndStart() {
  if (SND.ctx) { if (SND.ctx.state !== 'running') { try { const rp = SND.ctx.resume(); if (rp && rp.catch) rp.catch(() => {}); } catch (e) { /* ignore */ } } return; }
  if (typeof (window.AudioContext || window.webkitAudioContext) === 'undefined') return;
  try {
    const C = SND.ctx = new (window.AudioContext || window.webkitAudioContext)();
    SND.master = C.createGain(); SND.master.gain.value = SND.muted ? 0 : 0.9; SND.comp = C.createDynamicsCompressor(); SND.comp.threshold.value = -20; SND.comp.knee.value = 18; SND.comp.ratio.value = 4; SND.comp.attack.value = 0.005; SND.comp.release.value = 0.22; SND.master.connect(SND.comp); SND.comp.connect(C.destination);   // a compressor on everything: no sound can jump out and hurt
    SND.sfxBus = C.createGain(); SND.sfxBus.gain.value = 0.9; SND.sfxBus.connect(SND.master);
    SND.launchBus = C.createGain(); SND.launchBus.gain.value = 1; SND.launchLP = C.createBiquadFilter(); SND.launchLP.type = 'lowpass'; SND.launchLP.frequency.value = 2200; SND.launchLP.Q.value = 0.4; SND.launchBus.connect(SND.launchLP); SND.launchLP.connect(SND.sfxBus);   // the launch sounds go through a low-pass: the roar is deep, not harsh
    SND.boostBus = C.createGain(); SND.boostBus.gain.value = 0; SND.boostHP = C.createBiquadFilter(); SND.boostHP.type = 'highpass'; SND.boostHP.frequency.value = 420; SND.boostBus.connect(SND.boostHP); SND.boostHP.connect(SND.sfxBus);
    SND.musicBus = C.createGain(); SND.musicBus.gain.value = 0; SND.musicFilter = C.createBiquadFilter(); SND.musicFilter.type = 'lowpass'; SND.musicFilter.frequency.value = 20000; SND.musicFilter.Q.value = 0.5; SND.musicBus.connect(SND.musicFilter); SND.musicFilter.connect(SND.master); SND.bossBus = C.createGain(); SND.bossBus.gain.value = 0; SND.bossBus.connect(SND.master);
    const len = C.sampleRate * 2, nb = C.createBuffer(1, len, C.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; SND.noise = nb;      // noise for the fallback sounds
    try { const rp = C.resume(); if (rp && rp.catch) rp.catch(() => {}); } catch (e) { /* older browsers */ }                    // Safari starts a new audio context suspended until it is resumed inside the key press or click
    C.onstatechange = () => { SND.state = C.state; };
    sndLoad();
  } catch (e) { SND.err = String(e && e.message || e); console.error('sound could not start:', SND.err); SND.ctx = null; }
}
['keydown', 'pointerdown'].forEach(ev => window.addEventListener(ev, () => sndStart(), { passive: true }));
async function sndLoad() {                                                                          // decode the embedded files into buffers, one by one: a file the browser cannot decode is skipped, the rest still work
  if (typeof AUDIO_PKG === 'undefined' || !SND.ctx) return;
  const dec = bytes => new Promise((res, rej) => { const p = SND.ctx.decodeAudioData(bytes, res, rej); if (p && p.catch) p.catch(rej); });          // (older Safari only has the callback form)
  const order = Object.keys(AUDIO_PKG.mp3).sort((a, b) => (b === 'music' || b === 'bossmusic' ? -1 : 0) - (a === 'music' || a === 'bossmusic' ? -1 : 0));   // the short effects first, the long music tracks last
  let failed = 0;
  for (const name of order) {
    try { const bin = atob(AUDIO_PKG.mp3[name]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); SND.buf[name] = await dec(u.buffer); SND.ready = true; }
    catch (e) { failed++; console.warn('sound file not decoded:', name, e && e.message || e); }
  }
  if (failed) SND.err = failed + ' sound file(s) could not be decoded by this browser';
}

function sndMute(on) {
  SND.muted = on === undefined ? !SND.muted : on; try { localStorage.setItem('spacecadet.muted', SND.muted ? '1' : '0'); } catch (e) { /* ignore */ }
  if (SND.ctx) SND.master.gain.setTargetAtTime(SND.muted ? 0 : 0.9, SND.ctx.currentTime, 0.03);
  return SND.muted;
}
const sndOk = () => SND.ctx && !SND.muted && SND.ctx.state === 'running';
// play a decoded buffer: gain, playback rate (pitch), delay, an optional length with a short fade-out, loop; returns { src, g }
function play(name, o) {
  const b = SND.buf[name]; if (!b) return null; o = o || {};
  const C = SND.ctx, t = C.currentTime + (o.delay || 0), s = C.createBufferSource(), g = C.createGain();
  s.buffer = b; s.playbackRate.value = o.rate || 1; s.loop = !!o.loop; g.gain.setValueAtTime(o.gain === undefined ? 1 : o.gain, t);
  if (o.dur) { g.gain.setValueAtTime(o.gain === undefined ? 1 : o.gain, t + o.dur - 0.25); g.gain.linearRampToValueAtTime(0.0001, t + o.dur); }
  s.connect(g); g.connect(o.bus || SND.sfxBus); s.start(t, o.offset || 0); if (o.dur) s.stop(t + o.dur + 0.05);
  return { src: s, g };
}
const jit = () => 0.94 + Math.random() * 0.12;                                                       // a little pitch variation so repeated shots do not sound identical
// what each game event plays: [buffer, options] pieces layered together
const SAMPLES = {
  pulse:  () => [],                                                                                   // (a soft synthesised shot, see sfx(): the old laser recordings were shrill when repeated)
  lance:  () => [['laser6', { gain: 0.7, rate: 0.8 }], ['laser1', { gain: 0.4, rate: 0.6, delay: 0.03 }]],
  scan:   () => [['blip', { gain: 0.5, rate: 1.5 }], ['blip', { gain: 0.4, rate: 2.0, delay: 0.09 }]],
  oracle: () => [['warp', { gain: 0.35, rate: 1.25, dur: 1.4 }]],
  clear:  () => [['laser3', { gain: 0.5, rate: 1.7 }], ['blip', { gain: 0.4, rate: 2.2, delay: 0.1 }]],
  wasted: () => [['boom6', { gain: 0.5, rate: 0.55 }]],
  burn:   () => [['boom2', { gain: 0.3, rate: 1.3 }]],
  hit:    () => [['boom4', { gain: 0.9, rate: 0.9 }], ['boom1', { gain: 0.5, rate: 0.5, delay: 0.03 }]],
  frag:   () => [['boom3', { gain: 0.75, rate: 1.4 }], ['laser5', { gain: 0.4, rate: 0.7, delay: 0.02 }]],
  warn:   () => [['blip', { gain: 0.22, rate: 2.2 }]],
  ignite: () => [['boom5', { gain: 0.42, rate: 0.6 }]],
  stage:  () => [['boom4', { gain: 0.36, rate: 0.5 }], ['boom1', { gain: 0.22, rate: 0.4, delay: 0.05 }]],
  win:    () => [['warp', { gain: 0.5, rate: 1.0, dur: 3.2 }]],
  lose:   () => [['boom5', { gain: 0.9, rate: 0.4 }], ['warp', { gain: 0.3, rate: 0.6, dur: 2.6, delay: 0.1 }]],
  ui:     () => [['blip', { gain: 0.3, rate: 1.2 }]],
  // the Kessler's heart: the more it is hurt, the higher and more desperate the cries (rate 0.78 healthy up to 1.3 nearly dead), with a second cry under 50% and a long moan under 25%. A cry at most every 0.38 s, so it is a series of cries, not a roar.
  heartHit: f => { const now = performance.now(); if (now - (SND.lastHurt || 0) < 380) return [['boom6', { gain: 0.22, rate: 0.5 }]]; SND.lastHurt = now;
    const hurt = ['hurt1', 'hurt2', 'hurt3', 'hurt4'][Math.floor(Math.random() * 4)], rate = 0.78 + 0.52 * clamp(1 - f, 0, 1), out = [[hurt, { gain: 0.8, rate }], ['boom6', { gain: 0.3, rate: 0.45 }]];
    if (f < 0.5) out.push([['hurt1', 'hurt2', 'hurt3', 'hurt4'][Math.floor(Math.random() * 4)], { gain: 0.5, rate: rate * 1.12, delay: 0.14 }]); if (f < 0.25) out.push([Math.random() < 0.5 ? 'moan1' : 'moan2', { gain: 0.6, rate: 1.0, delay: 0.22 }]); return out; },
  heartDie: () => [['moan1', { gain: 0.9, rate: 0.55 }], ['moan2', { gain: 0.8, rate: 0.5, delay: 0.3 }], ['boom5', { gain: 0.5, rate: 0.4, delay: 0.1 }], ['hurt2', { gain: 0.6, rate: 0.7, delay: 0.7 }]],
  deathBeat: r => [['heartslow', { gain: 0.95, rate: clamp(r, 0.7, 1.4) }]],                         // the heart failing: the same beat, slower and weaker each time
  heartBurst: () => [['hurt2', { gain: 0.75, rate: 0.6, delay: 0.1 }], ['moan1', { gain: 0.85, rate: 0.5, delay: 0.25 }]],
  deathRattle: () => [['moan2', { gain: 0.85, rate: 0.42 }], ['moan1', { gain: 0.6, rate: 0.36, delay: 0.5 }]],
  count:  () => [],                                                                                    // the countdown is the NASA recording
};
// ---- the older synthesised sounds: only used when the recordings are not available
function tone(freq, dur, type, vol, slideTo, delay) {
  const C = SND.ctx, t = C.currentTime + (delay || 0), o = C.createOscillator(), g = C.createGain(); o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(SND.sfxBus); o.start(t); o.stop(t + dur + 0.05);
}
function burstNoise(dur, vol, type, freq, freqEnd, delay) {
  const C = SND.ctx, t = C.currentTime + (delay || 0), s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(); s.buffer = SND.noise; f.type = type || 'lowpass'; f.frequency.setValueAtTime(freq || 800, t);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(SND.sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
const SYN = {
  pulse: () => { tone(980, 0.09, 'square', 0.12, 260); burstNoise(0.05, 0.05, 'highpass', 3000); },
  lance: () => { tone(90, 0.7, 'sawtooth', 0.28, 35); burstNoise(0.6, 0.3, 'lowpass', 1800, 90); },
  hit: () => { burstNoise(0.45, 0.45, 'lowpass', 900, 70); tone(70, 0.4, 'sine', 0.4, 30); },
  frag: () => { tone(2200, 0.12, 'triangle', 0.18, 700); burstNoise(0.18, 0.28, 'bandpass', 2600, 500); },
  clear: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'square', 0.1, 0, i * 0.06)); },
  scan: () => { tone(660, 0.07, 'square', 0.08); tone(1320, 0.12, 'square', 0.09, 0, 0.1); },
  oracle: () => { tone(523, 0.25, 'sine', 0.16); tone(784, 0.5, 'sine', 0.14, 0, 0.12); },
  ignite: () => { burstNoise(1.4, 0.5, 'lowpass', 500, 120); },
  stage: () => { burstNoise(0.35, 0.4, 'lowpass', 1500, 100); },
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'square', 0.1, 0, i * 0.1)); },
  lose: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'sawtooth', 0.12, 0, i * 0.16)); },
};
// Blasts and impacts: the 8-bit explosion recordings were harsh, so every blast is now one clean synthesised impact: a low body thump that drops in pitch, a soft puff of filtered noise, and a short metallic ring.
// Strength k: 1 is a normal hit, smaller is lighter.
const IMPACT = { hit: 1, wasted: 0.55, frag: 0.8, burn: 0.35, ignite: 0.8, stage: 0.7, lose: 1.3 };
function sfxImpact(k) {
  const C = SND.ctx, t = C.currentTime; sndTone(t, 105 * (0.8 + 0.3 * k), 34, 0.55 * (0.6 + 0.6 * k), 0.34 * k, 'sine'); sndTone(t, 190, 70, 0.3, 0.09 * k, 'triangle');
  sndHiss(t, 0.45 * (0.6 + 0.5 * k), 1500, 260, 0.14 * k, 0.6); sndTone(t, 1180 + Math.random() * 300, 900, 0.22, 0.025 * k, 'sine', 0.01);
}
function sfx(name, arg) {
  if (!sndOk()) return;
  try {
    if (name === 'scan' || name === 'clear' || name === 'ui') { sfxChime(name); return; }
    if (IMPACT[name]) { sfxImpact(IMPACT[name]); if (name === 'lose' && SND.ready) play('warp', { gain: 0.3, rate: 0.6, dur: 2.6, delay: 0.1 }); return; }
    if (name === 'pulse') { const C = SND.ctx, t = C.currentTime, r = 0.95 + Math.random() * 0.1, o = C.createOscillator(), g = C.createGain(), lp = C.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(1500 * r, t); o.frequency.exponentialRampToValueAtTime(260 * r, t + 0.16); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.16); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.connect(lp); lp.connect(g); g.connect(SND.sfxBus); o.start(t); o.stop(t + 0.2); sndTone(t, 120 * r, 55, 0.14, 0.16, 'sine'); sndHiss(t, 0.05, 2600, 1200, 0.05, 1); return; }   // a red laser: a sharp falling zap with a crackle and a low punch
    if (name === 'lance') { const C = SND.ctx; sndTone(C.currentTime, 120, 55, 0.4, 0.3, 'sine'); }
    if (SND.ready && SAMPLES[name]) { for (const [buf, o] of SAMPLES[name](arg)) play(buf, o); if (name === 'heartHit') sndSquelch(arg); if (name === 'heartBurst') { sfxImpact(1.4); sndSquelch(0); setTimeout(() => sndSquelch(0), 140); } }
    else if (SYN[name]) SYN[name]();
  } catch (e) { /* a sound must never stop the game */ }
}
// a wet squelch for each hit on the heart: noise through a sweeping band-pass, and a low thud
function sndSquelch(f) { if (!SND.ctx) return; const k = clamp(1 - (f === undefined ? 1 : f), 0, 1); burstNoise(0.16, 0.34, 'bandpass', 700, 180); burstNoise(0.1, 0.22, 'lowpass', 400, 120, 0.06); tone(70, 0.2, 'sine', 0.34 + 0.2 * k, 38); }
// ---- the launch: countdown on the pad, the roar from ignition, fading to the quiet of space as the ship leaves the atmosphere
const roarLevel = t => 0.5 * (t < LA_T.ign ? 0 : t < LA_T.rel ? 0.3 + 0.5 * (t - LA_T.ign) / (LA_T.rel - LA_T.ign) : t < LA_T.stage ? 0.9 : t < LA_T.cut ? 0.75 : Math.max(0, 0.75 * (1 - (t - LA_T.cut) / (LA_T.end - LA_T.cut))));
function sfxLaunch(t) {
  if (!sndOk() || !SND.ready) return;
  const C = SND.ctx, L = SND.launch || (SND.launch = { count: null, roar: null, ign: false, stage: false, last: -1 });
  if (t < L.last - 0.5) { sndStopLaunch(); }                                                          // the launch was restarted
  L.last = t; if (!SND.launch) return;
  if (!L.count && t < LA_T.ign) L.count = play('countdown', { gain: 0.6, bus: SND.launchBus });
  if (!L.ign && t >= LA_T.ign) { L.ign = true; L.roar = play('roar', { gain: 0.0001, bus: SND.launchBus }); sndTechStart(); sfx('ignite'); if (L.count) L.count.g.gain.setTargetAtTime(0.01, C.currentTime, 4.5); }
  if (!L.stage && t >= LA_T.stage) { L.stage = true; sfx('stage'); }
  if (L.roar) L.roar.g.gain.setTargetAtTime(roarLevel(t), C.currentTime, 0.35);
  radioSet(radioWant());                                                                             // the launch has its own station (see 04o_radio.js)
  if (SND.tech) { const u = clamp((t - LA_T.ign) / (LA_T.end - LA_T.ign), 0, 1); sndTechSet(90 + 420 * Math.pow(u, 1.3), t < LA_T.ign ? 0 : 0.035 + 0.04 * Math.sin(u * Math.PI)); }
}
function sndStopLaunch(keepMusic) {                                                                   // keepMusic: the launch reached space, so the music carries on into the game
  const L = SND.launch; SND.launch = null; if (!SND.ctx) return;
  if (!keepMusic && SND.music) { const m = SND.music; SND.music = null; SND.musicBus.gain.setTargetAtTime(0, SND.ctx.currentTime, 0.25); try { m.src.stop(SND.ctx.currentTime + 1.2); } catch (e) { /* already stopped */ } }
  sndTechStop();
  if (!L) return;
  for (const k of ['count', 'roar']) if (L[k]) { try { L[k].g.gain.setTargetAtTime(0.0001, SND.ctx.currentTime, 0.15); L[k].src.stop(SND.ctx.currentTime + 0.8); } catch (e) { /* already stopped */ } }
}
// ---- the "new tech" engine tone: a smooth rising whine (two slightly detuned sines through a low-pass, with a slow shimmer), quiet, under the roar. Also used, higher, for boosting.
function sndTechStart() {
  if (SND.tech || !SND.ctx) return; const C = SND.ctx, g = C.createGain(), lp = C.createBiquadFilter(), a = C.createOscillator(), b = C.createOscillator(), lfo = C.createOscillator(), lg = C.createGain();
  a.type = 'sine'; b.type = 'sine'; lp.type = 'lowpass'; lp.frequency.value = 1400; g.gain.value = 0; lfo.frequency.value = 5.5; lg.gain.value = 0.7; lfo.connect(lg); lg.connect(a.detune); lg.connect(b.detune);
  a.connect(lp); b.connect(lp); lp.connect(g); g.connect(SND.launchBus); a.start(); b.start(); lfo.start(); SND.tech = { a, b, g, lfo };
}
function sndTechSet(freq, gain) { const T = SND.tech; if (!T || !SND.ctx) return; const t = SND.ctx.currentTime; T.a.frequency.setTargetAtTime(freq, t, 0.3); T.b.frequency.setTargetAtTime(freq * 1.006, t, 0.3); T.g.gain.setTargetAtTime(sndOk() ? gain : 0, t, 0.3); }
function sndTechStop() { const T = SND.tech; SND.tech = null; if (!T || !SND.ctx) return; const t = SND.ctx.currentTime; T.g.gain.setTargetAtTime(0, t, 0.2); setTimeout(() => { try { T.a.stop(); T.b.stop(); T.lfo.stop(); } catch (e) { /* stopped */ } }, 1200); }
// boosting: a rising rush (the roar sample, high-passed and pitched up) and a rising whine, both following your speed; they fade the moment you let go
function sfxBoostTick(on, f) {                                                                       // the ship's drive: smooth and electric (a soft rush of filtered noise and a clean two-note turbine whine that rises with speed), no crackle
  if (!SND.ctx) return; const C = SND.ctx, t = C.currentTime, k = clamp(f, 0, 1.1);
  if (!SND.drive) {
    const n = C.createBufferSource(), bp = C.createBiquadFilter(), ng = C.createGain(), a = C.createOscillator(), b = C.createOscillator(), lp = C.createBiquadFilter(), tg2 = C.createGain();
    n.buffer = sndNoiseBuf(); n.loop = true; bp.type = 'bandpass'; bp.Q.value = 0.7; bp.frequency.value = 500; ng.gain.value = 0; n.connect(bp); bp.connect(ng); ng.connect(SND.sfxBus);
    a.type = 'sine'; b.type = 'triangle'; lp.type = 'lowpass'; lp.frequency.value = 1800; tg2.gain.value = 0; a.connect(lp); b.connect(lp); lp.connect(tg2); tg2.connect(SND.sfxBus); n.start(); a.start(); b.start();
    SND.drive = { bp, ng, a, b, tg: tg2 };
  }
  const D = SND.drive, live = on && sndOk();
  D.ng.gain.setTargetAtTime(live ? 0.035 + 0.1 * k : 0, t, live ? 0.25 : 0.4); D.bp.frequency.setTargetAtTime(380 + 1500 * k, t, 0.3);
  D.a.frequency.setTargetAtTime(140 + 330 * k, t, 0.3); D.b.frequency.setTargetAtTime((140 + 330 * k) * 1.5, t, 0.3); D.tg.gain.setTargetAtTime(live ? 0.018 + 0.05 * k : 0, t, 0.3);
}
// the camera turning in the ground view: a smooth electric-motor whine (two sines an octave apart through a low-pass) whose pitch and loudness follow how fast you turn; silent when the view is still
function sfxTurn(omega) {
  if (!SND.ctx) return; const C = SND.ctx;
  if (!SND.turn) {   // a camera gimbal: a narrow servo whine (triangle + a quiet saw through a band-pass) with a gear-tooth ripple on top; no wide pitch sweep
    const a = C.createOscillator(), b = C.createOscillator(), l = C.createOscillator(), lg = C.createGain(), rip = C.createGain(), bp = C.createBiquadFilter(), g = C.createGain();
    a.type = 'triangle'; b.type = 'sawtooth'; l.type = 'sine'; bp.type = 'bandpass'; bp.Q.value = 5; bp.frequency.value = 1500; rip.gain.value = 0.7; lg.gain.value = 0.3; g.gain.value = 0;
    l.connect(lg); lg.connect(rip.gain); a.connect(rip); b.connect(bp); bp.connect(rip); rip.connect(g); g.connect(SND.sfxBus); a.start(); b.start(); l.start(); SND.turn = { a, b, l, bp, g };
  }
  const k = clamp(omega / 110, 0, 1.3), t = C.currentTime, on = sndOk() && k > 0.04;
  SND.turn.a.frequency.setTargetAtTime(300 + 90 * k, t, 0.12); SND.turn.b.frequency.setTargetAtTime(610 + 180 * k, t, 0.12); SND.turn.bp.frequency.setTargetAtTime(1300 + 500 * k, t, 0.12);
  SND.turn.l.frequency.setTargetAtTime(24 + 26 * k, t, 0.12); SND.turn.g.gain.setTargetAtTime(on ? 0.012 + 0.03 * Math.min(k, 1) : 0, t, 0.08);
}
function sndHeartBeat(fast) { if (!sndOk() || !SND.ready) return; const nm = fast ? 'heartfast' : 'heartslow'; if (SND.buf[nm]) play(nm, { gain: 0.9, rate: fast ? 1.3 : 1.45 }); }      // one beat of the heart (the picture throbs on the same beat)
function sfxRumble(level) { if (!(level > 0)) sndStopLaunch(false); }                                       // launchEnd / launchAbort call sfxRumble(0): stop the launch sounds
// ---- the music: it starts the moment the ship is in space and play begins, and rests when the round is over
function sndMusicTick(dt) {
  if (!SND.ctx || !SND.ready || state === 'launch') return;                                           // (the launch drives the music itself, see sfxLaunch)
  const C = SND.ctx, playing = sndOk() && state === 'play', inBoss = !!B || SESSION.stage === 'boss';
  sfxBoostTick(playing && (boost || hold('shift') || thrSm < -0.15), speedFrac());
  radioSet(radioWant());                                                                             // ONE station at a time: launch, space or Kessler
}
function sfxEngine() { /* the thruster hum was removed: the music carries the space */ }
function sfxLaunchTick() { /* (reserved) */ }
// ---- the launch quick-time events: quiet, low and physical, so they sit inside the launch sound instead of on top of it. While the ring closes a slow pulse (a heartbeat / a straining engine) speeds up; when SPACE lands each
// moment has its own soft sound: IGNITION a deep ignition thump with a rising hiss, MAX-Q a damped rattle that settles, BOOST BURN a stage-separation clunk and a thruster whoosh, DEPLOY an airy release with a soft tone.
// A miss is a duller, uneasy version of the same sound (a sputter, a groan). Everything stays well under the launch roar.
function sndNoiseBuf() { const C = SND.ctx; if (!SND.noiseB) { const n = C.sampleRate * 2, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; SND.noiseB = b; } return SND.noiseB; }
function sndHiss(t, dur, f0, f1, vol, q, delay) {                                                    // a filtered noise burst that sweeps from f0 to f1
  const C = SND.ctx, s = C.createBufferSource(), bp = C.createBiquadFilter(), g = C.createGain(); s.buffer = sndNoiseBuf(); bp.type = 'bandpass'; bp.Q.value = q || 1; const t0 = t + (delay || 0);
  bp.frequency.setValueAtTime(f0, t0); bp.frequency.exponentialRampToValueAtTime(f1, t0 + dur); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(bp); bp.connect(g); g.connect(SND.sfxBus); s.start(t0); s.stop(t0 + dur + 0.05);
}
function sndTone(t, f0, f1, dur, vol, type, delay) {
  const C = SND.ctx, o = C.createOscillator(), g = C.createGain(), t0 = t + (delay || 0); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g); g.connect(SND.sfxBus); o.start(t0); o.stop(t0 + dur + 0.05);
}
function sfxQteRise(lead) {                                                                          // the pulse: it starts slow and quickens until the moment
  if (!sndOk()) return; const C = SND.ctx, t = C.currentTime; let k = 0, at = 0;
  while (at < lead - 0.1 && k < 24) { sndTone(t, 62, 38, 0.22, 0.16 + 0.1 * (at / lead), 'sine', at); at += 0.62 - 0.46 * (at / lead); k++; }
  sndHiss(t, lead, 400, 2600, 0.035, 1.2);
  { let at = 0.3, k = 0; while (at < lead - 0.1 && k < 40) { sndTone(t, 1320, 1320, 0.05, 0.035 + 0.03 * (at / lead), 'square', at); at += 0.5 - 0.38 * (at / lead); k++; } }   // radar beeps that speed up as the moment nears
}
function sfxQteResult(res, id) {
  if (!sndOk()) return; const C = SND.ctx, t = C.currentTime, big = res === 'PERFECT', mid = res === 'GOOD', v = big ? 1 : mid ? 0.7 : 0.5;
  if (res === 'MISS') {                                                                              // something goes wrong: a dull thud, a groan, a sputter
    sndTone(t, 90, 28, 0.9, 0.3, 'sine'); sndTone(t, 150, 70, 0.7, 0.07, 'sawtooth'); sndHiss(t, 0.7, 900, 200, 0.12, 0.8);
    if (id === 'ignite') for (let i = 0; i < 5; i++) sndHiss(t, 0.12, 700, 300, 0.08, 1, 0.1 + i * 0.16);   // an engine that will not catch: sputtering
    if (id === 'maxq') for (let i = 0; i < 9; i++) sndTone(t, 220 + Math.random() * 120, 110, 0.07, 0.05, 'square', i * 0.07);   // a rattle of loose panels
    if (id === 'boost') { sndTone(t, 200, 45, 1.1, 0.12, 'sawtooth'); sndHiss(t, 1.0, 3000, 300, 0.1, 0.6); }              // a ragged, failing stage burn
    return;
  }
  if (id === 'ignite') {                                                                                // the engines catch: a deep ignition boom, the roar surging up, a rain of crackling sparks, metal groaning
    sfxImpact(1.5 * v); sndTone(t, 70, 32, 1.4, 0.34 * v, 'sine'); sndHiss(t, 1.6, 300, 3200, 0.16 * v, 0.9); if (SND.buf.roar) play('roar', { gain: 0.5 * v, rate: 1.15, dur: 2.6 });
    for (let i = 0; i < 16; i++) sndHiss(t, 0.04 + Math.random() * 0.05, 2500 + Math.random() * 3500, 1200, 0.06 * v, 1.2, 0.08 + i * 0.07 + Math.random() * 0.05);
    sndTone(t, 140, 90, 0.9, 0.06 * v, 'sawtooth', 0.15); sndTone(t, 150, 95, 0.9, 0.04 * v, 'square', 0.2); }
  else if (id === 'maxq') { sndTone(t, 120, 60, 0.8, 0.18 * v, 'sine'); sndHiss(t, 0.9, 1400, 500, 0.1 * v, 0.7); for (let i = 0; i < 5; i++) sndTone(t, 200, 120, 0.06, 0.04 * v, 'square', i * 0.06 + 0.05); sndTone(t, 330, 330, 0.7, 0.04 * v, 'triangle', 0.25); }   // the rattle damps out and a steady note settles
  else if (id === 'boost') {  sndTone(t, 160, 50, 0.35, 0.25 * v, 'sine'); sndHiss(t, 0.18, 2500, 900, 0.18 * v, 1.4); sndHiss(t, 1.4, 500, 4000, 0.13 * v, 0.8, 0.25); }   // clunk, then the next stage lights
  else { sndHiss(t, 1.6, 4500, 800, 0.1 * v, 0.7); sndTone(t, 523, 523, 1.4, 0.05 * v, 'sine', 0.1); sndTone(t, 784, 784, 1.4, 0.035 * v, 'sine', 0.18); sndTone(t, 1046, 1046, 1.4, 0.02 * v, 'sine', 0.26); }                         // deploy: air and a soft open chord
}
// ---- the Kessler's death: a long scream of something that should not be able to die, layered from the creature cries pitched far down and a choir of detuned voices sliding downward through a closing formant, with an echo that
// outlasts it; it ends in a sub-bass drop and then nothing. After the silence the ending music comes in (the same orchestral piece as the debris round, fading up slowly).
function sfxDeathScream() {
  if (!sndOk()) return; const C = SND.ctx, t = C.currentTime;
  [['moan2', 0.95, 0.32, 0], ['hurt2', 0.6, 0.4, 0.2], ['moan1', 0.85, 0.28, 0.7], ['hurt4', 0.5, 0.3, 1.4], ['moan2', 0.75, 0.25, 2.2], ['moan1', 0.55, 0.22, 3.2]].forEach(([n, g, r, d]) => play(n, { gain: g, rate: r, delay: d }));
  const out = C.createGain(), bp = C.createBiquadFilter(), dl = C.createDelay(1), fb = C.createGain(), dlp = C.createBiquadFilter();
  bp.type = 'bandpass'; bp.Q.value = 2.2; bp.frequency.setValueAtTime(1100, t); bp.frequency.exponentialRampToValueAtTime(240, t + 5);
  out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.5, t + 1.1); out.gain.setValueAtTime(0.5, t + 2.6); out.gain.exponentialRampToValueAtTime(0.0001, t + 5.2);
  dl.delayTime.value = 0.34; fb.gain.value = 0.5; dlp.type = 'lowpass'; dlp.frequency.value = 1200;
  bp.connect(out); out.connect(SND.sfxBus); out.connect(dl); dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(SND.sfxBus);
  for (let i = 0; i < 7; i++) { const o = C.createOscillator(); o.type = 'sawtooth'; o.detune.value = (i - 3) * 14; o.frequency.setValueAtTime(300 + i * 9, t); o.frequency.exponentialRampToValueAtTime(62 + i * 3, t + 5); o.connect(bp); o.start(t); o.stop(t + 5.3); }
  const sub = C.createOscillator(), sg = C.createGain(); sub.type = 'sine'; sub.frequency.setValueAtTime(70, t + 4.6); sub.frequency.exponentialRampToValueAtTime(22, t + 6.2); sg.gain.setValueAtTime(0.0001, t + 4.6); sg.gain.exponentialRampToValueAtTime(0.7, t + 4.8); sg.gain.exponentialRampToValueAtTime(0.0001, t + 6.3);
  sub.connect(sg); sg.connect(SND.sfxBus); sub.start(t + 4.6); sub.stop(t + 6.4);
}
function sfxEndingMusic() {
  if (!sndOk() || !SND.buf.music) return; const C = SND.ctx, t = C.currentTime, g = C.createGain(), b = SND.buf.music, s = C.createBufferSource(); s.buffer = b; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55, t + 4); s.connect(g); g.connect(SND.sfxBus); s.start(t, 0);
  const len = Math.min(b.duration, 90); g.gain.setValueAtTime(0.55, t + len - 5); g.gain.linearRampToValueAtTime(0.0001, t + len); s.stop(t + len + 0.1);
}
// ---- the parry: a bright swing when you press F, a big ringing clang when it lands (a bell-like stack of inharmonic partials, a deep thump, a shimmer that sweeps up and a short echo), a bigger one for a perfect parry,
// and a dull thud when there was nothing to parry.
function sfxParrySwing() { if (!sndOk()) return; const t = SND.ctx.currentTime; sndHiss(t, 0.22, 700, 4200, 0.09, 1.1); sndTone(t, 420, 1100, 0.16, 0.05, 'triangle'); }
function sfxParryHit(perfect) {
  if (!sndOk()) return; const C = SND.ctx, t = C.currentTime, k = perfect ? 1 : 0.7, echo = C.createDelay(0.5), fb = C.createGain(), out = C.createGain();
  echo.delayTime.value = 0.17; fb.gain.value = perfect ? 0.38 : 0.22; out.gain.value = 1; out.connect(SND.sfxBus); out.connect(echo); echo.connect(fb); fb.connect(echo); echo.connect(SND.sfxBus);
  const part = (f, vol, dur, type) => { const o = C.createOscillator(), g = C.createGain(); o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * k, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05); };
  [[523, 0.12, 1.4], [1318, 0.08, 1.1], [1760, 0.07, 0.9], [2793, 0.045, 0.6], [3951, 0.025, 0.4]].forEach(([f, v, d]) => part(f, v, d));              // the clang: bell partials that do not sit on a harmonic series
  sndTone(t, 130, 42, 0.5, 0.36 * k, 'sine'); sndHiss(t, 0.5, 900, 5200, 0.11 * k, 0.9, 0.02);
  if (perfect) { [392, 587, 784].forEach((f, i) => sndTone(t, f, f, 0.9, 0.04, 'triangle', 0.05 + i * 0.05)); sndHiss(t, 0.9, 2000, 7000, 0.06, 0.8, 0.1); }          // a perfect parry adds a rising chord and a long shimmer
}
function sfxParryMiss() { if (!sndOk()) return; const t = SND.ctx.currentTime; sndTone(t, 150, 70, 0.25, 0.1, 'sine'); sndHiss(t, 0.25, 800, 300, 0.05, 0.8); }
function sfxImplode() {                                                                                   // the Kessler collapsing into itself: a long inward suck (a rising filtered rush and a falling pitch) that ends in a deep thump
  if (!sndOk()) return; const t = SND.ctx.currentTime; sndHiss(t, 2.0, 300, 3800, 0.16, 0.8); sndTone(t, 520, 45, 2.0, 0.12, 'sawtooth'); sndTone(t + 1.95, 90, 24, 1.0, 0.5, 'sine'); sndHiss(t + 1.95, 0.7, 1800, 200, 0.2, 0.7);
}
function sfxFlyby() {                                                                                      // the ship screaming past: a rush that rises and falls (the doppler effect) with a whining tone that drops as it goes
  if (!sndOk()) return; const C = SND.ctx, t = C.currentTime;
  const n = C.createBufferSource(), bp = C.createBiquadFilter(), g = C.createGain(); n.buffer = sndNoiseBuf(); bp.type = 'bandpass'; bp.Q.value = 1.1; bp.frequency.setValueAtTime(260, t); bp.frequency.exponentialRampToValueAtTime(3200, t + 0.7); bp.frequency.exponentialRampToValueAtTime(380, t + 1.9);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.65); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9); n.connect(bp); bp.connect(g); g.connect(SND.sfxBus); n.start(t); n.stop(t + 2);
  sndTone(t, 700, 1500, 0.7, 0.05, 'sawtooth'); sndTone(t + 0.7, 1500, 260, 1.2, 0.045, 'sawtooth');
}
function sfxKesslerRoar() {                                                                               // the Kessler up close: a long, low, many-voiced scream
  if (!sndOk()) return; const C = SND.ctx, t = C.currentTime;
  [['moan1', 0.9, 0.42, 0], ['hurt3', 0.7, 0.5, 0.15], ['moan2', 0.85, 0.36, 0.5], ['hurt1', 0.5, 0.45, 1.1]].forEach(([n, g, r, d]) => play(n, { gain: g, rate: r, delay: d }));
  const out = C.createGain(), bp = C.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.8; bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(260, t + 2.2); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.4, t + 0.5); out.gain.exponentialRampToValueAtTime(0.0001, t + 2.6); bp.connect(out); out.connect(SND.sfxBus);
  for (let i = 0; i < 5; i++) { const o = C.createOscillator(); o.type = 'sawtooth'; o.detune.value = (i - 2) * 16; o.frequency.setValueAtTime(190 + i * 6, t); o.frequency.exponentialRampToValueAtTime(80 + i * 3, t + 2.4); o.connect(bp); o.start(t); o.stop(t + 2.7); }
  sndTone(t, 60, 28, 1.6, 0.4, 'sine');
}
// soft, futuristic interface sounds: a few pure notes with a long gentle decay and an airy shimmer, instead of the old high blips
function sfxChime(kind) {
  if (!sndOk()) return; const t = SND.ctx.currentTime;
  const notes = kind === 'scan' ? [[587, 0], [880, 0.09], [1175, 0.18]] : kind === 'clear' ? [[523, 0], [659, 0.08], [784, 0.16], [1047, 0.24]] : [[740, 0]];
  notes.forEach(([f, d]) => { sndTone(t, f, f * 0.995, 0.55, kind === 'ui' ? 0.025 : kind === 'scan' ? 0.016 : 0.05, 'sine', d); sndTone(t, f * 2.005, f * 2, 0.3, kind === 'scan' ? 0.004 : 0.012, 'sine', d); });
  if (kind !== 'ui' && kind !== 'scan') sndHiss(t, 0.5, 2200, 6000, 0.012, 1.2, 0.05);
}
function sfxScanStart() { if (!sndOk()) return; const t = SND.ctx.currentTime; sndTone(t, 330, 880, 1.4, 0.011, 'sine'); sndHiss(t, 1.4, 900, 3200, 0.004, 1.5); }          // very subtle
// ---- the Kessler's voice: a very low church bell (a heavy bell tuned far down, with the inharmonic partials that make a bell sound like a bell, a slight beating from detuned pairs, a long decay and a deep echo), and the drawn-out
// rumble as it pulls the debris in (a low tone rising, a rushing sweep, a dark drone).
function sfxBell(k) {
  if (!sndOk()) return; const C = SND.ctx, t = C.currentTime, f0 = 52, out = C.createGain(), lp = C.createBiquadFilter(), echo = C.createDelay(1), fb = C.createGain(), elp = C.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 1100; out.gain.value = 1; out.connect(lp); lp.connect(SND.sfxBus); echo.delayTime.value = 0.34; fb.gain.value = 0.42; elp.type = 'lowpass'; elp.frequency.value = 600; lp.connect(echo); echo.connect(elp); elp.connect(fb); fb.connect(echo); elp.connect(SND.sfxBus);
  [[1, 1], [2, 0.6], [2.4, 0.5], [3, 0.35], [4.2, 0.25], [5.4, 0.15], [6.8, 0.1]].forEach(([r, a]) => [0, 0.7].forEach((det, j) => { const o = C.createOscillator(), g = C.createGain(); o.type = 'sine'; o.frequency.value = f0 * r + det * (1 + r * 0.2); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2 * a * k * (j ? 0.7 : 1), t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 6.5 / Math.pow(r, 0.55)); o.connect(g); g.connect(out); o.start(t); o.stop(t + 7); }));
  sndHiss(t, 0.18, 500, 120, 0.12 * k, 0.8); sndTone(t, 45, 30, 1.2, 0.3 * k, 'sine');
}
function sfxSuck() {
  if (!sndOk()) return; const t = SND.ctx.currentTime; sndTone(t, 34, 120, 6.0, 0.42, 'sine'); sndTone(t, 68, 200, 6.0, 0.12, 'triangle'); sndHiss(t, 6.0, 110, 1100, 0.2, 0.7);
  const C = SND.ctx, g = C.createGain(), lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(160, t); lp.frequency.exponentialRampToValueAtTime(900, t + 6); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 4); g.gain.exponentialRampToValueAtTime(0.0001, t + 6.4); lp.connect(g); g.connect(SND.sfxBus);
  [0, 7, -9].forEach(det => { const o = C.createOscillator(); o.type = 'sawtooth'; o.detune.value = det; o.frequency.setValueAtTime(48, t); o.frequency.exponentialRampToValueAtTime(130, t + 6); o.connect(lp); o.start(t); o.stop(t + 6.5); });
}
// prompts and instructions arrive with a short notification ping (not a blip): two soft bell-like notes, pitched by what it is
function promptPing(text) {
  if (!sndOk()) return; const t = SND.ctx.currentTime, warn = /MOVE|REVERSE/.test(text), good = /PARRY/.test(text), n = /SHOOT/.test(text) ? [880, 1175] : good ? [988, 1319] : warn ? [587, 587] : [523, 698];
  n.forEach((f, i) => { sndTone(t, f, f, 0.32, warn ? 0.07 : 0.05, 'sine', i * 0.1); sndTone(t, f * 2.01, f * 2, 0.18, 0.012, 'sine', i * 0.1); });
}

// ---- the Kessler is alive: now and then it groans, growls, breathes or its heart thumps
function sfxAlive() {
  if (!sndOk()) return; const C = SND.ctx, t = C.currentTime, k = Math.floor(Math.random() * 4);
  if (k === 0) { play(Math.random() < 0.5 ? 'moan1' : 'moan2', { gain: 0.55, rate: 0.3 + Math.random() * 0.12 }); sndTone(t, 48, 36, 1.2, 0.2, 'sine'); }
  else if (k === 1) { const o = C.createOscillator(), g = C.createGain(), lp = C.createBiquadFilter(), lf = C.createOscillator(), lg = C.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(66, t); o.frequency.exponentialRampToValueAtTime(38, t + 1.6); lp.type = 'lowpass'; lp.frequency.value = 260; lf.frequency.value = 11; lg.gain.value = 0.06; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8); lf.connect(lg); lg.connect(g.gain); o.connect(lp); lp.connect(g); g.connect(SND.sfxBus); o.start(t); lf.start(t); o.stop(t + 1.9); lf.stop(t + 1.9); sndHiss(t, 1.4, 160, 600, 0.08, 0.8); }
  else if (k === 2) { sndHiss(t, 2.0, 100, 420, 0.16, 0.7); sndTone(t, 42, 52, 2.0, 0.14, 'sine'); }
  else { sndTone(t, 58, 38, 0.3, 0.3, 'sine'); sndTone(t, 54, 36, 0.3, 0.26, 'sine', 0.26); }
}
// ---- the epic bed under the Kessler: a dark choir-like pad in D minor that swells and breathes, and slow timpani-like thuds
function epicBedStart() {
  if (!SND.ctx) return { stop() {} }; const C = SND.ctx, g = C.createGain(), lp = C.createBiquadFilter(), lfo = C.createOscillator(), lg = C.createGain(), gl = C.createOscillator(), gg = C.createGain(); lp.type = 'lowpass'; lp.frequency.value = 520; lfo.frequency.value = 0.11; lg.gain.value = 300; lfo.connect(lg); lg.connect(lp.frequency);
  g.gain.value = 0.0001; g.gain.setTargetAtTime(0.075, C.currentTime, 2.5); gl.frequency.value = 0.17; gg.gain.value = 0.03; gl.connect(gg); gg.connect(g.gain); lp.connect(g); g.connect(SND.sfxBus); const oscs = [];
  [73.42, 110, 146.83, 174.61, 220, 293.66].forEach((f, i) => [-6, 5].forEach(d => { const o = C.createOscillator(); o.type = i < 2 ? 'sawtooth' : 'triangle'; o.frequency.value = f; o.detune.value = d; o.connect(lp); o.start(); oscs.push(o); })); lfo.start(); gl.start(); oscs.push(lfo, gl);
  const iv = setInterval(() => { if (sndOk()) { const t = C.currentTime; sndTone(t, 72, 36, 0.7, 0.2, 'sine'); sndHiss(t, 0.18, 400, 120, 0.1, 0.8); } }, 3400);
  return { stop() { clearInterval(iv); try { g.gain.setTargetAtTime(0, C.currentTime, 0.6); } catch (e) { /* ignore */ } setTimeout(() => oscs.forEach(o => { try { o.stop(); } catch (e) { /* stopped */ } }), 2500); } };
}
// ---- psychedelic space in the background of the debris round: slow detuned pads that drift, a wandering pentatonic arpeggio through a long echo, and washes of colour
function psycheStart() {
  if (!SND.ctx) return null; const C = SND.ctx, out = C.createGain(), lp = C.createBiquadFilter(), lfo = C.createOscillator(), lg = C.createGain(), echo = C.createDelay(1), fb = C.createGain(), pan = C.createStereoPanner ? C.createStereoPanner() : null;
  out.gain.value = 0.0001; out.gain.setTargetAtTime(0.5, C.currentTime, 4); lp.type = 'lowpass'; lp.frequency.value = 1100; lfo.frequency.value = 0.07; lg.gain.value = 600; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  echo.delayTime.value = 0.43; fb.gain.value = 0.58; lp.connect(out); out.connect(SND.sfxBus); out.connect(echo); echo.connect(fb); fb.connect(echo); echo.connect(SND.sfxBus); const oscs = [lfo];
  [196, 246.94, 293.66, 392].forEach((f, i) => { const o = C.createOscillator(), vib = C.createOscillator(), vg = C.createGain(), g = C.createGain(); o.type = 'triangle'; o.frequency.value = f; vib.frequency.value = 0.2 + i * 0.07; vg.gain.value = 9; vib.connect(vg); vg.connect(o.detune); g.gain.value = 0.02; o.connect(g); g.connect(lp); o.start(); vib.start(); oscs.push(o, vib); });
  const notes = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5]; let step = 0;
  const iv = setInterval(() => { if (!sndOk()) return; const t = C.currentTime, f = notes[Math.floor(Math.random() * notes.length)]; sndTone(t, f, f * 1.002, 1.6, 0.011, 'sine'); sndTone(t, f * 2, f * 2, 0.8, 0.004, 'sine', 0.02); if (++step % 14 === 0) sndHiss(t, 4, 300, 3200, 0.01, 1.1); }, 520);
  return { stop() { clearInterval(iv); try { out.gain.setTargetAtTime(0, C.currentTime, 0.8); } catch (e) { /* ignore */ } setTimeout(() => oscs.forEach(o => { try { o.stop(); } catch (e) { /* stopped */ } }), 4000); } };
}
// ---- the Kessler's attacks each have their own voice, so you can tell what is coming with your eyes closed
function sfxBossAttack(kind) {
  if (!sndOk()) return; const C = SND.ctx, t = C.currentTime, seq = { chunks: 'shoot', spikes: 'parry', dodge: 'dodge' }[kind];
  if (seq && typeof ATTACK_SND !== 'undefined') { try { ATTACK_SND[seq][+soundOpt(seq).id](); return; } catch (e) { /* fall back to the built-in sound below */ } }
  if (kind === 'chunks') { sndTone(t, 95, 38, 0.6, 0.34, 'sine'); sndHiss(t, 0.5, 700, 150, 0.2, 0.7); play('moan1', { gain: 0.4, rate: 0.4 }); }                              // a heavy lob: a deep thud and a grunt
  else if (kind === 'spikes') { sndHiss(t, 0.28, 1800, 7000, 0.12, 1.4); sndTone(t, 2200, 900, 0.22, 0.04, 'sawtooth'); sndTone(t, 3300, 1400, 0.18, 0.025, 'square'); }               // a sharp metallic shing
  else if (kind === 'dodge') { sndTone(t, 55, 160, 1.4, 0.28, 'sawtooth'); sndHiss(t, 1.4, 150, 1400, 0.16, 0.8); sndTone(t, 40, 30, 1.4, 0.3, 'sine'); }                           // a rising roar of something huge coming
  else if (kind === 'wisps') { sndTone(t, 900, 1700, 0.8, 0.05, 'sine'); sndTone(t, 905, 1710, 0.8, 0.03, 'triangle'); sndHiss(t, 0.8, 1500, 4000, 0.04, 2); }                          // an eerie whistle
  else if (kind === 'beam') { sndTone(t, 180, 900, 0.9, 0.12, 'sawtooth'); sndHiss(t, 0.9, 800, 6000, 0.1, 1.2); }
  else if (kind === 'lunge') { play('hurt1', { gain: 0.8, rate: 0.55 }); sndTone(t, 70, 30, 1.0, 0.35, 'sine'); }
  else sndHiss(t, 0.4, 500, 2500, 0.1, 1);
}
function sfxBossCue(kind) {                                                                              // the warning before a beam or a charge
  if (!sndOk()) return; const t = SND.ctx.currentTime; if (kind === 'beam') { sndTone(t, 300, 1100, 0.7, 0.07, 'sawtooth'); sndTone(t + 0.2, 300, 1100, 0.5, 0.05, 'square'); } else { play('hurt2', { gain: 0.7, rate: 0.6 }); sndTone(t, 90, 150, 0.8, 0.2, 'sawtooth'); }
}
function sfxKesslerCharge() {                                                                            // the scream that means "it is coming for you": a rising shriek over a roar, unlike any other sound
  if (!sndOk()) return; const C = SND.ctx, t = C.currentTime, o = C.createOscillator(), o2 = C.createOscillator(), g = C.createGain(), bp = C.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(1500, t + 1.1); o2.frequency.setValueAtTime(131, t); o2.frequency.exponentialRampToValueAtTime(760, t + 1.1);
  bp.type = 'bandpass'; bp.Q.value = 1.6; bp.frequency.setValueAtTime(900, t); bp.frequency.exponentialRampToValueAtTime(2600, t + 1.1); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3); o.connect(bp); o2.connect(bp); bp.connect(g); g.connect(SND.sfxBus); o.start(t); o2.start(t); o.stop(t + 1.4); o2.stop(t + 1.4);
  play('hurt4', { gain: 0.8, rate: 0.7 }); play('moan1', { gain: 0.7, rate: 0.5, delay: 0.2 }); sndTone(t, 60, 30, 1.2, 0.3, 'sine');
}
function sfxBeadHit(dead) {                                                                              // its debris takes damage: a crack, and the Kessler grunts
  if (!sndOk()) return; const t = SND.ctx.currentTime; sndHiss(t, 0.14, 3000, 500, dead ? 0.2 : 0.12, 0.9); sndTone(t, dead ? 140 : 190, 60, 0.25, dead ? 0.26 : 0.16, 'triangle'); if (dead || Math.random() < 0.4) play(Math.random() < 0.5 ? 'hurt1' : 'hurt3', { gain: dead ? 0.55 : 0.3, rate: 0.55 + Math.random() * 0.2 });
}
function sfxImplodeEnd() {                                                                                // the collapse ends: a vacuum-sucked silence, then a colossal sub-bass boom and a rolling roar
  if (!sndOk()) return; const t = SND.ctx.currentTime; sndTone(t, 90, 20, 2.6, 0.7, 'sine'); sndTone(t, 150, 30, 1.6, 0.3, 'sawtooth'); sndHiss(t, 2.4, 2400, 90, 0.35, 0.7); sfxImpact(1.8); sndHiss(t + 0.1, 3.2, 80, 600, 0.2, 0.6); play('boom2', { gain: 0.5, rate: 0.35 });
}
