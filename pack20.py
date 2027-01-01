"""Build an optional local reference pack from the three original archives.
python pack20.py KoreaRailroad_Ver2024.04.kmz N3L_A0171119.zip 철도중심선.zip
Requires pyshp and pyproj. No downloaded or uploaded data is committed.
"""
import io, zipfile, json, gzip, sys
from xml.etree import ElementTree as ET
import shapefile
from pyproj import Transformer

inverse = Transformer.from_crs(5179,4326,always_xy=True)
rows = []
def add(kind,name,coords):
    pts=[]
    for x,y in coords:
        if not (123<x<133 and 32<y<40):
            return
        pt=[round(x*1e7),round(y*1e7)]
        if pt!=pts[-2:]:
            pts.extend(pt)
    if len(pts)>=4:
        rows.append([kind,name,pts])

def walk(node,folders=(),label=''):
    if node.tag=='Folder':
        folders+=(node.findtext('name','').strip(),)
    if node.tag=='Placemark':
        label=node.findtext('name','').strip()
    if (node.tag=='LineString' and len(folders)>=5 and folders[:3]==('Path','ASIA','ROK')
        and folders[3] in ('영업','미래') and folders[4] in ('국철','도시철도')):
        add(0 if folders[3]=='영업' else 3,'/'.join((*folders[5:],label)),
            (map(float,t.split(',')[:2]) for t in node.findtext('coordinates').split()))
    for c in node:
        walk(c,folders,label)

seen={}
def shp(z,regional):
    def read(ext):
        return z.read(next(k for k in z.namelist() if k.lower().endswith('.'+ext)))
    if b'5179' not in read('prj') and regional:
        raise ValueError('Expected EPSG 5179')
    r=shapefile.Reader(**{k:io.BytesIO(read(k)) for k in ['shp','shx','dbf']},encoding='cp949')
    for sr in r.iterShapeRecords():
        s,t=sr.shape,sr.record
        if regional:
            if t.rlroad_se in ('RRC005','RRC006'): continue
            if t.nf_id in seen:
                assert seen[t.nf_id] in (s.points,s.points[::-1])
                continue
            seen[t.nf_id]=s.points
        for a,b in zip(s.parts,list(s.parts)[1:]+[len(s.points)]):
            add(1 if not regional else 2 if t.rlwty_se=='RRT002' else 4,
                t.rlway_nm if regional else t.NAME,inverse.itransform(s.points[a:b]))

if __name__=='__main__':
    doc=ET.fromstring(zipfile.ZipFile(sys.argv[1]).read('doc.kml'))
    for n in doc.iter(): n.tag=n.tag.split('}')[-1]
    walk(doc)
    shp(zipfile.ZipFile(sys.argv[2]),False)
    with zipfile.ZipFile(sys.argv[3]) as regions:
        for f in regions.namelist():
            if f.endswith('.zip'): shp(zipfile.ZipFile(io.BytesIO(regions.read(f))),True)
    print([sum(r[0]==k for r in rows) for k in range(5)])
    with gzip.open('references20.gz','wt',encoding='utf8') as out:
        json.dump(rows,out,separators=(',',':'),ensure_ascii=False)
