"""OSM operating patterns and stop positions for the Seoul–Suwon corridor."""
import gzip,json,sys,osmium as o
src=sys.argv[1]
wanted=[6094786,8266158,8692707,8692830,10685419,10685420,10882384,13781614]
relations={}
for r in o.FileProcessor(src,o.osm.RELATION):
 if r.id in wanted:
  relations[r.id]=[r.tags['name'],[m.ref for m in r.members if m.type=='w'],[m.ref for m in r.members if m.type=='n' and m.role.startswith('stop')]]
nodes,rows,order=json.load(gzip.open('alignment.gz'))
idx={row[0]:i for i,row in enumerate(rows)}
need={i for _,w,st in relations.values() for i in st}
stops={}
for n in o.FileProcessor(src,o.osm.NODE).with_filter(o.filter.KeyFilter('railway','public_transport')):
 if n.id in need:stops[n.id]=[n.tags.get('name',''),round(n.location.lon,7),round(n.location.lat,7)]
for key,(name,w,st) in relations.items():
 print(key,'missing',len(set(w)-idx.keys()),[(i,stops.get(i)) for i in st if i not in stops],','.join(stops.get(i,['?'])[0] for i in st))
 relations[key]=[name,[idx[i] for i in w if i in idx],[stops[i] for i in st if i in stops]]
with gzip.open('services.gz','wt') as f:json.dump(relations,f,ensure_ascii=False)
