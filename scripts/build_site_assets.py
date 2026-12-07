import json, base64, io, zipfile, shutil
from pathlib import Path
import numpy as np, pandas as pd
from PIL import Image, ImageDraw
W = Path("/private/tmp/claude-501/s/708852462749/scratchpad/work"); M = W/"model"; V = M/"v10"
OUT = Path("/Users/admin/Desktop/AlphaEarth-Seedling-Survival"); IMG = OUT/"assets/img"; DATA = OUT/"data"
meta = json.loads((M/"metadata.json").read_text()); b = meta["bounds"]
GW, GH = b[2]-b[0], b[3]-b[1]
per = json.loads((M/"perimeter.json").read_text()); polys = per["coordinates"]
COLORS = {"PIPO":("#FFF6D9","#FBBC04","#835400"),"CADE":("#FCECE7","#EA4335","#8C241B"),
          "PSME":("#E8F6EB","#34A853","#075629"),"PILA":("#E9F1FF","#4285F4","#173B91")}
def rgb(h): return np.array([int(h[i:i+2],16) for i in (1,3,5)],float)
def blend(a,c,f): return np.rint(rgb(a)*(1-f)+rgb(c)*f)
ramps = {}
for k,(pale,base,dark) in COLORS.items():
    mp=.53; ramps[k]=[blend(pale,base,(q/mp)**.65) if q<mp else blend(base,dark,(q-mp)/(1-mp)) for q in np.linspace(.04,.96,13)]
SW = 3200; SH = round(SW*GH/GW); s = SW/GW
def P(e,n): return ((e-b[0])*s, (b[3]-n)*s)
def mask_img():
    m = Image.new("L",(SW,SH),0); d=ImageDraw.Draw(m)
    for poly in polys:
        d.polygon([P(*p) for p in poly[0]], fill=255)
        for hole in poly[1:]: d.polygon([P(*p) for p in hole], fill=0)
    return m
def outline(im, width=5):
    d = ImageDraw.Draw(im)
    for poly in polys:
        for ring in poly: d.line([P(*p) for p in ring]+[P(*ring[0])], fill=(21,21,21,255), width=width, joint="curve")
