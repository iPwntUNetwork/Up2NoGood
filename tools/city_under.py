"""stations below the street, their entrances and the rail tunnels -> data/city/under.json
Plan positions follow the OpenStreetMap indoor mapping; rail levels follow the published Loop survey (AHD) and Metro Tunnel depths."""
import sys,os;sys.path.insert(0,os.path.dirname(__file__))
from citylib import *
import numpy as np,math
from shapely.geometry import Polygon,LineString,Point,box,MultiLineString
from shapely.ops import unary_union,linemerge
z=np.load(CD+'dtm.npz');d=z['d'].copy();X0,Z0=int(z['x0']),int(z['z0'])
if 'patched' not in z.files:   # the 2018 survey caught the Metro Tunnel sites as open pits: restore the finished street level
    for x0,x1,z0,z1,xs in ((-138,-78,-190,-92,-143),(-204,-160,-946,-914,-157)):
        for q in range(z0,z1+1):
            b=float(d[q-Z0,xs-X0])
            for x in range(x0,x1+1): d[q-Z0,x-X0]=b+.012*(x-xs) if xs==-143 else b+.02*(xs-x)*0
    np.savez_compressed(CD+'dtm.npz',d=d,x0=X0,z0=Z0,patched=1);print('terrain patched')
def th(x,q):
    i=x-X0;j=q-Z0;a=int(i);b=int(j);u=i-a;v=j-b
    return float((d[b,a]*(1-u)+d[b,a+1]*u)*(1-v)+(d[b+1,a]*(1-u)+d[b+1,a+1]*u)*v)
r2=lambda v:round(float(v),2)
def ringof(c): return [[r2(a),r2(b)] for a,b in list(c)[:-1]]
def polys(g):
    if g.is_empty: return []
    if g.geom_type=='Polygon': return [g] if g.area>.05 else []
    return [p for q in getattr(g,'geoms',[]) for p in polys(q)]
def lines(g):
    if g.is_empty: return []
    if g.geom_type in('LineString','LinearRing'): return [list(g.coords)]
    return [l for q in getattr(g,'geoms',[]) for l in lines(q)]
class Ramp:
    def __init__(s,a,ya,b,yb,w,kind,n=1):   # a is always the top
        s.a,s.ya,s.b,s.yb,s.w,s.kind,s.n=a,ya,b,yb,w,kind,(5 if w>6.6 else 3 if w>3.7 else 1);L=s.L=math.dist(a,b);s.u=((b[0]-a[0])/L,(b[1]-a[1])/L);s.poly=s.strip(0,L)
    def P(s,t,o=0): return (s.a[0]+s.u[0]*t-s.u[1]*o,s.a[1]+s.u[1]*t+s.u[0]*o)
    def strip(s,t0,t1,g=0): h=s.w/2+g;return Polygon([s.P(t0,-h),s.P(t1,-h),s.P(t1,h),s.P(t0,h)])
    def flat(s): return 1.2 if s.kind else 0
    def y(s,t): f=s.flat();k=min(1,max(0,(t-f)/(s.L-2*f)));return s.ya+(s.yb-s.ya)*k
    def at(s,p): return s.y((p[0]-s.a[0])*s.u[0]+(p[1]-s.a[1])*s.u[1])
