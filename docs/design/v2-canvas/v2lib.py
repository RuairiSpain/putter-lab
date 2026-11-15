from tiles import *
import math, json
t=A
OPEN="#FFB340"; SQ="#F5F8F6"; CLOSED="#5AC8FA"
ZONE="rgba(245,248,246,.16)"

def status_cell(cs,rs,inner,state="good",bg=None,pad=10,extra=""):
    col={"good":t["good"],"near":t["near"],"miss":t["miss"],None:t["line"]}[state]
    dot=f'<span style="position:absolute;top:10px;right:10px;width:10px;height:10px;border-radius:5px;background:{col}" aria-hidden="true"></span>' if state else ''
    return (f'<div style="grid-column:span {cs};grid-row:span {rs};background:{bg or t["card"]};border:1.5px solid {col if state else t["line"]};border-radius:{t["r"]}px;padding:{pad}px;box-sizing:border-box;overflow:hidden;position:relative;display:flex;flex-direction:column;min-width:0;min-height:0;{extra}">{dot}{inner}</div>')

def range_strip(lo,hi,zone,marks,l_lab,r_lab,w=300,ticks=None):
    # marks: list of (value,color)
    X=lambda v:(v-lo)/(hi-lo)*(w-8)+4
    s=f'<rect x="4" y="6" width="{w-8}" height="16" rx="8" fill="{t["track"]}"/>'
    s+=f'<rect x="{X(zone[0]):.1f}" y="6" width="{X(zone[1])-X(zone[0]):.1f}" height="16" fill="{ZONE}"/>'
    for v,c in marks:
        s+=f'<rect x="{X(v)-1.5:.1f}" y="2" width="3" height="24" rx="1.5" fill="{c}"/>'
    s+=f'<text x="4" y="40" font-size="10" font-weight="700" fill="{t["muted"]}" font-family="{t["font"]}">{l_lab}</text>'
    s+=f'<text x="{w-4}" y="40" text-anchor="end" font-size="10" font-weight="700" fill="{t["muted"]}" font-family="{t["font"]}">{r_lab}</text>'
    if ticks:
        for v,lbl in ticks:
            s+=f'<text x="{X(v):.1f}" y="40" text-anchor="middle" font-size="10" font-weight="600" fill="{t["muted"]}" font-family="{t["font"]}">{lbl}</text>'
    return svg(w,44,s,f"Range strip from {l_lab} to {r_lab}")

def bandcol(v): return t["good"] if v>=85 else (t["near"] if v>=60 else t["miss"])
def score_bars(a,b,la="Score",lb="Consistency",h=150):
    s=''
    for i,(v,l) in enumerate(((a,la),(b,lb))):
        x=14+i*62
        s+=f'<rect x="{x}" y="18" width="34" height="100" rx="8" fill="{t["track"]}"/>'
        s+=f'<rect x="{x}" y="{18+100-v:.1f}" width="34" height="{v:.1f}" rx="8" fill="{bandcol(v)}"/>'
        s+=f'<text x="{x+17}" y="12" text-anchor="middle" font-size="13" font-weight="800" fill="{t["ink"]}" font-family="{t["font"]}">{v:g}</text>'
        s+=f'<text x="{x+17}" y="134" text-anchor="middle" font-size="10" font-weight="700" fill="{t["muted"]}" font-family="{t["font"]}">{l}</text>'
    return svg(124,140,s,f"{la} {a}, {lb} {b}, out of 100")

def head(cx,cy,ang,col,scale=1):
    return (f'<g transform="translate({cx} {cy}) rotate({ang}) scale({scale})"><rect x="-9" y="-24" width="18" height="48" rx="4" fill="{t["card2"]}" stroke="{t["ink"]}" stroke-width="2"/>'
            f'<line x1="9" y1="-24" x2="9" y2="24" stroke="{col}" stroke-width="3"/><line x1="-4" y1="-8" x2="-4" y2="8" stroke="{t["muted"]}" stroke-width="2"/></g>')
