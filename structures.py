"""Collect railway structure names and bridge types for mapped track ways."""
import gzip,json,sys,osmium
_,rows,order=json.load(gzip.open('alignment.gz'))
ids={rows[i][0] for i in order if rows[i][1]}
data={}
for a in osmium.FileProcessor(sys.argv[1]).with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.KeyFilter('railway')):
    if a.id not in ids:continue
    t=a.tags
    label=t.get('bridge:name') or t.get('tunnel:name') or t.get('man_made:name') or ''
    if not label and t.get('name','').endswith(('교','교량','터널','대교')):label=t.get('name')
    style=t.get('bridge:structure') or t.get('bridge:design') or ''
    material=t.get('bridge:material') or ''
    if label or style or material:data[a.id]=[label,style,material]
print(len(data),len(ids))
with gzip.open('structures.gz','wt') as f:json.dump(data,f,ensure_ascii=False,separators=(',',':'))