class St:
    def __init__(s,n,col): s.n=n;s.col=col;s.rooms=[];s.ramps=[];s.pi=[];s.pl=[];s.nodes=[];s.edges=[];s.holes=[];s.ent=[];s.extra=[];s.por=[];s.fit=[];s.near=[]
    def room(s,y,h,p,fs=0,ws=0,cs=0): s.rooms.append(dict(y=y,h=h,p=p if hasattr(p,'area') else Polygon(p),fs=fs,ws=ws,cs=cs));return s.rooms[-1]
    def corr(s,y,h,w,pts,**k): return s.room(y,h,LineString(pts).buffer(w/2,cap_style=2,join_style=2),**k)
    def ramp(s,a,ya,b,yb,w=3.6,kind=1,n=None): r=Ramp(a,ya,b,yb,w,kind,n or max(1,round(w/1.45)));s.ramps.append(r);return r
    def street(s,a,b,yb,w=3,kind=0,n=None,name=''): r=s.ramp(a,th(*a),b,yb,w,kind,n);r.street=True;s.ent.append([r2(a[0]),r2(a[1]),r2(th(*a)),r2(r.u[0]),r2(r.u[1]),w,name]);return r
    def put(s,k,x,y,z,a=0,*r): s.fit.append([k,r2(x),r2(y),r2(z),round(a,4),*r])
    def shop(s,y,x,z,a,w,d,t,n,bg='#26343f',fg='#ffffff',h=3.0,**k):
        """a recessed unit: opens a bay in the wall at x,z (front centre, facing a) and fits it out"""
        c,q=math.cos(a),math.sin(a);f=lambda u,v:(x+u*c+v*q,z-u*q+v*c);s.room(y,h,[f(-w/2,.05),f(w/2,.05),f(w/2,-d),f(-w/2,-d)]);s.put('shop',x,y,z,a,dict(t=t,n=n,w=w,d=d,h=h,bg=bg,fg=fg,**k))
    def lift(s,x,z,a,*ys):
        for y,h in ys: s.put('lift',x,y,z,a,h)
    def walk(s,*pts):
        o=len(s.nodes);s.nodes+= [[r2(a),r2(b),r2(c)] for a,b,c in pts];s.edges+=[[o+i,o+i+1] for i in range(len(pts)-1)];return o
    def finish(s):
        ix={};mp=[ix.setdefault((p[0],p[1],p[2]),len(ix)) for p in s.nodes];s.nodes=[list(k) for k in ix];s.edges=[list(e) for e in sorted({tuple(sorted((mp[a],mp[b]))) for a,b in s.edges}) if e[0]!=e[1]]  # one node per spot, so routes join
        H=3.4;R=s.rooms;ys=sorted({r['y'] for r in R});fl=[];ce=[];wa=[];rp=s.ramps
        W=lambda a,b,y0,y1,st,c=1,ya=None,yb=None: wa.append([r2(a[0]),r2(a[1]),r2(b[0]),r2(b[1]),r2(y0),r2(y1),r2(y0 if ya is None else ya),r2(y1 if yb is None else yb),st,c])
        lev={y:unary_union([r['p'] for r in R if r['y']==y]).buffer(.02,join_style=2) for y in ys}
        well=lambda y:unary_union([r.strip(0 if not r.kind else r.flat(),min(r.L,next((t for t in np.arange(0,r.L,.25) if r.y(t)<y-H-.5),r.L))) for r in rp if r.ya>=y-.05 and r.yb<y-.3 and r.ya<y+.3] or [Polygon()])
        for y in ys:
            wl=well(y)
            done=Polygon()
            for fs in (0,1,2,3,4):
                g=unary_union([r['p'] for r in R if r['y']==y and r['fs']==fs] or [Polygon()])
                if g.is_empty: continue
                for p in polys(g.difference(done).difference(wl)): fl.append([ringof(p.exterior.coords),[ringof(i.coords) for i in p.interiors],r2(y),fs])
                done=done.union(g)
            # ceilings, tallest first
            done=Polygon();reg=[]
            for r in sorted([r for r in R if r['y']==y],key=lambda r:-r['h']):
                g=r['p'].buffer(.02,join_style=2).difference(done);done=done.union(g);reg.append((r,g))
            for r,g in reg:
                if r['h']>30: continue
                c=y+r['h'];cut=[q.strip(max(0,min((t for t in np.arange(0,q.L,.25) if q.y(t)<c+.4),default=q.L)),min(q.L,next((t for t in np.arange(0,q.L,.25) if q.y(t)+H<c),q.L))) for q in rp if q.ya>c-.2 and q.yb<c-1]
                inner=[o['p'] for o in R if y<o['y']<c-.5]
                for p in polys(g.difference(unary_union(cut+inner) if cut or inner else Polygon())):
                    if p.area>.3: ce.append([ringof(p.exterior.coords),[ringof(i.coords) for i in p.interiors],r2(c),r['cs']])
                # boundary
                for l in lines(g.boundary):
                    seg=[]
                    for a,b in zip(l[:-1],l[1:]):   # split where another room meets this wall
                        e0=LineString([a,b]);ts={0,e0.length}
                        for o in R:
                            if o is r or not o['p'].intersects(e0.buffer(.1)): continue
                            for bf in(0,.02):
                                x=e0.intersection(o['p'].buffer(bf,join_style=2).boundary)
                                for k in ([x] if x.geom_type in('Point','LineString') else list(getattr(x,'geoms',[]))):
                                    for c0 in getattr(k,'coords',[]): ts.add(round(e0.project(Point(c0)),3))
                        ts=sorted(ts);seg+=[(e0.interpolate(u).coords[0],e0.interpolate(v).coords[0]) for u,v in zip(ts[:-1],ts[1:]) if v-u>.03]
                    for a,b in seg:
                        e=LineString([a,b])
                        if e.length<.03: continue
                        cr=[q for q in rp if q.poly.buffer(.05).intersects(e) and q.ya>y-.4 and q.yb<c]
                        parts=[(e,None)]
                        for q in cr:
                            nx=[]
                            for f,w in parts:
                                if w is not None: nx.append((f,w));continue
                                i=f.intersection(q.strip(-.3,q.L+.3))
                                nx+=[(LineString(k),q) for k in lines(i) if LineString(k).length>.05];nx+=[(LineString(k),None) for k in lines(f.difference(q.strip(-.3,q.L+.3))) if LineString(k).length>.03]
                            parts=nx
                        pz=[k for yy,k in s.por if abs(yy-y)<.1 and k.intersects(e)]
                        for k in pz:
                            nx=[]
                            for f,q in parts:
                                nx+=[(LineString(v),'por') for v in lines(f.intersection(k)) if LineString(v).length>.05]+[(LineString(v),q) for v in lines(f.difference(k)) if LineString(v).length>.03]
                            parts=nx
                        for f,q in parts:
                            if q=='por':
                                if c>y+4.8: W(f.coords[0],f.coords[-1],y+4.75,c,r['ws'],0)
                                continue
                            A,B=f.coords[0],f.coords[-1];m=f.interpolate(.5,True);dx=(B[1]-A[1])/f.length*.12;dz=-(B[0]-A[0])/f.length*.12
                            out=next((Point(m.x+k*dx,m.y+k*dz) for k in(1,-1) if not g.contains(Point(m.x+k*dx,m.y+k*dz))),None)
                            if out is None: continue
                            ln=next((o for o,h in reg if h.contains(out)),None)
                            if ln is not None:
                                if ln['h']<r['h']-.05 and ln is not r: W(A,B,y+ln['h'],c,r['ws'],0)
                                continue
                            hi=[o for o in R if o['y']>y+.3 and o['y']<c-.5 and o['p'].buffer(.05).contains(out)]   # a gallery looks into this hall
                            lo=[o for o in R if o['y']<y-.3 and o['y']+o['h']>y+.5 and o['p'].buffer(.05).contains(out)] # this floor is the gallery
                            if q is not None:
                                ry=q.at((m.x,m.y))
                                if ry>y+.9 and not hi: W(A,B,y,min(c,ry-.5),r['ws'],1)
                                if ry+H<c-.05 and not lo: W(A,B,ry+H,c,r['ws'],0)
                                continue
                            if lo and any(abs(o['y']+1.1-y)<.02 for o in lo):   # open platform edge
                                t=max(o['y']+o['h'] for o in lo)
                                if t<c-.05: W(A,B,t,c,r['ws'],0)
                                continue
                            if lo: W(A,B,y-.5,y+.02,1,0);W(A,B,y,y+1.12,2,1);continue
                            if hi:
                                o=min(hi,key=lambda o:o['y']);W(A,B,y,o['y'],r['ws'],1)
                                if o['y']+o['h']<c-.05: W(A,B,o['y']+o['h'],c,r['ws'],0)
                                continue
                            W(A,B,y,c,r['ws'],1)
        up=lambda p,y:any(r['y']>=y-.05 and r['y']<y+.3 and r['p'].buffer(.1).contains(p) for r in R)
        for q in rp:
            H=getattr(q,'H',3.4);st=getattr(q,'street',False);n=max(4,int(q.L/1.5));dt=q.L/n
            if st:
                e=next((t for t in np.arange(0,q.L,.25) if q.y(t)+H<th(*q.P(t))-.35),q.L);hs=[th(*q.P(t)) for t in(0,e)];s.holes.append([ringof(q.strip(0,e,.12).exterior.coords),r2(min(hs)-2),r2(max(hs)+2)]);q.hole=e
            for k in range(n):
                t0,t1=k*dt,(k+1)*dt;tm=(t0+t1)/2;y0,y1=q.y(t0),q.y(t1);ym=(y0+y1)/2;c=Point(q.P(tm))
                U=up(c,q.ya) and q.ya-ym<H+.5;S=st and tm<q.hole
                Lr=[r for r in R if r['y']<=q.yb+.05 and r['y']>=q.yb-.4 and r['p'].buffer(.1).contains(c)];lc=max([r['y']+r['h'] for r in Lr],default=None)
                top0,top1=y0+H,y1+H
                if S: tp=[th(*q.P(t0)),th(*q.P(t1))]
                for o in(-1,1):
                    A,B=q.P(t0,o*q.w/2),q.P(t1,o*q.w/2)
                    if S:
                        W(A,B,y0,th(*A)-.02,0,1,y1,th(*B)-.02);W(A,B,th(*A)-.1,th(*A)+1.1,2,2,th(*B)-.1,th(*B)+1.1);continue
                    if U:
                        W(A,B,y0,q.ya,1 if lc and ym<lc-1 else 0,1,y1,q.ya) if not(lc and ym<lc-1) else (W(A,B,max(y0-.5,q.yb),y0+1.05,2,1,max(y1-.5,q.yb),y1+1.05),lc<q.ya-.1 and W(A,B,lc,q.ya,0,0,lc,q.ya))
                        W(A,B,q.ya,q.ya+1.1,2,1);continue
                    if lc is not None and ym<lc-.3:
                        W(A,B,max(y0-.55,q.yb),y0+1.05,2,1,max(y1-.55,q.yb),y1+1.05)
                        if max(y0,y1)+H>lc: W(A,B,lc,max(lc,y0+H),0,0,lc,max(lc,y1+H))
                        continue
                    W(A,B,y0,top0,0,1,y1,top1)
                if not U and not S and not(lc is not None and ym+H<lc+.01):
                    ce.append([[[r2(v) for v in(*q.P(t0,-q.w/2),y0+H)],[r2(v) for v in(*q.P(t1,-q.w/2),y1+H)],[r2(v) for v in(*q.P(t1,q.w/2),y1+H)],[r2(v) for v in(*q.P(t0,q.w/2),y0+H)]],None,0,3])
            # guard rail across the deep end of an open well, and a wall that closes the gap above
            if st:
                A,B=q.P(q.hole,-q.w/2),q.P(q.hole,q.w/2);g=th(*q.P(q.hole));W(A,B,q.y(q.hole)+H,g,0,0);W(A,B,g-.05,g+1.1,2,2)
            else:
                e=next((t for t in np.arange(0,q.L,.25) if q.y(t)<q.ya-H-.5),None)
                if e and up(Point(q.P(e)),q.ya): A,B=q.P(e,-q.w/2),q.P(e,q.w/2);W(A,B,q.y(e)+H,q.ya,0,0);W(A,B,q.ya,q.ya+1.1,2,1)
            # no walking under the low end of an escalator that stands in the open
            for t in np.arange(q.L,0,-.25):
                if q.y(t)-q.yb>2.3:
                    if any(r['p'].contains(Point(q.P(t))) for r in R if abs(r['y']-q.yb)<.4): A,B=q.P(t,-q.w/2),q.P(t,q.w/2);W(A,B,q.yb,q.y(t)-.4,1,1)
                    break
        s.b=[r2(v) for v in unary_union([r['p'] for r in R]+[q.poly for q in rp]).bounds]
        return dict(n=s.n,col=s.col,b=[s.b[0],s.b[2],s.b[1],s.b[3]],fl=fl,ce=ce,wa=wa,ra=[[r2(q.a[0]),r2(q.a[1]),r2(q.ya),r2(q.b[0]),r2(q.b[1]),r2(q.yb),q.w,q.kind,q.n,1 if getattr(q,'street',0) else 0] for q in rp],pi=s.pi,pl=s.pl,ent=s.ent,fit=s.fit,near=s.near)
