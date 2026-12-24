"""Named shopfronts from OSM -> src/pois.json (used for street signage)"""
import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from common import *
from shapely.geometry import Polygon,Point
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S=Polygon(json.load(open(ROOT+'/src/world.json'))['site']).buffer(6);out=[]
no={'erotic','stripclub','tobacco','bookmaker','psychic','vending_machine','atm','artwork','information','clock','post_box','taxi','photo_booth','parking','bicycle_parking','telephone','ticket','police','zines','library','ticket_validator','e-cigarette'}
for e in D:
    t=e.get('tags',{});k=t.get('shop') or t.get('amenity') or t.get('tourism')
    if e['type']!='node' or not t.get('name') or not k or k in no or t.get('level','0').startswith('-') or len(t['name'])>24: continue
    x,z=P(e['lon'],e['lat'])
    if S.contains(Point(x,z)): out.append([t['name'].replace('\xa0',' '),k,round(x,1),round(z,1)])
json.dump(out,open(ROOT+'/src/pois.json','w'),ensure_ascii=False,separators=(',',':'));print(len(out))
