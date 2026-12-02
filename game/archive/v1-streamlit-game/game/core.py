"""Shared game engine: object pool, hidden lifetimes, the Auto-Gunner, scoring.

Real data enters through data/pool.csv (a slice of the merged panel). If it is
missing, a synthetic pool is generated so every page still runs. The one swap
point for the trained model is `predict_reentry_prob()`.
"""
from __future__ import annotations

import itertools
import math
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

HORIZON_DAYS = 365
FRAGMENT_LIFE_FACTOR = 0.35      # fragments have more area per mass, so drag hits harder
SIZE_FRAGMENTS = {"SMALL": 1, "MEDIUM": 2, "LARGE": 3}
BANDS = {"Low (<450 km)": (0, 450), "Mid (450-600 km)": (450, 600), "High (>600 km)": (600, 10_000)}
EARTH_R = 6371.0
POOL_PATH = Path(__file__).resolve().parents[1] / "data" / "pool.csv"


def band_of(perigee_km: float) -> str:
    for name, (lo, hi) in BANDS.items():
        if lo <= perigee_km < hi:
            return name
    return list(BANDS)[-1]


def _dummy_pool(n: int = 400, seed: int = 0) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    perigee = rng.uniform(300, 800, n)
    size = rng.choice(list(SIZE_FRAGMENTS), n, p=[0.35, 0.45, 0.20])
    life = 5.0 * 10 ** ((perigee - 250) / 110) * rng.lognormal(0, 0.3, n)
    return pd.DataFrame({
        "norad_id": np.arange(n), "name": [f"DUMMY {i}" for i in range(n)],
        "type": rng.choice(["DEBRIS", "ROCKET BODY", "UNKNOWN"], n, p=[0.7, 0.2, 0.1]),
        "size": size, "perigee_km": perigee.round(), "apogee_km": (perigee + rng.exponential(60, n)).round(),
        "inclination": rng.uniform(0, 100, n).round(1), "bstar": 10 ** rng.uniform(-5, -2.5, n),
        "decay_rate": -rng.exponential(0.1, n), "f107": rng.uniform(70, 220, n),
        "reenters": (life <= HORIZON_DAYS).astype(int), "days_remaining": np.where(life <= HORIZON_DAYS, life, np.nan),
    })


@lru_cache(maxsize=1)
def load_pool() -> tuple[pd.DataFrame, str]:
    """Returns (pool, source) where source is 'real' or 'dummy'."""
    if POOL_PATH.exists():
        pool, source = pd.read_csv(POOL_PATH), "real"
    else:
        pool, source = _dummy_pool(), "dummy"
    q1, q2 = pool["bstar"].quantile([0.33, 0.66])
    pool["drag"] = np.where(pool["bstar"] > q2, "High", np.where(pool["bstar"] > q1, "Medium", "Low"))
    return pool, source


def draw_objects(n: int, rng: np.random.Generator, mix=(0.35, 0.35, 0.30), life_scale: float = 1.0,
                 id_prefix: str = "M", exclude_big: bool = False) -> pd.DataFrame:
    """Sample n objects. `mix` = weights over the three altitude bands.
    The hidden lifetime comes from the real label (days_remaining when it fell,
    otherwise a draw beyond the horizon), then scaled by `life_scale`
    (e.g. a solar storm shortens every lifetime)."""
    pool, _ = load_pool()
    pool = pool.copy()
    if exclude_big:
        pool = pool[pool["size"] != "LARGE"]
    pool["band"] = pool["perigee_km"].map(band_of)
    weights = pool["band"].map(dict(zip(BANDS, mix)))
    weights = weights / weights.groupby(pool["band"]).transform("size")
    picks = pool.sample(n, weights=weights, random_state=int(rng.integers(0, 2**31)))
    rows = []
    for i, (_, p) in enumerate(picks.iterrows()):
        if p["reenters"] == 1:
            life = float(np.clip(p["days_remaining"] if pd.notna(p["days_remaining"])
                                 else rng.uniform(30, 360), 5, 360))
        else:
            life = HORIZON_DAYS + 1 + float(rng.lognormal(6.0 + (p["perigee_km"] - 500) / 400, 0.8))
        rows.append({
            "id": f"{id_prefix}-{i + 1:02d}", "name": p["name"], "type": p["type"], "size": p["size"],
            "perigee_km": int(p["perigee_km"]), "apogee_km": int(p["apogee_km"]),
            "inclination": p["inclination"], "drag": p["drag"], "f107": round(float(p["f107"])),
            "angle": float(rng.uniform(0, 2 * math.pi)), "_life": life * life_scale,
            "_noise": float(rng.normal(0, 1)),
        })
    return pd.DataFrame(rows)


def predict_reentry_prob(obj: pd.Series, skill: float = 1.0) -> float:
    """P(reenters within HORIZON_DAYS). STAND-IN for the trained model.

    Peeks at the hidden lifetime with a fixed per-object error. skill=1 is the
    baseline Auto-Gunner; higher skill shrinks the error. Replace this body with
    a call to the real pipeline / API."""
    err = 0.30 * obj["_noise"] / max(skill, 0.1)
    z = (math.log10(HORIZON_DAYS) - (math.log10(obj["_life"]) + err)) / 0.25
    return 1.0 / (1.0 + math.exp(-z))


def resolve(df: pd.DataFrame, shot_ids: list[str]) -> dict:
    """Fast-forward HORIZON_DAYS. Per-object outcomes plus the mission score."""
    out, after, wasted = [], 0, 0
    for _, o in df.iterrows():
        persists = o["_life"] > HORIZON_DAYS
        if o["id"] in shot_ids:
            frags = SIZE_FRAGMENTS[o["size"]]
            persisting = frags if FRAGMENT_LIFE_FACTOR * o["_life"] > HORIZON_DAYS else 0
            after += persisting
            if not persists:
                verdict, wasted = "Wasted shot (it was coming down anyway)", wasted + 1
            elif persisting == 0:
                verdict = "Clean kill (fragments all fall)"
            else:
                verdict = f"Backfire: {persisting} fragment(s) stay up"
            status = "shot"
        else:
            persisting = 0
            after += int(persists)
            verdict = "Still up" if persists else "Fell on its own"
            status = "up" if persists else "fell"
        out.append({"id": o["id"], "life_days": round(o["_life"]), "status": status,
                    "result": verdict, "fragments_up": persisting})
    baseline = int((df["_life"] > HORIZON_DAYS).sum())
    return {"rows": out, "baseline": baseline, "after": after, "wasted": wasted,
            "score": 10 * (baseline - after) - 2 * wasted}


def best_possible(df: pd.DataFrame, shots: int) -> int:
    ids = list(df["id"])
    best = 0
    for k in range(shots + 1):
        for combo in itertools.combinations(ids, k):
            best = max(best, resolve(df, list(combo))["score"])
    return best
