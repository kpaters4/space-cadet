"""Aggregates for the website's D2 (data and EDA) charts -> web/src/content/eda.json.

    uv run python scripts/site_eda.py --panel data/processed/panel.csv

Reads the TRAIN split of the panel only (the validation and test rows are never read),
plus the public CelesTrak space-weather file for the solar chart. Writes counts and rates
only: no object ids, names or per-object values, so nothing from Space-Track is
redistributed. Groups with fewer than MIN_ROWS rows are left out.
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
MIN_ROWS = 50
PERIGEE_BANDS = [(0, 300, "under 300 km"), (300, 400, "300–400 km"), (400, 500, "400–500 km"), (500, 600.0001, "500–600 km")]
TYPE_LABELS = {"DEBRIS": "Debris", "ROCKET BODY": "Rocket body", "UNKNOWN": "Unknown", "TBA": "Not yet identified"}


def group_rows(df: pd.DataFrame, key: pd.Series, order: list[tuple[str, str]]) -> list[dict]:
    out = []
    for value, label in order:
        g = df[key == value]
        if len(g) < MIN_ROWS:
            continue
        out.append({
            "label": label,
            "rows": int(len(g)),
            "objects": int(g["norad_cat_id"].nunique()),
            "rate": round(float(g["reenters_within_horizon"].mean()), 4),
        })
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--panel", type=Path, default=ROOT / "data" / "processed" / "panel.csv")
    ap.add_argument("--space-weather", type=Path, default=ROOT / "data" / "raw" / "SW-All.csv")
    ap.add_argument("--out", type=Path, default=ROOT / "web" / "src" / "content" / "eda.json")
    args = ap.parse_args()

    cols = ["norad_cat_id", "object_type", "perigee_km_asof", "reenters_within_horizon", "split"]
    train = pd.concat(
        chunk[chunk["split"].astype(str).str.strip().str.lower() == "train"]
        for chunk in pd.read_csv(args.panel, usecols=cols, chunksize=200_000)
    )
    train["reenters_within_horizon"] = train["reenters_within_horizon"].astype(float)

    types = [(t, TYPE_LABELS.get(t, t.title())) for t in sorted(train["object_type"].dropna().unique())]
    by_type = group_rows(train, train["object_type"], types)

    band = pd.Series(pd.NA, index=train.index, dtype="object")
    for lo, hi, label in PERIGEE_BANDS:
        band[(train["perigee_km_asof"] >= lo) & (train["perigee_km_asof"] < hi)] = label
    by_perigee = group_rows(train, band, [(label, label) for _, _, label in PERIGEE_BANDS])

    # Solar activity: CelesTrak's 81-day adjusted F10.7 on the 1st of each month, observed values only.
    sw = pd.read_csv(args.space_weather, usecols=["DATE", "F10.7_DATA_TYPE", "F10.7_ADJ_LAST81"], parse_dates=["DATE"])
    sw = sw[sw["F10.7_DATA_TYPE"].astype(str).str.upper().str.startswith("OBS")]
    sw = sw[(sw["DATE"] >= "2015-01-01") & (sw["DATE"].dt.day == 1)].dropna(subset=["F10.7_ADJ_LAST81"])
    solar = [{"month": d.strftime("%Y-%m"), "f107": round(float(v), 1)} for d, v in zip(sw["DATE"], sw["F10.7_ADJ_LAST81"])]

    out = {
        "generated_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source": "scripts/site_eda.py on the train split of panel.csv; solar from CelesTrak SW-All.csv",
        "min_rows": MIN_ROWS,
        "train": {"rows": int(len(train)), "objects": int(train["norad_cat_id"].nunique()),
                  "rate": round(float(train["reenters_within_horizon"].mean()), 4)},
        "by_type": by_type,
        "by_perigee": by_perigee,
        "solar": solar,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {args.out}: train {out['train']}, {len(by_type)} type groups, {len(by_perigee)} perigee bands, {len(solar)} months")


if __name__ == "__main__":
    main()
