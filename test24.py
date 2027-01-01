"""Offline viewer regression. No real VWorld imagery is stored or served."""
import io
import json
import math
import struct
import tempfile
from pathlib import Path
from http.server import BaseHTTPRequestHandler, HTTPServer
import threading

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright


def pixel(lon, lat, z):
    size = 256 << z
    return ((lon + 180) / 360 * size,
            (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * size)


def grid(w, h, label):
    im = Image.new('RGB', (w,h), '#244659')
    g = ImageDraw.Draw(im)
    g.rectangle((0,0,w-1,h-1),outline='#557282')
    for x in range(0,w,64):
        for y in range(0,h,64):
            g.line((x-3,y,x+3,y),fill='#588396')
            g.line((x,y-3,x,y+3),fill='#588396')
    g.text((12,12),'TEST GRID  /  '+label,fill='#b0cdd9')
    buf = io.BytesIO()
    im.save(buf,format='PNG')
    return buf.getvalue()


class App(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path!='/':
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type','text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(Path('Rail.html').read_bytes())


with tempfile.TemporaryDirectory() as tmp, HTTPServer(('127.0.0.1',0),App) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--js-flags=--max-old-space-size=6500'])
    p=b.new_page(viewport={'width':1520,'height':1080})
    p.set_default_timeout(90000)
    errors=[]
    urls=[]
    p.on('pageerror',lambda e:errors.append(str(e)))

    def tile(req):
        url=req.request.url
        urls.append(url)
        z,x,y=url.split('/')[-3:]
        req.fulfill(status=200,content_type='image/png',body=grid(256,256,f"{z}   {x}   {y.split('.')[0]}"))

    p.route('https://xdworld.vworld.kr/**',tile)
    p.goto('http://127.0.0.1:%s/'%server.server_port)
    p.select_option('#line',label='동해선')
    p.fill('#from','부전 · 동해선')
    p.fill('#to','강릉 · 경강선')
    p.click('#find')
    assert not urls
    coords=p.evaluate('current.path.map(o=>o.p.slice(0,2))')
    assert len(coords)==14572
    diffs=p.evaluate("""()=>[12,16,18,19].map(z=>Math.max(...current.path.map(o=>dist(o.p,lonlat24(world24(o.p,z),z)))))""")
    assert max(diffs)<1e-6
    p.click('#open24')

    def ready():
        p.wait_for_function("""()=>{let a=document.querySelector('#status24').textContent.match(/(\\d+) \\/ (\\d+)장/);return a&&+a[1]>0&&a[1]===a[2]}""")
    ready()
    x,y=pixel(*coords[0],18)
    assert any(url.endswith(f'/18/{int(x//256)}/{int(y//256)}.jpeg') for url in urls)
    print('offline test tiles',len(urls),p.inner_text('#status24'))
    p.locator('#atlas24').screenshot(path='../XYZ-test-v024.png')
    p.click('#in24')
    p.wait_for_timeout(350)
    ready()
    assert '/19/' in urls[-1]
    p.select_option('#base24','Base')
    p.wait_for_timeout(350)
    ready()
    assert '/Base/' in urls[-1] and urls[-1].endswith('.png')
    p.select_option('#base24','off')
    p.wait_for_timeout(400)
    n=len(urls)
    counts={}
    for station in ['부전','경주','포항','삼척','강릉']:
        val=p.evaluate("s=>String(current.list.find(t=>t.name===s).s)",station)
        p.select_option('#station24',value=val)
        p.wait_for_timeout(250)
        counts[station]=p.inner_text('#legend24').splitlines()
        assert p.input_value('#at24')==p.input_value('#profileAt')
    p.uncheck('#layer24_0')
    p.check('#layer24_0')
    p.fill('#at24','0')
    p.press('#at24','Enter')
    p.wait_for_timeout(300)
    initial=p.inner_text('#coords24')
    p.locator('#rails24').hover()
    p.mouse.down()
    p.mouse.move(540,460,steps=4)
    p.mouse.up()
    p.wait_for_timeout(300)
    assert initial!=p.inner_text('#coords24')
    p.click('#home24')
    p.wait_for_timeout(300)
    assert initial==p.inner_text('#coords24')
    p.select_option('#base24','local')
    root=Path(tmp)
    filename=root/'tiles'/'19'/str(int(x*2//256))/(str(int(y*2//256))+'.png')
    filename.parent.mkdir(parents=True)
    filename.write_bytes(grid(256,256,'LOCAL'))
    p.set_input_files('#folder24',str(root/'tiles'))
    p.wait_for_timeout(600)
    assert '1 / ' in p.inner_text('#status24')
    p.select_option('#base24','segment')
    header=bytearray(100)
    struct.pack_into('>i',header,0,9994)
    struct.pack_into('<dddd',header,36,1141800,1686300,1142200,1686700)
    (root/'segment_1.shp').write_bytes(header)
    sw,ne=p.evaluate('()=>[from5179_24(1141800,1686300),from5179_24(1142200,1686700)]')
    l,d=map(int,pixel(*sw,18))
    r,t=map(int,pixel(*ne,18))
    (root/'segment_1.png').write_bytes(grid(r-l,d-t,'QGIS'))
    p.set_input_files('#input24',[str(root/'segment_1.png'),str(root/'segment_1.shp')])
    p.wait_for_function("document.querySelector('#status24').textContent.includes('segment_1.png')")
    assert p.input_value('#zoom24')=='18'
    assert len(urls)==n
    p.click('#edit24')
    assert p.evaluate('document.querySelector("#editor").open')
    assert not errors,errors
    print('Passed',counts,diffs)
    Path('../Checks-v024.json').write_text(json.dumps(dict(samples=len(coords),roundtrip_m=diffs,zoom=[12,16,18,19],test_grid_requests=n,segments_z19=counts),ensure_ascii=False,indent=2))
    b.close()
    server.shutdown()
