"""Build secondary railway geometry with shared OSM nodes and matching primary way order."""
import gzip, json, sys, osmium as o
rows=[]; points=[]; ids={}; primary=[]
def idx(n):
    if n.ref not in ids:
        ids[n.ref]=len(points)
        points.append([round(n.lon,7),round(n.lat,7)])
    return ids[n.ref]
for a in o.FileProcessor(sys.argv[1]).with_locations('sparse_mem_array').with_filter(o.filter.EntityFilter(o.osm.WAY)).with_filter(o.filter.KeyFilter('railway')):
    t=a.tags
    if t['railway'] not in ('rail','light_rail','subway','tram','monorail','funicular','narrow_gauge') or len(a.nodes)<2 or not all(n.location.valid() for n in a.nodes):continue
    service=t.get('service','')
    if service not in ('yard','siding','spur'):primary.append(len(rows))
    kind=1 if t.get('tunnel','no')!='no' or t.get('location')=='underground' else 2 if t.get('bridge','no')!='no' else 0
    rows.append([a.id,kind,t.get('layer',''),service,t.get('electrified',''),[idx(n) for n in a.nodes]])
p,_,ways,*_=json.load(gzip.open('network.gz'))
assert len(primary)==len(ways)
for i,w in zip(primary,ways):
    assert [points[j] for j in rows[i][-1]]==[p[j][:2] for j in w[-1]]
with gzip.open('alignment.gz','wt') as f:json.dump([points,rows,primary],f,separators=(',',':'))
print(len(rows),len(points),len(primary))
