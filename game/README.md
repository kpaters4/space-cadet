# Space Cadet World (the game)

A retro cockpit game about orbital debris. You launch from anywhere on Earth, scan 10 real objects, and decide which to shoot (it will stay up) or leave (it will burn up on its own), racing an AI that follows the project's winning model. Then you face the boss.

This branch (`game`) holds the current game, its source, the scripts that connect it to the project's models, and **every earlier or outdated version**, so the history of the game is in one place.

## What is here

| Path | What it is |
|---|---|
| `current/world.html` | the built game: one self-contained page (open it in a browser) |
| `current/world_src/` | its source. `python3 build.py` assembles `world.html` from `head.html`, `baked.js`, the model and pool files, and `js/*.js`. `DESIGN.md` there records every change pass by pass |
| `model/` | `train_game_model.py` (a small stand-in model for the 2009 debris mode) and `make_champion_pool.py` (builds the round pool from the project's real models). See `model/README.md` |
| `archive/v0-cockpit-2026-10-22/` | the first cockpit prototype and Streamlit page |
| `archive/v1-streamlit-game/` | the earlier Streamlit version of the game |
| `archive/backup-2026-11-09/`, `archive/backup-2026-11-17/` | full snapshots of the game source on those dates |
| `archive/final-site-embed-2026-11-23/` | the older copy of the game that the website branch (`final-site`) embedded |

## How the project's models are used in the game

- **Scan card** = the logistic model (the weaker tested model), fitted on the training years only.
- **The AI opponent and the one HINT per round** = the winning model (HistGradientBoosting on the 9 API fields), fitted on the training years only.
- The physics baseline was tried as the scanner and rejected: on the game's pool of 2022 objects it was right only 59% of the time, no better than always guessing "falls".
- The live API (`?api=https://...`) can override the saved scores, but the deployed model was refit on train + validation, so its answers on the game's objects are in-sample. Use the saved scores for any number in the report.
- The test split (2024 onward) is never read by any of this.

## Data and credits

- The repository is public. `current/world_src/pool_game.js` (and so `current/world.html` and the archived copies) contain a small sample of real objects, with their orbit values and outcomes, derived from **Space-Track** data. The team lead decided on 2026-11-30 that a small sample may be published for educational use, with Space-Track credited on the page (done: "The data" card). This has **not been checked against Space-Track's user agreement text and the rest of the team has not yet confirmed**; if the team or Space-Track objects, remove the sample (`pool_game.js`, `world.html`, the archive folders) and rebuild. Raw and processed project data stay out of git.
- Audio: NASA recordings (public domain), CC0 space music, and one CC-BY track (credit required); the credits are in `current/world_src/bake_audio.py` and on the page. The sound source files (`music/`) are not in this branch; `audio_game.js` is the baked package.
- Map data: OpenStreetMap contributors (ODbL), fetched when a place is picked; the credit is on the page.
