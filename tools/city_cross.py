"""Southern Cross station and the Collins Street viaduct -> data/city/cross.json; levels the rail yard in dtm.npz once.
Platforms, tracks, stairs and columns: OpenStreetMap. Roof and viaduct heights: City of Melbourne 2018 surface survey."""
import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from citylib import *
import numpy as np,math,pickle
from scipy.ndimage import gaussian_filter,distance_transform_edt as edt
from PIL import Image,ImageDraw
from shapely.geometry import Polygon,LineString,Point,box,MultiPolygon
from shapely.ops import unary_union
PY,RY,CY,BY=-1.6,-2.7,7.0,5.0
r2=lambda v:round(float(v),2);ring=lambda c:[[r2(a),r2(b)] for a,b in list(c)[:-1]]
def polys(g):
    if g.is_empty: return []
    if g.geom_type=='Polygon': return [g] if g.area>.3 else []
    return [p for q in getattr(g,'geoms',[]) for p in polys(q)]
def lines(g):
    if g.is_empty: return []
    if g.geom_type=='LineString': return [g]
    return [l for q in getattr(g,'geoms',[]) for l in lines(q)]
poly=lambda i:Polygon(R(W[i]['geometry'])).buffer(0)
foot=poly(33261083)
S=np.load(CD+'surf.npz');md=S['md'];SX,SZ=int(S['x0']),int(S['z0'])
B=pickle.load(open(CD+'bld.pkl','rb'));sc=[b for b in B['BL'] if b['id']==33261083]
tower=unary_union([Polygon(b['r']).buffer(0) for b in sc if b['y0']>12 and abs(b['y1']-24.7)>.3]).buffer(.05)
# ---- platforms, tracks
ids=(113695111,185447214,185447226,236157853,113695099,1474272167,236157850,1474272166,113695106,1474272165,393558711)
clip=box(-1600,-640,-1330,-226);PF={i:poly(i) for i in ids}
rails=[]
for e in W.values():
    t=e['tags']
    if t.get('railway')=='rail' and t.get('tunnel')!='yes' and e.get('geometry'):
        l=LineString(R(e['geometry']))
        for q in lines(l.intersection(box(-1600,-700,-1340,-60))):
            if q.length>4: rails.append(q)
allp=unary_union(list(PF.values()))
yard=unary_union([allp.buffer(.4),*[r.buffer(3) for r in rails]]).buffer(4).buffer(-4)
# platforms trimmed clear of the trains
trk=unary_union([r.buffer(1.72,cap_style=2) for r in rails]);out={}
P={}
for i,p in PF.items():
    q=max(polys(p.difference(trk).intersection(clip)),key=lambda a:a.area).simplify(.1);P[i]=q
walk=B['WALK'].buffer(-.3)
# islands sharing one slab: join the pairs that touch
isl=polys(unary_union([p.buffer(.35) for p in P.values()]).buffer(-.35).difference(trk));print('islands',[(round(p.area),[round(v) for v in p.bounds]) for p in isl])
# ---- terrain
z=np.load(CD+'dtm.npz');d=z['d'].copy();X0,Z0=int(z['x0']),int(z['z0'])
def mask(g):
    im=Image.new('1',(d.shape[1],d.shape[0]));dr=ImageDraw.Draw(im)
    for p in polys(g):
        dr.polygon([(a-X0,b-Z0) for a,b in p.exterior.coords],fill=1)
        for h in p.interiors: dr.polygon([(a-X0,b-Z0) for a,b in h.coords],fill=0)
    return np.array(im)
xs=np.arange(-1744,-1308,4);prof=[float(np.nanmedian(md[-213-SZ:-203-SZ,x-1-SX:x+2-SX]))-10.2 for x in xs]
prof=np.array(prof);ok=np.isfinite(prof);print('survey gaps',int((~ok).sum()));prof=np.interp(xs,xs[ok],prof[ok]);prof=np.convolve(np.pad(prof,3,mode='edge'),np.ones(7)/7,'valid')
g0=lambda x,q:float(d[int(q)-Z0,int(x)-X0])
BX=-1406   # abutment: bridge to the west, solid approach to the east
if 'cross' not in z.files:
    m=mask(yard.intersection(box(-1600,-680,-1340,-60)).buffer(-1.5));dist=edt(~m)
    o=d.copy();xx=np.arange(d.shape[1])+X0;zz=(np.arange(d.shape[0])+Z0)[:,None]
    east=(xx[None,:]>-1392)&(zz>-470)&(zz<-226);k=np.clip(dist/np.where(east,26,7),0,1);k=k*k*(3-2*k)
    d=(np.where(east,PY-.15,RY-.25)*(1-k)+o*k).astype('f4');d[m]=RY-.25
    # approach embankment of Collins Street
    for x in range(BX,-1318):
        h=float(np.interp(x,xs,prof));a=min(1,max(0,(-1318-x)/12))
        for q in range(-223,-190):
            e=min(1,max(0,min(q+223,-191-q)/1.5));d[q-Z0,x-X0]=(h*a+o[q-Z0,x-X0]*(1-a))*e+d[q-Z0,x-X0]*(1-e)
    for x in range(BX-34,BX-6):   # clear the smoothed hump under the bridge
        for q in range(-223,-190): d[q-Z0,x-X0]=min(d[q-Z0,x-X0],RY-.1)
    kw={k:z[k] for k in z.files if k!='d'};np.savez_compressed(CD+'dtm.npz',d=d,cross=1,**kw);print('terrain levelled')
