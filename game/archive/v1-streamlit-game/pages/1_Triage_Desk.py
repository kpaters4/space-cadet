"""Template 1: Triage Desk+ - shoot-or-skip campaign with credits, paid scans and events."""
import numpy as np
import pandas as pd
import streamlit as st

from game.core import (HORIZON_DAYS, best_possible, draw_objects, predict_reentry_prob, resolve)
from game.ui import data_badge, debrief_table, orbit_map

N_MISSIONS = 6
BASE_AMMO = 4
PING_COST = 1
EVENTS = [
    {"name": "Clear skies", "text": "Nothing unusual. Standard conditions.", "scale": 1.0, "ammo": 0},
    {"name": "Solar storm", "text": "The upper atmosphere is swollen. Everything falls about twice as fast, so fewer shots are worth taking.", "scale": 0.5, "ammo": 0},
    {"name": "Quiet sun", "text": "Thin atmosphere. Objects linger nearly twice as long, so more of them are lasting hazards.", "scale": 1.8, "ammo": 0},
    {"name": "Fuel leak", "text": "One thruster is out of action. One fewer shot this mission.", "scale": 1.0, "ammo": -1},
    {"name": "Supply drop", "text": "A resupply arrives. One extra shot this mission.", "scale": 1.0, "ammo": 1},
]
SS = st.session_state


def new_run() -> None:
    SS.update(td_mission=0, td_phase="plan", td_history=[], td_credits=5, td_df=None, td_out=None,
              td_seed=int(np.random.default_rng().integers(1, 10**6)))


def ensure_mission() -> None:
    if SS.td_df is None:
        rng = np.random.default_rng(SS.td_seed * 10 + SS.td_mission)
        ev = EVENTS[0] if SS.td_mission == 0 else EVENTS[int(rng.integers(0, len(EVENTS)))]
        SS.td_event = ev
        SS.td_df = draw_objects(8, rng, life_scale=ev["scale"])
        SS.td_ammo = BASE_AMMO + ev["ammo"]
        SS.td_pings = {}


st.set_page_config(page_title="Triage Desk+", page_icon="🛰️", layout="wide")
if "td_phase" not in SS:
    new_run()

st.title("🛰️ Triage Desk+")
with st.sidebar:
    if st.button("Restart run", width="stretch"):
        new_run()
        st.rerun()
    data_badge()

total = sum(h["score"] for h in SS.td_history)
c1, c2, c3, c4 = st.columns(4)
c1.metric("Mission", f"{min(SS.td_mission + 1, N_MISSIONS)} / {N_MISSIONS}")
c2.metric("Score", total)
c3.metric("Credits", SS.td_credits)
c4.metric("Horizon", f"{HORIZON_DAYS} days")

if SS.td_phase == "final":
    hist = pd.DataFrame(SS.td_history)
    best = max(int(hist["best"].sum()), 1)
    pct = total / best
    rank = "Orbital Janitor" if pct >= 0.8 else "Flight Officer" if pct >= 0.55 else "Cadet" if pct >= 0.3 else "Debris"
    st.subheader(f"Run complete - rank: {rank}")
    st.write(f"You scored **{total}** of a possible **{best}** ({pct:.0%}).")
    st.bar_chart(hist.set_index("mission")[["score", "best"]])
    if st.button("Play again", type="primary"):
        new_run()
        st.rerun()
    st.stop()

ensure_mission()
df, m, ev = SS.td_df, SS.td_mission, SS.td_event

if SS.td_phase == "plan":
    st.info(f"**{ev['name']}.** {ev['text']}")
    st.markdown(f"**Mission {m + 1}.** {SS.td_ammo} shots. Shoot what stays up past {HORIZON_DAYS} days; "
                f"skip what is coming down. A shot on a big, high object can leave more lasting pieces than it removes. "
                f"A scan costs {PING_COST} credit and shows the Auto-Gunner's estimate for one object.")
    labels = {r.id: f"{r.id} · {r.type} · {r.size} · {r.perigee_km} km" for r in df.itertuples()}
    picks = SS.get(f"td_picks_{m}", [])
    left, right = st.columns([3, 2])
    with left:
        st.plotly_chart(orbit_map(df, selected=picks), width="stretch")
    with right:
        view = df[["id", "type", "size", "perigee_km", "drag"]].copy()
        view["P(down in 365d)"] = [SS.td_pings.get(i) for i in df["id"]]
        st.dataframe(view, hide_index=True, width="stretch")
        s1, s2 = st.columns([2, 1])
        target = s1.selectbox("Scan object", [i for i in df["id"] if i not in SS.td_pings],
                              label_visibility="collapsed", key=f"td_scan_{m}_{len(SS.td_pings)}")
        if s2.button(f"Scan (-{PING_COST})", disabled=SS.td_credits < PING_COST or target is None):
            SS.td_credits -= PING_COST
            SS.td_pings[target] = round(predict_reentry_prob(df[df["id"] == target].iloc[0]), 2)
            st.rerun()
    picks = st.multiselect("Pick your targets", list(labels), format_func=labels.get,
                           max_selections=SS.td_ammo, key=f"td_picks_{m}")
    if st.button(f"Fire {len(picks)} shot(s) and fast-forward {HORIZON_DAYS} days", type="primary"):
        out = resolve(df, picks)
        out["best"] = best_possible(df, SS.td_ammo)
        earned = max(out["score"], 0) // 5
        out["earned"] = earned
        SS.td_credits += earned
        SS.td_out = out
        SS.td_history.append({"mission": f"M{m + 1}", "score": out["score"], "best": out["best"]})
        SS.td_phase = "debrief"
        st.rerun()
else:
    out = SS.td_out
    st.subheader(f"Debrief - mission {m + 1}")
    d1, d2, d3, d4 = st.columns(4)
    d1.metric("Hazards if you'd done nothing", out["baseline"])
    d2.metric("Hazards after your shots", out["after"])
    d3.metric("Mission score", out["score"], help="+10 per lasting hazard removed, -2 per wasted shot")
    d4.metric("Best possible", out["best"])
    st.success(f"Earned {out['earned']} credit(s).")
    left, right = st.columns([3, 2])
    status = {r["id"]: r["status"] for r in out["rows"]}
    left.plotly_chart(orbit_map(df, status=status), width="stretch")
    left.caption("Green fell on its own - red still up - amber was shot.")
    right.dataframe(debrief_table(df, out), hide_index=True, width="stretch")
    last = m + 1 >= N_MISSIONS
    if st.button("See final result" if last else "Next mission", type="primary"):
        if last:
            SS.td_phase = "final"
        else:
            SS.update(td_mission=m + 1, td_phase="plan", td_df=None, td_out=None)
        st.rerun()
