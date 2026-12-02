# D6 final test run — frozen choices

Written on 2026-12-02, **before any test row was read or scored**. Everything below is copied from the D3
evaluation (`src/Models/evaluate.py` at commit `c7b21a7`, `docs/results/MODELING_NOTE.md` §4,
`docs/results/junk_only_run/run_metadata.json`) with no changes. The run happens once; there is no tuning,
no threshold change and no re-run to improve numbers. If the script crashes before any metric is printed,
only the crash is fixed, and that is recorded in `RESULTS.md`.

## Model (the one D3 selected)

| Setting | Value |
|---|---|
| Model | `HistGradientBoostingClassifier(random_state=20261019)`, every other setting a scikit-learn default (no tuning) — `evaluate.candidates()` |
| Pipeline | `make_tree_pipeline()`: `OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=nan, encoded_missing_value=nan)` on the categorical columns, numeric columns passed through, categorical columns flagged as native categoricals |
| Feature set | `with_sun_trailing` from `data/processed/feature_groups.json` (52 features: 48 numeric, 4 categorical) |
| Target | `reenters_within_horizon`: reenters within 365 days of the snapshot |
| Seed | 20261019 (`config.RANDOM_SEED`) |

## Fit years

**Train split only, 2015–2020** (122,859 rows / 3,202 objects): exactly the model D3 evaluated. Decided by
the team on 2026-12-02. This is *not* the D4 API model (refit on 2015–2020 + 2022, 9 inputs), which gets no
test numbers here.

## Scored data

Test split, 2024 onward (expected 6,921 rows / 508 objects, from D3's `test_rows_skipped_unread`).
The test years were **viewed once during development** (MODELING_NOTE §6.3: the PR #10 test notebook), so
these results are a development holdout, not an untouched test.

## Validation gate (before test is read)

The frozen model and both baselines are refit on train and scored on validation (2022); PR-AUC, Brier and
ROC-AUC must match `docs/results/junk_only_run/results_valid.csv` within 1e-4 for `hist_gb`/with_sun,
`hist_gb`/no_sun, `physics_decay` and `base_rate`. If any differs, the run stops, nothing is written, and the
differences are reported. The tolerance and settings are not adjusted.

## Baselines

- `base_rate`: the constant training positive rate.
- `physics_decay`: `exp(-days_to_120km / 365)`, days from the trailing 30-day perigee descent rate; rows with
  no usable descent rate fall back to the training positive rate.

## Metrics

- Headline: **PR-AUC with a 95% interval**.
- Also: Brier, ROC-AUC, recall at a 10% false-alarm rate (threshold chosen on train, as in D3), rows,
  objects, positive rate.

## Bootstrap

Resample **objects** with replacement, 1,000 times, seed 20261019, 2.5–97.5 percentiles
(`evaluate.bootstrap_by_object`). Every model uses the same resamples, so differences are paired.

## Space-weather comparison

`hist_gb` on `with_sun_trailing` minus `hist_gb` on `baseline_no_sun` (20 features), both fit on the same
train rows with the same seed. Reported as ΔPR-AUC, ΔBrier and ΔROC-AUC on test, each with a paired 95%
bootstrap interval. Read as "space weather helps" only if the ΔPR-AUC interval excludes 0.

## Errors by group

Perigee band (D3 bands, `evaluate.PERIGEE_BANDS`; the panel has only <300, 300–400, 400–500, 500–600 km) and
object type, with rows, objects and positives per group. Metrics only for groups with at least 30 rows
(D3's `--min-group-rows` default).

## Outputs

Aggregates only, in `docs/results/test/`: `RESULTS.md`, `test_results.csv`, `test_space_weather.csv`,
`test_error_by_group.csv`, `run_metadata.json`. No object IDs and no per-row predictions.