z=np.load(CD+'dtm.npz');d=z['d'].copy();d[mask(yard.intersection(box(-1600,-680,-1340,-224)).buffer(-1.5))]=RY-.62   # solid approach runs on a little under the deck
for x in range(BX-6,-1394):
    for q in range(-223,-190):
        e=min(1,max(0,min(q+223,-191-q)/1.5));d[q-Z0,x-X0]=(float(np.interp(x,xs,prof))-.04)*e+d[q-Z0,x-X0]*(1-e)
np.savez_compressed(CD+'dtm.npz',d=d,**{k:z[k] for k in z.files if k!='d'})
br=dict(x0=int(xs[0]),dx=4,h=[r2(v) for v in prof],x1=BX+6,z0=-222,z1=-192.5)
hb=lambda x:float(np.interp(x,xs,prof))
# ---- concourses
en=[(-1448,-1424)]
conc=unary_union([poly(478465692),box(-1507,-272.4,-1385,-249),box(-1447,-250,-1385,-224),box(-1447,-226,-1425,-221.5)]).buffer(.2).buffer(-.2).intersection(foot.buffer(8))
rooms=[Polygon(b['r']).buffer(0) for b in sc if b['gnd']];conc=max(polys(conc.difference(unary_union(rooms).buffer(.2))),key=lambda a:a.area)
br1=box(-1517,-444.5,-1348,-423)
def land(p):  # which platform a stair foot stands on
    q=min(isl,key=lambda a:a.distance(Point(p)));return q
ST=[]
def stair(a,ya,b,yb,w,kind): ST.append([r2(a[0]),r2(a[1]),ya,r2(b[0]),r2(b[1]),yb,w,kind])
def fit(a,ya,b,w,kind):
    q=land(b);c=q.buffer(-(w/2+.15));p=Point(b)
    if not c.is_empty and not c.contains(p):   # nudge sideways into the platform
        t=c.intersection(LineString([(b[0]-14,b[1]),(b[0]+14,b[1])]))
        if not t.is_empty: n=t.interpolate(t.project(p)) if t.geom_type=='LineString' else p;dx=n.x-b[0];b=(n.x,b[1]);a=(a[0]+dx,a[1])
    ok=q.buffer(.05).contains(LineString([b,(b[0],b[1])]).buffer(w/2-.1,cap_style=3));print('stair',[round(v,1) for v in (*a,*b)],'on platform',ok);stair(a,ya,b,PY,w,kind)
for a,b in (((-1437,-272),(-1440.4,-288.4)),((-1460.8,-272),(-1463.8,-289)),((-1479.6,-272),(-1483,-290)),((-1501,-272),(-1504.2,-289))): fit(a,CY,b,3.5,1)
for a,b,w,k in (((-1511.5,-423.4),(-1508.2,-404.6),4,1),((-1492.4,-423.4),(-1489.2,-406),4,1),((-1468.3,-423.4),(-1465,-408),4,1),((-1445,-423.4),(-1441.5,-404),3.2,0),((-1422.6,-423.4),(-1419,-403),3.2,0),((-1400.8,-423.4),(-1397,-404),3.2,0)): fit(a,BY,b,w,k)
dt=lambda x,q:float(d[int(round(q))-Z0,int(round(x))-X0])
land1=box(-1370.5,-265,-1361.5,-252);stair((-1361.6,-257.2),3.5,(-1346,-256.6),r2(dt(-1346,-257)+.13),4.4,1);stair((-1385.2,-258.6),CY,(-1370.3,-257.6),3.5,4.4,1)
stair((-1367.5,-423.4),BY,(-1363.6,-405),r2(dt(-1364,-405)+.13),4,0)
hole=unary_union([LineString([(s[0],s[1]),(s[3],s[4])]).buffer(s[6]/2+.05,cap_style=2) for s in ST])
# ---- columns: the small round walls of the indoor map
f=md[-470-SZ:-200-SZ,-1570-SX:-1300-SX]-10.2;tm=np.zeros(f.shape,bool);im=Image.new('1',(f.shape[1],f.shape[0]));dr=ImageDraw.Draw(im)
for p in polys(foot): dr.polygon([(a+1570,b+470) for a,b in p.exterior.coords],fill=1)
for p in polys(tower.buffer(2)): dr.polygon([(a+1570,b+470) for a,b in p.exterior.coords],fill=0)
tm=np.array(im)&(f>8.5)&(f<26);a=gaussian_filter(np.where(tm,f,0),2.6);b=gaussian_filter(tm.astype(float),2.6);a2=gaussian_filter(np.where(tm,f,0),12);b2=gaussian_filter(tm.astype(float),12)
rf=np.where(b>.25,a/np.maximum(b,1e-6),a2/np.maximum(b2,1e-6))
def rh(x,q):
    i=min(max(x+1570,0),f.shape[1]-1.01);j=min(max(q+470,0),f.shape[0]-1.01);a,b=int(i),int(j);u,v=i-a,j-b;return float((rf[b,a]*(1-u)+rf[b,a+1]*u)*(1-v)+(rf[b+1,a]*(1-u)+rf[b+1,a+1]*u)*v)
