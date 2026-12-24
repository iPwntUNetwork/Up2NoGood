import sys;sys.path.insert(0,'/home/user/melbourne/tools')
from citylib import *
import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
k,x0,x1,z0,z1=sys.argv[1],*map(float,sys.argv[2:6]);LV=['0','-1','-2','-3','-4','1','2','3']
col={'0':'#888','-1':'#d33','-2':'#28c','-3':'#2a2','-4':'#a3a','1':'#e90','2':'#06d','3':'#0aa','x':'#ccc'}
fig,ax=plt.subplots(figsize=(18,18*max(.4,min(1.1,(z1-z0)/(x1-x0)))))
for e in W.values():
    t=e['tags'];q=R(e['geometry'])
    if not any(x0<p[0]<x1 and z0<p[1]<z1 for p in q): continue
    lv=str(t.get('level',''));xs=[p[0] for p in q];zs=[p[1] for p in q]
    if t.get('railway') in('rail',) and t.get('tunnel')=='yes': ax.plot(xs,zs,'k:',lw=.8);continue
    if 'building' in t: ax.fill(xs,zs,fc='#f4f1e8',ec='#bbb',lw=.6);continue
    if not lv: 
        if t.get('highway') in('secondary','tertiary','primary','unclassified','residential'): ax.plot(xs,zs,color='#ddd',lw=5,zorder=0)
        continue
    f=lv.split(';')[0].replace('.5','');c=col.get(f,'#999');st=t.get('highway')=='steps'
    ax.plot(xs,zs,color=c,lw=3 if st else 1.3,ls='-' if not t.get('conveying') else '--')
    m=len(q)//2
    if st or t.get('indoor') or t.get('railway'): ax.text(xs[m],zs[m],lv+('E' if t.get('conveying') else 'S' if st else '')+' '+(t.get('name') or t.get('indoor') or t.get('area') or '')[:12],fontsize=6,color=c,clip_on=True)
for e in D:
    if e['type']=='node' and e['tags'].get('railway') in('subway_entrance','train_station_entrance'):
        x,z=P(e['lon'],e['lat'])
        if x0<x<x1 and z0<z<z1: ax.plot(x,z,'m*',ms=12);ax.text(x,z,e['tags'].get('name') or '',fontsize=8)
ax.set_xlim(x0,x1);ax.set_ylim(z1,z0);ax.set_aspect('equal');plt.tight_layout();plt.savefig(f'/tmp/st_{k}.png',dpi=72)
