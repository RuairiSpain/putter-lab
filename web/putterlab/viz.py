"""Static dashboard (PNG) and interactive replay (HTML)."""
from __future__ import annotations

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

from . import pipeline
from .config import Config
from .results import StrokeResult

PHASE_COL = {"backswing": "#cfe3f5", "forward": "#f7dfc4", "follow": "#e4e4e4"}


def _window(r: StrokeResult, pad=0.15):
    ph, t = r.head.phases, r.head.t
    fs = 1.0 / np.median(np.diff(t))
    return max(0, ph.i_s - int(0.1 * fs)), min(len(t) - 1, ph.i_end + int(pad * fs))


def _shade(ax, r):
    ph, t = r.head.phases, r.head.t - r.head.t[r.head.phases.i_s]
    for a, b, k in ((ph.i_s, ph.i_top, "backswing"), (ph.i_top, ph.i_imp, "forward"), (ph.i_imp, ph.i_end, "follow")):
        ax.axvspan(t[a], t[b], color=PHASE_COL[k], alpha=0.6, lw=0)
    ax.axvline(t[ph.i_imp], color="k", lw=0.8, ls="--")


def dashboard(r: StrokeResult, path: str, truth=None):
    h, ph = r.head, r.head.phases
    lo, hi = _window(r)
    t = h.t - h.t[ph.i_s]
    sl, seg = slice(lo, hi + 1), slice(ph.i_s, ph.i_imp + 1)
    pos = h.pos * 1e3
    fig = plt.figure(figsize=(13, 9))
    gs = fig.add_gridspec(3, 2, height_ratios=[1.1, 1, 1.05], hspace=0.5, wspace=0.22)

    ax = fig.add_subplot(gs[0, :])
    ax.axhline(0, color="gray", lw=0.8, ls=":", label="target line")
    if truth is not None:
        ax.plot(truth[:, 0] * 1e3, truth[:, 1] * 1e3, "k--", lw=1, label="truth (simulation)")
    ax.plot(pos[sl, 0], pos[sl, 1], color="#bbbbbb", lw=1.5)
    ax.plot(pos[seg, 0], pos[seg, 1], color="#1f6fb4", lw=2.5, label="face centre path to impact")
    if r.grip is not None:
        gp = r.grip.pos * 1e3
        ax.plot(gp[seg, 0], gp[seg, 1], color="#2a9d6f", lw=1.5, label="grip path to impact")
    for k, c, lab in (("i_s", "k", "address"), ("i_top", "#d97706", "top"), ("i_imp", "#c0272d", "impact")):
        ax.plot(pos[getattr(ph, k), 0], pos[getattr(ph, k), 1], "o", color=c, ms=8, label=lab)
    ax.set_xlabel("along target line (mm), towards hole →")
    ax.set_ylabel("left of line (mm)")
    ax.set_title("Top-down path (lateral axis exaggerated)")
    ax.legend(ncol=3, fontsize=8, loc="upper right")

    ax = fig.add_subplot(gs[1, 0])
    ax.plot(t[sl], h.yaw[sl], label="face yaw (+ left)", color="#1f6fb4")
    ax.plot(t[sl], h.pitch[sl] - h.pitch[ph.i_s], label="face pitch change (+ loft)", color="#7b5ea7")
    _shade(ax, r)
    ax.set_xlabel("time from address end (s)"); ax.set_ylabel("deg"); ax.legend(fontsize=8)
    ax.set_title("Face orientation")

    ax = fig.add_subplot(gs[1, 1])
    sp = np.linalg.norm(h.vel[:, :2], axis=1)
    ax.plot(t[sl], sp[sl], color="#c0272d", label="speed")
    ax.plot(t[sl], h.vel[sl, 0], color="#555555", lw=1, label="along line")
    _shade(ax, r)
    ax.set_xlabel("time from address end (s)"); ax.set_ylabel("m/s"); ax.legend(fontsize=8)
    ax.set_title("Face centre speed (post-impact is indicative)")

    ax = fig.add_subplot(gs[2, 0])
    ax.plot(t[sl], h.a_world[sl, 0], color="#1f6fb4")
    _shade(ax, r)
    ax.set_xlabel("time from address end (s)"); ax.set_ylabel("m/s²")
    ax.set_title("Acceleration along line (sensor point)")

    ax = fig.add_subplot(gs[2, 1]); ax.axis("off")
    m, d = r.metrics, r.derived
    lines = [
        f"Backswing {m['backswing_time_ms']:.0f} ms  Forward {m['forward_time_ms']:.0f} ms  Tempo {m['tempo_ratio']:.2f}:1",
        f"Length back {m['backswing_length_mm']:.0f} mm  forward {m['forward_length_mm']:.0f} mm",
        f"Impact speed {m['impact_speed_m_s']:.2f} m/s  accel {m['accel_at_impact_m_s2']:+.1f} m/s2",
        f"Face yaw {m['face_yaw_impact_deg']:+.2f} deg  path {m['path_angle_impact_deg']:+.2f} deg",
        f"Face-to-path {m['face_to_path_deg']:+.2f} deg  dyn. loft {m['dynamic_loft_deg']:.1f} deg",
        "",
        f"Start line {d['start_line_deg']:+.2f} deg  (window +-{d['start_line_tolerance_deg']:.2f} deg)",
        f"Miss at {r.cfg.shot.distance_m:.1f} m: {d['start_line_miss_mm']:+.0f} mm (start line only)",
        f"Ball speed {d['ball_speed_m_s']:.2f} m/s  roll {d['roll_distance_m']:.1f} m  ({d['pace_error_m']:+.1f} m)",
    ]
    ax.text(0.0, 1.0, "\n".join(lines), va="top", family="monospace", fontsize=9)
    colour = {"error": "#c0272d", "warn": "#b45309", "info": "#555555"}
    y = 0.10
    for _code, lvl, text in r.flags[:6]:
        ax.text(0.0, y, f"[{lvl}] {text}"[:95], va="top", fontsize=8, color=colour.get(lvl, "k"), transform=ax.transAxes)
        y -= 0.06
    fig.savefig(path, dpi=130, bbox_inches="tight")
    plt.close(fig)


