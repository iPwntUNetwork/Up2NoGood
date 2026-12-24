"""Everything above ground for postcode 3000 outside the stage 1 area -> data/city/city.pkl (packed later by pack_city.py)"""
import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from citylib import *
import numpy as np,pickle,re
from collections import defaultdict,Counter
from shapely.geometry import Polygon,MultiPolygon,LineString,Point,box,shape,MultiLineString
from shapely.ops import unary_union,linemerge,polygonize
from shapely import STRtree,prepare,constrained_delaunay_triangles,contains_xy
from shapely.validation import make_valid
from PIL import Image,ImageDraw
def polys(g):
    if g.is_empty: return []
    if g.geom_type=='Polygon': return [g]
    return [q for p in getattr(g,'geoms',[]) for q in polys(p)]
def lines(g):
    if g.is_empty: return []
    if g.geom_type in('LineString','LinearRing'): return [LineString(g)]
    return [q for p in getattr(g,'geoms',[]) for q in lines(p)]
z=np.load(CD+'dtm.npz');D0=z['d'];X0,Z0=int(z['x0']),int(z['z0']);GH,GW=D0.shape
SF=np.load(CD+'surf.npz')['md']
def th(x,zz):
    x=min(max(x-X0,0),GW-1.001);zz=min(max(zz-Z0,0),GH-1.001);i,j=int(x),int(zz);u,v=x-i,zz-j
    return float((D0[j,i]*(1-u)+D0[j,i+1]*u)*(1-v)+(D0[j+1,i]*(1-u)+D0[j+1,i+1]*u)*v)
core=json.load(open(ROOT+'/src/world.json'));SITE=Polygon(core['site']);CORE_IDS={b['id'] for b in core['buildings']}|{271939456,1418831738,271945245,1290599791,1290607302,1455018314,1481658755,326747406,22963266,406695495,1481357803,46278368,13127644,778486279}
poa=Polygon(POA).intersection(box(-2000,-2140,2000,2000))
LAND=json.load(open(CD+'land.json'))['elements']
def relpoly(e):
    ls=[LineString(R(m['geometry'])) for m in e.get('members',[]) if m.get('geometry') and m.get('role')!='inner' and len(m['geometry'])>1]
    return unary_union(list(polygonize(unary_union(ls)))) if ls else Polygon()
water=[]
for e in LAND:
    t=e.get('tags',{})
    if t.get('natural')=='water':
        if e['type']=='relation': water.append(relpoly(e).buffer(0))
        elif len(e['geometry'])>3: water.append(Polygon(R(e['geometry'])).buffer(0))
river=unary_union([w for w in water if w.area>3000]);print('river',int(river.area),river.bounds)
SX=box(-1600,-470,-1300,40);PARL=box(540,-690,612,-270)
core_all=unary_union([SITE,Polygon(core['trench']),Polygon(core['concourse']),Polygon(core['station'])]+[Polygon(b['r']).buffer(0) for b in core['buildings']]).buffer(.05)
RL=pickle.load(open(CD+'rail.pkl','rb'));WALK=unary_union([poa.buffer(27,join_style=2),SX,PARL,RL['walk']]).difference(river.buffer(1.5));WALK=max(polys(WALK),key=lambda p:p.area)
GROUND=unary_union([WALK.buffer(120),box(-1620,-700,-1250,60),RL['extra']]).difference(river).difference(core_all)
print('walk km2',WALK.area/1e6,'ground',GROUND.area/1e6)
# ------------------------------------------------ buildings
osmb=[]
for e in D:
    t=e.get('tags',{})
    if ('building' in t or 'building:part' in t) and t.get('building') not in('no',) and not t.get('layer','0').startswith('-') and not t.get('location')=='underground':
        if e['type']=='way' and e.get('geometry') and len(e['geometry'])>3: g=make_valid(Polygon(R(e['geometry'])))
        elif e['type']=='relation': g=relpoly(e)
        else: continue
        g=g.buffer(0)
        if g.is_empty or g.area<8 or not g.intersects(GROUND.buffer(60)): continue
        def num(s):
            m=re.match(r'[\d.]+',str(s or ''));return float(m.group()) if m else 0
        h=num(t.get('height')) or num(t.get('building:levels'))*(3.35 if num(t.get('building:levels'))>12 else 3.7);mh=num(t.get('min_height')) or num(t.get('building:min_level'))*3.5
        y=re.search(r'(1[89]|20)\d\d',t.get('start_date',''));osmb.append(dict(id=e['id'],g=g,t=t,h=h,mh=mh,part='building:part' in t and 'building' not in t,y=int(y.group()) if y else 0))
print('osm buildings',len(osmb))
ot=STRtree([b['g'] for b in osmb])
clue=[c for c in json.load(open(CD+'clue.json')) if c.get('longitude')]
for c in clue:
    p=Point(P(c['longitude'],c['latitude']))
    for k in ot.query(p):
        b=osmb[k]
        if not b['part'] and b['g'].contains(p): b.setdefault('clue',[]).append(c)
