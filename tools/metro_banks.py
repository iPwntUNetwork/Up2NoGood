"""where a bridge lands: the bare-earth survey rounds the abutment off into the river bank or cutting, so the deck would dive down it.
Finds those ends and writes the made ground from the deck end back to the level street -> banks.pkl [ex,ez,ox,oz,he,ho,half width]. Run after metro_clip.py, before metro_rail.py"""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from metrolib import *
import pickle,numpy as np,shapely,math
from collections import Counter
from metro_rail import Dem,key
roads=pickle.load(open(MD+'roads.pkl','rb'));rail=pickle.load(open(MD+'rail.pkl','rb'));W=[(r['p'],r['w']/2) for r in roads if r['br']]+[(r['p'],1.8 if r['k']=='tram' else 2.4) for r in rail if r['br'] and not r['tu']]
cnt=Counter();
for p,w in W: cnt[key(p[0])]+=1;cnt[key(p[-1])]+=1
gnd={key(p) for r in roads if not r['br'] for p in r['p']}|{key(p) for r in rail if not r['br'] for p in r['p']}
D=Dem();D.B=None;E=[];U=[];H=[]
for p,w in W:
    for q in(p,p[::-1]):
        e=np.array(q[0],float)
        if key(q[0]) not in gnd and cnt[key(q[0])]>1: continue
        l=0;i=1
        while i<len(q)-1 and math.dist(q[i],e)<12: i+=1
        d=e-np.array(q[i],float);n=np.hypot(*d)
        if n<3: continue
        E.append(e);U.append(d/n);H.append(w)
E=np.array(E);U=np.array(U);H=np.array(H);S=np.arange(-20,71,5.);g=np.stack([D(E[:,0]+U[:,0]*s,E[:,1]+U[:,1]*s) for s in S],1);ing=shapely.contains_xy(D.G,E[:,0],E[:,1]);k0=4;out=[];rise=[]
for i in range(len(E)):
    if ing[i]: continue
    h=g[i];o=0
    for k in range(k0+1,k0+10):
        if h[k]-h[k-1]>.75: o=k
    if not o or h[o]-h[k0]<.8 or h[k0]-h[:k0].min()<.3: continue
    L=S[o];sl=np.clip((h[min(o+4,len(S)-1)]-h[o])/20,-.05,.05);he=h[o]-sl*L;out.append((*E[i],*(E[i]+U[i]*L),he,h[o],H[i]));rise.append(he-h[k0])
out=[o for o,r in zip(out,rise) if r<11];rise=[r for r in rise if r<11]
out=np.array(out);pickle.dump(out,open(MD+'banks.pkl','wb'));print('bridge ends',len(E),'on a bank',len(out),'rise m',np.percentile(rise,[5,25,50,75,95,100]).round(1))
m=(abs(out[:,0]+147)<25)&(abs(out[:,1]-290)<40);print(out[m].round(1))
