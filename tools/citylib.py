import json,math,os,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from pyproj import Transformer
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));CD=ROOT+'/data/city/'
T=Transformer.from_crs(4326,28355,always_xy=True)
O=T.transform(144.968905,-37.816775);a=T.transform(144.96310,-37.81863);b=T.transform(144.97060,-37.81645)
ANG=math.atan2(b[1]-a[1],b[0]-a[0]);C,S=math.cos(ANG),math.sin(ANG);Y0=10.2
def P(lon,lat):
    e,n=T.transform(lon,lat);e-=O[0];n-=O[1];return (e*C+n*S,-(-e*S+n*C))
R=lambda g:[P(p['lon'],p['lat']) for p in g]
import pickle
if not os.path.exists(CD+'osm.pkl'):
    _o=[]
    for e in json.load(open(CD+'osm.json'))['elements']:
        k=dict(type=e['type'],id=e['id'],tags=e.get('tags',{}))
        if e.get('geometry'): k['geometry']=[P(p['lon'],p['lat']) for p in e['geometry']]
        if 'lon' in e: k['lon']=e['lon'];k['lat']=e['lat']
        if e.get('members'): k['members']=e['members']
        if e['type']=='node' and not k['tags']: continue
        _o.append(k)
    pickle.dump(_o,open(CD+'osm.pkl','wb'))
    os.execv(sys.executable,[sys.executable]+sys.argv) if sys.argv[0].endswith('.py') else None
_G=R
R=lambda g:[tuple(p) if not isinstance(p,dict) else P(p['lon'],p['lat']) for p in g]
D=pickle.load(open(CD+'osm.pkl','rb'));W={e['id']:e for e in D if e['type']=='way' and e.get('geometry')}
POA=[P(*c) for c in json.load(open(CD+'poa.json'))['features'][0]['geometry']['coordinates'][0]]
