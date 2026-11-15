from v2lib import *
from ipad import *
FONT=f"font-family:'{t['font']}',system-ui,sans-serif;color:{t['ink']};"
def L(x): return lab(t,x)
def card(inner,w=None,h=None,pad=12,bg=None,extra=""):
    return f'<div style="{"width:%dpx;"%w if w else ""}{"height:%dpx;"%h if h else ""}background:{bg or t["card"]};border:1px solid {t["line"]};border-radius:{t["r"]}px;padding:{pad}px;box-sizing:border-box;overflow:hidden;display:flex;flex-direction:column;{extra}">{inner}</div>'
def hdr(title,right=''):
    return f'<div style="display:flex;align-items:center;justify-content:space-between;height:44px;margin:0 16px"><div style="font-size:30px;font-weight:800;letter-spacing:-.02em">{title}</div>{right}</div>'
def chipS(): return f'<div style="height:34px;padding:0 12px;border-radius:17px;background:{t["glass"]};border:1px solid {t["line"]};display:flex;align-items:center;gap:7px;font-size:12px;font-weight:700"><span style="width:8px;height:8px;border-radius:4px;background:{t["good"]}"></span>Sensor 87%</div>'
def ring_score(v,size=100):
    inner=ring(50,50,40,10,v/100,bandcol(v),t["track"])+f'<text x="50" y="55" text-anchor="middle" font-size="24" font-weight="800" fill="{t["ink"]}" font-family="{t["font"]}">{v}</text><text x="50" y="68" text-anchor="middle" font-size="9" font-weight="700" fill="{t["muted"]}" font-family="{t["font"]}">OF 100</text>'
    return svg(100,100,inner,f"Total score {v} out of 100")
def tabbar2(active=0):
    return tabbar(t,active)

# ============ Kit 2 ============
def kit2():
    W,H=1500,900
    def sp(l,i,w=None): return f'<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-start;{"width:%dpx"%w if w else ""}"><div style="font-size:12px;font-weight:700;color:#A9B7B0">{l}</div>{i}</div>'
    c=lambda inner,w,h: card(inner,w,h,10)
    items=[
     sp("Score and consistency bars",c(score_bars(96.4,61),150,170)),
     sp("Range strip, target zone, one marker per putt",c(L("Face to path")+f'<div style="flex:1;min-height:0;margin-top:6px">{range_strip(-10,10,(-3,3),[(-2.4,CLOSED),(-1.5,SQ),(-2.2,CLOSED),(-1.9,SQ),(-3.1,OPEN)],"closed","open",300)}</div>',330,100)),
     sp("Face rotation triptych",c(triptych(),350,150)),
     sp("Face angle over time, strokes overlaid",c(curves(300,120),320,150)),
     sp("Rotation rate",c(curves(300,120,True),320,150)),
     sp("Path, top view, stacked",c(path_top(300,125),320,150)),
     sp("Timing with target bands",c(timing(300,125),320,150)),
     sp("Total score with sub-scores",card(L("Total score")+f'<div style="font-size:30px;font-weight:800;margin:2px 0 8px;color:{bandcol(79.6)}">79.6 <span style="font-size:13px;color:{t["muted"]}">of 100</span></div>'+score_table(True),680,150,12)),
     sp("Analysis and recommendation",f'<div style="width:320px">{reco("Arc of path is increased. Rotation is moderate.","Recommended","Mallet head")}</div>'),
     sp("Status tiles: dot and border show in range, near, out",f'<div style="display:flex;gap:10px">'+''.join(f'<div style="width:96px;height:96px">{status_cell(1,1,lab(t,n)+big(t,v,24,unit=u,extra="margin-top:auto"),st)}</div>' for n,v,u,st in (("Face","0.4","°","good"),("Arc","6.2","°","near"),("Attack","−3.1","°","miss")))+'</div>'),
     sp("Scrubber, markers, speed",card(scrubber()+f'<div style="display:flex;gap:6px;margin-top:8px;align-items:center">{speed_chips()}<span style="flex:1"></span>{play_btn("Play")}</div>',360,140,12)),
     sp("Stroke colours",f'<div style="display:flex;gap:10px;align-items:center">'+''.join(f'<span style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:{t["ink"]}"><span style="width:22px;height:5px;border-radius:3px;background:{c_}"></span>{n}</span>' for n,c_ in (("Open",OPEN),("Square",SQ),("Closed",CLOSED)))+'</div>'),
    ]
    body=(f'<div style="width:{W}px;height:{H}px;background:{t["bg"]};padding:36px 40px;box-sizing:border-box;{FONT}display:flex;flex-direction:column;gap:20px">'
          f'<div><div style="font-size:30px;font-weight:800;letter-spacing:-.02em">Analytics components, Fairway</div><div style="font-size:14px;color:{t["muted"]};margin-top:4px">New in v2. Each keeps the bento tile shell and the Fairway palette.</div></div>'
          f'<div style="display:flex;flex-wrap:wrap;gap:20px 22px;align-items:flex-start">{"".join(items)}</div></div>')
    write("Kit2.dc.html","Analytics components",W,H,t,body)
