"""OSM (geometry) + City of Melbourne open data (heights, kerbs, trees, furniture) -> src/world.json + src/ao.png"""
import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from common import *
from collections import defaultdict
from shapely.geometry import Polygon,LineString,Point,shape,box,MultiPolygon,MultiLineString
from shapely.ops import unary_union,linemerge
from shapely import contains_xy,prepare,constrained_delaunay_triangles,STRtree
from shapely.validation import make_valid
from scipy.ndimage import gaussian_filter,percentile_filter
from PIL import Image
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Y0=10.2
R=lambda g:[P(p['lon'],p['lat']) for p in g]
W={e['id']:e for e in D if e['type']=='way' and e.get('geometry')}
def polys(g):
    if g.is_empty: return []
    if g.geom_type=='Polygon': return [g]
    return [q for p in getattr(g,'geoms',[]) for q in polys(p)]
def lines(g):
    if g.is_empty: return []
    if g.geom_type in('LineString','LinearRing'): return [LineString(g)]
    return [q for p in getattr(g,'geoms',[]) for q in lines(p)]
def ringpts(r): return [[round(x,2),round(z,2)] for x,z in list(r.coords)[:-1]]
def clean(p,t=.12):
    p=make_valid(p).buffer(0).simplify(t); return p
# ---------------------------------------------------------------- site
SOUTH=[(-216,170),(-216,153.2),(-242.9,152),(-269,149.8),(-289.9,147.7),(-328.3,142.1),(-352,138.6),(-370.8,135.3),(-381.6,130.4),(-402,127)]
SITE=Polygon([(-402,-104),(108,-104),(108,46),(100,46),(100,170)]+SOUTH)
TRENCH=Polygon([(-402,54.9),(-389.7,54.6),(-379.5,53),(-221.4,53.3),(-221.4,55.8),(-217,60),(-217,153.2)]+SOUTH[2:])
CONC=unary_union([Polygon(R(W[1418831738]['geometry'])),Polygon(R(W[271945245]['geometry']))]).buffer(.1).buffer(-.1)
# ---------------------------------------------------------------- terrain (bare earth from 2018 DSM)
allb=[];bid={}
for e in D:
    t=e.get('tags',{})
    if e['type']=='way' and e.get('geometry') and len(e['geometry'])>3 and 'building' in t and t['building'] not in('roof',) and not t.get('layer','0').startswith('-'):
        p=clean(Polygon(R(e['geometry'])),.05)
        if p.is_empty: continue
        bid[e['id']]=(p,t); allb.append(p)
com=[]
for f in json.load(open(ROOT+'/data/raw/com_b.json'))['features']:
    if not f['geometry']: continue
    q=f['properties']
    for p in polys(shape(f['geometry'])):
        pp=Polygon([P(a,b) for a,b in p.exterior.coords]).buffer(0)
        com.append((pp,q))
can=[]
for f in json.load(open(ROOT+'/data/raw/com_c.json'))['features']:
    if f['geometry']:
        for p in polys(shape(f['geometry'])): can.append(Polygon([P(a,b) for a,b in p.exterior.coords]).buffer(1))
X0,X1,ZA,ZB=-440,130,-130,200
xs=np.arange(X0,X1+.1,1.);zs=np.arange(ZA,ZB+.1,1.);GX,GZ=np.meshgrid(xs,zs)
fx=np.arange(X0-.4,X1+.5,.2);fz=np.arange(ZA-.4,ZB+.5,.2)
FX,FZ=np.meshgrid(fx,fz);H=sample(FX,FZ)
H=H[:len(zs)*5,:len(xs)*5].reshape(len(zs),5,len(xs),5).transpose(0,2,1,3).reshape(len(zs),len(xs),25)
low=np.nanpercentile(np.nan_to_num(H,nan=99),20,axis=2)
bad=np.isnan(H).any(2)|(low>60)
mask=unary_union([p.buffer(1) for p in allb]+[c[0].buffer(1) for c in com if c[1]['footprint_extrusion'] and c[1]['footprint_extrusion']>1.5]+can+[TRENCH.buffer(2),CONC.buffer(1),
   Polygon([(-440,120),(-217,172),(-160,176),(-160,200),(-440,200)]),Polygon([(-135,174),(130,174),(130,200),(-135,200)]),Polygon([(98,46),(130,46),(130,200),(98,200)]),Polygon([(-131,-98),(-108,-98),(-108,-130),(-131,-130)])])
