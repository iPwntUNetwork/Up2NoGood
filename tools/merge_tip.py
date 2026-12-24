"""merge the northern-tip downloads (osm_tip.json, tip_*.json) into the city sources; safe to run twice"""
import json,os,gc
C='/home/user/melbourne/data/city/'
def load(f): return json.load(open(C+f))
o=load('osm.json');have={(e['type'],e['id']) for e in o['elements']};t=load('osm_tip.json')['elements'];n=[e for e in t if (e['type'],e['id']) not in have]
LAND=lambda e:any(k in e.get('tags',{}) for k in('landuse','natural','leisure'))
l=load('land.json');hl={(e['type'],e['id']) for e in l['elements']};nl=[e for e in t if LAND(e) and (e['type'],e['id']) not in hl and (e['type']!='way' or e.get('geometry'))]
# whole roads and rail lines that merely start in the box are already there; relations that cross the box keep their own geometry
o['elements']+=[e for e in n if e['type']!='relation' or 'building' in e.get('tags',{})];json.dump(o,open(C+'osm.json','w'));l['elements']+=[e for e in nl if e['type']!='relation'];json.dump(l,open(C+'land.json','w'));print('osm +',len(n),'land +',len(nl))
if os.path.exists(C+'osm.pkl'): os.remove(C+'osm.pkl')
del o,t,l,n,nl;gc.collect()
for f in('foot','trees','furn','footpaths','corridors'):
    a=load(f+'.json');b=load('tip_'+f+'.json');k=lambda q:json.dumps(q['geometry'],sort_keys=True);h={hash(k(q)) for q in a['features']};x=[q for q in b['features'] if hash(k(q)) not in h];a['features']+=x;json.dump(a,open(C+f+'.json','w'));print(f,'+',len(x),'of',len(b['features']));del a,b;gc.collect()
a=load('roads_slim.json');print('slim sample',str(a['features'][0]['properties'])[:200]);b=load('tip_roads.json');ks=a['features'][0]['properties'].keys();h={hash(json.dumps(q['geometry'],sort_keys=True)) for q in a['features']};x=[dict(type='Feature',geometry=q['geometry'],properties={p:q['properties'].get(p) for p in ks}) for q in b['features'] if hash(json.dumps(q['geometry'],sort_keys=True)) not in h];a['features']+=x;json.dump(a,open(C+'roads_slim.json','w'));print('roads +',len(x),'of',len(b['features']))
