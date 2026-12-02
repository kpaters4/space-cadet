"""Build the game's round pool from the project's OWN models, not a stand-in.

For real objects in the 2022 validation split (one random snapshot per object) it stores:
  - the real outcome (did it reenter within 365 days, and after how many days),
  - the physics rule's call (the project's `physics_decay` baseline: days until the lowest point reaches 120 km at the 30-day sinking rate), used in the game as the SCANNER,
  - the CHAMPION's probability: the project's winning model (HistGradientBoosting, the D4 serving pipeline on the 9 API fields) fitted on the TRAIN split only,
    so it has never seen these objects (the saved API artifact is refit on train+valid and would be unfair here).
The test split (2024+) is dropped as the panel is read and never reaches this script.

Run:  uv run --project <repo worktree> --python 3.11 python make_champion_pool.py --repo <repo worktree> --panel panel.csv --gp gp_history.csv --sw SW-All.csv
"""
import argparse, json, math, sys
from pathlib import Path
import numpy as np, pandas as pd

ap = argparse.ArgumentParser(); ap.add_argument('--repo', type=Path, required=True); ap.add_argument('--panel', type=Path, required=True); ap.add_argument('--gp', type=Path, required=True); ap.add_argument('--sw', type=Path, required=True)
ap.add_argument('--out', type=Path, default=Path(__file__).resolve().parent.parent / 'world_src' / 'pool_game.js'); a = ap.parse_args()
sys.path.insert(0, str(a.repo / 'src')); sys.path.insert(0, str(a.repo / 'src' / 'Models'))
import build_dataset as bd, space_weather
from features import training_data as td
from features.transformers import RAW_FIELDS
from features.baselines import physics_days_to_reentry
import fit_serving_pipeline as fsp
from sklearn.metrics import roc_auc_score, average_precision_score

panel, counts = td.read_train_valid(a.panel); print('panel rows (train+valid)', len(panel), counts)
gp = bd.load_gp_history(a.gp); daily, _ = space_weather.build(a.sw)
if 'sw_asof_date' not in panel.columns:                                                              # this panel predates that column; PLAN Decision 8 defines it as the day before the snapshot
    panel['sw_asof_date'] = pd.to_datetime(panel['obs_date']) - pd.Timedelta(days=1)
