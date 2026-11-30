"""Headless smoke test: run every page with Streamlit's AppTest and click through a bit."""
from pathlib import Path
from streamlit.testing.v1 import AppTest

ROOT = Path(__file__).resolve().parents[1]
for page in ["app.py", "pages/1_Triage_Desk.py", "pages/2_Orbital_Defense.py", "pages/3_Roguelike_Run.py"]:
    at = AppTest.from_file(str(ROOT / page), default_timeout=30).run()
    assert not at.exception, (page, at.exception)
    print("ok", page)

# Triage: fire, debrief, next
at = AppTest.from_file(str(ROOT / "pages/1_Triage_Desk.py"), default_timeout=30).run()
for _ in range(6):
    at.button[[b.label.startswith("Fire") for b in at.button].index(True)].click().run()
    assert not at.exception, at.exception
    at.button[-1].click().run()
    assert not at.exception, at.exception
print("ok triage full run")

# Orbital: play 12 turns of just ending the turn
at = AppTest.from_file(str(ROOT / "pages/2_Orbital_Defense.py"), default_timeout=30).run()
for _ in range(12):
    ends = [b for b in at.button if b.label == "End turn"]
    if not ends:
        break
    ends[0].click().run()
    assert not at.exception, at.exception
print("ok orbital; turn state:", at.session_state.od_turn, at.session_state.od_over, at.session_state.od_cascade)

# Roguelike: take first card, fire, continue, shop-skip loop
at = AppTest.from_file(str(ROOT / "pages/3_Roguelike_Run.py"), default_timeout=30).run()
for _ in range(40):
    ph = at.session_state.rl_phase
    if ph in ("won", "dead"):
        break
    lab = {"map": "Take mission", "plan": "Fire", "debrief": "Continue", "shop": "Next mission"}[ph]
    b = [x for x in at.button if x.label.startswith(lab)][0]
    b.click().run()
    assert not at.exception, at.exception
print("ok roguelike ended:", at.session_state.rl_phase)
