# Game model scripts

## make_champion_pool.py  (the one that matters)

Builds `world_src/pool_game.js`: the real objects the game's rounds are drawn from, with scores from the project's own models.

- Uses the project's code (`src/features/training_data.py`, `src/Models/fit_serving_pipeline.py`, `src/features/baselines.py`) on the junk-only panel, **train and validation rows only**; test rows are dropped as the panel is read.
- Fits `hist_gb` (the winner) and `logistic` on the **train split only**, scores the 2022 validation objects, and stores per object: the real outcome, the champion's chance, the logistic chance, the physics rule's days to burn-up, and the API fields (inclination, bstar, F10.7, Ap, perigee 30 days earlier).
- Run: `uv run --project <worktree of main> --python 3.11 python make_champion_pool.py --repo <worktree of main> --panel panel.csv --gp gp_history.csv --sw SW-All.csv [--out path]`. It needs the Space-Track-derived files, which are not in git.

Results of the last run (valid split, train-only fits):

| model | PR-AUC (all 2022 valid rows) | right on the 425 pooled objects (at 50%) |
|---|---|---|
| hist_gb (champion) | 0.9555 | 89.6% |
| logistic | 0.8365 | 65.4% |
| physics rule (days to 120 km at the 30-day rate) | n/a (hard 0/1 call) | 59.3% |

Used as a scanner, logistic calls about two objects in three (stays if its score is 10% or lower, falls at 50% or higher) and is right on about 83% of those. About 61% of pooled objects fell, so always guessing "falls" is already right 61% of the time.

### Caveats

- Only 1,933 of the panel's 4,322 objects are in the local `gp_history.csv`, so about 88% of pooled snapshots have no orbit reading from 30 days earlier. Champion and logistic scores use the frame exactly as the team's pipeline sees it (missing values imputed by the pipeline); the sinking rate shown in the game is the panel's own recorded rate. A fuller `gp_history.csv` would give a better pool.
- The panel (sha256 starting 94109f7d) predates the `sw_asof_date` column that the D4 code expects; the script sets it to the day before the snapshot (PLAN Decision 8).
- Rounds are built to include cases the champion is unsure about, so in a round the AI is typically right on 6 to 8 of 10 although it is right on 89.6% overall. The "hard" pool is small (32 objects, only 4 that stay).

## train_game_model.py

Trains a small gradient-boosted stand-in model, exported to `model_game.js`, used only by the original 2009 debris mode (the study rounds do not use it). Not a project result; do not cite its numbers.
