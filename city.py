"""Korean railway corridor building rings and mapped crossings, OSM ODbL."""
import gzip, json, sys
import osmium as osm
import numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import Polygon

points, _, _, _, houses = json.load(gzip.open('network.gz'))[:5]
tree = cKDTree(np.array(points)[:, :2]*[90000,111000])
index = {tuple(v[:2]):i for i,v in enumerate(houses)}
special = {216477743,328442729,328442809,328442811,363982568,454119920,
           454119921,599424767,599424768,1040139397,1040459262,1272155962,
           625727024,759569673,363982512}
rings, marks, crossings = {}, [], []
for n in osm.FileProcessor(sys.argv[1],osm.osm.NODE).with_filter(osm.filter.TagFilter(('highway','crossing'))):
    x,y=n.location.lon,n.location.lat
    if tree.query([x*90000,y*111000])[0]<230:
        crossings.append([round(x*1e5),round(y*1e5),n.id])
for w in (osm.FileProcessor(sys.argv[1]).with_locations('sparse_mem_array')
          .with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.KeyFilter('building'))):
    if len(w.nodes)<4 or not w.is_closed() or not w.nodes[0].location.valid():continue
    special_way=w.id in special
    if not special_way and not tree.query_ball_point([w.nodes[0].lon*90000,w.nodes[0].lat*111000],300):continue
    xy=[(v.lon,v.lat) for v in w.nodes if v.location.valid()]
    l,b=map(min,zip(*xy));r,t=map(max,zip(*xy))
    x,y=round((l+r)/2,6),round((b+t)/2,6)
    idx=index.get((x,y))
    if idx is None and not special_way:continue
    if not special_way and min((r-l)*90000,(t-b)*111000)<4:continue
    kind=w.tags.get('building')
    if kind in ('roof','train_station','construction','ruins'):
        if idx is not None:rings[idx]=None
        continue
    poly=Polygon(xy)
    if not poly.is_valid or poly.is_empty:continue
    def number(key):
        try:return float(w.tags[key].strip().removesuffix('m'))
        except (KeyError,ValueError):return 0
    height=number('height')
    floors=number('building:levels')
    if not 0<height<650:height=0
    if not 0<floors<160:floors=0
    # Preserve precision for landmarks. Quantise local offsets to 1e-6 degree.
    if not special_way and len(xy)>6:
        poly=poly.simplify(.000009 if len(xy)<20 else .000023,preserve_topology=True)
    coords=[i for u,v in list(poly.exterior.coords)[:-1] for i in (round((u-x)*1e6),round((v-y)*1e6))]
    row=[w.id,height,floors,coords]
    if special_way:
        marks.append([x,y,w.tags.get('name',''),row])
        if idx is not None:rings[idx]=None
    else:rings[idx]=row
with open('city.gz','wb') as f:
    f.write(gzip.compress(json.dumps([rings,marks,crossings],ensure_ascii=False,separators=(',',':')).encode(),compresslevel=5,mtime=0))
print(len(rings),len(marks),len(crossings),special-{p[-1][0] for p in marks})
