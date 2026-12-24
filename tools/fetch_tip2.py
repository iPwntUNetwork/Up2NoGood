"""building census, parking bays and landmarks for the northern tip, appended to the city files (originals in data/city/orig)"""
import urllib.request,urllib.parse,json
B='https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets';C='/home/user/melbourne/data/city/';box='-37.8045,144.9535,-37.7970,144.9640'
get=lambda u:json.loads(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'melb-model'}),timeout=200).read())
def find(q): return [d['dataset_id'] for d in get(B+'?'+urllib.parse.urlencode({'where':f'search("{q}")','limit':8}))['results']]
def pull(ds,fmt,**w):
    return get(f'{B}/{ds}/exports/{fmt}?'+urllib.parse.urlencode(w))
print(find('building accessibility'),find('on-street parking bays'),find('landmarks places of interest'))
CL=next(d['dataset_id'] for o in range(0,600,100) for d in get(B+f'?limit=100&offset={o}')['results'] if any(f['name']=='accessibility_rating' for f in d['fields']))
if __name__=='__main__':
    c=json.load(open(C+'clue.json'));y=c[0]['census_year'];ds='buildings-with-name-location-type-and-amenity' if 0 else CL
    n=pull(ds,'json',where=f'in_bbox(location,{box}) and census_year=date\'{y}\'') if 0 else pull(ds,'json',where=f'in_bbox(location,{box})')
    n=[q for q in n if str(q['census_year'])[:4]==str(y)[:4]];k={q['property_id'] for q in c};n=[q for q in n if q['property_id'] not in k];print('clue +',len(n));json.dump(c+n,open(C+'clue.json','w'))
    for f,ds in(('bays','on-street-parking-bays'),('places','landmarks-and-places-of-interest-including-schools-theatres-health-services-spor')):
        d=json.load(open(C+f+'.json'));h={str(q['geometry']) for q in d['features']};n=None
        for g in('location','co_ordinates','geo_point_2d','geolocation'):
            try: n=pull(ds,'geojson',where=f'in_bbox({g},{box})')['features'];break
            except Exception as e: print(f,g,e)
        n=[q for q in n or [] if str(q['geometry']) not in h];print(f,'+',len(n));d['features']+=n;json.dump(d,open(C+f+'.json','w'))
