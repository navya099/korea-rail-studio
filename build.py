from pathlib import Path
import base64
html_dirs=Path('directions.json').read_text()
html=Path('ui.html').read_text().replace('@@DIRS',html_dirs).replace('@@CREDITS',Path('TERRAIN.txt').read_text()+Path('PHOTOS.txt').read_text()+Path('LICENSE-fflate').read_text())
import json
html=html.replace('@@MATERIALS',json.dumps({p.stem:base64.b64encode(p.read_bytes()).decode() for p in sorted(Path('assets').glob('*.jpg'))}))
html=html.replace('@@FUSION',Path('fusion.js').read_text())
html=html.replace('@@TRACE25',Path('switches27.js').read_text()+'\n'+Path('design26.js').read_text()+'\n'+Path('trace25.js').read_text()+'\n'+Path('trace28.js').read_text()+'\n'+Path('multi29.js').read_text()+'\n'+Path('graph30.js').read_text()+'\n'+Path('platform31.js').read_text()+'\n'+Path('path32.js').read_text()+'\n'+Path('tiles28.js').read_text())
html=html.replace('@@IMPORT25',Path('import25.js').read_text())
for key,path in [('PHOTOHTML','imagery.html'),('PHOTOJS','imagery.js'),('EDITJS','alignment_editor.js'),('GEOMETRY','geometry.js'),('EARTHWORKS','earthworks.js'),('CIVIL','civil.js'),('FACILITIES','facilities.js'),('DRIVING','driving.js'),('PATTERN','service.js'),('WAYSIDEJS','wayside.js'),('DETAILS','details.js'),('SURFACES','surfaces.js'),('URBAN','urban.js'),('ARCHITECTURE','architecture.js'),('STATION','station.js'),('TURNOUT','turnout.js'),('LAYOUT','layout.js'),('LANDSCAPE','landscape.js'),('TRACK','track.js'),('ZIP','zip.js'),('ENGINE','engine.js'),('EXPORT','export.js')]:
 html=html.replace('@@'+key,Path(path).read_text())
for k in ['fine','structures','roadside','height','corridor','alignment','platforms','halls','wayside','ground','city','services']:
 html=html.replace('@@'+k.upper(),base64.b64encode(Path(k+'.gz').read_bytes()).decode())
Path('Rail.html').write_text(html.replace('@@DATA',base64.b64encode(Path('network.gz').read_bytes()).decode()))
