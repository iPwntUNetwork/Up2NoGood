"""building outlines -> per tile: simple blocks (turned rectangles) and free outlines, with height and kind -> blds.pkl
   kinds: 0 house 1 shed 2 shop 3 industrial 4 flats/offices 5 school/civic 6 church 7 terrace"""
from metrolib import *
import json,shapely,time
from shapely.geometry import Polygon
from shapely import STRtree
from collections import Counter,defaultdict
t0=time.time();T_=set(pickle.load(open(MD+'net.pkl','rb'))['tiles']);z=np.load(MD+'ov.npz');xy=z['xy'].astype('f8');off=z['off'];at=z['at'];cls={v:k for k,v in pickle.load(open(MD+'ov_cls.pkl','rb')).items()}
CB=pickle.load(open(CD+'bld.pkl','rb'));G=pickle.load(open(MD+'ground.pkl','rb'));city=STRtree([Polygon(b['r']).buffer(0) for b in CB['BL']]+[CB['core_all'],G.buffer(-2)]);del CB
# council outlines carry surveyed heights: they replace the rest inside the council area
c=json.load(open(MD+'c_foot.json'))['features'];cg=[];ch=[]
for f in c:
    p=f['properties']
    if p['footprint_type'] not in('Structure','Toilet','Public Toilet') or not f['geometry']: continue
    co=f['geometry']['coordinates'];co=co if f['geometry']['type']=='Polygon' else max(co,key=lambda q:len(q[0]))
    q=np.array([r[:2] for r in co[0]]);x,y=P(q[:,0],q[:,1]);g=Polygon(np.stack([x,y],1)).buffer(0)
    # each part stands from the ground to its own top
    try: h=float(p['footprint_max_elevation'])-float(p['structure_min_elevation'])
    except: h=float(p['structure_extrusion'] or 5)
    if g.area>8 and h>1.5:
        for q in polys(g): cg.append(q);ch.append((h,p['roof_type']))
del c;print('council',len(cg),flush=True)
ct=STRtree(cg)
zone=pickle.load(open(MD+'zone.pkl','rb'));zt=STRtree([g for k,g in zone]);zk=[k for k,g in zone]
n=len(off)-1;g=shapely.polygons([shapely.linearrings(xy[off[i]:off[i+1]]) if off[i+1]-off[i]>2 else shapely.linearrings([(0,0),(0,.1),(.1,.1),(0,0)]) for i in range(n)]);area=shapely.area(g);cen=shapely.centroid(g)
def hit(tr,pts,pred='within'):
    a,b=tr.query(pts,predicate=pred);o=np.full(len(pts),-1);o[a]=b;return o
inc=hit(city,cen);ino=hit(ct,cen);iz=hit(zt,cen);keep=(area>18)&(inc<0)&(ino<0)
# council area also hides anything mostly under its outlines
print('overture',n,'kept',keep.sum(),round(time.time()-t0),'s',flush=True)
from array import array
out=defaultdict(lambda:(array('f'),[]));C_=Counter()
def frame(g):
    r=np.asarray(shapely.minimum_rotated_rectangle(g).exterior.coords)[:4]
    a=r[1]-r[0];b=r[2]-r[1];la=np.hypot(*a);lb=np.hypot(*b)
    if la<lb: a,b,la,lb=b,a,lb,la
    return r.mean(0),a/max(la,1e-6),la,lb
def rects(g,A):
    """1 to 3 turned rectangles covering an outline"""
    c,u,la,lb=frame(g)
    if la<1 or lb<1: return None
    r=A/(la*lb)
    if r>.8 or la*lb<45: s=math.sqrt(max(r,.6)) if r<.97 else 1;return [(c[0],c[1],la*s,lb*s,u)]
    s=max(.7,la/36);v=np.array([-u[1],u[0]]);nx=int(la/s)+1;ny=int(lb/s)+1;X,Y=np.meshgrid((np.arange(nx)+.5)*la/nx-la/2,(np.arange(ny)+.5)*lb/ny-lb/2)
    M=shapely.contains_xy(g,c[0]+X*u[0]+Y*v[0],c[1]+X*u[1]+Y*v[1]);o=[];cov=M.copy();tot=M.sum();sx=la/nx;sy=lb/ny
    for _ in range(3):
        best=(0,);H=np.zeros(nx,int)
        for j in range(ny):
            H=np.where(M[j],H+1,0);st=[]
            NC=np.where(cov[j],1,0)
            for i in range(nx+1):
                h=H[i] if i<nx else 0;k=i
                while st and st[-1][1]>=h:
                    k,hh=st.pop();a=hh*(i-k)
                    if a>best[0]:
                        nw=cov[j-hh+1:j+1,k:i].sum()
                        if nw>best[0]: best=(nw,k,i,j-hh+1,j+1)
                st.append((k,h))
        if best[0]<max(6,.09*tot): break
        _,i0,i1,j0,j1=best;x=((i0+i1)/2)*sx-la/2;y=((j0+j1)/2)*sy-lb/2;o.append((c[0]+x*u[0]+y*v[0],c[1]+x*u[1]+y*v[1],(i1-i0)*sx,(j1-j0)*sy,u));cov[j0:j1,i0:i1]=False
        # later pieces may overlap earlier ones: that joins the roofs
    return o or [(c[0],c[1],la*.85,lb*.85,u)]
