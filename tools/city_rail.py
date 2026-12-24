"""The open railway that joins the stations: Jolimont yard, the rail hall under Federation Square and Swanston Street,
the approach yard and viaduct west of Flinders Street, the ramps into the Loop portals, the Batman Avenue bridge.
Plan: OpenStreetMap. Heights: City of Melbourne 2018 surface survey.
  city_rail.py area   -> data/city/rail.pkl, levels the rail beds in dtm.npz (always from dtm_before_rail.npz); run before build_city
  city_rail.py        -> data/city/rail.json; run after city_under"""
import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from citylib import *
import numpy as np,math,pickle,heapq
from scipy.ndimage import gaussian_filter,gaussian_filter1d,median_filter,distance_transform_edt as edt
from PIL import Image,ImageDraw
from shapely.geometry import Polygon,LineString,Point,box
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles,segmentize
r2=lambda v:round(float(v),2);ring=lambda c:[[r2(a),r2(b)] for a,b in list(c)[:-1]]
def polys(g):
    if g.is_empty: return []
    if g.geom_type=='Polygon': return [g] if g.area>.3 else []
    return [p for q in getattr(g,'geoms',[]) for p in polys(q)]
def lines(g):
    if g.is_empty: return []
    if g.geom_type=='LineString': return [g]
    return [l for q in getattr(g,'geoms',[]) for l in lines(q)]
RY=-2.7                                    # rail top at Southern Cross
railY=lambda x:float(np.interp(x,[-450,-400,-360,-300,-240,-160],[-5.0,-5.35,-5.7,-6.05,-6.4,-6.4]))+.26   # rail top, Flinders Street
HX0,HX1=-216.,101.                         # rail hall
CH,BU,CA_,NO,CC=(8002758,1408190499),(291410748,),(45415435,),(45526180,),(8037697,)
LOOPW={*CH,*BU,*CA_,*NO,*CC}
RAMP=dict(clifton=(67759989,),burnley=(856995258,),caulfield=(67760045,),circle=(26833290,))
NRAMP=(26833270,1408190500)
VIA={i for i,e in W.items() if e['tags'].get('railway')=='rail' and e['tags'].get('bridge')=='yes'}
RW={}
for i,e in W.items():
    t=e['tags']
    if t.get('railway')!='rail' or i in LOOPW or t.get('layer') in('-3','-4') or (t.get('layer')=='-2' and i not in NRAMP): continue
    RW[i]=LineString(R(e['geometry']))
Z=np.load(CD+'dtm_before_rail.npz');DT=Z['d'];X0,Z0=int(Z['x0']),int(Z['z0']);MD=np.load(CD+'surf.npz')['md']-10.2;GH,GW=DT.shape
IX=lambda x,z:(min(max(int(round(z))-Z0,0),GH-1),min(max(int(round(x))-X0,0),GW-1))
BRP=None
EAST=box(HX1-1,48,622,302);WEST=box(-712,45,-440,140);SOUTH=box(-1470,-224,-1330,-8)
ramps_of=[i for v in RAMP.values() for i in v]
bridge=Polygon(R(W[304076914]['geometry'])).buffer(0)
BZ=np.arange(30,292,5.);BY=[]
for z in BZ:
    c=bridge.intersection(LineString([(200,z),(500,z)]));a,b=(c.bounds[0]+3,c.bounds[2]-3) if not c.is_empty else (305,330)
    v=[MD[IX(x,z)] for x in np.arange(a,max(b,a+1),2.)];BY.append(float(np.nanmedian(v)))
