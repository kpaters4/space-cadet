"""Bake the game's sound files into audio_game.js (const AUDIO_PKG = {...}), which build.py splices into world.html.

Run:  uv run --with imageio-ffmpeg python bake_audio.py /path/to/audio_src     (any ffmpeg on the PATH also works)

Sources (download once into audio_src; none of the originals are kept in this repo):
  NASA launch audio, public domain (NASA media usage guidelines: NASA-produced audio is not copyrighted)
    https://www.nasa.gov/wp-content/uploads/2015/01/590320main_ringtone_apollo11_countdown.mp3   Apollo 11 countdown   -> pad phase
    https://www.nasa.gov/wp-content/uploads/2015/01/590189main_ringtone_131_launchNats.mp3       STS-131 launch, natural sound (rocket roar) -> ignition, climb
  Space sound effects (lasers, explosions, warp), CC0, made with Bfxr: https://opengameart.org/content/space-sound-effects  (SpaceSFX1.zip)
  Eclipse Legion (orchestral, epic), CC0, by Vitalezzz: https://opengameart.org/content/eclipse-legion  (eclipse_legion.mp3)
  Monster Sound Effects Pack, CC0: https://opengameart.org/content/monster-sound-effects-pack (monster_sfx_pack.zip, unzipped into audio_src/gore/monster)
  Heartbeat sounds by bart, CC0: https://opengameart.org/content/heartbeat-sounds (heartbeat_slow_0.wav, heartbeat_fast_0.wav in audio_src/gore)
  Dark souls type boss theme by ProjectHelmet, CC-BY 4.0 (credit required): https://opengameart.org/content/dark-souls-type-boss-theme  (boss_theme.mp3, from the "helmet-quest-of-the-elf_s-scrolls-06-boss-theme..." file)
Layout expected in audio_src: the five files above as downloaded, and spacesfx/SpaceSFX1/*.ogg (the unzipped SpaceSFX1.zip).
All of them are re-encoded to small mono/stereo MP3s (every browser plays MP3; Safari does not play Ogg).
"""
import base64, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, "..", "audio_src")
try:
    import imageio_ffmpeg
    FF = imageio_ffmpeg.get_ffmpeg_exe()
except Exception:  # noqa: BLE001
    FF = "ffmpeg"

