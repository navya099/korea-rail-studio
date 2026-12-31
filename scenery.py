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
print(len(tiles),flush=True)
build=[];batch=[]
def flush():
 if not batch:return
 ds,_=tree.query(np.array(batch)[:,:2]*scale)
 build.extend(v for v,d in zip(batch,ds) if d<240)
 batch.clear()
for a in o.FileProcessor(sys.argv[1]).with_locations('sparse_mem_array').with_filter(o.filter.EntityFilter(o.osm.WAY)).with_filter(o.filter.KeyFilter('building')):
 if len(a.nodes)<4 or not a.nodes[0].location.valid():continue
 x,y=a.nodes[0].lon,a.nodes[0].lat
 if not tree.query_ball_point([x*90000,y*111000],300):continue
 xy=[(v.lon,v.lat) for v in a.nodes if v.location.valid()]
 l,b=map(min,zip(*xy));r,t=map(max,zip(*xy))
 try:h=float(a.tags.get('height') or 3*float(a.tags.get('building:levels',0)))
 except:h=0
 batch.append([round((l+r)/2,6),round((b+t)/2,6),round((r-l)*90000),round((t-b)*111000),round(h)])
 if len(batch)>10000:flush()
flush()
print(len(build))
with gzip.open('network.gz','wt') as f:json.dump([p,n,w,s,build],f,ensure_ascii=False,separators=(',',':'))
