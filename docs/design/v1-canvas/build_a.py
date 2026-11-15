from tiles import *
t=A
D=build(t,hero_bg=True,hero_ink="#04170D")
D=build(t)
# hero with green gradient
def hero_a(cs,rs):
    return (f'<div style="display:flex;justify-content:space-between;align-items:flex-start">{lab(t,"Last putt","#04170D","opacity:.8")}{pill(t,"Short by 7%","#04170D","rgba(4,23,13,.14)")}</div>'
            f'<div style="display:flex;align-items:flex-end;gap:10px;margin-top:4px">{big(t,"93%",54,"#04170D")}<div style="font-size:13px;font-weight:700;color:#04170D;padding-bottom:7px">of the roll to the hole</div></div>'
            f'<div style="margin-top:auto">{v_roll(dict(t,track="rgba(4,23,13,.25)",accent="#04170D",ink="#04170D",bg="#7BE8A8"))}</div>'
            f'<div style="font-size:12px;font-weight:700;color:#04170D;margin-top:6px">Face 0.4° closed · Path 1.2° out to in</div>')
D["hero"]=hero_a
grad="background:linear-gradient(135deg,#34D27B,#7BE8A8);border:none;"
L=[("hero",4,2,"linear-gradient(135deg,#34D27B,#8DEFB4)","border:none;"),
 ("tempo",2,2,None,""),("face",2,2,None,""),
 ("attack",1,1,None,""),("head",1,1,None,""),("path",1,1,None,""),("inrange",1,1,None,""),
 ("bars",4,1,None,""),
 ("slope",2,1,None,""),("arc",2,1,None,""),
 ("trend",2,1,t["card2"],""),("metro",2,1,None,"")]
# 2+2+1+1+1+1 = rows: hero2, tempo/face2, 1x1 row1, bars1, slope/arc1 = 7 ; trend/metro would be row 8 -> drop
L=L[:10]
body=phone(t,L,D=D)
write("PhoneA.dc.html","iPhone option A, Fairway",390,844,t,body)
