"""Match OSM building uses and sample vegetated ways along the bundled rail network."""
import gzip,json,sys,osmium,numpy as np,shapely
from scipy.spatial import cKDTree
points,_,_,_,houses,*_=json.load(gzip.open('network.gz'))
scale=np.array([90000,111000])
tree=cKDTree(np.array(points)[:,:2]*scale)
lookup={tuple(b[:2]):i for i,b in enumerate(houses)}
uses={}
green=set()
def save(x,y,k):
    green.add((round(x/0.9),round(y/1.11),k))
def process(a):
    t=a.tags
    n=t.get('natural')
    if a.is_node():
        if n=='tree':
            x,y=a.location.lon*90000,a.location.lat*111000
            if tree.query_ball_point([x,y],160):save(x,y,2)
        return
    b=t.get('building')
    typ=1 if b in ('apartments','dormitory') else 2 if b in ('retail','commercial','supermarket','shop','kiosk') or t.get('shop') else 3 if b in ('house','detached','residential','terrace') else 4 if b in ('industrial','warehouse','factory') else 5 if b=='office' else 0
    land=t.get('landuse')
    k=2 if n in ('wood','tree_row') or land in ('forest','orchard') else 1 if n in ('grassland','scrub') or land in ('grass','meadow') or t.get('leisure')=='park' else 0
    if not (k or typ):return
    xy=[(v.lon,v.lat) for v in a.nodes if v.location.valid()]
    if len(xy)<2:return
    l,s=map(min,zip(*xy));r,u=map(max,zip(*xy))
    if typ:
        i=lookup.get((round((l+r)/2,6),round((s+u)/2,6)))
        if i is not None:uses[i]=typ
    if not k:return
    if n=='tree_row':
        for x,y in xy:
            if tree.query_ball_point([x*90000,y*111000],160):save(x*90000,y*111000,k)
        return
    if len(xy)<4 or xy[0]!=xy[-1]:return
    radius=np.hypot((r-l)*45000,(u-s)*55500)
    ids=tree.query_ball_point([(l+r)*45000,(s+u)*55500],radius+150)
    if not ids:return
    poly=shapely.Polygon(np.array(xy)*scale)
    shapely.prepare(poly)
    for x,y in set(map(tuple,(tree.data[ids]//150).astype(int))):
        xx,yy=np.mgrid[x*150-150:x*150+300:25,y*150-150:y*150+300:25]
        ok=shapely.contains_xy(poly,xx,yy)
        for a,b in zip(xx[ok],yy[ok]):save(a,b,k)
for a in osmium.FileProcessor(sys.argv[1]).with_locations('sparse_mem_array').with_filter(osmium.filter.EntityFilter(osmium.osm.NODE|osmium.osm.WAY)).with_filter(osmium.filter.KeyFilter('building','natural','landuse','leisure')):
    process(a)
print(len(uses),len(green),flush=True)
g=np.array(sorted(green))
g=g[tree.query(g[:,:2]*[.9,1.11])[0]<165]
with gzip.open('roadside.gz','wt') as f:json.dump([uses,g.tolist()],f,separators=(',',':'))
print(len(g))
