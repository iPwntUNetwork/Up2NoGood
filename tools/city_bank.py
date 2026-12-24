"""Princes Bridge landings: the survey rounds the abutments off into the river bank, so put the level street back up to the deck ends. Safe to repeat."""
from citylib import *
import numpy as np
for f in('dtm_before_rail.npz','dtm.npz'):
    z=np.load(CD+f);d=z['d'].copy();X0,Z0=int(z['x0']),int(z['z0']);Z,X=np.mgrid[0:d.shape[0],0:d.shape[1]];X=X+X0;Z=Z+Z0;n=0
    for x0,x1,z0,z1,h in((-161,-134,283,336,-.12),(-157,-138,176,191,.05)):
        e=np.hypot(np.maximum(np.maximum(x0-X,X-x1),0),np.maximum(np.maximum(z0-Z,Z-z1),0));t=h-np.maximum(e-.5,0)*.9;m=(e<14)&(d<t);n+=m.sum();d[m]=t[m]
    np.savez_compressed(CD+f,d=d,**{k:z[k] for k in z.files if k!='d'});print(f,'raised',int(n),'cells')
