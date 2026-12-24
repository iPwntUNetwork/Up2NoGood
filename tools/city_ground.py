import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from citylib import *
import numpy as np,pickle
from collections import defaultdict,Counter
from shapely.geometry import Polygon,LineString,Point,box,shape,MultiLineString
from shapely.ops import unary_union,linemerge
from shapely import STRtree,prepare,constrained_delaunay_triangles
import gc
def polys(g):
    if g.is_empty: return []
    if g.geom_type=='Polygon': return [g]
    return [q for p in getattr(g,'geoms',[]) for q in polys(p)]
def lines(g):
    if g.is_empty: return []
    if g.geom_type in('LineString','LinearRing'): return [LineString(g)]
    return [q for p in getattr(g,'geoms',[]) for q in lines(p)]
B=pickle.load(open(CD+'bld.pkl','rb'));GROUND=B['GROUND'];WALK=B['WALK'];BL=B['BL'];B=None;gc.collect();print('loaded',flush=True)
solid=unary_union([Polygon(b['r'],b['h']).buffer(0) for b in BL if b['gnd'] and b['area']>12]).buffer(-.04)
rf=json.load(open(CD+'roads_slim.json'))['features'];print('roads',flush=True);g=defaultdict(list)
gc.collect()
while rf:
    f=rf.pop()
    if not f['geometry']: continue
    q=f['properties'];k=q['type'];mt=q['surfacematerial'] or ''
    for p in polys(shape(f['geometry'])):
        p=Polygon([P(*c[:2]) for c in p.exterior.coords],[[P(*c[:2]) for c in r.coords] for r in p.interiors]).buffer(0).simplify(.05)
        if not p.intersects(GROUND): continue
        if k in('Road Carriageway','Road Channel','Road Arterial'):
            c='road'
            if k=='Road Carriageway' and 'Pitcher' in mt: c='sett'
            elif 'Bluestone Paver' in mt: c='laneway'
            g[c].append(p)
        elif k=='Road Tram Formation': g['tram'].append(p)
        elif k=='Road Nature Strip': g['grass'].append(p)
        elif k=='Road Median': g['median'].append(p)
del rf
print({k:len(v) for k,v in g.items()})
U={}
for k in list(g):
    U[k]=unary_union(g.pop(k)).buffer(.12,quad_segs=2).buffer(-.08,quad_segs=2).simplify(.03);gc.collect();print(k,int(U[k].area),flush=True)
# lanes missing from the council layer
extra=[]
for e in W.values():
    t=e['tags'];h=t.get('highway')
    if h in('service','living_street','residential','unclassified','tertiary','secondary','primary') and not t.get('layer','0').startswith('-') and not t.get('tunnel') and not t.get('indoor') and t.get('service')!='parking_aisle':
        l=LineString(R(e['geometry']));w={'service':1.7,'living_street':2.2}.get(h,3.2+1.5*(h!='residential')*max(0,int(t.get('lanes','2')[:1])-2))
        if l.intersects(GROUND): extra.append(l.buffer(w,cap_style=2))
ex=unary_union(extra);allv=unary_union([U['road'],U['tram'],U['sett'],U['laneway']]).buffer(.06,quad_segs=2).buffer(-.05,quad_segs=2);ex=ex.difference(allv.buffer(.4)).difference(unary_union([U['median']]));ex=unary_union([p for p in polys(ex.buffer(-.8).buffer(.8)) if p.area>25]);print('extra lanes',int(ex.area))
V=unary_union([Polygon(p.exterior,[h for h in p.interiors if Polygon(h).area>5]) for p in polys(unary_union([allv,ex.buffer(.1)]).buffer(.05,quad_segs=2).buffer(-.05,quad_segs=2))]).intersection(GROUND).difference(solid)
grass=[]
for e in json.load(open(CD+'land.json'))['elements']:
    t=e.get('tags',{})
    if e['type']=='way' and e.get('geometry') and len(e['geometry'])>3 and (t.get('landuse') in('grass','flowerbed','meadow','village_green') or t.get('natural') in('scrub','grassland','wood') or t.get('leisure') in('garden','park')) and not t.get('level','0').startswith(('1','2','3')) and (not t.get('layer') or e['id']==62344161):  # the roundabout lawn carries a stray layer tag
        p=Polygon(R(e['geometry'])).buffer(0)
        if t.get('leisure') in('garden','park') and any(c in t.get('name','') for c in ('Square','Plaza','Forecourt')): continue
        if p.intersects(GROUND): grass.append(p)