kit2()

# ============ Phone Practice v2 ============
def phone_practice():
    cells=''
    cells+=status_cell(2,2,L("Total score")+f'<div style="flex:1;min-height:0;display:flex;justify-content:center;padding:4px 0">{ring_score(79.6)}</div>'+sub(t,"Direction 90.9 · Roll 70.6"),"near")
    cells+=status_cell(2,2,L("Face change")+f'<div style="flex:1;min-height:0">{score_bars(96.4,100)}</div>',"good")
    cells+=status_cell(4,2,L("Face rotation")+f'<div style="flex:1;min-height:0;margin-top:2px">{triptych(358-20,110)}</div>',"good")
    cells+=status_cell(4,1,f'<div style="display:flex;justify-content:space-between;padding-right:18px">{L("Face to path")}<span style="font-size:13px;font-weight:800">2.3° closed</span></div><div style="margin-top:auto">{range_strip(-10,10,(-3,3),[(-2.4,CLOSED),(-1.5,SQ),(-2.2,CLOSED)],"closed","open",338)}</div>',"good",pad=8)
    cells+=status_cell(4,1,f'<div style="display:flex;justify-content:space-between;padding-right:18px">{L("Path arc")}<span style="font-size:13px;font-weight:800">19.1 °/m</span></div><div style="margin-top:auto">{range_strip(-10,50,(10,25),[(19.1,SQ),(23,CLOSED),(13,OPEN)],"inverse","curved",338)}</div>',"near",pad=8)
    cells+=status_cell(2,1,L("Tempo")+big(t,"2.21",22,extra="margin-top:auto")+sub(t,"Backswing rhythm"),"good")
    cells+=status_cell(2,1,L("Impact spot")+big(t,"5.3",22,unit="mm toe",extra="margin-top:auto"),"miss")
    body=(f'<div style="width:390px;height:844px;background:{t["bg"]};position:relative;overflow:hidden;{FONT}"><div style="height:58px"></div>{hdr("Practice",chipS())}'
          f'<div style="margin:12px 16px 0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:84px;gap:8px">{cells}</div>{tabbar2(0)}</div>')
    write("Phone2Practice.dc.html","iPhone v2 Practice with range strips",390,844,t,body)
phone_practice()

# ============ Phone Report ============
def phone_report():
    top=f'<div style="margin:12px 16px 0;display:flex;flex-direction:column;gap:8px">'
    top+=card(L("Total score")+f'<div style="display:flex;align-items:center;gap:12px;margin:2px 0 8px"><div style="width:84px;height:84px">{ring_score(79.6)}</div><div style="flex:1"><div style="font-size:12px;color:{t["muted"]};font-weight:600">Session of 24 putts</div><div style="font-size:13px;font-weight:700;margin-top:4px;color:{t["good"]}">+4.2 on last week</div></div></div>'+score_table(True),pad=12)
    top+='<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">'
    top+=status_cell(1,1,L("Face change")+f'<div style="flex:1;min-height:0;margin-top:4px">{score_bars(96.4,100,"Score","Consist.")}</div>',"good",extra="height:176px")
    top+=status_cell(1,1,L("Timing")+f'<div style="flex:1;min-height:0;margin-top:4px">{timing(300,130)}</div>',"near",extra="height:176px")
    top+='</div>'
    top+=reco("Arc of path is increased. Rotation relative to path is neutral.","Recommended","Face balanced")
    top+='</div>'
    body=(f'<div style="width:390px;height:844px;background:{t["bg"]};position:relative;overflow:hidden;{FONT}"><div style="height:58px"></div>{hdr("Report",f"""<div style="font-size:13px;font-weight:700;color:{t["accent"]}">Share</div>""")}{top}{tabbar2(2)}</div>')
    write("Phone2Report.dc.html","iPhone v2 session report",390,844,t,body)
phone_report()

