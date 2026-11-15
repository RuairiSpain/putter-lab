from ipad import *
# ---- A ----
t=A; D=build(t)
def hero_a(cs,rs):
    k="#04170D"
    return (f'<div style="display:flex;justify-content:space-between;align-items:flex-start">{lab(t,"Last putt",k,"opacity:.8")}{pill(t,"Short by 7%",k,"rgba(4,23,13,.14)")}</div>'
            f'<div style="display:flex;align-items:flex-end;gap:12px;margin-top:6px">{big(t,"93%",72,k)}<div style="font-size:15px;font-weight:700;color:{k};padding-bottom:10px">of the roll to the hole</div></div>'
            f'<div style="margin-top:auto">{v_roll(dict(t,track="rgba(4,23,13,.25)",accent=k,ink=k,bg="#7BE8A8"))}</div>'
            f'<div style="font-size:13px;font-weight:700;color:{k};margin-top:8px">Face 0.4° closed · Path 1.2° out to in</div>')
D["hero"]=hero_a
L=[("hero",3,2,"linear-gradient(135deg,#34D27B,#8DEFB4)","border:none;"),("stroke",3,2,None,""),
 ("tempo",2,2,None,""),("face",2,2,None,""),("ladder",2,2,None,""),
 ("attack",1,1,None,""),("head",1,1,None,""),("path",1,1,None,""),("speed",1,1,None,""),("inrange",1,1,None,""),("arc",1,1,None,"")]
write("PadA.dc.html","iPad option A, Fairway",1194,834,t,ipad(t,L,D,side=True))
# ---- B ----
t=B; D=build(t)
def hero_b(cs,rs):
    w="#fff"
    return (f'<div style="display:flex;justify-content:space-between;align-items:flex-start">{lab(t,"Last putt",w,"opacity:.9")}{pill(t,"Short by 7%","#fff","rgba(255,255,255,.22)")}</div>'
            f'<div style="margin-top:14px">{big(t,"93%",84,w)}</div><div style="font-size:15px;font-weight:700;color:{w};margin-top:6px">of the roll to the hole</div>'
            f'<div style="margin-top:auto">{v_roll(dict(t,track="rgba(255,255,255,.3)",accent="#fff",ink="#fff",bg="rgba(20,10,60,.55)"))}</div>'
            f'<div style="font-size:13px;font-weight:700;color:{w};margin-top:8px">Face 0.4° closed · Path 1.2° out to in</div>')
D["hero"]=hero_b
L=[("hero",2,3,"linear-gradient(150deg,#7C5CFF 0%,#4F6FE8 55%,#0B7EA8 100%)","border:none;box-shadow:0 12px 34px rgba(124,92,255,.35);"),
 ("stroke",4,2,None,""),("tbars",2,1,None,""),("trend",2,1,None,""),
 ("tempo",2,2,None,""),("face",2,2,None,""),
 ("attack",1,1,t["card2"],""),("head",1,1,t["card2"],""),("path",1,1,t["card2"],""),("inrange",1,1,t["card2"],"")]
write("PadB.dc.html","iPad option B, Studio",1194,834,t,ipad(t,L,D,side=False,rowh=128,bgstyle=f'background:radial-gradient(90% 70% at 85% 0%,#1d1740 0%,{t["bg"]} 60%);'))
# ---- C ----
t=C; D=build(t)
def hero_c(cs,rs):
    k="#0E1A14"
    return (f'{lab(t,"Last putt",k,"opacity:.75")}<div style="margin-top:8px">{big(t,"93%",64,k)}</div><div style="font-size:14px;font-weight:700;color:#0B5B38;margin-top:4px">Short by 7%</div>'
            f'<div style="margin-top:auto">{v_roll(dict(t,track="rgba(14,26,20,.18)"))}</div><div style="font-size:12px;font-weight:600;color:{k};margin-top:8px">Face 0.4° closed</div>')
D["hero"]=hero_c
L=[("hero",2,2,t["mint"],"border:none;"),("tempo",2,2,t["lilac"],"border:none;"),("face",2,2,t["sky"],"border:none;"),
 ("ladder",2,2,t["peach"],"border:none;"),("stroke",4,2,t["card"],""),
 ("attack",1,1,t["card"],""),("head",1,1,t["card"],""),("path",1,1,t["card"],""),("speed",1,1,t["card"],""),("metro",2,1,t["card"],"")]
write("PadC.dc.html","iPad option C, Daylight",1194,834,t,ipad(t,L,D,side=True))
c=json.load(open('project/canvas.json'))
for k,x,ti in (("PadA",0,"iPad A · Fairway"),("PadB",1274,"iPad B · Studio"),("PadC",2548,"iPad C · Daylight")):
    c["boards"][k+".dc.html"]={"x":x,"y":2574,"w":1194,"h":834,"title":ti}
    c["order"].append(k+".dc.html")
c["notes"]["t3"]={"x":0,"y":2340,"text":"iPad options","kind":"title1","maxW":3742}
json.dump(c,open('project/canvas.json','w'),indent=1)
