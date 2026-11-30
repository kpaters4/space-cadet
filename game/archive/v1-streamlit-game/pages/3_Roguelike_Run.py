"""Template 3: Roguelike Run - pick mission cards, earn credits, buy upgrades, protect the hull."""
import numpy as np
import pandas as pd
import streamlit as st

from game.core import HORIZON_DAYS, best_possible, draw_objects, predict_reentry_prob, resolve
from game.ui import data_badge, debrief_table, orbit_map

N_NODES = 8
START = dict(hull=3, credits=0, ammo=3, skill=0.5, sensors=False, node=0)
CARDS = [
    dict(name="Low-orbit sweep", blurb="Mostly low objects. Many fall by themselves.", mix=(0.6, 0.3, 0.1), scale=1.0, pay=1.0, n=8),
    dict(name="Graveyard patrol", blurb="High, slow-decaying junk. Most of it stays up.", mix=(0.1, 0.3, 0.6), scale=1.0, pay=1.3, n=8),
    dict(name="Storm run", blurb="Solar storm: everything falls fast. Easy to waste shots.", mix=(0.35, 0.35, 0.3), scale=0.5, pay=1.6, n=8),
    dict(name="Quiet-sun cleanup", blurb="Thin atmosphere: more lasting hazards, bigger payout.", mix=(0.35, 0.35, 0.3), scale=1.8, pay=1.4, n=8),
    dict(name="Rocket-body hunt", blurb="Mixed altitudes, fewer objects, steady pay.", mix=(0.3, 0.4, 0.3), scale=1.0, pay=1.1, n=6),
]
SHOP = [
    dict(key="ammo", name="+1 shot per mission", cost=12, text="More shots, more options."),
    dict(key="skill", name="Auto-Gunner upgrade", cost=10, text="Its estimates get sharper (+0.5 accuracy)."),
    dict(key="sensors", name="Sensor suite", cost=16, text="Auto-Gunner estimates shown for every object, free."),
    dict(key="hull", name="Hull repair (+1)", cost=14, text="Restore one hull point (max 3)."),
]
SS = st.session_state


def new_run() -> None:
    rng = np.random.default_rng()
    SS.update(rl=dict(START), rl_phase="map", rl_card=None, rl_df=None, rl_out=None, rl_log=[],
              rl_seed=int(rng.integers(1, 10**6)))


def offers() -> list[dict]:
    rng = np.random.default_rng(SS.rl_seed * 31 + SS.rl["node"])
    return [CARDS[i] for i in rng.choice(len(CARDS), 3, replace=False)]


st.set_page_config(page_title="Roguelike Run", page_icon="🛰️", layout="wide")
if "rl_phase" not in SS:
    new_run()
rl = SS.rl

st.title("🛰️ Roguelike Run")
with st.sidebar:
    if st.button("New run", width="stretch"):
        new_run()
        st.rerun()
    st.caption("Score at least 40% of the best possible, or lose a hull point. At 0 hull the run ends.")
    data_badge()

c = st.columns(5)
c[0].metric("Mission", f"{min(rl['node'] + 1, N_NODES)} / {N_NODES}")
c[1].metric("Hull", "♥" * rl["hull"] + "♡" * (3 - rl["hull"]))
c[2].metric("Credits", rl["credits"])
c[3].metric("Shots", rl["ammo"])
c[4].metric("Auto-Gunner", f"{rl['skill']:.1f}x" + (" +sensors" if rl["sensors"] else ""))

if SS.rl_phase in ("won", "dead"):
    if SS.rl_phase == "won":
        st.success(f"Run cleared with {rl['hull']} hull and {rl['credits']} credits left.")
    else:
        st.error(f"Hull breached on mission {rl['node'] + 1}. Run over.")
    if SS.rl_log:
        st.dataframe(pd.DataFrame(SS.rl_log), hide_index=True)
    if st.button("New run", type="primary"):
        new_run()
        st.rerun()
    st.stop()

