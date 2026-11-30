# PLAN.md — space-cadet (Orbital Janitor)

Decisions with their reasoning, then the build plan from today to the final demo.
Each task has a prompt you can paste into Claude Code and a "done when" check.

**Schedule:** D1 Wed Oct 21 · Go/No Go Mon Oct 26 (revisions Oct 28) · D2 Mon Nov 2 ·
D3 Mon Nov 16 · D4 Mon Nov 23 · D5 Mon Nov 30 · D6 report Wed Dec 2 · demo Dec 4–10.

---

## Decisions

### Open (proposed 2026-11-30 — need a team decision; none of these is agreed yet)

| # | Question | Proposal | Owner / decide by |
|---|---|---|---|
| 18 | Which models drive the game? | Scan card = `logistic` (the weaker tested model); the AI opponent and the one hint per round = `hist_gb` (the D3/D4 winner). Both fitted on the **train split only**, so neither has seen the game's objects (the saved D4 artifact is refit on train + valid and must not be used for game numbers). | Modeler, Mon Dec 1 |
| 19 | Physics baseline as the in-game scanner? | No. On the game's pool of 425 real 2022 objects it was right 59% of the time; 61% of them fell, so always guessing "falls" is as good. Report it as a finding (it under-calls falls because decay speeds up), do not use it as a hint. | Modeler, Mon Dec 1 |
| 20 | Game architecture | The game stays a standalone page (`game/current/world.html`, branch `game`) and the website's Play page embeds it (iframe), instead of the in-site 3D game described in Phase 7. The site copy must be refreshed from the `game` branch before D5. | Frontend, today |
| 21 | Publishing the game's data sample | **Decided 2026-11-30 (Abrar, team lead): publish the small sample (152 real objects) for educational use, with Space-Track credited on the page.** Not yet checked against Space-Track's user agreement text; teammates have not confirmed. If anyone objects, remove the sample and rebuild. Background: the repo is public and the game embeds a small sample of real objects (orbit values and outcomes, 152 objects) derived from Space-Track data, which has no-redistribution terms (the reason `data/raw` and `data/processed` are gitignored). Decide before the `game` branch or the site is pushed: publish as is, publish without the sample (the game would need another source of rounds), or keep it out of the public repo. | Whole team, today |
| 22 | Evidence for "human vs model" | Each game round writes an anonymous record (the player's calls, the AI's calls, what really happened, hints used, time); report counts, and say plainly that rounds are built to include cases the winner finds hard, so the AI is right on fewer of 10 in a round (6 to 8 typical) than its 89.6% on the pool. Not built yet. | Frontend + modeler, Wed Dec 2 |

### Made (2026-11-17)

