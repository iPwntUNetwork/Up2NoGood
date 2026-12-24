"""bare-earth terrain for the whole postcode from the 2018 DSM -> data/city/dtm.npz (1 m)"""
import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from citylib import *
import numpy as np,glob
from shapely.geometry import Polygon,box,shape,Point,LineString
from shapely.ops import unary_union

from scipy.ndimage import gaussian_filter,binary_dilation,map_coordinates
from PIL import Image,ImageDraw
X0,X1,Z0,Z1=-1740,780,-2340,460
xs=np.arange(X0,X1+1.);zs=np.arange(Z0,Z1+1.);GX,GZ=np.meshgrid(xs,zs)
def sampler(key):
    out=np.full(GX.shape,np.nan,'f4');E=O[0]+GX*C+GZ*S;N=O[1]+GX*S-GZ*C
    for f in glob.glob(CD+'dsm_*.npz'):
        d=np.load(f);a=d[key];i=E-float(d['x0'])-.5;j=float(d['y0'])-N-.5
        m=(i>-.5)&(j>-.5)&(i<a.shape[1]-.5)&(j<a.shape[0]-.5)
        v=map_coordinates(a,[np.clip(j[m],0,a.shape[0]-1),np.clip(i[m],0,a.shape[1]-1)],order=1,mode='nearest');v[(v<-20)|(v>400)]=np.nan;out[m]=v
    return out
lo=sampler('lo');md=sampler('md');print('nan',np.isnan(lo).mean())
np.savez_compressed(CD+'surf.npz',md=md.astype('f4'),x0=X0,z0=Z0)
im=Image.new('1',(len(xs),len(zs)));dr=ImageDraw.Draw(im)
def fill(p,b=1.2):
    p=p.buffer(b)
    for q in (p.geoms if hasattr(p,'geoms') else [p]):
        if not q.is_empty: dr.polygon([(x-X0,z-Z0) for x,z in q.exterior.coords],fill=1)
for f in json.load(open(CD+'foot.json'))['features']:
    if not f['geometry'] or (f['properties']['footprint_extrusion'] or 0)<1.2: continue
    g=shape(f['geometry'])
    for p in (g.geoms if hasattr(g,'geoms') else [g]): fill(Polygon([P(*c[:2]) for c in p.exterior.coords]))
for e in W.values():
    t=e['tags']
    if 'building' in t and len(e['geometry'])>3 and not t.get('layer','0').startswith('-'): fill(Polygon(R(e['geometry'])),1)
    if t.get('bridge') and 'highway' in t: fill(LineString(R(e['geometry'])),6)
for f in json.load(open(CD+'trees.json'))['features']:
    x,z=P(*f['geometry']['coordinates'][:2]);fill(Point(x,z),4)
bad=np.array(im)|np.isnan(lo);low=np.nan_to_num(lo,nan=20.);good=~bad;print('open',good.mean())
def smooth(good,sig):
    out=np.zeros_like(low);have=np.zeros(low.shape,bool)
    for s in(sig,sig*2,sig*4,sig*8,60):
        w=good.astype('f4');a=gaussian_filter(np.where(good,low,0),s);b=gaussian_filter(w,s);m=(~have)&(b>(.08 if s<60 else 1e-6));out[m]=a[m]/b[m];have|=m
    return out
for s,u,d in((14,2,3),(9,1.1,1.6),(5,.6,.9)):
    f=smooth(good,s);good&=(low-f<u)&(low-f>-d);print(s,good.mean())
D1=gaussian_filter(smooth(good,2.6),1.6)-Y0
def steep(d): a,b=np.gradient(d);return np.hypot(a,b)
for k in range(14):
    m=gaussian_filter(binary_dilation(steep(D1)>.2,iterations=3).astype('f4'),1.5);D1=D1*(1-m)+gaussian_filter(D1,2.4)*m
# stage 1 survey stays exactly as it is; feather over 24 m
w=json.load(open(ROOT+'/src/world.json'));t=w['terrain'];c=np.array(t['d'],'f4').reshape(t['h'],t['w'])/100
site=Polygon(w['site']);np.save('/tmp/site.npy',np.array(w['site']))
i0,j0=t['x0']-X0,t['z0']-Z0;im=Image.new('L',(len(xs),len(zs)));ImageDraw.Draw(im).polygon([(x-X0,z-Z0) for x,z in site.buffer(3).exterior.coords],fill=255)
from scipy.ndimage import distance_transform_edt as edt
dist=edt(np.array(im)==0);k=np.clip(1-dist/22,0,1);k=k*k*(3-2*k)
full=D1.copy();full[j0:j0+t['h'],i0:i0+t['w']]=c;inr=np.zeros_like(k);inr[j0:j0+t['h'],i0:i0+t['w']]=1;k=k*inr
print('seam step max',np.abs((D1-full)*(dist<2)*inr).max());D1=D1*(1-k)+full*k
np.savez_compressed(CD+'dtm.npz',d=D1.astype('f4'),x0=X0,z0=Z0)
for n,p in dict(FlindersSwanston=(-148,25),SpencerCollins=(-1360,-190),Flagstaff=(-850,-900),MC=(-270,-905),MCsw=(-150,-905),Parl=(560,-480),SpringColl=(545,-230),Franklin=(-150,-1160),QVM=(-700,-1300)).items(): print(n,round(float(D1[int(p[1]-Z0),int(p[0]-X0)]+Y0),2),'AHD')
print('steep',steep(D1).max())