rect=lambda x0,x1,z0,z1:Polygon([(x0,z0),(x1,z0),(x1,z1),(x0,z1)])
def platform(S,ax,l0,l1,e0,e1,y,h,name,psd=0,deep=None,skip=(),step=8.4,col=4.6,ws=0,num=(),off=0):
    """island platform along axis ax (0: x, 1: z) from l0 to l1 between edges e0 and e1, with a track bed on both sides"""
    q=(lambda a,b,c,e:rect(a,b,c,e)) if ax==0 else (lambda a,b,c,e:rect(c,e,a,b))
    f=lambda l,e:(l,e) if ax==0 else (e,l);T=4.15;E=7.5
    S.room(y,h,q(l0,l1,e0,e1),fs=1,ws=ws,cs=1)
    for b in(q(l0-E,l1+E,e0-T,e0),q(l0-E,l1+E,e1,e1+T),q(l0-E,l0,e0,e1),q(l1,l1+E,e0,e1)): S.room(y-1.1,h+1.1,b,fs=2,ws=ws,cs=1)
    for l in(l0-E,l1+E):
        for t in(e0-1.62,e1+1.62): S.por.append((y-1.1,q(l-.4,l+.4,t-2.45,t+2.45)))
    c=(e0+e1)/2
    for l,s in((l0,-1),(l1,1)): S.extra.append(('ramp',f(l,c+off),f(l+s*4.6,c+off),y,y-1.1))
    l=l0+6
    while l<l1-5:
        if not any(a<l<b for a,b in skip):
            for o in(-col,col): p=f(l,c+o);S.pi.append([r2(p[0]),r2(p[1]),r2(y),r2(y+h),1.7 if ax==0 else .8,.8 if ax==0 else 1.7])
        l+=step
    S.pl.append(dict(ax=ax,a=[l0,l1],e=[r2(e0),r2(e1)],y=r2(y),h=h,n=name,psd=psd,num=list(num)))
    k=[f(l0+5,e0+1.7),f(l1-5,e0+1.7),f(l1-5,e1-1.7),f(l0+5,e1-1.7)];o=S.walk(*[(p[0],p[1],y) for p in k]);S.edges.append([o,o+3])
