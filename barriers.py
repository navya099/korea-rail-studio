import osmium as o,sys,gzip,json,collections
from scipy.spatial import cKDTree
import numpy as np
tree=cKDTree(np.array(json.load(gzip.open('network.gz'))[0])[:,:2]*[90000,111000])
records=[]; counts=collections.Counter()
for a in o.FileProcessor(sys.argv[1]).with_locations('sparse_mem_array').with_filter(o.filter.EntityFilter(o.osm.WAY)).with_filter(o.filter.KeyFilter('barrier','wall','noise_barrier','man_made')):
 t=a.tags
 if not (any('noise' in t.get(k,'') for k in ('barrier','wall','man_made','fence_type')) or '방음' in t.get('name','') or t.get('noise_barrier')=='yes'):continue
 counts[t.get('wall',t.get('barrier','other'))]+=1
 xy=[(round(v.lon*1e5),round(v.lat*1e5)) for v in a.nodes if v.location.valid()]
 for (x,y),(u,v) in zip(xy,xy[1:]):
  if tree.query([x*.9,y*1.11])[0]<150:records.append([x,y,u,v,0,0])
print(counts,len(records))
with gzip.open('corridor.gz') as f:r,w=json.load(f)
with gzip.open('corridor.gz','wt',compresslevel=5) as f:json.dump([r+records,w],f,separators=(',',':'))
