from playwright.sync_api import sync_playwright
from pathlib import Path
import zipfile,re
def get_map(z,objects,i):
 return z.read(next(k for k in objects if k.endswith('/map'+str(i)+'.csv')))
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page()
 page.on('pageerror',lambda e:print(e,flush=True))
 page.set_default_timeout(120000)
 page.set_content(Path('Rail.html').read_text())
 print(page.inner_text('#msg'),page.inner_text('#trackStatus'),flush=True)
 assert page.is_enabled('#save')
 page.set_default_timeout(120000)
 for kind in ['regular','local','express','ktx']:
  page.select_option('#pattern',kind)
  lamps=dict(regular='5',local='3',express='4',ktx='5')[kind]
  page.select_option('#aspect',lamps)
  page.set_checked('#slope',kind=='regular')
  page.select_option('#interval','180' if kind=='express' else '0')
  print(kind,page.inner_text('#via'),page.inner_text('#clearance'),page.inner_text('#msg'))
  assert page.is_enabled('#save')
  if kind=='local':
   page.select_option('#trackStation',index=2)
   page.locator('#layoutPanel').screenshot(path='../v010-Plan.png')
  with page.expect_download() as dl:page.click('#save')
  dl.value.save_as('../Seoul-Suwon-'+kind+'-v010.zip')
  with zipfile.ZipFile(dl.value.path()) as z:
   assert not z.testzip()
   route=z.read(next(n for n in z.namelist() if '/Route/' in n)).decode()
   assert route.count('.Stop ')==dict(regular=3,local=23,express=8,ktx=3)[kind]
   assert all(row.split(',')[3] in ['1','-1'] for row in z.read('operation.csv').decode().splitlines() if ',stop,' in row)
   assert route.count('.Section ')==route.count('.SigF ')>20
   assert '.Tr 1;0;-1' in route
   assert ('.RunInterval 180' in route)==(kind=='express')
   assert '08.0000' in route
   assert z.read('timetable.csv').decode().count('\n')==route.count('.Stop ')
   assert z.read('signals.csv').decode().count('출발')==route.count('.Stop ')
   animated=next(f for f in z.namelist() if f.endswith('.animated'))
   states=z.read(animated).decode().split('States = ')[1].splitlines()[0].split(', ')
   assert len(set(states))==int(lamps)
   for state in states:assert animated.rsplit('/',1)[0]+'/'+state in z.namelist()
   assert 'running_path.csv' in z.namelist()
   for ref in re.findall(r'\) (KR.*?\.csv)',route):assert 'Railway/Object/'+ref.replace(chr(92),'/') in z.namelist()
   for f in z.namelist():
    if '/Object/' in f and f.endswith('.csv'):
     data=z.read(f).decode()
     assert 'NaN' not in data
     for name in re.findall('LoadTexture,([^\\r\\n]+)',data):assert f.rsplit('/',1)[0]+'/'+name in z.namelist()
 page.select_option('#pattern','regular')
 page.select_option('#trackStation',index=2)
 page.click('#choices')
 page.locator('#candidates button').first.click()
 assert '진입선 변경' in page.inner_text('#serviceHint')
 assert page.locator('#stops input:checked').count()==3
 for kind in ['regular','express','local']:
  page.select_option('#pattern',kind)
  page.click('#swap')
  assert page.is_enabled('#save') and '수원 → 서울' in page.inner_text('#title')
  lamps=dict(regular='5',local='3',express='4',ktx='5')[kind]
  page.select_option('#aspect',lamps)
  page.set_checked('#slope',kind=='regular')
  page.select_option('#interval','180' if kind=='express' else '0')
  print(kind,page.inner_text('#via'))
