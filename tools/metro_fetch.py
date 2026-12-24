"""council building outlines with heights, council trees and tram stops for the whole City of Melbourne"""
import urllib.request,urllib.parse,os
from metrolib import MD
B='https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/'
for ds,o in(('2023-building-footprints','c_foot'),('trees-with-species-and-dimensions-urban-forest','c_trees')):
    p=MD+o+'.json'
    if os.path.exists(p): continue
    d=urllib.request.urlopen(urllib.request.Request(B+ds+'/exports/geojson',headers={'User-Agent':'melb-model'}),timeout=900).read();open(p,'wb').write(d);print(o,len(d),flush=True)
