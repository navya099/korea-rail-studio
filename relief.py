import json, gzip, numpy as np, concurrent.futures, io, urllib.request,time
from pathlib import Path
from PIL import Image
p=np.asarray(json.load(gzip.open('network.gz'))[0])
x=(180+p[:,0])/360*2048*256
y=(1-np.arcsinh(np.tan(np.radians(p[:,1])))/np.pi)/2*2048*256
keys=set(zip((x//256).astype(int),(y//256).astype(int)))
cache=Path('/tmp/terrain11');cache.mkdir(exist_ok=True)
def fetch(k):
 i,j=k;fn=cache/f'{i}-{j}.png'
 for retry in range(3):
  try:
   if not fn.exists():fn.write_bytes(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/11/{i}/{j}.png',timeout=20).read())
   a=np.array(Image.open(fn),int)
   return (str(i*2048+j), (a[:,:,0]*256+a[:,:,1]-32768).flatten().tolist())
  except Exception as e:time.sleep(1)
 print('missing',k,flush=True)
print(len(keys),flush=True)
with concurrent.futures.ThreadPoolExecutor(6) as pool:
 with gzip.open('relief.gz','wt',compresslevel=4) as f:
  f.write('{');count=0
  for pair in pool.map(fetch,keys):
   if pair:
    if count:f.write(',')
    f.write(json.dumps(pair[0])+':'+json.dumps(pair[1],separators=(',',':')));count+=1
  f.write('}')
print(count)
