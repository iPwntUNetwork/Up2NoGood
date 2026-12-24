"""flat open water: one level per pond, a gently falling one along rivers -> water.pkl {(i,j) ground node: level}. Run after metro_clip.py, before metro_pack.py"""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from metrolib import *
import pickle,numpy as np,shapely
from metro_rail import Dem
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
TS=384;CELL=9.6;GN=40;D=Dem();cov=pickle.load(open(MD+'cover.pkl','rb'));pts=[]
for (i,j),c in cov.items():
    w=[g for k,g,*_ in c if k==9]
    if not w: continue
    g=shapely.union_all(w);shapely.prepare(g);I,J=np.meshgrid(np.arange(GN+1),np.arange(GN+1));m=shapely.contains_xy(g,(i*TS+I*CELL).ravel(),(j*TS+J*CELL).ravel())
    if m.any(): pts.append(np.c_[i*GN+I.ravel()[m],j*GN+J.ravel()[m]])
p=np.unique(np.concatenate(pts),axis=0);h=D(p[:,0]*CELL,p[:,1]*CELL);n=len(p)
e=cKDTree(p).query_pairs(2.3,output_type='ndarray');k,lab=connected_components(coo_matrix((np.ones(len(e),'i1'),(e[:,0],e[:,1])),(n,n)),directed=False);L=np.zeros(n)
o=np.argsort(lab,kind='stable');cut=np.searchsorted(lab[o],np.arange(k+1))
for a,b in zip(cut[:-1],cut[1:]):
    q=o[a:b];P2=p[q];s=np.ptp(P2,axis=0).max()
    if s<50: L[q]=np.percentile(h[q],15);continue
    u,inv=np.unique(P2//6,axis=0,return_inverse=True);inv=inv.ravel();c=u*6+3.;t=cKDTree(P2);lo=np.array([np.percentile(h[q][i],15) if len(i) else np.nan for i in t.query_ball_point(c,22)]);lo=np.where(np.isfinite(lo),lo,np.nanmin(lo))
    tc=cKDTree(c);lo=np.array([lo[i].min() for i in tc.query_ball_point(c,14)]);lo=np.array([lo[i].mean() for i in tc.query_ball_point(c,22)])
    d,i=tc.query(P2,k=min(6,len(c)));d=d.reshape(len(P2),-1);i=i.reshape(len(P2),-1);w=1/(d+1)**2;L[q]=(lo[i]*w).sum(1)/w.sum(1)
    if len(q)>1500: print(len(q),(P2.mean(0)*CELL).round(),'level',L[q].min().round(1),L[q].max().round(1),'was',h[q].min().round(1),h[q].max().round(1))
pickle.dump({(int(a),int(b)):float(v) for (a,b),v in zip(p,L)},open(MD+'water.pkl','wb'));print(n,'nodes',k,'waters; moved more than 1 m:',int((abs(L-h)>1).sum()))
