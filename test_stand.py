"""Isolated RouteViewer test for the five aspect models. No operational route."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import re
root=Path('..')
with ZipFile(root/'Seoul-Suwon-regular-v016.zip') as src,ZipFile(root/'Signal-Test-v016.zip','w',ZIP_DEFLATED) as z:
 names={p.split('/')[-1]:p for p in src.namelist() if '/Object/' in p}
 queue=['kr.animated','ground.csv','rail.csv','mast4_18.csv','sky.jpg']+[f'krLamp{i}.csv' for i in range(5)]
 seen=set()
 while queue:
  name=queue.pop()
  if name in seen:continue
  seen.add(name)
  data=src.read(names[name])
  z.writestr('Railway/Object/Test011/'+name,data)
  if name.endswith('.csv'):queue.extend(re.findall(r'LoadTexture,([^\r\n]+)',data.decode('utf-8-sig')))
 route=r'''With Route
.Comment Signal aspect test (not for driving)
.Gauge 1435
Signal(30).Load Test011\kr.animated
With Texture
.Background(0) Test011\sky.jpg
.Background(0).X 1
.Background(0).Aspect 0
With Structure
.Rail(0) Test011\rail.csv
.Ground(0) Test011\ground.csv
.FreeObj(0) Test011\mast4_18.csv
With Track
0,.Ground 0,.Height 0.5,.Back 0
75,.Sta Test;S;;0;N
250,.Stop 1
'''
 for i,x in enumerate([-4,-2,0,2,4]):
  aspects=';'.join(map(str,range(i+1)))
  route+=f'{262+i*.15:.2f},.Section {aspects},.SigF 30;0;{x};4.18,.FreeObj 0;0;{x};0;0\n'
 route+='500,.Limit 80;0\n'
 z.writestr('Railway/Route/Signal-Test.csv',route.replace('\n','\r\n').encode('utf-8-sig'))
 z.writestr('README.txt','RouteViewer 전용 5현시 점등 시험대. 주행 금지. 250 m에서 왼쪽부터 정지, 경계, 주의, 감속, 진행. 다섯 폐색의 최고 현시를 별도로 제한한 시험 노선입니다.'.encode('utf-8-sig'))
