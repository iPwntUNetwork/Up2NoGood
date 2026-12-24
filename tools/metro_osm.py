"""data/.cache/metro/vic.pbf (Geofabrik Victoria) -> osm.npz (ways as lon/lat runs) + osm_tags.pkl (tags, relations, tagged points)
   for everything in the box around the metro network. Buildings come from Overture instead. Run with 1, then 2: two passes keep memory low."""
import osmium,time,os,pickle,sys,numpy as np
from array import array
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/data/.cache/metro/';t0=time.time();I=sys.intern
KEEP=('highway','railway','landuse','leisure','natural','waterway','water','amenity','public_transport','man_made','power','aeroway','surface','name','ref','lanes','width','bridge','tunnel','layer','cutting','embankment','service','footway','oneway','electrified','type','local_ref','sport','covered','sidewalk','parking','location','cycleway','height','wikidata','train','tram','network','operator','route','building')
MAIN=('highway','railway','landuse','leisure','natural','waterway','amenity','public_transport','man_made','aeroway')
PK=('railway','natural','highway','public_transport','place','amenity')
slim=lambda t:tuple((I(k),I(v)) for k,v in t if k in KEEP)
if sys.argv[1]=='1':
    ids=array('q');X=array('i');Y=array('i');pts=[]
    class N(osmium.SimpleHandler):
        def node(s,x):
            l=x.location;a=l.x;b=l.y
            if 1446000000<a<1455600000 and -384200000<b<-375300000:
                ids.append(x.id);X.append(a);Y.append(b)
                if len(x.tags):
                    t=x.tags
                    if ('natural' in t and t['natural']=='tree') or 'railway' in t or 'public_transport' in t or 'place' in t or t.get('highway') in('traffic_signals','bus_stop','street_lamp','crossing'): pts.append((a,b,slim((q.k,q.v) for q in t)))
    N().apply_file(D+'vic.pbf');print('nodes',len(ids),len(pts),round(time.time()-t0),'s',flush=True)
    for n,a,d in(('ids',ids,np.int64),('X',X,np.int32),('Y',Y,np.int32)): np.save(D+n+'.npy',np.frombuffer(a,d))
    pickle.dump(pts,open(D+'pts.pkl','wb'))
else:
    ids=np.load(D+'ids.npy',mmap_mode='r');X=np.load(D+'X.npy',mmap_mode='r');Y=np.load(D+'Y.npy',mmap_mode='r');ids=np.array(ids);print('sorted',(np.diff(ids)>0).all(),flush=True)
    wid=array('q');off=array('q',[0]);cx=array('i');cy=array('i');tags={};rels=[]
    class Wy(osmium.SimpleHandler):
        def way(s,w):
            t=w.tags
            if 'building' in t and not('railway' in t or 'public_transport' in t): return
            if len(t) and not any(k in t for k in MAIN): return
            r=np.fromiter((n.ref for n in w.nodes),np.int64)
            if len(r)<2: return
            k=np.searchsorted(ids,r);k[k>=len(ids)]=0;ok=ids[k]==r
            if ok.sum()<2: return
            k=k[ok];wid.append(w.id);cx.frombytes(X[k].tobytes());cy.frombytes(Y[k].tobytes());off.append(len(cx))
            if len(t): tags[w.id]=slim((q.k,q.v) for q in t)
        def relation(s,r):
            t=dict(r.tags)
            if t.get('type') in('multipolygon','route') and 'building' not in t: rels.append((r.id,t,[(m.type,m.ref,m.role) for m in r.members]))
    Wy().apply_file(D+'vic.pbf');print('ways',len(wid),'tagged',len(tags),round(time.time()-t0),'s',flush=True)
    have=set(wid);rels=[r for r in rels if any(m[0]=='w' and m[1] in have for m in r[2])]
    np.savez(D+'osm.npz',wid=np.array(wid),off=np.array(off),x=np.array(cx),y=np.array(cy));pickle.dump(dict(tags=tags,rels=rels,pts=pickle.load(open(D+'pts.pkl','rb'))),open(D+'osm_tags.pkl','wb'))
    print('done',len(rels),'relations',round(time.time()-t0),'s',flush=True)