def put(g,A,h,k):
    p=shapely.get_coordinates(shapely.centroid(g))[0];t=(int(p[0]//TS),int(p[1]//TS))
    if t not in T_: return
    R=None
    if k in(0,1,7) or A<120: R=rects(g,A)
    else:
        f=frame(g)
        if A/(f[2]*f[3]+1e-6)>.93: R=[(f[0][0],f[0][1],f[2],f[3],f[1])]
    if R:
        for x,y,a,b,u in R:
            if a<b: a,b=b,a;u=np.array([-u[1],u[0]])
            an=math.atan2(u[1],u[0])%math.pi;out[t][0].extend((x-t[0]*TS,y-t[1]*TS,a,b,an,h,k))
        C_[(k,'r')]+=1
    else:
        q=g.simplify(.5 if A<2000 else .9).buffer(0)
        for w in polys(q):
            if w.area>15: out[t][1].append((np.asarray(shapely.geometry.polygon.orient(Polygon(w.exterior),1).exterior.coords)[:-1]-np.array([t[0]*TS,t[1]*TS]),[np.asarray(i.coords)[:-1]-np.array([t[0]*TS,t[1]*TS]) for i in w.interiors if Polygon(i).area>25],h,k))
        C_[(k,'p')]+=1
rnd=np.random.default_rng(7).random(n)
for i in np.where(keep)[0]:
    sub,cl=cls[int(at[i,4])];A=area[i];h=at[i,2];fl=at[i,3];zz=zk[iz[i]] if iz[i]>=0 else ''
    if cl in('roof','carport','shelter') and not h: h=3
    k=0
    if cl in('garage','shed','garages','carport','shelter','beach_hut','roof','toilets','service','hut') or A<34: k=1
    elif sub=='religious': k=6
    elif sub in('education','civic','medical','entertainment') or cl=='train_station' or sub=='transportation': k=5
    elif cl in('warehouse','industrial') or sub in('industrial','agricultural'): k=3
    elif zz=='industrial': k=3 if A>90 else 1
    elif cl in('retail','commercial','supermarket') or zz in('retail','commercial') and cl not in('house','residential','terrace'): k=2 if A<1600 else 3
    elif cl in('apartments','office','hotel') or h>9 or fl>=3: k=4
    elif cl in('terrace',): k=7
    elif A>620: k=4 if cl in('residential',) else 5
    if not h: h=fl*3.1+.6 if fl else {0:3.4 if rnd[i]<.72 else 6.2,1:2.5,2:4.6 if rnd[i]<.45 else 7.6,3:6.5+3*rnd[i],4:9.5,5:5.5,6:9,7:6.4}[k]
    put(g[i],A,min(float(h),250),k)
print('done overture',round(time.time()-t0),'s',C_,flush=True)
del g,xy,z,cen;gc.collect();cc=shapely.centroid(np.array(cg));q=hit(city,cc);iz=hit(zt,cc);nc=0
for i,p in enumerate(cg):
    if q[i]>=0: continue
    h,rt=ch[i];A=p.area;zz=zk[iz[i]] if iz[i]>=0 else ''
    if h>400: continue
    k=1 if A<30 else (0 if A<130 else 7) if A<330 and h<8.5 and rt!='Flat' else 3 if zz=='industrial' and h<14 else 2 if zz in('retail','commercial') and h<9 else 4 if h>7 else 5
    if A<330 and h<7.5 and k in(4,5): k=7
    put(p,A,h,k);nc+=1
print('council kept',nc,C_,round(time.time()-t0),'s');pickle.dump({k:(np.frombuffer(v[0],'f4').reshape(-1,7).copy() if len(v[0]) else np.zeros((0,7),'f4'),v[1]) for k,v in out.items()},open(MD+'blds.pkl','wb'));print(sum(len(v[0])//7 for v in out.values()),'blocks',sum(len(v[1]) for v in out.values()),'outlines')
