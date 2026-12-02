"""Rough balance check for Orbital Defense: a greedy bot vs. a passive one."""
import sys
from collections import Counter
from pathlib import Path

from streamlit.testing.v1 import AppTest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from game.core import BANDS, band_of  # noqa: E402


def play(greedy: bool) -> tuple[str, int]:
    at = AppTest.from_file(str(ROOT / "pages/2_Orbital_Defense.py"), default_timeout=30).run()
    for _ in range(60):
        S = at.session_state
        if S.od_over:
            break
        while greedy and S.od_ap >= 1 and S.od_objs:
            cnt = Counter(band_of(o["perigee_km"]) for o in S.od_objs)
            band = max(cnt, key=lambda b: cnt[b] - dict(zip(BANDS, (5, 6, 6)))[b])
            cand = [o for o in S.od_objs if band_of(o["perigee_km"]) == band and o["life_left"] > 90]
            if not cand:
                break
            tgt = max(cand, key=lambda o: o["life_left"])["id"]
            at.selectbox[0].set_value(tgt).run()
            kind = "Tether" if S.od_ap >= 2 and S.od_tethers > 0 else "Zap"
            [b for b in at.button if b.label.startswith(kind)][0].click().run()
        [b for b in at.button if b.label == "End turn"][0].click().run()
    return at.session_state.od_over, at.session_state.od_cascade


for greedy in (False, True):
    res = [play(greedy) for _ in range(14)]
    print("greedy" if greedy else "passive", Counter(r[0] for r in res), [r[1] for r in res])
