"""Run from the project folder after test_busan.py and test_pair21.py."""
import csv
import json
from pathlib import Path
from zipfile import ZipFile
from compare20 import measure

def inspect(filename):
    path = Path("..") / filename
    _, metrics = measure(path)
    with ZipFile(path) as z:
        def read(name):
            return list(csv.DictReader(z.read(name+".csv").decode("utf-8-sig").splitlines()))
        profile = read("profile")
        if 'crossings.csv' in z.namelist():
            metrics['grade_separations'] = read("crossings")
            evidence = read("directions")
            metrics['assumed_ways'] = sorted({row['construction_way'] for row in evidence if row['construction_way']})
            metrics['parallel_inference_m'] = {code:round(sum(float(row['to_m'])-float(row['from_m']) for row in evidence if row['parallel_inference']==code and 219175<=float(row['from_m'])<296700),2) for code in ('-1','1')}
    for m,end in [(322850,433050),(384300,384750),(424900,425450),(428000,428475)]:
        section=profile[m//25:end//25]
        radii=[float(p['radius_m']) for p in section]
        turns=[25/r if r else 0 for r in radii]
        metrics[str(m)] = dict(min_radius=min(abs(r) for r in radii if r),
            blocks_under_300=sum(0<abs(r)<300 for r in radii),
            max_change_per_km=round(max(abs(a-b) for a,b in zip(turns,turns[1:]))*40,4),
            max_lateral_m=max(abs(float(p['lateral_error_m'])) for p in section),
            reversals=sum(a*b<0 for a,b in zip(turns,turns[1:])))
    print(filename,{k:metrics[k] for k in ['minimum_nonzero_radius','under_300','consecutive_curvature_reversals','lateral_p95_m','lateral_max_m','position','322850','384300','424900','428000']})
    return metrics

if __name__=='__main__':
    reports={k:inspect('Cheongnyangni-Bujeon-'+k+'.zip') for k in ['v020','v021','strict-v021']}
    Path('../Comparison-v021.json').write_text(json.dumps(reports,ensure_ascii=False,indent=2),encoding='utf8')
