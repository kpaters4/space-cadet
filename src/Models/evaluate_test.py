"""D6 final test run: the D3-selected model, scored once on the test split (2024 onward).

    uv run python src/Models/evaluate_test.py --panel ../panel.csv

Every choice is frozen in docs/results/test/FROZEN_CHOICES.md, written before this
script scored anything. Nothing here is new modelling: the model, pipeline, baselines,
metrics, bootstrap and error groups are all imported unchanged from evaluate.py (D3).

Order of work
-------------
1. Validation gate. Read train + valid exactly as D3 did (test rows dropped while
   reading), fit the frozen model, the no-space-weather twin and both baselines on
   train, and score valid. PR-AUC, Brier and ROC-AUC must match
   docs/results/junk_only_run/results_valid.csv within 1e-4. If not, stop: print the
   differences and write nothing. The tolerance is not adjusted.
2. Test. Read the test rows (only now), score them with the models fitted in step 1
   (nothing is refit; the recall threshold is the one chosen on train), bootstrap
   over objects, and compute the errors by perigee band and object type.
3. Write aggregates only (no object ids, no per-row predictions), all at the end.

Run-once guard: the script refuses to start if the output folder already holds
RESULTS.md. `--dry-run-on-valid --out <scratch dir>` exercises steps 2-3 on the
valid rows instead of test, so the code path can be checked without reading test.
"""
from __future__ import annotations

import argparse
import json
import platform
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import sklearn

sys.path.insert(0, str(Path(__file__).resolve().parent))
import evaluate as ev  # noqa: E402  (evaluate.py puts src/ on the path for config)
from config import RANDOM_SEED, ROOT  # noqa: E402

OUT_DIR = ROOT / "docs" / "results" / "test"
D3_VALID = ROOT / "docs" / "results" / "junk_only_run" / "results_valid.csv"

TASK = "classification"
FROZEN_SET = "with_sun_trailing"
NO_SUN_SET = "baseline_no_sun"
GATE_TOL = 1e-4
GATE_METRICS = ("pr_auc", "brier", "roc_auc")
GROUP_KINDS = ("perigee_band_km", "object_type")
MIN_GROUP_ROWS = 30
RECALL = f"recall_at_far_{ev.FIXED_FAR:g}"
METRICS = ("pr_auc", "brier", "roc_auc", RECALL, "far_realised")

LABELS = {
    ("hist_gb", FROZEN_SET): "Gradient boosting, with space weather (frozen model)",
    ("hist_gb", NO_SUN_SET): "Gradient boosting, no space weather",
    ("physics_decay", None): "Physics baseline (perigee descent)",
    ("base_rate", None): "Training-rate baseline",
}


# --------------------------------------------------------------------------- #
# reading
# --------------------------------------------------------------------------- #
def read_only_split(path: Path, split: str, chunksize: int = 200_000) -> pd.DataFrame:
    """The rows of one split, prepared the same way evaluate.load_train_valid prepares train/valid."""
    kept = []
    for chunk in pd.read_csv(path, chunksize=chunksize, low_memory=False):
        is_split = chunk["split"].astype("string").str.strip().str.lower().eq(split)
        if is_split.any():
            kept.append(chunk.loc[is_split].copy())
        del chunk
    if not kept:
        sys.exit(f"{path} has no `{split}` rows")
    df = pd.concat(kept, ignore_index=True)
    for col in ("obs_date", "launch_date", "decay_date"):
        if col in df.columns:
            df[col] = pd.to_datetime(df[col], errors="coerce")
    df["split"] = df["split"].astype("string").str.strip().str.lower()
    return df


def align_dtypes(frame: pd.DataFrame, like: pd.DataFrame, columns: list[str]) -> pd.DataFrame:
    """Give the scored rows the training dtypes. The split read separately can infer a different
    dtype for a column (e.g. an all-empty text column read as float); the pipeline must see the
    same kind of column it was fitted on."""
    frame = frame.copy()
    for col in columns:
        if frame[col].dtype != like[col].dtype:
            if pd.api.types.is_numeric_dtype(like[col]) or pd.api.types.is_bool_dtype(like[col]):
                frame[col] = pd.to_numeric(frame[col], errors="coerce")
            else:
                frame[col] = frame[col].astype(like[col].dtype)
    return frame