prepare(mask);good=~contains_xy(mask,GX,GZ)&~bad
def nconv(v,w,s): 
    return gaussian_filter(v*w,s),gaussian_filter(w,s)
def smooth(good,sig):
    out=np.zeros_like(low);have=np.zeros_like(low,bool)
    for s in(sig,sig*2,sig*4,sig*8,40):
        a,b=nconv(np.where(good,low,0),good.astype(float),s)
        m=(~have)&(b>.08 if s<40 else b>1e-9); out[m]=a[m]/b[m]; have|=m
    return out
for s,u,d in((12,1.5,2.5),(8,1.,1.5),(5,.7,1)):
    f=smooth(good,s); good&=(low-f<u)&(low-f>-d)
DTM=gaussian_filter(smooth(good,2.2),1.5)-Y0
def th(x,z):
    x=np.clip(np.asarray(x,float)-X0,0,len(xs)-1.001);z=np.clip(np.asarray(z,float)-ZA,0,len(zs)-1.001)
    i=x.astype(int);j=z.astype(int);u=x-i;v=z-j
    return (DTM[j,i]*(1-u)+DTM[j,i+1]*u)*(1-v)+(DTM[j+1,i]*(1-u)+DTM[j+1,i+1]*u)*v
RAIL=lambda x: np.interp(x,[-450,-400,-360,-300,-240,-160],[5.2,4.85,4.5,4.15,3.8,3.8])-Y0
print('Hosier heights',[round(float(th(30,z)),2) for z in range(20,-100,-10)]);print('Swanston',[round(float(th(-160,z)),2) for z in range(-100,170,20)])
print('Elizabeth',[round(float(th(-380,z)),2) for z in range(-100,40,20)]);print('Russell',[round(float(th(85,z)),2) for z in range(-100,170,20)]);print('Fl Lane',[round(float(th(x,-92)),2) for x in range(-400,110,30)])
# ---------------------------------------------------------------- buildings
SKIP={271939456,1418831738,271945245,1290599791,1290607302,1455018314,1481658755,326747406,22963266,406695495,1481357803}
sel={}
F=SITE.buffer(1.5)
for i,(p,t) in bid.items():
    if i in SKIP or t.get('layer')=='-1' : continue
    if p.area<20 or not p.intersects(F): continue
    if p.within(TRENCH.buffer(20)) and i!=271939456 : continue
    if p.bounds[1]>172: continue
    sel[i]=(p,t)
blockers=unary_union([p for p,_ in bid.values()]+[CONC]);bl=[p for i,(p,_) in bid.items()]+[CONC];tree=STRtree(bl)
def clearance(x,z,nx,nz,maxd=45):
    s=LineString([(x+nx*.05,z+nz*.05),(x+nx*maxd,z+nz*maxd)]);best=maxd
    for k in tree.query(s):
        g=bl[k]
        if g.contains(Point(x+nx*.25,z+nz*.25)): return 0
        q=s.intersection(g)
        if not q.is_empty: best=min(best,q.distance(Point(x,z)))
    return best
B=[]
def zpct(poly,q):
    a,b,c,d=poly.bounds;X,Y=np.meshgrid(np.arange(a,c,.5),np.arange(b,d,.5));m=contains_xy(poly,X,Y)
    v=sample(X[m],Y[m]);v=v[~np.isnan(v)];return np.percentile(v,q) if len(v)>3 else np.nan
