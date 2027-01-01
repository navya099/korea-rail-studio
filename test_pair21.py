"""Check the strict and simulated paths in the same browser, including UI reset."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from test_geometry import check

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--js-flags=--max-old-space-size=6500'])
    page=browser.new_page(viewport={'width':1500,'height':1060})
    page.set_default_timeout(450000)
    errors=[]
    page.on('pageerror',lambda e: (print(e),errors.append(str(e))))
    page.route('http://rail.test/',lambda req:req.fulfill(path='Rail.html',content_type='text/html; charset=utf-8'))
    page.goto('http://rail.test/')
    print(page.inner_text('#msg'))
    page.select_option('#width','25')
    page.check('#lite')
    page.click('#busan')
    print(page.inner_text('#mode21'),page.inner_text('#curveStats'))
    assert page.evaluate('!simulation21 && current.len===433028 && !current.audit.constructionWays.length')
    page.click('#toggle')
    def save(name):
        with page.expect_download() as dl: page.click('#save')
        dest=Path('..')/(name+'-v021.zip')
        dl.value.save_as(dest)
        check(dest)
    save('Cheongnyangni-Bujeon-strict')
    page.check('#simulation21')
    assert page.is_disabled('#save')
    page.click('#find')
    print(page.inner_text('#mode21'),page.inner_text('#curveStats'),page.inner_text('#msg'))
    assert page.evaluate('current.audit.constructionWays.join()==="1055326303"')
    page.click('#qa21 summary')
    page.locator('#qa21').screenshot(path='../Quality-v021.png')
    page.locator('#issues21 button').filter(has_text='공사 중').first.click()
    assert page.evaluate('editorState.i>9700 && editorState.i<9800')
    page.locator('#editor').screenshot(path='../Uiseong-v021.png')
    page.click('#swap')
    print(page.inner_text('#mode21'),page.inner_text('#msg'))
    assert page.evaluate('current.audit.constructionWays.length===2 && current.audit.opposing_m===0')
    page.click('#toggle')
    save('Bujeon-Cheongnyangni')
    assert not errors,errors