# --------------------------------------------------------------------------- #
# models (fit once, on train)
# --------------------------------------------------------------------------- #
def fit_models(train: pd.DataFrame, feature_sets: dict, seed: int) -> dict:
    fitted = {}
    for fs in (NO_SUN_SET, FROZEN_SET):
        columns = feature_sets[fs]["columns"]
        numeric, categorical = ev.split_feature_types(train, columns)
        pipe = ev.candidates(TASK, numeric, categorical, seed, with_mlp=False)["hist_gb"]
        pipe.fit(train[columns], train["y"])
        fitted[("hist_gb", fs)] = {
            "pipe": pipe,
            "columns": columns,
            "train_score": np.asarray(pipe.predict_proba(train[columns])[:, 1], dtype=float),
            "note": f"sklearn Pipeline, {len(columns)} features, seed {seed}",
        }
    return fitted


def score_all(fitted: dict, train: pd.DataFrame, scored: pd.DataFrame) -> dict:
    """Scores for every model and baseline on `scored`, with the train scores for the threshold."""
    out = {}
    for key, spec in fitted.items():
        X = align_dtypes(scored, train, spec["columns"])[spec["columns"]]
        out[key] = {
            "score": np.asarray(spec["pipe"].predict_proba(X)[:, 1], dtype=float),
            "train_score": spec["train_score"],
            "note": spec["note"],
        }
    for name, spec in ev.baseline_predictions(TASK, train, scored).items():
        out[(name, None)] = {
            "score": np.asarray(spec["score"], dtype=float),
            "train_score": np.asarray(spec["train_score"], dtype=float),
            "note": spec["note"].replace("valid rows", "scored rows"),
        }
    # Table order: frozen model, its no-space-weather twin, then the baselines.
    order = [("hist_gb", FROZEN_SET), ("hist_gb", NO_SUN_SET), ("physics_decay", None), ("base_rate", None)]
    out = {k: out[k] for k in order}
    y_train = train["y"].to_numpy()
    for spec in out.values():
        spec["threshold"] = ev.threshold_at_far(y_train, spec["train_score"], ev.FIXED_FAR)
    return out


# --------------------------------------------------------------------------- #
# step 1: the validation gate
# --------------------------------------------------------------------------- #
def validation_gate(scores: dict, valid: pd.DataFrame) -> tuple[bool, list[dict]]:
    d3 = pd.read_csv(D3_VALID)
    d3 = d3[d3["task"] == TASK]
    y = valid["y"].to_numpy()
    rows, ok = [], True
    for (model, fs), spec in scores.items():
        point = ev.classification_metrics(y, spec["score"], spec["threshold"])
        ref = d3[(d3["model"] == model) & (d3["feature_set"] == (fs or NO_SUN_SET))]
        if len(ref) != 1:
            sys.exit(f"gate: expected one D3 row for {model}/{fs}, found {len(ref)}")
        ref = ref.iloc[0]
        for m in GATE_METRICS:
            diff = abs(point[m] - float(ref[m]))
            passed = bool(diff <= GATE_TOL)
            ok &= passed
            rows.append({"model": model, "feature_set": fs or "-", "metric": m,
                         "reproduced": point[m], "d3": float(ref[m]), "abs_diff": diff, "pass": passed})
    return ok, rows


