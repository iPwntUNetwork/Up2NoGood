"""bare-earth ground heights (Geoscience Australia 5 m LiDAR) for every tile -> dem/<a>_<b>.npy, 0.02 degree pieces of 400 x 400"""
from metrolib import *
import urllib.request,urllib.parse,io,tifffile,time,threading,gzip
from concurrent.futures import ThreadPoolExecutor
B='https://services.ga.gov.au/gis/services/DEM_LiDAR_5m_2025/MapServer/WCSServer?SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage&COVERAGE=1&CRS=EPSG:4283&FORMAT=GeoTIFF&WIDTH=400&HEIGHT=400&BBOX='
os.makedirs(MD+'dem',exist_ok=True);t=pickle.load(open(MD+'net.pkl','rb'))['tiles'];need=set()
for i,j in t:
    for a in(-.15,.5,1.15):
        for b in(-.15,.5,1.15): lo,la=LL((i+a)*TS,(j+b)*TS);need.add((int(math.floor(lo/.02)),int(math.floor(la/.02))))
print('pieces',len(need),flush=True);n=[0,0];t0=time.time()
def get(k):
    f=MD+'dem/%d_%d.npy'%k
    if os.path.exists(f): return
    for w in range(5):
        try:
            d=urllib.request.urlopen(B+'%.4f,%.4f,%.4f,%.4f'%(k[0]*.02,k[1]*.02,k[0]*.02+.02,k[1]*.02+.02),timeout=90).read();a=tifffile.imread(io.BytesIO(d))
            a=np.where((a>-50)&(a<900),a,np.nan);np.save(f+'.tmp.npy',np.where(np.isfinite(a),np.round(np.nan_to_num(a)*50),-32000).astype('i2'));os.rename(f+'.tmp.npy',f);n[0]+=1
            if n[0]%50==0: print(n,round(time.time()-t0),'s',flush=True)
            return
        except Exception as e: err=e;time.sleep(2+3*w)
    n[1]+=1;print('fail',k,str(err)[:120],flush=True)
with ThreadPoolExecutor(6) as p: list(p.map(get,sorted(need)))
print('done',n,round(time.time()-t0),'s')
