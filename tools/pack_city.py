"""data/city/*.pkl -> src/city.bin (gzip: json header + typed arrays)"""
import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from citylib import *
import numpy as np,pickle,gzip,hashlib
from collections import Counter
B=pickle.load(open(CD+'bld.pkl','rb'));G=pickle.load(open(CD+'ground.pkl','rb'));N=pickle.load(open(CD+'net.pkl','rb'))
arr=[];off=0
def put(a):
    global off
    b=a.tobytes();b+=b'\0'*((-len(b))%4);arr.append(b);o=[a.dtype.str[1:],off,int(a.size)];off+=len(b);return o
H={}
z=np.load(CD+'dtm.npz');d=z['d'];X0,Z0=int(z['x0']),int(z['z0']);ST=3
g=np.round(np.clip(d[::ST,::ST],-60,120)*100).astype('i4');dl=np.diff(g,axis=1,prepend=0).astype('i2');dl[:,0]=np.diff(g[:,0],prepend=0)
H['ter']=dict(x0=X0,z0=Z0,s=ST,w=g.shape[1],h=g.shape[0],d=put(dl))
# ground tiles
K=['road','tram','sett','laneway','foot','grass','bal'];T=[]
for (i,j),t in sorted(G['tiles'].items()):
    o=[i,j,[]]
    for k in K:
        if k in t:
            v,f=t[k];v=np.array(v,'i4');dv=np.clip(v,-32768,32767).astype('i2');o[2].append([K.index(k),put(dv.ravel()),put(np.array(f,'u2' if len(v)<65536 else 'u4'))])
    kb=G['kerb'].get((i,j),[]);o.append([put(np.array([len(l) for l in kb],'u2')),put(np.round(np.array([[p[0]-i*96,p[1]-j*96] for l in kb for p in l]).reshape(-1,2)*100).astype('i2').ravel())] if kb else 0);T.append(o)
H['tiles']=T;H['ts']=96
# buildings: style from year, use, height, name
HER=('Church','Cathedral','Town Hall','Library','Treasury','Parliament','Court','Museum','Gaol','Customs','Theatre','Bank','Post Office','Exchange','Arcade','Synagogue','Baths')
def style(b):
    y=b['yr'];h=b['y1']-b['gr'];u=b['use'];n=b['nm'];r=int(hashlib.md5((str(b['id'] or round(b['r'][0][0]/20)) ).encode()).hexdigest()[:6],16);q=r%1000/1000
    apt='Apartment' in u or 'Accommodation' in u or u in('apartments','residential','hotel','dormitory');off='Office' in u or u=='office'
    if y==0: y=1885 if h<13 else 1925 if h<26 and q<.7 else 1970 if h<55 else 1990
    if 'Parking' in u or u=='parking': return 15
    if any(w in n for w in('Church','Cathedral','Chapel')): return 2
    if y<1945 and any(w in n for w in HER): return 2 if q<.75 else 0
    if y<1902: return 0 if q<.62 else 1
    if y<1920: return 1 if q<.6 else 0
    if y<1946: return 3 if q<.75 else 1
    if y<1983: return 4 if q<.7 or h<20 else 6
    if apt: return 8 if (y>=2004 and q<.55) or h>90 and q<.7 else 9
    if y<2000: return (4,6,6,5)[int(q*4)] if h>24 else (4 if q<.6 else 9)
    if h>30 or off: return (5,5,7,7,6)[int(q*5)]
    return (9,5,16)[int(q*3)]
# landmarks: style and palette entry fixed by hand
FIX={24530652:(2,0),22820458:(2,0),17036922:(2,0),46854371:(2,4),46194494:(0,1),46503614:(2,1),14251243:(2,4),26564416:(1,0),17037928:(2,2),22931009:(1,4),46224230:(2,3),17037615:(18,0),26564392:(2,5),187920215:(2,3),14665796:(5,0),46218295:(3,4),46493095:(3,1),32943319:(0,3),46409895:(2,1),46218297:(9,0),67287537:(6,0),24530656:(6,2),66210449:(6,2),46422801:(6,1),49552795:(6,1),46422800:(4,3),46418011:(4,3),1290599786:(5,0),67472970:(8,4),46865640:(0,0),46751453:(1,1)}
B['BL']=[b for b in B['BL'] if b['id'] not in (1290599790,1290599788,1290599786)]  # station entrances, modelled in under.js
XR=json.load(open(CD+'cross.json')) if os.path.exists(CD+'cross.json') else None
if XR:   # Southern Cross is modelled in cross.js: its roof slabs and platform canopies go
    from shapely.geometry import Polygon as _P
    from shapely.ops import unary_union as _u
    H['sx']=XR;pf=_u([_P(p) for p in XR['pf']]);n0=len(B['BL'])
    B['BL']=[b for b in B['BL'] if not (b['id']==33261083 and not b['gnd'] and (abs(b['y1']-24.7)<.3 or b['y0']<8)) and not (b['id']==0 and b['gnd'] and b['y1']-b['gr']<9 and _P(b['r']).buffer(0).intersection(pf).area>60)];print('station pieces dropped',n0-len(B['BL']))
