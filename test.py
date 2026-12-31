from playwright.sync_api import sync_playwright
from pathlib import Path
import zipfile,re
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page()
 page.on('pageerror',lambda e:print(e,flush=True))
 page.set_content(Path('Rail.html').read_text())
 print(page.inner_text('body')[:550],flush=True)
 page.set_default_timeout(12000)
 for i in range(2):
  if i:
   page.select_option('#line',label='서울지하철 2호선')
   page.fill('#from','강남');page.fill('#to','잠실');page.click('#find');page.click('#toggle')
  with page.expect_download() as dl:page.click('#save')
  path=['../Seoul-Suwon-v02.zip','../Gangnam-Jamsil-v02.zip'][i]
  dl.value.save_as(path)
  z=zipfile.ZipFile(path);assert not z.testzip()
  route=z.read(next(x for x in z.namelist() if '/Route/' in x)).decode('utf-8-sig')
  refs=re.findall(r'\) (KR.*?\.csv)',route)
  for ref in refs:assert 'Railway/Object/'+ref.replace(chr(92),'/') in z.namelist()
  print(len(refs),route.count('.Stop '),len(route),route[route.index('With Track'):][:400])
  assert route.count('.Stop ')==[23,2][i]
  assert max(map(int,re.findall(r'\.FreeObj 0;(\d+)',route)))==len(refs)-3
  distances=list(map(int,re.findall(r'^([0-9]+),',route,re.M)))
  assert sorted(set(distances))==distances
  objects=[k for k in z.namelist() if '/Object/' in k and k.endswith('.csv')]
  for k in objects:
   text=z.read(k).decode('utf-8-sig')
   assert 'NaN' not in text
   for png in re.findall('LoadTexture,([^\\r\\n]+)',text):
    assert k.rsplit('/',1)[0]+'/'+png in z.namelist(),png
  assert ('urban.csv' in route)==(i==0)
  assert ('grove0.csv' in route)==(i==0)
  if i==0:
   assert 'SetTextureCoordinates,0,0,4\r' in z.read(next(k for k in objects if '_32_' in k and '/b' in k)).decode()
   page.uncheck('#detail')
   page.uncheck('#scene')
   with page.expect_download() as small:page.click('#save')
   with zipfile.ZipFile(small.value.path()) as lite:
    assert not any(re.search(r'/(grove|urban|rural|wall|cabinet)',n) for n in lite.namelist())
   page.check('#detail')
   page.check('#scene')
