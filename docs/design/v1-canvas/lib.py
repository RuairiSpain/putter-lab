import math, json

# ---------- themes ----------
A = dict(name="Fairway", font="Inter", gfont="Inter:wght@400;500;600;700;800", bg="#050A08", card="#0F1A15", card2="#15241D",
         line="#22332A", ink="#F5F8F6", muted="#A9B7B0", accent="#34D27B", accent2="#5AC8FA", good="#4BE08C", near="#FFD25A",
         miss="#FF8A80", onacc="#04170D", goodbg="rgba(75,224,140,.14)", missbg="rgba(255,138,128,.16)", nearbg="rgba(255,210,90,.14)",
         track="#1F2F27", glass="rgba(24,38,31,.72)", r=22)
B = dict(name="Studio", font="Manrope", gfont="Manrope:wght@400;500;600;700;800", bg="#08080C", card="#15151D", card2="#1C1C27",
         line="#2A2A38", ink="#F4F4F8", muted="#A7A7BA", accent="#9B7BFF", accent2="#22D3EE", good="#B6F24A", near="#FBBF24",
         miss="#FB7185", onacc="#12082E", goodbg="rgba(182,242,74,.13)", missbg="rgba(251,113,133,.16)", nearbg="rgba(251,191,36,.14)",
         track="#26263A", glass="rgba(28,28,39,.74)", r=26)
C = dict(name="Daylight", font="DM Sans", gfont="DM+Sans:wght@400;500;600;700;800", bg="#EDF1F5", card="#FFFFFF", card2="#F5F7FA",
         line="#DCE3EA", ink="#0E1A14", muted="#55635B", accent="#0B7A48", accent2="#2563EB", good="#0B7A48", near="#8A5A00",
         miss="#B3261E", onacc="#FFFFFF", goodbg="#D9F4E6", missbg="#FBE0DD", nearbg="#FCEFC7",
         track="#E3E9EE", glass="rgba(255,255,255,.82)", r=24,
         mint="#D6F3E3", lilac="#E6DFFB", sky="#D9E9FC", peach="#FDE5D3")

def head(title, w, h, theme, extra_css=""):
    t = theme
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family={t["gfont"]}&display=swap" rel="stylesheet">
<style>
body{{margin:0}}
{extra_css}
</style>
</helmet>
'''

def tail(w, h):
    return '''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":%d,"height":%d}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
