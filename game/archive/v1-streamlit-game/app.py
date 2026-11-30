"""Space Cadet - game lab. Landing page; each prototype is a page under pages/.

Run:  uv run streamlit run app.py
"""
import streamlit as st

from game.ui import data_badge

st.set_page_config(page_title="Space Cadet - Game Lab", page_icon="🛰️", layout="wide")
st.title("🛰️ Space Cadet - Game Lab")
st.write("Same engine and data, different game templates. Pick one from the sidebar or below.")

cols = st.columns(3)
cards = [
    ("pages/1_Triage_Desk.py", "Triage Desk+", "Shoot or skip with a budget",
     "Six missions, a credit economy, paid scans of single objects, and a random event each mission."),
    ("pages/2_Orbital_Defense.py", "Orbital Defense", "Tower-defense, turn by turn",
     "Debris arrives every month. Spend 3 action points a turn to scan, zap or tether. Keep the cascade meter under 100 for a year."),
    ("pages/3_Roguelike_Run.py", "Roguelike Run", "Branching run with upgrades",
     "Choose from three mission cards, earn credits, buy upgrades, protect your hull across 8 missions."),
]
for col, (path, title, tag, body) in zip(cols, cards):
    with col, st.container(border=True):
        st.subheader(title)
        st.caption(tag)
        st.write(body)
        st.page_link(path, label="Play", icon="▶️")
data_badge()
