"""running services, stations, suburbs and names -> src/metro/index.bin (gzip: json header + int32 runs) + tile list"""
from metrolib import *
import json,gzip,shapely
from shapely.geometry import LineString,Point,Polygon
from shapely import STRtree
from collections import defaultdict,Counter
K=pickle.load(open(MD+'pack.pkl','rb'));Pf=pickle.load(open(MD+'prof.pkl','rb'));Q={r['id']:r['q'] for r in Pf['rail']};del Pf
rels=pickle.load(open(MD+'osm_tags.pkl','rb'))['rels'];pts=pickle.load(open(MD+'points.pkl','rb'))
def chain(m):
    """join the member tracks end to end"""
    W=[Q[r] for ty,r,ro in m if ty=='w' and r in Q and 'platform' not in ro];best=[];cur=[]
    d=lambda a,b:math.dist(a[:2],b[:2])
    for n,w in enumerate(W):
        if not cur:
            nx=W[n+1] if n+1<len(W) else None;w=list(w)
            if nx and min(d(w[0],nx[0]),d(w[0],nx[-1]))<min(d(w[-1],nx[0]),d(w[-1],nx[-1])): w=w[::-1]
            cur=w;continue
        a,b=d(cur[-1],w[0]),d(cur[-1],w[-1])
        if min(a,b)>90:
            if len(cur)>len(best): best=cur
            cur=list(w);continue
        cur=cur+(list(w)[1:] if a<=b else list(w)[::-1][1:])
    return cur if len(cur)>len(best) else best
L=lambda p:sum(math.dist(a[:2],b[:2]) for a,b in zip(p,p[1:]))
grp=defaultdict(list)
for rid,t,m in rels:
    if t.get('type')!='route' or t.get('route') not in('train','tram'): continue
    if t['route']=='train' and 'Metropolitan' not in t.get('network','')+t.get('operator','') and 'Metro Trains' not in t.get('operator','')+t.get('network',''): continue
    nm=t.get('name') or '';rf=t.get('ref') or ''
    if 'Former' in nm or 'Metro 2' in nm or rf in('CCL','RCE','') : continue
    if t['route']=='train':
        ln=('Sunbury – Pakenham' if ('East Pakenham' in nm and 'Sunbury' in nm) else 'Cranbourne' if 'Cranbourne' in nm and 'Watergardens' in nm else 'Werribee – Sandringham' if 'Werribee' in nm and 'Sandringham' in nm else {'ALM':'Alamein','BEG':'Belgrave','CGB':'Craigieburn','FKN':'Frankston','GWY':'Glen Waverley','HBE':'Hurstbridge','LIL':'Lilydale','MDD':'Mernda','UFD':'Upfield','WIL':'Williamstown','STY':'Stony Point'}.get(rf))
        if not ln: continue
    else: ln=rf
    p=chain(m);
    if len(p)>5: grp[(t['route'],ln)].append((L(p),p,nm))
# what each stop is called
pl=[q for q in K['plr'] if q[0]=='rail'];sp=[(x,z,n) for x,z,n in K['stops']]
out=[]
def times(st,tot,vm,ac,dw):
    """arrival second at each stop"""
    t=[0.];
    for a,b in zip(st,st[1:]):
        d=b-a;t.append(t[-1]+dw+(2*math.sqrt(d/ac) if d<vm*vm/ac else d/vm+vm/ac))
    return t
at=lambda d,D,vm,ac:0
def when(s,st,t,vm,ac,dw):
    i=max(0,min(len(st)-2,int(np.searchsorted(st,s,side='right'))-1));d=st[i+1]-st[i];x=s-st[i];r=min(vm*vm/ac/2,d/2);v=math.sqrt(2*ac*r)
    f=math.sqrt(2*x/ac) if x<r else (v/ac+(x-r)/v if x<d-r else 2*v/ac+(d-2*r)/v-math.sqrt(max(0,2*(d-x)/ac)))
    return t[i]+dw+f
for (kd,ln),v in sorted(grp.items()):
    v.sort(key=lambda q:-q[0]);a=v[0];b=None
    for q in v[1:]:
        if q[0]>a[0]*.7 and math.dist(q[1][0][:2],a[1][-1][:2])<700 and math.dist(q[1][-1][:2],a[1][0][:2])<700: b=q;break
    use=[a[1],b[1] if b else a[1][::-1]]
    for p in use:
        p=[q for q,r in zip(p,[None]+p[:-1]) if r is None or math.dist(q[:2],r[:2])>.02];l=LineString([q[:2] for q in p]);st=[]
        if kd=='train':
            for k,nm,c,u,f,ar in pl:
                d=l.distance(Point(c))
                if d<9 and nm: st.append((l.project(Point(c)),nm))
        else:
            tr=STRtree([Point(x,z) for x,z,n in sp])
            for i in tr.query(l,predicate='dwithin',distance=2.2): st.append((l.project(Point(sp[i][:2])),sp[i][2].split('/')[0].strip()))
        st.sort();s2=[]
        for s,n in st:
            if s2 and s-s2[-1][0]<(400 if kd=='train' else 70): continue
            s2.append((s,n))
        if not s2 or s2[0][0]>60: s2.insert(0,(20.,''))
        if s2[-1][0]<l.length-60: s2.append((l.length-20,''))
        vm,ac,dw=(20,.7,28) if kd=='train' else (10.5,.9,14);S=[s for s,n in s2];t=times(S,l.length,vm,ac,dw);cs=np.r_[0,np.cumsum([math.dist(x[:2],y[:2]) for x,y in zip(p,p[1:])])]
        nt={}
        for q,s in list(zip(p,cs))[::4]: nt[(round(q[0]),round(q[1]))]=when(min(max(s,S[0]),S[-1]),S,t,vm,ac,dw)
        out.append(dict(kd=kd,ln=ln,p=p,st=s2,T=t[-1]+dw,nt=nt,len=l.length))
    print(kd,ln,round(a[0]/1000,1),'km',a[2][:50],'|',(b[2][:50] if b else 'same track back'),'stops',len(out[-2]['st']),'min',round(out[-1]['T']/60))