frame = td.build_serving_frame(panel, gp, daily); print('serving frame', frame.shape)
is_tr, is_va = frame['split'].eq('train').to_numpy(), frame['split'].eq('valid').to_numpy()
y = frame[td.TARGET].astype(int).to_numpy()
pipe = fsp.make_serving_pipeline('hist_gb', fsp.RANDOM_SEED).fit(frame.loc[is_tr, list(RAW_FIELDS)], y[is_tr])
pc = pipe.predict_proba(frame.loc[is_va, list(RAW_FIELDS)])[:, 1]
log_pipe = fsp.make_serving_pipeline('logistic', fsp.RANDOM_SEED).fit(frame.loc[is_tr, list(RAW_FIELDS)], y[is_tr])
pl = log_pipe.predict_proba(frame.loc[is_va, list(RAW_FIELDS)])[:, 1]
print('champion hist_gb (train-only fit) on valid: PR-AUC', round(average_precision_score(y[is_va], pc), 4), 'ROC', round(roc_auc_score(y[is_va], pc), 4), 'rows', int(is_va.sum()))
print('logistic (train-only fit) on valid: PR-AUC', round(average_precision_score(y[is_va], pl), 4))
va = pd.concat([frame.loc[is_va].reset_index(drop=True), panel.loc[is_va].reset_index(drop=True)[['object_name', 'age_days', 'days_remaining', 'perigee_decay_rate_km_per_day', 'ap_mean_27d']]], axis=1)
va['pc'] = pc; va['pl'] = pl
va['y'] = va[td.TARGET].astype(int)
va = va.dropna(subset=['object_name', 'perigee_km', 'apogee_km', 'inclination_deg', 'bstar', 'f107_adj_mean_81d', 'ap_mean_27d', 'age_days', 'perigee_decay_rate_km_per_day'])
print('objects with NO 30-day-earlier orbit in the local gp_history file:', round(float(va['perigee_km_30d_ago'].isna().mean()), 3), '(their sinking rate comes from the panel\'s own recorded rate)')
va['per30'] = va['perigee_km_30d_ago'].fillna(va['perigee_km'] - 30 * va['perigee_decay_rate_km_per_day']).clip(100, 2000)
va['phys_days'] = [physics_days_to_reentry(p, q) for p, q in zip(va['perigee_km'], va['per30'])]
va = va.sample(frac=1, random_state=1).drop_duplicates('norad_cat_id')
va = va[(va['perigee_km'] >= 250) & (va['perigee_km'] <= 800) & (va['apogee_km'] <= 1500)]
va['sink'] = (va['perigee_km'] - va['per30']) / 30.0                                   # km per day, negative = sinking (the same definition the physics rule uses)
va['sink'] = va['sink'].fillna(va['perigee_decay_rate_km_per_day']).clip(-10, 1)
va['hard'] = (va['pc'] - 0.5).abs() < 0.3                                                            # hard = the champion is unsure (chosen without the real outcome)
physcall = va['phys_days'].apply(lambda d: d is not None and d <= 365)
print('NOTE champion/logistic scores come from the team pipeline on the frame as it is (missing 30-day readings are imputed by the pipeline, exactly as in its own validation)')
acc = lambda m, d=None: float((m == ((va['y'] if d is None else d['y']) == 1)).mean())
hardm = va['hard']
print('pooled objects', len(va), '| fell rate', round(float(va['y'].mean()), 3))
print('accuracy on all pooled: physics rule', round(acc(physcall), 3), '| logistic@50%', round(acc(va['pl'] >= .5), 3), '| champion@50%', round(acc(va['pc'] >= .5), 3))
print('accuracy where the champion is unsure (n=%d): physics %.3f | logistic %.3f | champion %.3f' % (int(hardm.sum()), float((physcall[hardm] == (va.loc[hardm, 'y'] == 1)).mean()), float(((va.loc[hardm, 'pl'] >= .5) == (va.loc[hardm, 'y'] == 1)).mean()), float(((va.loc[hardm, 'pc'] >= .5) == (va.loc[hardm, 'y'] == 1)).mean())))
print('logistic as the scanner: share of objects it calls (outside the HARD TO TELL band) and how often it is right when it does')
for lo, hi in [(0.05, 0.5), (0.1, 0.5), (0.1, 0.6), (0.15, 0.7), (0.2, 0.8)]:
    dec = (va['pl'] <= lo) | (va['pl'] >= hi); right = ((va['pl'] >= hi) == (va['y'] == 1))[dec]
    print('  stays if p<=%.2f, falls if p>=%.2f: calls %.0f%% of objects, right %.1f%% of those' % (lo, hi, 100 * dec.mean(), 100 * right.mean()))
print('logistic p quantiles on the pool', [round(float(x), 3) for x in va['pl'].quantile([.1, .25, .5, .75, .9])])
def rows(d):
    return [[str(r.object_name)[:22], r.object_type, r.rcs_size, int(round(r.perigee_km)), int(round(r.apogee_km)), round(float(r.sink), 2), round(r.age_days / 365.25, 1), int(r.y),
             (None if not r.y or pd.isna(r.days_remaining) else int(r.days_remaining)), round(float(r.pc), 3), round(float(r.inclination_deg), 2), round(float(r.bstar), 6), round(float(r.f107_adj_mean_81d), 1),
             round(float(r.ap_mean_27d), 1), int(round(r.per30)), (None if r.phys_days is None or math.isinf(r.phys_days) else int(round(r.phys_days))), round(float(r.pl), 3)] for r in d.itertuples()]
e, h = va[~va.hard], va[va.hard]
pool = dict(easy=rows(e.sample(min(len(e), 120), random_state=2)), hard=rows(h.sample(min(len(h), 120), random_state=3)))
a.out.write_text('// Generated by model/make_champion_pool.py from the team junk-only panel and the project pipeline (src/Models/fit_serving_pipeline.py code, fitted on the TRAIN split only). Do not edit by hand.\n// row = [name, type, size, perigee km, apogee km, sinking km/day, age years, fell within a year (1/0), days it took (or null), CHAMPION chance of falling (hist_gb, train-only), inclination deg, bstar, F10.7 81-day mean, Ap 27-day mean, perigee 30 days earlier km, PHYSICS-RULE days to burn-up (null = never), LOGISTIC chance of falling (train-only)]\nconst GAME_POOL = ' + json.dumps(pool, separators=(',', ':')) + ';\n')
print('wrote', a.out, len(pool['easy']), len(pool['hard']))
