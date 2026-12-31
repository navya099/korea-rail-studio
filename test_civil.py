"""Run after exporting the Cheongpyeong–Chuncheon example."""
import csv, re, zipfile
from pathlib import Path
with zipfile.ZipFile(Path('..')/'Cheongpyeong-Chuncheon-v012.zip') as z:
    def read(path):
        return z.read(path).decode('utf-8-sig')
    rows=list(csv.DictReader(read('structures.csv').splitlines()))
    profile=list(csv.DictReader(read('profile.csv').splitlines()))
    expected={int(float(p['distance_m']))+250:p['structure'] for p in profile if p['structure']!='surface'}
    assert len(rows)==len(expected)
    assert {int(row['start_m']):row['type'] for row in rows}==expected
    assert all(int(row['end_m'])-int(row['start_m'])==25 for row in rows)
    assert all(int(row['dem_m'])>-500 for row in rows)
    assert {'유답촌터널','가평교','서천터널'} <= {r['name'] for r in rows}
    assert {'girder','truss','arch'} <= {r['model'] for r in rows}
    assert all(row['model']=='girder' for row in rows if row['model_source']=='OSM-beam')
    seen=set()
    for name in z.NameToInfo:
        if '/Object/' not in name or not name.endswith('.csv'):continue
        mesh=read(name)
        assert not re.search('NaN|Infinity|undefined',mesh),name
        for tex in re.findall(r'LoadTexture,([^\r\n]+)',mesh):
            assert name.rsplit('/',1)[0]+'/'+tex in z.NameToInfo, (name,tex)
            seen.add(tex)
    assert {'sand.png','lining.png','riprap.png','canopy0.png','forest.jpg'} <= seen
    print(len(rows),'blocks',len(seen),'textures')