for i,(p,t) in sel.items():
    if p.geom_type!='Polygon': p=max(polys(p),key=lambda g:g.area)
    p=Polygon(p.exterior)
    if not p.exterior.is_ccw: p=Polygon(list(p.exterior.coords)[::-1])
    ring=list(p.exterior.coords);runs=[];n=len(ring)-1
    vis=[]
    for k in range(n):
        (ax,az),(bx,bz)=ring[k],ring[k+1];L=math.hypot(bx-ax,bz-az)
        if L<.4: continue
        nx,nz=(bz-az)/L,-(bx-ax)/L   # outward for ccw (math orientation in x,z)
        m=max(1,int(L/1.5));cl=[]
        for s in range(m):
            f=(s+.5)/m;cl.append(clearance(ax+(bx-ax)*f,az+(bz-az)*f,nx,nz))
        kinds=['p' if c<.8 else 'l' if c<13 else 's' for c in cl]
        s0=0
        for s in range(1,m+1):
            if s==m or kinds[s]!=kinds[s0]:
                a,b=s0/m,s/m
                mx,mz=ax+(bx-ax)*(a+b)/2+nx*1.2,az+(bz-az)*(a+b)/2+nz*1.2
                kk=kinds[s0]
                if kk!='p' and not SITE.contains(Point(mx,mz)): kk='o'
                runs.append([k,round(a,3),round(b,3),kk,round(min(cl[s0:s]),1)])
                if kk in 'sl':
                    q=LineString([(ax+(bx-ax)*a,az+(bz-az)*a),(ax+(bx-ax)*b,az+(bz-az)*b)]).buffer(4).intersection(p.buffer(-1.2))
                    if not q.is_empty and L*(b-a)>3: vis.append(q)
                s0=s
    if not vis: 
        print('skip hidden',i,t.get('name'));continue
    vz=unary_union(vis)
    top=float(zpct(vz,55)); full=float(zpct(p.buffer(-1),60))
    if np.isnan(top): top=float(t.get('building:levels',4))*3.6+th(*p.centroid.coords[0])+Y0
    parts=[]
    for cp,q in com:
        if not cp.intersects(p): continue
        g=cp.intersection(p)
        for g in polys(g.buffer(-.3).buffer(.3)):
            if g.area<14: continue
            hh=float(zpct(g.buffer(-.6) if g.buffer(-.6).area>4 else g,60))
            if hh>top+2.0:
                parts.append((hh,g.simplify(.4)))
    parts.sort(key=lambda a:-a[0]);out=[];used=Polygon()
    for hh,g in parts[:14]:
        g=g.difference(used)
        for q in polys(g.buffer(-.2).buffer(.2)):
            if q.area>14: 
                q=Polygon(q.exterior);out.append({'h':round(hh-Y0,2),'r':ringpts(q.exterior)})
        used=used.union(g)
    X=[th(x,z) for x,z in ring]
    B.append({'id':i,'name':t.get('name',''),'lv':int(t.get('building:levels',0) or 0),'layer':t.get('layer','0'),'top':round(top-Y0,2),'base':round(float(min(X)),2),'r':ringpts(p.exterior),'runs':runs,'parts':out})
    print(i,t.get('name','')[:24],[int(v) for v in p.bounds],'top',round(top-Y0,1),'base',round(float(min(X)),1),'parts',[(o['h'],len(o['r'])) for o in out][:6])
# ---------------------------------------------------------------- ground surfaces
rf=json.load(open(ROOT+'/data/raw/com_r.json'))['features'];g=defaultdict(list)
osmLane=lambda n:unary_union([LineString(R(e['geometry'])) for e in W.values() if e.get('tags',{}).get('name')==n and 'highway' in e['tags']])
hos=unary_union([osmLane('Hosier Lane'),osmLane('Rutledge Lane')])
for f in rf:
    if not f['geometry']: continue
    q=f['properties'];ps=[Polygon([P(a,b) for a,b in p.exterior.coords]).buffer(0) for p in polys(shape(f['geometry']))]
    k=q['type'];mt=q['surfacematerial'] or ''
    for p in ps:
        if not p.intersects(SITE): continue
        if k in('Road Carriageway','Road Channel'):
            c='road'
            if 'Pitcher' in mt and k=='Road Carriageway' or 'Hosier' in (q['roadsegmentdescription'] or '') or 'Rutledge' in(q['roadsegmentdescription'] or ''): c='sett'
            elif 'Bluestone Paver' in mt: c='laneway'
            g[c].append(p)
        elif k=='Road Tram Formation': g['tram'].append(p)
