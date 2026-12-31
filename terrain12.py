"""Build a 30 m Terrarium DEM overlay along the rail network."""
from concurrent.futures import ThreadPoolExecutor
import gzip, json, time, urllib.request, io
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

cache=Path('/tmp/terrain12')
cache.mkdir(exist_ok=True)
p=np.array(json.load(gzip.open('network.gz'))[0])
x=(180+p[:,0])/360*1048576
y=(1-np.arcsinh(np.tan(np.radians(p[:,1])))/np.pi)/2*1048576
tree=cKDTree(np.stack([x,y],-1))
keys=sorted({(int(a//256),int(b//256)) for u in (-18,18) for v in (-18,18) for a,b in zip(x+u,y+v)})
keys.sort(key=lambda k:abs(k[0]-3501)+abs(k[1]-1584))
j,i=np.indices((32,32))
def fetch(key):
    a,b=key
    f=cache/f'{a}-{b}.png'
    for retry in range(2):
        try:
            data=f.read_bytes() if f.exists() else urllib.request.urlopen(
                f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{a}/{b}.png',timeout=12).read()
            rgb=np.asarray(Image.open(io.BytesIO(data)),int)
            if not f.exists():f.write_bytes(data)
            d,_=tree.query(np.stack([a*256+i*8+4,b*256+j*8+4],-1))
            mask=np.repeat(np.repeat(d<22,8,axis=0),8,axis=1)
            h=np.where(mask,rgb[:,:,0]*256+rgb[:,:,1]-32768,-9999)
            return (a*4096+b).to_bytes(4,'little')+h.astype('<i2').tobytes()
        except Exception as e:
            if retry: print(key,e,flush=True)
            time.sleep(.3)
print(len(keys))
with ThreadPoolExecutor(8) as pool,gzip.open('fine.gz','wb',compresslevel=5) as out:
    count=0
    for tile in pool.map(fetch,keys):
        if tile:
            count+=1
            out.write(tile)
print(count)