# --------------------------------------------------------------------------- #
# step 2: test
# --------------------------------------------------------------------------- #
def evaluate_scored(scores: dict, train: pd.DataFrame, scored: pd.DataFrame, n_boot: int, seed: int):
    y = scored["y"].to_numpy()
    objects = scored["norad_cat_id"].to_numpy()
    n_objects = int(pd.unique(objects).size)

    results = []
    for key, spec in scores.items():
        model, fs = key
        score, threshold = spec["score"], spec["threshold"]
        point = ev.classification_metrics(y, score, threshold)
        ci = ev.bootstrap_by_object(
            lambda idx, s=score, t=threshold: ev.classification_metrics(y[idx], s[idx], t), objects, n_boot, seed
        )
        row = {
            "label": LABELS[key],
            "model": model,
            "feature_set": fs or "-",
            "kind": "baseline" if fs is None else "model",
            "n_rows": int(len(scored)),
            "n_objects": n_objects,
            "positive_rate": float(y.mean()),
            "n_train_rows": int(len(train)),
            "n_train_objects": int(train["norad_cat_id"].nunique()),
            "threshold_at_far_from_train": float(threshold),
        }
        for m in METRICS:
            row[m] = point[m]
            if m in ci:
                row[f"{m}_lo95"], row[f"{m}_hi95"], row[f"{m}_boot_n"] = ci[m]
        row["note"] = spec["note"]
        results.append(row)

    # Space weather: with minus without, paired (bootstrap_by_object reseeds, so every call above
    # and this one draw the same object resamples).
    w, n = scores[("hist_gb", FROZEN_SET)], scores[("hist_gb", NO_SUN_SET)]

    def delta(idx):
        a = ev.classification_metrics(y[idx], w["score"][idx], w["threshold"])
        b = ev.classification_metrics(y[idx], n["score"][idx], n["threshold"])
        return {m: a[m] - b[m] for m in ("pr_auc", "brier", "roc_auc")}

    point_delta = delta(np.arange(len(y)))
    ci = ev.bootstrap_by_object(delta, objects, n_boot, seed)
    sun = [
        {"metric": m, "with_space_weather_minus_without": point_delta[m],
         "lo95": ci[m][0], "hi95": ci[m][1], "boot_n": ci[m][2],
         "interval_excludes_0": bool(ci[m][0] > 0 or ci[m][1] < 0)}
        for m in ("pr_auc", "brier", "roc_auc")
    ]

    groups_all, group_info = ev.group_assignments(train, scored)
    groups = {k: v for k, v in groups_all.items() if k in GROUP_KINDS}
    errors = []
    for key, spec in scores.items():
        for rec in ev.error_by_group(TASK, scored, spec["score"], spec["threshold"], groups, MIN_GROUP_ROWS):
            errors.append({"label": LABELS[key], "model": key[0], "feature_set": key[1] or "-", **rec})
    return results, sun, errors


# --------------------------------------------------------------------------- #
# step 3: write
# --------------------------------------------------------------------------- #
def fmt(v, nd=3):
    if v is None or (isinstance(v, float) and not np.isfinite(v)):
        return "—"
    return f"{v:,.{nd}f}"


