from tiles import *
import json
t=A; D=build(t)
def hero_a(cs,rs):
    k="#04170D"
    return (f'{lab(t,"Last putt",k,"opacity:.8")}<div style="margin-top:4px">{big(t,"93%",54,k)}</div>'
            f'<div style="margin-top:auto">{v_roll(dict(t,track="rgba(4,23,13,.25)",accent=k,ink=k,bg="#7BE8A8"))}</div>')
D["hero"]=hero_a
def ctl(star, size):
    seg=''.join(f'<span style="width:26px;height:26px;border-radius:13px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;{"background:"+t["accent"]+";color:"+t["onacc"] if s==size else "color:"+t["ink"]}">{s}</span>' for s in ("S","M","L"))
    st=icon("star",t["near"] if star else t["ink"],16,2).replace('fill="none"','fill="%s"'%(t["near"] if star else "none"),1)
    return (f'<div style="position:absolute;right:6px;bottom:6px;display:flex;align-items:center;gap:2px;padding:2px;border-radius:15px;background:rgba(5,10,8,.82);border:1px solid {t["line"]}">'
            f'<button aria-label="Favourite" style="all:unset;width:26px;height:26px;display:flex;align-items:center;justify-content:center;border-radius:13px">{st}</button>{seg}</div>'
            f'<div style="position:absolute;left:6px;top:6px;width:26px;height:26px;border-radius:13px;background:rgba(5,10,8,.82);border:1px solid {t["line"]};display:flex;align-items:center;justify-content:center">{icon("drag",t["ink"],16,2)}</div>')
def edcell(cs,rs,name,bg,ex,star,size):
    c=cell(t,cs,rs,D[name](cs,rs)+ctl(star,size),bg,"position:relative;outline:2px dashed "+t["accent"]+";outline-offset:-2px;"+ex)
    return c
cells=''.join([
 edcell(4,2,"hero","linear-gradient(135deg,#34D27B,#8DEFB4)","border:none;",True,"L"),
 edcell(2,2,"tempo",None,"",False,"M"),
 edcell(2,2,"face",None,"",True,"M"),
])
tray_items=[("Attack","attack"),("Head","head"),("Path","path"),("Speed","speed"),("Slope","slope"),("Arc","arc")]
chips=''.join(f'<div style="flex:none;height:64px;width:92px;border-radius:16px;background:{t["card2"]};border:1px solid {t["line"]};padding:8px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between"><div style="font-size:12px;font-weight:700;color:{t["ink"]}">{n}</div><div style="display:flex;align-items:center;gap:4px;font-size:11px;font-weight:700;color:{t["accent"]}">{icon("plus",t["accent"],12,3)}Add</div></div>' for n,_ in tray_items)
tray=(f'<div style="position:absolute;left:0;right:0;bottom:0;height:176px;background:{t["glass"]};border-top:1px solid {t["line"]};border-radius:28px 28px 0 0;backdrop-filter:blur(24px);padding:14px 16px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px">'
      f'<div style="display:flex;justify-content:space-between;align-items:center"><div style="font-size:15px;font-weight:800;color:{t["ink"]}">Tiles</div><div style="font-size:12px;color:{t["muted"]}">Hold and drag to move. S, M, L sets size.</div></div>'
      f'<div style="display:flex;gap:8px;overflow:hidden">{chips}</div>'
      f'<div style="display:flex;gap:8px"><div style="flex:1;height:44px;border-radius:22px;border:1px solid {t["line"]};display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;color:{t["ink"]}">Reset layout</div><div style="flex:1;height:44px;border-radius:22px;background:{t["accent"]};display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:800;color:{t["onacc"]}">Done</div></div></div>')
hdr=f'<div style="display:flex;align-items:center;justify-content:space-between;height:44px;margin:0 16px"><div style="font-size:30px;font-weight:800;letter-spacing:-.02em;color:{t["ink"]}">Edit tiles</div><div style="font-size:13px;font-weight:700;color:{t["accent"]}">Favourites are large</div></div>'
body=(f'<div style="width:390px;height:844px;background:{t["bg"]};position:relative;overflow:hidden;font-family:\'{t["font"]}\',system-ui,sans-serif;color:{t["ink"]}"><div style="height:58px"></div>{hdr}'
      f'<div style="margin:12px 16px 0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:84px;gap:8px">{cells}</div>{tray}</div>')
write("PhoneEdit.dc.html","iPhone tile editing",390,844,t,body)
c=json.load(open('project/canvas.json'))
c["boards"]["PhoneEdit.dc.html"]={"x":1410,"y":1330,"w":390,"h":844,"title":"iPhone · Edit tiles"}
c["order"].append("PhoneEdit.dc.html")
json.dump(c,open('project/canvas.json','w'),indent=1)