S=[]
for f in json.load(open(CD+'foot.json'))['features']:
    q=f['properties'];ex=q['footprint_extrusion'] or 0
    if not f['geometry'] or q['footprint_type'] in('Tram Stop','Bridge','Jetty','Train Platform','Ramp','Tunnel') or ex<1.6: continue
    for p in polys(shape(f['geometry'])):
        g=make_valid(Polygon([P(*c[:2]) for c in p.exterior.coords],[[P(*c[:2]) for c in r.coords] for r in p.interiors if Polygon(r).area>20])).buffer(0)
        for g in polys(g.simplify(.12)):
            if g.area<7 or not g.intersects(GROUND.buffer(40)) or g.intersection(core_all).area>.45*g.area: continue
            S.append(dict(g=g,y0=q['footprint_min_elevation']-Y0,y1=q['footprint_max_elevation']-Y0,yr=int((q['date_captured'] or '2018')[:4])))
print('structures',len(S))
# drop duplicates
S.sort(key=lambda s:-s['g'].area);t=STRtree([s['g'] for s in S]);dead=set()
for i,s in enumerate(S):
    if i in dead: continue
    for j in t.query(s['g']):
        if j>i and j not in dead and abs(S[j]['y1']-s['y1'])<1.2 and S[j]['y0']>=s['y0']-1.5 and S[j]['g'].intersection(s['g']).area>.88*S[j]['g'].area: dead.add(j)
S=[s for i,s in enumerate(S) if i not in dead];print('dedup',len(S))
# buildings newer than the council survey, from OSM
t=STRtree([s['g'] for s in S]);rep=0;newS=[];dead=set()
for b in osmb:
    if b['part'] or b['id'] in CORE_IDS or b['g'].intersection(core_all).area>.4*b['g'].area or b['t'].get('building') in('roof','construction','bridge') or not b['g'].intersects(GROUND): continue
    g=b['g'];cx,cz=g.representative_point().coords[0];gr=th(cx,cz);ks=[k for k in t.query(g) if S[k]['g'].intersection(g).area>.5*S[k]['g'].area];cov=unary_union([S[k]['g'].intersection(g) for k in ks]).area/g.area if ks else 0
    hc=max([S[k]['y1']-gr for k in ks if S[k]['g'].area>.12*g.area] or [0]);b['hc']=hc
    yr=max(b['y'],max([int(c['construction_year'] or 0) for c in b.get('clue',[])] or [0]))
    if (b['h']>hc+14 and yr>=2016) or (cov<.35 and b['h']>0) or (cov<.15 and g.area>40):
        parts=[c for k in ot.query(g) for c in [osmb[k]] if c['part'] and c['g'].intersection(g).area>.6*c['g'].area and c['h']>0]
        dead|=set(ks);h=b['h'] or 9;rep+=1;add=[]
        if len(parts)>=2: add=[(c['g'],c['mh'],c['h']) for c in parts]
        elif h>55 and g.area>900:
            q=g.buffer(-min(7,math.sqrt(g.area)*.12));add=[(g,0,20),(q if not q.is_empty else g,20,h)]
        else: add=[(g,0,h)]
        for gg,a,c in add:
            for p in polys(gg.simplify(.12)): newS.append(dict(g=p,y0=gr+a,y1=gr+c,yr=2024,osm=1))
        if h>60: print('new tower',b['t'].get('name'),int(h),'was',int(hc),'yr',yr,'parts',len(parts))
S=[s for i,s in enumerate(S) if i not in dead]+newS;print('replaced/added from OSM',rep,'total',len(S))
# link to OSM/CLUE and raster of tops
im=np.full(D0.shape,-99.,'f4')
S.sort(key=lambda s:s['y1'])
# pieces with nothing beneath them: bring them down to the roof below, or to the street, unless a road or railway runs under them
_G=[q['g'] for q in S];_R=STRtree(_G);_W=[]
for e in W.values():
    t=e['tags']
    if e.get('geometry') and ((t.get('highway') in('primary','secondary','tertiary','residential','unclassified','living_street')) or t.get('railway') in('rail','tram','light_rail')) and t.get('tunnel')!='yes' and not t.get('layer','0').startswith('-'): _W.append(LineString(R(e['geometry'])))
_WT=STRtree(_W);dn=kp=0
for i,q in enumerate(S):
    g=q['g'];gm=min(th(x,y) for x,y in g.exterior.coords)
    if q['y0']<gm+.5 or g.area<3: continue
    U=[]
    for j in _R.query(g):
        if j!=i and S[j]['y0']<q['y0']-.5:
            a=_G[j].intersection(g).area
            if a>.02*g.area: U.append((min(S[j]['y1'],q['y0']),a))
    if sum(a for t,a in U if t>=q['y0']-.6)>.5*g.area: continue
    if any(_W[j].intersection(g.buffer(-1)).length>5 for j in _WT.query(g)) and q['y0']>gm+3.4: kp+=1;continue
    U.sort(reverse=True);c=0;ny=gm-.6
    for t,a in U:
        c+=a
        if c>.5*g.area: ny=t-.3;break
    if ny<q['y0']-.3: q['y0']=ny;dn+=1
