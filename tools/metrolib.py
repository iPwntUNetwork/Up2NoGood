"""shared by tools/metro_*.py: the whole train and tram network outside the detailed city"""
import os,sys,math,pickle,numpy as np,gc;gc.disable()
from pyproj import Transformer
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));MD=ROOT+'/data/.cache/metro/';CD=ROOT+'/data/city/'
T=Transformer.from_crs(4326,28355,always_xy=True)
O=T.transform(144.968905,-37.816775);a=T.transform(144.96310,-37.81863);b=T.transform(144.97060,-37.81645)
ANG=math.atan2(b[1]-a[1],b[0]-a[0]);C,S=math.cos(ANG),math.sin(ANG)
TS=384;GN=40;CELL=TS/GN
def P(lon,lat):
    e,n=T.transform(np.asarray(lon),np.asarray(lat));e=e-O[0];n=n-O[1];return e*C+n*S,-(-e*S+n*C)
def LL(x,z):
    n0=-np.asarray(z);e=x*C-n0*S;n=x*S+n0*C;return T.transform(e+O[0],n+O[1],direction='INVERSE')
_w=None
class Osm:
    """ways in map metres: xy(id) -> n x 2"""
    def __init__(s):
        z=np.load(MD+'osm.npz');s.wid=z['wid'];s.off=z['off'];s.order=np.argsort(s.wid);s.sw=s.wid[s.order]
        n=len(z['x']);s.xy_=np.empty((n,2),'f4')
        X=z['x'];Y=z['y']
        for i in range(0,n,2000000): x,y=P(X[i:i+2000000]/1e7,Y[i:i+2000000]/1e7);s.xy_[i:i+2000000,0]=x;s.xy_[i:i+2000000,1]=y
        t=pickle.load(open(MD+'osm_tags.pkl','rb'));s.tags={k:dict(v) for k,v in t['tags'].items()};s.rels=t['rels'];p=t['pts'];x,y=P(np.array([q[0] for q in p])/1e7,np.array([q[1] for q in p])/1e7);s.pts=[(float(a),float(b),dict(q[2])) for a,b,q in zip(x,y,p)]
    def xy(s,i):
        k=np.searchsorted(s.sw,i)
        if k>=len(s.sw) or s.sw[k]!=i: return None
        k=s.order[k];return s.xy_[s.off[k]:s.off[k+1]]
def polys(g):
    if g is None or g.is_empty: return []
    if g.geom_type=='Polygon': return [g]
    return [q for p in getattr(g,'geoms',[]) for q in polys(p)]
def lines(g):
    if g is None or g.is_empty: return []
    if g.geom_type=='LineString': return [g]
    return [q for p in getattr(g,'geoms',[]) for q in lines(p)]
