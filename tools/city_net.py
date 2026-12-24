import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from citylib import *
import numpy as np,pickle,heapq
from collections import defaultdict,Counter
from shapely.geometry import Polygon,LineString,Point,box
from shapely import STRtree,prepare
from shapely.ops import unary_union
z=np.load(CD+'dtm.npz');D0=z['d'];X0,Z0=int(z['x0']),int(z['z0']);GH,GW=D0.shape;SF=np.load(CD+'surf.npz')['md']
def th(x,zz):
    x=min(max(x-X0,0),GW-1.001);zz=min(max(zz-Z0,0),GH-1.001);i,j=int(x),int(zz);u,v=x-i,zz-j
    return float((D0[j,i]*(1-u)+D0[j,i+1]*u)*(1-v)+(D0[j+1,i]*(1-u)+D0[j+1,i+1]*u)*v)
def lines(g):
    if g.is_empty: return []
    if g.geom_type in('LineString','LinearRing'): return [LineString(g)]
    return [q for p in getattr(g,'geoms',[]) for q in lines(p)]
B=pickle.load(open(CD+'bld.pkl','rb'));G=pickle.load(open(CD+'ground.pkl','rb'));WALK=B['WALK'];GROUND=B['GROUND'];V=G['V'];solid=G['solid'];BL=B['BL']
core=json.load(open(ROOT+'/src/world.json'));SITE=Polygon(core['site']);r2=lambda p:[round(p[0],2),round(p[1],2)]
prepare(V);prepare(solid);prepare(WALK);prepare(GROUND);RL=pickle.load(open(CD+'rail.pkl','rb'));SB=unary_union([SITE.buffer(.4),RL['whole'].buffer(.5),RL['bridge']]);prepare(SB);CA=B['core_all'];prepare(CA)
OUT={}
# ------------------------------------------------------------ tram lines
E=[]
for e in W.values():
    t=e['tags']
    if t.get('railway')!='tram' or t.get('service') in('siding','spur'): continue
    q=R(e['geometry']);ow=t.get('oneway')=='yes'
    for a,b in zip(q,q[1:]): 
        E.append((a,b,t.get('name',''),t.get('service')));
        if not ow or (abs(a[0]+378)<14 and a[1]>-110 and b[1]>-110): E.append((b,a,t.get('name',''),t.get('service')))
_e=min((e[1] for e in E if math.dist(e[1],(544.5,-444.0))<1.5),key=lambda p:math.dist(p,(544.5,-444)));_f=min((e[0] for e in E if math.dist(e[0],(527.4,-438.3))<1.5),key=lambda p:math.dist(p,(527.4,-438.3)))
for a,b in zip([_e,(540.2,-441.0),(534.2,-439.1)],[(540.2,-441.0),(534.2,-439.1),_f]): E.append((a,b,'Bourke Street',None))
key=lambda p:(round(p[0],1),round(p[1],1));st=defaultdict(list)
for i,e in enumerate(E): st[key(e[0])].append(i)
def route(a,b,names):
    s=min(range(len(E)),key=lambda i:math.dist(E[i][0],a)+(0 if E[i][2] in names else 60)+(80 if E[i][3] else 0)+(0 if (E[i][1][0]-E[i][0][0])*(b[0]-a[0])+(E[i][1][1]-E[i][0][1])*(b[1]-a[1])>0 else 100))
    best={s:0};pr={};h=[(0,s)];end=None
    while h:
        d,i=heapq.heappop(h)
        if d>best[i]: continue
        p,q=E[i][0],E[i][1]
        if math.dist(q,b)<14: end=i;break
        A=math.atan2(q[1]-p[1],q[0]-p[0])
        for j in st[key(q)]:
            r=E[j][1];T=abs((math.atan2(r[1]-q[1],r[0]-q[0])-A+math.pi)%(2*math.pi)-math.pi)
            if T>1.15: continue
            c=d+math.dist(q,r)*(1 if E[j][2] in names or not E[j][2] else 4)+(400 if E[j][3] else 0)
            if c<best.get(j,1e9): best[j]=c;pr[j]=i;heapq.heappush(h,(c,j))
    if end is None: 
        k=min(best,key=lambda i:math.dist(E[i][1],b));print('  no route',a,b,'closest',[int(v) for v in E[k][1]]);end=k
    o=[end]
    while o[-1] in pr: o.append(pr[o[-1]])
    o=o[::-1];return [E[o[0]][0]]+[E[i][1] for i in o]
