"""skyline towers beyond the ground limit, market sheds and canopies -> data/city/extra.json"""
import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from citylib import *
import pickle,numpy as np
r2=lambda v:round(float(v),2)
from shapely.geometry import box
from shapely.geometry import Polygon,Point
from shapely import prepare
B=pickle.load(open(CD+'bld.pkl','rb'));z=np.load(CD+'dtm.npz');d=z['d'];X0,Z0=int(z['x0']),int(z['z0']);md=np.load(CD+'surf.npz')['md']
G=B['GROUND'];prepare(G);r1=lambda p:[round(p[0],1),round(p[1],1)];sky=[];can=[]
def ht(t):
    try: return float((t.get('height') or '0').split()[0].replace('m','')) or 3.5*float(t.get('building:levels',0))
    except: return 0
parts=[(w,Polygon(R(w['geometry'])).buffer(0)) for w in W.values() if 'building:part' in w['tags'] and w.get('geometry') and len(w['geometry'])>3 and ht(w['tags'])>70]
for w in W.values():
    t=w['tags'];g=w.get('geometry')
    if not g or len(g)<4: continue
    q=R(g);p=Polygon(q).buffer(0)
    if p.geom_type!='Polygon' or p.area<60: continue
    h=ht(t)
    if (t.get('building') or 'building:part' in t) and h>(52 if p.distance(G)<300 else 75) and not G.intersects(p.centroid) and p.distance(G)<1300 and not(-420<p.centroid.x<120 and -110<p.centroid.y<180):
        if t.get('building') and any(a.intersects(p) and a.intersection(p).area>.25*p.area for w2,a in parts if w2 is not w): continue
        sky.append([[r1(a) for a in p.simplify(1.2).exterior.coords[:-1]],round(h),w['id']%997])
    if t.get('building')=='roof' and G.intersects(p.centroid) and w['id']not in(46141784,275168193):
        i=int(p.centroid.x-X0);j=int(p.centroid.y-Z0);v=md[max(0,j-1):j+2,max(0,i-1):i+2];b=float(d[j,i]);s=float(np.nanmedian(v))-Y0-b if np.isfinite(v).any() else 0
        s=s if 2.6<s<30 else 5;can.append([[r1(a) for a in p.simplify(.4).exterior.coords[:-1]],round(5.6 if 'Shed' in t.get('name','') else min(s,20 if w['id'] in(271033043,271033044) else 9),1),t.get('name','')])
# building sites at the north end of Elizabeth Street: a gravel yard cut into 4 m cells, and the hoarding line round it
wk=pickle.load(open(CD+'ground.pkl','rb'))['walk'];site=[]
for w in list(W.values()):
    if w['tags'].get('landuse')=='construction' and w.get('geometry') and len(w['geometry'])>3:
        p=Polygon(R(w['geometry'])).buffer(0);c=p.centroid
        if -420<c.x<-200 and -2075<c.y<-1880: site.append(p)
from shapely.ops import unary_union
site=unary_union(site).buffer(.5).buffer(-.5).intersection(G).intersection(wk.buffer(-.9)).buffer(-.6).buffer(.6).simplify(.25);con=[]
for p in getattr(site,'geoms',[site]):
    if p.area<150: continue
    a,b,c,d=p.bounds;cells=[]
    for i in range(int(a//4),int(c//4)+1):
        for j in range(int(b//4),int(d//4)+1):
            q=p.intersection(box(i*4,j*4,i*4+4,j*4+4))
            for k in getattr(q,'geoms',[q]):
                if k.geom_type=='Polygon' and k.area>.05: cells.append([[r2(u),r2(v)] for u,v in k.convex_hull.exterior.coords[:-1]])
    con.append(dict(r=[[r2(u),r2(v)] for u,v in p.exterior.coords[:-1]],c=cells));print('site',int(p.area),[round(v) for v in p.bounds],len(cells))
json.dump(dict(sky=sky,can=can,con=con),open(CD+'extra.json','w'));print('sky',len(sky),'canopies',len(can),[(c[1],c[2]) for c in can])
