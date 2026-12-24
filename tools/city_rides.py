"""Lime e-bikes and e-scooters parked on real footpaths -> data/city/rides.json  [x, z, heading, type(0 bike,1 scooter), lying down]"""
import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from citylib import *
import pickle,random
from collections import defaultdict,Counter
from shapely.geometry import Polygon,LineString,Point
from shapely.ops import unary_union
from shapely import STRtree,prepare
random.seed(26)
def polys(g): return [] if g.is_empty else [g] if g.geom_type=='Polygon' else [q for p in getattr(g,'geoms',[]) for q in polys(p)]
G=pickle.load(open(CD+'ground.pkl','rb'));N=pickle.load(open(CD+'net.pkl','rb'));core=json.load(open(ROOT+'/src/world.json'));B=pickle.load(open(CD+'bld.pkl','rb'));WALK=B['WALK'];core_solid=unary_union([Polygon(b['r']).buffer(0) for b in core['buildings']]+[Polygon(core[k]) for k in('station','concourse','trench')]);B=None
def mesh(m):
    v=[(m['v'][i]/100,m['v'][i+1]/100) for i in range(0,len(m['v']),2)];I=m['i'];return unary_union([Polygon([v[I[k]],v[I[k+1]],v[I[k+2]]]).buffer(.01) for k in range(0,len(I),3)])
SITE=Polygon(core['site']);cf=unary_union([mesh(core['ground'][k]) for k in('foot','fed') if k in core['ground']]).difference(core_solid.buffer(.3))
foot=unary_union([G['walk'].intersection(WALK.buffer(-1)).difference(G['solid'].buffer(.3)),cf]).buffer(.03).buffer(-.03);FP=polys(foot);ft=STRtree(FP);[prepare(p) for p in FP]
inside=lambda g:any(FP[i].covers(g) for i in ft.query(g))
# things to stay clear of
ob=[];rad=dict(tree=1.,bollard=.6,seat=1.2,planter=1.2,bin=.8,phone=1.,signal=1.1,gate=1.2,subway=4,art=2,pillar=1,fountain=.7,cabinet=.9,post=.8,block=.9,hydrant=.7,hoop=.75,clock=1,lamp=.6)
for src in(core['pts'],N['pts']):
    for k,v in src.items():
        if k!='railsig': ob+=[Point(p[0],p[1]).buffer(rad.get(k,.8),quad_segs=2) for p in v]
ob+=[Point(p[0],p[1]).buffer(.75,quad_segs=2) for p in N['trees']]+[Point(p[0],p[1]).buffer(.6,quad_segs=2) for p in N['lamps']]
ob+=[Polygon(s['r']).buffer(.8) for s in list(N['stops'])+list(core['tramstops'])]
for c in list(core['cross'])+list(N['cross']): ob+=[Point(c['p'][k]).buffer(3,quad_segs=3) for k in(0,-1)]
UN=json.load(open(CD+'under.json'));SX=json.load(open(CD+'cross.json'))
for s in UN.get('st',[]):
    for e in (s.get('ent') or []) if isinstance(s,dict) else []:
        if isinstance(e,(list,tuple)) and len(e)>1 and all(isinstance(v,(int,float)) for v in e[:2]): ob.append(Point(e[0],e[1]).buffer(6))
for h in UN.get('holes',[]):
    r=h if isinstance(h[0],(list,tuple)) else None
    if r and len(r)>2:
        try: ob.append(Polygon([p[:2] for p in r]).buffer(1.5))
        except Exception: pass
for g in(core['ped'],N['ped']):
    n=g['n'] if g is core['ped'] else core['ped']['n']+N['ped']['n']
    for e in g['e']: ob.append(LineString([n[e[0]][:2],n[e[1]][:2]]).buffer(.5,quad_segs=1))