''' % (w, h)

# ---------- svg bits ----------
def svg(w, h, inner, label=None, extra=""):
    a = f'role="img" aria-label="{label}"' if label else 'aria-hidden="true"'
    return f'<svg viewBox="0 0 {w} {h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" {a} style="display:block;{extra}">{inner}</svg>'

def polar(cx, cy, r, deg):
    a = math.radians(deg)
    return cx + r * math.sin(a), cy - r * math.cos(a)

def arc_path(cx, cy, r, d0, d1):
    x0, y0 = polar(cx, cy, r, d0); x1, y1 = polar(cx, cy, r, d1)
    large = 1 if abs(d1 - d0) > 180 else 0
    return f"M{x0:.1f} {y0:.1f} A{r} {r} 0 {large} 1 {x1:.1f} {y1:.1f}"

def ring(cx, cy, r, sw, frac, col, track, start=0.0):
    c = 2 * math.pi * r
    s = f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{track}" stroke-width="{sw}"/>' if track else ''
    s += (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{col}" stroke-width="{sw}" stroke-linecap="round" '
          f'stroke-dasharray="{frac*c:.1f} {c:.1f}" stroke-dashoffset="{-start*c:.1f}" transform="rotate(-90 {cx} {cy})"/>')
    return s

def icon(name, col, size=22, sw=2):
    p = {
     "practice": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="%s"/>' % col,
     "align": '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
     "history": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
     "settings": '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
     "check": '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
     "play": '<path d="M8 5.5v13l11-6.5z" fill="%s"/>' % col,
     "lock": '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/>',
     "star": '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>',
     "plus": '<path d="M12 5v14M5 12h14"/>',
     "minus": '<path d="M5 12h14"/>',
     "grid": '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
     "drag": '<circle cx="9" cy="7" r="1.2" fill="%s"/><circle cx="15" cy="7" r="1.2" fill="%s"/><circle cx="9" cy="12" r="1.2" fill="%s"/><circle cx="15" cy="12" r="1.2" fill="%s"/><circle cx="9" cy="17" r="1.2" fill="%s"/><circle cx="15" cy="17" r="1.2" fill="%s"/>' % ((col,)*6),
     "bt": '<path d="M7 7l10 10-5 4V3l5 4L7 17"/>',
     "log": '<path d="M6 4h9l3 3v13H6z"/><path d="M9 11h6M9 15h6"/>',
     "sidebar": '<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M9 5v14"/>',
     "chev": '<path d="M9 6l6 6-6 6"/>',
     "close": '<path d="M6 6l12 12M18 6L6 18"/>',
    }[name]
    return (f'<svg viewBox="0 0 24 24" width="{size}" height="{size}" fill="none" stroke="{col}" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none">{p}</svg>')

# ---------- generic tile shell ----------
def tile(t, cs, rs, inner, bg=None, pad=12, extra="", border=True, favourite=False):
    b = bg or t["card"]
    bd = f'border:1px solid {t["line"]};' if border else ''
    return (f'<div style="grid-column:span {cs};grid-row:span {rs};background:{b};{bd}border-radius:{t["r"]}px;padding:{pad}px;'
            f'box-sizing:border-box;overflow:hidden;position:relative;display:flex;flex-direction:column;min-width:0;min-height:0;{extra}">{inner}</div>')

def lab(t, text, col=None, extra=""):
    return f'<div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:{col or t["muted"]};{extra}">{text}</div>'

def big(t, text, size=30, col=None, unit=None, extra=""):
    u = f'<span style="font-size:{max(11,int(size*.42))}px;font-weight:600;color:{t["muted"]};margin-left:4px">{unit}</span>' if unit else ''
    return f'<div style="font-size:{size}px;font-weight:800;letter-spacing:-.02em;line-height:1.05;color:{col or t["ink"]};font-variant-numeric:tabular-nums;{extra}">{text}{u}</div>'

def sub(t, text, extra=""):
    return f'<div style="font-size:12px;font-weight:500;color:{t["muted"]};line-height:1.3;{extra}">{text}</div>'

def pill(t, text, col, bg, extra=""):
    return (f'<span style="display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 9px;border-radius:12px;background:{bg};'
            f'color:{col};font-size:12px;font-weight:700;{extra}">{text}</span>')

# ---------- visuals ----------
def v_tempo(t, size=96):
    r = 36; c = 2 * math.pi * r
    inner = (f'<circle cx="50" cy="50" r="{r}" fill="none" stroke="{t["track"]}" stroke-width="10"/>'
             + ring(50, 50, r, 10, 0.60, t["accent2"], None, 0.0) + ring(50, 50, r, 10, 0.30, t["accent"], None, 0.65)
             + f'<text x="50" y="55" text-anchor="middle" font-size="17" font-weight="800" fill="{t["ink"]}" font-family="{t["font"]}">2.0:1</text>')
    return svg(100, 100, inner, "Tempo ring. Backswing 0.70 seconds, forward swing 0.35 seconds, ratio 2.0 to 1.")

def v_face(t):
    cx, cy, r = 80, 78, 58
    s = f'<path d="{arc_path(cx,cy,r,-80,80)}" fill="none" stroke="{t["track"]}" stroke-width="12" stroke-linecap="round"/>'
    s += f'<path d="{arc_path(cx,cy,r,-24,24)}" fill="none" stroke="{t["good"]}" stroke-width="12" stroke-linecap="round" opacity=".9"/>'
    for d in (-80, -40, 0, 40, 80):
        x0, y0 = polar(cx, cy, r - 12, d); x1, y1 = polar(cx, cy, r - 18, d)
        s += f'<line x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" stroke="{t["muted"]}" stroke-width="1.5"/>'
    x, y = polar(cx, cy, r - 6, -6)
    s += f'<line x1="{cx}" y1="{cy}" x2="{x:.1f}" y2="{y:.1f}" stroke="{t["ink"]}" stroke-width="4" stroke-linecap="round"/><circle cx="{cx}" cy="{cy}" r="6" fill="{t["ink"]}"/>'
    s += f'<text x="14" y="{cy+16}" font-size="10" font-weight="700" fill="{t["muted"]}" font-family="{t["font"]}">OPEN</text>'
    s += f'<text x="146" y="{cy+16}" text-anchor="end" font-size="10" font-weight="700" fill="{t["muted"]}" font-family="{t["font"]}">CLOSED</text>'
    return svg(160, 96, s, "Face gauge. The face is 0.4 degrees closed, inside the target window.")

def v_arc(t, w=84, h=44):
    s = f'<path d="M6 30 C 30 8, 60 8, 78 22" fill="none" stroke="{t["track"]}" stroke-width="5" stroke-linecap="round"/>'
    s += f'<path d="M6 30 C 30 12, 58 12, 78 24" fill="none" stroke="{t["accent"]}" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 6"/>'
    s += f'<circle cx="6" cy="30" r="4" fill="{t["ink"]}"/>'
    return svg(84, 44, s, "Arc shape, 6.2 degrees")

def v_spark(t, pts, col=None, w=100, h=34, fill=True):
    n = len(pts); lo, hi = min(pts), max(pts)
    xs = [i * (w - 4) / (n - 1) + 2 for i in range(n)]
    ys = [h - 4 - (p - lo) / max(1e-9, hi - lo) * (h - 8) for p in pts]
    line = " ".join(f"{x:.1f},{y:.1f}" for x, y in zip(xs, ys))
    c = col or t["accent"]
    s = ''
    if fill:
        s += f'<polygon points="2,{h} {line} {w-2},{h}" fill="{c}" opacity=".16"/>'
    s += f'<polyline points="{line}" fill="none" stroke="{c}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>'
    s += f'<circle cx="{xs[-1]:.1f}" cy="{ys[-1]:.1f}" r="3.2" fill="{c}"/>'
    return svg(w, h, s)

def v_roll(t, ball=0.93):
    # track with hole at right end, ball short of it
    return f'''<div style="position:relative;height:22px;margin-top:6px">