terrain = Image.open(M/"terrain.png").convert("RGB").resize((SW,SH), Image.LANCZOS)
mask = mask_img()
cells = pd.read_csv(M/"prediction_tiles.csv"); cells["x"]=cells.x.round().astype(int); cells["y"]=cells.y.round().astype(int)
x0, y1 = cells.x.min(), cells.y.max(); nx = (cells.x.max()-x0)//200+1; ny=(y1-cells.y.min())//200+1
ci = ((cells.x-x0)//200).to_numpy(); ri = ((y1-cells.y)//200).to_numpy(); ins = cells.inside.to_numpy()
def save(im, name, width, q=86):
    im = im.convert("RGB") if im.mode!="RGBA" else im
    im.resize((width, round(im.height*width/im.width)), Image.LANCZOS).save(IMG/name, "WEBP", quality=q, method=6)
# species rasters
grid_bytes = {}
for k in COLORS:
    lay = np.zeros((ny,nx,4),np.uint8)
    band = np.minimum(np.floor(cells[k].to_numpy()*13).astype(int),12)
    cols = np.array(ramps[k],np.uint8)[band]
    lay[ri[ins],ci[ins],:3]=cols[ins]; lay[ri[ins],ci[ins],3]=255
    L = Image.fromarray(lay,"RGBA")
    # place grid on the frame
    left,top = P(x0-100, y1+100); L = L.resize((round(nx*200*s), round(ny*200*s)), Image.NEAREST)
    canvas = Image.new("RGBA",(SW,SH),(0,0,0,0)); canvas.paste(L,(round(left),round(top)))
    a = np.array(canvas); a[...,3] = np.minimum(a[...,3], np.array(mask)); canvas = Image.fromarray(a)
    im = terrain.convert("RGBA"); im.alpha_composite(canvas); outline(im); save(im, f"map-{k}.webp", 1600)
    g = np.full((ny,nx),255,np.uint8); g[ri[ins],ci[ins]] = np.rint(cells[k].to_numpy()[ins]*100).astype(np.uint8)
    grid_bytes[k]=g
# PCA map
pca = Image.open(V/"pca.png").convert("RGBA"); pw = round(263*200*s); ph = round(194*200*s)
pca = pca.resize((pw,ph), Image.NEAREST); canvas = Image.new("RGBA",(SW,SH),(0,0,0,0)); canvas.paste(pca,(0, SH-ph))
a=np.array(canvas); a[...,3]=np.minimum(a[...,3],np.array(mask)); canvas=Image.fromarray(a)
im = terrain.convert("RGBA"); im.alpha_composite(canvas); outline(im); save(im,"map-PCA.webp",1600)
im = terrain.convert("RGBA"); outline(im); save(im,"map-terrain.webp",1600)
# grid json for hover
blob = np.stack([grid_bytes[k] for k in COLORS]).tobytes()
json.dump({"species":list(COLORS),"nx":int(nx),"ny":int(ny),"x0":int(x0),"y1":int(y1),"cell":200,"bounds":b,
           "data":base64.b64encode(blob).decode()}, open(DATA/"grid.json","w"))
# planting sites
pl = pd.read_csv(M/"planting_units.csv",dtype={"suid":str}); sp=list(COLORS)
sh = pl[sp].div(pl[sp].sum(1),axis=0); peer=(sh.sum(0)-sh)/(len(sh)-1); dom=(sh/peer).idxmax(1)
sites=[{"x":round((r.x-b[0])/GW,5),"y":round((b[3]-r.y)/GH,5),"sp":dom[i],"n":{k:int(r[k]) for k in sp}} for i,r in pl.iterrows()]
json.dump(sites, open(DATA/"sites.json","w"))
pl.drop(columns=[]).to_csv(DATA/"planting_units.csv",index=False)
out = cells.assign(**{k:cells[k].round(4) for k in sp}); out.to_csv(DATA/"predictions_200m.csv",index=False)
# figure images
save(Image.open(V/"globe.png"),"globe.webp",800,90)
save(Image.open(V/"stack.png"),"stack.webp",460,92)
save(Image.open(V/"sphere.png"),"sphere.webp",760,90)
# numbers
scores = pd.read_json(M/"scores.json"); con = pd.read_json(M/"contrasts.json")
def row(f,spp="All species",metric="AUC",model="logit"):
    r=scores.loc[(scores.features==f)&(scores.species==spp)&(scores.metric==metric)&(scores.model==model)&(scores.cv=="spatial")].iloc[0]
    return [round(r.value,3),round(r.lo,3),round(r.hi,3)]
summ={"skill":{f:row(f) for f in ["Embeddings","Embeddings + topography","Topography","Species + age only"]},
      "species":{n:row("Embeddings",n) for n in ["Ponderosa pine","Incense cedar","Douglas-fir","Sugar pine"]},
      "d2":row("Embeddings",metric="D2")}
d=con.query("model=='logit' and cv=='spatial' and metric=='AUC' and species=='All species' and comparison=='Embeddings vs topography'").iloc[0]
summ["gain"]=[round(d.delta,3),round(d.delta_lo,3),round(d.delta_hi,3)]
with zipfile.ZipFile("/Users/admin/Desktop/AGU 2026/AGU Replanting/Working files/outputs_alphaearth_survival.zip") as z:
    def t(fn):
        p=next(e for e in z.namelist() if e.endswith("/"+fn)); return pd.read_csv(z.open(p))
    sens=t("sensitivity_primary.csv").set_index("subset"); imp=t("grouped_permutation_importance.csv").set_index("Unnamed: 0"); tes=t("alphaearth_vs_tessera.csv")
summ["robust"]={k:[round(sens.loc[k,"AUC_aef_topo"],3),round(sens.loc[k,"AUC_topo"],3)] for k in sens.index}
summ["importance"]={k:round(imp.loc[k,"mean_drop_AUC"],3) for k in imp.index}
pr=tes.query("features=='Embeddings' and model=='xgb' and cv=='spatial' and species=='All species' and metric=='AUC'")
summ["tessera"]={e:round(v,3) for e,v in zip(pr.embedding,pr.value)}
summ["meta"]=meta
print(json.dumps(summ,indent=1))
shutil.copy("/Users/admin/Desktop/AGU26-GC23I-0795-AlphaEarth-Poster-v10.pdf", OUT/"poster/AGU26-GC23I-0795-AlphaEarth-poster.pdf")
for p in ["roberge","jackson"]: shutil.copy(W.parent/f"ref/assets/img/team/{p}.jpg", IMG/f"team/{p}.jpg")