rows=[];xy=[];ed=[];names=[]
for i,b in enumerate(B['BL']): b['i']=i
AW=N['aw'];BL=sorted(B['BL'],key=lambda b:(int(b['r'][0][0]//96),int(b['r'][0][1]//96)))
C0=Counter()
for b in BL:
    s=style(b);C0[s]+=1;h=b['y1']-b['gr'];seed=int(hashlib.md5(str(b['id'] or b['r'][0]).encode()).hexdigest()[:4],16)
    if b['id'] in FIX: s,c=FIX[b['id']];seed=c+seed//840*840
    n=len(b['r']);rows+=[n,len(b['h']),round(b['y0']*10),round(b['y1']*10),round(b['gr']*10),s,seed%32000,b['gnd']|b['ctx']<<1]
    p=np.round(np.array(b['r'])*20).astype('i4');xy+=p.ravel().tolist()
    for hh in b['h']: q=np.round(np.array(hh)*20).astype('i4');xy+=[len(q)]+q.ravel().tolist()
    for q,(k,hid,clr) in enumerate(b['e']): ed+=[k|(min(clr,15)<<2)|(int((b['i'],q) in AW)<<6),round(hid*10)]
H['b']=dict(n=len(BL),rows=put(np.array(rows,'i2')),xy=put(np.array(xy,'i4').astype('i4')),e=put(np.array(ed,'i2')))
print('styles',C0)
for k in('lines','cross','stops','signs','streets','lane'): H[k]=N[k]
H['track']=N['track']
H['ped']=dict(n=put(np.round(np.array(N['ped']['n'])*20).astype('i4').ravel()),e=put(np.array(N['ped']['e'],'i2').ravel()))
H['trees']=put(np.round(np.array(N['trees'])*np.array([10,10,10,1])).astype('i2').ravel())
H['pts']={k:put(np.round(np.array(v)*np.array([10,10,100])).astype('i2').ravel()) for k,v in N['pts'].items() if v}
H['lamps']=put(np.round(np.array(N['lamps'])*np.array([10,10,100])).astype('i2').ravel());H['bays']=put(np.round(np.array(N['bays'])*np.array([10,10,100])).astype('i2').ravel())
R1=lambda g:[[round(x,1),round(z,1)] for x,z in g]
w=B['WALK'].simplify(.5);H['walk']=R1(w.exterior.coords);H['holes']=[R1(h.coords) for h in w.interiors];rv=B['river'].intersection(B['GROUND'].buffer(500));rv=max(rv.geoms,key=lambda a:a.area) if hasattr(rv,'geoms') else rv;H['river']=R1(rv.simplify(1).exterior.coords)
if os.path.exists(CD+'under.json'): H['under']=json.load(open(CD+'under.json'))
if XR: H['under']['marks']+=[XR['conc'],XR['br1'],*XR['pf']]
if os.path.exists(CD+'rail.json'): H['rail']=json.load(open(CD+'rail.json'));H['noUnder']=H.get('noUnder',[])+H['rail'].pop('nu')
if os.path.exists(CD+'rides.json'): H['rides']=put(np.array([[round(x*20),round(z*20),round(a*100),t|d<<1] for x,z,a,t,d in json.load(open(CD+'rides.json'))],'i4').ravel())
if os.path.exists(CD+'extra.json'): H['extra']=json.load(open(CD+'extra.json'))
h=json.dumps(H,separators=(',',':'),ensure_ascii=False).encode();h+=b' '*((-len(h))%4)
raw=len(h).to_bytes(4,'little')+h+b''.join(arr);c=gzip.compress(raw,9);open(ROOT+'/src/city.bin','wb').write(c);print('raw',len(raw),'header',len(h),'packed',len(c))
