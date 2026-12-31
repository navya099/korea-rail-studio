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

areas, stops = json.load(gzip.open("ground.gz"))
ground = {(str(row[0]),row[1]):row for row in areas+stops}

def sample(key):
    with ZipFile('../'+key+'-v016.zip') as z:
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
        lots = [ground[p["osm_id"],p["kind"]] for p in rows("surfaces")]
        return [buildings,roads,lights,path,lots]

data=[sample('Seoul-Yeongdeungpo'),sample('Cheongnyangni-Hoegi')]
doc='''<!doctype html><html lang=ko><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>도시 경관 지도 · Korea Rail Studio</title><style>
body{background:#0a1b28;color:#e5eef3;font:16px/1.55 "Malgun Gothic",sans-serif;margin:28px auto;padding:0 4%;max-width:1080px}
small{letter-spacing:2px;color:#62e3c4}h1{margin:5px 0 18px;font-size:28px}button{background:#183546;color:white;border:0;padding:10px 16px;border-radius:9px;cursor:pointer;font:inherit}
.active{background:#68e1c1;color:#0e2535;font-weight:bold}canvas{width:100%;height:min(62vh,620px);display:block;background:#10293a;border-radius:12px;margin:15px 0;cursor:crosshair}
p{color:#a7bfca;font-size:14px}a{color:#72ebce}input{accent-color:#6cdebc;vertical-align:middle;max-width:30%}#info{min-height:28px}
</style><body><small>KOREA RAIL STUDIO　/　0.16</small><h1>역전광장과 주변 도로</h1>
<nav><button>서울역</button> <button>용산역</button> <button>청량리역</button>　확대 <input type=range id=zoom min=50 max=250 value=100></nav>
<p><a id=outline target="_blank" rel="noopener">광장 지도 원본 ↗</a>　<a id=photo target="_blank" rel="noopener">자료 사진 1 ↗</a>　<a id=photo2 target="_blank" rel="noopener">자료 사진 2 ↗</a></p>
<canvas id=map></canvas><div id=info></div>
<p>북쪽 ↑　<span style="color:#d8a370">■ 광장</span>　<span style="color:#69ceff">● 버스</span>　<span style="color:#ff9521">● 택시</span>　 <span style="color:#ffcc75">■ 랜드마크</span>　<span style="color:#59ebc6">━ 운행선</span>　■ 횡단보도　·　건물을 선택하면 높이와 출처를 볼 수 있습니다.</p>
<p>© OpenStreetMap contributors · ODbL 1.0　|　두 샘플에 내보낸 지도 건물과 도로를 원본 좌표에 표시합니다. 추정 포장면과 차량은 표시하지 않습니다. 지도 원본과 사진을 열려면 인터넷이 필요합니다.</p>
<script>
const data=DATA,stations=[[0,0],[0,109],[1,0]],buttons=[...document.querySelectorAll('button')];
let selected=0,objects=[];
const g=map.getContext('2d');
function draw(){
 const W=map.clientWidth,H=map.clientHeight;
 map.width=W*2;map.height=H*2;g.scale(2,2);
 const [d,k]=stations[selected],[houses,roads,marks,track,lots]=data[d],[X,Y]=track[k];
 const scale=Math.min(W/830,H/700)*zoom.value/100;
 const square=lots.find(t=>t[0]===[782906487,926264165,925780061][selected]);
 const photos=[['Seoul_Station_and_Hangang-daero.jpg','Seoul-station-20181122-072342.jpg'],['Yongsan_Station_20230408_006.jpg','Yongsan_Station_at_night.jpg'],['Korail-Cheongnyangni-station-building-20191023-105204.jpg','Q20417_Cheongnyangni_C03.jpg']][selected];
 outline.href='https://www.openstreetmap.org/way/'+square[0];
 [photo,photo2].forEach((el,i)=>el.href='https://commons.wikimedia.org/wiki/File:'+photos[i]);
 const cx=(X+square[2]/1e6)/2,cy=(Y+square[3]/1e6)/2;
 const pos=(x,y)=>[W/2+(x-cx)*88200*scale,H/2-(y-cy)*111132*scale];
 g.lineCap='round';g.lineJoin='round';
 for(const [id,kind,x,y,ring] of lots){
  if(!ring)continue;
  g.fillStyle={square:'#ae8356',green:'#326951',parking:'#45545e',block:'#233844'}[kind];
  g.beginPath();for(const [u,v] of ring)g.lineTo(...pos(u/1e6,v/1e6));g.closePath();g.fill();
 }
 for(const [x,y,a,b,w] of roads){
  g.strokeStyle='#476072';g.lineWidth=w*scale;g.beginPath();g.moveTo(...pos(x,y));g.lineTo(...pos(a,b));g.stroke()
 }
 for(const [id,kind,x,y,ring] of lots){
  if(ring)continue;
  g.fillStyle=kind==='taxi'?'#ff9521':'#69ceff';g.beginPath();g.arc(...pos(x/1e6,y/1e6),3,0,2*Math.PI);g.fill()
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
 g.fillStyle='#59ebc6';g.beginPath();g.arc(...pos(X,Y),6,0,Math.PI*2);g.fill();
 g.font='bold 13px sans-serif';g.textAlign='center';g.lineWidth=4;g.strokeStyle='#0a1b28';g.fillStyle='#fff3cf';
 const [px,py]=pos(square[2]/1e6,square[3]/1e6),label=buttons[selected].textContent+' 광장';
 g.strokeText(label,px,py);g.fillText(label,px,py);
 const used=[[px,py]];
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
Path('../City-Atlas-v016.html').write_text(doc.replace('DATA',json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')))
