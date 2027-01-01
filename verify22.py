"""Compare the same path exported by test22.py at two revisions."""
import csv
import json
import re
import statistics
from collections import Counter
from pathlib import Path
from zipfile import ZipFile


def read(z, name):
    return list(csv.DictReader(z.read(name+'.csv').decode('utf-8-sig').splitlines()))


def inspect(route, version):
    with ZipFile(Path('..') / f'{route}-v0{version}.zip') as z:
        rows = read(z, 'profile')
        pitches = [float(r['pitch_per_mille']) for r in rows]
        changes = [abs(a-b) for a,b in zip(pitches,pitches[1:])]
        diff = [(r['structure'],float(r['rail_height_m'])-float(r['dem_m'])) for r in rows]
        surface = [abs(d) for t,d in diff if t=='surface']
        stats = dict(samples=len(rows),by_type=Counter(t for t,d in diff),
                     mean_abs_grade_step=round(statistics.mean(changes),4),
                     max_abs_grade_step=round(max(changes),2),
                     max_abs_grade=max(map(abs,pitches)),
                     surface_median_abs_delta_m=round(statistics.median(surface),2),
                     surface_abs_delta_over_10m=sum(d>10 for d in surface),
                     bridge_delta_under_4m=sum(d<4 for t,d in diff if t=='bridge'),
                     tunnel_cover_under_5m=sum(d>-5 for t,d in diff if t=='tunnel'))
        if version==22:
            assert max(changes)<.80001 and max(map(abs,pitches))<=25
            sections = read(z,'civil-profile')
            assert len(sections)==len(rows)
            for i,(r,s) in enumerate(zip(rows,sections)):
                assert s['viewer_m']==r['viewer_m'] and s['type']==r['structure']
                assert float(s['grade_permille'])==pitches[i]
                assert abs(float(s['rail_m'])-float(r['rail_height_m']))<.006
                if s['type']=='bridge':
                    assert 6<=float(s['render_depth_m'])<=36
            stats['works_blocks'] = {k:sum(k in (s['left_work'],s['right_work']) for s in sections)
                                     for k in ['cut','fill','wall']}
            names = set(z.namelist())
            for name in names:
                if '/Object/' in name and name.endswith('.csv'):
                    for ref in set(re.findall(rb'LoadTexture,([^,\r\n]+)',z.read(name))):
                        assert str(Path(name).parent/ref.decode().strip()) in names,(name,ref)
    return stats,[(r['longitude'],r['latitude'],r['structure']) for r in rows]


if __name__=='__main__':
    report = {}
    flags = [['route','viewer_m','type','rail_minus_dem_m','render_depth_m','reason']]
    for line in ['Jungang','Donghae']:
        old,p = inspect(line,21)
        new,q = inspect(line,22)
        assert p==q
        report[line]={'0.21':old,'0.22':new}
        with ZipFile(Path('..') / f'{line}-v022.zip') as z:
            for r in read(z, 'civil-profile'):
                delta = float(r['rail_minus_dem_m'])
                t = r['type']
                if t=='bridge' and delta<4:
                    reason = 'deck_minus_dem_under_4m'
                elif t=='surface' and abs(delta)>10:
                    reason = 'surface_abs_delta_over_10m'
                elif t=='tunnel' and delta>-5:
                    reason = 'cover_under_5m'
                else:
                    continue
                flags.append([line,r['viewer_m'],t,delta,r['render_depth_m'],reason])
    with open('../Review-points-v022.csv','w',encoding='utf-8-sig',newline='') as f:
        csv.writer(f).writerows(flags)
    print(json.dumps(report,indent=2))
