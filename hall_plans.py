"""Build an offline station footprint comparison from the exported samples."""
import csv
import gzip
import json
import math
from pathlib import Path
from zipfile import ZipFile

rings = json.load(gzip.open('halls.gz'))
html = ['''<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>역사와 승강장 배치</title>
<style>
body{background:#102638;color:#ecf4ff;font:16px/1.6 "Malgun Gothic",sans-serif;margin:4% auto;padding:0 3%;max-width:1080px}
h1{margin:0;font-size:clamp(22px,4vw,38px)}h2{margin:28px 0 6px}small,p{color:#afc6d2}
svg{width:100%;background:#142f43;border:1px solid #486171;border-radius:10px}
label{margin-right:1.3em;white-space:nowrap}input{accent-color:#60debf}
#hall:checked~section .hall,#pads:checked~section .pads,#rail:checked~section .rail{display:none}
text{font:6px sans-serif;fill:#bacfdf}
</style><body><b style="color:#68dbc2">KOREA RAIL STUDIO　/　0.18</b>
<h1>역사와 승강장 배치</h1>
<p>노선 진행 방향 →　·　숫자는 RouteViewer 거리(m)　·　선로 중심 기준으로 투영한 모형 배치도</p>
<input type=checkbox id=hall><label for=hall style="color:#60debf">역사 숨기기</label>
<input type=checkbox id=pads><label for=pads style="color:#ffcf7b">승강장 숨기기</label>
<input type=checkbox id=rail><label for=rail>선로 숨기기</label>''']


def delta(a,b):
    return ((b[0]-a[0])*111320*math.cos(math.radians((a[1]+b[1])/2)),(b[1]-a[1])*111132)


def polygon(points):
    return '<polygon points="'+' '.join(f'{s:.2f},{x:.2f}' for s,x in points)+'"/>'


for name,sample,origin,ref in [('서울','Seoul-Yeongdeungpo',250,-7307085),
                              ('용산','Seoul-Yeongdeungpo',2975,210309806),
                              ('청량리','Cheongnyangni-Hoegi',250,330258689)]:
    with ZipFile('../'+sample+'-v018.zip') as z:
        def rows(key):
            return csv.DictReader(z.read(key+'.csv').decode('utf-8-sig').splitlines())
        path=[(float(p['longitude']),float(p['latitude'])) for p in rows('profile')]
        i=(origin-250)//25
        theta=math.atan2(*delta(path[max(0,i-1)],path[i+1]))
        sin,cos=math.sin(theta),math.cos(theta)
        kind='relation' if ref<0 else 'way'
        html.append(f'<section><h2>{name}역　<small>OSM {kind} {abs(ref)}</small></h2>')
        html.append('<svg viewBox="-300 -160 700 340"><g stroke="#344d61" stroke-width=".55">')
        for d in range(-300,401,50):
            html.append(f'<path d="M{d},-160v320"/>')
        html.append('</g><g class="rail" stroke="#c8d7e1" stroke-width=".9">')
        for p in rows('alignment'):
            a=float(p['route_m'])-origin
            b=a+float(p['length_m'])
            if b>=-300 and a<=400:
                html.append(f'<path d="M{a},{p["start_x_m"]}L{b},{p["end_x_m"]}"/>')
        html.append(f'<path d="M{max(-origin,-300)},0H400" stroke="white" stroke-width="1.8"/></g>')
        html.append('<g class="pads" fill="#ffcf7b">')
        for p in rows('platform_geometry'):
            if p['station']!=name:
                continue
            a,b=[float(p[k])-origin for k in ('start_m','end_m')]
            u,v,w,x=[float(p[k]) for k in ('left_m','right_m','left_end_m','right_end_m')]
            html.append(polygon([(a,u),(a,v),(b,x),(b,w)]))
        html.append('</g><g class="hall" stroke="#60debf" fill="#60debf" fill-opacity=".18" stroke-width="1.4">')
        for key,_,_,_,pts in rings:
            if key==ref:
                html.append(polygon((x*sin+y*cos,x*cos-y*sin) for x,y in (delta(path[i],p) for p in pts)))
        html.append('</g>')
        for d in range(-250,400,50):
            html.append(f'<text x="{d}" y="171" text-anchor="middle">{d+origin}</text>')
        html.append('</svg></section>')
html.append('<p>© OpenStreetMap contributors · ODbL 1.0　|　역사 외곽선과 배선은 지도 기반이며 일부 승강장과 선로 연장부는 추정값입니다.</p></body></html>')
Path('../Station-Plans-v018.html').write_text('\n'.join(html))