<div style="position:absolute;left:0;right:0;top:9px;height:4px;border-radius:2px;background:{t["track"]}"></div>
<div style="position:absolute;left:0;width:{ball*100:.0f}%;top:9px;height:4px;border-radius:2px;background:{t["accent"]}"></div>
<div style="position:absolute;right:0;top:3px;width:16px;height:16px;border-radius:8px;border:2px solid {t["ink"]};box-sizing:border-box;background:{t["bg"]}"></div>
<div style="position:absolute;left:calc({ball*100:.0f}% - 7px);top:4px;width:14px;height:14px;border-radius:7px;background:{t["ink"]};box-shadow:0 0 0 3px {t["accent"]}55"></div>
</div>'''

def v_bars(t, vals, ok, h=70, gap=4, col_ok=None, col_bad=None):
    n = len(vals); bw = 100 / n
    s = ''
    for i, (v, o) in enumerate(zip(vals, ok)):
        hh = v * (h - 6); x = i * bw
        c = (col_ok or t["accent"]) if o else (col_bad or t["miss"])
        s += f'<rect x="{x+gap/2:.1f}" y="{h-hh:.1f}" width="{bw-gap:.1f}" height="{hh:.1f}" rx="{(bw-gap)/2:.1f}" fill="{c}"/>'
    return svg(100, h, s, "Last 12 swings. Tall bars are in range.", "")

def v_stroke(t, w=300, h=170, labels=True):
    s = f'<defs><linearGradient id="gA" x1="0" x2="1"><stop offset="0" stop-color="{t["accent2"]}"/><stop offset="1" stop-color="{t["accent"]}"/></linearGradient></defs>'
    s += f'<line x1="22" y1="86" x2="290" y2="86" stroke="{t["line"]}" stroke-width="2" stroke-dasharray="4 6"/>'
    s += f'<circle cx="22" cy="86" r="9" fill="{t["bg"]}" stroke="{t["ink"]}" stroke-width="2.4"/>'
    s += f'<path d="M150 86 C 188 84, 224 74, 262 62" fill="none" stroke="{t["accent2"]}" stroke-width="5" stroke-linecap="round" opacity=".95"/>'
    s += f'<path d="M262 62 C 226 76, 190 90, 150 90 C 112 90, 84 88, 50 82" fill="none" stroke="{t["accent"]}" stroke-width="5" stroke-linecap="round"/>'
    s += f'<circle cx="150" cy="86" r="7" fill="{t["ink"]}"/>'
    for x, y, rot in ((262, 62, -18), (150, 90, 3), (50, 82, 8)):
        s += f'<rect x="{x-2.5}" y="{y-13}" width="5" height="26" rx="2.5" fill="{t["ink"]}" opacity=".9" transform="rotate({rot} {x} {y})"/>'
    if labels:
        s += f'<text x="262" y="48" text-anchor="middle" font-size="10" font-weight="700" fill="{t["accent2"]}" font-family="{t["font"]}">BACK</text>'
        s += f'<text x="60" y="68" text-anchor="middle" font-size="10" font-weight="700" fill="{t["accent"]}" font-family="{t["font"]}">THROUGH</text>'
        s += f'<text x="22" y="112" text-anchor="middle" font-size="10" font-weight="700" fill="{t["muted"]}" font-family="{t["font"]}">TARGET</text>'
    return svg(w, h, s, "Top-down stroke. Target on the left. Backswing goes right, forward swing goes left.")

def v_ladder(t, rung=3, n=6):
    s = ''
    for i in range(n):
        y = (n - 1 - i) * 17
        cleared = i < rung; now = i == rung
        c = t["accent"] if now else (t["good"] if cleared else t["track"])
        s += f'<rect x="0" y="{y}" width="{40+i*12}" height="12" rx="6" fill="{c}" opacity="{1 if (now or cleared) else .9}"/>'
    return svg(110, n * 17, s, f"Ladder. Rung {rung+1} of {n}.")

def v_dots(t, states):
    out = ''
    for st in states:
        c = {"ok": t["good"], "bad": t["miss"], "near": t["near"], "off": t["track"]}[st]
        out += f'<span style="width:12px;height:12px;border-radius:6px;background:{c};display:inline-block"></span>'
    return f'<div style="display:flex;gap:6px;align-items:center" role="img" aria-label="Last 12 swings">{out}</div>'

def v_slope(t, deg=1.8):
    s = f'<path d="M4 38 L 96 {38-deg*5:.1f}" stroke="{t["accent"]}" stroke-width="5" stroke-linecap="round"/>'
    s += f'<line x1="4" y1="38" x2="96" y2="38" stroke="{t["line"]}" stroke-width="2" stroke-dasharray="3 5"/>'
    s += f'<circle cx="64" cy="{38-deg*5*0.65-9:.1f}" r="6" fill="{t["ink"]}"/>'
    return svg(100, 44, s, "Slope across the line")

def v_meter(t, n=12, active=3):
    out = ''
    for i in range(n):
        h = 22 if i % 4 == 0 else 14
        c = t["accent"] if i == active else t["track"]
        out += f'<span style="width:5px;height:{h}px;border-radius:3px;background:{c};align-self:center"></span>'
    return f'<div style="display:flex;gap:5px;align-items:center;height:26px" aria-hidden="true">{out}</div>'

def check(t, col, size=22, sw=3):
    return icon("check", col, size, sw)

def status_bar_space(h=50):
    return f'<div style="height:{h}px;flex:none"></div>'
