"""Run after build_data.py: relaxes street cells steeper than 1:4 (parked cars, stairs in the DSM)."""
import json, numpy as np
from scipy.ndimage import gaussian_filter, binary_dilation
p='src/world.json'; w=json.load(open(p)); t=w['terrain']; d=np.array(t['d'],float).reshape(t['h'],t['w'])/100
def steep(d):
    gz,gx=np.gradient(d); return np.hypot(gx,gz)
for k in range(12):
    m=gaussian_filter(binary_dilation(steep(d)>.24,iterations=3).astype(float),1.5); d=d*(1-m)+gaussian_filter(d,2.2)*m
t['d']=[int(round(v*100)) for v in d.ravel()]
print('max slope',steep(d).max())
# close the three street gaps found by the flood-fill test
H=[[[-126,-104],[-109,-104]],[[-177,170],[-164,170]],[[97.5,-104],[108,-104],[108,-94.5]]]
w['hoard']=[h for h in w['hoard'] if h not in H]+H
json.dump(w,open(p,'w'),separators=(',',':'))