ot=STRtree(ob);clear=lambda g:not any(ob[i].intersects(g) for i in ot.query(g))
# where people pick them up
at=[(p[0],p[1],3) for p in core['pts'].get('subway',[])]+[(*Polygon(s['r']).centroid.coords[0],2.4) for s in list(N['stops'])+list(core['tramstops'])]+[(p[0],p[1],.5) for p in core['pts'].get('hoop',[])+N['pts'].get('hoop',[])]+[(s[0],s[1],.12) for s in N['signs']]
at+=[(x,z,6) for x,z in((-181,50),(-160,20),(-859,-905),(-227,-896),(558,-600),(-1350,-330),(-1350,-240),(-119,-1130),(-117,-180),(-573,-1288),(-60,110))]
cell=defaultdict(list)
for x,z,w in at: cell[(int(x//40),int(z//40))].append((x,z,w))
def pull(x,z): return sum(w*max(0,1-math.hypot(x-a,z-b)/40) for i in(-1,0,1) for j in(-1,0,1) for a,b,w in cell[(int(x//40)+i,int(z//40)+j)])
K=[k for v in G['kerb'].values() for k in v if len(k)>1]+[k for k in core['kerb'] if len(k)>1];C=[]
for k in K:
    l=LineString(k);d=3.
    while d<l.length-1:
        a,b=l.interpolate(d-.4),l.interpolate(d+.4);L=math.hypot(b.x-a.x,b.y-a.y)
        if L>.5: C.append((l,d,(a.x+b.x)/2,(a.y+b.y)/2))
        d+=6
print('kerb points',len(C));C=[(random.random()**(1/(.15+pull(x,z))),l,d,x,z) for l,d,x,z in C];C.sort(key=lambda c:-c[0])
R=[];used=[];cg=defaultdict(list)
def rect(x,z,a,L=1.85,W=.62): c,s=math.cos(a),math.sin(a);return Polygon([(x+u*c-v*s,z+u*s+v*c) for u,v in((-L/2,-W/2),(L/2,-W/2),(L/2,W/2),(-L/2,W/2))])
def near(x,z,r):
    m=int(r//30)+1;return any(math.hypot(x-a,z-b)<r for i in range(-m,m+1) for j in range(-m,m+1) for a,b in cg[(int(x//30)+i,int(z//30)+j)])
grid=defaultdict(list);clusters=0
for s,l,d,x,z in C:
    big=pull(x,z)>4;need=52 if big else 78
    if near(x,z,need): continue
    want=random.choice((3,4,5,6,7,8) if big else (1,1,2,2,3,4));got=[];mix=random.random();across=random.random()<.75;t=d;base=random.uniform(-.12,.12);nose=random.choice((0,math.pi))
    for q in range(want*3):
        if len(got)>=want or t>l.length-.6: break
        a,b=l.interpolate(max(0,t-.3)),l.interpolate(t+.3);L=math.hypot(b.x-a.x,b.y-a.y)
        if L<.3: t+=.5;continue
        ux,uz=(b.x-a.x)/L,(b.y-a.y)/L;nx,nz=uz,-ux;al=math.atan2(uz,ux);ok=False
        for sg in(1,-1):
            for ac in((True,False) if across else (False,)):
                o=1.3 if ac else .62;px,pz=(a.x+b.x)/2+nx*o*sg,(a.y+b.y)/2+nz*o*sg;h=(math.atan2(nz,nx)+.0 if ac else al)+base+random.uniform(-.07,.07)+nose
                f=rect(px,pz,h)
                if inside(f.buffer(.08)) and clear(f) and not any(g.intersects(f) for g in grid[(int(px//8),int(pz//8))]): ok=True;break
            if ok: break
        if ok:
            ty=0 if random.random()<(.7 if mix<.4 else .5 if mix<.6 else .25) else 1;down=int(random.random()<.035);got.append([round(px,2),round(pz,2),round(h%(2*math.pi),2),ty,down]);t+=(.78 if ac else 2.05)+random.uniform(0,.18)
            for i in(-1,0,1):
                for j in(-1,0,1): grid[(int(px//8)+i,int(pz//8)+j)].append(f.buffer(.06))
        else: t+=.6
    if got: R+=got;cg[(int(x//30),int(z//30))].append((x,z));clusters+=1
print('rides',len(R),'groups',clusters,Counter(r[3] for r in R),'lying',sum(r[4] for r in R),'in first area',sum(SITE.contains(Point(r[0],r[1])) for r in R))
json.dump(R,open(CD+'.r','w'));os.replace(CD+'.r',CD+'rides.json')
