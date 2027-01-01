"""Offline Chromium test. Render artificial rail pairs +0.60 m on the real route."""
import json
import tempfile
from pathlib import Path
from http.server import BaseHTTPRequestHandler, HTTPServer
import threading

from playwright.sync_api import sync_playwright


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
    p.on('pageerror',lambda e:errors.append(str(e)))

    p.route("https://xdworld.vworld.kr/**", lambda r: r.abort())
    p.goto('http://127.0.0.1:%s/'%server.server_port)
    p.select_option('#line',label='동해선')
    p.fill('#from','부전 · 동해선')
    p.fill('#to','강릉 · 경강선')
    p.click('#find')

    p.set_default_timeout(125000)
    p.evaluate('''async()=>{
      const r=current
      let start=r.block25.findIndex((b,i)=>i>25&&!r.block25.slice(i,i+35).some(Boolean))
      jump19((start+17)*25)
      const tiles=new Map()
      for(let i=start;i<start+35;i++){
        const pt=strip25(r.path[i],19),[x,y]=pt(0,0)
        for(let a=Math.floor((x-55)/256);a<=Math.floor((x+55)/256);a++)
        for(let b=Math.floor((y-55)/256);b<=Math.floor((y+55)/256);b++){
         const id='19/'+a+'/'+b+'.png'
         if(!tiles.has(id)){
          let c=document.createElement("canvas");c.width=c.height=256
          const g=c.getContext("2d");g.fillStyle="#aaa";g.fillRect(0,0,256,256);tiles.set(id,g)
         }
         const g=tiles.get(id)
         for(let d of [-.72,.72]){
          g.lineWidth=1.7;g.beginPath();g.moveTo(...pt(-11,d+.6).map((v,k)=>v-256*[a,b][k]));g.lineTo(...pt(11,d+.6).map((v,k)=>v-256*[a,b][k]));g.stroke()
         }
        }
      }
      let files=[]
      for(const [id,g] of tiles){
       const f=new File([await new Promise(ok=>g.canvas.toBlob(ok))],"tile.png")
       Object.defineProperty(f,'webkitRelativePath',{value:'xyz/'+id})
       files.push(f)
      }
      $('folder24').onchange({target:{files}})
      $('base24').value='local';$('zoom24').value='19'
    }''')
    p.click('#open24')
    p.click('#run25')
    p.wait_for_function('document.querySelector("#run25").textContent==="자동 추적"')
    print(p.inner_text('#result25'),errors,flush=True)
    assert p.is_enabled('#apply25')
    p.click('#apply25')
    print(p.evaluate('current.trace25.report'),errors,flush=True)
    assert p.evaluate('current.trace25.report.applied')
    with p.expect_download() as out:
        p.click('#report25')
    report=json.loads(out.value.path().read_text())['report']
    assert report['image_rms_after'] < report['image_rms_before']
    assert report['missing'] > 0 and report['accepted'] > 10
    p.click('#undo25')
    assert not p.evaluate('!!current.trace25')
    assert not errors
    b.close()