# ============ Phone Replay ============
def phone_replay():
    stage=(f'<div style="margin:10px 16px 0;height:330px;border-radius:{t["r"]}px;background:#0B1511;border:1px solid {t["line"]};position:relative;overflow:hidden">'
           f'<div style="position:absolute;inset:0;padding:14px">{v_stroke(t,358,300,True).replace("preserveAspectRatio=\"xMidYMid meet\"","preserveAspectRatio=\"xMidYMid slice\"")}</div>'
           f'<div style="position:absolute;left:10px;top:10px;display:flex;gap:6px">'
           +''.join(f'<span style="height:28px;padding:0 10px;border-radius:14px;background:rgba(5,10,8,.78);border:1px solid {t["line"]};display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800"><span style="width:14px;height:4px;border-radius:2px;background:{c_}"></span>{n}</span>' for n,c_ in (("Open",OPEN),("Square",SQ),("Closed",CLOSED)))
           +f'</div><div style="position:absolute;right:10px;bottom:10px;height:30px;padding:0 10px;border-radius:15px;background:rgba(5,10,8,.78);border:1px solid {t["line"]};display:flex;align-items:center;font-size:12px;font-weight:800;color:{t["near"]}">Face 0.4° closed</div></div>')
    ctrl=f'<div style="margin:10px 16px 0;background:{t["card"]};border:1px solid {t["line"]};border-radius:{t["r"]}px;padding:12px">{scrubber()}<div style="display:flex;gap:6px;margin-top:10px;align-items:center">{speed_chips()}<span style="flex:1"></span>{play_btn("Play")}</div></div>'
    cells=status_cell(1,1,L("Face")+big(t,"0.4",22,unit="°",extra="margin-top:auto"),"good")+status_cell(1,1,L("Path")+big(t,"1.2",22,unit="°",extra="margin-top:auto"),"good")+status_cell(2,1,L("Impact spot")+f'<div style="margin-top:auto;font-size:13px;font-weight:800">5.3 mm toe</div>'+range_strip(-25,25,(-6,6),[(-5.3,SQ)],"toe","heel",170),"miss")
    grid=f'<div style="margin:10px 16px 0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:84px;gap:8px">{cells}</div>'
    body=(f'<div style="width:390px;height:844px;background:{t["bg"]};position:relative;overflow:hidden;{FONT}"><div style="height:58px"></div>{hdr("Replay",f"""<div style="font-size:13px;font-weight:700;color:{t["muted"]}">Putt 24 of 24</div>""")}{stage}{ctrl}{grid}{tabbar2(2)}</div>')
    write("Phone2Replay.dc.html","iPhone v2 replay with overlay",390,844,t,body)
phone_replay()

# ============ iPad analysis ============
def pad_analysis():
    W,H=1194,834
    side=sidebar(t,2)
    seg=tabs_row(["Direction","Roll","Pace","Summary"],0)
    left=card(L("Face rotation")+f'<div style="margin-top:6px">{triptych(520,130)}</div><div style="display:flex;gap:12px;margin-top:8px"><div style="flex:1;min-width:0">{L("Face angle")}{curves(300,120)}</div><div style="flex:1;min-width:0">{L("Rotation rate")}{curves(300,120,True)}</div></div>',pad=14,extra="flex:1;min-width:0")
    right=f'<div style="width:250px;display:flex;flex-direction:column;gap:12px">'+status_cell(1,1,L("Rotation rate")+f'<div style="flex:1;margin-top:6px">{score_bars(90,81,"Rate","Consist.")}</div>',"good",extra="height:210px")+reco("Rotation is moderate. Face is closing 2.5° before and after impact.","Recommended","Keep current head")+'</div>'
    def strip(n,v,lo,hi,z,m,ll,rr,ticks=None,st="good"):
        return status_cell(2,1,f'<div style="display:flex;justify-content:space-between;padding-right:18px">{L(n)}<span style="font-size:14px;font-weight:800">{v}</span></div><div style="margin-top:6px">{range_strip(lo,hi,z,m,ll,rr,420,ticks)}</div>',st,pad=12,extra="height:104px")
    strips=('<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px">'
      +strip("Rotation before impact","2.7° closing",-2,6,(2,3.6),[(2.7,SQ),(2.9,CLOSED),(2.4,OPEN)],"reduced","increased").replace("grid-column:span 2","grid-column:span 1")
      +strip("Rotation after impact","2.5° closing",-2,6,(2,3.6),[(2.5,SQ),(1.9,OPEN)],"reduced","increased").replace("grid-column:span 2","grid-column:span 1")
      +strip("Rate at impact","34.3 °/s closing",50,-100,(-20,-45),[(-34.3,SQ),(-40,CLOSED)],"reduced","increased",st="near").replace("grid-column:span 2","grid-column:span 1")
      +'</div>')
    main=(f'<div style="flex:1;min-width:0;padding:28px;box-sizing:border-box;display:flex;flex-direction:column;gap:14px"><div style="display:flex;align-items:center;justify-content:space-between;height:48px"><div style="font-size:34px;font-weight:800;letter-spacing:-.02em">Analysis</div>{seg}{chipS()}</div>'
          f'<div style="display:flex;gap:12px;min-height:0">{left}{right}</div>{strips}</div>')
    body=f'<div style="width:{W}px;height:{H}px;background:{t["bg"]};display:flex;overflow:hidden;{FONT}">{side}{main}</div>'
    write("Pad2Analysis.dc.html","iPad v2 analysis",W,H,t,body)