SFX = os.path.join(SRC, "spacesfx", "SpaceSFX1")
GORE = os.path.join(SRC, "gore")
# name: (source file, ffmpeg input/filter options, bitrate, channels, sample rate)
JOBS = {
    "countdown": (os.path.join(SRC, "590320main_ringtone_apollo11_countdown.mp3"), [], "56k", 1, 32000),
    "roar":      (os.path.join(SRC, "590189main_ringtone_131_launchNats.mp3"), ["-filter_complex", "[0:a][0:a]acrossfade=d=1.5[o]", "-map", "[o]"], "56k", 1, 32000),   # 19 s joined to itself: a 36 s roar
    "music":     (os.path.join(SRC, "eclipse_legion.mp3"), [], "64k", 2, 32000),
    "bossmusic": (os.path.join(SRC, "boss_theme.mp3"), [], "48k", 2, 32000),          # the boss fight: "Dark souls type boss theme" by ProjectHelmet (CC-BY 4.0)
    "laser1":    (os.path.join(SFX, "laser1.ogg"), [], "64k", 1, 32000),
    "laser3":    (os.path.join(SFX, "laser3.ogg"), [], "64k", 1, 32000),
    "laser5":    (os.path.join(SFX, "laser5.ogg"), [], "64k", 1, 32000),
    "laser6":    (os.path.join(SFX, "laser6.ogg"), [], "64k", 1, 32000),
    "boom1":     (os.path.join(SFX, "explosion1.ogg"), [], "64k", 1, 32000),
    "boom2":     (os.path.join(SFX, "explosion2.ogg"), [], "64k", 1, 32000),
    "boom3":     (os.path.join(SFX, "explosion3.ogg"), [], "64k", 1, 32000),
    "boom4":     (os.path.join(SFX, "explosion4.ogg"), [], "64k", 1, 32000),
    "boom5":     (os.path.join(SFX, "explosion5.ogg"), [], "64k", 1, 32000),
    "boom6":     (os.path.join(SFX, "explosion6.ogg"), [], "64k", 1, 32000),
    "warp":      (os.path.join(SFX, "warpout.ogg"), [], "64k", 1, 32000),
    "blip":      (os.path.join(SFX, "message1.ogg"), [], "64k", 1, 32000),
    # the Kessler's heart: creature cries and a heartbeat (Monster Sound Effects Pack, CC0; Heartbeat sounds by bart, CC0)
    "hurt1":     (os.path.join(GORE, "monster", "monster_sfx_pack", "monster-2.wav"), [], "64k", 1, 32000),
    "hurt2":     (os.path.join(GORE, "monster", "monster_sfx_pack", "monster-3.wav"), [], "64k", 1, 32000),
    "hurt3":     (os.path.join(GORE, "monster", "monster_sfx_pack", "monster-7.wav"), [], "64k", 1, 32000),
    "hurt4":     (os.path.join(GORE, "monster", "monster_sfx_pack", "monster-9.wav"), [], "64k", 1, 32000),
    "moan1":     (os.path.join(GORE, "monster", "monster_sfx_pack", "monster-6.wav"), [], "64k", 1, 32000),
    "moan2":     (os.path.join(GORE, "monster", "monster_sfx_pack", "monster-8.wav"), [], "64k", 1, 32000),
    "heartslow": (os.path.join(GORE, "heartbeat_slow_0.wav"), [], "64k", 1, 32000),
    "heartfast": (os.path.join(GORE, "heartbeat_fast_0.wav"), [], "64k", 1, 32000),
}
# optional tracks of your own: drop files named main1, main2 (the playlist after the opening music) and kessler1, kessler2 (the Kessler's background) into world_src/music/ (mp3, wav, m4a or ogg) and re-run this script
MUSIC = os.path.join(HERE, "music")
if os.path.isdir(MUSIC):                                                                  # every file in world_src/music becomes a track named after the file (main1, main2, kessler1, kessler2, danger, sp_*, bs_* ...)
    for _f in sorted(os.listdir(MUSIC)):
        _n, _e = os.path.splitext(_f)
        if _e.lower() in (".mp3", ".wav", ".m4a", ".ogg", ".flac"):
            JOBS[_n] = (os.path.join(MUSIC, _f), [], "80k", 2, 32000)
CREDITS = ["Space music (all CC0 on opengameart.org): Space Synth Wave; Outer Space Loop by AGamerAaron; Space Echo; Lodestar by DocHHH; Space Music by Neyuriki; Arrival.", "Launch audio: NASA (public domain). Apollo 11 countdown; STS-131 launch.",
           "Effects: Bfxr space sound effects, CC0 (opengameart.org/content/space-sound-effects).",
           "Music: Eclipse Legion by Vitalezzz, CC0 (opengameart.org/content/eclipse-legion).",
           "Boss sounds: Monster Sound Effects Pack and Heartbeat sounds by bart, CC0 (opengameart.org).",
           "Boss music: Dark souls type boss theme by ProjectHelmet, CC-BY 4.0 (opengameart.org/content/dark-souls-type-boss-theme)."]


def encode(src, opts, br, ch, sr):
    with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as t:
        out = t.name
    try:
        cmd = [FF, "-y", "-loglevel", "error", "-i", src] + opts + ["-ac", str(ch), "-ar", str(sr), "-b:a", br, out]
        subprocess.run(cmd, check=True)
        return open(out, "rb").read()
    finally:
        os.unlink(out)


def main():
    files, total = {}, 0
    for name, (src, opts, br, ch, sr) in JOBS.items():
        if not os.path.exists(src):
            raise SystemExit(f"missing source: {src}")
        b = encode(src, opts, br, ch, sr)
        total += len(b)
        files[name] = base64.b64encode(b).decode()
        print(f"{name:10s} {len(b) // 1024:5d} KB")
    import json
    js = "const AUDIO_PKG = " + json.dumps({"credits": CREDITS, "mp3": files}, separators=(",", ":")) + ";\n"
    open(os.path.join(HERE, "audio_game.js"), "w", encoding="utf-8").write(js)
    print("audio_game.js", len(js) // 1024, "KB (", total // 1024, "KB of mp3 )")


if __name__ == "__main__":
    main()
