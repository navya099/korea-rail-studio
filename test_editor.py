"""Browser round trip. Optional first argument is a local KMZ for visual inspection."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import csv,json,zipfile,sys

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=browser.new_page(viewport={'width':1540,'height':1100})
    p.set_default_timeout(180000)
    errors=[]
    p.on('pageerror',lambda e:(errors.append(str(e)),print(e)))
    p.set_content(Path('Rail.html').read_text())
    print(p.inner_text('#msg'),p.inner_text('#summary'))
    assert p.is_enabled('#save')
    p.click('#editor summary')
    def load(data,name):
        p.set_input_files('#source19',{'name':name,'mimeType':'text/plain','buffer':data})
        p.wait_for_function("document.querySelector('#status19').textContent!==''")
    def download(button,path):
        with p.expect_download() as dl:p.click(button)
        dl.value.save_as(path)
    p.click('#railMap',position=p.evaluate('()=>({x:railMap.clientWidth/2+7,y:railMap.clientHeight/2})'))
    print(p.inner_text('#pinInfo'))
    p.click('#useRail')
    print(p.inner_text('#status19'))
    assert p.evaluate('current.pins.length')==1
    p.click('#undo19')
    assert p.evaluate('current.pins.length')==0
    p.click('#busan')
    assert p.evaluate('current.len')==433028
    p.fill('#alignAt','322825');p.press('#alignAt','Enter')
    if len(sys.argv)>1:
        p.set_input_files('#kmlFile',sys.argv[1])
        p.wait_for_function("document.querySelector('#kmFolder').options.length>1")
        print(p.inner_text('#kmStats'),p.inner_text('#kmNear'))
        folder='Path / ASIA / ROK / 영업 / 국철 / 간선 / 한국철도공사 / 동해선'
        if folder not in p.locator('#kmFolder option').evaluate_all('options=>options.map(o=>o.value)'):
            folder='Path / ROK / 국철 / 기존선 / 동해선'
        p.select_option('#kmFolder',value=folder)
        print(p.inner_text('#kmNear'))
        p.locator('#editor').screenshot(path='../Editor-v019.png')
    p.click('#sample19')
    assert p.evaluate('current.len')==2414
    p.select_option('#width',value='25')
    p.check('#lite')
    p.fill('#editStart','1125');p.fill('#editEnd','1325')
    p.fill('#editR','-2611');p.fill('#editP','7')
    p.click('#apply19')
    print(p.inner_text('#status19'),p.inner_text('#impact19'))
    assert p.evaluate("editorState.rows[48].radius===-2611 && editorState.rows[48].pitch===7 && editorState.rows[45].spiral")
    download('#project19','../Demo-v019.json')
    download('#csv19','../Demo-v019.csv')
    p.click('#clear19')
    assert not p.evaluate('current.edits.length')
    load(Path('../Demo-v019.json').read_bytes(),'project.json')
    assert p.evaluate('current.edits[0].pitch===7')
    load(Path('../Demo-v019.csv').read_bytes().replace(b'-2611',b'99'),'invalid.csv')
    assert p.evaluate('current.edits[0].radius===-2611')
    p.click('#clear19')
    load(Path('../Demo-v019.csv').read_bytes(),'example.csv')
    assert p.evaluate('current.edits[0].radius===-2611')
    p.locator('#editor').screenshot(path='../Detail-v019.png')
    path='../Moryang-v019.zip'
    download('#save',path)
    with zipfile.ZipFile(path) as z:
        assert not z.testzip()
        rows=list(csv.DictReader(z.read('profile.csv').decode('utf-8-sig').splitlines()))
        assert float(rows[48]['radius_m'])==-2611 and float(rows[48]['pitch_per_mille'])==7
        route=z.read(next(k for k in z.namelist() if '/Route/' in k)).decode('utf-8-sig')
        assert any(s.startswith('1450,') and '.Curve -2611;' in s and '.Pitch 7,' in s+',' for s in route.splitlines())
        assert json.loads(z.read('alignment-project.json').decode('utf-8-sig'))==json.loads(Path('../Demo-v019.json').read_text())
        print('curve:',[row['radius_m'] for row in rows[44:54]])
    assert not errors,errors