def replay_html(r: StrokeResult, path: str, step: int = 2):
    import plotly.graph_objects as go
    from plotly.subplots import make_subplots

    h, ph = r.head, r.head.phases
    lo, hi = _window(r)
    idx = np.arange(lo, hi + 1, step)
    t = (h.t - h.t[ph.i_s])[idx]
    x, y, yaw = h.pos[idx, 0] * 1e3, h.pos[idx, 1] * 1e3, h.yaw[idx]
    L = 60.0

    def face_bar(xi, yi, a, w=50.0):
        nx, ny = -np.sin(np.radians(a)), np.cos(np.radians(a))
        return [xi - w / 2 * nx, xi + w / 2 * nx], [yi - w / 2 * ny, yi + w / 2 * ny]

    def normal(xi, yi, a):
        return [xi, xi + L * np.cos(np.radians(a))], [yi, yi + L * np.sin(np.radians(a))]

    fig = make_subplots(rows=1, cols=2, column_widths=[0.62, 0.38],
                        subplot_titles=("Top-down (equal scale, mm)", "Face yaw (deg, + left)"))
    fig.add_trace(go.Scatter(x=x, y=y, mode="lines", line=dict(color="#bbbbbb", width=2)), 1, 1)
    fig.add_trace(go.Scatter(x=[-400, 400], y=[0, 0], mode="lines", line=dict(color="gray", dash="dot")), 1, 1)
    bx, by = face_bar(x[0], y[0], yaw[0]); nx_, ny_ = normal(x[0], y[0], yaw[0])
    fig.add_trace(go.Scatter(x=bx, y=by, mode="lines", line=dict(color="#1f6fb4", width=8)), 1, 1)
    fig.add_trace(go.Scatter(x=nx_, y=ny_, mode="lines", line=dict(color="#c0272d", width=2)), 1, 1)
    fig.add_trace(go.Scatter(x=t, y=yaw, mode="lines", line=dict(color="#1f6fb4")), 1, 2)
    fig.add_trace(go.Scatter(x=[t[0]], y=[yaw[0]], mode="markers", marker=dict(size=10, color="#c0272d")), 1, 2)
    frames = []
    for k in range(len(idx)):
        bx, by = face_bar(x[k], y[k], yaw[k]); nx_, ny_ = normal(x[k], y[k], yaw[k])
        frames.append(go.Frame(name=str(k), traces=[2, 3, 5], data=[
            go.Scatter(x=bx, y=by), go.Scatter(x=nx_, y=ny_), go.Scatter(x=[t[k]], y=[yaw[k]])]))
    fig.frames = frames
    fig.update_layout(
        height=520, showlegend=False,
        updatemenus=[dict(type="buttons", x=0.02, y=-0.12, buttons=[
            dict(label="Play", method="animate", args=[None, dict(frame=dict(duration=10, redraw=True), fromcurrent=True)]),
            dict(label="Pause", method="animate", args=[[None], dict(mode="immediate", frame=dict(duration=0))])])],
        sliders=[dict(x=0.15, len=0.8, y=-0.1, steps=[
            dict(method="animate", label=f"{t[k]:.2f}", args=[[str(k)], dict(mode="immediate", frame=dict(duration=0, redraw=True))])
            for k in range(0, len(idx), 4)])])
    fig.update_xaxes(title_text="along target line (mm)", row=1, col=1)
    fig.update_yaxes(title_text="left of line (mm)", range=[-70, 70], scaleanchor="x", scaleratio=1, row=1, col=1)
    fig.update_xaxes(title_text="time from address end (s)", row=1, col=2)
    fig.write_html(path, include_plotlyjs="cdn", auto_play=False)


def run_cli(a, cfg: Config) -> None:
    truth = None
    if a.cmd == "demo":
        from . import sim
        from .io import rows_to_session
        o = sim.simulate(a.seed, 98)
        cfg.putter.sensor_to_face_m = o.extra["sensor_to_face_m"]
        r = pipeline.analyse_session(rows_to_session(o.rows), cfg)
        truth = o.ref["face_pos"][o.ref["i_s"] : o.ref["i_imp"] + 1] - o.ref["face_pos"][o.ref["i_s"]]
    else:
        r = pipeline.analyse_file(a.csv, cfg)
    dashboard(r, a.out + ".png", truth)
    try:
        replay_html(r, a.out + ".html")
    except ImportError:
        print("plotly not installed, skipped the interactive replay")
    for _code, lvl, text in r.flags:
        print(f"[{lvl}] {text}")
    print("wrote", a.out + ".png", a.out + ".html")