paths=unary_union([LineString(R(e['geometry'])).buffer(1.6) for e in W.values() if e['tags'].get('highway') in('footway','path','pedestrian','cycleway') and not e['tags'].get('footway') in('sidewalk','crossing') and not e['tags'].get('tunnel') and not e['tags'].get('indoor') and LineString(R(e['geometry'])).intersects(GROUND)])
grass=unary_union(grass+[U['grass']]).difference(paths)
RL=pickle.load(open(CD+'rail.pkl','rb'));RA=RL['whole'];V=V.difference(RA);OPEN=GROUND.difference(solid).difference(RA);walk=OPEN.difference(V)   # the railway has its own ballast
L={'tram':U['tram'].intersection(V),'sett':U['sett'].difference(U['road']).difference(U['tram']).intersection(V)}
L['laneway']=U['laneway'].difference(unary_union([U['road'],U['tram'],L['sett']])).intersection(V)
L['road']=V.difference(unary_union(list(L.values())));L['grass']=grass.intersection(walk);L['foot']=walk.difference(grass);L['bal']=RL['area'].intersection(GROUND)
print({k:int(v.area) for k,v in L.items()},flush=True);del U,extra,ex,allv,grass,paths,OPEN;gc.collect()
TS=96;CELL=8
def tri(p,cell=CELL):
    out=[];prepare(p);a,b,c,d=p.bounds
    for i in range(int(a//cell),int(c//cell)+1):
        for j in range(int(b//cell),int(d//cell)+1):
            q=box(i*cell,j*cell,i*cell+cell,j*cell+cell)
            if p.contains(q): x,z=i*cell,j*cell;out+=[[(x,z),(x+cell,z+cell),(x+cell,z)],[(x,z),(x,z+cell),(x+cell,z+cell)]];continue
            if not p.intersects(q): continue
            for w in polys(p.intersection(q)):
                if w.area<.01: continue
                for t in polys(constrained_delaunay_triangles(w)):
                    c3=list(t.exterior.coords)[:3];A=(c3[1][0]-c3[0][0])*(c3[2][1]-c3[0][1])-(c3[2][0]-c3[0][0])*(c3[1][1]-c3[0][1]);out.append(c3 if A<0 else c3[::-1])
    return out
tiles=defaultdict(dict);nv=nt=0
for k,p in L.items():
    p=p.simplify(.04)
    a,b,c,d=p.bounds;ps=polys(p);tr=STRtree(ps)
    for i in range(int(a//TS),int(c//TS)+1):
        for j in range(int(b//TS),int(d//TS)+1):
            q=box(i*TS,j*TS,i*TS+TS,j*TS+TS);T=[]
            for m in tr.query(q):
                for w in polys(ps[m].intersection(q)): T+=tri(w)
            if not T: continue
            idx={};v=[];f=[]
            for t in T:
                for x,z in t:
                    kk=(round((x-i*TS)*100),round((z-j*TS)*100))
                    if kk not in idx: idx[kk]=len(v);v.append(kk)
                    f.append(idx[kk])
            tiles[(i,j)][k]=(v,f);nv+=len(v);nt+=len(f)//3
print('tiles',len(tiles),'verts',nv,'tris',nt)
kerb=defaultdict(list);bd=V.boundary.intersection(walk.buffer(.06)).difference(solid.buffer(.25)).difference(L['sett'].buffer(.3)).difference(GROUND.boundary.buffer(.5))
ls=lines(bd);ls=lines(linemerge(MultiLineString(ls)));ml=0;prepare(walk);wt=polys(walk);wtr=STRtree(wt)
inw=lambda x,z:any(wt[m].contains(Point(x,z)) for m in wtr.query(Point(x,z)))
for l in ls:
    l=l.simplify(.07)
    if l.length<.8: continue
    c=list(l.coords);a,b=c[0],c[1];LL=math.hypot(b[0]-a[0],b[1]-a[1])or 1;mx,mz=(a[0]+b[0])/2+(b[1]-a[1])/LL*.3,(a[1]+b[1])/2-(b[0]-a[0])/LL*.3
    if not inw(mx,mz): c=c[::-1]
    # split per tile
    cur=[c[0]];key=(int(c[0][0]//TS),int(c[0][1]//TS))
    for p in c[1:]:
        cur.append(p);k2=(int(p[0]//TS),int(p[1]//TS))
        if k2!=key: kerb[key].append(cur);cur=[p];key=k2
    if len(cur)>1: kerb[key].append(cur)
    ml+=l.length
print('kerb m',int(ml))
pickle.dump(dict(tiles=dict(tiles),kerb=dict(kerb),V=V,walk=walk,L=L,TS=TS,solid=solid),open(CD+'ground.pkl','wb'))
