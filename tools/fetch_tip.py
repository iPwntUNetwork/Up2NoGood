"""northern tip of the postcode: council layers for the extra box, merged into the existing files (originals kept as *_0.json)"""
import urllib.request,urllib.parse,os,json,shutil
B='https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/';OUT='/home/user/melbourne/data/city/'
box='-37.8046,144.9535,-37.7970,144.9640'
for ds,f,o in [('2023-building-footprints','geo_shape','foot'),('trees-with-species-and-dimensions-urban-forest','geolocation','trees'),('street-furniture-including-bollards-bicycle-rails-bins-drinking-fountains-horse-','geo_point_2d','furn'),('road-segments-with-surface-type','geo_shape','roads'),('footpaths','geo_shape','footpaths'),('road-corridors','geo_shape','corridors')]:
    p=OUT+'tip_'+o+'.json'
    if os.path.exists(p): continue
    for ff in (f,'geo_shape','geo_point_2d','geolocation','coordinatelocation'):
        try:
            u=B+ds+'/exports/geojson?'+urllib.parse.urlencode({'where':f'in_bbox({ff},{box})'})
            d=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'melb-model'}),timeout=300).read()
            open(p,'wb').write(d);print(o,ff,len(d),flush=True);break
        except Exception as e: print(o,ff,e,flush=True)
