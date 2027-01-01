"""Rail corridor utility poles, lights and gates from the local Korea OSM snapshot."""
import gzip
import json
import sys

import numpy as np
import osmium
from scipy.spatial import cKDTree

points = json.load(gzip.open('network.gz'))[0]
tree = cKDTree(np.array(points)[:, :2] * [90000, 111000])
rows = []
nodes = osmium.FileProcessor(sys.argv[1], osmium.osm.NODE)
for node in nodes.with_filter(osmium.filter.KeyFilter('power','highway','barrier')):
    tags = node.tags
    if tags.get('power') == 'pole':
        kind = 'pole'
    elif tags.get('highway') == 'street_lamp':
        kind = 'lamp'
    elif tags.get('barrier') == 'gate':
        kind = 'gate'
    else:
        continue
    x,y = node.location.lon, node.location.lat
    if tree.query([x*90000, y*111000], distance_upper_bound=170)[0] < 170:
        rows.append([node.id,kind,round(x*1e6),round(y*1e6)])
with open('wayside.gz','wb') as out:
    out.write(gzip.compress(json.dumps(rows,separators=(',',':')).encode(),mtime=0))
print(len(rows))
