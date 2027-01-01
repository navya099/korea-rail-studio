"""Whole-route comparison of matching Bujeon to Gangneung exports."""
import csv
import json
from itertools import groupby
from pathlib import Path
from zipfile import ZipFile
from test_geometry import check


def inspect(version):
    path = Path(f'../Bujeon-v0{version}.zip')
    check(path)
    with ZipFile(path) as z:
        def read(name):
            return list(csv.DictReader(z.read(name+'.csv').decode('utf-8-sig').splitlines()))

        profile = read('profile')
        stats = json.loads(z.read('fit.json').decode('utf-8-sig'))['current_m']
        stats['points'] = len(profile)
        stats['peak_viewer_m'] = int(max(profile,key=lambda p:float(p['map_error_m']))['viewer_m'])
        stats['peak_lateral_m'] = max(abs(float(r['lateral_error_m'])) for r in profile)
        stats['over_1_5_lateral'] = sum(abs(float(r['lateral_error_m']))>1.5 for r in profile)
        stats['over_5'] = sum(float(r['map_error_m'])>5 for r in profile)
        stats['min_radius'] = min(abs(float(r['radius_m'])) for r in profile if float(r['radius_m']))
        stats['crossings'] = [float(r['route_m']) for r in read('alignment')
                              if 250<=float(r['route_m'])<=float(profile[-1]['viewer_m'])
                              and float(r['start_x_m'])*float(r['end_x_m'])<0]
        stats['platform_flags'] = sum(min(float(r['left_m']),float(r['left_end_m']))<1.45 and
                                      max(float(r['right_m']),float(r['right_end_m']))>-1.45
                                      for r in read('platform_geometry'))
        directions = read('directions')
        assert directions and all(r['shared_reverse'] in ('0','1') for r in directions)
        for field,v in [('osm_direction','-1'),('parallel_inference','-1'),
                        ('shared_reverse','1'),('osm_direction','5'),('osm_direction','0')]:
            label = field+'_'+v
            stats[label] = round(sum(float(r['to_m'])-float(r['from_m']) for r in directions if r[field]==v),2)
            if field=='parallel_inference' or v=='5':
                stats[label+'_ranges'] = [[float(g[0]['from_m'])+250,float(g[-1]['to_m'])+250]
                                          for ok,group in groupby(directions,lambda r:r[field]==v)
                                          if ok and (g:=list(group))]
        if version==23:
            pairs=read('tunnel-pairs')
            stats['tunnel_adjustments'] = [[g[0]['viewer_start_m'],g[-1]['viewer_end_m']]
                                           for _,group in groupby(pairs,lambda r:r['way']) if (g:=list(group))]
            roads=read('road-clearance')
            stats['screened_road_segments']=len(roads)
            for key in ['old_underside_m','new_underside_m']:
                stats[key+'_below_requirement']=sum(float(r[key])<float(r['required_m']) for r in roads)
            assert stats['rms']<.5 and stats['max']<4 and not stats['crossings']
            assert not stats['new_underside_m_below_requirement']
            assert pairs and not stats['osm_direction_-1']
        return stats,profile


if __name__=='__main__':
    old,p = inspect(22)
    new,q = inspect(23)
    assert len(p)==len(q) and all(all(a[k]==b[k] for k in ['distance_m','longitude','latitude'])
                                 for a,b in zip(p,q))
    with open('../Errors-v023.csv','w',newline='',encoding='utf-8-sig') as f:
        out=csv.writer(f)
        out.writerow(['viewer_m','distance_m','longitude','latitude','v022_m','v023_m','lateral_v023_m'])
        for a,b in zip(p,q):
            out.writerow([a[k] for k in ['viewer_m','distance_m','longitude','latitude','map_error_m']]
                         +[b['map_error_m'],b['lateral_error_m']])
    result=json.dumps({'0.22':old,'0.23':new},indent=2)
    Path('../Comparison-v023.json').write_text(result)
    print(new)
