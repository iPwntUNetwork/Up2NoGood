"""everything -> src/metro/tiles.txt (one deflated, base64 line per 384 m tile) and src/metro/index.bin (lines, stations, names)"""
from metrolib import *
from metro_rail import Dem,key
import json,shapely,time,zlib,base64,gzip
from shapely.geometry import Polygon,LineString,Point,box
from shapely.ops import unary_union,linemerge
from shapely import STRtree
from collections import Counter,defaultdict
t0=time.time();tk=lambda *a:print(*a,round(time.time()-t0),'s',flush=True)
N=pickle.load(open(MD+'net.pkl','rb'));tiles=N['tiles'];TT=set(tiles);Pf=pickle.load(open(MD+'prof.pkl','rb'));adj=Pf['adj'];rail=Pf['rail'];G=pickle.load(open(MD+'ground.pkl','rb'));GS_=G.simplify(1.5);shapely.prepare(G)
bl=pickle.load(open(MD+'blds.pkl','rb'));roads=pickle.load(open(MD+'roads.pkl','rb'));bq={r['id']:r['q'] for r in Pf['bridge']};D=Dem()
tb={t:box(t[0]*TS,t[1]*TS,(t[0]+1)*TS,(t[1]+1)*TS) for t in tiles}
name={'':0};nid=lambda s:name.setdefault(s,len(name))
# ---- how close the buildings stand to each road, and where the shops are
bx=[];bk=[]
for t in tiles:
    v=bl.get(t)
    if v is None: continue
    q=v[0]
    if len(q):
        x=q[:,0]+t[0]*TS;y=q[:,1]+t[1]*TS;c=np.cos(q[:,4]);s=np.sin(q[:,4]);a=q[:,2]/2;b=q[:,3]/2
        R=np.stack([np.stack([x+c*a*i-s*b*j,y+s*a*i+c*b*j],1) for i,j in((1,1),(-1,1),(-1,-1),(1,-1),(1,1))],1);m=q[:,6]!=1;bx.append(shapely.polygons(R[m]));bk.append(q[m,6])
    if v[1]: bx.append(np.array([Polygon(p+np.array([t[0]*TS,t[1]*TS])) for p,h,H,k in v[1]]));bk.append(np.array([k for p,h,H,k in v[1]]))
bx=np.concatenate(bx);bk=np.concatenate(bk);bt=STRtree(bx);tk('buildings',len(bx))
sp=[];si=[]
for n,r in enumerate(roads):
    if r['c']>5 or r['c']==0: continue
    l=LineString(r['p'])
    m=min(24,max(1,int(l.length/16)));sp.append(shapely.get_coordinates(shapely.line_interpolate_point(l,(np.arange(m)+.5)/m,normalized=True)));si+= [n]*m
sp=np.concatenate(sp);si=np.array(si);ds=np.full(len(sp),40.);kk=np.zeros(len(sp))
for a in range(0,len(sp),40000):
    (i,j),d=bt.query_nearest(shapely.points(sp[a:a+40000]),max_distance=40,return_distance=True,all_matches=False);ds[a+i]=d;kk[a+i]=bk[j]
o=np.argsort(si,kind='stable');cut=np.searchsorted(si[o],np.arange(len(roads)+1))
for n,r in enumerate(roads):
    q=o[cut[n]:cut[n+1]];r['set']=float(np.percentile(ds[q],30)) if len(q) else 40;r['shop']=int(len(q)>0 and np.mean((kk[q]==2)&(ds[q]<20))>.45)
del bx,bt;gc.collect();tk('setbacks',Counter(r['shop'] for r in roads))
# ---- rail pieces by tile
def cutline(l,b):
    try: return [np.asarray(q.coords) for q in lines(l.intersection(b)) if q.length>.6]
    except Exception: return []