ALL=[]
# ---------------------------------------------------------------- Flagstaff
S=St('Flagstaff','#c9682f');C=11.2
S.room(C,3.6,rect(-886,-866,-917,-893));S.corr(C,3.6,7,[(-876,-896),(-876.5,-872.4)])
platform(S,0,-960,-794,-916.2,-899,-1.1,4.6,'Flagstaff',num=(2,1));platform(S,0,-960,-794,-914.6,-897.6,-10.1,4.6,'Flagstaff',num=(4,3))
S.ramp((-885,-907.6),C,(-908,-907.6),-1.1,4.6);S.ramp((-867,-907.6),C,(-844,-907.6),-1.1,4.6);S.ramp((-924,-906.8),-1.1,(-941,-906.8),-10.1,3.2);S.ramp((-829,-906.8),-1.1,(-812,-906.8),-10.1,3.2)
S.street((-861,-874.6),(-874,-874.6),C,3.6,1,name='Flagstaff Station');S.street((-870,-932),(-870,-917),C,3.6,1,name='Flagstaff Station')
PI=math.pi;E_,W_,N_,S_=PI/2,-PI/2,PI,0   # which way a unit faces
# fit-out
S.shop(C,-886,-898.4,E_,7.6,5,'cafe','Flagstaff Coffee','#5a3a26','#ffe9b8');S.shop(C,-866,-898.4,W_,7.6,5,'news','Newsagent','#1f5fa0',**{'in':1});S.shop(C,-879.6,-917,S_,7,3.6,'ticket','Tickets & information','#0b3d6e')
S.put('gates',-876,C,-884,0,5,-3.5,3.5);S.put('gates',-870,C,-912.4,0,3,-3.2,4);S.put('fence',-873.2,C,-912.4,E_,0,0,4.6,0)
for q in(-878.3,-879.5): S.put('mach',-879.45,C,q,E_,'myki')
S.put('mach',-866.05,C,-914.4,W_,'myki');S.put('mach',-879.45,C,-889,E_,'vend1');S.put('mach',-879.45,C,-890.2,E_,'vend2')
S.lift(-871.6,-903,S_,(C,3.6),(-1.1,4.6),(-10.1,4.6));S.put('board',-876,C+2.35,-894,0,0,0,0,3.4,1,.25)
S.put('sign',-876,C,-888.4,0,'Platforms 1 to 4',0,2.55,0,3.6,'#14202a','#ffffff',dict(drop=.55));S.put('sign',-870,C,-908.8,0,'Way out: William Street',0,2.7,0,3.6,'#14202a','#ffd84a',dict(drop=.4))
S.put('frame',-872.55,C,-880,W_,'map',0,.9,1.5,1.5);S.put('frame',-872.55,C,-889,W_,'ad1',0,.8,1.6,1.7);S.put('bin',-873.2,C,-894);S.put('help',-879,C,-893.4,E_,0,0)
for y in(-1.1,-10.1): S.put('mach',-901,y,-907.4,0,'vend1');S.put('help',-852,y,-907.4,0,0,0);S.put('board',-893,y+2.5,-907.4,E_,0,0,0,1.7,1,.6);S.put('board',-858,y+2.5,-907.4,E_,0,0,0,1.7,1,.6)
for i,(a,b,r) in enumerate(((-931,-901.4,.2),(-899,-913.6,3),(-866,-901.8,-.3),(-851.5,-913.2,2.8),(-846,-901.5,.1),(-890,-901.4,.4))): S.put('man',a,-1.1 if i<4 else -10.1,b,0,0,0,r,i)
S.walk((-874,-874.6,C),(-876,-880,C),(-876,-893,C),(-876,-907,C),(-885,-907.6,C),(-908,-907.6,-1.1),(-912,-901.2,-1.1));S.walk((-870,-917,C),(-870,-910,C),(-873.5,-908.2,C),(-867,-907.6,C),(-844,-907.6,-1.1),(-838,-914,-1.1));ALL.append(S)
# ---------------------------------------------------------------- Melbourne Central
S=St('Melbourne Central','#1f6f8f');C=-1.0
S.room(C,3.4,rect(-320,-284,-913,-890.6));S.room(C,3.4,rect(-284,-262,-898,-890.6));S.room(C,3.4,rect(-262,-190,-915,-890.6))
platform(S,0,-354,-184,-912.2,-899.2,-7.1,4.6,'Melbourne Central',num=(2,1),col=3.3);platform(S,0,-354,-184,-911,-898,-16.1,4.6,'Melbourne Central',num=(4,3),col=3.3)
S.ramp((-301,-905.7),C,(-288.6,-905.7),-7.1,4.4);S.ramp((-246,-905.7),C,(-233.6,-905.7),-7.1,4.4);S.ramp((-274,-904.8),-7.1,(-257,-904.8),-16.1,3.2);S.ramp((-222,-904.8),-7.1,(-205,-904.8),-16.1,3.2)
S.street((-313.5,-889.2),(-302,-889.2),C,2.6,0,name='Melbourne Central Station');S.street((-212,-889.2),(-230,-889.2),C,2.8,0,name='Melbourne Central Station')
S.room(C,3.4,rect(-303,-298,-893,-888));S.room(C,3.4,rect(-235,-229,-893,-888))
# fit-out: one barrier line along the concourse, shops and the food court on the street side of it
S.room(C,3.4,rect(-283,-255,-890.7,-876.4))
for x,t,n,bg,fg in((-279.5,'food','KFC','#b8242c','#ffffff'),(-272.6,'food','Foodao','#2b2d33','#f2b632'),(-265.6,'sushi','Ikura Sushi','#26343f','#ffffff'),(-258.6,'cafe','Jamba','#e87a2a','#ffffff')): S.shop(C,x,-876.4,N_,6.6,4,t,n,bg,fg)
S.shop(C,-283,-882.4,E_,6.4,4,'bakery','Coppepan Bakery','#c9a266','#3a2418');S.shop(C,-255,-882.4,W_,6.4,4,'food','The Eatery','#3f7a5e','#ffffff')
for i,(a,b) in enumerate(((-278,-887),(-274.4,-884.4),(-270.8,-887),(-267.2,-884.4),(-263.6,-887),(-260,-884.4),(-278,-882.6),(-263.6,-882.2))): S.put('table',a,C,b,0,0,0,i)
S.shop(C,-293.9,-890.6,N_,5.6,4,'goods','Mister Minit','#d8412f');S.shop(C,-287.6,-890.6,N_,5.6,4,'chem','Beauty Genesis','#e58aa8')
S.shop(C,-248.6,-890.6,N_,7.6,5,'food',"McDonald's",'#a3231f','#ffd84a');S.shop(C,-206,-890.6,N_,6.6,5,'news','Newsagent','#1f5fa0',**{'in':1});S.shop(C,-197.2,-890.6,N_,8.6,7,'goods','Convenience Store','#2f7a4a',**{'in':1})
S.shop(C,-310,-913,S_,8,3.6,'ticket','Tickets & information','#0b3d6e')
S.put('gates',-300.5,C,-895.6,0,7,-19.5,16.5);S.put('fence',-284,C,-895.6,0,0,0,22,0);S.put('gates',-250,C,-895.6,0,5,-12,8);S.put('gates',-232,C,-895.6,0,7,-10,8);S.put('fence',-224,C,-895.6,0,0,0,34,0)
for x in(-317.4,-316.2,-238.6,-237.4): S.put('mach',x,C,-890.65,N_,'myki')
S.put('frame',-242,C,-890.62,N_,'wc',0,0,2.5,2.6);S.lift(-194.5,-904,W_,(C,3.4),(-7.1,4.6),(-16.1,4.6))
for x in(-300.5,-272,-232): S.put('board',x,C+2.3,-899.5 if x!=-272 else -893.2,0,0,0,0,3.4,.95,.15)
for x,n in((-290,'Lonsdale Street  -  Food court'),(-243,'Swanston Street  -  State Library')): S.put('sign',x,C,-893,E_,n,0,2.6,0,3.8,'#14202a','#ffd84a',dict(drop=.4))
for i,x in enumerate((-318,-296,-221,-203)): S.put('frame',x if i!=1 else -298,C,-912.95 if i>1 or i==0 else -912.95,S_,'ad%d'%i,0,.8,1.6,1.7)
S.put('mach',-256,C,-914.95,S_,'vend1');S.put('mach',-254.8,C,-914.95,S_,'vend2');S.put('bench',-268,C,-897.3,0,0,0);S.put('bin',-262.5,C,-897.3);S.put('bin',-284.7,C,-891.2)
for i,(a,b,r) in enumerate(((-292,-894.3,2),(-249,-892.6,3.1),(-247,-892.7,3),(-271,-880.9,.2),(-259,-880.8,.1),(-308,-909.6,3.1))): S.put('man',a,C,b,0,0,0,r,i)
for y in(-7.1,-16.1): S.put('mach',-280,y,-905.4,0,'vend2');S.put('help',-262,y,-905,0,0,0);S.put('board',-292 if y>-9 else -330,y+2.5,-905.2 if y<-9 else -901.6,E_,0,0,0,1.7,1,.6)
for i,(a,b,r) in enumerate(((-320,-901.4,.2),(-270,-909.6,3),(-242,-901.6,-.3),(-310,-908.6,2.8),(-250,-900.2,.1))): S.put('man',a,-7.1 if i<3 else -16.1,b,0,0,0,r,i+3)
S.walk((-300.5,-890,C),(-300.5,-898,C),(-303,-901,C),(-303,-905.7,C),(-288.6,-905.7,-7.1),(-284,-901.4,-7.1));S.walk((-300.5,-893,C),(-280,-893,C),(-250,-893,C),(-232,-893,C));S.walk((-270.8,-893,C),(-269,-884,C));S.walk((-232,-890,C),(-232,-899,C),(-248.5,-900,C),(-248.5,-905.7,C),(-233.6,-905.7,-7.1),(-229,-910,-7.1))
MC=S;ALL.append(S)
# ---------------------------------------------------------------- State Library, joined to Melbourne Central
S=St('State Library','#5b3f8f');P0=-25.6;MZ=-16.8
MC.corr(C,3.4,8,[(-213,-912),(-209,-925)]);DO=rect(-214.5,-203,-926.5,-923.5);MC.por.append((C,DO));S.por.append((C,DO));S.room(C,3.6,Polygon([(-215,-924.9),(-202,-924.9),(-201,-934.6),(-202,-966),(-214,-966)]))
S.street((-173,-929.4),(-201.6,-929.4),C,7.4,1,5,name='State Library Station')
S.ramp((-208.5,-965.5),C,(-189.5,-1001),MZ,7.6,1,5)
S.corr(MZ,4,9,[(-189.8,-1000.4),(-186,-1008),(-174,-1030),(-150,-1030)]);S.room(MZ,4,rect(-150.4,-138,-1048,-1012))
platform(S,1,-1158,-930,-152.8,-135.6,P0,8.2,'State Library',psd=1,num=(1,2),step=9,col=4.8,ws=1,skip=((-1062,-998),(-1150,-1110)))
S.ramp((-144.2,-1040),MZ,(-144.2,-1055.5),P0,4.6,1,3);S.ramp((-144.2,-1020),MZ,(-144.2,-1004.5),P0,4.6,1,3)
Q=-12.0;S.room(Q,4,Polygon([(-151,-1160),(-118,-1160),(-118,-1146),(-138,-1146),(-138,-1141),(-151,-1141)]));S.corr(Q,4,7,[(-121,-1155.3),(-100.9,-1160)]);S.ramp((-144.3,-1142),Q,(-144.3,-1116.5),P0,6,1,4)
LQ=1.2;S.room(LQ,3.6,rect(-74.5,-63,-1164,-1144));S.ramp((-74,-1160),LQ,(-101,-1160),Q,5.6,1,4);S.street((-110,-1148.2),(-74.4,-1148.2),LQ,5.6,1,4,name='State Library Station')
# fit-out
S.shop(C,-214,-955.5,E_,7.6,4.6,'cafe','Library Espresso','#5a3a26','#ffe9b8');S.shop(LQ,-63,-1148.8,W_,6.6,4,'cafe','Franklin Street Coffee','#5a3a26','#ffe9b8')
S.put('gates',-207.8,C,-944,0,9,-6.4,6.4);S.put('gates',-69.2,LQ,-1153.8,0,6,-5.2,6.2)
for q in(-938.6,-937.4): S.put('mach',-201.55,C,q,W_,'myki')
for x in(-72.6,-71.4): S.put('mach',x,LQ,-1144.05,N_,'myki')
S.put('mach',-213.95,C,-947.4,E_,'vend1');S.put('mach',-213.95,C,-948.6,E_,'vend2');S.put('board',-208,C+2.4,-948.5,0,0,0,0,3.4,1,.2);S.put('board',-69,LQ+2.4,-1157,0,0,0,0,3.4,1,.2)
S.lift(-148.2,-1156.6,E_,(Q,4),(P0,8.2));S.lift(-140.2,-1030,W_,(MZ,4),(P0,8.2))
S.put('sign',-208,C,-928.6,0,'Melbourne Central  -  City Loop',0,2.75,0,4.2,'#14202a','#ffd84a',dict(drop=.35));S.put('sign',-150.6,MZ,-1030,E_,'Platforms 1 and 2',0,2.7,0,3.4,'#14202a','#ffffff',dict(drop=.85))
S.put('frame',-151,Q,-1150,E_,'map',0,.9,1.6,1.6) if 0 else None;S.put('frame',-144,Q,-1159.95,S_,'ad1',0,.8,2.4,2.4);S.put('frame',-130,Q,-1159.95,S_,'ad3',0,.8,2.4,2.4);S.put('frame',-128,Q,-1146.05,N_,'map',0,.8,2,2)
for z in(-1090,-985): S.put('mach',-144.2,P0,z,0,'vend2');S.put('help',-144.2,P0,z+4,0,0,0);S.put('bench',-144.2,P0,z-5,E_,0,0);S.put('board',-144.2,P0+2.7,z-9,0,0,0,0,3.4,1.1,.5)
for i,(a,b,r) in enumerate(((-150,-1076,-1.5),(-138,-1070,1.4),(-149.6,-980,-1.6),(-138.4,-972,1.5),(-139,-1100,1.3))): S.put('man',a,P0,b,0,0,0,r,i+1)
S.walk((-201.6,-929.4,C),(-208,-931,C),(-208.5,-965.5,C),(-189.5,-1001,MZ),(-174,-1030,MZ),(-144.2,-1030,MZ),(-144.2,-1040,MZ),(-144.2,-1055.5,P0),(-144.2,-1062,P0),(-138,-1066,P0));S.walk((-208,-931,C),(-211,-918,C),(-220,-903,C));S.walk((-144.2,-1030,MZ),(-144.2,-1020,MZ),(-144.2,-1004.5,P0),(-150,-998,P0))
S.walk((-74.4,-1148.2,LQ),(-69,-1150,LQ),(-69,-1159,LQ),(-74,-1160,LQ),(-101,-1160,Q),(-118,-1155,Q),(-144.3,-1150,Q),(-144.3,-1142,Q),(-144.3,-1116.5,P0),(-150,-1108,P0));ALL.append(S)
# ---------------------------------------------------------------- Parliament
S=St('Parliament','#3f7a4f');C=17.6;C2=17.2
S.corr(C,3.6,9,[(558,-637),(558,-606)]);S.corr(C,3.4,4.4,[(558,-629),(570,-629)])
platform(S,1,-565,-406,546.4,570.4,-2.1,4.6,'Parliament',num=(1,2),col=5.4,off=8.6);platform(S,1,-565,-406,544.8,569,-12.1,4.6,'Parliament',num=(3,4),col=5.4,off=8.6)
S.ramp((558,-608),C,(558,-571),-2.1,4.8);S.room(-2.1,4.6,rect(554,562,-572.6,-564.9),fs=1,cs=1)
S.ramp((557.6,-552),-2.1,(557.6,-535),-12.1,3.4);S.ramp((557.6,-428),-2.1,(557.6,-445),-12.1,3.4)
S.room(-2.1,4.6,rect(554,562,-406.1,-398.4),fs=1,cs=1);S.ramp((558,-358),C2,(558,-399),-2.1,4.8);S.corr(C2,3.6,8,[(558,-359.6),(558,-331)])
S.corr(C2,3.4,4.4,[(558,-335),(573,-335)]);S.corr(C2,3.4,4.4,[(555,-341),(550.8,-346),(550.8,-388),(539,-399),(539,-406)]);S.corr(C2,3.4,4.4,[(556,-333),(543.5,-291),(533,-288)])
S.street((556.8,-646),(556.8,-636.9),C,4.4,0,name='Parliament Station');S.street((580.6,-629),(569.8,-629),C,3.4,0,name='Parliament Station');S.street((583.6,-335),(572.8,-335),C2,3.4,0,name='Parliament Station');S.street((539,-416.4),(539,-405.8),C2,3.2,0,name='Parliament Station');S.street((533.6,-277.6),(533.6,-287),C2,3,0,name='Parliament Station')
# fit-out
S.shop(C,553.5,-624.5,E_,7,4.4,'cafe','Parliament Coffee','#5a3a26','#ffe9b8');S.shop(C,562.5,-621.6,W_,6.4,4,'ticket','Tickets & information','#0b3d6e');S.shop(C2,562,-340.4,W_,4.6,3.8,'news','Newsagent','#1f5fa0')
S.put('gates',558,C,-616,0,7,-4.5,4.5);S.put('gates',558,C2,-348,0,5,-4,4)
for q in(-634.6,-633.4): S.put('mach',553.55,C,q,E_,'myki')
S.put('mach',554.05,C2,-339.2,E_,'myki');S.put('mach',554.05,C,-612.5,E_,'vend1') if 0 else S.put('mach',553.55,C,-612.4,E_,'vend1')
S.lift(557.6,-487,S_,(-2.1,4.6),(-12.1,4.6));S.put('board',558,C+2.4,-612.6,0,0,0,0,3.4,1,.2);S.put('board',558,C2+2.4,-351.5,0,0,0,0,3.4,1,.2)
S.put('sign',558,C,-630.6,0,'Way out: Spring Street',0,2.7,0,3.6,'#14202a','#ffd84a',dict(drop=.4));S.put('frame',562.45,C,-611.6,W_,'map',0,.8,1.8,1.8);S.put('frame',562.45,C,-634.6,W_,'ad3',0,.8,1.6,1.8)
for y in(-2.1,-12.1): S.put('mach',557.6,y,-500,0,'vend1');S.put('help',557.6,y,-470,0,0,0);S.put('bench',557.6,y,-463,E_,0,0);S.put('bench',557.6,y,-507,E_,0,0);S.put('board',557.6,y+2.5,-515,0,0,0,0,3.4,1,.6);S.put('board',557.6,y+2.5,-456,0,0,0,0,3.4,1,.6)
for i,(a,b,r) in enumerate(((548.6,-512,-1.5),(568.2,-498,1.5),(549,-470,-1.4),(567.6,-452,1.6),(547.2,-520,-1.5),(566.8,-480,1.5))): S.put('man',a,-2.1 if i<4 else -12.1,b,0,0,0,r,i+2)
S.walk((556.8,-636.9,C),(558,-629,C),(558,-620,C),(558,-608,C),(558,-571,-2.1),(558,-564,-2.1),(566,-558,-2.1));S.walk((569.8,-629,C),(558,-629,C));S.walk((558,-406,-2.1),(558,-399,-2.1),(558,-358,C2),(558,-335,C2),(572.8,-335,C2));S.walk((558,-335,C2),(550.8,-346,C2),(550.8,-388,C2),(539,-399,C2),(539,-405.8,C2));S.walk((558,-335,C2),(543.5,-291,C2),(534,-288,C2));ALL.append(S)
# ---------------------------------------------------------------- Town Hall, with Campbell Arcade and the Degraves Street subway
S=St('Town Hall','#b8862b');A=-6.2;B=-14.0;D3=-21.4;P0=-27.0;V=-9.6
platform(S,1,-207,2,-153.8,-136.6,P0,4.9,'Town Hall',psd=1,num=(1,2),step=9,col=4.8,ws=1,skip=((-206,-140),(-70,-30),(-14,8)))
S.room(P0,9,rect(-153.8,-136.6,-138,-73),fs=1,ws=1,cs=1)
for q in((-157.95,-153.8),(-136.6,-132.45)): S.room(P0-1.1,10.1,rect(q[0],q[1],-138,-73),fs=2,ws=1,cs=1)
S.room(D3,4,rect(-150.4,-140,-191,-157));S.corr(D3,4,9,[(-141,-175),(-123,-175)]);S.room(D3,4,rect(-124.4,-110.4,-181,-146.2))
S.ramp((-145.2,-190),D3,(-145.2,-201.5),P0,5,1,3);S.ramp((-145.2,-158),D3,(-145.2,-146.5),P0,5,1,3)
S.room(B,11.4,rect(-129,-106,-145,-97),ws=1);S.room(A,3.6,rect(-128,-107,-181,-129.4))
S.street((-117.4,-169.6),(-117.4,-154.4),A,7.2,1,5,name='Town Hall Station')
for x in(-123.6,-111.4): S.ramp((x,-129.6),A,(x,-111),B,3,1,2)
S.ramp((-117.4,-128),B,(-117.4,-146.6),D3,7,1,4)
for z in(-138,-122.5,-107): S.pi+=[[-126.6,z,B,B+11.4,1.1,1.1],[-108.4,z,B,B+11.4,1.1,1.1]]
S.room(A-1.8,3.6,unary_union([rect(-179,-170.6,-41,-10),rect(-192,-170.6,-31,-19)]));S.street((-191.7,-36.2),(-178.8,-36.2),A-1.8,5.6,1,4,name='Town Hall Station')
S.ramp((-178.8,-15),A-1.8,(-192.4,-15),B,4.6,1,3);S.room(B,3.8,rect(-203,-191.6,-52,-11));S.ramp((-192,-46),B,(-172.4,-46),D3,5.6,1,4)
S.room(D3,4,rect(-172.8,-141.4,-50.6,-41.2));S.room(D3,4,rect(-151,-141.4,-55.4,-41));S.ramp((-147.6,-55),D3,(-147.6,-67),P0,4.6,1,3)
S.corr(B,3.2,5,[(-203,-43),(-207,-43),(-207,8),(-212,16.5),(-214.4,17.4)]);
S.slope=Ramp((-257.6,20.4),V,(-213.8,17.3),B,4.6,2);S.ramps.append(S.slope)
S.room(V,2.8,unary_union([rect(-281,-257,18,22.8),rect(-294.6,-266,13.6,18.1),rect(-281,-277,-24,143)]))
S.street((-302.4,15.2),(-294.4,15.2),V,2.6,0,name='Degraves Subway');S.street((-259.4,15.4),(-266.4,15.4),V,2.4,0,name='Degraves Subway');S.street((-280.2,-32.6),(-280.2,-23.8),V,2.4,0,name='Degraves Subway')
railY=lambda x:float(np.interp(x,[-450,-400,-360,-300,-240,-160],[-5.0,-5.35,-5.7,-6.05,-6.4,-6.4]));platY=lambda x:railY(x)+1.08
STH=lambda x:float(np.interp(x,[-440,-402,-381.6,-370.8,-352,-328.3,-289.9,-269,-242.9],[121,127,130.4,135.3,138.6,142.1,147.7,149.8,152]))
for q in(72.9,88.9,108.1,124.0,142.0): r=S.ramp((-290.4,q),platY(-290.4),(-280.9,q),V,2.2,0);r.plat=True;S.near.append([-290,q])
r=S.ramp((-267.4,55.6),platY(-267.4),(-277.1,55.6),V,2.2,0);r.plat=True;S.near.append([-267,56])
# south hall under Federation Square
F1=-10.4
r=S.street((-122.2,51.4),(-122.2,68.6),F1,4.8,1,3,name='Town Hall Station');S.room(F1,3.4,rect(-131.2,-119.4,67.6,76))
S.ramp((-128.6,69),F1,(-128.6,47.6),D3,4.6,1,3);S.room(D3,4,rect(-150.2,-125.8,38,49));S.room(D3,4,rect(-150.2,-140.4,10,49));S.ramp((-145.2,12),D3,(-145.2,-.1),P0,5,1,3)
S.put('gates',-140.8,D3,43.5,E_,7,-5.4,5.4);S.shop(D3,-133,38,S_,8,4.4,'cafe','Riverside Coffee','#5a3a26','#ffe9b8') if 0 else S.shop(D3,-133,49,N_,6,3.8,'cafe','Riverside Coffee','#5a3a26','#ffe9b8') if 0 else None
S.shop(D3,-134.6,38,S_,8,4.4,'cafe','Riverside Coffee','#5a3a26','#ffe9b8')
for x in(-139.2,-138): S.put('mach',x,D3,48.95,N_,'myki')
S.lift(-148.2,24,E_,(D3,4),);S.put('board',-145.4,D3+2.6,36,0,0,0,0,3.4,1.1,.3);S.put('sign',-131.6,D3,43.5,E_,'Federation Square  -  Way out',0,2.8,0,3.8,'#14202a','#ffd84a',dict(drop=.7));S.put('frame',-140.45,D3,28,W_,'ad1',0,.8,2.6,2.6);S.put('frame',-140.45,D3,20,W_,'map',0,.8,2.2,2.2);S.put('frame',-125,F1,75.95,N_,'ad3',0,.7,3,2.2)
# fit-out: Swanston Street hall, City Square hall, arcade under Flinders Street
S.shop(A,-128,-169.6,E_,9.6,8,'goods','IGA Express','#b8242c',**{'in':1});S.shop(A,-128,-159,E_,8,6.5,'chem','Dose+ Chemist','#2f7a8a',**{'in':1});S.shop(A,-107,-158,W_,7.6,5,'cafe','Town Hall Coffee','#5a3a26','#ffe9b8');S.shop(A,-107,-168,W_,7,4,'ticket','Tickets & information','#0b3d6e')
S.put('gates',-117.5,A,-145.5,0,8,-10.5,10.5)
for q in(-151.6,-150.4): S.put('mach',-127.95,A,q,E_,'myki')
S.put('board',-117.5,A+2.4,-141,0,0,0,0,5.1,1,.2);S.put('mach',-107.05,A,-150.6,W_,'vend1');S.put('mach',-107.05,A,-149.4,W_,'vend2');S.put('bench',-125.6,B,-114,E_,0,0);S.put('bench',-109.4,B,-114,E_,0,0);S.put('board',-117.4,B+3,-108.5,0,0,0,0,5.1,1.4,7)
S.lift(-148.2,-175,E_,(D3,4),(P0,4.9));S.lift(-143.6,-45.8,W_,(D3,4),(P0,4.9))
S.shop(A-1.8,-170.6,-36.6,W_,7,5,'cafe','Starbucks','#1f5a44');S.shop(A-1.8,-170.6,-29.2,W_,7,5.6,'food',"McDonald's",'#a3231f','#ffd84a');S.shop(A-1.8,-170.6,-22.2,W_,6,5,'food','KFC','#b8242c');S.shop(A-1.8,-174.8,-10,N_,6.6,4,'news','Newsagent','#1f5fa0')
S.put('gates',-174.8,A-1.8,-18.4,0,7,-4.2,4.2)
for q in(-29,-27.8,-26.6): S.put('mach',-191.95,A-1.8,q,E_,'myki')
S.put('mach',-191.95,A-1.8,-22.6,E_,'vend1');S.put('mach',-191.95,A-1.8,-21.4,E_,'vend2');S.put('frame',-184,A-1.8,-19.05,N_,'map',0,.8,1.8,1.8);S.put('frame',-187,A-1.8,-19.05,N_,'ad2',0,.8,1.6,1.8);S.put('board',-182,A+.6,-25,E_,0,0,0,3.4,.95,.2)
S.put('frame',-202.95,B,-30,E_,'ad0',0,.8,2.4,2.2);S.put('frame',-202.95,B,-24,E_,'map',0,.8,2,2);S.put('bench',-202,B,-19,E_,0,0);S.put('mach',-202.95,B,-15,E_,'vend2')
for x,t,n,bg in((-272.6,'cloth','Zines & Records','#7a4aa0'),(-267,'goods','Shoe Repairs','#6b4a32'),(-261.4,'cafe','Arcade Espresso','#2f5a4c')): S.shop(V,x,22.8,N_,5.2,3.4,t,n,bg,h=2.7)
for i,z in enumerate((35,48,66,82,98,116,133)): S.put('frame',-277.05,V,z,W_,'ad%d'%(i%4),0,.7,1.7,1.7)
for z,n in((72.9,'2 & 3'),(88.9,'4 & 5'),(108.1,'6 & 7'),(124,'8 & 9'),(142,'10')): S.put('sign',-277.04,V,z,W_,'Platform'+('s ' if '&' in n else ' ')+n,0,2.05,0,2.6,'#0b4f9e','#ffffff',dict(one=1))
S.put('sign',-277.04,V,55.6,W_,'Platform 1',0,2.05,0,2.6,'#0b4f9e','#ffffff',dict(one=1));S.put('gates',-279,V,41.6,0,2,-2,2)
for z in(-112,-80,-22,-120): S.put('board',-145.2,P0+2.8,z,0,0,0,0,3.4,1.1,.6)
for z in(-128,-86): S.put('mach',-145.2,P0,z,0,'vend1');S.put('help',-145.2,P0,z+4,0,0,0);S.put('bench',-145.2,P0,z+8,E_,0,0)
for i,(a,b,r) in enumerate(((-151,-120,-1.5),(-139,-112,1.5),(-151.2,-90,-1.4),(-139.2,-60,1.6),(-151,-30,-1.5),(-139,-20,1.4))): S.put('man',a,P0,b,0,0,0,r,i)
for i,(a,z,r,y) in enumerate(((-173.6,-36.4,1.6,A-1.8),(-173.8,-29,1.5,A-1.8),(-110.6,-157.4,1.6,A),(-135,41.6,0,D3),(-112,-140,2,A))): S.put('man',a,y,z,0,0,0,r if i!=3 else 3.1,i+2)
S.walk((-117.4,-154.4,A),(-116.9,-149,A),(-116.9,-142,A),(-123.6,-133,A),(-123.6,-111,B),(-117.4,-106,B),(-117.4,-128,B),(-117.4,-146.6,D3),(-119,-172,D3),(-145.2,-175,D3),(-145.2,-190,D3),(-145.2,-201.5,P0),(-150,-203,P0));S.walk((-145.2,-175,D3),(-145.2,-158,D3),(-145.2,-146.5,P0),(-139,-140,P0))
S.walk((-178.8,-36.2,A-1.8),(-174.8,-30,A-1.8),(-174.8,-14.6,A-1.8),(-178.8,-15,A-1.8),(-192.4,-15,B),(-197,-20,B),(-197,-43,B),(-192,-46,B),(-172.4,-46,D3),(-147.6,-46,D3),(-147.6,-55,D3),(-147.6,-67,P0),(-139,-72,P0));S.walk((-197,-43,B),(-207,-43,B),(-207,8,B),(-213.8,17.3,B),(-257.6,20.4,V),(-279,20.4,V),(-279,-20,V));S.walk((-293.6,15.2,V),(-280.2,15.2,V),(-279,20.4,V));S.walk((-267.2,15.4,V),(-273.4,15.8,V),(-275,20,V),(-279,20.4,V))
S.walk((-279,20.4,V),(-279.6,38,V),(-279.6,45,V),(-279,55.6,V),(-279,72.9,V),(-279,88.9,V),(-279,108.1,V),(-279,124,V),(-279,142,V))
for q in(72.9,88.9,108.1,124.0,142.0): S.walk((-279,q,V),(-280.9,q,V),(-290.4,q,platY(-290.4)),(-292.4,q,platY(-292.4)))
S.walk((-122.2,68.6,F1),(-122.2,72,F1),(-128.6,72,F1),(-128.6,69,F1),(-128.6,47.6,D3),(-128.6,43.5,D3),(-145.2,43.5,D3),(-145.2,12,D3),(-145.2,-.1,P0),(-145.2,-2.4,P0),(-139,-6,P0));ALL.append(S)
# ---------------------------------------------------------------- Flinders Street: Elizabeth Street subway, ramps and river exit
S=St('Flinders Street','#e0a030');V2=-9.2
S.room(V2,2.6,rect(-369.8,-363,52.4,137.4));r=S.ramp((-366.2,47.6),th(-366.2,47.6),(-366.2,53),V2,5,0);r.street=True;S.near+=[[-366,45],[-371,143]]
S.street((-371.2,143.9),(-368.2,137.2),V2,2.6,0,name='Flinders Street Station')
for (xb,zb),(xa,za),n in(((-363.2,74.9),(-329.6,74.7),'2 & 3'),((-363.2,87.8),(-328.6,87.7),'4 & 5'),((-363.2,103.6),(-328.8,105.2),'6 & 7'),((-363.2,115.4),(-328.8,118.2),'8 & 9'),((-363.2,130.9),(-334,135.2),'10')):
    r=S.ramp((xa,za),platY(xa),(xb,zb),V2,2.4,2);r.plat=True;r.H=2.62;S.near.append([xa,za]);S.walk((-364.6,zb,V2),(xb,zb,V2),(xa,za,platY(xa)),(xa+2.5,za,platY(xa+2.5)))
    S.put('sign',-363.04,V2,zb,W_,'Platform'+('s ' if '&' in n else ' ')+n,0,2.12,0,2.8,'#0b4f9e','#ffffff',dict(one=1))