print({k:len(v) for k,v in g.items()})
solid=unary_union([p for p,_ in sel.values()]+[CONC,Polygon(R(W[271939456]['geometry']))]).buffer(-.05)
OPEN=SITE.difference(solid).difference(TRENCH)
sett=unary_union(g['sett']).buffer(.15).buffer(-.1);tram=unary_union(g['tram']).buffer(.06).buffer(-.05);road=unary_union(g['road']).buffer(.12).buffer(-.1);lw=unary_union(g['laneway']).buffer(.1)
# small mapped lanes missing from the council carriageway layer
sett=sett.union(hos.buffer(1.6)) 
vehicular=unary_union([road,tram,sett,lw]).buffer(.05).buffer(-.05)
vehicular=unary_union([Polygon(p.exterior,[h for h in p.interiors if Polygon(h).area>14]) for p in polys(vehicular)])
# Russell St extension beside Fed Square (OSM centreline)
rse=unary_union([LineString(R(W[i]['geometry'])).buffer(4.2,cap_style=2) for i in(22977507,) if i in W]).intersection(box(80,44,100,166))
vehicular=vehicular.union(rse)
sett=sett.difference(tram).difference(road);lw=lw.difference(sett).difference(tram).difference(road)
FED=Polygon([(-134.5,46),(82,46),(82,170),(-134.5,170)]).difference(vehicular)
grass=[]
for e in W.values():
    t=e.get('tags',{})
    if t.get('landuse')=='grass' or t.get('natural') in('scrub','shrubbery') or t.get('leisure') in('garden','park') or t.get('landuse')=='flowerbed':
        if e['geometry'][0]==e['geometry'][-1] and len(e['geometry'])>3:
            p=Polygon(R(e['geometry'])).buffer(0)
            if p.intersects(OPEN) and p.area<3000: grass.append(p);print('grass',e['id'],{k:v for k,v in t.items()},[int(v) for v in p.bounds],int(p.area))
