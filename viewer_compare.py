"""Build an offline side-by-side RouteViewer gallery from captured PNG files."""
import base64
import json
from pathlib import Path

root = Path("..")
scenes = [
    ("서울역 환승센터", "Seoul-Bus", "도로 표면과 버스 전면, 정류장 주변의 재질"),
    ("서울역 출발", "Seoul-Exit", "자갈도상과 침목의 명도, 원거리 대기색"),
    ("용산역 광장", "Yongsan-Plaza", "광장 포장과 가로수, 유리와 외벽의 명암"),
    ("청량리역 광장", "Cheongnyangni-Plaza", "실사 포장과 가로수 하부, 차량과 건물"),
    ("청량리역 교차로", "Cheongnyangni-Crossing", "아스팔트 재질, 차선과 차량 외형"),
]
data = []
for title, key, caption in scenes:
    images = []
    for v in ("015", "016"):
        path = root / f"v{v}-{key}.png"
        images.append("data:image/png;base64," + base64.b64encode(path.read_bytes()).decode())
    data.append([title, caption, images])

doc = """<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>RouteViewer 경관 비교 · Korea Rail Studio</title>
<style>
body{font:16px/1.55 "Malgun Gothic",sans-serif;background:#0c1926;color:#f1f5f9;margin:0 auto;max-width:1680px;padding:4%}
h1{font-size:clamp(22px,3vw,38px);letter-spacing:-.04em;margin:8px 0 20px}
small{color:#66e0bd;letter-spacing:.12em}nav{display:flex;gap:8px;flex-wrap:wrap}
button{color:#deecf3;background:#22384b;padding:9px 15px;border:0;border-radius:7px;font:inherit;cursor:pointer}
[aria-pressed=true]{background:#67e1c0;color:#082539;font-weight:700}
main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
figure{margin:0}img{width:100%;display:block;border-radius:6px;cursor:zoom-in}
figcaption{font-weight:bold;padding:10px 0}p{color:#b9cede}
dialog{padding:0;background:none;border:0;max-width:96vw}dialog img{max-height:92vh;object-fit:contain;cursor:zoom-out}
dialog::backdrop{background:#000c} @media(max-width:800px){main{grid-template-columns:1fr}}
</style><small>KOREA RAIL STUDIO　/　ROUTEVIEWER</small>
<h1>도심 경관 비교</h1><nav></nav><p id="desc"></p>
<main><figure><figcaption>v0.15</figcaption><img alt="이전 버전" tabindex="0"></figure>
<figure><figcaption>v0.16</figcaption><img alt="새 버전" tabindex="0"></figure></main>
<p>두 버전에서 같은 노선 위치를 촬영했습니다. 카메라 높이와 각도는 다를 수 있습니다. 사진을 누르면 확대됩니다.</p>
<dialog aria-label="확대 화면"><img alt="확대된 RouteViewer 화면"></dialog>
<script>
const data=DATA, nav=document.querySelector('nav'), dlg=document.querySelector('dialog');
const images=[...document.querySelectorAll('figure img')];
for(const [title,note,pair] of data){
 const b=document.createElement('button');b.textContent=title;nav.append(b);
 b.onclick=()=>{for(const t of nav.children)t.setAttribute('aria-pressed',String(b===t));
 document.querySelector('#desc').textContent=note;
 images.forEach((img,i)=>img.src=pair[i])}
}
for(const img of images){
 img.onclick=()=>{dlg.firstElementChild.src=img.src;dlg.showModal()};
 img.onkeydown=e=>{if(e.key==='Enter')img.click()}
}
dlg.onclick=()=>dlg.close();nav.firstElementChild.click()
</script></html>"""
(root / "RouteViewer-Compare-v016.html").write_text(doc.replace("DATA", json.dumps(data)), encoding="utf-8")
