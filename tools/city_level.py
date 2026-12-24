"""Removes false mounds from dtm.npz: podiums, decks and site sheds the ground filter took for street level.
Anything narrower than 81 m that rises more than 1.7 m above its surroundings goes; real slopes are untouched.
Run after city_terrain / city_under / city_cross, before build_city."""
import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from citylib import *
import numpy as np,pickle
from PIL import Image,ImageDraw
from scipy import ndimage as N
z=np.load(CD+'dtm.npz');D=z['d'].astype('f4');X0,Z0=int(z['x0']),int(z['z0']);w=81
O=N.gaussian_filter(N.maximum_filter(N.minimum_filter(N.uniform_filter(D,3),w),w),6);E=D-O
Z,X=np.mgrid[Z0:Z0+D.shape[0],X0:X0+D.shape[1]]
ok=(Z<-115)&~((X<-1300)&(Z>-600))&~((X>-420)&(X<130)&(Z>-130))   # river edge, rail yard and the stage 1 site stay as surveyed
A=N.binary_dilation(E>1.7,iterations=6)&ok;m=N.gaussian_filter(A.astype('f4'),4)*ok
if len(sys.argv)>1:
    P2=pickle.load(open(CD+'bld.pkl','rb'));im=Image.new('L',D.shape[::-1]);dr=ImageDraw.Draw(im)
    for p in getattr(P2['WALK'],'geoms',[P2['WALK']]): dr.polygon([(x-X0,y-Z0) for x,y in p.exterior.coords],fill=1)
    for b in P2['BL']: dr.polygon([(x-X0,y-Z0) for x,y in b['r']],fill=2)
    k=np.array(im);op=k==1;L,n=N.label(A&(k>0));r=[]
    for i,s in enumerate(N.find_objects(L)):
        q=(L[s]==i+1)&op[s];a=int(q.sum())
        if a>150: r.append((a,int((s[1].start+s[1].stop)/2+X0),int((s[0].start+s[0].stop)/2+Z0),round(float(E[s][q].max()),1)))
    print('open ground affected',int((A&op).sum()),len(r));print(sorted(r,reverse=True)[:40])
    v=np.clip(E*18,0,255).astype('u1');rgb=np.dstack([np.where(op,v,60),np.where(op,60+0*v,40),np.where(k==2,110,50*(k>0))]).astype('u1');Image.fromarray(rgb[600:2560,100:2400]).resize((1150,980)).save('/tmp/lv.png');sys.exit()
D2=D*(1-m)+np.minimum(D,O)*m;print('lowered',int((D-D2>.3).sum()),'m2, most',round(float((D-D2).max()),1))
kw={k:z[k] for k in z.files if k!='d'};kw['level']=1;np.savez_compressed(CD+'dtm.npz',d=D2,**kw)
