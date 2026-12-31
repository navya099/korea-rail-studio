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
with gzip.open('platforms.gz','wt') as f:json.dump(rows,f,separators=(',',':'),ensure_ascii=False)
