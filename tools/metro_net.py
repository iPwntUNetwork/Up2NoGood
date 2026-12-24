"""which tracks belong to the metro trains and trams, and which 384 m tiles they need -> net.pkl"""
from metrolib import *
import shapely
from shapely.geometry import LineString
from collections import Counter
R=float(sys.argv[1]) if len(sys.argv)>1 else 340
o=Osm();mt=set();tr=set();names={};lines_={}
for rid,t,m in o.rels:
    if t.get('type')!='route': continue
    if t.get('route')=='train' and 'Metropolitan' in t.get('network','')+t.get('operator',''): S_=mt
    elif t.get('route') in('train','subway','light_rail') and 'Metro Trains' in t.get('operator','')+t.get('network',''): S_=mt
    elif t.get('route')=='tram': S_=tr
    else: continue
    lines_.setdefault((t['route'],t.get('ref') or t.get('name')),[]).append(t.get('name'))
    for ty,r,ro in m:
        if ty=='w' and 'platform' not in ro and 'stop' not in ro: S_.add(r)
RT=('rail','tram','light_rail','subway')
ok=lambda i:o.tags.get(i,{}).get('railway') in RT
mt={i for i in mt if ok(i) and o.xy(i) is not None};tr={i for i in tr if ok(i) and o.xy(i) is not None}-mt
# neighbouring service tracks: anything rail/tram within the tiles is drawn; only route tracks choose the tiles
for k,v in sorted(lines_.items(),key=str): print(k,len(v),str(v[0])[:70])
print('train ways',len(mt),'tram ways',len(tr),'train km',sum(LineString(o.xy(i)).length for i in mt)/1e3,'tram km',sum(LineString(o.xy(i)).length for i in tr)/1e3)
need=set()
for i in mt|tr:
    if o.tags[i].get('tunnel') in('yes','building_passage') and i in mt and LineString(o.xy(i)).length>400: continue
    l=LineString(o.xy(i));n=max(1,int(l.length/40))
    for p in shapely.get_coordinates(shapely.line_interpolate_point(l,np.linspace(0,1,n+1),normalized=True)):
        for a in range(8):
            q=(p[0]+R*math.cos(a*math.pi/4),p[1]+R*math.sin(a*math.pi/4));need.add((int(q[0]//TS),int(q[1]//TS)))
        need.add((int(p[0]//TS),int(p[1]//TS)))
# fill small holes and notches
for _ in range(2):
    c=Counter((i+a,j+b) for i,j in need for a,b in((1,0),(-1,0),(0,1),(0,-1)));need|={k for k,v in c.items() if v>=3 and k not in need}
import collections
box=[min(i for i,j in need)-1,max(i for i,j in need)+1,min(j for i,j in need)-1,max(j for i,j in need)+1];seen={(box[0],box[2])};q=collections.deque(seen)
while q:
    i,j=q.popleft()
    for a,b in((1,0),(-1,0),(0,1),(0,-1)):
        k=(i+a,j+b)
        if k not in seen and k not in need and box[0]<=k[0]<=box[1] and box[2]<=k[1]<=box[3]: seen.add(k);q.append(k)
holes={(i,j) for i in range(box[0],box[1]+1) for j in range(box[2],box[3]+1)}-seen-need
# only small enclosed gaps are filled
left=set(holes)
while left:
    c={left.pop()};q=list(c)
    while q:
        i,j=q.pop()
        for k in((i+1,j),(i-1,j),(i,j+1),(i,j-1)):
            if k in left: left.remove(k);c.add(k);q.append(k)
    if len(c)<=14: need|=c
print('tiles',len(need),'km2',len(need)*TS*TS/1e6,'box',box)
pickle.dump(dict(train=mt,tram=tr,tiles=sorted(need)),open(MD+'net.pkl','wb'))
