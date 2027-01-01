"""Export Bujeon to Gangneung using the packaged interface. Optional version argument for baseline."""
from http.server import BaseHTTPRequestHandler,HTTPServer
from pathlib import Path
import sys, threading,zipfile,json
from playwright.sync_api import sync_playwright
from test_geometry import check

html=Path("Rail.html").read_bytes()
class App(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path!='/':
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type','text/html; charset=utf-8')
        self.send_header('Content-Length',str(len(html)))
        self.end_headers()
        self.wfile.write(html)

version=sys.argv[1] if len(sys.argv)>1 else '023'
assert ('0.'+version[1:]+'</span>').encode() in html
with HTTPServer(('127.0.0.1',0),App) as server,sync_playwright() as pw:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--js-flags=--max-old-space-size=6500'])
    page=browser.new_page(viewport={'width':1520,'height':1080})
    page.set_default_timeout(450000)
    errors=[]
    page.on('pageerror',lambda e:(errors.append(str(e)),print(e)))
    page.goto('http://127.0.0.1:%s/'%server.server_port)
    for route,start,end,line in [('Bujeon','부전','강릉','동해선')]:
        page.select_option('#line',label=line)
        page.fill('#from',start+' · '+line)
        page.fill('#to',end+' · 경강선')
        page.select_option('#width','25')
        page.check('#lite')
        page.click('#find')
        print(route,page.inner_text('#msg'),page.inner_text('#summary'),page.inner_text('#curveStats'),flush=True)
        assert page.is_enabled('#save')
        print(page.inner_text('#fitError'))
        assert page.evaluate('current.audit.opposing_m===0')
        page.locator('#geometryPanel').screenshot(path=f'../{route}-profile-v{version}.png')
        with page.expect_download() as dl:
            page.click('#save')
            page.wait_for_function('!document.querySelector("#save").disabled')
            assert "ZIP 생성 완료" in page.inner_text("#result"),page.inner_text("#result")
        path=Path(f'../{route}-v{version}.zip')
        dl.value.save_as(path)
        with zipfile.ZipFile(path) as z:
            assert not z.testzip()
            assert json.loads(z.read('fit.json').decode('utf-8-sig'))['minimum_radius_clips']==0
        check(path)
    assert not errors,errors
    server.shutdown()
