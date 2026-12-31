"""Offline geographic index of buildings and streets actually exported in the samples."""
import csv
import gzip
import json
from pathlib import Path
from zipfile import ZipFile

houses = json.load(gzip.open('network.gz'))[4]
shapes, marks, crossings = json.load(gzip.open('city.gz'))
centers = {v[0]: (*houses[int(i)][:2], v[3]) for i,v in shapes.items() if v}
centers.update({v[0]:(x,y,v[3]) for x,y,_,v in marks})
nodes = {i:(x/1e5,y/1e5) for x,y,i in crossings}

def sample(key):
    with ZipFile('../'+key+'-v014.zip') as z:
        def rows(name):
            return csv.DictReader(z.read(name+'.csv').decode('utf-8-sig').splitlines())
        buildings=[]
        for p in rows('city'):
            osm=int(p['osm_way'])
            x,y,poly=centers[osm]
            buildings.append([x,y,poly,osm,p['name'],float(p['height_m']),p['height_source']])
        roads=[]
        lights=[]
        for p in rows('streets'):
            roads.append([float(p[k]) for k in ('start_lon','start_lat','end_lon','end_lat','width_m')])
            for k in p['crossing_nodes'].split(';'):
                if k:lights.append(nodes[int(k)])
        path=[[float(p['longitude']),float(p['latitude'])] for p in rows('profile')]
        return [buildings,roads,lights,path]

data=[sample('Seoul-Yeongdeungpo'),sample('Cheongnyangni-Hoegi')]
doc='''<!doctype html><html lang=ko><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>도시 경관 지도 · Korea Rail Studio</title><style>
body{background:#0a1b28;color:#e5eef3;font:16px/1.55 "Malgun Gothic",sans-serif;margin:28px auto;padding:0 4%;max-width:1080px}
small{letter-spacing:2px;color:#62e3c4}h1{margin:5px 0 18px;font-size:28px}button{background:#183546;color:white;border:0;padding:10px 16px;border-radius:9px;cursor:pointer;font:inherit}
.active{background:#68e1c1;color:#0e2535;font-weight:bold}canvas{width:100%;height:min(62vh,620px);display:block;background:#10293a;border-radius:12px;margin:15px 0;cursor:crosshair}
p{color:#a7bfca;font-size:14px}a{color:#72ebce}input{accent-color:#6cdebc;vertical-align:middle;max-width:30%}#info{min-height:28px}
</style><body><small>KOREA RAIL STUDIO　/　0.14</small><h1>역 주변의 건물과 도로</h1>
<nav><button>서울역</button> <button>용산역</button> <button>청량리역</button>　확대 <input type=range id=zoom min=50 max=250 value=100></nav>
<canvas id=map></canvas><div id=info></div>
<p>북쪽 ↑　 <span style="color:#ffcc75">■ 랜드마크</span>　<span style="color:#59ebc6">━ 운행선</span>　■ 횡단보도　·　건물을 선택하면 높이와 출처를 볼 수 있습니다.</p>
<p>© OpenStreetMap contributors · ODbL 1.0　|　두 샘플에 내보낸 지도 건물과 도로를 원본 좌표에 표시합니다. 역사는 별도 배치도를 참조하세요.</p>
<script>
const data=DATA,stations=[[0,0],[0,109],[1,0]],buttons=[...document.querySelectorAll('button')];
let selected=0,objects=[];
const g=map.getContext('2d');
function draw(){
 const W=map.clientWidth,H=map.clientHeight;
 map.width=W*2;map.height=H*2;g.scale(2,2);
 const [d,k]=stations[selected],[houses,roads,marks,track]=data[d],[X,Y]=track[k];
 const scale=Math.min(W/830,H/700)*zoom.value/100;
 const pos=(x,y)=>[W/2+(x-X)*88200*scale,H/2-(y-Y)*111132*scale];
 g.lineCap='round';g.lineJoin='round';
 for(const [x,y,a,b,w] of roads){
  g.strokeStyle='#476072';g.lineWidth=w*scale;g.beginPath();g.moveTo(...pos(x,y));g.lineTo(...pos(a,b));g.stroke()
 }
 g.fillStyle='#faf9dc';for(const p of marks){const [x,y]=pos(...p);g.fillRect(x-2,y-2,4,4)}
 objects=[];
 for(const [x,y,ring,id,title,height,source] of houses){
  const [u,v]=pos(x,y);if(u< -100||v< -100||u>W+100||v>H+100)continue;
  const p=new Path2D();
  for(let i=0;i<ring.length;i+=2)p.lineTo(...pos(x+ring[i]*1e-6,y+ring[i+1]*1e-6));
  p.closePath();g.fillStyle=title?'#e5ad59':height>=40?'#86acbc':'#507991';g.fill(p);
  g.lineWidth=.8;g.strokeStyle='#0c202f';g.stroke(p);
  objects.push({p,id,title,height,source,u,v});
 }
 g.beginPath();for(const p of track)g.lineTo(...pos(...p));g.strokeStyle='#59ebc6';g.lineWidth=3;g.stroke();
 g.fillStyle='#59ebc6';g.beginPath();g.arc(W/2,H/2,6,0,Math.PI*2);g.fill();
 g.font='bold 13px sans-serif';g.textAlign='center';g.lineWidth=4;g.strokeStyle='#0a1b28';g.fillStyle='#fff3cf';
 const used=[];
 for(const {u,v,title} of objects)if(title&&u>=0&&u<W&&v>=0&&v<H){
  const x=Math.min(W-80,Math.max(80,u));let y=Math.max(16,v-7);
  while(used.some(([a,b])=>Math.abs(a-x)<158&&Math.abs(b-y)<16))y+=18;
  used.push([x,y]);g.strokeText(title,x,y,155);g.fillText(title,x,y,155)
 }
 g.fillStyle='white';g.fillRect(15,H-16,100*scale,2);g.fillText('100 m',40,H-22)
}
map.onclick=e=>{
 const a=objects.findLast(t=>g.isPointInPath(t.p,2*e.offsetX,2*e.offsetY));if(!a)return;
 info.textContent=(a.title||'건물')+'　'+a.height+' m · '+({height:'지도 높이',levels:'층수 기준 추정',estimate:'용도 기준 추정'})[a.source]+'　';
 const link=document.createElement('a');link.href='https://www.openstreetmap.org/way/'+a.id;link.textContent='OSM '+a.id;info.append(link);
}
buttons.forEach((b,i)=>b.onclick=()=>{selected=i;buttons.forEach(t=>t.classList.toggle('active',t===b));info.textContent='지도에서 건물을 선택하세요.';draw()});
zoom.oninput=draw;window.onresize=draw;buttons[0].click();
</script></body></html>'''
Path('../City-Atlas-v014.html').write_text(doc.replace('DATA',json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')))