# starting offsets that keep services apart on shared track
HW={'train':840,'tram':480}
grid=[]
for r in out:
    g=defaultdict(list)
    for k,t in r['nt'].items(): g[(k[0]//3,k[1]//3)].append(t)
    grid.append(g)
ph=[0]*len(out);mn=[]
for i in sorted(range(len(out)),key=lambda i:-out[i]['len']):
    dif=[]
    for j in mn:
        if out[j]['kd']!=out[i]['kd']: continue
        w=[round((a[0]-b[0])/8)*8 for k,a in grid[i].items() if (b:=grid[j].get(k))];c=Counter(w)
        dif+=[(ph[j]-d) for d,n in c.items() if n>2]
    H=HW[out[i]['kd']];best=(-1,0)
    for f in range(0,H,12):
        m=min([min((f-x)%H,(x-f)%H) for x in dif] or [H/2]);best=max(best,(m,f))
    ph[i]=best[1];mn.append(i);out[i]['gap']=best[0]
print('smallest gap s',sorted((round(r['gap']),r['ln']) for r in out)[:12])
arr=[];off=0
def put(a):
    global off
    a=np.asarray(a,'i4').ravel();arr.append(a);off+=len(a);return [off-len(a),len(a)]
names=K['name'];nid=lambda s:names.setdefault(s,len(names));R=[]
for i,r in enumerate(out):
    p=np.array([q[:3] for q in r['p']]);ss=np.array([q[3] for q in r['p']]);keep=[0]
    for m in range(1,len(p)-1):
        a=p[keep[-1]];c=p[m+1];t=np.linalg.norm(p[m]-a)/max(np.linalg.norm(c-a),1e-6)
        if np.abs(a+(c-a)*t-p[m]).max()>.07 or ss[m]!=ss[m+1] or np.linalg.norm(c-a)>250: keep.append(m)
    keep.append(len(p)-1);q=np.round(p[keep]*20).astype(int);R.append(dict(k=0 if r['kd']=='train' else 1,n=r['ln'],p=put(np.diff(q,axis=0,prepend=0).T),u=put(np.diff(ss[keep]==2,prepend=0)),s=put([round(s*10) for s,n in r['st']]),m=put([nid(n) for s,n in r['st']]),f=ph[i],h=HW[r['kd']]))
print('service points',sum(x['p'][1]//3 for x in R))
# stations with the lines that call there
S=[];sl=defaultdict(set)
for r in out:
    if r['kd']=='train':
        l=LineString([q[:2] for q in r['p']])
        for n,x,z in K['sta']:
            if l.distance(Point(x,z))<130: sl[n].add(r['ln'].split(' – ')[0] if 0 else r['ln'])
for n,x,z in K['sta']: S.append([n,round(x),round(z),sorted(sl[n])])
S=[s if s[3] else s[:3]+[['Flemington Racecourse']] for s in S];print('stations',len(S));print(sorted(s[0] for s in S))
T_=set(t[:2] for t in K['idx']);pl=[q[:3] for q in pickle.load(open(MD+'places.pkl','rb')) if any((int(q[1]//TS)+a,int(q[2]//TS)+b) in T_ for a in(-2,-1,0,1,2) for b in(-2,-1,0,1,2)) and q[3]!='neighbourhood']
seg=[];
for r in out: seg.append([0 if r['kd']=='train' else 1,r['ln'],np.round(np.asarray(LineString([q[:2] for q in r['p']]).simplify(18).coords)).astype(int).ravel().tolist()])
G=[[[round(a,1),round(b,1)] for a,b in q.exterior.coords] for q in polys(K['G'])]
hd=dict(ts=TS,gn=GN,tiles=put([v for t in K['idx'] for v in t]),names=[k for k,v in sorted(names.items(),key=lambda q:q[1])],routes=R,stations=S,places=pl,net=seg,ground=G)
j=json.dumps(hd,ensure_ascii=False,separators=(',',':')).encode();j+=b' '*(-len(j)%4);d=gzip.compress(np.array([len(j)],'i4').tobytes()+j+np.concatenate(arr).astype('i4').tobytes(),9);open(ROOT+'/src/metro/index.bin','wb').write(d);print('index.bin',len(d)/1e6,'MB names',len(names),'places',len(pl))