def results_md(results, sun, errors, gate_rows, meta, dry_run: bool) -> str:
    split_name = "VALID (dry run, not test)" if dry_run else "test (2024 onward)"
    r0 = results[0]
    lines = [
        "# D6 final test results",
        "",
        f"Generated by `src/Models/evaluate_test.py` on {meta['generated_at']}, once, with the choices frozen in "
        "`FROZEN_CHOICES.md`. Fit on train (2015–2020) only; scored on the "
        f"{split_name} split: **{r0['n_rows']:,} rows / {r0['n_objects']:,} objects, "
        f"{r0['positive_rate']:.1%} reenter within a year**.",
        "",
        "> The test years were viewed once during development (MODELING_NOTE §6.3), so these are a "
        "development holdout, not an untouched test.",
        "",
        "## Will it reenter within a year? (95% intervals: 1,000 object resamples)",
        "",
        "| Model | PR-AUC [95% CI] | Brier | ROC-AUC | Recall at 10% false alarms |",
        "|---|---|---|---|---|",
    ]
    for r in results:
        lines.append(
            f"| {r['label']} | {fmt(r['pr_auc'])} [{fmt(r.get('pr_auc_lo95'))}, {fmt(r.get('pr_auc_hi95'))}] "
            f"| {fmt(r['brier'])} | {fmt(r['roc_auc'])} | {fmt(r[RECALL])} |"
        )
    lines += [
        "",
        "PR-AUC is the headline (it rewards ranking the objects that will reenter first; the training-rate "
        "baseline scores the positive rate). Brier scores the probabilities themselves. Recall uses the "
        "threshold chosen on train for a 10% false-alarm rate.",
        "",
        "## Does space weather help? (with minus without, paired intervals)",
        "",
        "| Metric | Difference | 95% CI | Interval excludes 0 |",
        "|---|---|---|---|",
    ]
    for s in sun:
        lines.append(f"| {s['metric']} | {s['with_space_weather_minus_without']:+.4f} | "
                     f"[{s['lo95']:+.4f}, {s['hi95']:+.4f}] | {'yes' if s['interval_excludes_0'] else 'no'} |")
    lines += ["", "For Brier, lower is better, so a negative difference means space weather helped.", ""]

    err = pd.DataFrame(errors)
    frozen = err[err["label"] == LABELS[("hist_gb", FROZEN_SET)]]
    for kind, title in (("perigee_band_km", "perigee band (km)"), ("object_type", "object type")):
        lines += [f"## Frozen model errors by {title}", "",
                  "| Group | Rows | Objects | Positives | Positive rate | PR-AUC | Brier | ROC-AUC |",
                  "|---|---|---|---|---|---|---|---|"]
        for _, g in frozen[frozen["group_kind"] == kind].iterrows():
            lines.append(f"| {g['group']} | {g['n_rows']:,} | {g['n_objects']:,} | {g['n_positive']:,} | "
                         f"{g['positive_rate']:.1%} | {fmt(g['pr_auc'])} | {fmt(g['brier'])} | {fmt(g['roc_auc'])} |")
        lines.append("")
    lines += [f"Metrics are blank (—) for groups under {MIN_GROUP_ROWS} rows or with only one class. "
              "All models and baselines by group: `test_error_by_group.csv`.", ""]

    lines += ["## Validation gate (before test was read)", "",
              f"Refit on train and scored on 2022; every value matched `junk_only_run/results_valid.csv` "
              f"within {GATE_TOL:g}.", "",
              "| Model | Feature set | Metric | Reproduced | D3 | Abs. diff |", "|---|---|---|---|---|---|"]
    for g in gate_rows:
        lines.append(f"| {g['model']} | {g['feature_set']} | {g['metric']} | {g['reproduced']:.6f} | "
                     f"{g['d3']:.6f} | {g['abs_diff']:.1e} |")
    lines += [
        "",
        "## Caveats",
        "",
        "- **Viewed once during development**: see the note at the top.",
        "- **Solar-period shift**: only 5.2% of training rows reentered within a year, against "
        f"{r0['positive_rate']:.1%} here, and 2024 onward is a high-solar-activity period. Probabilities from a "
        "model fit on 2015–2020 run low, which shows up in Brier more than in PR-AUC.",
        "- **Prediction, not cause**: a feature helping the model does not show that it causes reentry.",
        "- Aggregates only: no object ids or per-row predictions are saved.",
        "",
    ]
    return "\n".join(lines)


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--panel", type=Path, default=ev.PANEL)
    ap.add_argument("--feature-groups", type=Path, default=ev.FEATURE_GROUPS)
    ap.add_argument("--out", type=Path, default=OUT_DIR)
    ap.add_argument("--dry-run-on-valid", action="store_true",
                    help="score the valid rows in place of test (code check only; test is never read)")
    args = ap.parse_args(argv)
    seed, n_boot = RANDOM_SEED, ev.N_BOOTSTRAP

    if (args.out / "RESULTS.md").exists():
        sys.exit(f"{args.out / 'RESULTS.md'} already exists: the test run happens once. Not running again.")
    if not args.dry_run_on_valid and args.out.resolve() != OUT_DIR.resolve():
        sys.exit("the real run writes only to docs/results/test/")

    # 1. gate: train + valid only, read exactly as D3 read them
    df, counts = ev.load_train_valid(args.panel)
    feature_sets, fs_notes = ev.load_feature_sets(args.feature_groups, set(df.columns))
    frame = ev.classification_frame(df, ev.HORIZON_DAYS)
    train = frame[frame["split"] == "train"].reset_index(drop=True)
    valid = frame[frame["split"] == "valid"].reset_index(drop=True)
    print(f"train {len(train):,} rows / {train['norad_cat_id'].nunique():,} objects; "
          f"valid {len(valid):,} / {valid['norad_cat_id'].nunique():,}")

    fitted = fit_models(train, feature_sets, seed)
    gate_ok, gate_rows = validation_gate(score_all(fitted, train, valid), valid)
    print("\nvalidation gate (reproduced vs D3, tolerance %g):" % GATE_TOL)
    for g in gate_rows:
        print(f"  {g['model']:<14}{g['feature_set']:<20}{g['metric']:<8}"
              f"{g['reproduced']:.6f}  d3 {g['d3']:.6f}  diff {g['abs_diff']:.2e}  {'ok' if g['pass'] else 'FAIL'}")
    if not gate_ok:
        sys.exit("\nGATE FAILED: the frozen model does not reproduce D3. Test was not read; nothing written.")
    print("gate passed")

    # 2. the scored split
    if args.dry_run_on_valid:
        scored_raw = read_only_split(args.panel, "valid")
    else:
        scored_raw = read_only_split(args.panel, "test")
    scored = ev.classification_frame(scored_raw, ev.HORIZON_DAYS).reset_index(drop=True)
    n_rows, n_obj = len(scored), scored["norad_cat_id"].nunique()
    print(f"\nscored split: {n_rows:,} rows / {n_obj:,} objects ({len(scored_raw) - n_rows:,} without a label)")
    if not args.dry_run_on_valid and (len(scored_raw) != counts["test_rows_skipped_unread"]
                                      or scored_raw["norad_cat_id"].nunique() != counts["test_objects_skipped_unread"]):
        sys.exit("test row/object counts differ from the counts seen while reading train/valid -- stopping")

    scores = score_all(fitted, train, scored)
    results, sun, errors = evaluate_scored(scores, train, scored, n_boot, seed)

    # 3. write, all at the end
    meta = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "dry_run_on_valid": bool(args.dry_run_on_valid),
        "scored_split": "valid" if args.dry_run_on_valid else "test",
        "panel_path": str(args.panel),
        "panel_sha256": ev.sha256(args.panel),
        "feature_groups_path": str(args.feature_groups),
        "frozen_model": {"model": "hist_gb", "feature_set": FROZEN_SET, "fit": "train split only (2015-2020)"},
        "seed": seed,
        "bootstrap": n_boot,
        "bootstrap_unit": "objects (norad_cat_id), same resamples for every model",
        "horizon_days": ev.HORIZON_DAYS,
        "fixed_far": ev.FIXED_FAR,
        "min_group_rows": MIN_GROUP_ROWS,
        "split_counts": {**counts, "scored_rows": int(n_rows), "scored_objects": int(n_obj)},
        "gate": {"tolerance": GATE_TOL, "passed": gate_ok, "rows": gate_rows},
        "feature_set_notes": fs_notes,
        "versions": {"python": platform.python_version(), "scikit-learn": sklearn.__version__,
                     "pandas": pd.__version__, "numpy": np.__version__},
    }
    args.out.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(results).to_csv(args.out / "test_results.csv", index=False)
    pd.DataFrame(sun).to_csv(args.out / "test_space_weather.csv", index=False)
    pd.DataFrame(errors).to_csv(args.out / "test_error_by_group.csv", index=False)
    (args.out / "run_metadata.json").write_text(json.dumps(meta, indent=2, default=str), encoding="utf-8")
    (args.out / "RESULTS.md").write_text(results_md(results, sun, errors, gate_rows, meta, args.dry_run_on_valid),
                                         encoding="utf-8")

    print("\nresults:")
    for r in results:
        print(f"  {r['label']:<55} PR-AUC {r['pr_auc']:.4f} [{r['pr_auc_lo95']:.4f}, {r['pr_auc_hi95']:.4f}]"
              f"  Brier {r['brier']:.4f}  ROC-AUC {r['roc_auc']:.4f}")
    for s in sun:
        print(f"  space weather delta {s['metric']:<8} {s['with_space_weather_minus_without']:+.4f} "
              f"[{s['lo95']:+.4f}, {s['hi95']:+.4f}]")
    print(f"\nwrote {args.out}")


if __name__ == "__main__":
    main()
