from tiles import *
import json

def sidebar(t, active=0):
    items=[("practice","Practice"),("align","Align"),("history","History"),("settings","Settings"),("log","Log")]
    s=''
    for i,(ic,nm) in enumerate(items):
        on=i==active; col=t["accent"] if on else t["muted"]
        bg=f'background:{t["accent"]}22;' if on else ''
        s+=f'<div style="height:44px;border-radius:12px;{bg}display:flex;align-items:center;gap:12px;padding:0 12px;font-size:15px;font-weight:700;color:{t["ink"] if on else t["muted"]}">{icon(ic,col,22,2)}{nm}</div>'
    return (f'<div style="width:220px;flex:none;height:100%;box-sizing:border-box;padding:28px 12px;background:{t["card"]};border-right:1px solid {t["line"]};display:flex;flex-direction:column;gap:4px">'
            f'<div style="font-size:20px;font-weight:800;letter-spacing:-.02em;color:{t["ink"]};padding:0 12px 18px">Putter Lab</div>{s}</div>')

def topbar(t, active=0):
    items=["Practice","Align","History","Settings","Log"]
    s=''.join(f'<div style="height:40px;padding:0 18px;border-radius:20px;display:flex;align-items:center;font-size:14px;font-weight:700;{"background:"+t["accent"]+";color:"+t["onacc"] if i==active else "color:"+t["muted"]}">{n}</div>' for i,n in enumerate(items))
    return f'<div style="display:flex;gap:6px;padding:5px;border-radius:25px;background:{t["glass"]};border:1px solid {t["line"]}">{s}</div>'

def chip(t):
    return f'<div style="height:38px;padding:0 14px;border-radius:19px;background:{t["glass"]};border:1px solid {t["line"]};display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:{t["ink"]}"><span style="width:9px;height:9px;border-radius:5px;background:{t["good"]}"></span>Sensor 87%</div>'

def ipad(t, layout, D, side=True, rowh=132, gap=12, cols=6, bgstyle=None, W=1194, H=834, title="Practice", edit=False):
    cells=''.join(cell(t,cs,rs,D[n](cs,rs),bg,ex,pad=14) for (n,cs,rs,bg,ex) in layout)
    hdr_title=f'<div style="font-size:34px;font-weight:800;letter-spacing:-.02em;color:{t["ink"]}">{title}</div>'
    if side:
        header=f'<div style="display:flex;align-items:center;justify-content:space-between;height:48px">{hdr_title}{chip(t)}</div>'
        main_pad="28px 28px"
        left=sidebar(t)
    else:
        header=f'<div style="display:flex;align-items:center;justify-content:space-between;height:48px">{hdr_title}{topbar(t)}{chip(t)}</div>'
        main_pad="28px 28px"
        left=''
    bgs = bgstyle or f'background:{t["bg"]};'
    return (f'<div style="width:{W}px;height:{H}px;{bgs}display:flex;overflow:hidden;font-family:\'{t["font"]}\',system-ui,sans-serif;color:{t["ink"]}">{left}'
            f'<div style="flex:1;min-width:0;padding:{main_pad};box-sizing:border-box;display:flex;flex-direction:column;gap:18px">{header}'
            f'<div style="display:grid;grid-template-columns:repeat({cols},minmax(0,1fr));grid-auto-rows:{rowh}px;gap:{gap}px">{cells}</div></div></div>')
