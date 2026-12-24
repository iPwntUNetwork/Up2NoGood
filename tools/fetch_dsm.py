"""stream 2018 council surface model tiles, reduce to 1 m cells (p5, median) -> data/city/dsm_<tile>.npz"""
import remotezip,tifffile,numpy as np,sys,os,shutil
U='https://s3-ap-southeast-2.amazonaws.com/gis-opendata-com/2018-DSM/CoM_DSM_2018.zip'
OUT='/home/user/melbourne/data/city/'
for n in sys.argv[1:]:
    o=f'{OUT}dsm_{n}.npz'
    if os.path.exists(o): continue
    for tr in range(4):
        try:
            z=remotezip.RemoteZip(U);tf=[float(v) for v in z.read(f'COM_{n}.tfw').split()]
            with z.open(f'COM_{n}.tif') as s,open(f'/tmp/{n}.tif','wb') as f: shutil.copyfileobj(s,f,1<<20)
            break
        except Exception as e: print(n,'retry',e,flush=True)
    t=tifffile.TiffFile(f'/tmp/{n}.tif');p=t.pages[0];H,W=p.shape[:2];m,q=H//10,W//10
    lo=np.zeros((m,q),'f4');md=np.zeros((m,q),'f4')
    try:
        A=tifffile.memmap(f'/tmp/{n}.tif',mode='r')
    except Exception: A=p.asarray()
    for i in range(0,m,50):
        b=np.asarray(A[i*10:(i+50)*10,:q*10],'f4');k=b.shape[0]//10
        b=np.sort(b.reshape(k,10,q,10).transpose(0,2,1,3).reshape(k,q,100),axis=2);lo[i:i+k]=b[:,:,5];md[i:i+k]=b[:,:,50]
    np.savez_compressed(o,lo=lo,md=md,x0=tf[4],y0=tf[5]);del A;t.close();os.remove(f'/tmp/{n}.tif');print(n,'ok',float(np.median(md)),flush=True)