| # | Decision | Reason |
|---|---|---|
| 13 | Object-to-split rule kept as is: first byte of SHA-256(`"20261021:<id>"`) % 100, cut at 70 and 85 (PR #13). Real shares are **76.6% train / 11.7% valid / 11.7% test**, not 70/15/15, because a byte runs 0–255 (modulo bias). | Every notebook and the Phase 4 results were computed on it, so changing it would redraw every split and rerun everything. The cost is fewer validation and test objects (612 and 508 on the full panel), so intervals are wider. `tests/test_splits.py` pins the shares, so changing the rule later is a deliberate decision. `main`'s old rule (pandas hash, 60/20/20) put about 26% of shared objects in different splits. Decided 2026-11-17. |
| 14 | Prediction-only decay records: the D3 panel stays as built. Its builder drops 156 of 44,029 junk objects (0.35%, about 153 still in orbit) whose only decay record is a *Prediction* message. `build_dataset.py` on `main` keeps them as still in orbit (Decision 7). Both stay, and the report says the two differ by those objects. | Every result was computed on the D3 panel. The difference is tiny, but it removes some long-lived survivors, so the report should say so. |
| 15 | Test split: stays as is, and is reported as a development holdout, not an untouched final test. Validation and cross-validation are the primary evidence. | An earlier notebook version already scored it and analysed its errors. Redrawing it would change the split (Decision 13). |
| 16 | Sun question: the panel is not changed. The time-ordered cross-validation inside training (PR #7) is the primary Sun test, reported as "no clear effect yet", with its limits stated. | Validation (2022) sits in one solar-activity tercile, so it cannot separate "the Sun does not help" from "this split never tested it". Starting snapshots earlier (for example 2010) would help but means a rerun. |
| 17 | Builders: Jonathan's Backblaze builder (`build_plan_dataset.py`, `b2_storage.py`) stays its own script and is committed after a rebase onto `main`. `build_dataset.py` stays the PLAN reference builder. | The D3 panel came from the Backblaze builder, and the full `gp_history` does not fit on most laptops, so the separate path is needed. Requested before it merges: fix the local-mode crash and remove the hard-coded personal path. |
| 1 | Primary target: `reenters_within_horizon` (will it reenter within 365 days?). `log1p_days_remaining` stays in the panel as a secondary target but is not a headline result. | Every snapshot with a year of follow-up gets a label and objects that did not fall are included. It matches the game's shoot-or-skip decision, and the game needs no timer. A days-left label exists only for objects that have already fallen, so its test set fills with short-lived objects (old panel: 76% of test rows censored vs 29% of training rows). Decided 2026-11-17. |

### Made (2026-10-21, on review of the original pipeline)

| # | Decision | Reason |
|---|---|---|
| 2 | Orbit features from `gp_history`, element sets with `EPOCH < obs_date` only | satcat's orbit columns are the last values on file, so they leak the answer for decayed objects. The game also needs altitude at the snapshot. |
| 3 | Calendar snapshots (1st of each month), 2015 → as-of minus 365 days | The old epochs were spread between launch and reentry, so sampling used the answer, and age at an epoch carried information about total lifetime. Every snapshot now has a full year of follow-up. |
| 4 | Keep a snapshot only if perigee at that date ≤ 600 km and its element set ≤ 30 days old | The old filter used final perigee, which every decayed object passes by definition. |
| 5 | Junk types only (`DEBRIS`, `ROCKET BODY`, `TBA`, `UNKNOWN`) | Active satellites hold altitude with thrusters, so their reentry is an operator decision, not physics. Trade-off: dead payloads are excluded too. |
| 6 | Splits: train 2015–2020, valid 2022, test 2024 → end, object-disjoint by seeded draw | Gap years stop training labels from resolving inside later periods. 38% of objects used to appear in two splits. Random assignment keeps the test set representative; "earliest split" would fill it with new debris. |
| 7 | Decay table: keep `MSG_TYPE` = Historical only, and dates ≤ as-of | A prediction message could mark an object as decayed on a date that never happened. Confirm real values from the first pull's printed counts. |
| 8 | Space weather from `obs_date - 1`, observed rows only, gaps filled forward | Same-day values may not be complete at prediction time; two-sided interpolation borrowed future values; predicted rows are not observations. |
| 9 | Forward solar features off (`INCLUDE_FORWARD_SW = False`) | They need a forecast at prediction time. The game's solar knob covers the idea. |
| 10 | No survival models | scikit-learn does not support them natively and the course requires a scikit-learn Pipeline. The 365-day label gets most of the benefit. |
| 12 | Neural network candidate (MLP) downgraded from required to optional | Course requirement changed: at least two candidate models vs. baseline is sufficient; a neural net is no longer mandated. Logistic regression + gradient boosting now satisfy D3 on their own. |
| 11 | `uv` + `pyproject.toml` + `uv.lock`; `requirements.txt` removed | Course requirement; one source of truth for dependencies. |

---

## Where we are (2026-11-30)

**On `main`:** the junk-only snapshot build (PR #8, Decisions 3–6 and 8); the D3 evaluation and its results (PR #7, merged Nov 23: `src/Models/evaluate.py`, `docs/results/`); `compare_panels.py` (#12) and the split-rule note (#13); the readable-tables notebooks (#10, #11); and **D4** (PR #16, merged Nov 23): `OrbitFeatureBuilder`, the serving pipeline, the FastAPI app (`/health`, `/pipeline-info`, `/predict`), the Modal app and the local-vs-deployed check.

**Open or not yet on `main`:**

| What | State |
|---|---|
| #14 (this plan and README update) | Mergeable; waiting on a review (`main` requires one). |
| #15 Backblaze panel builder (Jonathan) | Now conflicts with `main` (it moved); needs a rebase or a conflict fix. |
| `final-site` (Hayden): the Next.js site, API client, predict panel, results section and a game embed | No PR. Conflicts with `main` in `.gitignore`, `src/features/transformers.py`, `tests/test_api.py` and `uv.lock`. Its embedded copy of the game is from Nov 23 and lacks everything since (launch, live triage, the project's models, boss). |
| `game` (Abrar): the current game, its source, the model scripts and every earlier version | Prepared locally, **not pushed**: see Decision 21. |

**What the D3/D4 numbers say (validation 2022, models fitted on train only; 95% object-bootstrap intervals are in the results files):**

| Model | PR-AUC |
|---|---|
| `hist_gb` (HistGradientBoosting), D3, 20 clues | 0.956 [0.942, 0.967] |
| `hist_gb`, D4 serving fit, 9 API fields | 0.961 [0.947, 0.972] |
| `hist_gb`, D4 reference on all 20 columns | 0.947 [0.926, 0.964] |
| `logistic`, D3 / D4 | 0.900 / 0.876 |
| `physics_decay` baseline, D3 / D4 | 0.521 / 0.431 |
| `base_rate` | 0.299 / 0.308 |

D4 picked the serving candidate by best validation PR-AUC (a rule fixed in advance): `hist_gb`, refit on train + valid for the saved artifact. For days-left, `hist_gb` also won (typical error about 377 days versus about 1,119 for always guessing the average).

**Known gaps — read before trusting a number:**
1. **The D3 panel is not reproducible from `main` yet.** The panel the notebooks and the Phase 4 results ran on came from a Backblaze-based builder that is not on `main` (PR #15 is that builder). Checked on a local-data run: swapping that builder's split rule into `main`'s build reproduces it (all 3,288 rows, labels and splits equal). The one remaining difference: it drops 156 of 44,029 junk objects (0.35%) whose only decay record is a *Prediction* message, treating them as decayed. Decision 7 says predictions must not mark an object decayed, so `main` keeps them.
2. **The test split has already been scored** by an earlier notebook version (Decision 15). Report it as a development holdout, not an untouched final test. The scripts for the game and the D4 comparison never read it.
3. **The Sun question is not settled.** Validation (2022) sits in one solar-activity tercile. On validation the Sun adds almost nothing for yes/no (PR-AUC 0.956 to 0.958) and makes `hist_gb` worse for days-left; in the time-ordered cross-validation inside training it helped `hist_gb` and not `logistic`. Read that as "no clear effect yet", not "the Sun does not matter".
4. **Solar-period shift.** The share of rows that reentered within a year is 5.2% in train (2015–2020), 29.9% in valid (2022) and 20.9% in test (2024+). Raw probabilities from a model fitted on train therefore run low on later years, so use ranking metrics and recalibration, and say so (this is one of the bias risks Phase 8 asks for).
5. **The local `gp_history.csv` covers only 1,933 of the panel's 4,322 objects**, so about 88% of 2022 snapshots have no orbit reading from 30 days earlier. Models treat that the way the team's pipeline does (imputation, as in its own validation); a fuller file would be better.
6. **Game numbers are not evaluation numbers.** The game's rounds draw real 2022 validation objects and are built to include cases the winner is unsure about. The live API serves the artifact refit on train + valid, so its answers on those objects are in-sample. Use the saved train-only scores, and the validation results above, for anything in the report.
7. **Folder name.** Code and notebooks live in `src/Models/` (capital M). Keep it: macOS and Windows treat `Models` and `models` as one folder, so do not add a lowercase `src/models/`.

---

## Phase 1 — D1 proposal (due today, Wed Oct 21)

Tasks
- [ ] Decide the target (Decision 1).
- [ ] Each member has a Space-Track account.
- [ ] Run the real satcat + decay pull and record the printed report numbers.
- [ ] Write the six D1 sections. Use the README limitations and Decisions table for
      the risks section.

Prompt
> Read CLAUDE.md and PLAN.md. Run `uv run python src/fetch_spacetrack.py`, then
> load satcat.csv and decay.csv with the loaders in build_dataset.py and print:
> total objects, decayed objects since 2015 by object type, the decay `msg_type`
> counts, the junk-type objects that are candidates for the gp_history pull, and
> the column names of each file. Do not run the gp_history pull yet.

Done when: D1 has real counts, field names, links, gaps, and the usage-terms note.
D1 risks: gp_history volume and rate limits; bias from tracking improving over time
and from observing only tracked objects; misleading "Sun helps" claims across solar periods.

---

## Phase 2 — Real data (Oct 21 → Oct 28)

Tasks
- [ ] Confirm `DECAY_ACTUAL_MSG_TYPES` against the real `msg_type` counts.
- [ ] Download `SW-All.csv` from CelesTrak into `data/raw/`.
- [ ] Check whether Space-Track offers bulk history files; if so, prefer them.
- [ ] Run `fetch_spacetrack.py --gp` (resumable; at the polite rate, 6,000 objects
      ≈ 120 batches ≈ 0.5 h, longer if batches are big). Start with
      `GP_MAX_OBJECTS = 500` to test.
- [ ] Build the real panel and read the report: rows per split, positive rate per
      split, rows dropped at each step.

Prompt
> Set GP_MAX_OBJECTS to 500 in config.py, run the gp_history pull, then build the
> panel. Report: element sets per object, median gap between element sets, the share
> of snapshots dropped by the perigee and staleness filters, and rows/objects/
> positive rate per split. Flag anything that looks wrong; do not change the split
> design or filters without asking.

Done when: `uv run pytest` passes and the real report looks sane. Then raise
`GP_MAX_OBJECTS` and rerun.

---

## Phase 3 — D2: data note, EDA, dashboard (due Mon Nov 2)

Tasks
- [ ] Data dictionary: `src/SCHEMA.md` (already close) linked from the note.
- [ ] 3–5 interpreted plots, for example: label rate vs perigee at snapshot;
      descent rate vs F10.7 81-day mean; rows and objects per split and solar period;
      element-set staleness; positive rate by object type with counts.
- [ ] Data-quality and sampling concerns (README limitations 1–6).
- [ ] Load `panel.csv` (or a derived, publishable version) to Supabase.
- [ ] Streamlit dashboard in `dashboard/` reading from Supabase, deployed on Modal.
- [ ] Test split reserved: no plot uses test rows except counts.

Prompt
> Create `src/load_supabase.py` that uploads panel.csv (train and valid rows plus
> test counts only) and space_weather_daily.csv to Supabase using SUPABASE_URL and
> SUPABASE_KEY from .env. Then build `dashboard/app.py` in Streamlit with the D2
> plots and one-sentence interpretations, reading from Supabase. Deploy on Modal
> following HW conventions with the key in Modal secrets.

---

## Phase 4 — D3: model evaluation (due Mon Nov 16)

Baselines (same validation split, same metrics as the models)
1. Base rate: predict the training positive rate (or training median days).
2. Physics-flavoured extrapolation: days until perigee reaches ~120 km at the
   current 30-day descent rate; for the 365-day label, predict 1 if that is ≤ 365.

Candidates (each inside a scikit-learn Pipeline) — at least two required, no
neural network mandated anymore
- Logistic regression (or Ridge for days) on scaled features.
- HistGradientBoosting.
- (Optional stretch, not required) MLP, with StandardScaler, if time allows.

Ablation: each candidate on `baseline_no_sun` vs `with_sun_trailing`.

Metrics: for the 365-day label, PR-AUC (positives are rare), Brier score, and recall
at a fixed false-alarm rate; for days, MAE on log1p days. Bootstrap by object for
intervals.

Error analysis: by perigee band, object type, size, and solar-activity tercile,
always with counts.

Prompt
> Implement Phase 4 in `src/Models/evaluate.py`. Train on train, score on valid only,
> for both baselines and all candidates, with and without space weather. Write a
> results table and error-by-group tables (with counts) to `docs/results/`. Fixed
> seeds. Do not read test rows.

---

## Phase 5 — D4: pipeline + API (due Mon Nov 23)

- Custom transformer `OrbitFeatureBuilder` in `src/features/transformers.py`:
  input = the raw fields the API receives; computes descent rates, eccentricity, a
  drag × solar interaction, and an altitude band. Learned state in `fit`: training
  medians for imputation and per-feature training ranges; `transform` adds an
  `out_of_training_range` flag, which the game uses to warn in extreme what-if settings.
- API input (Pydantic, with ranges and enums): perigee and apogee now and 30 days
  ago, BSTAR, inclination, object type, size class, F10.7 81-day mean, Ap 30-day mean.
- Output: probability (and/or days), baseline prediction, out-of-range flag.

**Status (2026-11-30): built and merged in PR #16.** Contents: `src/features/transformers.py` (`OrbitFeatureBuilder`), `src/Models/fit_serving_pipeline.py` (candidates compared on valid only, rule fixed in advance, winner refit on train + valid), `api/main.py` (`/health`, `/pipeline-info`, `/predict`), `modal_app.py`, `scripts/compare_local_deployed.py` with 10 fixed inputs, `docs/results/d4/serving_model_comparison.csv`, and tests. Not checked in this update: the live Modal URL, and the local-vs-deployed comparison output.

Prompt
> Implement Phase 5. Fit the selected pipeline on train+valid, save with joblib plus
> HW4-style metadata, build `api/main.py` with /health, /pipeline-info, /predict
> (422 on invalid input, 503 when the artifact is missing, testable locally with an
> env var). Deploy to Modal and add a script comparing local and deployed outputs on
> 10 fixed inputs.

---

## Phase 6 — Simulator for the game (parallel, after Phase 2)

- `sim/decay_sim.py`: drag-driven perigee/apogee decay with atmosphere density from
  `pymsis` driven by F10.7 and Ap; calibrate one scale factor on training objects.
- Generates game missions and what-if scenarios (solar activity, object mix).
- Never used for model selection or final testing; simulated results always labelled.
- Report where simulator and model disagree at extreme settings.

**Status (2026-11-30): not started on `main`** (no `sim/` folder). The game does not use a simulator: the outcome of each game object is its real 2022 outcome, and when an object burns up in a round is scripted (45 to 115 seconds in), not simulated. If the report mentions what-if settings, label them as game settings, not simulation.

---

## Phase 7 — D5: game + tests (due Mon Nov 30)

- Design kit first (fonts, colours, buttons, spacing as shadcn tokens in one file);
  same kit for site, slides, and video. Playwright snapshots of reference sites.
- Pages: Play, Leaderboard, Insights (D3 charts with takeaway titles), Method & limits.
- Game: ~5-minute runs, 5 missions × 3–5 shots, fast-forward + debrief; knobs for
  solar activity, object mix, ammo; Auto-gunner calls `/predict`.
- Live API via `NEXT_PUBLIC_API_URL`; skeleton loading (Modal cold starts); friendly
  422/503 messages; reduced-motion support; lazy-loaded 3D.
- Leaderboard: anonymous handles, no personal data; Supabase row-level security
  (insert-only) or writes through the API.
- Postman: health, pipeline-info, valid predict, invalid predict (422) against the
  deployed URL, with assertions and screenshots.

**Status (2026-11-30)** (what exists; see Decisions 20-22 for what is proposed):
- [x] Site skeleton on `final-site` (Hayden): predict panel, results section, API client, game embed. Not on `main`; not yet checked against the deployed API.
- [x] Game (`game` branch, `game/current/world.html`): launch from anywhere on Earth, live triage of 10 real objects (scan, shoot or leave, one hint per round), an AI opponent, combo, 1 to 3 stars and coins, and a boss fight (made much easier on Nov 30).
- [x] Scan card = `logistic`; AI + hint = `hist_gb`, both train-only (Decision 18).
- [x] Optional live API link (`?api=https://...`) with the saved scores as the fallback; friendly offline state on screen.
- [ ] Knobs for solar activity and object mix: **not built** (ammo is fixed per round; each round mixes objects the winner finds easy and hard).
- [ ] Leaderboard page and anonymous per-round logging: **not built**; the game keeps only a win/loss record in the player's own browser. Needed for Phase 8.
- [ ] Refresh the site's embedded copy of the game from the `game` branch, and resolve the `final-site` conflicts with `main`.
- [ ] Playwright snapshots, Postman collection, reduced-motion check: not verified in this update.

---

## Phase 8 — D6: final report + demo (Dec 2; demo Dec 4–10)

- Test split: it was already scored by an earlier notebook version (Decision 15), so run the frozen model and baselines on it once more for the record and say that it is a development holdout, not an untouched final test. Do not retune on it.
- Answer the question: does the model beat the baselines, and how much does space
  weather add? Include human-vs-model results from player logs, with counts (needs the logging in Decision 22; say how rounds are built, and that the AI's in-game accuracy differs from its accuracy on all 2022 objects).
- At least two bias/fallacy risks with checks: tracking bias over time; solar-period
  shift; conditional days-left label; correlation vs causation; small subgroups.
- Video: people playing, each member explaining their part, same design kit.
- Disclose AI assistance and contributions (`docs/ai-usage.md`: **not written yet**; the game, the model scripts under `game/model/`, and parts of the plan and results documents were produced with Claude Code).

---

## Roles

| Role | Owns |
|---|---|
| Orbital + space weather lead | domain notes, debrief text, review of feature logic |
| Data engineer | Space-Track pulls, Supabase, tests, simulator |
| Modeler | baselines, candidates, ablation, error analysis, pipeline |
| Frontend + 3D | game, design-kit implementation, Postman |
| Presentation + video | design kit, slides, video, report editing |

## Reusable prompts

- **Leakage review:** "Review the diff for any feature that could use information
  from on or after obs_date, or anything that breaks object-disjoint splits. List
  issues by severity; don't fix yet."
- **Explain it:** "Explain `orbit_features.py` as if to our instructor, then give
  three questions they might ask about it."
- **Honesty check:** "Read README and docs/results. Flag any claim the numbers don't
  support, especially causal wording."
- **Pre-commit:** "Run `uv run pytest`, summarise what changed, and suggest a commit
  message."