def triptych(w=330,h=120,vals=("10.5° closed","1.5° closed","3.0° open"),angs=(-10.5,-1.5,3.0),tt=("End of forward swing","Impact","Start of forward swing")):
    s=''
    for i,(v,a,l) in enumerate(zip(vals,angs,tt)):
        cx=w/6+i*w/3
        s+=f'<line x1="{cx}" y1="8" x2="{cx}" y2="76" stroke="{t["line"]}" stroke-dasharray="3 4"/>'
        s+=head(cx,44,a,OPEN if a>0 else CLOSED)
        s+=f'<text x="{cx}" y="96" text-anchor="middle" font-size="12" font-weight="800" fill="{t["ink"]}" font-family="{t["font"]}">{v}</text>'
        s+=f'<text x="{cx}" y="112" text-anchor="middle" font-size="10" font-weight="600" fill="{t["muted"]}" font-family="{t["font"]}">{l}</text>'
    for x0,x1,lab_ in ((w/3+16,w/6+w/3+0,"2.5° closing"),):
        pass
    s+=f'<path d="M{w/2-22} 18 H{w/6+4} " stroke="{CLOSED}" stroke-width="2.5" fill="none"/><path d="M{w/6+4} 18 l8 -5 v10 z" fill="{CLOSED}"/>'
    s+=f'<path d="M{5*w/6-22} 18 H{w/2+18} " stroke="{CLOSED}" stroke-width="2.5" fill="none"/><path d="M{w/2+18} 18 l8 -5 v10 z" fill="{CLOSED}"/>'
    return svg(w,h,s,"Face rotation: 3.0 degrees open at start, 1.5 closed at impact, 10.5 closed at the end of the forward swing.")

def curves(w=300,h=130,rate=False,n=6):
    import random
    random.seed(4 if rate else 2)
    s=f'<rect x="0" y="0" width="{w/2}" height="{h}" fill="rgba(245,248,246,.05)"/>'
    s+=f'<line x1="0" y1="{h/2}" x2="{w}" y2="{h/2}" stroke="{t["line"]}" stroke-width="1.5"/><line x1="{w/2}" y1="0" x2="{w/2}" y2="{h}" stroke="{t["muted"]}" stroke-width="1" stroke-dasharray="3 4"/>'
    cols=[CLOSED,SQ,OPEN,CLOSED,SQ,OPEN]
    for k in range(n):
        pts=[]
        for i in range(0,61):
            x=i/60
            if not rate: y=-(math.sin(x*math.pi*1.1+.2)*14)+ (x-.5)*(60+k*5) *(1 if x>.5 else .3) + random.uniform(-1,1)
            else: y=math.sin(x*math.pi*2.0)*-22*(1 if x>.45 else .35)+random.uniform(-1.2,1.2)+ (k-3)*1.5
            pts.append((x*w,h/2+y*(1 if not rate else 1)))
        d="M"+" L".join(f"{a:.1f} {b:.1f}" for a,b in pts)
        s+=f'<path d="{d}" fill="none" stroke="{cols[k]}" stroke-width="2" stroke-linecap="round" opacity=".9"/>'
    s+=f'<text x="6" y="{h-6}" font-size="10" font-weight="700" fill="{t["muted"]}" font-family="{t["font"]}">BACKSWING</text><text x="{w-6}" y="{h-6}" text-anchor="end" font-size="10" font-weight="700" fill="{t["muted"]}" font-family="{t["font"]}">FORWARD SWING</text>'
    return svg(w,h,s,"Rotation rate over the stroke" if rate else "Face angle over the stroke, six strokes overlaid. Amber open, white square, blue closed.")

def timing(w=300,h=130):
    s=''
    data=[("Backswing",620,800,(700,860)),("To impact",282,800,(240,340)),("Forward",777,800,(560,720))]
    for i,(l,v,mx,z) in enumerate(data):
        x=18+i*96
        top=14; bh=86
        yv=lambda q: top+bh-q/mx*bh
        s+=f'<rect x="{x}" y="{top}" width="62" height="{bh}" rx="8" fill="{t["track"]}"/>'
        s+=f'<rect x="{x}" y="{yv(z[1]):.1f}" width="62" height="{yv(z[0])-yv(z[1]):.1f}" fill="{ZONE}"/>'
        s+=f'<rect x="{x+10}" y="{yv(v):.1f}" width="42" height="{top+bh-yv(v):.1f}" rx="6" fill="{[CLOSED,t["good"],t["accent"]][i]}"/>'
        s+=f'<text x="{x+31}" y="{h-18}" text-anchor="middle" font-size="12" font-weight="800" fill="{t["ink"]}" font-family="{t["font"]}">{v} ms</text>'
        s+=f'<text x="{x+31}" y="{h-4}" text-anchor="middle" font-size="10" font-weight="700" fill="{t["muted"]}" font-family="{t["font"]}">{l}</text>'
    return svg(w,h,s,"Timing. Backswing 620 ms, time to impact 282 ms, forward swing 777 ms. Grey bands are target zones.")