F=['Flinders Street'];
LN=[('flinders',1,(-1450,60),(610,55),F+['Wurundjeri Way']),('collins',1,(-1500,-190),(640,-210),['Collins Street','Macarthur Street','Spring Street']),('bourke',1,(-1284,-439),(600,-760),['Bourke Street','Spring Street','Nicholson Street']),('latrobe',1,(-1480,-905),(600,-905),['La Trobe Street','Victoria Street','Victoria Parade']),('swanston',2,(-150,-1600),(-150,330),['Swanston Street','St Kilda Road','Princes Bridge']),('elizabeth',2,(-383,-1500),(-383,5),['Elizabeth Street']),('william',2,(-840,-1300),(-850,300),['William Street','Queens Bridge Street','Queens Bridge','Market Street','Peel Street']),('spencer',2,(-1330,-900),(-1340,200),['Spencer Street','Clarendon Street'])]
paths=[]
for n,ax,a,b,nm in LN:
    for A,Q,d in((a,b,0),(b,a,1)):
        if n=='elizabeth' and d==1: A=paths[-1]['p'][-1]
        p=route(A,Q,nm);l=LineString(p).intersection(GROUND.union(SITE).union(CA).buffer(30));l=max(lines(l),key=lambda q:q.length) if not l.is_empty else LineString(p);l=l.simplify(.05)
        c=list(l.coords)
        if math.dist(c[0],A)>math.dist(c[-1],A): c=c[::-1]
        c=[p for i,p in enumerate(c) if i==0 or math.dist(p,c[i-1])>.3]
        paths.append(dict(n=n,ax=ax,d=d,p=[r2(q) for q in c],L=l.length));print(n,d,int(l.length),[int(v) for v in c[0]+c[-1]],len(c))
OUT['lines']=paths
OUT['track']=[[r2(p) for p in q.coords] for e in W.values() if e['tags'].get('railway')=='tram' for q in lines(LineString(R(e['geometry'])).intersection(GROUND).difference(SB)) if q.length>1]
# the map has some track pairs closer than a tram is wide: ease both apart to 3.05 m, rails included
from scipy.ndimage import maximum_filter1d,gaussian_filter1d
SH=[]
for i in range(0,len(paths),2):
    G2=[LineString(paths[i+k]['p']) for k in(0,1)]
    for k in(0,1):
        a,b=G2[k],G2[1-k];S=np.arange(0,a.length,2.);A=np.array([a.interpolate(v).coords[0] for v in S]);B=np.array([b.interpolate(b.project(Point(q))).coords[0] for q in A]);d=np.hypot(*(A-B).T)
        T=np.gradient(A,axis=0);T/=np.maximum(np.hypot(*T.T),1e-6)[:,None];Nn=np.c_[-T[:,1],T[:,0]];sg=np.sign(((A-B)*Nn).sum(1));sg=np.sign(np.median(sg)) or 1
        need=np.where((d>1.2)&(d<3.05)&~((A[:,0]>-410)&(A[:,0]<115)&(A[:,1]>-112)),(3.05-d)/2,0);f=gaussian_filter1d(maximum_filter1d(need,9),3)
        SH.append((A,Nn*sg*f[:,None],f))