S.put('gates',-364.7,V2,57.4,0,2,-1.6,1.65)
FX=-366.45;zs=57.4
for zc in(84,110.3,122.4):
    S.put('fence',FX,V2,zs,-PI/2,0,0,zc-1.9-zs,0);S.put('gates',FX,V2,zc,-PI/2,3,-1.9,1.9);zs=zc+1.9
S.put('fence',FX,V2,zs,-PI/2,0,0,137.2-zs,0)
S.put('frame',-363.05,V2,54.6,W_,'wc',0,0,2.2,2.3);S.put('sign',-366.2,V2,60.4,0,'Platforms  -  River exit',0,2.1,0,3.2,'#14202a','#ffd84a',dict(drop=.1))
for i,z in enumerate((62,70,78,92,100,117,129)): S.put('frame',-369.75,V2,z,E_,'ad%d'%(i%4),0,.7,1.7,1.6)
for q in(80,95.5,109.5,124): S.put('frame',-363.05,V2,q,W_,'map' if q in(80,124) else 'ad2',0,.7,1.5,1.5)
for i,(z,x,r) in enumerate(((66,-368.6,0),(97,-364.4,3))): S.put('man',x,V2,z,0,0,0,r,i+4)
S.walk((-366.2,53,V2),(-368.2,56,V2),(-368.2,134,V2),(-368.2,136.6,V2));S.walk((-366.2,53,V2),(-365.3,54.6,V2),(-365.3,60,V2),(-364.6,74.9,V2),(-364.6,87.8,V2),(-364.6,103.6,V2),(-364.6,115.4,V2),(-364.6,130.9,V2));ALL.append(S)
# ---------------------------------------------------------------- output
UST=[]
for S in ALL:
    plat=[q for q in S.ramps if getattr(q,'plat',0)]
    for q in plat:   # stairs up through a surface platform: treated like a street stair with the platform as street
        q.street=True
    th0=th
    if plat:
        def th(x,z,_=th0): return platY(x) if -402<x<-222 and 53.3<z<STH(x)-.4 else _(x,z)
    for k,a,b,ya,yb in [e for e in S.extra if e[0]=='ramp']: S.ramp(a,ya,b,yb,3,2)
    o=S.finish();th=th0
    for h,q in zip(S.holes,[q for q in S.ramps if getattr(q,'street',0)]):
        if q in plat: h[1]=-9;h[2]=-4
    UST.append(o);print(S.n,'floors',len(o['fl']),'ceil',len(o['ce']),'walls',len(o['wa']),'ramps',len(o['ra']),[ (e[0],e[1],e[2]) for e in o['ent']])
