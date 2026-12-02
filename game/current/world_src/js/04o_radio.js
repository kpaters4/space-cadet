// ============================================================ the game radio: ONE station plays at a time, and it changes with the moment:
//   LAUNCH FM   bright and excited, looking forward: a rising arpeggio over major chords with a beat that builds through the climb
//   SPACE FM    peaceful, psychedelic space: slow drifting chords, a wandering pentatonic arpeggio through a long echo, washes of colour
//   KESSLER FM  ominous and horrifying: a dissonant drone cluster, a slow heartbeat, tritone strings swelling out of the dark, whispering breath, reversed risers
// Stations are synthesised (nothing to download). If you baked your own tracks (world_src/music: main1/main2 for SPACE, kessler1/kessler2 for KESSLER) those play instead. R turns the radio off and on.
// The Kessler's screams, its bell and the other sound effects are not part of the radio.
const RADIO = { cur: null, name: null, off: false, beatOn: false };
const RADIO_LABEL = { launch: 'LAUNCH FM', space: 'SPACE FM', kintro: 'DANGER FM', kessler: 'KESSLER FM' };
function rTone(out, t, f0, f1, dur, vol, type, delay) {
  const C = SND.ctx, o = C.createOscillator(), g = C.createGain(), t0 = t + (delay || 0); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.4, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + dur + 0.05);
}
function rHiss(out, t, dur, f0, f1, vol, q, delay) {
  const C = SND.ctx, s = C.createBufferSource(), bp = C.createBiquadFilter(), g = C.createGain(), t0 = t + (delay || 0); s.buffer = sndNoiseBuf(); bp.type = 'bandpass'; bp.Q.value = q || 1; bp.frequency.setValueAtTime(f0, t0); bp.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); s.connect(bp); bp.connect(g); g.connect(out); s.start(t0); s.stop(t0 + dur + 0.05);
}
function rEcho(out, dest, time, fbk, lpf) {                                                                // a feedback echo: returns the node to send into
  const C = SND.ctx, d = C.createDelay(1.5), f = C.createGain(), lp = C.createBiquadFilter(), inp = C.createGain(); d.delayTime.value = time; f.gain.value = fbk; lp.type = 'lowpass'; lp.frequency.value = lpf || 1500; inp.connect(out); inp.connect(d); d.connect(lp); lp.connect(f); f.connect(d); lp.connect(dest); return inp;
}
function stationLaunch(out) {                                                                              // the beat is locked to the launch clock, and it STARTS with your first space bar press; every press after that lands a hit in the music
  const C = SND.ctx, bus = C.createGain(), lp = C.createBiquadFilter(), echo = rEcho(out, out, 0.2, 0.3, 3500); lp.type = 'lowpass'; lp.frequency.value = 800; bus.gain.value = 1; bus.connect(lp); lp.connect(echo);
  const chords = [[261.6, 329.6, 392], [392, 493.9, 587.3], [440, 523.3, 659.3], [349.2, 440, 523.3]], arp = [0, 2, 4, 7, 9, 12, 9, 7], scale = [261.6, 293.7, 329.6, 392, 440]; let last = -1;               // C major; I V vi IV; a step every 0.2 s (so the QTE moments fall on steps)
  { const t = C.currentTime; rTone(out, t, 90, 30, 1.6, 0.45, 'sine'); rHiss(out, t, 2.4, 300, 5000, 0.14, 0.7); [130.8, 196, 261.6, 392].forEach((f, i) => rTone(bus, t, f, f, 5, 0.06, 'sawtooth', i * 0.04)); }           // the engines catch and the music hits
  const iv = setInterval(() => {
    if (!sndOk() || !LA.on) return; const step = Math.floor((LA.t - LA_T.ign) / 0.2); if (step === last || step < 0) return; last = step;
    const t = C.currentTime, u = clamp((LA.t - LA_T.ign) / (LA_T.end - LA_T.ign), 0, 1), ch = chords[Math.floor(step / 16) % 4], on = RADIO.beatOn || LA.t > LA_T.ign + 2.5;
    lp.frequency.setTargetAtTime(700 + 5200 * u, t, 0.4);
    if (step % 16 === 0) ch.forEach((f, i) => rTone(bus, t, f / 2, f / 2, 3.6, 0.05, 'triangle', i * 0.02));
    const n = arp[step % 8], f = scale[n % 5] * (n >= 5 ? 2 : 1) * (Math.floor(step / 32) % 2 ? 2 : 1); rTone(bus, t, f, f, 0.45, 0.045 + 0.03 * u, 'triangle');
    if (on) { if (step % 2 === 0) { rTone(out, t, 100, 46, 0.24, 0.2 * (0.6 + 0.6 * u), 'sine'); rTone(out, t, 55, 55, 0.4, 0.05, 'sawtooth'); } else rHiss(out, t, 0.06, 7000, 5000, 0.025 + 0.02 * u, 1); if (step % 4 === 2) rHiss(out, t, 0.1, 2200, 1500, 0.07, 1); }
  }, 25);
  return { stop() { clearInterval(iv); } };
}
function radioBeatHit(res) {                                                                               // a space bar press: the beat starts (first press) and this press lands as a hit in the music
  RADIO.beatOn = true; if (!RADIO.cur || RADIO.name !== 'launch' || !sndOk()) return; const C = SND.ctx, t = C.currentTime, out = RADIO.cur.gain, big = res === 'PERFECT';
  rTone(out, t, 120, 40, 0.3, big ? 0.4 : 0.3, 'sine'); rHiss(out, t, 0.14, 3000, 1000, big ? 0.16 : 0.1, 1); [392, 523.3, 659.3].forEach((f, i) => rTone(out, t, f, f, 0.5, big ? 0.07 : 0.045, 'sawtooth', i * 0.012));
}
function stationSpace(out) {
  const C = SND.ctx, lp = C.createBiquadFilter(), lfo = C.createOscillator(), lg = C.createGain(), echo = rEcho(out, out, 0.43, 0.58, 1600); lp.type = 'lowpass'; lp.frequency.value = 1100; lfo.frequency.value = 0.07; lg.gain.value = 600; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(); lp.connect(echo);
  const oscs = [lfo], chords = [[220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [261.6, 329.6, 392, 493.9], [196, 246.9, 293.7, 392]], notes = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5]; let step = 0;
  const iv = setInterval(() => {
    if (!sndOk()) return; const t = C.currentTime;
    if (step % 16 === 0) chords[Math.floor(step / 16) % 4].forEach((f, i) => { rTone(lp, t, f, f * 1.003, 9, 0.016, 'triangle', i * 0.4); rTone(lp, t, f * 0.5, f * 0.5, 9, 0.012, 'sine', i * 0.4); });   // drifting chords, eight seconds each
    if (step % 2 === 0 && Math.random() < 0.8) { const f = notes[Math.floor(Math.random() * notes.length)]; rTone(lp, t, f, f * 1.002, 1.8, 0.011, 'sine'); }   // the wandering arpeggio
    if (step % 28 === 0) rHiss(lp, t, 5, 300, 3200, 0.01, 1.1);                                                                                         // a wash of colour
    step++;
  }, 520);
  return { stop() { clearInterval(iv); setTimeout(() => oscs.forEach(o => { try { o.stop(); } catch (e) { /* stopped */ } }), 4000); } };
}
function stationKIntro(out) {                                                                            // "danger approaching": the Kessler arrives to an alarm that swells, a drone rising out of the dark and a heartbeat that speeds up
  const C = SND.ctx, lp = C.createBiquadFilter(), echo = rEcho(out, out, 0.4, 0.45, 1400), g = C.createGain(), t0 = C.currentTime; lp.type = 'lowpass'; lp.frequency.setValueAtTime(260, t0); lp.frequency.exponentialRampToValueAtTime(1800, t0 + 16); g.gain.setValueAtTime(0.03, t0); g.gain.linearRampToValueAtTime(0.11, t0 + 16); lp.connect(g); g.connect(echo);
  const oscs = []; [[41.2, 0], [43.65, 0], [82.4, 5], [87.3, -5]].forEach(([f, d]) => { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(f * 1.5, t0 + 16); o.detune.value = d; o.connect(lp); o.start(); oscs.push(o); });
  let step = 0, beat = 1100, tmr = null;
  const sched = () => { if (sndOk()) { const t = C.currentTime, u = clamp((t - t0) / 16, 0, 1); rTone(out, t, 66, 36, 0.3, 0.14 + 0.14 * u, 'sine'); rTone(out, t, 62, 34, 0.3, 0.1 + 0.1 * u, 'sine', 0.22);
      if (step % 2 === 0) { const f = 330 + 260 * u; rTone(echo, t, f, f * 1.9, 1.6, 0.03 + 0.03 * u, 'sawtooth'); rTone(echo, t, f * 1.414, f * 2.7, 1.6, 0.02 + 0.03 * u, 'sawtooth'); }                  // a rising two-note alarm a tritone apart
      if (step % 4 === 3) rHiss(out, t, 3, 200, 3600, 0.04 + 0.05 * u, 0.8); }
    step++; beat = Math.max(480, beat - 40); tmr = setTimeout(sched, beat); }; sched();
  return { stop() { clearTimeout(tmr); setTimeout(() => oscs.forEach(o => { try { o.stop(); } catch (e) { /* stopped */ } }), 3000); } };
}
function stationKessler(out) {                                                                            // the fight: a driving, epic dark theme: war drums, a tolling church bell, a choir-like minor progression and a low brass drone
  const C = SND.ctx, lp = C.createBiquadFilter(), lfo = C.createOscillator(), lg = C.createGain(), echo = rEcho(out, out, 0.46, 0.45, 1100), pad = C.createGain(); lp.type = 'lowpass'; lp.frequency.value = 900; lfo.frequency.value = 0.12; lg.gain.value = 400; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(); pad.gain.value = 1; lp.connect(pad); pad.connect(echo);
  const oscs = [lfo], low = C.createGain(), llp = C.createBiquadFilter(); llp.type = 'lowpass'; llp.frequency.value = 260; low.gain.value = 0.07; llp.connect(low); low.connect(echo); [36.71, 38.89, 73.42].forEach(f => { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(llp); o.start(); oscs.push(o); });
  const fm1 = C.createBiquadFilter(), fm2 = C.createBiquadFilter(), fg = C.createGain(); fm1.type = fm2.type = 'bandpass'; fm1.frequency.value = 650; fm2.frequency.value = 1150; fm1.Q.value = fm2.Q.value = 6; fg.gain.value = 1.4; fm1.connect(fg); fm2.connect(fg); fg.connect(echo);                        // formant filters: the chords sound like a choir singing 'ahh'
  const chords = [[146.8, 174.6, 220, 293.7], [116.5, 146.8, 174.6, 233.1], [98, 116.5, 146.8, 196], [110, 138.6, 164.8, 220]]; let step = 0;                       // D minor, B flat, G minor, A
  const iv = setInterval(() => {
    if (!sndOk()) return; const t = C.currentTime, s = step % 16;
    if (s === 0) chords[Math.floor(step / 16) % 4].forEach((f, i) => { [-8, 8].forEach(d => { const o = C.createOscillator(), g = C.createGain(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.04, t + 1.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 6.2); o.connect(g); g.connect(lp); g.connect(fm1); g.connect(fm2); o.start(t); o.stop(t + 6.4); }); });   // a swelling choir-like chord
    if (s % 4 === 0) { rTone(out, t, 70, 34, 0.4, 0.42, 'sine'); rHiss(out, t, 0.12, 500, 120, 0.16, 0.8); }
    if (step % 3 === 1) { const f = [880, 1046.5, 1244.5, 1568, 1760][Math.floor(Math.random() * 5)]; rTone(echo, t, f, f * 0.998, 2.6, 0.012, 'sine'); }                                   // cold stars: high bell-like glints in the echo                                                                 // a war drum on the beat
    if (s % 4 === 2) rTone(out, t, 58, 32, 0.3, 0.16, 'sine');
    if (s % 8 === 6) rHiss(out, t, 0.09, 1800, 600, 0.05, 1.2);                                                                                                              // a snare crack
    if (s === 0 || s === 8) { try { sfxBell(s === 0 ? 0.7 : 0.45); } catch (e) { /* sound is optional */ } }                                                                // the church bell tolls
    if (step % 32 === 12) rHiss(out, t, 3, 200, 4200, 0.04, 0.7);                                                                                                            // a reversed-cymbal riser
    step++;
  }, 430);
  return { stop() { clearInterval(iv); setTimeout(() => oscs.forEach(o => { try { o.stop(); } catch (e) { /* stopped */ } }), 4000); } };
}
function radioSet(name) {                                                                                  // switch station (null = silence): the old one fades out while the new one fades in
  if (!SND.ctx || RADIO.name === name) return; const C = SND.ctx, old = RADIO.cur; RADIO.name = name;
  if (old) { try { old.gain.gain.setTargetAtTime(0, C.currentTime, 0.9); } catch (e) { /* ignore */ } setTimeout(() => { try { old.st.stop(); } catch (e) { /* ignore */ } try { old.gain.disconnect(); } catch (e) { /* ignore */ } }, 4500); }
  RADIO.cur = null; if (!name) return;
  const g = C.createGain(); g.gain.value = 0.0001; g.connect(SND.sfxBus); if (name === 'launch') { g.gain.setValueAtTime(0.0001, C.currentTime); g.gain.linearRampToValueAtTime(RADIO.off ? 0 : 1.2, C.currentTime + 0.4); g.gain.linearRampToValueAtTime(RADIO.off ? 0 : 0.78, C.currentTime + 26); } else g.gain.setTargetAtTime(RADIO.off ? 0 : (name === 'kessler' ? 1.25 : name === 'kintro' ? 0.9 : name === 'launch' ? 0.8 : 0.7), C.currentTime, 1.4);
  let st; try { st = stationFor(name, g); } catch (e) { console.error('radio station failed', name, e); try { st = stationFile(g, [name === 'kessler' || name === 'kintro' ? 'bossmusic' : 'sp_outer']); } catch (e2) { st = { stop() {} }; } }
  RADIO.cur = { gain: g, st, name };
}
function stationFor(name, g) {                                                                              // your choice from the sound lab (a baked track or a synth), else the default
  const key = name === 'space' ? 'space' : name === 'kessler' ? 'boss' : name === 'launch' ? 'launch' : null;
  if (key) { const o = soundOpt(key); if (o.file && SND.buf[o.file]) return stationFile(g, [o.file], false); if (o.synth) return o.synth === 'space' ? stationSpace(g) : o.synth === 'launch' ? stationLaunch(g) : stationKessler(g); }
  if (name === 'kintro') return SND.buf.danger ? stationFile(g, ['danger'], true) : stationKIntro(g);
  return name === 'launch' ? stationLaunch(g) : name === 'space' ? stationSpace(g) : name === 'kessler' ? (SND.buf.bossmusic ? stationFile(g, ['bossmusic']) : stationKessler(g)) : stationKessler(g);
}
function stationFile(out, names, layer) {                                                                  // your own baked tracks
  const list = names.filter(n => SND.buf[n]), srcs = []; let i = 0, t0 = performance.now();
  const startOne = n => { const p = play(n, { gain: 1, loop: layer || list.length === 1, bus: out }); if (p) srcs.push(p); };
  if (layer) list.forEach((n, k) => { const p = play(n, { gain: k ? 0.55 : 1, loop: true, bus: out }); if (p) srcs.push(p); }); else startOne(list[0]);
  const iv = !layer && list.length > 1 ? setInterval(() => { const dur = SND.buf[list[i % list.length]].duration; if (performance.now() - t0 > Math.min(dur - 1.5, 150) * 1000) { srcs.forEach(p => { try { p.src.stop(); } catch (e) { /* ended */ } }); i++; t0 = performance.now(); startOne(list[i % list.length]); } }, 1000) : null;
  return { stop() { if (iv) clearInterval(iv); srcs.forEach(p => { try { p.src.stop(); } catch (e) { /* ended */ } }); } };
}
function radioToggle() { RADIO.off = !RADIO.off; if (RADIO.cur && SND.ctx) RADIO.cur.gain.gain.setTargetAtTime(RADIO.off ? 0 : (RADIO.name === 'kessler' ? 0.9 : RADIO.name === 'launch' ? 0.8 : 0.7), SND.ctx.currentTime, 0.3); }
function radioWant() {                                                                                      // which station the moment calls for
  if (state === 'launch') return LA.t >= LA_T.ign ? 'launch' : null;                                  // the music starts WITH the engines
  if (B && B.state === 'dying') return null;
  if (state === 'play') return B ? (B.state === 'intro' ? 'kintro' : 'kessler') : (SESSION.stage === 'boss' ? 'kintro' : 'space');
  if (state === 'ground') return 'space';
  return null;
}
