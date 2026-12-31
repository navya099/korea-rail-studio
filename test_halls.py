"""Check map provenance, exported envelopes, vertical access and texture links."""
import csv
import gzip
import json
import re
from pathlib import Path
from zipfile import ZipFile

sources = json.load(gzip.open('halls.gz'))
for sample, expected in [
    ('Seoul-Yeongdeungpo', {'서울': -7307085, '용산': 210309806}),
    ('Cheongnyangni-Hoegi', {'청량리': 330258689}),
]:
    with ZipFile(Path('..') / (sample + '-v013.zip')) as z:
        rows = list(csv.DictReader(z.read('halls.csv').decode('utf-8-sig').splitlines()))
        route = z.read(next(p for p in z.namelist() if '/Route/' in p)).decode()
        root = next(p for p in z.namelist() if p.endswith('/rail.csv')).rsplit('/',1)[0]+'/'
        for station, ref in expected.items():
            matches = [r for r in rows if r['station']==station and int(r['osm_id'])==abs(ref)]
            assert len(matches)==sum(1 for row in sources if row[0]==ref)>0
            for r in matches:
                assert r['osm_type']==('way' if ref>0 else 'relation')
                assert float(r['base_m'])>=8
                if r['osm_height_m']:
                    assert float(r['osm_height_m'])==float(r['model_top_m'])
            entry = int(matches[0]['entry_block_m'])
            assert b'lift.png' in z.read(root+'concourse'+str(entry//25)+'.csv')
            print(station, ref, len(matches), entry)
        for i,r in enumerate(rows):
            name = 'stationShell'+str(i)+'.csv'
            idx = re.search(r'\.FreeObj\((\d+)\) [^\r\n]*\\'+re.escape(name),route)[1]
            anchor = int(re.search(r'^(\d+),.*?\.FreeObj 0;'+idx+';',route,re.M)[1])
            if r['station'] in expected:
                assert anchor+25 >= float(r['route_end_m']), (name,anchor,r)
            text = z.read(root+name).decode()
            assert 'NaN' not in text and 'Infinity' not in text
            assert 'facade' in text
            for tex in re.findall(r'LoadTexture,([^\r\n]+)',text):
                assert root+tex in z.namelist()
