import json,gzip,numpy as np
from scipy.spatial import cKDTree
p=np.array(json.load(gzip.open('network.gz'))[0])
x=(180+p[:,0])/360*2048*256
y=(1-np.arcsinh(np.tan(np.radians(p[:,1])))/np.pi)/2*2048*256
tree=cKDTree(np.stack([x,y],-1))
data=json.load(gzip.open('relief.gz'))
j,i=np.indices((32,32))
tiles={}
for k,v in data.items():
 u,w=divmod(int(k),2048)
 d,_=tree.query(np.stack([u*256+i*8+4,w*256+j*8+4],-1))
 mask=np.repeat(np.repeat(d<26,8,axis=0),8,axis=1)
 tiles[k]=np.where(mask,np.array(v).reshape(256,256),-9999).astype('<i2').tobytes()
with gzip.open('height.gz','wb') as f:
 for k,b in tiles.items():f.write(int(k).to_bytes(4,'little')+b)