# ---------------------------------------------------------------- tunnels
def way(*ids):
    p=[];G=[R(W[i]['geometry']) for i in ids]
    if len(G)>1 and min(math.dist(G[0][0],k) for k in(G[1][0],G[1][-1]))<min(math.dist(G[0][-1],k) for k in(G[1][0],G[1][-1])): G[0]=G[0][::-1]
    for q in G:
        if p and math.dist(p[-1],q[0])>math.dist(p[-1],q[-1]): q=q[::-1]
        p+=q if not p else q[1:]
    return p
def resample(p,s=12):
    l=LineString(p);n=max(2,int(l.length/s));return [l.interpolate(i/n,True).coords[0] for i in range(n+1)]
UP=dict(F=-2.2,M=-8.2,P=-3.2);LO=dict(F=-11.2,M=-17.2,P=-13.2)
def level(p,keys,ends):
    """rail height along the line: fixed in stations, straight grades between"""
    l=LineString(p);L=l.length;pts=[]
    for (a,b,y) in keys:
        s=sorted((l.project(Point(a)),l.project(Point(b))));pts+=[(s[0]-9,y),(s[1]+9,y)]
    pts+=[(0,ends[0]),(L,ends[1])];pts.sort();return lambda s:float(np.interp(s,[a for a,_ in pts],[b for _,b in pts]))