col=[]
for e in W.values():
    t=e['tags']
    if t.get('indoor')=='wall' and t.get('level')=='0;1;2':
        c=Polygon(R(e['geometry'])).centroid
        if foot.contains(c) and not hole.buffer(.5).contains(c): col.append([r2(c.x),r2(c.y),r2(rh(c.x,c.y)-.5 if not tower.contains(c) else 12.1)])
print('columns',len(col),'roof',rf[tm].min(),rf[tm].max())
rv=[];ri=[];ix={};G=4
def vx(x,q):
    k=(round(x,1),round(q,1))
    if k not in ix: ix[k]=len(rv)//3;rv.extend([k[0],round(rh(*k),1),k[1]])
    return ix[k]
rp=foot.difference(tower).buffer(0)
for x in range(-1552,-1316,G):
    for q in range(-452,-212,G):
        for p in polys(box(x,q,x+G,q+G).intersection(rp)):
            c=list(p.exterior.coords)[:-1]
            if p.area<.4: continue
            if len(c)==4 and p.area>15.9: v=[vx(*k) for k in ((x,q),(x+G,q),(x+G,q+G),(x,q+G))];ri+=[v[0],v[2],v[1],v[0],v[3],v[2]];continue
            h=list(p.convex_hull.exterior.coords)[:-1];v=[vx(*k) for k in h]
            A=sum(h[i][0]*h[(i+1)%len(h)][1]-h[(i+1)%len(h)][0]*h[i][1] for i in range(len(h)))
            for i in range(1,len(v)-1): ri+=[v[0],v[i+1],v[i]] if A>0 else [v[0],v[i],v[i+1]]
# glass walls round the edge of the roof, open below
gl=[]
fx=list(foot.exterior.coords)
for a,b in zip(fx,fx[1:]):
    L=math.dist(a,b);n=max(1,round(L/7))
    for i in range(n):
        p=[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n];q=[a[0]+(b[0]-a[0])*(i+1)/n,a[1]+(b[1]-a[1])*(i+1)/n];m=Point((p[0]+q[0])/2,(p[1]+q[1])/2)
        if tower.buffer(1).contains(m): continue
        side='s' if m.y>-240 else 'n' if m.y<-405 else 'e' if m.x>-1380 else 'w';y0={'s':CY+4 if m.x<-1400 else 7,'n':BY+4,'e':4.6,'w':6}[side]
        gl.append([r2(p[0]),r2(p[1]),r2(q[0]),r2(q[1]),y0,r2(rh(*p)),r2(rh(*q)),side])
# ---- standing trains: long, nearly straight platform faces
TR=[]
def face(l,a0,n):
    s=l.project(Point(a0));o=[]
    for k in range(n):
        u=s+12+k*23.9
        if u>l.length-12: break
        p,q=l.interpolate(u-8),l.interpolate(u+8);m=l.interpolate(u);o.append([r2(m.x),r2(m.y),round(math.atan2(q.y-p.y,q.x-p.x),4)])
    return o
for wid,at in ((45482104,-405),(856995247,-405),(45482282,-405),(856995252,-402),(961587052,-400),(45482597,-440)):
    l=LineString(R(W[wid]['geometry']));
    if l.coords[0][1]>l.coords[-1][1]: l=LineString(l.coords[::-1])
    p0=l.intersection(LineString([(-1700,at),(-1300,at)]));p0=p0 if p0.geom_type=='Point' else l.interpolate(0);t=face(l,(p0.x,p0.y),6 if at<-404 else 3);TR.append(t)
