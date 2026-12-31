import osmium as o,sys,json,collections,numpy as np
from scipy.spatial import cKDTree
src=sys.argv[1]
ways=[];st=[];points=[];ids={};names=[]
def point(n):
 if n.ref not in ids:
  ids[n.ref]=len(points);points.append([round(n.lon,7),round(n.lat,7)])
 return ids[n.ref]
for a in o.FileProcessor(src).with_locations('sparse_mem_array').with_filter(o.filter.KeyFilter('railway')):
 t=a.tags;r=t.get('railway');name=t.get('name:ko') or t.get('name','')
 if a.is_node() and name and r in ['station','halt','stop','tram_stop']:
  st.append([name,a.location.lon,a.location.lat,a.id])
 if a.is_way() and r in ['rail','light_rail','subway','tram','monorail','funicular','narrow_gauge'] and t.get('service') not in ['yard','siding','spur'] and len(a.nodes)>1 and all(n.location.valid() for n in a.nodes):
  name=name or t.get('ref') or '미분류 / '+r
  if name not in names:names.append(name)
  ways.append([names.index(name),1 if t.get('tunnel','no')!='no' or t.get('location')=='underground' else 2 if t.get('bridge','no')!='no' else 0,t.get('maxspeed',''),[point(n) for n in a.nodes]])
print(len(points),len(ways),len(st),collections.Counter(names[w[0]] for w in ways).most_common(25),flush=True)
scale=[90000,111000];tree=cKDTree(np.array(points)*scale)
stations=[]
for name,x,y,i in st:
 d,j=tree.query(np.array([x,y])*scale)
 if d<350:stations.append([name,ids.get(i,int(j))])
json.dump([points,names,ways,stations],open('base.json','w'),ensure_ascii=False)
