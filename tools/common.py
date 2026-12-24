import json,math,numpy as np
from pyproj import Transformer
T=Transformer.from_crs(4326,28355,always_xy=True)
D=json.load(open('/home/user/melbourne/data/raw/osm_full.json'))['elements']
O=T.transform(144.968905,-37.816775)   # Flinders St / Hosier Lane mouth (approx)
a=T.transform(144.96310,-37.81863); b=T.transform(144.97060,-37.81645)
ANG=math.atan2(b[1]-a[1],b[0]-a[0]); C,S=math.cos(ANG),math.sin(ANG)
def P(lon,lat):
    e,n=T.transform(lon,lat); e-=O[0]; n-=O[1]
    return (e*C+n*S, -(-e*S+n*C))      # x along Flinders St (east), z = south
def inv(x,z):
    return (O[0]+x*C+z*S, O[1]+x*S-z*C)
Z=[np.load(f'/home/user/melbourne/data/dsm/COM_{k}.npz') for k in('E6','E7')]
def sample(x,z):
    x=np.asarray(x,float);z=np.asarray(z,float)
    e=O[0]+x*C+z*S; n=O[1]+x*S-z*C; r=np.full(x.shape,np.nan)
    for q in Z:
        A=q['a'] if not hasattr(q,'_a') else q._a
        i=((float(q['n0'])-n)/.2-.5).round().astype(int); j=((e-float(q['e0']))/.2-.5).round().astype(int)
        m=(i>=0)&(j>=0)&(i<A.shape[0])&(j<A.shape[1]); r[m]=A[i[m],j[m]]
    return r
