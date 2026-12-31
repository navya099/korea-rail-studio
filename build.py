from pathlib import Path
import base64
html=Path('ui.html').read_text().replace('@@CREDITS',Path('TERRAIN.txt').read_text()+Path('LICENSE-fflate').read_text())
for key,path in [('ZIP','zip.js'),('ENGINE','engine.js'),('EXPORT','export.js')]:
 html=html.replace('@@'+key,Path(path).read_text())
Path('Rail.html').write_text(html.replace('@@DATA',base64.b64encode(Path('network.gz').read_bytes()).decode()))