print('brought down',dn,'bridges kept',kp)
def raster(img,g,v):
    a,b,c,d=g.bounds;a=int(max(a-X0-1,0));b=int(max(b-Z0-1,0));c=int(min(c-X0+2,GW));d=int(min(d-Z0+2,GH))
    if c<=a or d<=b: return
    I=Image.new('L',(c-a,d-b));dr=ImageDraw.Draw(I);dr.polygon([(x-X0-a,y-Z0-b) for x,y in g.exterior.coords],fill=1)
    for h in g.interiors: dr.polygon([(x-X0-a,y-Z0-b) for x,y in h.coords],fill=0)
    m=np.array(I)>0;s=img[b:d,a:c];s[m]=np.maximum(s[m],v)
for s in S: raster(im,s['g'],s['y1'])
for b in core['buildings']: raster(im,Polygon(b['r']).buffer(0),b['top'])
np.save('/tmp/tops.npy',im)
def top(x,zz):
    i,j=int(round(x-X0)),int(round(zz-Z0));return float(im[j,i]) if 0<=i<GW and 0<=j<GH else -99
from shapely import STRtree as _T
SG=[s['g'] for s in S]+[Polygon(b['r']).buffer(0) for b in core['buildings']];SY=[s['y1'] for s in S]+[b['top'] for b in core['buildings']];STR=_T(SG)
def against(x,y,si):   # highest neighbour that really stands at this point, never the piece itself
    q=Point(x,y);return max((SY[j] for j in STR.query(q,predicate='within') if j!=si),default=-99)
BL=[]
for si,s in enumerate(S):
    g=s['g'];p=g.representative_point();best=None;ba=0
    for k in ot.query(g):
        b=osmb[k]
        if b['part']: continue
        a=b['g'].intersection(g).area
        if a>ba: ba=a;best=b
    yr=lv=0;use='';nm='';bid=0;mat='';hc=0
    if best is not None and ba>.3*g.area:
        cl=sorted(best.get('clue',[]),key=lambda c:-(c['number_of_floors_above_ground'] or 0));bid=best['id'];nm=best['t'].get('name','') or (cl[0]['building_name'] or '' if cl else '');yr=best['y'] or max([int(c['construction_year'] or 0) for c in cl] or [0]);use=cl[0]['predominant_space_use'] if cl else best['t'].get('building','');mat=best['t'].get('building:material','')+' '+best['t'].get('building:colour','')+' '+best['t'].get('building:architecture','')
        if s.get('osm') : yr=yr or 2020
    ring=list(g.exterior.coords)
    if not g.exterior.is_ccw: ring=ring[::-1]
    ring=ring[:-1];gmin=min(th(x,y) for x,y in ring);ground=s['y0']<gmin+4;y0=gmin-.6 if ground else s['y0']
    out=[];n=len(ring)
    for k in range(n):
        (ax,az),(bx,bz)=ring[k],ring[(k+1)%n];L=math.hypot(bx-ax,bz-az)
        if L<.05: out.append((0,0,0));continue
        nx,nz=(bz-az)/L,-(bx-ax)/L;m=max(2,min(5,int(L/4)+1));hid=1e9;clr=99
        for q in range(m):
            f=(q+.5)/m;x,y=ax+(bx-ax)*f,az+(bz-az)*f;hid=min(hid,against(x+nx*.4,y+nz*.4,si));c=15
            for d in range(1,15):
                if (against(x+nx*(d+.6),y+nz*(d+.6),si) if d<3 else top(x+nx*(d+.6),y+nz*(d+.6)))>max(gmin+2.4,s['y0']+1): c=d;break
            clr=min(clr,c) if hid<y0 else clr
        hid=max(hid,y0);kind=0 if hid>=s['y1']-.3 else (1 if hid>y0+1.5 else 2 if clr<9 else 3)   # hidden, upper only, lane, street
        out.append((kind,round(hid,2),clr))
    BL.append(dict(r=ring,h=[list(q.coords)[:-1] for q in g.interiors],y0=round(y0,2),y1=round(s['y1'],2),gr=round(gmin,2),gnd=int(ground),e=out,yr=yr,use=use,nm=nm,id=bid,mat=mat,ctx=int(not g.intersects(WALK)),area=g.area))
print('walls',sum(1 for b in BL for e in b['e'] if e[0]),'hidden',sum(1 for b in BL for e in b['e'] if not e[0]));print(Counter(b['use'] for b in BL).most_common(20))
pickle.dump(dict(BL=BL,WALK=WALK,GROUND=GROUND,river=river,core_all=core_all,osmb=osmb),open(CD+'bld.pkl','wb'))
