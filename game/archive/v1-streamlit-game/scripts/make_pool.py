"""Build data/pool.csv: a small slice of the real panel for the game.

Uses train + valid rows only (test split stays untouched). Run once:
    uv run python scripts/make_pool.py [path/to/panel.csv]
"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else
           Path.home() / "Projects/space-cadet/data/processed_real/panel.csv")
OUT = Path(__file__).resolve().parents[1] / "data" / "pool.csv"

d = pd.read_csv(SRC)
d = d[d["split"].isin(["train", "valid"]) & d["is_debris"]].copy()
d = d.dropna(subset=["perigee_km_asof", "apogee_km_asof", "bstar"])
pool = pd.DataFrame({
    "norad_id": d["norad_cat_id"], "name": d["object_name"], "obs_date": d["obs_date"],
    "type": d["object_type"], "size": d["rcs_size"].fillna("MEDIUM"),
    "perigee_km": d["perigee_km_asof"].round(), "apogee_km": d["apogee_km_asof"].round(),
    "inclination": d["inclination_deg_asof"].round(1), "bstar": d["bstar"],
    "decay_rate": d["perigee_decay_rate_km_per_day"], "f107": d["f107_adj"],
    "reenters": d["reenters_within_horizon"].astype(int), "days_remaining": d["days_remaining"],
})
pool = pool[(pool["perigee_km"] >= 250) & (pool["perigee_km"] <= 900)]
rng = np.random.default_rng(7)
parts = [g.sample(min(len(g), 350), random_state=7) for _, g in pool.groupby("reenters")]
out = pd.concat(parts).sample(frac=1, random_state=7).reset_index(drop=True)
out.to_csv(OUT, index=False)
print(f"wrote {len(out)} rows -> {OUT}; reenters rate {out['reenters'].mean():.2f}")
print(out["size"].value_counts().to_dict(), out["type"].value_counts().to_dict())