st=lambda e,yy,off=0:[((-960,e[0]),(-794,e[0]),yy['F']),((-354,e[1]),(-184,e[1]),yy['M']),((e[2],-565),(e[2],-406),yy['P'])]
TUN=[]
def fit(p,seg):
    """slide the surveyed line sideways onto the platform tracks where it runs through a station"""
    out=[]
    for x,q in p:
        for (a,b,ax,v) in seg:
            t=x if ax==0 else q;w=max(0,max(a-t,t-b))
            if w<70 and abs((q if ax==0 else x)-v)<9:
                k=1-w/70;k=k*k*(3-2*k)
                if ax==0:q=q+(v-q)*k
                else:x=x+(v-x)*k
        out.append((x,q))
    return out
def cover(q,o,g=.03):
    """keep the crown under the ground where a line dives from its portal; portals stay where they are"""
    s=[0]
    for a,b in zip(q,q[1:]): s.append(s[-1]+math.dist(a[:2],b[:2]))
    y=[min(v[2],th(v[0],v[1])-5.75) if v[0]<770 else v[2] for v in q];n=len(q)
    fx=[(0,q[0][2])]*o[0]+[(n-1,q[-1][2])]*o[1]
    for i in range(1,n): y[i]=min(y[i],y[i-1]+g*(s[i]-s[i-1])) if not (o[0] and i<3) else y[i]
    for i in range(n-2,-1,-1): y[i]=min(y[i],y[i+1]+g*(s[i+1]-s[i])) if not (o[1] and i>n-4) else y[i]
    for i in range(n):
        for k,v in fx: y[i]=max(y[i],v-g*abs(s[i]-s[k])) if abs(s[i]-s[k])<400 else y[i]
        for k,v in fx: y[i]=min(y[i],v+g*abs(s[i]-s[k]))
    return [[a,b,r2(c)] for (a,b,_),c in zip(q,y)]
