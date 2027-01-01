"""Exercise the actual route builder, export and independently integrate its track commands."""
import json,zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from test_geometry import check

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--js-flags=--max-old-space-size=6500'])
    page=browser.new_page(viewport={"width":1500,"height":1050})
    page.set_default_timeout(900000)
    page.on('pageerror',lambda e:print(e,flush=True))
    page.set_content(Path('Rail.html').read_text())
    print(page.inner_text('#msg'),page.inner_text('#summary'))
    page.select_option('#width',value='25')
    page.check('#lite')
    page.click("#addLeg")
    page.select_option("#legs select",label="동해선")
    page.click("#addLeg")
    page.locator("#legs select").last.select_option(label="경부선")
    assert page.evaluate("itinerary().map(i=>lines[i]).join('/')")=="경부선/동해선/경부선"
    page.locator("#legs button").last.click()
    page.check("#simulation21")
    page.click('#busan')
    print(page.inner_text('#msg'),page.inner_text('#summary'),page.inner_text('#curveStats'))
    assert page.is_enabled('#save')
    audit=page.evaluate("current.audit")
    print(audit['checks'],audit['opposing_m'])
    assert audit['ordered']==['중앙선','동해선'] and 322000<audit['junction_m']<324000
    assert audit['opposing_m']==0 and abs(audit['checks'][-1]['delta_m'])<500
    assert not any(i['line'] in ['경부고속선','건천연결선'] for i in audit['changes'])
    assert all(t["route_m"] is not None for t in audit["checks"])
    page.click('#toggle')
    page.locator('#audit summary').click()
    page.locator('#map').screenshot(path='../Route-v021.png')
    page.locator('#geometryPanel').screenshot(path='../Profile-v021.png')
    with page.expect_download(timeout=900000) as dl:page.click('#save')
    path=Path('../Cheongnyangni-Bujeon-v021.zip')
    dl.value.save_as(path)
    with zipfile.ZipFile(path) as z:
        assert not z.testzip()
        assert json.loads(z.read('routing.json').decode('utf-8-sig'))==audit
        fit=json.loads(z.read('fit.json').decode('utf-8-sig'))
        print(fit)
        assert fit['minimum_radius_clips']==0
    check(path)
    with zipfile.ZipFile(path) as z:
        junctions=z.read("junctions.csv").decode("utf-8-sig").splitlines()[1:]
        assert any(abs(float(line.split(",")[0])-audit["junction_m"]-250)<2 and float(line.split(",")[1])==0 for line in junctions)
    page.click('#swap')
    print(page.inner_text('#msg'),page.inner_text('#audit'))
    assert page.is_enabled('#save') and page.evaluate("current.audit.ordered.join('/')==='동해선/중앙선' && current.audit.junction_m>109000 && current.audit.opposing_m===0")
