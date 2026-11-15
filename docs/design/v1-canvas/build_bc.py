from tiles import *
import json
# ---------- B ----------
t=B
D=build(t)
def hero_b(cs,rs):
    w="#fff"
    return (f'<div style="display:flex;justify-content:space-between;align-items:flex-start">{lab(t,"Last putt",w,"opacity:.85")}{pill(t,"Short by 7%","#fff","rgba(255,255,255,.22)")}</div>'
            f'<div style="display:flex;align-items:flex-end;gap:10px;margin-top:4px">{big(t,"93%",54,w)}<div style="font-size:13px;font-weight:700;color:{w};padding-bottom:7px;opacity:.9">of the roll to the hole</div></div>'
            f'<div style="margin-top:auto">{v_roll(dict(t,track="rgba(255,255,255,.3)",accent="#fff",ink="#fff",bg="rgba(20,10,60,.55)"))}</div>'
            f'<div style="font-size:12px;font-weight:700;color:{w};margin-top:6px;opacity:.95">Face 0.4° closed · Path 1.2° out to in</div>')
D["hero"]=hero_b
L=[("hero",4,2,"linear-gradient(120deg,#7C5CFF 0%,#5B8CFF 55%,#22D3EE 100%)","border:none;box-shadow:0 10px 30px rgba(124,92,255,.35);"),
 ("face",2,2,None,""),("tbars",2,1,None,""),("trend",2,1,None,""),
 ("attack",1,1,t["card2"],""),("head",1,1,t["card2"],""),("path",1,1,t["card2"],""),("inrange",1,1,t["card2"],""),
 ("bars",4,1,None,""),
 ("arc",2,1,None,""),("slope",2,1,None,"")]
body=phone(t,L,D=D,bgstyle=f'background:radial-gradient(120% 60% at 80% 0%,#1d1740 0%,{t["bg"]} 60%);')
write("PhoneB.dc.html","iPhone option B, Studio",390,844,t,body)
# ---------- C ----------
t=C
D=build(t)
def hero_c(cs,rs):
    k="#0E1A14"
    return (f'{lab(t,"Last putt",k,"opacity:.75")}'
            f'<div style="margin-top:6px">{big(t,"93%",46,k)}</div><div style="font-size:12px;font-weight:700;color:#0B5B38;margin-top:2px">Short by 7%</div>'
            f'<div style="margin-top:auto">{v_roll(dict(t,track="rgba(14,26,20,.18)"))}</div>'
            f'<div style="font-size:11px;font-weight:600;color:{k};margin-top:6px;opacity:.85">Face 0.4° closed</div>')
D["hero"]=hero_c
tc=lambda k:t[k]
L=[("hero",2,2,tc("mint"),"border:none;"),("tempo",2,2,tc("lilac"),"border:none;"),
 ("face",2,2,tc("sky"),"border:none;"),("ladder",2,2,tc("peach"),"border:none;"),
 ("attack",1,1,tc("card"),""),("head",1,1,tc("card"),""),("path",1,1,tc("card"),""),("speed",1,1,tc("card"),""),
 ("bars",4,1,tc("card"),""),
 ("trend",2,1,tc("card"),""),("metro",2,1,tc("card"),"")]
body=phone(t,L,D=D)
write("PhoneC.dc.html","iPhone option C, Daylight",390,844,t,body)
c=json.load(open('project/canvas.json'))
for k,x,ti in (("PhoneB",470,"iPhone B · Studio"),("PhoneC",940,"iPhone C · Daylight")):
    c["boards"][k+".dc.html"]={"x":x,"y":1330,"w":390,"h":844,"title":ti}
    c["order"].append(k+".dc.html")
json.dump(c,open('project/canvas.json','w'),indent=1)