print('trains',[len(t) for t in TR])
# ---- people: platforms, stairs, concourses
N=[];E=[]
def node(x,q,y): N.append([r2(x),r2(q),r2(y)]);return len(N)-1
def path(*p): v=[node(*k) for k in p];[E.append([a,b]) for a,b in zip(v,v[1:])];return v
near=lambda x,q,y,t=.1:next((i for i,n in enumerate(N) if math.dist((n[0],n[1],n[2]),(x,q,y))<t),None)
top={};hs=[]
for s in ST:
    a=(s[0],s[1]);b=(s[3],s[4]);L=math.dist(a,b);u=((b[0]-a[0])/L,(b[1]-a[1])/L)
    v=path((a[0]-u[0]*1.6,a[1]-u[1]*1.6,s[2]),(a[0]+u[0]*1.2*s[7],a[1]+u[1]*1.2*s[7],s[2]),(b[0]-u[0]*1.2*s[7],b[1]-u[1]*1.2*s[7],s[5]),(b[0]+u[0]*1.6,b[1]+u[1]*1.6,s[5]));top.setdefault(s[2],[]).append(v[0]);hs.append((v[3],s[5]))
c=sorted([i for i in top[CY] if N[i][1]>-285],key=lambda i:N[i][0]);[E.append([a,b]) for a,b in zip(c,c[1:])];v=path((-1436,-262,CY),(-1436,-246,CY),(-1436,-232,CY));E.append([min(c,key=lambda i:math.dist(N[i][:2],(-1436,-262))),v[0]])
c=sorted(top[BY],key=lambda i:N[i][0]);m=[node(N[i][0],-434,BY) for i in c];[E.append([a,b]) for a,b in zip(c,m)];[E.append([a,b]) for a,b in zip(m,m[1:])]
lo=[i for i,y in hs if y==3.5];hi=[i for i in top.get(3.5,[])];[E.append([a,b]) for a in lo for b in hi]
for p in isl:   # a line down each platform
    c=[]
    for q in range(-455,-232,16):
        g=lines(p.intersection(LineString([(-1700,q),(-1300,q)])))
        if g:
            g=max(g,key=lambda a:a.length)
            if g.length>2.2:
                m=g.centroid
                if hole.buffer(.5).contains(m): 
                    e=g.difference(hole.buffer(.7));e=lines(e)
                    if not e: continue
                    m=max(e,key=lambda a:a.length).centroid
                    if max(e,key=lambda a:a.length).length<.9: continue
                c.append(node(m.x,m.y,PY))
    for a,b in zip(c,c[1:]):
        if not LineString([N[a][:2],N[b][:2]]).crosses(hole) : E.append([a,b])
    for i,y in hs:
        if y==PY and p.buffer(1).contains(Point(N[i][:2])):
            for k in sorted(c,key=lambda k:math.dist(N[k],N[i]))[:3]:
                if not LineString([N[k][:2],N[i][:2]]).intersects(hole): E.append([i,k]);break
deg=[0]*len(N)
CUTS=pickle.load(open(CD+'rail.pkl','rb'))['cut']   # the Loop lines leave the yard in cuttings (rail.js)
O=dict(py=PY,ry=RY,cy=CY,by=BY,pf=[ring(p.exterior.coords) for p in isl],num=[[W[i]['tags']['ref'],*[r2(v) for v in P[i].representative_point().coords[0]]] for i in ids],
 bed=[ring(p.exterior.coords) for z0,z1 in((-700,-530),(-530,-224)) for p in polys(yard.intersection(box(-1600,z0,-1340,z1)).simplify(.4).difference(CUTS))],rails=[[[r2(a),r2(b)] for a,b in q.simplify(.05).coords] for r in rails for q in lines(r.difference(CUTS.buffer(.4)).intersection(box(-1700,-720,-1300,-224))) if q.length>1],
 roof=[rv,ri],sof=[ring(p.exterior.coords) for p in polys(tower.simplify(.1))],conc=ring(conc.exterior.coords),br1=ring(br1.exterior.coords),ld=ring(land1.exterior.coords),st=ST,col=col,gl=gl,br=br,tr=TR,walk=dict(n=N,e=E),
 yard=[ring(p.exterior.coords) for p in polys(yard.intersection(box(-1600,-640,-1340,-226)).simplify(1))])
s=json.dumps(O,allow_nan=False,separators=(',',':'));open(CD+'cross.json','w').write(s);print(len(s),'bytes','roof tris',len(ri)//3,'rails',len(rails),'walk',len(N),len(E))
