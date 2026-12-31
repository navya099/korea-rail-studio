"""Extract overhead road widths, river banks, waterways and noise barriers from Korea OSM."""
import osmium as o, json, gzip, sys
import numpy as np
from scipy.spatial import cKDTree
from shapely import from_wkb
p=json.load(gzip.open('network.gz'))[0]
tree=cKDTree(np.array(p)[:,:2]*[90000,111000])
factory=o.geom.WKBFactory()
widths={'motorway':13,'trunk':12,'primary':11,'secondary':9,'tertiary':8,'residential':5,'unclassified':5,'living_street':4}
roads=[];water=[];batch=[]
def flush():
 if not batch:return
 d,_=tree.query(np.array([i[:2] for i in batch])*[.9,1.11])
 for v,r in zip(batch,d):
  if r<(400 if v[4]<0 else 245):roads.append(v)
 batch.clear()
def pts(xy):
 return [[round(x*1e5),round(y*1e5)] for x,y in xy]
f=o.filter.KeyFilter('natural','water','waterway')
for a in o.FileProcessor(sys.argv[1]).with_locations('sparse_mem_array').with_areas(f).with_filter(o.filter.EntityFilter(o.osm.WAY|o.osm.AREA)).with_filter(o.filter.KeyFilter('highway','natural','waterway','barrier','water')):
 t=a.tags
 if a.is_area():
  if t.get('natural')!='water' and t.get('waterway')!='riverbank':continue
  try:shape=from_wkb(bytes.fromhex(factory.create_multipolygon(a))).simplify(.000035)
  except Exception:continue
  for poly in getattr(shape,'geoms',[shape]):
   if poly.area<.00000035:continue
   xy=pts(poly.exterior.coords)
   if not any(tree.query_ball_point([x*.9,y*1.11],1250) for x,y in xy[::max(1,len(xy)//200)]):continue
   water.append([xy]+[pts(r.coords) for r in poly.interiors])
  continue
 if not a.is_way():continue
 h=t.get('highway','')
 if t.get('barrier')=='noise_barrier':w=0
 elif t.get('waterway') in ['river','stream','canal']:
  try:w=-max(3,min(150,round(float(t.get('width','')))))
  except:w=-18 if t['waterway']=='river' else -5
 elif h.removesuffix('_link') in widths and t.get('tunnel','no')=='no' and t.get('area')!='yes':
  w=5 if h.endswith('_link') else widths[h]
  try:w=max(4,min(28,round(float(t.get('lanes',''))*3.3)))
  except:pass
 else:continue
 xy=pts((n.lon,n.lat) for n in a.nodes if n.location.valid())
 flag=int(t.get('bridge','no')!='no')
 for (x,y),(u,v) in zip(xy,xy[1:]):
  if (x,y)!=(u,v): batch.append([x,y,u,v,w,flag])
 if len(batch)>20000:flush()
flush()
print(len(roads),len(water),sum(v[4]==0 for v in roads),flush=True)
with gzip.open('corridor.gz','wt',compresslevel=5) as out:json.dump([roads,water],out,separators=(',',':'))
