"""Compare two exported packages, using the same route, settings and 25 m step."""
import csv, json, sys, math, zipfile
from collections import Counter
from pathlib import Path
from test_geometry import check

def measure(path):
    check(path)
    with zipfile.ZipFile(path) as z:
        def rows(name):
            return list(csv.DictReader(z.read(name+'.csv').decode('utf-8-sig').splitlines()))
        audit=json.loads(z.read('routing.json').decode('utf-8-sig'))
        fit=json.loads(z.read('fit.json').decode('utf-8-sig'))
        p=rows('profile')
        adjacent=rows('alignment')
        source=Counter(r['source'] for r in rows('sources')) if 'sources.csv' in z.namelist() else {'OSM':len(p)}
        seq=rows('running_path')
    radii=[float(r['radius_m']) for r in p]
    lateral=sorted(abs(float(r['lateral_error_m'])) for r in p)
    crossings=[float(r['route_m']) for r in adjacent if float(r['start_x_m'])*float(r['end_x_m'])<0]
    return seq, dict(blocks=len(p), sources=source, opposing_m=audit['opposing_m'],
        unspecified_m=audit['unspecified_m'],crossovers=audit['crossovers'],
        crossover_start_m=[v['m'] for v in audit['changes'] if v['dir']==5],
        adjacent_sign_change_viewer_m=crossings, clips=fit['minimum_radius_clips'],
        radius_100=sum(abs(r)==100 for r in radii),
        minimum_nonzero_radius=min(abs(r) for r in radii if r),
        under_300=sum(0<abs(r)<300 for r in radii),
        consecutive_curvature_reversals=sum(r*s<0 for r,s in zip(radii,radii[1:])),
        lateral_p95_m=lateral[math.floor(.95*len(p))], lateral_max_m=max(lateral),
        position=fit['current_m'], junction=audit['junction_m'], checkpoints=audit['checks'])

if __name__=='__main__':
    a,old=measure(Path(sys.argv[1]))
    b,new=measure(Path(sys.argv[2]))
    result={'identical_running_path':a==b,'before':old,'after':new}
    Path(sys.argv[3]).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print(result['identical_running_path'],{k:v for k,v in new.items() if k!='checkpoints'})
