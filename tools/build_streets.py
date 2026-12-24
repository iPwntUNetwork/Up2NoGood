"""Named street and lane centrelines inside the site, for the minimap. Writes src/streets.json."""
import json, math
from shapely.geometry import LineString, Polygon
from shapely.ops import linemerge, unary_union
from common import D, P
w=json.load(open('/home/user/melbourne/src/world.json')); S=Polygon(w['site']).buffer(1); G={}; SKIP=('Subway','Arcade','ntrance','Access Road','Birrarung')
for e in D:
    t=e.get('tags',{}); g=e.get('geometry')
    if e['type']!='way' or not g or not t.get('name') or t.get('highway') not in ('primary','secondary','tertiary','unclassified','residential','living_street','service','pedestrian','footway','trunk') or t.get('area')=='yes' or any(k in t['name'] for k in SKIP): continue
    c=LineString([P(p['lon'],p['lat']) for p in g]).intersection(S)
    if not c.is_empty: G.setdefault(t['name'],[]).append((t['highway'],c))
a=P(144.968905,-37.816775); b=P(144.968905,-37.815775); out={'north':round(math.atan2(float(b[0]-a[0]),float(a[1]-b[1])),4),'s':[]}
for n,l in sorted(G.items()):
    m=unary_union([q for _,q in l]); m=linemerge(m) if m.geom_type=='MultiLineString' else m
    L=[[[round(float(x),1),round(float(z),1)] for x,z in q.simplify(.4).coords] for q in (m.geoms if hasattr(m,'geoms') else [m]) if q.geom_type=='LineString' and q.length>3]
    if L: out['s'].append([n,l[0][0],L]); print(n,{h for h,_ in l},round(m.length),L[0][0],L[0][-1])
json.dump(out,open('/home/user/melbourne/src/streets.json','w'),separators=(',',':')); print('north rad',out['north'],len(json.dumps(out)))
