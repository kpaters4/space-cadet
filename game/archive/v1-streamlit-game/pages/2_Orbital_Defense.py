"""Template 2: Orbital Defense - monthly turns, action points, a cascade meter to keep under 100."""
import math

import numpy as np
import pandas as pd
import streamlit as st

from game.core import (BANDS, FRAGMENT_LIFE_FACTOR, SIZE_FRAGMENTS, band_of, draw_objects,
                       predict_reentry_prob)
from game.ui import data_badge, orbit_map

TURNS = 12
DAYS_PER_TURN = 30
AP = 3
TETHERS = 3
ARRIVALS = 2   # on even turns; odd turns bring 1
CAPACITY = dict(zip(BANDS, (5, 6, 6)))   # objects a band can hold before collisions start
SS = st.session_state


def spawn_fragments(parent: dict, rng: np.random.Generator, n: int) -> list[dict]:
    life = parent["life_left"] * FRAGMENT_LIFE_FACTOR
    return [dict(id=f"F{SS.od_next}{k}", type="DEBRIS", size="SMALL", perigee_km=parent["perigee_km"],
                 drag="High", angle=float(rng.uniform(0, 2 * math.pi)), life_left=life,
                 _life=life, _noise=float(rng.normal()), scanned=None) for k in range(n)]


def fresh_ids(objs: list[dict]) -> None:
    for i, o in enumerate(objs):
        o["id"] = f"D{SS.od_next + i:02d}"
    SS.od_next += len(objs)


def arrivals(n: int, rng: np.random.Generator) -> list[dict]:
    df = draw_objects(n, rng, id_prefix="A")
    objs = [dict(r, life_left=r["_life"], scanned=None) for r in df.to_dict("records")]
    fresh_ids(objs)
    return objs


def new_game() -> None:
    rng = np.random.default_rng()
    SS.od_next, SS.od_rng_seed = 1, int(rng.integers(1, 10**6))
    SS.update(od_turn=1, od_ap=AP, od_tethers=TETHERS, od_cascade=0, od_log=[], od_over=False,
              od_fell=0, od_removed=0, od_curve=[])
    SS.od_objs = arrivals(8, rng)


def rng_now() -> np.random.Generator:
    return np.random.default_rng(SS.od_rng_seed * 100 + SS.od_turn * 7 + SS.od_ap)


def end_turn() -> None:
    rng, log = rng_now(), []
    for o in SS.od_objs:
        o["life_left"] -= DAYS_PER_TURN
    fell = [o for o in SS.od_objs if o["life_left"] <= 0]
    SS.od_objs = [o for o in SS.od_objs if o["life_left"] > 0]
    SS.od_fell += len(fell)
    if fell:
        log.append(f"{len(fell)} object(s) reentered on their own.")
    for band, cap in CAPACITY.items():
        inband = [o for o in SS.od_objs if band_of(o["perigee_km"]) == band]
        over = len(inband) - cap
        if over > 0:
            SS.od_cascade += 2 * over
            log.append(f"{band} is over capacity by {over}: +{2 * over} cascade.")
            if rng.random() < min(0.9, 0.25 * over):
                parent = inband[int(rng.integers(0, len(inband)))]
                frags = spawn_fragments(parent, rng, 2)
                fresh_ids(frags)
                SS.od_objs += frags
                SS.od_cascade += 6
                log.append(f"COLLISION in {band}: {parent['id']} shattered. +6 cascade.")
    SS.od_curve.append(SS.od_cascade)
    if SS.od_cascade >= 100:
        SS.od_over = "lost"
    elif SS.od_turn >= TURNS:
        SS.od_over = "won"
    else:
        SS.od_turn += 1
        SS.od_ap = AP
        new = arrivals(ARRIVALS - SS.od_turn % 2, rng)
        SS.od_objs += new
        log.append(f"{len(new)} new object(s) detected.")
    SS.od_log = log