RL=defaultdict(list);rsegs=[];rinfo=[]
for r in rail:
    q=r['q'];run=[];s0=None
    for a,b in zip(q,q[1:]):
        k=2 if a[3]==2 and b[3]==2 else 1 if (a[3] in(1,3) or b[3] in(1,3)) else 0
        rsegs.append(LineString([a[:2],b[:2]]));rinfo.append((a,b,r,k))
        if k!=s0 or len(run)>60:
            if len(run)>1: RL[0].append((run,s0,r))
            run=[a];s0=k
        run.append(b)
    if len(run)>1: RL[0].append((run,s0,r))
rt=STRtree(rsegs);RT_=defaultdict(list)
for run,k,r in RL.pop(0):
    if k==2: 
        continue
    l=LineString([(x,y,z) for x,y,z,s in run]);b=l.bounds
    if G.intersects(l): l=l.difference(G)
    for l1 in lines(l):
        b=l1.bounds
        for i in range(int(b[0]//TS),int(b[2]//TS)+1):
            for j in range(int(b[1]//TS),int(b[3]//TS)+1):
                if (i,j) in TT:
                    for p in cutline(l1,tb[(i,j)]):
                        p=np.asarray(LineString(p).simplify(.04).coords) if k==9 else p
                        # drop points on straight, even runs
                        keep=[0]
                        for m in range(1,len(p)-1):
                            a=p[keep[-1]];c=p[m+1];t=np.linalg.norm(p[m]-a)/max(np.linalg.norm(c-a),1e-6)
                            if np.abs(a+(c-a)*t-p[m]).max()>.05 or np.linalg.norm(c-a)>60: keep.append(m)
                        keep.append(len(p)-1);RT_[(i,j)].append((p[keep],k,r))
tk('rail pieces',sum(len(v) for v in RT_.values()))
# tunnel mouths: where a visible track runs into a covered one
mouth=defaultdict(list);ends={}
for r in rail:
    if r['k']!='rail': continue
    q=r['q']
    for m in range(len(q)-1):
        a,b=q[m],q[m+1]
        if (a[3]==2)!=(b[3]==2):
            i,o_=(a,b) if a[3]==2 else (b,a)
            if G.contains(Point(o_[:2])): continue
            d=math.atan2(i[1]-o_[1],i[0]-o_[0]);t=(int(o_[0]//TS),int(o_[1]//TS))
            if t in TT: mouth[t].append((o_[0],o_[1],o_[2],d))
    for e,f in((q[0],q[1]),(q[-1],q[-2])): pass
# ---- platforms
PL=defaultdict(list);sta=[];pts=pickle.load(open(MD+'points.pkl','rb'));Cn=Counter()
seen={}
for x,z,t in pts:
    if t.get('railway') in('station','halt') or t.get('public_transport')=='station' and (t.get('train')=='yes' or t.get('railway')):
        n=t.get('name') or ''
        if not n or t.get('railway') in('proposed','construction') : continue
        n=n.replace(' Railway Station','').replace(' railway station','').replace(' Station','').replace(' station','').strip()
        if any(m==n and math.hypot(a-x,b-z)<600 for m,a,b in sta): continue
        q=rt.query_nearest(Point(x,z),max_distance=90,all_matches=False)
        if len(q)==0: continue
        if not any(rinfo[i][2]['main'] and rinfo[i][2]['k']=='rail' for i in rt.query(Point(x,z),predicate='dwithin',distance=90)): continue
        sta.append((n,x,z))
tk('stations',len(sta))
plr=[]
for g,t in pickle.load(open(MD+'plats.pkl','rb')):
    if g.is_empty or g.intersects(G): Cn['city']+=1;continue
    near=rt.query(g,predicate='dwithin',distance=5.5)
    if len(near)==0: Cn['bus']+=1;continue
    ds_=[(shapely.distance(rsegs[i],g),i) for i in near];i=min(ds_)[1];kd=rinfo[i][2]['k']
    if rinfo[i][3]==2: Cn['tunnel']+=1;continue
    if kd=='tram' and (t.get('train')=='yes'): continue
    if g.geom_type!='Polygon': g=g.buffer(1.7 if kd=='rail' else 1.1,cap_style=2)
    tr=unary_union([rsegs[i] for i in near]).buffer(1.58 if kd=='rail' else 1.32,cap_style=2);g=g.difference(tr);g=max(polys(g),key=lambda p:p.area) if polys(g) else g
    if g.is_empty or g.area<(60 if kd=='rail' else 8): Cn['small']+=1;continue
    g=Polygon(g.exterior).simplify(.12)
    # height follows the track along the platform's long side
    S=[]
    for i in near:
        a,b,r,k=rinfo[i]
        if r['k']==kd: S+= [a[:3],b[:3]]
    S=np.array(S);r=np.asarray(g.minimum_rotated_rectangle.exterior.coords)[:4];u=r[1]-r[0];w=r[2]-r[1];lu=np.hypot(*u);lw=np.hypot(*w)
    if lu<lw: u,w,lu,lw=w,u,lw,lu
    u=u/lu;w=w/lw;c=np.asarray(g.centroid.coords)[0];s=(S[:,:2]-c)@u
    f=np.polyfit(s,S[:,2],1) if len(s)>3 and np.ptp(s)>12 else np.array([0,S[:,2].mean()])
    if abs(f[0])>.03: f=np.array([0,S[:,2].mean()])
    up=1.02 if kd=='rail' else .26;f=[f[0],f[1]+up];T=(int(c[0]//TS),int(c[1]//TS))
    if T not in TT: continue
    pr=(np.asarray(g.exterior.coords)[:,:2]-c)@u;hl=(pr.max()-pr.min())/2;mid=(pr.max()+pr.min())/2;st=[]
    if kd=='rail':
        gy=float(D([c[0]],[c[1]])[0]);y=f[1];
        pw=(np.asarray(g.exterior.coords)[:,:2]-c)@w
        def wide(s0,w0): return g.contains(Polygon([c+u*(s0+a)+w*(w0+b) for a,b in((-.5,-1),(.5,-1),(.5,1),(-.5,1))]))
        if y-gy>2.3 and y-gy<14: # stairs down through the platform
            L=(y-gy)*1.75;best=None
            for s0 in np.linspace(-hl*.5,hl*.5,9):
                for w0 in np.linspace(pw.min()+1,pw.max()-1,7):
                    ok=sum(g.contains(Point(*(c+u*(mid+s0+a)+w*(w0+b)))) for a in(0,L/2,L) for b in(-1.35,1.35))
                    if best is None or ok>best[0]: best=(ok,s0+mid,w0)
            p0=c+u*best[1]+w*best[2];st.append((p0[0],p0[1],math.atan2(u[1],u[0]),L,2.1,y,gy-.1,1))
            h=Polygon([p0+u*a+w*b for a,b in((0,-1.05),(L*.82,-1.05),(L*.82,1.05),(0,1.05))]);g2=g.difference(h);g2=max(polys(g2),key=lambda p:p.area) if polys(g2) else g;g=g2 if g2.area>g.area*.5 else g
        elif y-gy>-.5: # ramps at both ends
            for e in(1,-1):
                s1=mid+e*(hl-.05)
                for w0 in sorted(np.linspace(pw.min()+.8,pw.max()-.8,9),key=abs):
                    if g.contains(Point(*(c+u*(s1-e*.6)+w*w0))): break
                p0=c+u*(s1-e*.3)+w*w0;y1=f[0]*(s1)+f[1];q=p0+u*e*9;g1=float(D([q[0]],[q[1]])[0])+.02;st.append((p0[0],p0[1],math.atan2(u[1]*e,u[0]*e),9,1.9,y1,min(g1,y1-.3),0))
    nm='';best=1e9
    if kd=='rail':
        for n,x,z in sta:
            d=g.distance(Point(x,z))
            if d<best and d<260: best=d;nm=n
    PL[T].append((g,kd,c,u,f,st,nm));Cn[kd]+=1;plr.append((kd,nm,c,u,f,g.area))
tk('platforms',Cn)
# ---- tram stops, signals, level crossings, trees
ST=defaultdict(list);SG=defaultdict(list);LX=defaultdict(list);TR=defaultdict(list)
rp=[];rq=[]
for r in roads:
    if r['c']<=5 and not r['br']:
        for a,b in zip(r['p'],r['p'][1:]): rp.append(LineString([a,b]));rq.append(r)
rdt=STRtree(rp);inG=lambda x,z:shapely.contains_xy(G,x,z)
stops=[]
for x,z,t in pts:
    T=(int(x//TS),int(z//TS))
    if T not in TT or inG(x,z): continue
    if t.get('railway')=='tram_stop':
        n=t.get('name') or '';stops.append((x,z,n))
        if any(math.hypot(x-a,z-b)<14 for a,b,c_ in ST[T]): continue
        ST[T].append((x,z,nid(n.split('/')[0].strip())))
    elif t.get('highway')=='traffic_signals': 
        if not any(math.hypot(x-a,z-b)<9 for a,b in SG[T]): SG[T].append((x,z))
    elif t.get('railway') in('level_crossing','crossing'):
        i=rt.query_nearest(Point(x,z),max_distance=2,all_matches=False)
        if len(i)==0: continue
        a,b,r,k=rinfo[i[0]]
        if r['k']!='rail' or k: continue
        road=t['railway']=='level_crossing';w=2.6;d=math.atan2(b[1]-a[1],b[0]-a[0])+math.pi/2;c=6
        if road:
            j=rdt.query_nearest(Point(x,z),max_distance=3,all_matches=False)
            if len(j): q=np.asarray(rp[j[0]].coords);d=math.atan2(*(q[1]-q[0])[::-1]);w=rq[j[0]]['w'];c=rq[j[0]]['c']
        LX[T].append((x,z,(a[2]+b[2])/2,d,w,c))
    elif t.get('natural')=='tree':
        try: h=float(str(t.get('height','0')).replace('m',''))
        except: h=0
        TR[T].append((x,z,h or 0))
q=np.load(MD+'c_trees.npz');X,Z=P(q['lon'],q['lat']);hh=q['h'];have=defaultdict(list);oc=[(x,z) for v in TR.values() for x,z,h in v];cx=STRtree(shapely.points(X,Z)) 
for T in list(TR): TR[T]=[q for q in TR[T] if len(cx.query(Point(q[0],q[1]),predicate='dwithin',distance=3.5))==0]
m=~shapely.contains_xy(G,X,Z);na=Counter()
for x,z,h in zip(X[m],Z[m],np.array(hh)[m]):
    T=(int(x//TS),int(z//TS))
    if T in TT: TR[T].append((float(x),float(z),float(h)));na[T]+=1
tk('trees',sum(len(v) for v in TR.values()),'stops',sum(map(len,ST.values())),'signals',sum(map(len,SG.values())),'crossings',sum(map(len,LX.values())))
import ctypes;trim=lambda:(gc.collect(),ctypes.CDLL('libc.so.6').malloc_trim(0))
del rp,rq,rdt,rsegs,rt,rinfo,rail,cx,oc,pts,q,X,Z,hh,m,have,sp,si,ds,kk,o,cut;Pf.pop('rail');Pf.pop('bridge',0);trim()
# ---- roads by tile
RD=defaultdict(list);BR=defaultdict(list)
for n_ in range(len(roads)):
    r=roads[n_];roads[n_]=None
    if n_%20000==0: trim()
    if r['br']:
        q=bq.get(r['id'])
        if not q: continue
        l=LineString(q)
        if G.intersects(l): l=l.difference(G)
        for l1 in lines(l):
            b=l1.bounds
            for i in range(int(b[0]//TS),int(b[2]//TS)+1):
                for j in range(int(b[1]//TS),int(b[3]//TS)+1):
                    if (i,j) in TT:
                        for p in cutline(l1,tb[(i,j)]): BR[(i,j)].append((p,r))
        continue
    l=LineString(r.pop('p')).simplify(.15);m=r['w']/2+(9 if r['c']<=5 else 1)
    if G.intersects(l): l=l.difference(G)
    for l1 in lines(l):
        b=l1.bounds
        for i in range(int((b[0]-m)//TS),int((b[2]+m)//TS)+1):
            for j in range(int((b[1]-m)//TS),int((b[3]+m)//TS)+1):
                if (i,j) in TT:
                    for p in cutline(l1,tb[(i,j)].buffer(m,join_style=2)): RD[(i,j)].append((p[:,:2],r))
del roads;trim();tk('roads',sum(map(len,RD.values())),'bridges',sum(map(len,BR.values())))
cover=pickle.load(open(MD+'cover.pkl','rb'));trim();tk('cover')
WL=pickle.load(open(MD+'water.pkl','rb'))
class W:
    def __init__(s): s.b=bytearray()
    def i(s,*v):
        for x in v:
            x=int(x);x=(x<<1)^(x>>63);
            while x>127: s.b.append(x&127|128);x>>=7
            s.b.append(x)
    def run(s,p,q):
        p=np.round(np.asarray(p)*q).astype(int);l=p[:1].tolist()+np.diff(p,axis=0).tolist();s.i(len(p))
        for v in l: s.i(*v)
CC=Counter();txt=[];idx=[];out=open(ROOT+'/src/metro/tiles.txt','w') if os.path.isdir(ROOT+'/src/metro') else (os.makedirs(ROOT+'/src/metro'),open(ROOT+'/src/metro/tiles.txt','w'))[1];big=0
cr=lambda n:CC.__setitem__(n,CC[n]+len(zlib.compress(bytes(w.b[mk[0]:]),9)))
for T in tiles:
    i,j=T;ox,oz=i*TS,j*TS;b=tb[T];w=W();mk=[0]
    if G.contains(b): idx.append((i,j,-1));continue
    I,J=np.meshgrid(np.arange(GN+1),np.arange(GN+1));gx=(ox+I*CELL).ravel();gz=(oz+J*CELL).ravel();h=D(gx,gz)
    for n in range(len(h)):
        a=adj.get((i*GN+int(I.ravel()[n]),j*GN+int(J.ravel()[n])))
        if a is not None: h[n]=a if h[n]>a or a-h[n]<2.2 else h[n]
    for n in range(len(h)):
        a=WL.get((i*GN+int(I.ravel()[n]),j*GN+int(J.ravel()[n])))
        if a is not None: h[n]=a
    kb=D.bank(gx,gz,9.6,8.);h=np.where((kb>h)&np.array([(i*GN+int(a),j*GN+int(b)) not in adj for a,b in zip(I.ravel(),J.ravel())]),kb,h)
    inn=shapely.contains_xy(G,gx,gz) if b.intersects(G) else np.zeros(len(h),bool)
    H=np.round(h*10).astype(int).reshape(GN+1,GN+1);d=H.copy();d[:,1:]-=H[:,:-1];d[1:,1:]-=(H[:-1,1:]-H[:-1,:-1]);d[1:,0]-=H[:-1,0]
    w.i(int(inn.any()));w.i(*d.ravel());
    if inn.any(): w.i(*inn.astype(int))
    cr('ground');mk[0]=len(w.b)
    c=cover.pop(T,[]);w.i(len(c))
    for k,g,s1,s2 in sorted(c,key=lambda q:(q[0],-q[1].area)):
        rs=[g.exterior]+[q for q in g.interiors if Polygon(q).area>10];w.i(k,len(rs))
        for q in rs: w.run(np.asarray(q.coords)[:-1]-(ox,oz),4)
    cr('cover');mk[0]=len(w.b)
    q=RD.pop(T,[]);w.i(len(q))
    for p,r in q: w.i(r['c'],round(r['w']*5),nid(r['n']),r['one']|r['shop']<<1|(r['sv'] in('parking_aisle','driveway'))<<2,round(min(r['set'],31)*4));w.run(p[:,:2]-(ox,oz),5)
    cr('roads');mk[0]=len(w.b)
    q=BR.get(T,[]);w.i(len(q))
    for p,r in q: w.i(r['c'],round(r['w']*5),nid(r['n']),r['one']);w.run(np.c_[p[:,:2]-(ox,oz),p[:,2]],10)
    cr('bridges');mk[0]=len(w.b)
    q=RT_.get(T,[]);w.i(len(q))
    for p,k,r in q: w.i((1 if r['k']=='tram' else 0)|k<<1|int(r['el'])<<3|int(r['main'])<<4);w.run(np.c_[p[:,:2]-(ox,oz),p[:,2]],20)
    q=mouth.get(T,[]);w.i(len(q))
    for x,z,y,a in q: w.i((x-ox)*10,(z-oz)*10,y*10,a*100)
    cr('rail');mk[0]=len(w.b)
    v=bl.pop(T,None);B=v[0] if v else np.zeros((0,7));w.i(len(B))
    if len(B):
        q=np.lexsort((B[:,0],B[:,1]//24));B=B[q];xx=np.round(B[:,0]*4).astype(int);zz=np.round(B[:,1]*4).astype(int)
        for col in(np.diff(xx,prepend=0),np.diff(zz,prepend=0),np.round(B[:,2]*4),np.round(B[:,3]*4),np.round(B[:,4]/math.pi*180),np.round(B[:,5]*4),B[:,6]): w.i(*col.astype(int))
    cr('blocks');mk[0]=len(w.b);q=v[1] if v else [];w.i(len(q))
    for p,hs,ht,k in q:
        w.i(k,round(ht*4),1+len(hs))
        for z in [p]+hs: w.run(z,5)
    cr('outlines');mk[0]=len(w.b)
    q=PL.get(T,[]);w.i(len(q))
    for g,kd,c,u,f,st,nm in q:
        rs=[g.exterior]+list(g.interiors);w.i(kd=='tram',nid(nm),len(rs))
        for z in rs: w.run(np.asarray(z.coords)[:-1]-(ox,oz),10)
        w.i((c[0]-ox)*10,(c[1]-oz)*10,round(math.atan2(u[1],u[0])*1000),round(f[0]*10000),round(f[1]*100),len(st))
        for x,z,a,L,wd,y0,y1,sf in st: w.i((x-ox)*10,(z-oz)*10,a*1000,L*10,wd*10,y0*50,y1*50,sf)
    for q,k in((ST.get(T,[]),0),(SG.get(T,[]),0)):
        w.i(len(q))
        for s in q: w.i((s[0]-ox)*10,(s[1]-oz)*10,*s[2:])
    q=LX.get(T,[]);w.i(len(q))
    for x,z,y,a,wd,c in q: w.i((x-ox)*10,(z-oz)*10,y*50,a*100,wd*10,c)
    cr('stations');mk[0]=len(w.b)
    q=sorted(TR.get(T,[]),key=lambda s:(s[0]//24,s[1]));w.i(int(na[T]>20),len(q))
    if q:
        a=np.array(q);xx=np.round((a[:,0]-ox)*4).astype(int);zz=np.round((a[:,1]-oz)*4).astype(int);w.i(*np.diff(xx,prepend=0));w.i(*np.diff(zz,prepend=0));w.i(*np.round(a[:,2]).astype(int))
    cr('trees')
    z=zlib.compressobj(9,zlib.DEFLATED,-15);d=z.compress(bytes(w.b))+z.flush();s=base64.b64encode(d).decode().rstrip('=');out.write(s+'\n');idx.append((i,j,len(txt)));txt.append(len(s));big=max(big,len(s))
out.close();tk('tiles',len(txt),'MB',sum(txt)/1e6,'largest',big);print({k:round(v/1e6,2) for k,v in CC.items()})
pickle.dump(dict(idx=idx,name=name,sta=sta,plr=plr,stops=stops,G=GS_),open(MD+'pack.pkl','wb'))