AA=np.vstack([q[0] for q in SH]);DD=np.vstack([q[1] for q in SH])
def ease(p,tree=[]):
    from scipy.spatial import cKDTree
    if not tree: tree.append(cKDTree(AA))
    l=LineString(p);n=max(1,int(l.length//3));s=sorted({0,l.length,*[l.project(Point(q)) for q in p],*[l.length*k/n for k in range(n+1)]});q=np.array([l.interpolate(v).coords[0] for v in s]);d,j=tree[0].query(q);m=np.where((d<1.35)[:,None],DD[j],0)
    if np.abs(m).max()<.01: return p
    return [r2(v) for v in LineString(q+m).simplify(.02).coords]
for i,q in enumerate(paths):
    A,D2,f=SH[i]
    if f.max()>.01:
        l=LineString(q['p']);s=sorted({0,l.length,*[l.project(Point(v)) for v in q['p']],*np.arange(0,l.length,3.)});c=np.array([l.interpolate(v).coords[0] for v in s]);k=np.minimum(np.round(np.array(s)/2).astype(int),len(A)-1);q['p']=[r2(v) for v in LineString(c+D2[k]).simplify(.02).coords];q['L']=LineString(q['p']).length;print('eased',q['n'],q['d'],'by up to',round(float(f.max()),2),'m')
OUT['track']=[ease(p) for p in OUT['track']]
# ------------------------------------------------------------ crossings
cross=[]
for e in W.values():
    t=e['tags']
    if t.get('footway')!='crossing' or str(t.get('layer','0')).startswith('-') or t.get('tunnel') or str(t.get('level','0')).startswith('-'): continue
    for q in lines(LineString(R(e['geometry'])).intersection(V)):
        if 3.2<q.length<45 and not SB.intersects(q): cross.append(dict(p=[r2(p) for p in q.simplify(.3).coords],sig=int(t.get('crossing')=='traffic_signals' or t.get('crossing:signals')=='yes')))
# join split pieces separated by tram reservations: same axis, end to end within 4 m
print('cross',len(cross),sum(c['sig'] for c in cross));OUT['cross']=cross
allc=[dict(p=c['p'],sig=c['sig'],core=1) for c in core['cross']]+cross;ct=STRtree([LineString(c['p']) if len(c['p'])>1 else Point(c['p'][0]) for c in allc]);ax=lambda c:1 if abs(c['p'][-1][0]-c['p'][0][0])>abs(c['p'][-1][1]-c['p'][0][1])*1.0 else 2
# conflicts per path: [from, to, [crossing ids]] in path metres
pt=STRtree([LineString(p['p']) for p in paths]);PL=[LineString(p['p']) for p in paths]
for i,p in enumerate(paths):
    l=PL[i];ev=[]
    for k in ct.query(l,predicate='dwithin',distance=2.4):
        g=(LineString(allc[k]['p'])).buffer(2.3).intersection(l)
        for q in lines(g): a,b=sorted((l.project(Point(q.coords[0])),l.project(Point(q.coords[-1]))));ev.append([a,b,int(k),-1])
    for j,m in enumerate(PL):
        if paths[j]['n']==p['n']: continue
        g=l.intersection(m)
        for c in ([g] if g.geom_type=='Point' else [q for q in getattr(g,'geoms',[]) if q.geom_type=='Point']):
            s=l.project(c);u=m.project(c);a,b=l.interpolate(s-3),l.interpolate(s+3);a2,b2=m.interpolate(u-3),m.interpolate(u+3);t=abs((math.atan2(b.y-a.y,b.x-a.x)-math.atan2(b2.y-a2.y,b2.x-a2.x)+math.pi/2)%math.pi-math.pi/2)
            if t>.3: ev.append([s-6,s+6,-1,(c.x,c.y)])
    p['ev']=ev
J=[]
for p in paths:
    for e in p['ev']:
        if e[3]!=-1:
            k=next((i for i,j in enumerate(J) if math.dist(j,e[3])<16),None)
            if k is None: J.append(e[3]);k=len(J)-1
            e[3]=k
print('junctions',len(J),[[int(v) for v in j] for j in J])
for p in paths:
    ev=sorted(p['ev']);bl=[]
    tl=36
    for a,b,c,zn in ev:
        if bl and a-bl[-1]['b']<tl+4: q=bl[-1];q['b']=max(q['b'],b)
        else: q=dict(a=a,b=b,c=set(),z=set());bl.append(q)
        if c>=0:q['c'].add(c)
        if zn>=0:q['z'].add(zn)
    p['bl']=[[round(q['a']-.4,1),round(q['b']+.4,1),sorted(q['c']),sorted(q['z']),int(bool(q['z']) or any(allc[c]['sig'] for c in q['c']))] for q in bl];del p['ev'];print(p['n'],p['d'],'blocks',[(int(b[0]),int(b[1])) for b in p['bl']])
# ------------------------------------------------------------ tram stops
from shapely.validation import make_valid
stops=[]
for e in W.values():
    t=e['tags']
    if t.get('railway')=='platform' and (t.get('tram')=='yes' or 'Stop' in t.get('name','')) and len(e['geometry'])>3:
        p=Polygon(R(e['geometry'])).buffer(0)
        if p.geom_type=='Polygon' and p.intersects(GROUND) and not SB.intersects(p) and p.area>15: stops.append(dict(n=t.get('name',''),r=[r2(q) for q in p.simplify(.1).exterior.coords[:-1]]))
print('stops',len(stops));OUT['stops']=stops
sp=[(P(e['lon'],e['lat'])) for e in D if e['type']=='node' and e['tags'].get('railway')=='tram_stop']
for p,l in zip(paths,PL):
    c=sorted({round(l.project(Point(q)),0) for q in sp if l.distance(Point(q))<1.8 or 0});o=[]
    for s in c:
        if s<30 or s>l.length-30 or (o and s-o[-1]<70): continue
        o.append(s)
    # stop so the front is short of the next block
    p['st']=o
# ------------------------------------------------------------ dashed lane lines on streets without tram tracks, and a driving graph
HW=('primary','secondary','tertiary','unclassified','residential','trunk');TK=unary_union([LineString(l) for l in OUT['track'] if len(l)>1]).buffer(2.6);nd=defaultdict(int);RW=[]
for e in W.values():
    t=e['tags']
    if t.get('highway') in HW and not t.get('tunnel') and t.get('area')!='yes' and e.get('geometry'):
        q=R(e['geometry']);l=LineString(q)
        if l.intersects(WALK): RW.append((e,l));[nd.__setitem__(i,nd[i]+(1 if k in(0,len(q)-1) else 2)) for k,i in enumerate(e.get('nodes',range(0)))]
JB=[]
for e,l in RW:
    for i,p in zip(e.get('nodes',[]),l.coords):
        if nd[i]>2: JB.append(Point(p).buffer(9,quad_segs=3))
JB=unary_union([SB]+JB+[LineString(c['p']).buffer(4.5,quad_segs=2) for c in cross]+[TK]);lane=[];ok=V.intersection(WALK).buffer(-.5);prepare(ok)
for e,l in RW:
    t=e['tags']
    try: n=int(float(t.get('lanes',0)))
    except: n=0
    if t['highway'] in('unclassified','residential') and not n: n=1 if t.get('oneway')=='yes' else 2
    n=n or 2
    for k in range(1,n):
        o=(k-n/2)*3.2;q=l.offset_curve(o) if abs(o)>.1 else l
        for g in lines(q.difference(JB).intersection(ok)):
            if g.length>7: lane.append([r2(p) for p in g.simplify(.15).coords]+[int(k*2==n and t.get('oneway')!='yes')])
print('lanes',len(lane),len(RW));OUT['lane']=lane
# ------------------------------------------------------------ pedestrian graph
N=[];EE=[];nid={};cn=core['ped']['n'];ck=STRtree([Point(p) for p in cn])
def node(p):
    k=(round(p[0],1),round(p[1],1))
    if k not in nid:
        near=[i for i in ck.query(Point(p),predicate='dwithin',distance=1.6)] if SITE.buffer(4).contains(Point(p)) else []
        if near: nid[k]=int(min(near,key=lambda i:math.dist(cn[i],p)))
        else: nid[k]=len(cn)+len(N);N.append(r2(p))
    return nid[k]
OK=WALK.difference(solid);prepare(OK);cl=[LineString(c['p']) for c in cross];xt=STRtree(cl)
for e in W.values():
    t=e['tags'];h=t.get('highway')
    if h not in('footway','pedestrian','living_street','path','service') or t.get('area')=='yes' or t.get('tunnel') in('yes',) or t.get('indoor') or str(t.get('layer','0')).startswith('-') or str(t.get('level','0'))not in('0','') : continue
    if h=='service' and not any(w in t.get('name','') for w in('Lane','Place','Alley','Arcade','Street')): continue
    q=R(e['geometry']);cr=t.get('footway')=='crossing'
    for a,b in zip(q,q[1:]):
        s=LineString([a,b])
        if s.length<.3 or not OK.covers(s) or SITE.contains(s): continue
        c=-1
        if cr:
            m=[k for k in xt.query(s,predicate='dwithin',distance=.5)]
            if m: c=int(m[0])
        elif h=='footway' and s.intersection(V).length>4:
            m=[k for k in xt.query(s,predicate='dwithin',distance=1.5)]
            if m: c=int(m[0])
            elif s.intersection(G['L']['road']).length>6 or s.intersects(G['L']['tram']): continue   # no walking across open carriageway
        A,Q=node(a),node(b)
        if A!=Q: EE.append([A,Q,c])
print('ped',len(N),len(EE));OUT['ped']=dict(n=N,e=EE)
# ------------------------------------------------------------ trees and furniture
def okp(x,zz): p=Point(x,zz);return GROUND.contains(p) and not solid.contains(p) and not SB.contains(p) and not CA.contains(p)
def hgt(x,zz):
    i,j=int(x-X0),int(zz-Z0);v=SF[max(0,j-2):j+3,max(0,i-2):i+3];v=v[~np.isnan(v)];return float(np.percentile(v,85))-Y0-th(x,zz) if len(v) else 7
trees=[];grid=defaultdict(list)
def addtree(x,zz,nm,mn):
    k=(int(x//5),int(zz//5))
    if any(math.hypot(x-a,zz-b)<mn for i in(-1,0,1) for j in(-1,0,1) for a,b in grid[(k[0]+i,k[1]+j)]): return
    if not okp(x,zz) or G['L']['road'].contains(Point(x,zz)) : return
    grid[k].append((x,zz));h=hgt(x,zz);kind=1 if any(w in nm for w in('Gum','gum','Eucal','Corymb','Box','apple','bark')) else 2 if ('Palm' in nm or 'palm' in nm) else 0
    trees.append([round(x,1),round(zz,1),round(min(max(h,4.),19 if kind else 17),1),kind])
prepare(G['L']['road'])
for f in json.load(open(CD+'trees.json'))['features']: addtree(*P(*f['geometry']['coordinates'][:2]),f['properties']['common_name'] or '',1.2)
for e in D:
    if e['type']=='node' and e['tags'].get('natural')=='tree': addtree(*P(e['lon'],e['lat']),e['tags'].get('species','')+e['tags'].get('species:en',''),3.5)
print('trees',len(trees),Counter(t[3] for t in trees));OUT['trees']=trees
KB=[LineString(k) for v in G['kerb'].values() for k in v if len(k)>1];kt=STRtree(KB)
def ang(x,zz):
    b=KB[kt.nearest(Point(x,zz))];s=b.project(Point(x,zz));a,c=b.interpolate(max(0,s-.6)),b.interpolate(s+.6);return round(math.atan2(c.y-a.y,c.x-a.x),2)
pts=defaultdict(list);seen=defaultdict(list)
def add(k,x,zz,near=.5):
    if any(math.hypot(x-c[0],zz-c[1])<near for c in seen[(k,int(x//8),int(zz//8))]) or not okp(x,zz) or not WALK.contains(Point(x,zz)) or V.contains(Point(x,zz)): return
    seen[(k,int(x//8),int(zz//8))].append((x,zz));pts[k].append([round(x,1),round(zz,1),ang(x,zz)])
km={'Bollard':'bollard','Bicycle Rails':'hoop','Seat':'seat','Floral Crate/Planter Box':'planter','Litter Bin':'bin','Drinking Fountain':'fountain','Information Pillar':'pillar'}
for f in json.load(open(CD+'furn.json'))['features']:
    q=f['properties'];x,zz=P(float(q['longitude']),float(q['latitude']))
    if q['type'] in km and 'Socket' not in (q['description'] or ''): add(km[q['type']],x,zz)
om={('amenity','telephone'):'phone',('amenity','post_box'):'post',('highway','street_lamp'):'lamp',('man_made','street_cabinet'):'cabinet',('amenity','bench'):'seat',('amenity','waste_basket'):'bin',('amenity','bicycle_parking'):'hoop',('barrier','block'):'block',('barrier','bollard'):'bollard'}
for e in D:
    if e['type']!='node': continue
    for (k,v),n in om.items():
        if e['tags'].get(k)==v and not str(e['tags'].get('level','0')).startswith(('-','1','2','3')): add(n,*P(e['lon'],e['lat']),near=.5 if n=='bollard' else 1.6)
print({k:len(v) for k,v in pts.items()});OUT['pts']=dict(pts)
# lamp posts along kerbs of the wider streets, spaced about 30 m
lamps=[];lg=defaultdict(list);cb=unary_union([LineString(c['p']).buffer(4) for c in cross]);prepare(cb)
for k in sorted(KB,key=lambda l:-l.length):
    for d in np.arange(6,k.length,3.):
        a,b=k.interpolate(d-.4),k.interpolate(d+.4);L=math.hypot(b.x-a.x,b.y-a.y)
        if L<.5: continue
        nx,nz=(b.y-a.y)/L,-(b.x-a.x)/L;x,zz=(a.x+b.x)/2+nx*.65,(a.y+b.y)/2+nz*.65;q=(int(x//30),int(zz//30))
        if any(math.hypot(x-u,zz-v)<27 for i in(-1,0,1) for j in(-1,0,1) for u,v in lg[(q[0]+i,q[1]+j)]) or not okp(x,zz) or cb.contains(Point(x,zz)): continue
        # needs 6 m of road in front
        if not V.covers(LineString([(x-nx*1.2,zz-nz*1.2),(x-nx*6.5,zz-nz*6.5)])): continue
        lg[q].append((x,zz));lamps.append([round(x,1),round(zz,1),round(math.atan2(-nz,-nx),2)])
print('lamps',len(lamps));OUT['lamps']=lamps
# parked cars on real council bays
bays=[];bg=defaultdict(list)
for f in json.load(open(CD+'bays.json'))['features']:
    g=f['geometry']
    if not g: continue
    c=g['coordinates'];q=f['properties']
    x,zz=P(q['longitude'],q['latitude']) if q.get('longitude') else P(*c[:2])
    if not V.contains(Point(x,zz)) or not okp(x,zz) or not WALK.contains(Point(x,zz)) or cb.contains(Point(x,zz)): continue
    k=(int(x//5),int(zz//5))
    if any(math.hypot(x-a,zz-b)<5.2 for i in(-1,0,1) for j in(-1,0,1) for a,b in bg[(k[0]+i,k[1]+j)]): continue
    bg[k].append((x,zz));b=KB[kt.nearest(Point(x,zz))];s=b.project(Point(x,zz));p=b.interpolate(s);dd=math.hypot(x-p.x,zz-p.y)
    if dd>6 : bays.append([round(x,1),round(zz,1),ang(x,zz)]);continue
    if dd>.05: x,zz=p.x+(x-p.x)/dd*1.15,p.y+(zz-p.y)/dd*1.15
    bays.append([round(x,1),round(zz,1),ang(x,zz)])
print('bays',len(bays));OUT['bays']=bays
# ------------------------------------------------------------ shops and names on walls
WL=[];WI=[]
for i,b in enumerate(BL):
    if b['ctx'] or not b['gnd']: continue
    n=len(b['r'])
    for k in range(n):
        if b['e'][k][0]>=2 and math.dist(b['r'][k],b['r'][(k+1)%n])>2.2: WL.append(LineString([b['r'][k],b['r'][(k+1)%n]]));WI.append((i,k))
AW=set();wk=G['walk'];prepare(wk)
for (i,k),l in zip(WI,WL):
    if BL[i]['e'][k][0]!=3 or l.length<3: continue
    a,b=l.coords;nx,nz=(b[1]-a[1])/l.length,-(b[0]-a[0])/l.length
    if all(wk.contains(Point(a[0]+(b[0]-a[0])*f+nx*3.1,a[1]+(b[1]-a[1])*f+nz*3.1)) for f in(.05,.35,.65,.95)) and int(abs(a[0]*13+a[1]*7))%10<8: AW.add((i,k))
OUT['aw']=AW;print('awnings',len(AW))
wt=STRtree(WL);signs=[];use=defaultdict(list);cat={'cafe':1,'restaurant':2,'fast_food':3,'bar':4,'pub':4,'bank':5,'pharmacy':6}
for e in D:
    t=e['tags'];n=t.get('name')
    if not n or not (t.get('shop') or t.get('amenity') in('cafe','restaurant','fast_food','bar','pub','bank','pharmacy','theatre','cinema','nightclub','clinic','post_office','library') or t.get('tourism') in('hotel','hostel','museum','gallery') or t.get('office')) or t.get('shop')=='vacant' or t.get('level','0')[:1] in('-','1','2','3','4','5') or t.get('indoor')=='yes': continue
    if e['type']=='node': x,zz=P(e['lon'],e['lat'])
    elif e['type']=='way' and e.get('geometry'): q=R(e['geometry']);x=sum(p[0] for p in q)/len(q);zz=sum(p[1] for p in q)/len(q)
    else: continue
    if not GROUND.contains(Point(x,zz)) : continue
    p=Point(x,zz);j=min((k for k in wt.query(p,predicate='dwithin',distance=11)),key=lambda k:WL[k].distance(p)-(1.5 if BL[WI[k][0]]['e'][WI[k][1]][0]==3 else 0),default=None)
    if j is None: continue
    l=WL[j];w=min(5.2,l.length-.4);s=min(max(l.project(p),w/2+.2),l.length-w/2-.2)
    for o in(0,2.5,-2.5,5,-5,7.5,-7.5):
        if all(abs(s+o-u)>(w+v)/2 for u,v in use[j]) and w/2<=s+o<=l.length-w/2: s=s+o;break
    else: continue
    use[j].append((s,w));q=l.interpolate(s);a,b=l.coords;nx,nz=(b[1]-a[1])/l.length,-(b[0]-a[0])/l.length
    signs.append([round(q.x,2),round(q.y,2),round(nx,3),round(nz,3),round(w,1),n[:26],cat.get(t.get('amenity'),7 if t.get('shop') else 8),int(WI[j] in AW),round(min(max(th(*a),th(*b))+4.3,BL[WI[j][0]]['y1']-.2),2)])
print('signs',len(signs));OUT['signs']=signs
# ------------------------------------------------------------ street names
sn=defaultdict(lambda:['',[]])
for e in W.values():
    t=e['tags'];h=t.get('highway');n=t.get('name')
    if n and h in('primary','secondary','tertiary','residential','unclassified','living_street','service','pedestrian','trunk') and not t.get('tunnel') and not str(t.get('layer','0')).startswith('-'):
        for q in lines(LineString(R(e['geometry'])).intersection(GROUND).difference(SB)):
            if q.length>4: sn[n][0]=h if not sn[n][0] else sn[n][0];sn[n][1].append([[round(a,1),round(b,1)] for a,b in q.simplify(.5).coords])
OUT['streets']=[[n,v[0],v[1]] for n,v in sn.items()];print('streets',len(sn))
pickle.dump(OUT,open(CD+'net.pkl','wb'))
