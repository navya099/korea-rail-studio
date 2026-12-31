"""Build a self-contained comparison from the exported example ZIPs."""
from pathlib import Path
import csv,io,zipfile,html
root=Path('..')
data={}
for kind,label in [('regular','일반열차'),('local','1호선 완행'),('express','천안급행'),('ktx','KTX')]:
 with zipfile.ZipFile(root/f'Seoul-Suwon-{kind}-v016.zip') as z:
  data[label]=list(csv.DictReader(io.StringIO(z.read('operation.csv').decode('utf-8-sig'))))
doc="""<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>서울 → 수원 운행선 비교</title>
<style>
body{font:15px/1.6 "Malgun Gothic",sans-serif;background:#eff4f6;color:#123047;margin:0 auto;max-width:1000px;padding:24px}
h1{margin:5px 0;font-size:28px}b{color:#04756d;letter-spacing:.8px}p{color:#4a6277}div{overflow:auto;max-height:72vh;border-radius:12px}table{border-spacing:0;width:100%;white-space:nowrap;text-align:left;background:white}
th,td{padding:9px 16px;border-bottom:1px solid #dbe6eb}th{position:sticky;top:0;background:#123047;color:white;z-index:1}td:first-child,th:first-child{position:sticky;left:0;background:#e2eef3;color:#123047;font-weight:bold}th:first-child{z-index:2}
small{font-size:12px;display:block;font-weight:normal;opacity:.86}td{font-variant-numeric:tabular-nums;color:#00665e}td.pass{color:#718599}td.partial{background:#fff1da;color:#8f4800}tr:hover td{box-shadow:inset 0 0 0 1px #91beb9}
@media print{div{overflow:visible;max-height:none}body{padding:0;font-size:11px}td,th{padding:3px 5px}small{font-size:10px}}
</style>
<b>KOREA RAIL STUDIO　/　0.16</b><h1>서울 → 수원 운행선 비교</h1>
<p>하행 예제의 RouteViewer 정차 위치와 문 열림 방향입니다. 주황색 칸은 모형의 승강장 접면이 기본 편성보다 짧은 역입니다.</p>
<div><table><thead><tr><th>역명</th>"""
for label,rows in data.items():
 count=sum(r['action']=='stop' for r in rows)
 doc+=f'<th>{label}<small>{count}개 역 정차 · {rows[0]["train_m"]} m 편성</small></th>'
doc+='</tr></thead><tbody>'
for group in zip(*data.values(),strict=True):
 assert len(set(r['station'] for r in group))==1
 doc+='<tr><td>'+html.escape(group[0]['station'])+'</td>'
 for r in group:
  if r['action']=='pass':doc+='<td class="pass">통과</td>';continue
  ref=html.escape(r['platform_ref'].replace(';','·'))+'번' if r['platform_ref'] else '번호 미상'
  side={'-1':'왼쪽','1':'오른쪽','0':'미확인'}[r['door']]
  doc+=f'<td class="{r["fit"]}">{int(r["stop_m"]):,} m · {side}<small>{ref} / 접면 {r["usable_m"]} m</small></td>'
 doc+='</tr>'
doc+='</tbody></table></div><p>승강장 번호는 지도 도형에 등록된 번호입니다. 각 면의 배정과 실제 운행 시각표는 확인되지 않았습니다. 위치는 노선별로 다릅니다.</p><small>© OpenStreetMap contributors · ODbL 1.0 · <a href="https://www.openstreetmap.org/copyright">데이터 출처</a></small></html>'
(root/'Service-Comparison-v016.html').write_text(doc)