if SS.rl_phase == "map":
    st.subheader("Choose your next mission")
    cols = st.columns(3)
    for i, (col, card) in enumerate(zip(cols, offers())):
        with col, st.container(border=True):
            st.markdown(f"**{card['name']}**")
            st.caption(card["blurb"])
            st.write(f"{card['n']} objects · payout x{card['pay']}")
            if st.button("Take mission", key=f"take_{rl['node']}_{i}", width="stretch"):
                rng = np.random.default_rng(SS.rl_seed * 17 + rl["node"] * 3 + i)
                SS.rl_card = card
                SS.rl_df = draw_objects(card["n"], rng, mix=card["mix"], life_scale=card["scale"])
                SS.rl_phase = "plan"
                st.rerun()

elif SS.rl_phase == "plan":
    card, df, node = SS.rl_card, SS.rl_df, rl["node"]
    st.subheader(f"{card['name']} - {rl['ammo']} shots")
    st.caption(card["blurb"])
    show_p = rl["sensors"] or st.toggle("Uplink to the Auto-Gunner", key=f"rl_up_{node}")
    left, right = st.columns([3, 2])
    picks = SS.get(f"rl_picks_{node}", [])
    left.plotly_chart(orbit_map(df, selected=picks), width="stretch")
    view = df[["id", "type", "size", "perigee_km", "drag"]].copy()
    if show_p:
        view["P(down in 365d)"] = [round(predict_reentry_prob(o, rl["skill"]), 2) for _, o in df.iterrows()]
    right.dataframe(view, hide_index=True, width="stretch")
    labels = {r.id: f"{r.id} · {r.type} · {r.size} · {r.perigee_km} km" for r in df.itertuples()}
    picks = st.multiselect("Pick your targets", list(labels), format_func=labels.get,
                           max_selections=rl["ammo"], key=f"rl_picks_{node}")
    if st.button(f"Fire {len(picks)} shot(s)", type="primary"):
        out = resolve(df, picks)
        out["best"] = best_possible(df, rl["ammo"])
        out["pay"] = int(max(out["score"], 0) * card["pay"] / 3)
        out["failed"] = out["score"] < 0.4 * out["best"]
        rl["credits"] += out["pay"]
        if out["failed"]:
            rl["hull"] -= 1
        SS.rl_log.append({"mission": node + 1, "card": card["name"], "score": out["score"],
                          "best": out["best"], "credits": out["pay"], "hull": rl["hull"]})
        SS.rl_out, SS.rl_phase = out, "debrief"
        st.rerun()

elif SS.rl_phase == "debrief":
    out, df = SS.rl_out, SS.rl_df
    st.subheader("Debrief")
    d = st.columns(4)
    d[0].metric("Hazards if idle", out["baseline"])
    d[1].metric("Hazards after", out["after"])
    d[2].metric("Score / best", f"{out['score']} / {out['best']}")
    d[3].metric("Credits earned", out["pay"])
    if out["failed"]:
        st.error("Below 40% of the best possible: hull damaged.")
    else:
        st.success("Mission passed.")
    left, right = st.columns([3, 2])
    left.plotly_chart(orbit_map(df, status={r["id"]: r["status"] for r in out["rows"]}), width="stretch")
    right.dataframe(debrief_table(df, out), hide_index=True, width="stretch")
    if st.button("Continue", type="primary"):
        if rl["hull"] <= 0:
            SS.rl_phase = "dead"
        elif rl["node"] + 1 >= N_NODES:
            rl["node"] += 1
            SS.rl_phase = "won"
        else:
            rl["node"] += 1
            SS.rl_phase = "shop"
        st.rerun()

elif SS.rl_phase == "shop":
    st.subheader("Resupply")
    cols = st.columns(len(SHOP))
    for col, item in zip(cols, SHOP):
        owned = (item["key"] == "sensors" and rl["sensors"]) or (item["key"] == "hull" and rl["hull"] >= 3)
        with col, st.container(border=True):
            st.markdown(f"**{item['name']}**")
            st.caption(item["text"])
            if st.button(f"Buy ({item['cost']})", key=f"buy_{item['key']}_{rl['node']}",
                         disabled=owned or rl["credits"] < item["cost"], width="stretch"):
                rl["credits"] -= item["cost"]
                if item["key"] == "ammo":
                    rl["ammo"] += 1
                elif item["key"] == "skill":
                    rl["skill"] += 0.5
                elif item["key"] == "sensors":
                    rl["sensors"] = True
                else:
                    rl["hull"] += 1
                st.rerun()
    if st.button("Next mission", type="primary"):
        SS.rl_phase = "map"
        st.rerun()
