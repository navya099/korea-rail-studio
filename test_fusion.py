"""End-to-end smoke test with three user-selected source files."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1470,'height':1080})
    page.set_default_timeout(240000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content(Path('Rail.html').read_text())
    page.click('#editor summary')
    assert page.evaluate('pack20.length===0')
    assert len(sys.argv)==4, "KMZ, VWorld ZIP, NGII ZIP required"
    for i,name in enumerate(sys.argv[1:]):
        page.set_input_files('#inputRef'+str(i),name)
        page.wait_for_function("i=>!['미로드','읽는 중…'].includes(document.querySelector('#refStatus'+i).textContent)",arg=i)
        assert page.evaluate("i=>pack20.some(([k])=>[0,1,2][i]===k)",i),page.inner_text('#refStatus'+str(i))
    page.click('#busan')
    page.evaluate('jump19(322825)')
    print(page.inner_text('#info20'))
    page.locator('#editor').screenshot(path='../Editor-v020.png')
    print(page.evaluate('current.fused20.filter(v=>v.kind>=0).length'))
    page.fill('#editEnd','433050')
    page.select_option('#src20','5')
    page.click('#set20')
    assert page.evaluate('current.fused20.every(v=>v.kind===-1)')
    with page.expect_download() as dl: page.click('#project19')
    file=dl.value.path()
    page.click('#reset20')
    assert page.evaluate('current.fused20.some(v=>v.kind>=0)')
    page.set_input_files('#source19',{'name':'test.json','mimeType':'application/json','buffer':file.read_bytes()})
    page.wait_for_function('current.sourceRules.length===1')
    assert page.evaluate('current.fused20.every(v=>v.kind===-1)')
    page.click('#reset20')
    page.click('#sample19')
    page.check('#lite')
    page.select_option('#width','25')
    with page.expect_download() as dl:page.click('#save')
    dl.value.save_as('../Moryang-v020.zip')
    assert not errors,errors
    print('OK')
