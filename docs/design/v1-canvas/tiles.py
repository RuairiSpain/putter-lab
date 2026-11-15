from lib import *

def mini_ring(t, frac, col, label, size=56):
    inner = ring(30,30,22,7,frac,col,t["track"]) + f'<text x="30" y="35" text-anchor="middle" font-size="14" font-weight="800" fill="{t["ink"]}" font-family="{t["font"]}">{label}</text>'
    return svg(60,60,inner,f"{label}")

def build(t, hero_bg=None, hero_ink=None):
    hi = hero_ink or t["ink"]
    D = {}
    def hero(cs, rs):
        return (f'<div style="display:flex;justify-content:space-between;align-items:flex-start">{lab(t,"Last putt",hi if hero_bg else None,"opacity:.85")}{pill(t,"Short by 7%",t["near"],t["nearbg"]) if not hero_bg else pill(t,"Short by 7%","#fff","rgba(255,255,255,.22)")}</div>'
                f'<div style="display:flex;align-items:flex-end;gap:10px;margin-top:6px">{big(t,"93%",52,hi)}<div style="font-size:13px;font-weight:600;color:{hi};opacity:.85;padding-bottom:7px">of the roll to the hole</div></div>'
                f'<div style="margin-top:auto">{v_roll(t) if not hero_bg else v_roll(dict(t,track="rgba(255,255,255,.28)",accent="#fff",ink="#fff",bg="rgba(0,0,0,.3)"))}</div>'
                f'<div style="font-size:12px;font-weight:600;color:{hi};opacity:.9;margin-top:6px">Face 0.4° closed · Path 1.2° out to in</div>')
    D["hero"]=hero
    D["tempo"]=lambda cs,rs:(lab(t,"Tempo")+f'<div style="flex:1;min-height:0;display:flex;justify-content:center;padding:2px 0">{v_tempo(t)}</div>'+sub(t,"0.70 s back · 0.35 s through"))
    D["face"]=lambda cs,rs:(lab(t,"Face to target")+f'<div style="flex:1;min-height:0;padding-top:2px">{v_face(t)}</div>'+f'<div style="display:flex;align-items:center;justify-content:space-between">{big(t,"0.4°",26)}{pill(t,"Square",t["good"],t["goodbg"])}</div>')
    D["attack"]=lambda cs,rs:(lab(t,"Attack")+big(t,"+0.4",24,unit="°",extra="margin-top:auto")+sub(t,"Up on ball"))
    D["head"]=lambda cs,rs:(lab(t,"Head")+big(t,"±4",24,unit="mm",extra="margin-top:auto")+sub(t,"Steady"))
    D["path"]=lambda cs,rs:(lab(t,"Path")+big(t,"1.2",24,unit="°",extra="margin-top:auto")+sub(t,"Out to in"))
    D["speed"]=lambda cs,rs:(lab(t,"Speed")+big(t,"1.9",24,unit="m/s",extra="margin-top:auto")+sub(t,"Steady"))
    D["inrange"]=lambda cs,rs:(f'<div style="display:flex;flex-direction:column;align-items:center;height:100%">{lab(t,"In range")}<div style="flex:1;min-height:0;width:58px;margin-top:2px">{mini_ring(t,.75,t["good"],"75%")}</div></div>')
    D["bars"]=lambda cs,rs:(f'<div style="display:flex;justify-content:space-between;align-items:center">{lab(t,"Last 12 putts")}{pill(t,"9 of 12",t["good"],t["goodbg"])}</div><div style="margin-top:auto">{v_dots(t,["ok","ok","bad","ok","near","ok","ok","ok","bad","ok","ok","ok"])}</div>')
    D["slope"]=lambda cs,rs:(lab(t,"Slope")+f'<div style="flex:1;min-height:0">{v_slope(t)}</div>'+big(t,"1.8°",20,unit="left to right"))
    D["arc"]=lambda cs,rs:(lab(t,"Arc")+f'<div style="flex:1;min-height:0">{v_arc(t)}</div>'+big(t,"6.2°",20,unit="inside"))
    D["trend"]=lambda cs,rs:(f'<div style="display:flex;justify-content:space-between">{lab(t,"Roll, 7 sessions")}{pill(t,"+6%",t["good"],t["goodbg"])}</div><div style="flex:1;min-height:0;margin-top:6px">{v_spark(t,[78,80,79,84,86,85,91],t["accent"],160,40)}</div>')
    D["metro"]=lambda cs,rs:(f'<div style="display:flex;justify-content:space-between">{lab(t,"Metronome")}{big(t,"2:1",16)}</div><div style="margin-top:auto">{v_meter(t,14,5)}</div>'+sub(t,"78 bpm · tick on the top"))
    D["ladder"]=lambda cs,rs:(f'<div style="display:flex;justify-content:space-between">{lab(t,"Ladder")}{big(t,"4/6",18)}</div><div style="flex:1;min-height:0;margin-top:8px;display:flex;justify-content:center">{v_ladder(t,3)}</div>'+sub(t,"Tempo within 10%"))
    D["stroke"]=lambda cs,rs:(lab(t,"Stroke, top down")+f'<div style="flex:1;min-height:0">{v_stroke(t,300,140,cs>=4)}</div>')
    D["tbars"]=lambda cs,rs:(f'<div style="display:flex;justify-content:space-between">{lab(t,"Back to through")}{big(t,"2.0:1",18)}</div><div style="margin-top:auto;display:flex;height:12px;border-radius:6px;overflow:hidden;gap:3px"><div style="flex:2;background:{t["accent2"]}"></div><div style="flex:1;background:{t["accent"]}"></div></div>'+sub(t,"0.70 s · 0.35 s",extra="margin-top:6px"))
    return D

