from lib import *
def lum(h):
    h=h.lstrip('#'); r,g,b=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    f=lambda c: c/12.92 if c<=.03928 else ((c+.055)/1.055)**2.4
    return .2126*f(r)+.7152*f(g)+.0722*f(b)
def txt(h): return '#000' if lum(h)>.35 else '#fff'
W,H=1500,1010
t=C
def sw(h,name):
    return f'<div style="flex:1;min-width:0;height:64px;background:{h};border-radius:12px;padding:8px 10px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:flex-end;border:1px solid rgba(128,128,128,.25)"><div style="font-size:11px;font-weight:700;color:{txt(h)}">{name}</div><div style="font-size:11px;color:{txt(h)};opacity:.85">{h}</div></div>'
def palette(th,title,note):
    keys=[("bg","Ground"),("card","Tile"),("card2","Tile raised"),("accent","Accent"),("accent2","Accent 2"),("good","In range"),("near","Near"),("miss","Miss")]
    row=''.join(sw(th[k],n) for k,n in keys)
    return f'''<div style="background:#fff;border-radius:20px;padding:18px;border:1px solid #DCE3EA;display:flex;flex-direction:column;gap:12px">
<div style="display:flex;justify-content:space-between;align-items:baseline"><div style="font-size:20px;font-weight:800;color:#0E1A14">{title}</div><div style="font-size:13px;color:#55635B">{note}</div></div>
<div style="display:flex;gap:8px">{row}</div></div>'''
pal = palette(A,"A. Fairway (dark, green)","Evolves today's look. Inter. Radius 22.")+palette(B,"B. Studio (dark, violet and cyan)","Cooler, more energetic. Manrope. Radius 26.")+palette(C,"C. Daylight (light, pastel tiles)","Best outdoors in sun. DM Sans. Radius 24.")
# tile kit: sizes on a 4-col grid in theme A
t=A
def kit(label,cs,rs,inner,tt=A,w=None):
    return f'<div style="display:flex;flex-direction:column;gap:6px"><div style="font-size:12px;font-weight:700;color:#55635B">{label}</div>{inner}</div>'
def box(w,h,inner,tt=A,bg=None):
    return f'<div style="width:{w}px;height:{h}px;background:{bg or tt["card"]};border:1px solid {tt["line"]};border-radius:{tt["r"]}px;padding:12px;box-sizing:border-box;overflow:hidden;display:flex;flex-direction:column">{inner}</div>'
t=A
s11=box(96,96,lab(t,"Attack")+big(t,"+0.4",26,unit="°")+sub(t,"Up on ball"))
s21=box(204,96,f'<div style="display:flex;justify-content:space-between">{lab(t,"Last 12")}{pill(t,"9 of 12",t["good"],t["goodbg"])}</div><div style="flex:1;min-height:0;margin-top:6px">{v_bars(t,[.7,.9,.6,.95,.85,.4,.9,.8,.92,.7,.88,.96],[1,1,1,1,1,0,1,1,1,1,1,1],52)}</div>')
s12=box(96,204,lab(t,"Ladder")+big(t,"4",30,unit="/6")+'<div style="flex:1;min-height:0;margin-top:8px">'+v_ladder(t,3)+'</div>')
s22=box(204,204,lab(t,"Face to target")+'<div style="flex:1;min-height:0">'+v_face(t)+'</div>'+f'<div style="display:flex;align-items:baseline;justify-content:space-between">{big(t,"0.4°",30)}{pill(t,"Square",t["good"],t["goodbg"])}</div>')
s42=box(420,204,lab(t,"Stroke, top down")+'<div style="flex:1;min-height:0">'+v_stroke(t,300,120,False)+'</div>',tt=t)
s41=box(420,96,f'<div style="display:flex;justify-content:space-between;align-items:center"><div>{lab(t,"Roll")}{big(t,"93%",26)}</div><div style="width:200px">{v_roll(t)}</div></div>')
kitrow=f'''<div style="display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap">
{kit("1 x 1 · small",1,1,s11)}{kit("2 x 1 · wide",2,1,s21)}{kit("1 x 2 · tall",1,2,s12)}{kit("2 x 2 · large (favourite)",2,2,s22)}
<div style="display:flex;flex-direction:column;gap:18px">{kit("4 x 1 · banner",4,1,s41)}{kit("4 x 2 · hero",4,2,s42)}</div></div>'''
# visual specimens
sp=lambda l,i:f'<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-start"><div style="font-size:12px;font-weight:700;color:#55635B">{l}</div>{i}</div>'
def card(w,h,inner,tt): return f'<div style="width:{w}px;height:{h}px;background:{tt["card"]};border:1px solid {tt["line"]};border-radius:18px;padding:10px;box-sizing:border-box">{inner}</div>'
specs=''.join([
 sp("Tempo ring",card(120,120,v_tempo(A),A)),
 sp("Face gauge",card(180,120,v_face(A),A)),
 sp("Arc shape",card(120,70,v_arc(A),A)),
 sp("Trend line",card(150,70,v_spark(A,[3,4,4,5,5,4,6,7,6,8],A["accent"],130,50),A)),
 sp("Roll track",card(180,60,v_roll(A),A)),
 sp("Swing dots",card(190,50,v_dots(A,["ok","ok","bad","ok","near","ok","ok","ok","bad","ok","ok","ok"]),A)),
 sp("Slope",card(120,70,v_slope(A),A)),
 sp("Ladder",card(120,130,v_ladder(A,3),A)),
 sp("Tempo beat",card(160,60,v_meter(A),A)),
])
body=f'''<div style="width:{W}px;height:{H}px;background:#F3F6F9;box-sizing:border-box;padding:36px 40px;display:flex;flex-direction:column;gap:22px;font-family:'Inter',system-ui,sans-serif">
<div style="display:flex;flex-direction:column;gap:4px"><h1 style="margin:0;font-size:34px;letter-spacing:-.02em;color:#0E1A14">Putter Lab design kit</h1>
<div style="font-size:15px;color:#55635B">Three colour systems, one bento grid of tile sizes, and the shared visuals used in every screen.</div></div>
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px">{pal}</div>
<div style="display:flex;flex-direction:column;gap:10px"><div style="font-size:16px;font-weight:800;color:#0E1A14">Bento tile sizes (shown in Fairway)</div>
<div style="background:{A["bg"]};border-radius:20px;padding:20px">{kitrow}</div></div>
<div style="display:flex;flex-direction:column;gap:10px"><div style="font-size:16px;font-weight:800;color:#0E1A14">Tile visuals</div>
<div style="background:{A["bg"]};border-radius:20px;padding:20px;display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start">{specs}</div></div>
</div>'''
out=head("Putter Lab design kit",W,H,A,"")+body+"\n"+tail(W,H)
out=out.replace('<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"','<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"')
open('project/Main.dc.html','w').write(out)
import json
cv={"v":3,"createdOnFiles":{"v":1,"at":"2026-11-15T17:50:00Z"},"title":"Putter Lab: visual redesign options","launch":{"view":"canvas"},"pages":[],
"boards":{"Main.dc.html":{"x":0,"y":0,"w":W,"h":H,"title":"Design kit"}},"order":["Main.dc.html"],
"notes":{"t1":{"x":0,"y":-260,"text":"Putter Lab redesign","kind":"title1","maxW":1500}},"designSystems":[]}
json.dump(cv,open('project/canvas.json','w'),indent=1)
print(len(out))