BY=gaussian_filter1d(np.array(BY),1.5,mode='nearest');by=lambda x,z:float(np.interp(z,BZ,BY))
# ---- height field over the open tracks (rail top)
num=np.zeros(DT.shape,'f4');den=np.zeros(DT.shape,'f4')
for i,l in RW.items():
    if i in ramps_of: continue
    for area,kind in((EAST,0),(WEST,1),(SOUTH,1),(box(-1400,-60,-700,140),2)):
        if kind==2 and i not in VIA: continue
        if kind!=2 and i in VIA and area is not SOUTH: continue
        for q in lines(l.intersection(area)):
            s=np.arange(0,q.length,1.);p=[q.interpolate(v).coords[0] for v in s]
            if len(p)<3: continue
            a=np.array([MD[IX(*v)] for v in p]);b=np.array([DT[IX(*v)] for v in p])
            v=np.where(np.isfinite(a),np.minimum(a,b+1.2),b) if kind==0 else a
            if kind==0: v=np.where([bridge.buffer(3).contains(Point(c)) for c in p],np.nan,v)      # Batman Avenue passes above
            if area is SOUTH: v=np.where(np.array([c[1] for c in p])<-150,-1.4,np.where(v>.9,np.nan,v))      # a tower and Collins Street stand above the tracks there
            if W[i]['tags'].get('tunnel')=='yes' and kind==0: v[:]=np.nan
            ok=np.isfinite(v)
            if ok.sum()<3: continue
            v=np.interp(s,s[ok],v[ok]);v=gaussian_filter1d(median_filter(v,size=min(41,len(v)//2*2+1),mode='nearest'),9,mode='nearest')
            for (x,zz),h in zip(p,v):
                if kind==1 and area is WEST and x>-500: k=(x+500)/60;h=h*(1-k)+railY(x)*k
                if area is SOUTH and zz<-150: k=min(1,(-150-zz)/70);h=h*(1-k)+RY*k
                j,ii=IX(x,zz);num[j,ii]+=h;den[j,ii]+=1
F=gaussian_filter(num,6)/np.maximum(gaussian_filter(den,6),1e-9);DEN=gaussian_filter(den,6);F[DEN<1e-7]=np.nan;del num,den
def top(x,z):
    v=F[IX(x,z)]
    if np.isfinite(v): return float(v)
    j,i=IX(x,z);w=F[max(0,j-12):j+13,max(0,i-12):i+13];return float(np.nanmean(w)) if np.isfinite(w).any() else float(DT[j,i])+.3
E0=float(np.mean([top(HX1+1,z) for z in range(66,142,4)]));hallY=lambda x:float(np.interp(x,[-240,-160,HX1],[-6.14,-6.14,E0]))
print('hall east end rail',round(E0,2))
allt=lambda area,skip=():unary_union([q.buffer(4.6) for i,l in RW.items() if i not in skip and i not in VIA for q in lines(l.intersection(area))])
A_E=unary_union([p for p in polys(allt(EAST,(131714608,131714609)).buffer(8).buffer(-8))]);A_E=A_E.intersection(box(HX1-1,48,622,300))
A_W=allt(WEST).buffer(6).buffer(-6).intersection(box(-712,45,-440,140));A_S=allt(SOUTH).buffer(6).buffer(-6).intersection(SOUTH)
cut_line={k:LineString([c for i in v for c in RW[i].coords]) for k,v in RAMP.items()}
if cut_line['circle'].coords[0][0]>cut_line['circle'].coords[-1][0]: cut_line['circle']=LineString(list(cut_line['circle'].coords)[::-1])
for k in('clifton','burnley','caulfield'):   # downhill, away from the platforms
    if cut_line[k].coords[0][1]<cut_line[k].coords[-1][1]: cut_line[k]=LineString(list(cut_line[k].coords)[::-1])
nl=sorted([c for i in NRAMP for c in RW[i].coords]);cut_line['north']=LineString([c for k,c in enumerate(nl) if not k or c[0]-nl[k-1][0]>.5])
HW=2.35;CUT=unary_union([l.buffer(HW,cap_style=2) for l in cut_line.values()])
AREA=unary_union([A_E,A_W,A_S]).difference(CUT)
if len(sys.argv)>1 and sys.argv[1]=='area':
    def mask(g):
        im=Image.new('1',(GW,GH));dr=ImageDraw.Draw(im)
        for p in polys(g):
            dr.polygon([(a-X0,b-Z0) for a,b in p.exterior.coords],fill=1)
            for h in p.interiors: dr.polygon([(a-X0,b-Z0) for a,b in h.coords],fill=0)
        return np.array(im)
    whole=unary_union([A_E,A_W,A_S,box(-441,56,-402,126),box(95,58,104,147)]);m=mask(whole);dist,idx=edt(~m,return_indices=True)
    fz=F.copy();bad=~np.isfinite(fz)|~m;ii=edt(bad,return_distances=False,return_indices=True);fz=fz[ii[0],ii[1]]
    for x in range(-441,-401): fz[56-Z0:127-Z0,x-X0]=railY(x)-.1
    bed=fz-.3;d=DT.copy();near=dist<7;k=np.clip(1-dist/7,0,1);k=k*k*(3-2*k);tgt=bed[idx[0],idx[1]]
    south=(np.arange(GH)+Z0>-20)[:,None]&(np.arange(GW)+X0<-440)[None,:]
    d=np.where(near,DT*(1-k)+tgt*k,DT);d[m]=bed[m]
    sl=(slice(10-Z0,70-Z0),slice(240-X0,420-X0));ab=mask(bridge.intersection(box(200,30,500,46)))[sl];zz=(np.arange(10,70))[:,None];t=np.clip(1-edt(~ab)/6,0,1)*((zz>=30)&(zz<=46));w=d[sl];d[sl]=np.where(m[sl],w,w*(1-t)+np.interp(zz,BZ,BY)*t);ab=None   # the bridge abutment
    np.savez_compressed(CD+'dtm.npz',d=d.astype('f4'),**{q:Z[q] for q in Z.files if q!='d'},rail=1)
    pickle.dump(dict(area=AREA,whole=unary_union([AREA,CUT]).buffer(.1).buffer(-.1),cut=CUT,bridge=bridge,extra=box(95,165,575,300),walk=unary_union([CUT.buffer(3),box(HX1-1,56,104,147)])),open(CD+'rail.pkl','wb'));print('areas',[round(a.area) for a in(A_E,A_W,A_S)],'saved');sys.exit()
# ------------------------------------------------------------------ geometry
U=json.load(open(CD+'under.json'));dn=np.load(CD+'dtm.npz')['d'];th=lambda x,z:float(dn[IX(x,z)])
def dens(l,n=8.): return [c for c in segmentize(l.simplify(.04),n).coords]
OUT=dict(t=[],ramp=[],col=[],buf=[],br={})
SHAFT=box(-125.3,50,-119.1,66.4);sh=SHAFT.buffer(1.7)
hallbox=box(HX0,50,HX1,165)
nz=lambda x:hallY(x) if x<-52 else float(np.interp(x,[-52,155],[hallY(-52),-9.54]))   # the Northern Loop drops into its own trench through the hall
NTR={292492926,*NRAMP}
def emit(l,kind,y):
    c=dens(l);OUT['t'].append(dict(k=kind,p=[[r2(a),r2(b),r2(y(a,b))] for a,b in c]))
for i,l in RW.items():
    if i in ramps_of: continue
    for q in lines(l.intersection(box(-196,50,HX1,165))):
        for w in lines(q.difference(sh)):
            if w.length<3: continue
            emit(w,1,(lambda a,b:nz(a)) if i in NTR else (lambda a,b:hallY(a)))
            for a,b in(w.coords[0],w.coords[-1]):
                if sh.buffer(.2).contains(Point(a,b)): OUT['buf'].append([r2(a),r2(b),1 if a<-122 else -1])
    if i in NTR: continue
    if i in VIA:
        for q in lines(l): emit(q,2,top)
        continue
    tun=W[i]['tags'].get('tunnel')=='yes'
    for area in(EAST,WEST,SOUTH):
        for q in lines(l.intersection(area)):
            if area is EAST and not A_E.buffer(1).intersects(q): continue
            if q.length>2: emit(q,0,top)
OUT['buf'].append([-187.,157.,1])
OUT['lid']=[]
for t in U['tun']:
    q=t['p']
    for a,b in zip(q,q[1:]):
        g=min(th(a[0],a[1]),th(b[0],b[1]))
        if max(a[2],b[2])+5.35>g and a[0]<700: OUT['lid'].append([*a,*b,r2(g)])
print('lids',len(OUT['lid']))
OUT['nu']=[]
for l in cut_line.values():
    c=dens(l,10.)
    for a,b in zip(c,c[1:]): OUT['nu'].append([r2(min(a[0],b[0])-3),r2(max(a[0],b[0])+3),r2(min(a[1],b[1])-3),r2(max(a[1],b[1])+3),12])
RT={}
def ramp(k,ya,yb,s0=0.):
    l=cut_line[k];L=l.length;y=lambda s:ya+(yb-ya)*max(0,s-s0)/(L-s0) if s>s0 else ya
    c=dens(l,6.);p=[[r2(a),r2(b),r2(y(l.project(Point(a,b))))] for a,b in c];g=[r2(th(a,b)) for a,b in c];OUT['ramp'].append(dict(n=k,p=p,g=g,w=HW));RT[k]=p;print('ramp',k,p[0],p[-1])
ramp('clifton',RY,-6.69);ramp('burnley',RY,-6.69);ramp('caulfield',RY,-7.04)
ramp('circle',top(203,64),-7.24)
l=cut_line['north'];c=dens(l,6.);p=[[r2(a),r2(b),r2(nz(a))] for a,b in c];OUT['ramp'].append(dict(n='north',p=p,g=[r2(th(max(a,104),b)) for a,b in c],w=HW));RT['north']=p
# hall columns: midway between neighbouring tracks
hall=[LineString([q[:2] for q in t['p']]) for t in OUT['t'] if t['k']==1];core=json.load(open(ROOT+'/src/world.json'));PF=unary_union([Polygon(p['r']).buffer(.2) for p in core['platforms']])
for x in np.arange(-156,99,12.7):
    cut=LineString([(x,50),(x,165)]);zz=sorted(g.y for h in hall for g in ([h.intersection(cut)] if h.intersection(cut).geom_type=='Point' else getattr(h.intersection(cut),'geoms',[])) if g.geom_type=='Point')
    for a,b in zip(zz,zz[1:]):
        if b-a>5.3:
            n=max(1,int((b-a-4.4)//9)+1)
            for k in range(n):
                z=a+(b-a)*(k+1)/(n+1)
                if not SHAFT.buffer(1).contains(Point(x,z)) and min(h.distance(Point(x,z)) for h in hall)>2.35: OUT['col'].append([r2(x),r2(z)])
# outer walls of the hall: 2.7 m outside the outermost tracks
def rim(sgn):
    o=[]
    for x in np.linspace(-161.9,HX1-.5,23):
        cut=LineString([(x,50),(x,165)]);v=[g.y for h in hall for g in ([h.intersection(cut)] if h.intersection(cut).geom_type=='Point' else getattr(h.intersection(cut),'geoms',[])) if g.geom_type=='Point']
        if not v or (sgn<0 and -132<x<-112): continue
        o.append([r2(x),r2(min(v)-2.7 if sgn<0 else max(v)+2.7)])
    return o
OUT['rim']=[rim(-1),rim(1)];OUT['e0']=r2(E0);OUT['shaft']=[-125.3,-119.1,66.4]
# bridge over the yard
bz=bridge.intersection(box(200,41,500,300))
print('bridge deck',round(bz.area),'heights',[round(by(330,z),1) for z in range(35,291,20)],'ground at ends',round(th(315,40),1),round(th(425,288),1))
trm=[LineString(R(e['geometry'])) for e in W.values() if e['tags'].get('railway')=='tram' and e['geometry'] and LineString(R(e['geometry'])).intersects(bz)]
tr=unary_union([t.buffer(1.5) for t in trm]).intersection(bz);foot=bz.difference(bz.buffer(-2.6));road=bz.difference(tr).difference(foot);foot=foot.difference(tr)
OUT['br']=dict(l=[])
for k,g in((0,road),(1,tr),(4,foot)):
    for i in range(int(bz.bounds[1]//10),int(bz.bounds[3]//10)+1):
        for q in polys(g.intersection(box(200,i*10,500,i*10+10))):
            vv=[];ff=[];ix={}
            for t in polys(constrained_delaunay_triangles(q.simplify(.05))):
                c3=list(t.exterior.coords)[:3];Ar=(c3[1][0]-c3[0][0])*(c3[2][1]-c3[0][1])-(c3[2][0]-c3[0][0])*(c3[1][1]-c3[0][1]);c3=c3 if Ar<0 else c3[::-1]
                for x,z in c3:
                    kk=(r2(x),r2(z))
                    if kk not in ix: ix[kk]=len(vv);vv.append([*kk,r2(by(x,z))])
                    ff.append(ix[kk])
            if ff: OUT['br']['l'].append([k,vv,ff])
OUT['br']['e']=[[r2(x),r2(z),r2(by(x,z))] for x,z in segmentize(bz.simplify(.3).exterior,8).coords]
OUT['br']['tr']=[[[r2(x),r2(z),r2(by(x,z)+.02)] for x,z in dens(q)] for t in trm for q in lines(t.intersection(bz)) if q.length>3]
OUT['br']['r']=ring(bz.simplify(.3).exterior.coords);OUT['br']['y']=[[r2(a),r2(b)] for a,b in zip(BZ,BY)]
yt=unary_union([LineString([q[:2] for q in t['p']]) for t in OUT['t'] if t['k']==0 and t['p'][0][0]>90]+[LineString([q[:2] for q in r['p']]) for r in OUT['ramp']])
OUT['br']['pi']=[]
for x in np.arange(300,440,4.5):
    for z in np.arange(56,262,3.):
        p=Point(x,z)
        if bz.buffer(-1.6).contains(p) and yt.distance(p)>2.5 and all(math.hypot(x-a,z-b)>8.5 for a,b in OUT['br']['pi']) : OUT['br']['pi'].append([r2(x),r2(z)])
# viaduct: piers clear of the carriageways, parapets on the outer edges
G=pickle.load(open(CD+'ground.pkl','rb'));V=G['V'];vt=[LineString([q[:2] for q in t['p']]) for t in OUT['t'] if t['k']==2];OUT['via']=dict(p=[],e=[])
from shapely import prepare
prepare(V);vu=unary_union([v.buffer(2.3,cap_style=2) for v in vt]).buffer(1.6).buffer(-1.6)
for t,l in zip([t for t in OUT['t'] if t['k']==2],vt):
    for s in np.arange(6,l.length,13.):
        p=l.interpolate(s)
        if not V.contains(p) and not V.intersects(p.buffer(1.2)): q=l.interpolate(min(l.length,s+.5));OUT['via']['p'].append([r2(p.x),r2(p.y),r2(math.atan2(q.y-p.y,q.x-p.x))])
ot=unary_union([LineString([q[:2] for q in t['p']]) for t in OUT['t'] if t['k']!=1]).buffer(1.75);OUT['via']['e']=[]   # no parapet where a track crosses the edge
from shapely.ops import linemerge
for p in polys(vu):
    for r in [p.exterior,*p.interiors]:
        if r.length<20: continue
        g=LineString(r.coords).difference(ot);g=linemerge(g) if g.geom_type=='MultiLineString' else g
        for l in lines(g):
            if l.length>1.5: OUT['via']['e'].append([[r2(a),r2(b),r2(top(a,b))] for a,b in segmentize(l.simplify(.1),9).coords])
print('viaduct piers',len(OUT['via']['p']),'edges',[len(e) for e in OUT['via']['e']])
# ------------------------------------------------------------------ train routes: one line through every tunnel, yard and platform
near={};
def key(p): return(round(p[0],1),round(p[1],1))
adj={};
def add(i,l,cost=1.):
    c=list(l.coords)
    for a,b in zip(c,c[1:]):
        w=math.hypot(b[0]-a[0],b[1]-a[1])
        if w<.02: continue
        adj.setdefault(key(a),[]).append((key(b),w*cost,i));adj.setdefault(key(b),[]).append((key(a),w*cost,i))
for i,e in W.items():
    if e['tags'].get('railway')=='rail': add(i,LineString(R(e['geometry'])),1.35 if e['tags'].get('service') else 1.)
def snap(p,ids=None):
    return min((k for k in adj if ids is None or any(q[2] in ids for q in adj[k])),key=lambda k:math.hypot(k[0]-p[0],k[1]-p[1]))
def route(pts,avoid=()):
    out=[];used=[]
    prev=None
    for a,b in zip(pts,pts[1:]):
        best={};pq=[(0,a,prev,None)];end=None;par={}
        while pq:
            d,n,pv,_=heapq.heappop(pq)
            if (n,pv) in best: continue
            best[(n,pv)]=d
            if n==b: end=(n,pv);break
            for m,w,i in adj[n]:
                if m==pv or i in avoid: continue
                if pv:
                    u=(n[0]-pv[0],n[1]-pv[1]);v=(m[0]-n[0],m[1]-n[1]);c=(u[0]*v[0]+u[1]*v[1])/(math.hypot(*u)*math.hypot(*v)+1e-9)
                    if c<.8: continue
                if (m,n) not in best: 
                    nd=d+w
                    if nd<par.get((m,n),(1e18,))[0]: par[(m,n)]=(nd,(n,pv),i);heapq.heappush(pq,(nd,m,n,None))
        assert end,('no route',a,b,len(best))
        seq=[];st=end
        while st[0]!=a or st in par:
            if st not in par: break
            seq.append((st[0],par[st][2]));st=par[st][1]
        seq=seq[::-1];
        if not out: out=[a]
        out+=[s[0] for s in seq];used+=[s[1] for s in seq];prev=out[-2]
    return out,used
def mid(way): l=LineString(R(W[way]["geometry"]));return snap(l.interpolate(.5,normalized=True).coords[0],{way})
OUT['rt']=[];tun={t['n']:t for t in U['tun']}
def hop(name,pts,loop,rmp,avoid=()):
    p,u=route(pts,avoid);tl=[LineString([q[:2] for q in tun[t]['p']]) for t in loop];ty=[[q[2] for q in tun[t]['p']] for t in loop];rl=[(LineString([q[:2] for q in RT[k]]),RT[k]) for k in rmp]
    l=LineString([p[0],*p[1:]]);q=[c for c in segmentize(l,14.).coords];o=[]
    def yon(L,ys,pt):
        s=L.project(pt);cs=[0]
        for a,b in zip(L.coords,L.coords[1:]): cs.append(cs[-1]+math.hypot(b[0]-a[0],b[1]-a[1]))
        return float(np.interp(s,cs,ys))
    # inside the tunnels follow the tunnel line itself (it is nudged on to the platforms there)
    pts2=[];done=set()
    for x,z in q:
        pt=Point(x,z);hit=None
        for k,L in enumerate(tl):
            if L.distance(pt)<9.5 and (name,k) not in done and 0<L.project(pt)<L.length: hit=k;break
        if hit is not None:
            done.add((name,hit));L=tl[hit];T=tun[loop[hit]];c=[(*a[:2],a[2],2 if (T['f'][min(j,len(T['f'])-1)]==1) else 1) for j,a in enumerate(T['p'])]
            if pts2 and math.hypot(c[0][0]-pts2[-1][0],c[0][1]-pts2[-1][1])>math.hypot(c[-1][0]-pts2[-1][0],c[-1][1]-pts2[-1][1]) or (not pts2 and L.project(pt)>L.length/2): c=[(*a[:2],a[2],2 if T['f'][max(0,j-1)]==1 else 1) for j,a in enumerate(T['p'])][::-1]
            if pts2: j=min(range(len(c)),key=lambda j:math.hypot(c[j][0]-pts2[-1][0],c[j][1]-pts2[-1][1]));c=c[j:]
            if name!='City Circle' and not any(n==name for n,_ in list(done)[1:]): pts2=[] if all(q[0]>300 or q[0]<-1690 for q in pts2) else pts2
            pts2+=c;continue
        if any(L.distance(pt)<9.5 and (name,k) in done and 0<L.project(pt)<L.length for k,L in enumerate(tl)): continue
        y=None;kd=0
        for L,rr in rl:
            if L.distance(pt)<.6: y=yon(L,[a[2] for a in rr],pt)
        if y is None:
            if HX0<=x<=HX1 and 45<z<165: kd=3;y=nz(x) if 'north' in rmp and abs(z-97)<2.5 and x>-52 else hallY(x)
            elif -440<x<HX0 and 45<z<165: y=railY(x)
            elif z<-224 and x<-1330: y=RY
            else: y=top(x,z)
        pts2.append((x,z,y-.16,kd))
    o=[pts2[0]]
    for a in pts2[1:]:
        if math.hypot(a[0]-o[-1][0],a[1]-o[-1][1])>.4: o.append(a)
    st=[]
    OUT['rt'].append(dict(n=name,p=[[r2(a),r2(b),r2(c)] for a,b,c,_ in o],k=[k for *_,k in o[:-1]]));print(name,len(o),'pts',round(LineString([a[:2] for a in o]).length),'m','max step',round(max(abs(a[2]-b[2])/max(.5,math.hypot(a[0]-b[0],a[1]-b[1])) for a,b in zip(o,o[1:])),3),'gap',round(max(math.hypot(a[0]-b[0],a[1]-b[1]) for a,b in zip(o,o[1:])),1))
end=lambda i,k:key(R(W[i]['geometry'])[k])
from functools import lru_cache
@lru_cache(None)
def pfm(n): return [i for i,e in W.items() if e['tags'].get('railway')=='rail' and e['tags'].get('name')==f'FSS Platform {n} road' and min(a[0] for a in RW[i].coords)<-230][0]
def cut(pt): return key(min(adj,key=lambda k:math.hypot(k[0]-pt[0],k[1]-pt[1])))
if __name__=='__main__' and '-i' not in sys.argv:
    C0=end(8037697,0);C1=end(8037697,-1);w0=end(8002758,0)
    P=lambda n:min((k for k in adj if any(q[2]==pfm(n) for q in adj[k])),key=lambda k:abs(k[0]+270));near=lambda *p:key(min(adj,key=lambda k:math.dist(k,p)))
    def east(a):   # the farthest place in the yard a train from this platform can run to
        pq=[(0,a,None)];seen=set();b=(0,None)
        while pq:
            d,n,pv=heapq.heappop(pq)
            if (n,pv) in seen or d>1100: continue
            seen.add((n,pv))
            if n[0]>100 and 45<n[1]<302 and n[0]<620 and n[0]+n[1]>b[0]: b=(n[0]+n[1],n)
            for m,w,i in adj[n]:
                if m==pv or i in LOOPW or i==26833290 or i in NRAMP: continue
                if pv is None and m[0]<n[0]: continue
                if pv and ((n[0]-pv[0])*(m[0]-n[0])+(n[1]-pv[1])*(m[1]-n[1]))/(math.dist(n,pv)*math.dist(m,n)+1e-9)<.8: continue
                heapq.heappush(pq,(d+w,m,n))
        return b[1]
    hop('City Circle',[C0,C1,mid(8002758),w0,mid(7696387),P(2),(202.6,64.5),C0],['City Circle','Clifton Hill Loop'],['clifton','circle'])
    hop('Northern Loop',[end(45526180,0),mid(45526180),end(45526180,-1),P(5),mid(291575117),(-1440.4,-157.6),near(-1491.9,-453.1)],['Northern Loop'],['north'])
    hop('Burnley Loop',[end(291410748,-1),mid(291410748),end(291410748,0),mid(291575116),P(3),east(P(3))],['Burnley Loop'],['burnley'])
    hop('Caulfield Loop',[end(45415435,0),mid(45415435),end(45415435,-1),mid(291575114),P(7),(554.3,298.3)],['Caulfield Loop'],['caulfield'])
    for q in OUT['rt']:
        b=[(round(abs(v[2]-u[2])/math.dist(u[:2],v[:2]),3),round(math.dist(u[:2],v[:2]),1),u,v) for u,v in zip(q['p'],q['p'][1:])];print(q['n'],'steep',sorted(b)[-3:],'long',sorted(b,key=lambda e:e[1])[-1],q['p'][0],q['p'][-1])
    json.dump(OUT,open(CD+'rail.json','w'),separators=(',',':'));print('tracks',len(OUT['t']),'m',round(sum(LineString([q[:2] for q in t['p']]).length for t in OUT['t'])),'cols',len(OUT['col']),'bytes',os.path.getsize(CD+'rail.json'))
