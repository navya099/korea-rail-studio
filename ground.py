"""Extract mapped surface lots, squares and public transport stops near Korean railways."""
import gzip, json, sys
import numpy as np
import osmium as osm
from scipy.spatial import cKDTree
from shapely.geometry import Polygon

tree = cKDTree(np.array(json.load(gzip.open('network.gz'))[0])[:, :2]*[90000,111000])
areas, stops = [], []
def nearby(x,y,limit=310):
    return tree.query([x*90000,y*111000], distance_upper_bound=limit)[0] < limit

for n in osm.FileProcessor(sys.argv[1],osm.osm.NODE).with_filter(osm.filter.KeyFilter('highway','amenity')):
    kind = 'bus' if n.tags.get('highway')=='bus_stop' else 'taxi' if n.tags.get('amenity')=='taxi' else None
    if kind and nearby(n.location.lon,n.location.lat):
        stops.append([n.id,kind,round(n.location.lon*1e6),round(n.location.lat*1e6)])

for w in osm.FileProcessor(sys.argv[1]).with_locations('sparse_mem_array').with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.KeyFilter('landuse','leisure','highway','amenity','place')):
    if not w.is_closed() or len(w.nodes)<4: continue
    t=w.tags
    if t.get('amenity')=='parking' and t.get('parking','surface')=='surface': kind='parking'
    elif t.get('place')=='square' or (t.get('highway')=='pedestrian' and t.get('area')=='yes'): kind='square'
    elif t.get('landuse') in ('grass','recreation_ground') or t.get('leisure') in ('park','garden'): kind='green'
    elif t.get('landuse') in ('industrial','retail','commercial','residential'): kind='block'
    else: continue
    xy=[(n.lon,n.lat) for n in w.nodes if n.location.valid()]
    if len(xy)<4:continue
    poly=Polygon(xy)
    if not poly.is_valid or not 1e-8<poly.area<0.00016: continue
    p=poly.centroid
    if not nearby(p.x,p.y,450):continue
    ring=poly.simplify(.000012).exterior.coords
    areas.append([w.id,kind,round(p.x*1e6),round(p.y*1e6),[[round(x*1e6),round(y*1e6)] for x,y in ring]])
print(len(areas),len(stops))
with open('ground.gz','wb') as f:
    f.write(gzip.compress(json.dumps([areas,stops],separators=(',',':')).encode(),mtime=0))
