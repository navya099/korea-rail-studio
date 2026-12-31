"""Independent forward integration of the emitted OpenBVE track commands."""
import csv, json, math, re
from pathlib import Path
from zipfile import ZipFile

def check(file):
    with ZipFile(file) as z:
        profile=list(csv.DictReader(z.read('profile.csv').decode('utf-8-sig').splitlines()))
        report=json.loads(z.read('fit.json').decode('utf-8-sig'))
        route=z.read(next(p for p in z.namelist() if '/Route/' in p)).decode('utf-8-sig')
    commands={}
    for row in route.split('With Track')[1].splitlines():
        match=re.search(r'^(\d+),.*?\.Curve ([-.\d]+);(\d+),\.Pitch ([-.\d]+)',row)
        if match:
            s,r,c,p=map(float,match.groups())
            commands[s]=(r,c,p)
    assert len(commands)==len(profile)+22
    x=y=east=north=last_pitch=last_cant=0
    yaw=float(profile[0]['heading_rad'])
    height=float(profile[0]['rail_height_m'] or 0)
    errors=[]
    for i,item in enumerate(profile):
        pos=250+25*i
        r,c,p=commands[pos]
        assert (r,c,p)==tuple(float(item[k]) for k in ('radius_m','cant_mm','pitch_per_mille'))
        assert not r or abs(r)>=100
        assert 0<=c<=150 and (not c or r)
        signed=math.copysign(c,r)
        assert abs(signed-last_cant)<=20 and abs(p-last_pitch)<=1.20001 and abs(p)<=25
        last_cant,last_pitch=signed,p
        lon,lat=map(float,(item['longitude'],item['latitude']))
        if i:
            east+=(lon-prev_lon)*111320*math.cos(math.radians((lat+prev_lat)/2))
            north+=(lat-prev_lat)*111132
        prev_lon,prev_lat=lon,lat
        errors.append(math.hypot(x-east,y-north))
        assert abs(errors[-1]-float(item['map_error_m']))<.01
        assert abs(yaw-float(item['heading_rad']))<1e-6
        if item['rail_height_m']:
            assert abs(height-float(item['rail_height_m']))<.001
        run=25/math.hypot(1,p/1000)
        height+=run*p/1000
        if r:
            x+=r*(math.cos(yaw)-math.cos(yaw+run/r))
            y+=r*(math.sin(yaw+run/r)-math.sin(yaw))
            yaw+=run/r
        else:
            x+=run*math.sin(yaw)
            y+=run*math.cos(yaw)
    rms=math.sqrt(sum(e*e for e in errors)/len(errors))
    assert abs(rms-report['current_m']['rms'])<.01
    assert rms<report['previous_m']['rms']
    if 'Gangnam' in file.name:
        assert all(row['height_source']=='unanchored' for row in profile)
    if 'Cheongpyeong' in file.name:
        assert rms<3
        for kind in ['bridge','tunnel']:
            assert any(abs(float(row['pitch_per_mille']))>2 for row in profile if row['structure']==kind)
    print(file.stem,len(profile),round(report['previous_m']['rms'],2),round(rms,2),round(max(errors),2),max(c for r,c,p in commands.values()))

if __name__=='__main__':
    for name in ['Cheongpyeong-Chuncheon','Gangnam-Jamsil','Seoul-Suwon']+['Seoul-Suwon-'+k for k in ['regular','express','local','ktx']]:
        check(Path('..')/(name+'-v014.zip'))
