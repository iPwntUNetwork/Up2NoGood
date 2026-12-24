"""heights: ground sampler, rail and tram profiles, bridge decks, cuttings -> prof.pkl"""
from metrolib import *
import heapq,time,shapely
from shapely.geometry import LineString,Point
from shapely import STRtree
from collections import defaultdict,Counter
import glob
DATUM=10.1 # the city survey counts from street level at Flinders Street, 10.1 m above the national height zero
class Dem:
    def __init__(s):
        s.d={}
        for f in glob.glob(MD+'dem/*.npy'):
            a,b=map(int,os.path.basename(f)[:-4].split('_'));s.d[(a,b)]=np.load(f)
        z=np.load(CD+'dtm.npz');s.c=z['d'];s.cx=int(z['x0']);s.cz=int(z['z0']);s.G=pickle.load(open(MD+'ground.pkl','rb')).simplify(2);shapely.prepare(s.G)
        s.B=pickle.load(open(MD+'banks.pkl','rb')) if os.path.exists(MD+'banks.pkl') else None
    def bank(s,x,z,back=1.,side=2.):
        """made ground behind bridge ends (metro_banks.py): its height at each point, or -1e9"""
        x=np.asarray(x,'f8');z=np.asarray(z,'f8');o=np.full(len(x),-1e9)
        if s.B is None or not len(s.B): return o
        if not hasattr(s,'BT'): s.BT=shapely.STRtree([shapely.LineString([b[:2],b[2:4]]) for b in s.B]);s.BL=np.hypot(s.B[:,2]-s.B[:,0],s.B[:,3]-s.B[:,1])
        i,k=s.BT.query(shapely.points(x,z),predicate='dwithin',distance=s.B[:,6].max()+side+back)
        b=s.B[k];L=s.BL[k];ux=(b[:,2]-b[:,0])/L;uz=(b[:,3]-b[:,1])/L;dx=x[i]-b[:,0];dz=z[i]-b[:,1];t=dx*ux+dz*uz;v=abs(dz*ux-dx*uz);m=(t>=-back)&(t<=L+1)&(v<=b[:,6]+side)
        h=b[:,4]+(b[:,5]-b[:,4])*np.clip(t/L,0,1)-np.where(t<0,.3,0);np.maximum.at(o,i[m],h[m]);return o
    def raw(s,x,z):
        lo,la=LL(x,z);k=lo/.02;l=la/.02;out=np.zeros(len(x),'f4');a=np.floor(k).astype(int);b=np.floor(l).astype(int);key=a*100000+(b+50000)
        for q in np.unique(key):
            m=key==q;d=s.d.get((int(q//100000),int(q%100000-50000)))
            if d is None: out[m]=np.nan;continue
            u=np.clip((k[m]-a[m])*400-.5,0,398.999);v=np.clip((1-(l[m]-b[m]))*400-.5,0,398.999);i=u.astype(int);j=v.astype(int);u=u-i;v=v-j
            out[m]=((d[j,i]*(1-u)+d[j,i+1]*u)*(1-v)+(d[j+1,i]*(1-u)+d[j+1,i+1]*u)*v)/50
        return out
    def __call__(s,x,z):
        x=np.asarray(x,'f8');z=np.asarray(z,'f8');o=s.raw(x,z);o=np.where(np.isfinite(o),np.maximum(o,-.6),0)-DATUM
        m=(x>s.cx+1)&(x<s.cx+s.c.shape[1]-2)&(z>s.cz+1)&(z<s.cz+s.c.shape[0]-2)
        if m.any():
            i=np.where(m)[0];d=shapely.distance(s.G,shapely.points(x[i],z[i]));w=np.clip(1-d/45,0,1);w=w*w*(3-2*w);k=np.where(w>0)[0]
            if len(k):
                i=i[k];w=w[k];u=x[i]-s.cx;v=z[i]-s.cz;a=u.astype(int);b=v.astype(int);u-=a;v-=b;c=s.c;h=(c[b,a]*(1-u)+c[b,a+1]*u)*(1-v)+(c[b+1,a]*(1-u)+c[b+1,a+1]*u)*v;o[i]=o[i]*(1-w)+h*w
        return np.maximum(o,s.bank(x,z)) if s.B is not None else o
def key(p): return (round(p[0],1),round(p[1],1))
class Net:
    """a line network as a graph of points at most `st` apart"""
    def __init__(s,ways,st):
        s.id={};s.p=[];s.e=[];s.w=[];s.nb=defaultdict(list)
        for w in ways:
            l=[];P_=w['p']
            for a,b in zip(P_,P_[1:]):
                d=math.hypot(b[0]-a[0],b[1]-a[1]);n=max(1,math.ceil(d/st))
                for k in range(n): l.append(s.node((a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n)))
            l.append(s.node(P_[-1]));l=[l[0]]+[q for q,r in zip(l[1:],l) if q!=r];s.w.append(l)
            for a,b in zip(l,l[1:]):
                d=math.dist(s.p[a],s.p[b]);s.nb[a].append((b,d));s.nb[b].append((a,d))
        s.p=np.array(s.p)
    def node(s,p):
        k=key(p);i=s.id.get(k)
        if i is None: i=s.id[k]=len(s.p);s.p.append(p)
        return i
def harmonic(z,free,nb,it=600):
    """heights on `free` nodes from their fixed neighbours: a straight grade between the two ends"""
    F=[i for i in free];seen=set()
    for i0 in F:
        if i0 in seen: continue
        c=[];q=[i0];seen.add(i0)
        while q:
            i=q.pop();c.append(i)
            for j,d in nb[i]:
                if j in free and j not in seen: seen.add(j);q.append(j)
        ix={n:k for k,n in enumerate(c)};import scipy.sparse as sp;import scipy.sparse.linalg as sl
        r=[];cc=[];v=[];b=np.zeros(len(c));dg=np.zeros(len(c))
        for n in c:
            for j,d in nb[n]:
                w=1/max(d,.05);dg[ix[n]]+=w
                if j in ix: r.append(ix[n]);cc.append(ix[j]);v.append(-w)
                else: b[ix[n]]+=w*z[j]
        fixed=b.any() or any(j not in ix for n in c for j,d in nb[n])
        if not fixed: continue
        A=sp.csr_matrix((v+list(dg),(r+list(range(len(c))),cc+list(range(len(c))))),shape=(len(c),len(c)));x=sl.spsolve(A.tocsc(),b);x=np.atleast_1d(x)
        for n in c: z[n]=x[ix[n]]
def cone(z,src,nb,g,up,ok=None):
    s=1 if up else -1;h=[(-s*v,i) for i,v in src];heapq.heapify(h);best={}
    while h:
        v,i=heapq.heappop(h);v=-s*v
        if i in best: continue
        best[i]=v
        if s*v>s*z[i]: z[i]=v
        for j,d in nb[i]:
            w=v-s*g*d
            if j not in best and s*w>s*z[j] and (ok is None or ok[j]): heapq.heappush(h,(-s*w,j))
if __name__=='__main__':
    t0=time.time();D=Dem();roads=pickle.load(open(MD+'roads.pkl','rb'));rail=pickle.load(open(MD+'rail.pkl','rb'));tiles=set(pickle.load(open(MD+'net.pkl','rb'))['tiles'])
    # ---- road bridge decks
    br=[r for r in roads if r['br']];o={key(p) for r in roads if not r['br'] for p in(r['p'][0],r['p'][-1],*r['p'])}
    N=Net(br,12);z=D(N.p[:,0],N.p[:,1]);end={i for i in range(len(N.p)) if key(N.p[i]) in o or len(N.nb[i])==1};free=set(range(len(N.p)))-end;harmonic(z,free,N.nb);z=np.maximum(z,D(N.p[:,0],N.p[:,1])-.3);rz=z
    # long decks clear whatever runs below them
    dist={i:0. for i in end};h=[(0.,i) for i in end];heapq.heapify(h)
    while h:
        d,i=heapq.heappop(h)
        if d>dist[i]: continue
        for j,e in N.nb[i]:
            if d+e<dist.get(j,1e9): dist[j]=d+e;heapq.heappush(h,(d+e,j))
    ug=[LineString([a,b]) for r in rail if not r['tu'] and not r['br'] and r['k']=='rail' for a,b in zip(r['p'],r['p'][1:])];ug+=[LineString([a,b]) for r in roads if not r['br'] and r['c']<=4 for a,b in zip(r['p'],r['p'][1:])];nr=sum(1 for r in rail if not r['tu'] and not r['br'] and r['k']=='rail' for _ in r['p'][1:]);UG=STRtree(ug);up=[]
    for l in N.w:
        for a,b in zip(l,l[1:]):
            if a in end and b in end: continue
            s=LineString([N.p[a],N.p[b]])
            for k in UG.query(s,predicate='intersects'):
                q=s.intersection(ug[k]);
                if q.is_empty: continue
                q=q.centroid;v=float(D([q.x],[q.y])[0])+(5.5 if k<nr else 5)
                for i in(a,b):
                    if i in free and dist.get(i,1e9)>55 and z[i]<v-.5: up.append((i,v))
    print('decks to raise',len(up));mv=z.copy();cone(z,up,N.nb,.055,True,[i in free for i in range(len(N.p))]);print('raised deck nodes',(z-mv>.5).sum());del UG,ug
    for r,l in zip(br,N.w): r['q']=[(float(N.p[i][0]),float(N.p[i][1]),float(z[i])) for i in l]
    print('road bridges',len(br),'nodes',len(N.p),round(time.time()-t0),'s',flush=True)
    segs=[];sz=[]
    for r in br:
        for a,b in zip(r['q'],r['q'][1:]): segs.append(LineString([a[:2],b[:2]]));sz.append((a,b,r))
    RB=STRtree(segs)
    plain=[r for r in roads if not r['br'] and r['c']<=5];psg=[];pr=[]
    for r in plain:
        for a,b in zip(r['p'],r['p'][1:]): psg.append(LineString([a,b]));pr.append(r)
    RP=STRtree(psg)
    # ---- rail
    R=Net(rail,12);n=len(R.p);g=D(R.p[:,0],R.p[:,1]);z=g+.2;tun=np.zeros(n,bool);brg=np.zeros(n,bool);tram=np.zeros(n,bool);cut=np.zeros(n,bool);gr=np.zeros(n,bool)
    for r,l in zip(rail,R.w):
        L=sum(math.dist(R.p[a],R.p[b]) for a,b in zip(l,l[1:]));r['len']=L
        for i in l:
            if r['k']=='tram': tram[i]=1
            if r['tu']: tun[i]=1
            elif r['br']: brg[i]=1
            else: gr[i]=1
            if r['cut']: cut[i]=1
    tun&=~gr;brg&=~gr
    print('rail nodes',n,'tunnel',tun.sum(),'bridge',brg.sum(),flush=True)
    harmonic(z,set(np.where(brg|tun)[0].tolist()),R.nb)
    lo=[];hi=[];tn=[];c=Counter();ing=shapely.contains_xy(D.G,R.p[:,0],R.p[:,1])
    for r,l in zip(rail,R.w):
        for a,b in zip(l,l[1:]):
            s=LineString([R.p[a],R.p[b]])
            if ing[a]: continue
            if r['tu'] : # covered: at least 5.6 m below the street above
                if r['k']=='rail': tn+=[(a,g[a]-5.4),(b,g[b]-5.4)] if tun[a] and tun[b] else []
                continue
            if r['br'] and r['k']=='rail':
                for k in RP.query(s,predicate='intersects'):
                    q=s.intersection(psg[k]);
                    if q.is_empty or pr[k]['c']==5 and pr[k]['w']<3: continue
                    q=q.centroid;h=float(D([q.x],[q.y])[0]);lo+=[(a,h+5.3),(b,h+5.3)] if h+5.3-z[a]>1.3 else [];c['over road']+=1
            if not r['br'] or r['k']=='rail':
                for k in RB.query(s,predicate='intersects'):
                    p,w,rr=sz[k];q=s.intersection(segs[k])
                    if q.is_empty: continue
                    q=q.centroid;t=math.dist(p[:2],(q.x,q.y))/max(math.dist(p[:2],w[:2]),.1);h=p[2]+(w[2]-p[2])*t
                    if r['br'] and h<z[a]+1: continue
                    if r['k']=='rail': hi+=[(a,h-5.0),(b,h-5.0)] if z[a]-(h-5.0)>1.3 else [];c['under road']+=1
    # viaducts: long runs of bridge stand clear of the street
    seen=set()
    for i0 in np.where(brg&~tram)[0]:
        if i0 in seen: continue
        comp=[];q=[int(i0)];seen.add(int(i0))
        while q:
            i=q.pop();comp.append(i)
            for j,d in R.nb[i]:
                if brg[j] and not tram[j] and j not in seen: seen.add(j);q.append(j)
        comp=np.array(comp)
        if len(comp)<30: continue
        ends={int(i) for i in comp if any(not brg[j] for j,d in R.nb[int(i)])};dist={i:0. for i in ends};h=[(0.,i) for i in ends];cs=set(comp.tolist())
        while h:
            d,i=heapq.heappop(h)
            if d>dist.get(i,1e9): continue
            for j,e in R.nb[i]:
                if j in cs and d+e<dist.get(j,1e9): dist[j]=d+e;heapq.heappush(h,(d+e,j))
        for i in comp:
            if dist.get(int(i),1e9)>210 and g[i]>1.5-DATUM: lo.append((int(i),g[i]+6.4));c['viaduct']+=1
    print('limits',len(lo),len(hi),c,round(time.time()-t0),'s',flush=True)
    lo=[(i,v) for i,v in lo if v>z[i]];hi=[(i,v) for i,v in hi if v<z[i]];print('active',len(lo),len(hi));z0=z.copy()
    for nm,q in(('up',lo),('down',hi)): w=np.array([abs(v-z[i]) for i,v in q]);print(nm,len(w),np.percentile(w,[5,25,50,75,95]).round(1));tq=sum(bool(tun[i]) for i,v in q);print('in tunnel',tq)
    del RP,RB,psg,pr,segs,sz,plain,roads,D.d;nbT=R.nb;gc.collect()
    cone(z,lo,nbT,.024,True);cone(z,hi,nbT,.026,False);cone(z,[(i,v) for i,v in tn if v<z[i]],nbT,.03,False,cut|tun)
    for _ in range(10):
        z1=z.copy()
        for i,v in R.nb.items():
            if len(v)>1 and not tram[i]: w=[1/max(d,3) for j,d in v];z1[i]=.4*z[i]+.6*sum(z[j]*a for (j,d),a in zip(v,w))/sum(w)
        z=z1
    # on street: trams keep to the road
    z=np.where(tram&~brg&~tun,g+.02,z)
    # a street over a railway cutting carries its tram tracks across level, not down to the rails
    from scipy.spatial import cKDTree
    tt=tram&~tun;zt=z.copy();cone(zt,[(int(i),float(z[i])) for i in np.where(tt)[0]],nbT,.1,True,tt);hr=np.where(~tram&~tun)[0];kd=cKDTree(R.p[hr]);sp=np.zeros(n,bool)
    for i in np.where(tt&(zt-z>.5))[0]:
        if any(z[hr[j]]<zt[i]-3 for j in kd.query_ball_point(R.p[i],30)): sp[i]=1
    z=np.where(sp,zt,z);print('tram spans over cuttings',int(sp.sum()),'nodes')
    st=np.where(tun,2,np.where(brg,1,np.where(z-g>1.7,3,0))).astype('i1');st[tram&~brg&~tun]=0;st[sp]=1
    w=np.where((g-z>2)&~tun&~tram)[0];cc=Counter((int(R.p[i][0]//1000),int(R.p[i][1]//1000)) for i in w);print('lowered where',[(k,v,tuple(round(float(q),4) for q in LL(k[0]*1000+500,k[1]*1000+500))) for k,v in cc.most_common(25)]);print('raised',(st==3).sum(),'lowered>1.5',((g-z>1.5)&~tun).sum(),'moved',(abs(z-z0)>1).sum())
    # ---- shape the ground to the tracks
    adj={}
    for r,l in zip(rail,R.w):
        if r['k']!='rail': continue
        for a,b in zip(l,l[1:]):
            if st[a]>0 and st[b]>0: continue
            L=math.dist(R.p[a],R.p[b]);m=max(1,math.ceil(L/3))
            for k in range(m+1):
                t=k/m;x=R.p[a][0]*(1-t)+R.p[b][0]*t;y=R.p[a][1]*(1-t)+R.p[b][1]*t;h=z[a]*(1-t)+z[b]*t-.36
                for ox,oy in((0,0),(2,0),(-2,0),(0,2),(0,-2)):
                    i=math.floor((x+ox)/CELL);j=math.floor((y+oy)/CELL)
                    for q in((i,j),(i+1,j),(i,j+1),(i+1,j+1)): adj[q]=min(adj.get(q,1e9),h)
    # tunnel mouths keep the street above them
    print('shaped points',len(adj),round(time.time()-t0),'s')
    dq={(key(p)):(float(v),int(s)) for p,v,s in zip(R.p,z,st)}
    for r,l in zip(rail,R.w): r['q']=[(float(R.p[i][0]),float(R.p[i][1]),float(z[i]),int(st[i])) for i in l]
    pickle.dump(dict(rail=rail,bridge=br,adj=adj),open(MD+'prof.pkl','wb'));print('done',round(time.time()-t0),'s')
