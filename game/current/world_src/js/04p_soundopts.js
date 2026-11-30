// ============================================================ the sound lab: for each sequence of the game there are several sounds to choose from. Open "SOUND LAB" under the game, press play on each option to hear it, and pick one: the choice
// is kept in this browser and the game uses it. Music: SPACE (peaceful, while you are in orbit), LAUNCH, BOSS FIGHT. Fight sounds: what the Kessler's SHOOT, PARRY and DODGE attacks sound like.
const SOUNDOPTS = {
  space:  { label: 'SPACE: music while you fly in orbit', def: 'outer', opts: [
    { id: 'outer', name: 'Outer Space Loop (calm drifting ambient)', file: 'sp_outer' }, { id: 'echo', name: 'Space Echo (soft, spacious)', file: 'sp_echo' }, { id: 'lode', name: 'Lodestar (gentle, classic space)', file: 'sp_lode' },
    { id: 'neyu', name: 'Space Music (light and airy)', file: 'sp_neyu' }, { id: 'wave', name: 'Space Synth Wave (upbeat)', file: 'main1' }, { id: 'synth', name: 'Synth: slow drifting chords', synth: 'space' }] },
  boss:   { label: 'BOSS FIGHT: music while you fight the Kessler', def: 'souls', opts: [
    { id: 'souls', name: 'Dark boss theme (heavy, dark)', file: 'bossmusic' }, { id: 'legion', name: 'Eclipse Legion (orchestral, epic)', file: 'music' }, { id: 'arrival', name: 'Arrival (cinematic, ominous)', file: 'bs_arrival' },
    { id: 'synth', name: 'Synth: war drums, bell and choir', synth: 'kessler' }] },
  launch: { label: 'LAUNCH: music that starts with the engines', def: 'synth', opts: [
    { id: 'synth', name: 'Synth: bright, excited, beat on your first press', synth: 'launch' }, { id: 'legion', name: 'Eclipse Legion (orchestral, epic)', file: 'music' }, { id: 'wave', name: 'Space Synth Wave (upbeat)', file: 'main1' }] },
  shoot:  { label: 'SHOOT turn: the sound of the big lumps being thrown', def: '0', opts: [{ id: '0', name: 'A: heavy thud and grunt' }, { id: '1', name: 'B: cannon and clank' }, { id: '2', name: 'C: warp whoosh then boom' }] },
  parry:  { label: 'PARRY turn: the sound of the spiked stars being thrown', def: '0', opts: [{ id: '0', name: 'A: metal shing' }, { id: '1', name: 'B: crystal chime' }, { id: '2', name: 'C: whistling dart' }] },
  dodge:  { label: 'DODGE turn: the sound of the boulder coming', def: '0', opts: [{ id: '0', name: 'A: rising roar' }, { id: '1', name: 'B: siren warning and rumble' }, { id: '2', name: 'C: gravity pulse' }] },
};
const SOUNDSEL = (() => { const o = {}; for (const k in SOUNDOPTS) o[k] = SOUNDOPTS[k].def; try { Object.assign(o, JSON.parse(localStorage.getItem('spacecadet.sound.v1') || '{}')); } catch (e) { /* storage unavailable */ } return o; })();
const soundOpt = k => SOUNDOPTS[k].opts.find(o => o.id === SOUNDSEL[k]) || SOUNDOPTS[k].opts[0];
function soundPick(k, id) { SOUNDSEL[k] = id; try { localStorage.setItem('spacecadet.sound.v1', JSON.stringify(SOUNDSEL)); } catch (e) { /* ignore */ } if (RADIO && RADIO.name) { const n = RADIO.name; RADIO.name = null; radioSet(n); } }
// ---- the fight sounds, three versions each
const ATTACK_SND = {
  shoot: [
    () => { const t = SND.ctx.currentTime; sndTone(t, 95, 38, 0.6, 0.34, 'sine'); sndHiss(t, 0.5, 700, 150, 0.2, 0.7); play('moan1', { gain: 0.4, rate: 0.4 }); },
    () => { const t = SND.ctx.currentTime; sndTone(t, 140, 35, 0.55, 0.38, 'sine'); sndHiss(t, 0.25, 2400, 300, 0.18, 0.8); sndTone(t, 420, 300, 0.12, 0.08, 'square'); sndTone(t + 0.05, 260, 180, 0.18, 0.06, 'square'); },
    () => { const t = SND.ctx.currentTime; sndHiss(t, 0.45, 300, 2600, 0.16, 0.9); sndTone(t, 200, 700, 0.4, 0.05, 'sawtooth'); sndTone(t + 0.4, 80, 28, 0.7, 0.4, 'sine'); }],
  parry: [
    () => { const t = SND.ctx.currentTime; sndHiss(t, 0.28, 1800, 7000, 0.12, 1.4); sndTone(t, 2200, 900, 0.22, 0.04, 'sawtooth'); sndTone(t, 3300, 1400, 0.18, 0.025, 'square'); },
    () => { const t = SND.ctx.currentTime; [1568, 2093, 2637].forEach((f, i) => sndTone(t, f, f * 0.997, 0.8, 0.035, 'sine', i * 0.05)); sndHiss(t, 0.5, 3000, 8000, 0.04, 2); },
    () => { const t = SND.ctx.currentTime; sndTone(t, 2600, 900, 0.32, 0.06, 'sine'); sndTone(t, 2620, 910, 0.32, 0.03, 'triangle'); sndHiss(t, 0.05, 6000, 3000, 0.08, 1); }],
  dodge: [
    () => { const t = SND.ctx.currentTime; sndTone(t, 55, 160, 1.4, 0.28, 'sawtooth'); sndHiss(t, 1.4, 150, 1400, 0.16, 0.8); sndTone(t, 40, 30, 1.4, 0.3, 'sine'); },
    () => { const t = SND.ctx.currentTime; for (let i = 0; i < 4; i++) { sndTone(t, 640, 640, 0.22, 0.07, 'square', i * 0.4); sndTone(t, 480, 480, 0.22, 0.07, 'square', i * 0.4 + 0.2); } sndTone(t, 45, 35, 1.8, 0.22, 'sine'); },
    () => { const t = SND.ctx.currentTime; sndTone(t, 38, 90, 1.6, 0.34, 'sine'); sndHiss(t, 1.6, 100, 900, 0.14, 0.7); sndTone(t + 1.5, 70, 30, 0.6, 0.3, 'sine'); }],
};
// ---- the lab on the page
let _prev = null;
function soundPreview(k, o) {
  sndStart(); const go = () => {
    if (_prev) { try { _prev.stop(); } catch (e) { /* ignore */ } _prev = null; }
    if (k === 'shoot' || k === 'parry' || k === 'dodge') { ATTACK_SND[k][+o.id](); return; }
    if (o.file) { const p = play(o.file, { gain: 0.9, dur: 14, bus: SND.sfxBus }); _prev = p ? { stop() { try { p.src.stop(); } catch (e) { /* ended */ } } } : null; }
    else if (o.synth) { const C = SND.ctx, g = C.createGain(); g.gain.value = 0.8; g.connect(SND.sfxBus); const st = o.synth === 'space' ? stationSpace(g) : o.synth === 'launch' ? stationLaunch(g) : stationKessler(g); _prev = { stop() { st.stop(); g.gain.setTargetAtTime(0, C.currentTime, 0.2); } }; setTimeout(() => { if (_prev) { _prev.stop(); _prev = null; } }, 14000); }
  };
  if (SND.ready || !SND.ctx) go(); else setTimeout(go, 900);
}
function buildSoundLab() {
  const host = document.getElementById('soundlab'); if (!host) return; host.innerHTML = '';
  for (const k in SOUNDOPTS) {
    const d = SOUNDOPTS[k], card = document.createElement('section'); card.className = 'card'; const h = document.createElement('h2'); h.textContent = d.label; card.appendChild(h);
    d.opts.forEach(o => { const row = document.createElement('div'); row.className = 'sopt' + (SOUNDSEL[k] === o.id ? ' on' : '');
      const play_ = document.createElement('button'); play_.type = 'button'; play_.textContent = 'PLAY'; play_.onclick = () => soundPreview(k, o);
      const use = document.createElement('button'); use.type = 'button'; use.textContent = SOUNDSEL[k] === o.id ? 'IN USE' : 'USE'; use.onclick = () => { soundPick(k, o.id); buildSoundLab(); };
      const nm = document.createElement('span'); nm.textContent = o.name; row.append(play_, use, nm); card.appendChild(row); });
    host.appendChild(card);
  }
}
buildSoundLab();
