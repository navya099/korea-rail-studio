"""Extract outer rings of railway station buildings from Korea OSM (ODbL)."""
import gzip
import json
import sys
from osmium import FileProcessor, osm
from osmium.filter import IdFilter, TagFilter

source = sys.argv[1]
station = TagFilter(('building', 'train_station'))
rows = []
relations = {}
for rel in FileProcessor(source, osm.RELATION).with_filter(station):
    if rel.tags.get('type') == 'multipolygon':
        relations[rel.id] = (dict(rel.tags), [m.ref for m in rel.members
                             if m.type == 'w' and m.role in ('outer', '')])
outer = {i for _, ids in relations.values() for i in ids}
edges = {w.id: [n.ref for n in w.nodes] for w in
         FileProcessor(source, osm.WAY).with_filter(IdFilter(outer))}
for w in FileProcessor(source, osm.WAY).with_filter(TagFilter(('building','train_station'))):
    if w.is_closed() and w.id not in outer:
        rows.append((w.id, dict(w.tags), [n.ref for n in w.nodes]))
for rid, (tags, ids) in relations.items():
    ids = [i for i in ids if i in edges]
    while ids:
        ring = edges[ids.pop()].copy()
        while ring[-1] != ring[0]:
            key = next((i for i in ids if ring[-1] in (edges[i][0], edges[i][-1])), None)
            if key is None:
                break
            ids.remove(key)
            line = edges[key]
            ring.extend(line[1:] if line[0] == ring[-1] else line[::-1][1:])
        if ring[0] == ring[-1]:
            rows.append((-rid, tags, ring))
needed = {i for _, _, ring in rows for i in ring}
coords = {n.id: [n.location.lon, n.location.lat] for n in
          FileProcessor(source, osm.NODE).with_filter(IdFilter(needed))}
result = [[i, t.get('name',''), t.get('height',''), t.get('building:levels',''),
           [coords[n] for n in ring]] for i,t,ring in rows
          if len(ring)>=4 and all(n in coords for n in ring)]
with open('halls.gz','wb') as f:
    f.write(gzip.compress(json.dumps(result,ensure_ascii=False,separators=(',',':')).encode(),mtime=0))
print(len(result))