def path_top(w=300,h=130):
    s=''
    vals=[0.37,-0.53,0.21,0.43,-0.41]
    for i,v in enumerate(vals):
        y=18+i*24
        s+=f'<line x1="44" y1="{y}" x2="{w-4}" y2="{y}" stroke="{t["line"]}" stroke-dasharray="3 5"/>'
        s+=f'<path d="M44 {y-1} C {w*.4} {y-3}, {w*.6} {y-2}, {w-6} {y+3}" fill="none" stroke="{[CLOSED,SQ,OPEN,CLOSED,SQ][i]}" stroke-width="2.4" stroke-linecap="round"/>'
        s+=f'<rect x="{w*.58-2}" y="{y-5}" width="5" height="10" rx="2" fill="{t["ink"]}"/>'
        s+=f'<text x="4" y="{y+4}" font-size="11" font-weight="800" fill="{t["ink"]}" font-family="{t["font"]}">{v:+.2f}</text>'
    return svg(w,h,s,"Path top view for five strokes with values at left")

def pace_dot(state): return state

def tabs_row(items,active,col=None):
    col=col or t["accent"]
    s=''.join(f'<div style="height:34px;padding:0 14px;border-radius:17px;display:flex;align-items:center;font-size:13px;font-weight:700;white-space:nowrap;{"background:"+col+";color:"+t["onacc"] if i==active else "color:"+t["muted"]+";border:1px solid "+t["line"]}">{n}</div>' for i,n in enumerate(items))
    return f'<div style="display:flex;gap:6px;overflow:hidden">{s}</div>'

def reco(a,b,rec):
    return (f'<div style="border-radius:16px;overflow:hidden;border:1px solid {t["line"]}"><div style="background:{t["card2"]};padding:10px 12px"><div style="font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:{t["near"]}">Analysis</div>'
            f'<div style="font-size:13px;font-weight:600;color:{t["ink"]};margin-top:4px;line-height:1.35">{a}</div></div>'
            f'<div style="background:{t["accent"]};padding:10px 12px;color:{t["onacc"]}"><div style="font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.85">{b}</div><div style="font-size:20px;font-weight:800;margin-top:2px">{rec}</div></div></div>')

def score_table(compact=False):
    cols=[("Direction",[("Face change",96.4),("Track",85.3)],90.9),("Roll",[("Impact spot",80.0),("Arc",61.2)],70.6),("Pace",[("Time",84.6),("Tempo",70.1)],77.3)]
    fs=11 if compact else 12
    g=''
    for name,subs,tot in cols:
        cells=''.join(f'<div style="flex:1;border-radius:10px;background:{t["card2"]};padding:6px 4px;text-align:center"><div style="font-size:{fs-1}px;font-weight:700;color:{t["muted"]}">{n}</div><div style="font-size:18px;font-weight:800;color:{bandcol(v)}">{v}</div></div>' for n,v in subs)
        g+=(f'<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px"><div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:{t["muted"]}">{name}</span><span style="font-size:15px;font-weight:800;color:{bandcol(tot)}">{tot}</span></div><div style="display:flex;gap:6px">{cells}</div></div>')
    return f'<div style="display:flex;gap:10px">{g}</div>'

def scrubber():
    s=(f'<div style="position:relative;height:30px"><div style="position:absolute;left:0;right:0;top:12px;height:6px;border-radius:3px;background:{t["track"]}"></div>'
       f'<div style="position:absolute;left:0;width:46%;top:12px;height:6px;border-radius:3px;background:{t["accent"]}"></div>'
       f'<div style="position:absolute;left:30%;top:6px;width:4px;height:18px;border-radius:2px;background:{t["near"]}"></div>'
       f'<div style="position:absolute;left:62%;top:6px;width:4px;height:18px;border-radius:2px;background:{OPEN}"></div>'
       f'<div style="position:absolute;left:calc(46% - 11px);top:4px;width:22px;height:22px;border-radius:11px;background:{t["ink"]};box-shadow:0 2px 8px rgba(0,0,0,.5)"></div></div>'
       f'<div style="display:flex;justify-content:space-between;font-size:11px;font-weight:700;color:{t["muted"]}"><span>Frame 49 of 279</span><span style="color:{t["near"]}">Top of backswing</span><span style="color:{OPEN}">Impact</span><span>0.22 s</span></div>')
    return s
def speed_chips():
    s=''.join(f'<span style="min-width:44px;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;{"background:"+t["accent"]+";color:"+t["onacc"] if i==1 else "border:1px solid "+t["line"]+";color:"+t["ink"]}">{l}</span>' for i,l in enumerate(("¼","½","1×")))
    return s
def play_btn(ic):
    return f'<button aria-label="{ic}" style="all:unset;width:44px;height:44px;border-radius:22px;border:1px solid {t["line"]};display:flex;align-items:center;justify-content:center">{icon("play" if ic=="Play" else "minus",t["ink"],20,2.4)}</button>'
