from playwright.sync_api import sync_playwright
from pathlib import Path
import zipfile,re
def get_map(z,objects,i):
 return z.read(next(k for k in objects if k.endswith('/map'+str(i)+'.csv')))
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page()
 page.on('pageerror',lambda e:print(e,flush=True))
 page.set_default_timeout(360000)
 page.set_content(Path('Rail.html').read_text())
 print(page.inner_text('#msg'),page.inner_text('#trackStatus'),flush=True)
 assert page.is_enabled('#save')
 page.set_default_timeout(360000)
 for i in range(2):
  if i:
   page.select_option('#line',label='서울지하철 2호선')
   page.fill('#from','강남');page.fill('#to','잠실');page.click('#find');page.click('#toggle')
  if i==0:
   page.select_option('#trackStation',value='2975')
   assert '16선' in page.inner_text('#trackStatus')
   page.locator('#layoutPanel').screenshot(path='../v015-FreePlan.png')
  with page.expect_download() as dl:page.click('#save')
  path=['../Seoul-Suwon-v015.zip','../Gangnam-Jamsil-v015.zip'][i]
  dl.value.save_as(path)
  z=zipfile.ZipFile(path);assert not z.testzip()
  route=z.read(next(x for x in z.NameToInfo if '/Route/' in x)).decode('utf-8-sig')
  refs=re.findall(r'\) (KR.*?\.csv)',route)
  for ref in refs:assert 'Railway/Object/'+ref.replace(chr(92),'/') in z.NameToInfo
  print(len(refs),route.count('.Stop '),len(route),route[route.index('With Track'):][:400])
  assert route.count('.Stop ')==[23,2][i]
  assert max(map(int,re.findall(r'\.FreeObj 0;(\d+)',route)))==len(refs)-7
  active=set()
  for line in route.split('With Track')[1].splitlines():
   for cmd,idx in re.findall(r'\.(RailStart|RailEnd|Rail) (\d+);',line):
    if cmd=='RailStart':
     assert idx not in active
     active.add(idx)
    elif cmd=='RailEnd':active.remove(idx)
    else:assert idx in active
  assert not active
  distances=list(map(int,re.findall(r'^([0-9]+),',route,re.M)))
  assert sorted(set(distances))==distances
  objects=[k for k in z.NameToInfo if '/Object/' in k and k.endswith('.csv')]
  for k in objects:
   text=z.read(k).decode('utf-8-sig')
   assert 'NaN' not in text
   for png in re.findall('LoadTexture,([^\\r\\n]+)',text):
    assert k.rsplit('/',1)[0]+'/'+png in z.NameToInfo,png
  assert ('urban_' in route)==(i==0)
  assert ('.RailStart ' in route)
  assert 'alignment.csv' in z.NameToInfo
  geo=z.read('platform_geometry.csv').decode('utf-8-sig')
  assert 'polygon' in geo
  if not i:
   print(z.read('platforms.csv').decode('utf-8-sig'))
   assert '서울,458500952' in geo and '용산,458500957' in geo
   assert '용산,2975,-1,polygon,7,' in z.read('platforms.csv').decode('utf-8-sig')
  if i==0:
   assert 'city.csv' in z.NameToInfo and 'streets.csv' in z.NameToInfo
   assert any('LoadTexture,city_' in z.read(k).decode() for k in objects if '/cityBlock' in k)
   assert 'screenL' in route and '.Background(0)' in route
   assert 'sky.jpg' in route
   assert b'river.jpg' in get_map(z,objects,170)
   page.uncheck('#roads')
   page.uncheck('#water')
   page.uncheck('#sky')
   page.select_option('#screen',value='off')
   page.check('#lite')
   page.select_option('#arrangement',value='single')
   page.uncheck('#wire')
   page.select_option('#bed',value='slab')
   page.uncheck('#detail')
   page.uncheck('#scene')
   with page.expect_download() as small:page.click('#save')
   with zipfile.ZipFile(small.value.path()) as lite:
    assert not any(re.search(r'/(grove|urban|rural|wall|cabinet)',n) for n in lite.namelist())
    csv=lite.read(next(k for k in lite.namelist() if '/Route/' in k)).decode()
    assert '.RailType 0;1' in csv and '.RailType 1;' not in csv and 'span0.csv' not in csv
    assert len(lite.read(next(k for k in lite.namelist() if k.endswith('/rail.csv'))))<len(z.read(next(k for k in objects if k.endswith('/rail.csv'))))
    assert 'screenL' not in csv and '.Background(' not in csv and 'map1.csv' not in csv
   page.check('#roads')
   page.check('#water')
   page.check('#sky')
   page.select_option('#screen',value='auto')
   page.uncheck('#lite')
   page.select_option('#arrangement',value='map')
   page.check('#wire')
   page.select_option('#bed',value='auto')
   page.check('#detail')
   page.check('#scene')

  def get(name):
   return z.read(next(k for k in objects if k.endswith('/'+name+'.csv'))).decode('utf-8-sig')
  assert get('rail').count('LoadTexture,tie.jpg')==40
  for key in ['rail','concrete']:
   track=get(key)
   for x in [-.7175,.7175]:
    assert any(abs(float(v)-x)<1e-6 for v in re.findall(r'AddVertex,([^,]+),0,0\r',track))
  assert '.RailType 0;'+str(i) in route
  for j in range(4):
   prefix='rigid' if i else 'span'
   def ends(j,z):
    vertices=re.findall(r'AddVertex,([^,]+),([^,]+),([^\r]+)\r',get(prefix+str(j)))
    return {(round(float(a),4),round(float(b),4)) for a,b,c in vertices if float(c)==z and abs(float(b)-5.2)<.012}
   assert ends(j,25)==ends((j+1)%4,0) and len(ends(j,25))==4

 page.select_option('#line',label='경춘선')
 page.fill('#from','청평');page.fill('#to','춘천');page.click('#find')
 print(page.inner_text('#msg'),page.inner_text('#summary'),flush=True)
 assert page.is_enabled('#save')
 with page.expect_download() as dl:page.click('#save')
 dl.value.save_as('../Cheongpyeong-Chuncheon-v015.zip')
 with zipfile.ZipFile(dl.value.path()) as z:
  assert not z.testzip()
  panels=[z.read(k) for k in z.NameToInfo if '/map' in k]
  for name in (b'forest.jpg',b'asphalt',b'river.jpg'):
   print(name,sum(name in b for b in panels))
   assert any(name in b for b in panels)