def cell(t, cs, rs, inner, bg=None, extra="", pad=10, border=True):
    b = bg or t["card"]
    bd = f'border:1px solid {t["line"]};' if border else ''
    return (f'<div style="grid-column:span {cs};grid-row:span {rs};background:{b};{bd}border-radius:{t["r"]}px;padding:{pad}px;'
            f'box-sizing:border-box;overflow:hidden;display:flex;flex-direction:column;min-width:0;min-height:0;{extra}">{inner}</div>')

def tabbar(t, active=0, w=358, floating=True):
    items=[("practice","Practice"),("align","Align"),("history","History"),("settings","Settings")]
    s=''
    for i,(ic,nm) in enumerate(items):
        on=i==active
        col=t["accent"] if on else t["muted"]
        bgc=f'background:{t["accent"]}22;' if on else ''
        s+=f'<div style="flex:1;height:52px;border-radius:26px;{bgc}display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px">{icon(ic,col,22,2)}<div style="font-size:10px;font-weight:700;color:{col}">{nm}</div></div>'
    return f'<div style="position:absolute;left:16px;right:16px;bottom:22px;height:64px;border-radius:32px;background:{t["glass"]};border:1px solid {t["line"]};backdrop-filter:blur(20px);display:flex;padding:6px;gap:4px;box-sizing:border-box">{s}</div>'

def header(t, title, sensor=True):
    chip=f'<div style="height:34px;padding:0 12px;border-radius:17px;background:{t["glass"]};border:1px solid {t["line"]};display:flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:{t["ink"]}"><span style="width:8px;height:8px;border-radius:4px;background:{t["good"]}"></span>Sensor 87%</div>' if sensor else ''
    return f'<div style="display:flex;align-items:center;justify-content:space-between;height:44px;margin:0 16px"><div style="font-size:30px;font-weight:800;letter-spacing:-.02em;color:{t["ink"]}">{title}</div>{chip}</div>'

def phone(t, layout, title="Practice", rowh=84, gap=8, bgstyle=None, D=None, tabs=True, top=None):
    D = D or build(t)
    cells=''.join(cell(t,cs,rs,D[name](cs,rs),bg,ex) for (name,cs,rs,bg,ex) in layout)
    bgs = bgstyle or f'background:{t["bg"]};'
    return (f'<div style="width:390px;height:844px;{bgs}position:relative;overflow:hidden;font-family:\'{t["font"]}\',system-ui,sans-serif;color:{t["ink"]}">'
            f'<div style="height:58px"></div>{top or header(t,title)}'
            f'<div style="margin:12px 16px 0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:{rowh}px;gap:{gap}px">{cells}</div>'
            f'{tabbar(t) if tabs else ""}</div>')

def write(fname, title, w, h, theme, body, css=""):
    out = head(title,w,h,theme,css)+body+"\n"+tail(w,h)
    open(f'project/{fname}','w').write(out)
    print(fname,len(out))