def act(kind: str, target: str) -> None:
    obj = next(o for o in SS.od_objs if o["id"] == target)
    rng = rng_now()
    if kind == "scan":
        obj["scanned"] = round(predict_reentry_prob(pd.Series(dict(_life=obj["life_left"], _noise=obj["_noise"]))), 2)
        SS.od_ap -= 1
        return
    SS.od_objs = [o for o in SS.od_objs if o["id"] != target]
    SS.od_removed += 1
    if kind == "zap":
        k = SIZE_FRAGMENTS[obj["size"]]
        frags = spawn_fragments(obj, rng, k)
        fresh_ids(frags)
        SS.od_objs += frags
        SS.od_ap -= 1
        SS.od_log = [f"Zapped {target}: {k} fragment(s) created (they fall sooner than the parent)."]
    else:
        SS.od_ap -= 2
        SS.od_tethers -= 1
        SS.od_log = [f"Tethered {target}: clean deorbit."]


st.set_page_config(page_title="Orbital Defense", page_icon="🛰️", layout="wide")
if "od_turn" not in SS:
    new_game()

st.title("🛰️ Orbital Defense")
with st.sidebar:
    if st.button("New game", width="stretch"):
        new_game()
        st.rerun()
    with st.expander("How to play", expanded=False):
        st.markdown(
            f"Each turn is {DAYS_PER_TURN} days; survive {TURNS} turns (a year). You get **{AP} action points** per turn.\n\n"
            "- **Scan** (1 AP): shows the Auto-Gunner's chance an object falls within 365 days.\n"
            "- **Zap** (1 AP): removes an object but leaves fragments.\n"
            f"- **Tether** (2 AP, {TETHERS} per game): removes it cleanly.\n\n"
            "A band holding more objects than its capacity adds cascade each turn and risks a collision. "
            "Cascade 100 = Kessler syndrome, game over. Objects that fall on their own are free; "
            "spend your points on what would otherwise stay up and crowd a band.")
    data_badge()

objs = SS.od_objs
c = st.columns(4)
c[0].metric("Turn", f"{SS.od_turn} / {TURNS}")
c[1].metric("Action points", SS.od_ap)
c[2].metric("Tethers left", SS.od_tethers)
c[3].metric("Cascade", f"{SS.od_cascade} / 100")
st.progress(min(SS.od_cascade, 100) / 100)

occ = st.columns(3)
for col, (band, cap) in zip(occ, CAPACITY.items()):
    n = sum(band_of(o["perigee_km"]) == band for o in objs)
    col.metric(band, f"{n} / {cap}", delta=None if n <= cap else f"{n - cap} over", delta_color="inverse")

if SS.od_over:
    if SS.od_over == "won":
        st.success(f"You held the line for a year. Final cascade {SS.od_cascade}. Objects removed: {SS.od_removed}, fell on their own: {SS.od_fell}.")
    else:
        st.error("Kessler syndrome: the cascade took over. Game over.")
    if SS.od_curve:
        st.line_chart(pd.DataFrame({"cascade": SS.od_curve}))
    if st.button("Play again", type="primary"):
        new_game()
        st.rerun()
    st.stop()

if SS.od_log:
    st.info("  \n".join(SS.od_log))

df = pd.DataFrame(objs)
left, right = st.columns([3, 2])
with left:
    if len(df):
        st.plotly_chart(orbit_map(df), width="stretch")
with right:
    if len(df):
        view = df[["id", "size", "perigee_km", "drag"]].copy()
        view["P(down in 365d)"] = df["scanned"]
        st.dataframe(view, hide_index=True, width="stretch")

if len(df):
    target = st.selectbox("Target", list(df["id"]),
                          format_func=lambda i: f"{i} · {df.loc[df['id'] == i, 'size'].iloc[0]} · "
                                                f"{df.loc[df['id'] == i, 'perigee_km'].iloc[0]} km")
    b1, b2, b3, b4 = st.columns(4)
    if b1.button("Scan (1 AP)", disabled=SS.od_ap < 1, width="stretch"):
        act("scan", target); st.rerun()
    if b2.button("Zap (1 AP)", disabled=SS.od_ap < 1, width="stretch"):
        act("zap", target); st.rerun()
    if b3.button("Tether (2 AP)", disabled=SS.od_ap < 2 or SS.od_tethers < 1, width="stretch"):
        act("tether", target); st.rerun()
    if b4.button("End turn", type="primary", width="stretch"):
        end_turn(); st.rerun()
else:
    if st.button("End turn", type="primary"):
        end_turn(); st.rerun()
