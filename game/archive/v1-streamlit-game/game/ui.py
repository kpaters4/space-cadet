"""Shared Streamlit/Plotly widgets."""
from __future__ import annotations

import numpy as np
import pandas as pd
import plotly.graph_objects as go
import streamlit as st

from .core import EARTH_R

COLORS = {"shot": "#ffb000", "up": "#ff5c5c", "fell": "#5cd68a", "sel": "#4aa3ff", None: "#9fb3c8"}


def orbit_map(df: pd.DataFrame, status: dict | None = None, selected: list[str] | None = None,
              height: int = 440) -> go.Figure:
    status, selected = status or {}, selected or []
    fig = go.Figure()
    fig.add_shape(type="circle", x0=-EARTH_R, y0=-EARTH_R, x1=EARTH_R, y1=EARTH_R,
                  fillcolor="#1f4e8c", line_color="#4aa3ff")
    for alt in (450, 600):
        r = EARTH_R + alt
        fig.add_shape(type="circle", x0=-r, y0=-r, x1=r, y1=r,
                      line=dict(color="rgba(255,255,255,0.15)", dash="dot"))
    r = EARTH_R + df["perigee_km"]
    colors = [COLORS[status.get(i)] if i in status else COLORS["sel" if i in selected else None]
              for i in df["id"]]
    fig.add_trace(go.Scatter(
        x=r * np.cos(df["angle"]), y=r * np.sin(df["angle"]), mode="markers+text", text=df["id"],
        textposition="top center", textfont=dict(color="#cfe3ff", size=11),
        marker=dict(size=df["size"].map({"SMALL": 9, "MEDIUM": 13, "LARGE": 18}), color=colors,
                    line=dict(color="white", width=1)),
        customdata=np.stack([df["type"], df["size"], df["perigee_km"], df["drag"]], axis=-1),
        hovertemplate="%{text}<br>%{customdata[0]} - %{customdata[1]}"
                      "<br>perigee %{customdata[2]} km<br>drag %{customdata[3]}<extra></extra>"))
    lim = EARTH_R + 900
    fig.update_xaxes(range=[-lim, lim], visible=False, scaleanchor="y")
    fig.update_yaxes(range=[-lim, lim], visible=False)
    fig.update_layout(height=height, margin=dict(l=0, r=0, t=0, b=0), showlegend=False,
                      paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)")
    return fig


def debrief_table(df: pd.DataFrame, outcome: dict) -> pd.DataFrame:
    res = pd.DataFrame(outcome["rows"]).merge(df[["id", "type", "size", "perigee_km"]], on="id")
    return res[["id", "type", "size", "perigee_km", "life_days", "result"]]


def data_badge() -> None:
    from .core import load_pool
    pool, source = load_pool()
    st.caption(f"Data: {source} pool, {len(pool)} objects. The Auto-Gunner is a stand-in, not the trained model.")
