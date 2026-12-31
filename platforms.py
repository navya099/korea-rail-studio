"""Extract platform geometry from the same Korea OSM snapshot as alignment.py."""
import osmium,sys,json,gzip
rows=[]
class Platforms(osmium.SimpleHandler):
 def way(self,w):
  t=w.tags
  if t.get('railway')!='platform' and not (t.get('public_transport')=='platform' and any(t.get(k)=='yes' for k in ('train','subway','light_rail'))):return
  pts=[[round(n.lon,7),round(n.lat,7)] for n in w.nodes if n.location.valid()]
  if len(pts)<2:return
  rows.append([w.id,t.get('ref',''),t.get('name',''),t.get('layer',''),t.get('location',''),t.get('height',''),pts,t.get("platform_screen_doors",""),t.get("subway",""),t.get("shelter","")])
Platforms().apply_file(sys.argv[1],locations=True)
print(len(rows))
# Railway platform multipolygons with stairs or holes. Retain the exterior.
from osmium import FileProcessor,osm
from osmium.filter import IdFilter
relations={}
for r in FileProcessor(sys.argv[1],osm.RELATION):
 if r.tags.get('type')=='multipolygon' and r.tags.get('railway')=='platform':
  relations[r.id]=(dict(r.tags),[m.ref for m in r.members if m.type=='w' and m.role=='outer'])
wanted={i for t,ids in relations.values() for i in ids}
edges={w.id:[n.ref for n in w.nodes] for w in FileProcessor(sys.argv[1],osm.WAY).with_filter(IdFilter(wanted))}
coords={n.id:[round(n.location.lon,7),round(n.location.lat,7)] for n in FileProcessor(sys.argv[1],osm.NODE).with_filter(IdFilter({v for ids in edges.values() for v in ids}))}
for rid,(t,ids) in relations.items():
 while ids:
  path=edges[ids.pop()].copy()
  while path[0]!=path[-1]:
   nxt=next((k for k in ids if path[-1] in (edges[k][0],edges[k][-1])),None)
   if nxt is None:break
   line=edges[nxt];ids.remove(nxt)
   path.extend(line[1:] if path[-1]==line[0] else line[::-1][1:])
  if path[0]!=path[-1]:continue
  pts=[coords[n] for n in path]
  print(rid,pts[0])
  rows.append([-rid,t.get('ref',''),t.get('name',''),t.get('layer',''),t.get('location',''),t.get('height',''),pts,t.get("platform_screen_doors",""),t.get("subway",""),t.get("shelter","")])
with gzip.open('platforms.gz','wt') as f:json.dump(rows,f,separators=(',',':'),ensure_ascii=False)