pad_analysis()

# ============ iPad picker ============
def pad_picker():
    W,H=1194,834
    D=build(t)
    base=ipad(t,[("tempo",2,2,None,""),("face",2,2,None,""),("ladder",2,2,None,"")],D,side=True)
    # picker modal
    def pt(n,v,sel,st=None,unit=""):
        bg=f'linear-gradient(135deg,{t["accent"]},#7BE8A8)' if sel else t["card2"]
        k=t["onacc"] if sel else t["ink"]
        m=f'<div style="font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:{k};opacity:.85">{n}</div><div style="font-size:24px;font-weight:800;color:{k};margin-top:auto">{v}<span style="font-size:12px;margin-left:3px;opacity:.8">{unit}</span></div>'
        dot=f'<span style="position:absolute;top:10px;right:10px;width:9px;height:9px;border-radius:5px;background:{t[st]}"></span>' if st and not sel else ''
        return f'<div style="height:78px;border-radius:16px;background:{bg};padding:10px 12px;box-sizing:border-box;display:flex;flex-direction:column;position:relative;border:1px solid {t["line"]}">{dot}{m}</div>'
    on=''.join(pt(*a) for a in (("Face at impact","0.4",True,None,"°"),("Face change","96.4",True,None,""),("Tempo","2.21",True,None,""),("Path","1.2",True,None,"°")))
    av=''.join(pt(n,v,False,st,u) for n,v,st,u in (("Rotation rate","34.3","near","°/s"),("Impact spot","5.3","miss","mm"),("Path arc","19.1","near","°/m"),("Attack","+0.4","good","°"),("Head steady","±4","good","mm"),("Backswing","620","good","ms"),("Forward","777","good","ms"),("Speed","1.9","good","m/s"),("Slope","1.8","good","°"),("Roll","93","good","%"),("Arc","6.2","good","°"),("Total score","79.6","near","")))
    tabs=tabs_row(["Face","Path","Roll","Pace","Impact","Score"],0)
    modal=(f'<div style="position:absolute;left:177px;top:96px;width:840px;height:640px;border-radius:28px;background:rgba(15,26,21,.94);border:1px solid {t["line"]};box-shadow:0 30px 80px rgba(0,0,0,.6);padding:22px 24px;box-sizing:border-box;display:flex;flex-direction:column;gap:14px;{FONT}">'
           f'<div style="display:flex;justify-content:space-between;align-items:center"><div style="font-size:22px;font-weight:800">Choose your tiles</div><div style="font-size:13px;color:{t["muted"]}">Tap to add. Hold to reorder. Highlighted tiles are on screen.</div></div>{tabs}'
           f'<div style="font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:{t["muted"]}">On screen (4)</div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">{on}</div>'
           f'<div style="font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:{t["muted"]}">Available (12)</div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">{av}</div>'
           f'<div style="margin-top:auto;display:flex;justify-content:center"><div style="height:46px;padding:0 36px;border-radius:23px;background:{t["accent"]};color:{t["onacc"]};font-size:15px;font-weight:800;display:flex;align-items:center;gap:8px">{icon("check",t["onacc"],20,3)}Done</div></div></div>')
    dim=f'<div style="position:absolute;inset:0;background:rgba(0,0,0,.55)"></div>'
    body=f'<div style="width:{W}px;height:{H}px;position:relative;overflow:hidden">{base}{dim}{modal}</div>'
    write("Pad2Picker.dc.html","iPad v2 tile picker",W,H,t,body)
pad_picker()

# ---- canvas ----
c=json.load(open('project/canvas.json'))
add=[("Kit2.dc.html",0,3870,1500,900,"v2 · Analytics components"),
 ("Phone2Practice.dc.html",0,4890,390,844,"iPhone v2 · Practice"),
 ("Phone2Report.dc.html",470,4890,390,844,"iPhone v2 · Report"),
 ("Phone2Replay.dc.html",940,4890,390,844,"iPhone v2 · Replay"),
 ("Pad2Analysis.dc.html",0,5854,1194,834,"iPad v2 · Analysis"),
 ("Pad2Picker.dc.html",1274,5854,1194,834,"iPad v2 · Tile picker")]
for f,x,y,w,h,ti in add:
    c["boards"][f]={"x":x,"y":y,"w":w,"h":h,"title":ti}
    if f not in c["order"]: c["order"].append(f)
c["notes"]["t4"]={"x":0,"y":3640,"text":"v2 · analytics language","kind":"title1","maxW":3742}
json.dump(c,open('project/canvas.json','w'),indent=1)
