"""the 5 m LiDAR service answers 0 (not 'no data') outside its survey: fill those cells from Vicmap 1 m contours (State of Victoria,
CC BY 4.0), then from the 1 second SRTM model where there are no contours. Keeps the raw pieces in dem_raw/"""
from metrolib import *
import urllib.request,io,json,glob,shutil,time,tifffile
from concurrent.futures import ThreadPoolExecutor
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import cKDTree
from scipy.ndimage import binary_dilation,binary_opening,zoom,gaussian_filter
D=MD+'dem/';R=MD+'dem_raw/';K=MD+'contour/';os.makedirs(K,exist_ok=True)
if not os.path.exists(R): shutil.copytree(D,R)
for f in glob.glob(D+'*.npy'):
    if not os.path.exists(R+os.path.basename(f)): shutil.copy(f,R)
W='https://opendata.maps.vic.gov.au/geoserver/wfs?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application/json&srsName=EPSG:4326&typeNames=open-data-platform:el_contour_1to5m&bbox=%.4f,%.4f,%.4f,%.4f,EPSG:4326'
def srtm(x,y):
    # 1 second model already on disk; 80 x 80 samples, north row first
    o=np.zeros((80,80),'f4');X=x+(np.arange(80)+.5)*.02/80;Y=y+.02-(np.arange(80)+.5)*.02/80;la,lo=int(math.floor(y+.01)),int(math.floor(x+.01));h=np.memmap(MD+'S%02dE%03d.hgt'%(-la,lo),'>i2','r',shape=(3601,3601));return np.array(h[np.clip(np.round((la+1-Y)*3600),0,3600).astype(int)][:,np.clip(np.round((X-lo)*3600),0,3600).astype(int)],'f4')
def srtm_smooth(x,y):
    # where there are no contours at all: the 1 second model smoothed over about 50 m, continuous across piece edges
    from scipy.ndimage import map_coordinates
    la,lo=int(math.floor(y+.01)),int(math.floor(x+.01));h=np.memmap(MD+'S%02dE%03d.hgt'%(-la,lo),'>i2','r',shape=(3601,3601));gx=x+(np.arange(400)+.5)*.02/400;gy=y+.02-(np.arange(400)+.5)*.02/400
    r=(la+1-gy)*3600;c=(gx-lo)*3600;r0=max(0,int(r.min())-12);c0=max(0,int(c.min())-12);w=np.array(h[r0:int(r.max())+13,c0:int(c.max())+13],'f4');w=gaussian_filter(np.where((w>-50)&(w<1200),w,0),1.7);return map_coordinates(w,np.meshgrid(r-r0,c-c0,indexing='ij'),order=1,mode='nearest')
def hole(a): return binary_opening(a==0,iterations=2)&(a==0) if (a==0).mean()>.0005 else np.zeros(a.shape,bool)
def get(k):
    f=K+'%d_%d.npz'%k
    if os.path.exists(f): return
    x,y=k[0]*.02,k[1]*.02
    for w in range(5):
        try:
            u=W%(x-.004,y-.004,x+.024,y+.024);b=urllib.request.urlopen(u,timeout=120).read();d=json.loads(b);P=[]
            for q in d['features']:
                h=q['properties'].get('altitude');g=q.get('geometry')
                if h is None or not g: continue
                for l in ([g['coordinates']] if g['type']=='LineString' else g['coordinates']):
                    l=np.array(l)[:,:2];s=np.hypot(np.diff(l[:,0])*88000,np.diff(l[:,1])*111000);t=np.r_[0,np.cumsum(s)];n=max(2,int(t[-1]/9)+1);e=np.linspace(0,t[-1],n);P.append(np.c_[np.interp(e,t,l[:,0]),np.interp(e,t,l[:,1]),np.full(n,h)])
            P=np.concatenate(P) if P else np.zeros((0,3));np.savez(f,p=P,s=srtm(x,y));return
        except Exception as e: err=e;time.sleep(2+3*w)
    print('fail',k,str(err)[:150],flush=True)
F=sorted(glob.glob(R+'*.npy'));need=[];t0=time.time()
for f in F:
    a=np.load(f)
    if hole(a).any(): need.append(tuple(int(v) for v in os.path.basename(f)[:-4].split('_')))
if 'new' in sys.argv: need=[k for k in need if not os.path.exists(K+'%d_%d.npz'%k) or k[1]<=-1911] # only pieces that arrived since the last run
print('pieces to fill',len(need),flush=True)
with ThreadPoolExecutor(5) as p: list(p.map(get,need))
print('fetched',round(time.time()-t0),'s',flush=True);st=[0,0,0];df=[]
for k in need:
    f=R+'%d_%d.npy'%k;a=np.load(f).astype('f4');m=binary_dilation(hole(a),iterations=2);q=K+'%d_%d.npz'%k
    if not os.path.exists(q): print('no data',k);continue
    q=np.load(q);P=q['p'];s=q['s'];s=np.where((s>-50)&(s<1200),s,0);s=zoom(s,5,order=1);x,y=k[0]*.02,k[1]*.02;gx=x+(np.arange(400)+.5)*.02/400;gy=y+.02-(np.arange(400)+.5)*.02/400;X,Y=np.meshgrid(gx,gy);v=np.full((400,400),np.nan)
    if len(P)>50:
        _,u=np.unique(np.round(P[:,:2]*2e5).astype('i8'),axis=0,return_index=True);P=P[u];S=np.array([.79,1.]);v=LinearNDInterpolator(P[:,:2]*S,P[:,2])(X*.79,Y).astype('f4');d,_=cKDTree(P[:,:2]*S).query(np.c_[X.ravel()*.79,Y.ravel()],workers=2);v[d.reshape(400,400)>1000/111000]=np.nan
        ok=~m&np.isfinite(v)&(a>0)
        if ok.sum()>5000: df.append((k,float(np.median(v[ok]-a[ok]/50)),float(np.percentile(np.abs(v[ok]-a[ok]/50),90))))
    c=np.isfinite(v);v=np.where(c,v,s);v=gaussian_filter(v,1.2) if c.any() else srtm_smooth(x,y);st[0]+=int((m&c).sum());st[1]+=int((m&~c).sum());st[2]+=1;a[m]=np.round(v[m]*50);np.save(D+'%d_%d.npy'%k,np.clip(a,-32000,32700).astype('i2'))
print('cells from contours',st[0],'from 1s model',st[1],'pieces',st[2],round(time.time()-t0),'s');print('contour minus lidar (median, p90) where both exist:',df[:12],len(df))
