"""sort the map data by kind and keep only what the tiles need -> roads.pkl rail.pkl cover.pkl points.pkl"""
from metrolib import *
import shapely
from shapely.geometry import Polygon,LineString,box
from shapely.ops import unary_union,polygonize
from shapely import STRtree
from collections import Counter
N=pickle.load(open(MD+'net.pkl','rb'));tiles=N['tiles'];TT=set(tiles);o=Osm()
B=pickle.load(open(CD+'bld.pkl','rb'));GROUND=B['GROUND'].union(B['core_all'])
near=set((i+a,j+b) for i,j in tiles for a in(-1,0,1) for b in(-1,0,1))
def touch(p):
    if p is None or len(p)<2: return False
    x0,z0=p.min(0);x1,z1=p.max(0);i0,i1,j0,j1=int(x0//TS),int(x1//TS),int(z0//TS),int(z1//TS)
    if (i1-i0+1)*(j1-j0+1)>400: return True
    return any((i,j) in near for i in range(i0,i1+1) for j in range(j0,j1+1))
D3=lambda p:[(float(a),float(b)) for a,b in p]
WID={'motorway':11,'trunk':10.5,'primary':12,'secondary':11,'tertiary':10,'unclassified':8,'residential':7.4,'living_street':6,'service':4,'pedestrian':6,'motorway_link':6,'trunk_link':6,'primary_link':5.5,'secondary_link':5.5,'tertiary_link':5,'busway':7,'track':3,'footway':1.8,'path':1.6,'cycleway':2.4,'steps':2.2}
CLS={'motorway':0,'trunk':1,'primary':1,'secondary':2,'tertiary':3,'unclassified':4,'residential':4,'living_street':4,'service':5,'pedestrian':7,'motorway_link':0,'trunk_link':1,'primary_link':1,'secondary_link':2,'tertiary_link':3,'busway':5,'track':8,'footway':6,'path':6,'cycleway':6,'steps':6}
roads=[];C0=Counter()
for i,t in o.tags.items():
    h=t.get('highway')
    if h not in WID or t.get('area')=='yes': continue
    if t.get('footway') in('sidewalk','crossing','link','traffic_island') or t.get('tunnel') in('yes','building_passage') or t.get('covered')=='yes' or t.get('location')=='underground': continue
    try: ly=int(float(t.get('layer','0')))
    except: ly=0
    if ly<0 and h in('footway','steps','path'): continue
    if t.get('service') in('parking_aisle','drive-through') and 0: continue
    p=o.xy(i)
    if not touch(p): continue
    w=WID[h];one=t.get('oneway')=='yes'
    try: la=float(t['lanes'])
    except: la=0
    if h not in('footway','path','cycleway','steps','service','track','pedestrian'):
        if la: w=max(w if la<=2 and h in('residential','unclassified') else 0,la*3.3+(1.2 if la>1 or one else .8)); 
        elif one: w=min(w,7.2)
    try: w=min(40,max(1.2,float(str(t['width']).replace('m','').strip())))
    except: pass
    if t.get('service')=='alley': w=min(w,3.4)
    if t.get('service')=='driveway': w=min(w,2.8)
    roads.append(dict(id=i,p=D3(p),c=CLS[h],w=w,n=t.get('name') or '',one=int(one),br=t.get('bridge') not in(None,'no'),lay=ly,sv=t.get('service') or '',foot=t.get('footway') or ''));C0[h]+=1
print('roads',len(roads),C0)
rail=[]
for i,t in o.tags.items():
    r=t.get('railway')
    if r not in('rail','tram','light_rail','subway'): continue
    p=o.xy(i)
    if not touch(p): continue
    rail.append(dict(id=i,p=D3(p),k='tram' if r=='tram' else 'rail',main=i in N['train'] or i in N['tram'],br=t.get('bridge') not in(None,'no'),tu=t.get('tunnel') not in(None,'no') or t.get('covered')=='yes' or t.get('location')=='underground',cut=t.get('cutting') not in(None,'no') or str(t.get('layer','0')).startswith('-'),sv=t.get('service') or '',el=t.get('electrified') not in(None,'no'),n=t.get('name') or ''))
print('rail',len(rail),Counter(r['k'] for r in rail))
def kind(t):
    a,b,c,d,e=t.get('landuse'),t.get('leisure'),t.get('natural'),t.get('amenity'),t.get('waterway')
    if c=='water' or b=='swimming_pool' or e in('riverbank','dock') or a in('basin','reservoir'): return 9
    if c in('sand','beach'): return 8
    if b in('pitch','track'): return {'tennis':7,'basketball':7,'netball':7,'skateboard':7}.get((t.get('sport') or '').split(';')[0],5)
    if d=='parking' or t.get('highway')=='pedestrian' or t.get('aeroway'): return 6 if d=='parking' else 7
    if a=='railway': return 3
    if c in('wood','scrub','heath') or a=='forest': return 4
    if a in('grass','meadow','recreation_ground','cemetery','village_green','farmland','orchard','vineyard','allotments','greenfield') or b in('park','garden','golf_course','nature_reserve','dog_park','playground','recreation_ground','common') or c in('grassland','wetland'): return 2
    if a in('retail','commercial','industrial','construction','brownfield','farmyard','depot','port') or d in('hospital','university','marketplace','fuel') : return 1
    if d in('school','college','kindergarten') or b=='sports_centre': return 10
    if t.get('man_made') in('pier','breakwater') and t.get('area','')!='no': return 7
    return None
cover=[];zone=[];cnt=Counter();plats=[]
def add(g,t):
    if t.get('public_transport')=='platform' or t.get('railway')=='platform': plats.append((g,t));return
    k=kind(t)
    if k is None or t.get('location')=='underground': return
    if t.get('landuse') in('retail','commercial','industrial'): zone.append((t['landuse'],g))
    a=g.area
    if a<25 or (t.get('leisure')=='swimming_pool' and a<18): return
    cover.append((k,g,t.get('leisure') or t.get('landuse') or t.get('natural') or '',t.get('sport') or '',t.get('name') or ''));cnt[k]+=1
for i,t in o.tags.items():
    if t.get('highway') and t['highway']!='pedestrian' or (t.get('railway') and t['railway']!='platform'): continue
    if t.get('amenity') in('parking_space','bench','bicycle_parking','trolley_bay'): continue
    p=o.xy(i)
    if p is None or not touch(p): continue
    if len(p)>3 and np.allclose(p[0],p[-1]):
        try: g=Polygon(p).buffer(0)
        except: continue
        add(g,t)
    elif t.get('railway')=='platform' or t.get('public_transport')=='platform': plats.append((LineString(p),t))
rel=0
for rid,t,m in o.rels:
    if t.get('type')!='multipolygon' or kind(t) is None and t.get('railway')!='platform' and t.get('public_transport')!='platform': continue
    ou=[];inn=[]
    for ty,r,ro in m:
        if ty!='w': continue
        p=o.xy(r)
        if p is None: continue
        (inn if ro=='inner' else ou).append(LineString(p))
    if not ou or not any(touch(np.array(l.coords)) for l in ou): continue
    g=unary_union(list(polygonize(unary_union(ou))));
    if g.is_empty: # cut by the edge of the extract: close it
        q=[l for l in ou if len(l.coords)>3];g=unary_union([Polygon(l.coords).buffer(0) for l in q]) if q else g
    if inn:
        h=unary_union(list(polygonize(unary_union(inn))))
        if not h.is_empty: g=g.difference(h)
    if not g.is_empty: add(g,t);rel+=1
# the bay: sea side of the coastline (land is on the left of the way)
tb=unary_union([box(i*TS,j*TS,(i+1)*TS,(j+1)*TS) for i,j in tiles]);ext=box(*tb.bounds).buffer(3000)
cl=[LineString(o.xy(i)) for i,t in o.tags.items() if t.get('natural')=='coastline' and o.xy(i) is not None]
from shapely.ops import linemerge
cm=lines(linemerge(cl));cm=sorted(cm,key=lambda l:-l.length);print('coast',[round(l.length) for l in cm[:8]])
faces=list(polygonize(unary_union([ext.exterior]+[l.intersection(ext) for l in cm])));sea=[]
ct=STRtree(cl)
for f in faces:
    if f.area<200: continue
    v=0
    for k in ct.query(f.boundary):
        l=cl[k];q=np.array(l.coords);d=q[1:]-q[:-1];L=np.hypot(*d.T);w=int(np.argmax(L));m=(q[w]+q[w+1])/2;d=d[w]/max(L[w],1e-6)
        # map z grows south: left of travel is (dz,-dx)
        s=shapely.Point(m[0]-d[1]*1.0,m[1]+d[0]*1.0)
        if f.boundary.distance(shapely.Point(m))<.5: v+=1 if f.contains(s) else -1
    if v>0: sea.append(f)
print('sea faces',len(faces),len(sea),sum(f.area for f in sea)/1e6)
for f in sea: cover.append((9,f,'sea','',''))
print('cover',cnt,'relations',rel,'platforms',len(plats))
# split big things by tile now, minus the detailed city
out={}
g=[c[1] for c in cover];tr=STRtree(g);
for n,(i,j) in enumerate(tiles):
    b=box(i*TS,j*TS,(i+1)*TS,(j+1)*TS);b2=b.difference(GROUND) if b.intersects(GROUND) else b
    if b2.is_empty: continue
    l=[]
    for k in tr.query(b2):
        c=cover[k]
        try: q=c[1].intersection(b2)
        except Exception: q=c[1].buffer(0).intersection(b2)
        for p in polys(q):
            if p.area>12: l.append((c[0],p.simplify(.6 if c[0] not in(5,7) else .3),c[2],c[3]))
    out[(i,j)]=l
pickle.dump(out,open(MD+'cover.pkl','wb'));pickle.dump([(k,g) for k,g in zone],open(MD+'zone.pkl','wb'))
pickle.dump(roads,open(MD+'roads.pkl','wb'));pickle.dump(rail,open(MD+'rail.pkl','wb'));pickle.dump(plats,open(MD+'plats.pkl','wb'))
pts=[(x,z,t) for x,z,t in o.pts if (int(x//TS),int(z//TS)) in near];
for i,t in o.tags.items():
    if t.get('railway') in('station','halt') or (t.get('public_transport')=='station' and t.get('train')=='yes'):
        p=o.xy(i)
        if p is not None and touch(p): c=(p.min(0)+p.max(0))/2;pts.append((float(c[0]),float(c[1]),{**t,'railway':t.get('railway','station')}))
pickle.dump(pts,open(MD+'points.pkl','wb'));pickle.dump(GROUND,open(MD+'ground.pkl','wb'))
print('points',len(pts))