def tunnel(n,ids,edges,yy,ends,kind=0,cut=None,via=()):
    p=resample(way(*ids));fx,mz,pz=edges
    p=fit(p,[(-967,-787,0,fx),(-361,-177,0,mz),(-572,-399,1,pz)]);y=level(p,st(edges,yy)+[(a,a,v) for a,v in via],ends);l=LineString(p)
    q=[[r2(a),r2(b),r2(y(l.project(Point(a,b))))] for a,b in p]
    ok=[a<800 and b<420 and a>-1700 and (cut is None or cut((a,b))) for a,b,y0 in q];i0=ok.index(True);i1=len(ok)-ok[::-1].index(True);q=q[i0:i1]   # past here the lines run on to Richmond, outside the model
    q=cover(q,{'Clifton Hill Loop':(1,0),'Caulfield Loop':(0,1),'Northern Loop':(0,1),'Burnley Loop':(1,0)}[n]);TUN.append(dict(n=n,k=kind,p=q));print(n,len(q),round(LineString([v[:2] for v in q]).length),'m',q[0],q[-1])
G=1.62
tunnel('Clifton Hill Loop',(8002758,1408190499),(-899+G,-899.2+G,546.4-G),UP,(-6.85,-1.2),cut=lambda v:v[1]<40)
tunnel('Caulfield Loop',(45415435,),(-916.2-G,-912.2-G,570.4+G),UP,(-20,-7.2),cut=lambda v:v[1]<190)
tunnel('Northern Loop',(45526180,),(-897.6+G,-898+G,544.8-G),LO,(-16,-9.7),via=[((-1333,-899),-14)])

tunnel('Burnley Loop',(291410748,),(-914.6-G,-911-G,569+G),LO,(-6.85,-13),via=[((-1333,-902),-7.7),((-1264,-913),-9.9)],cut=lambda v:v[1]<190)
_cl=TUN[0]['p'];_cp=resample(way(8037697));_L=LineString(_cp).length   # the City Circle leaves the Clifton Hill tunnel south of Parliament
if _cp[0][0]>_cp[-1][0]: _cp=_cp[::-1]
_e=min(_cl,key=lambda q:math.dist(q[:2],_cp[-1]));_cp[-1]=tuple(_e[:2]);_cp=[(a,b,-7.4+(_e[2]+7.4)*min(1,i/(len(_cp)-9))) for i,(a,b) in enumerate(_cp)];_cp=[[r2(a),r2(b),r2((lambda q:q[2]*k+y*(1-k))(min(_cl,key=lambda q:math.dist(q[:2],(a,b)))))] for i,(a,b,y) in enumerate(_cp) for k in [min(1,max(0,(i-len(_cp)+13)/5))]];TUN.append(dict(n='City Circle',k=0,p=cover(_cp,(1,1))))
for t in TUN: t['o']={'Clifton Hill Loop':[1,0],'Caulfield Loop':[0,1],'Northern Loop':[0,1],'Burnley Loop':[1,0],'City Circle':[1,1]}[t['n']]
def metro(n,ids,xe):
    p=[q for q in resample(way(*ids)) if q[1]<330 and q[1]>-1560];p=fit(p,[(-214,9,1,xe[0]),(-1165,-923,1,xe[1])])
    if p[0][1]<p[-1][1]: p=p[::-1]
    y=lambda z:float(np.interp(z,[-1560,-1167,-921,-800,-600,-216,12,330],[-18,-26.7,-26.7,-27.6,-28.6,-28.1,-28.1,-26]))
    q=[[r2(a),r2(b),r2(y(b))] for a,b in p];TUN.append(dict(n=n,k=1,p=q));print(n,len(q),q[0],q[-1])
metro('Metro Tunnel west',(1511165037,1510467888,1510467885,1511167570,1511167572,1511167568,1511167573,1511167575,1511167850),(-153.8-G,-152.8-G))
metro('Metro Tunnel east',(1511165036,1510467887,1510467886,1511167571,1511167569,1511167574,1511167576,1511167849),(-136.6+G,-135.6+G))
PL=[(p['ax'],p['a'][0]-7.5,p['a'][1]+7.5,p['e'][0]-5,p['e'][1]+5,p['y']-1.1) for o in UST for p in o['pl']]
for t in TUN:
    q=[t['p'][0]];f=[]
    for a,b in zip(t['p'][:-1],t['p'][1:]):
        cu=[]
        for ax,l0,l1,e0,e1,y in PL:
            m=((a[0]+b[0])/2,(a[1]+b[1])/2)
            if abs(a[2]-y)<1.2 and e0<m[1-ax]<e1:
                for l in(l0,l1):
                    k=(l-a[ax])/((b[ax]-a[ax]) or 1e-9)
                    if 0<k<1: cu.append(k)
        ks=[0]+sorted(cu)+[1]
        for u,v in zip(ks[:-1],ks[1:]):
            n=[r2(a[i]+(b[i]-a[i])*v) for i in range(3)];m=[a[i]+(b[i]-a[i])*(u+v)/2 for i in range(3)]
            f.append(1 if any(abs(m[2]-y)<1.2 and e0<m[1-ax]<e1 and l0<m[ax]<l1 for ax,l0,l1,e0,e1,y in PL) else 0);q.append(n)
    t['p']=q;t['f']=f;print(t['n'],len(q),'station segments',sum(f))
walk=[dict(n=S.nodes,e=S.edges) for S in ALL];holes=[h for S in ALL for h in S.holes]
marks=[ringof(p.simplify(.3).exterior.coords) for S in ALL for p in polys(unary_union([r['p'] for r in S.rooms if r['p'].area>1]+[q.poly for q in S.ramps]).buffer(.1))]
json.dump(dict(st=UST,tun=TUN,walk=walk,holes=holes,marks=marks),open(CD+'under.json','w'),separators=(',',':'));print(os.path.getsize(CD+'under.json'),'bytes',len(holes),'holes')
