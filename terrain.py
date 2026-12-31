import json,numpy as np,osmium as o,sys,urllib.request,math,io,concurrent.futures,gzip
from scipy.spatial import cKDTree
from PIL import Image
p,n,w,s=json.load(open('base.json'))
scale=[90000,111000];tree=cKDTree(np.array(p)*scale)
def tile(x,y):
 return (x+180)/360*256,(1-math.asinh(math.tan(math.radians(y)))/math.pi)/2*256
def fetch(k):
 x,y=k
 res=urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/8/{x}/{y}.png',timeout=45)
 a=np.array(Image.open(io.BytesIO(res.read())),float)
 return k,a[:,:,0]*256+a[:,:,1]-32768+a[:,:,2]/256
with concurrent.futures.ThreadPoolExecutor(5) as pool:
 tiles=dict(pool.map(fetch,set((int(x),int(y)) for x,y in (tile(*v) for v in p))))
def height(x,y):
 i,j=tile(x,y)
 return round(float(tiles[int(i),int(j)][int(j%1*256),int(i%1*256)]))
for v in p:v.append(height(*v))
data=json.load(gzip.open('network.gz'))
with gzip.open('terrain.gz','wt') as f:json.dump(data[:5]+[{str(i*256+j):a.round().astype(int).flatten().tolist() for (i,j),a in tiles.items()}],f,ensure_ascii=False,separators=(',',':'))