grass=unary_union(grass).difference(vehicular) if grass else Polygon()
V=vehicular.intersection(OPEN)
S={'tram':tram.intersection(V),'sett':sett.intersection(V),'laneway':lw.intersection(V)}
S['road']=V.difference(unary_union([S['tram'],S['sett'],S['laneway']]))
walk=OPEN.difference(V);S['grass']=grass.intersection(walk);S['fed']=FED.intersection(walk).difference(grass);S['foot']=walk.difference(FED).difference(grass)
def tri(poly,cell=4):
    out=[]
    for p in polys(poly):
        if p.area<.02: continue
        prepare(p);a,b,c,d=p.bounds
        for i in range(int(a//cell),int(c//cell)+1):
            for j in range(int(b//cell),int(d//cell)+1):
                q=box(i*cell,j*cell,i*cell+cell,j*cell+cell)
                if p.contains(q): 
                    x,z=i*cell,j*cell;out+=[[(x,z),(x+cell,z+cell),(x+cell,z)],[(x,z),(x,z+cell),(x+cell,z+cell)]];continue
                r=p.intersection(q)
                for w in polys(r):
                    if w.area<.003: continue
                    for tt in polys(constrained_delaunay_triangles(w)): 
                        c3=list(tt.exterior.coords)[:3]
                        A=(c3[1][0]-c3[0][0])*(c3[2][1]-c3[0][1])-(c3[2][0]-c3[0][0])*(c3[1][1]-c3[0][1])
                        out.append(c3 if A<0 else c3[::-1])
    return out
def pack(tr):
    idx={};v=[];f=[]
    for t in tr:
        for x,z in t:
            k=(round(x*100),round(z*100))
            if k not in idx: idx[k]=len(v)//2;v+=k
            f.append(idx[k])
    return {'v':v,'i':f}
KH=.13
ground={}
for k,p in S.items():
    ground[k]=pack(tri(p.simplify(.02)));print(k,int(p.area),len(ground[k]['v'])//2)
# kerbs: interface of vehicular and walk
kerb=[]
bd=V.boundary.intersection(walk.buffer(.06)).difference(solid.buffer(.25)).difference(S['sett'].buffer(.3)).difference(SITE.boundary.buffer(.5))
for l in lines(linemerge(MultiLineString(lines(bd))) if len(lines(bd))>1 else bd):
    l=l.simplify(.06)
    if l.length>.6: kerb.append([[round(x,2),round(z,2)] for x,z in l.coords])
def orient(k):   # walk side must be on the left of travel
    a,b=k[0],k[1];L=math.hypot(b[0]-a[0],b[1]-a[1]);mx,mz=(a[0]+b[0])/2,(a[1]+b[1])/2;nx,nz=(b[1]-a[1])/L*.3,-(b[0]-a[0])/L*.3
    return k if walk.contains(Point(mx+nx,mz+nz)) else k[::-1]
kerb=[orient(k) for k in kerb];print('kerbs',len(kerb))
# ---------------------------------------------------------------- tram / rail / platforms
def clipw(e,area): 
    return [[[round(x,2),round(z,2)] for x,z in l.simplify(.03).coords] for l in lines(LineString(R(e['geometry'])).intersection(area)) if l.length>1]
tramw=[];rail=[];plat=[];roofs=[];tstops=[];steps=[];fences=[]
UND=TRENCH.union(CONC).union(box(-222,53,-162,153))
for e in W.values():
    t=e.get('tags',{});rw=t.get('railway')
    if rw=='tram': tramw+=clipw(e,SITE.buffer(4))
    elif rw=='rail' and t.get('layer','0') not in('-2','-3','-4') and 'Loop' not in t.get('name','')+'x' or (rw=='rail' and t.get('layer','0') in('0','-1') ): rail+=[[t.get('name',''),l] for l in clipw(e,UND.union(box(-440,56,-400,128)).union(box(-162,50,60,150)))]
    if rw=='platform' and t.get('layer')=='-1' or (rw=='platform' and 'Trains' in t.get('network','')):
        p=clean(Polygon(R(e['geometry']))).intersection(UND)
        for q in polys(p):
            if q.area>20: plat.append({'n':t.get('name',''),'r':ringpts(q.exterior)})
    elif rw=='platform' and e['geometry'][0]==e['geometry'][-1]:
        p=clean(Polygon(R(e['geometry'])))
        if p.intersects(SITE):
            for q in polys(p.intersection(SITE)): tstops.append({'n':t.get('name',''),'r':ringpts(q.exterior)})
    if t.get('building')=='roof' and t.get('layer')=='1':
        p=clean(Polygon(R(e['geometry'])))
        if p.intersects(TRENCH) and p.area>10: 
            for q in polys(p.intersection(box(-402,30,-160,170))): roofs.append({'h':round(float(zpct(q,50))-Y0,2),'r':ringpts(q.exterior),'id':e['id']})
    if t.get('highway')=='steps': 
        l=LineString(R(e['geometry']))
        if l.intersects(SITE): steps.append({'id':e['id'],'l':t.get('layer','0'),'inc':t.get('incline'),'n':t.get('step_count'),'p':[[round(x,2),round(z,2)] for x,z in l.coords]})
print('tram',len(tramw),'rail',len(rail),'plat',len(plat),[p['n'] for p in plat],'stops',[(p['n'],p['r'][0]) for p in tstops],'roofs',len(roofs))
# ---------------------------------------------------------------- point features
pts=defaultdict(list)
okp=lambda x,z:OPEN.contains(Point(x,z))
vb=V.buffer(-.3)
trees=json.load(open(ROOT+'/data/raw/com_t.json'));tp=[]
for t in trees:
    x,z=P(t['longitude'],t['latitude'])
    if not okp(x,z): continue
    v=sample(*[a.ravel() for a in np.meshgrid(x+np.arange(-2.5,2.6,.4),z+np.arange(-2.5,2.6,.4))]);h=float(np.nanpercentile(v,90))-Y0-float(th(x,z)) if not np.isnan(v).all() else 6
    pts['tree'].append([round(x,2),round(z,2),round(min(max(h,4.5),17),1),t['common_name'],t['age_description']]);tp.append((x,z))
for e in D:
    if e['type']=='node' and e.get('tags',{}).get('natural')=='tree':
        x,z=P(e['lon'],e['lat'])
        if okp(x,z) and all(math.hypot(x-a,z-b)>3.5 for a,b in tp):
            v=sample(*[a.ravel() for a in np.meshgrid(x+np.arange(-2,2.1,.4),z+np.arange(-2,2.1,.4))]);h=float(np.nanpercentile(v,90))-Y0-float(th(x,z))
            pts['tree'].append([round(x,2),round(z,2),round(min(max(h,4.5),15),1),e['tags'].get('species','plane'),'']);tp.append((x,z))
seen=defaultdict(list)
def add(k,x,z,*a,near=.5):
    if any(math.hypot(x-c[0],z-c[1])<near for c in seen[k]): return
    seen[k].append((x,z));pts[k].append([round(x,2),round(z,2),*a])
def edgeang(x,z):  # facing towards nearest kerb/building line
    pt=Point(x,z);b=min(lines(V.boundary),key=lambda l:l.distance(pt)) if not V.is_empty else None
    s=b.project(pt);a,c=b.interpolate(max(0,s-.6)),b.interpolate(s+.6);return round(math.atan2(c.y-a.y,c.x-a.x),2)
km={'Bollard':'bollard','Bicycle Rails':'hoop','Seat':'seat','Floral Crate/Planter Box':'planter','Litter Bin':'bin','Drinking Fountain':'fountain','Information Pillar':'pillar'}
for f in json.load(open(ROOT+'/data/raw/com_f.json')):
    x,z=P(float(f['longitude']),float(f['latitude']))
    if f['type'] in km and okp(x,z) and not vb.contains(Point(x,z)) and 'Socket' not in f['description']:
        add(km[f['type']],x,z,edgeang(x,z),f['description'][:46])
om={('amenity','telephone'):'phone',('amenity','post_box'):'post',('emergency','fire_hydrant'):'hydrant',('highway','street_lamp'):'lamp',('barrier','turnstile'):'gate',('man_made','street_cabinet'):'cabinet',('amenity','bench'):'seat',('amenity','waste_basket'):'bin',('amenity','bicycle_parking'):'hoop',('barrier','block'):'block',('barrier','bollard'):'bollard',('highway','traffic_signals'):'signal',('tourism','artwork'):'art',('amenity','ticket_validator'):'gate',('amenity','clock'):'clock',('man_made','flagpole'):'flag',('railway','signal'):'railsig',('railway','subway_entrance'):'subway'}
for e in D:
    if e['type']!='node': continue
    for (k,v),n in om.items():
        if e.get('tags',{}).get(k)==v:
            x,z=P(e['lon'],e['lat'])
            if n in('gate','railsig','signal','clock'): ok=SITE.contains(Point(x,z))
            else: ok=okp(x,z) and not vb.contains(Point(x,z)) and not e['tags'].get('level','0').startswith('-')
            if ok: add(n,x,z,edgeang(x,z),e['tags'].get('name',''),near=.5 if n in('gate','bollard') else 1.6)
print({k:len(v) for k,v in pts.items()});print('gates',[(p[0],p[1]) for p in pts['gate']])
# ---------------------------------------------------------------- crossings & pedestrian graph
cross=[];ped={'n':[],'e':[]};nid={}
clear=OPEN.buffer(.3)
def node(x,z):
    k=(round(x,1),round(z,1))
    if k not in nid: nid[k]=len(ped['n']);ped['n'].append([round(x,2),round(z,2)])
    return nid[k]
for e in W.values():
    t=e.get('tags',{});h=t.get('highway')
    if h not in('footway','pedestrian','service','living_street') or t.get('area')=='yes' or t.get('layer','0').startswith('-') or t.get('tunnel') or t.get('indoor'): continue
    if h=='service' and t.get('name') not in('Hosier Lane','Rutledge Lane'): continue
    r=R(e['geometry']);cr=t.get('footway')=='crossing' or 'crossing' in t and t.get('footway')!='sidewalk'
    l=LineString(r)
    if cr:
        for q in lines(l.intersection(V)):
            if q.length>4 and SITE.contains(q): cross.append({'p':[[round(x,2),round(z,2)] for x,z in q.simplify(.3).coords],'sig':t.get('crossing')=='traffic_signals'})
    for a,b in zip(r,r[1:]):
        s=LineString([a,b])
        if s.length<.3 or not clear.contains(s): continue
        A,Bn=node(*a),node(*b)
        c=0
        if s.intersection(vb).length>2 and h=='footway': c=1 if abs(b[0]-a[0])>abs(b[1]-a[1]) else 2
        ped['e'].append([A,Bn,c])
print('cross',len(cross),'ped',len(ped['n']),len(ped['e']))
cl=[]
for e in W.values():
    t=e.get('tags',{})
    if t.get('highway') in('secondary','tertiary','unclassified') and t.get('lanes')=='2' and t.get('oneway')=='yes' and t.get('name') in('Flinders Street','Russell Street'): cl+=clipw(e,SITE.intersection(S['road'].buffer(.2)))
# ---------------------------------------------------------------- boundary hoardings
hb=lines(SITE.boundary.difference(unary_union([p.buffer(.05) for p,_ in bid.values()]+[CONC,TRENCH.buffer(1),Polygon(R(W[271939456]['geometry']))])))
hoard=[[[round(x,2),round(z,2)] for x,z in l.coords] for l in hb if l.length>.5];print('hoardings',hoard)
# ---------------------------------------------------------------- AO map: sky visibility at ground level, 1 m
hm=DTM.copy();
for b in B:
    m=contains_xy(Polygon(b['r']),GX,GZ);hm[m]=np.maximum(hm[m],b['top'])
    for q in b['parts']: m=contains_xy(Polygon(q['r']),GX,GZ);hm[m]=np.maximum(hm[m],q['h'])
m=contains_xy(Polygon(R(W[271939456]['geometry'])),GX,GZ);hm[m]=15;m=contains_xy(CONC,GX,GZ);hm[m]=6
m=contains_xy(TRENCH,GX,GZ);hm[m]=-6
base=np.where(contains_xy(solid,GX,GZ),np.nan,DTM);base[m]=-6
vis=np.zeros_like(hm);N=24
for k in range(N):
    a=2*math.pi*k/N;hz=np.zeros_like(hm)
    for r in(1,2,3,4.5,6.5,9,12,16,21,28,38):
        dx,dz=int(round(math.cos(a)*r)),int(round(math.sin(a)*r));s=np.roll(hm,(-dz,-dx),(0,1));hz=np.maximum(hz,(s-hm)/r)
    vis+=np.cos(np.arctan(hz))**2
vis/=N;inside=contains_xy(solid,GX,GZ);w=(~inside).astype(float)
a,b=nconv(vis*w,w,1.2);vis=np.where(b>.02,a/np.maximum(b,1e-6),.5)
for tr in pts['tree']:
    d=np.hypot(GX-tr[0],GZ-tr[1]);vis*=1-.3*np.clip(1-d/(tr[2]*.42),0,1)
Image.fromarray((np.clip(vis,0,1)*255).astype('u1')).save(ROOT+'/src/ao.png',optimize=True)
json.dump({'terrain':{'x0':X0,'z0':ZA,'w':len(xs),'h':len(zs),'d':[int(round(v*100)) for v in DTM.ravel()]},'ground':ground,'kerb':kerb,'buildings':B,'tram':tramw,'rail':rail,'platforms':plat,'canopies':roofs,'tramstops':tstops,'steps':steps,'pts':pts,'cross':cross,'ped':ped,'centre':cl,'hoard':hoard,
 'station':ringpts(clean(Polygon(R(W[271939456]['geometry'])),.05).exterior),'dome':ringpts(Polygon(R(W[271939464]['geometry'])).exterior),'concourse':ringpts(CONC.exterior),'verandah':ringpts(Polygon(R(W[271939466]['geometry'])).exterior),
 'townhall':ringpts(Polygon(R(W[1290607302]['geometry'])).exterior),'fedentry':ringpts(Polygon(R(W[1290599791]['geometry'])).exterior),'trench':ringpts(TRENCH.exterior),'site':ringpts(SITE.exterior)},open(ROOT+'/src/world.json','w'),separators=(',',':'))
print(os.path.getsize(ROOT+'/src/world.json'))
