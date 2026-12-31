"""Blender 4.3 inspection scene built from the exported CSV and JPG resources."""
import bpy,zipfile,math,tempfile
from pathlib import Path
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
root=Path(__file__).parent
tmp=tempfile.TemporaryDirectory()
z=zipfile.ZipFile(root.parent/'Seoul-Suwon-v03.zip')
for k in z.namelist():
 if '/Object/' in k and k.endswith(('.png','.jpg')):Path(tmp.name,Path(k).name).write_bytes(z.read(k))
def read(key):
 return z.read(next(k for k in z.namelist() if k.endswith('/'+key+'.csv'))).decode('utf-8-sig')
materials={}
def material(key):
 if key in materials:return materials[key]
 m=bpy.data.materials.new(key)
 materials[key]=m
 m.use_nodes=True
 node=m.node_tree.nodes.get('Principled BSDF')
 if ',' in key:node.inputs['Base Color'].default_value=tuple((float(v)/255)**2.2 for v in key.split(','))+(1,)
 else:
  tex=m.node_tree.nodes.new('ShaderNodeTexImage')
  tex.image=bpy.data.images.load(str(Path(tmp.name,key)))
  m.node_tree.links.new(tex.outputs[0],node.inputs['Base Color'])
  if 'leaves' in key:
   dist=m.node_tree.nodes.new('ShaderNodeVectorMath');dist.operation='DISTANCE';dist.inputs[1].default_value=(1,0,1)
   m.node_tree.links.new(tex.outputs[0],dist.inputs[0])
   m.node_tree.links.new(dist.outputs[1],node.inputs['Alpha'])
 return m
meshes={}
def parse(key):
 verts=[];faces=[];colors=[];uv=[]
 for part in read(key).split('CreateMeshBuilder')[1:]:
  offset=len(verts);color='255,255,255';count=0
  for line in part.strip().splitlines():
   cmd,*args=line.split(',')
   if cmd=='AddVertex':
    x,y,z=map(float,args);verts.append((x,z,y));uv.append((0,0))
   if cmd=='AddFace2':faces.append([offset+int(i) for i in args]);count+=1
   if cmd=='SetColor':color=','.join(args)
   if cmd=='LoadTexture':color=args[0]
   if cmd=='SetTextureCoordinates':uv[offset+int(args[0])]=(float(args[1]),1-float(args[2]))
  colors.extend([color]*count)
 m=bpy.data.meshes.new(key);m.from_pydata(verts,[],faces);m.update()
 col=list(dict.fromkeys(colors))
 for k in col:m.materials.append(material(k))
 layer=m.uv_layers.new()
 for p,c in zip(m.polygons,colors):
  p.material_index=col.index(c)
  for i in p.loop_indices:layer.data[i].uv=uv[m.loops[i].vertex_index]
 return m
def place(key,x,y,h=0):
 if key not in meshes:meshes[key]=parse(key)
 obj=bpy.data.objects.new(key,meshes[key]);bpy.context.collection.objects.link(obj);obj.location=(x,y,h)
for i in range(14):
 y=i*25
 for x in [0,4]:place('rail',x,y)
 place('ground',0,y,-.5)
 place('span'+str(i%4),0,y)
 place('urban',0,y)
 if i%2==0:place('mast'+str(i%4),0,y)
 for x in [-14,17]:place('grove'+str(i%2),x,y)
 if i%3==1:place('cabinet',-5,y)
scene=bpy.context.scene
scene.world=bpy.data.worlds.new('Sky');scene.world.use_nodes=True
bg=scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(.53,.71,.93,1);bg.inputs[1].default_value=.8
bpy.ops.object.light_add(type='SUN',rotation=(.42,-.67,-.1));bpy.context.object.data.energy=2.8;bpy.context.object.data.angle=.09
scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.max_bounces=2;scene.cycles.use_denoising=False
scene.render.resolution_x=1280;scene.render.resolution_y=800;scene.render.resolution_percentage=100
bpy.ops.object.camera_add();cam=bpy.context.object;scene.camera=cam
for name,eye,target,lens in [('line',(0,35,2.15),(1,60,1),21),('detail',(-1.3,3,1.2),(.15,4.4,-.13),26)]:
 cam.location=eye;cam.rotation_euler=(Vector(target)-Vector(eye)).to_track_quat('-Z','Y').to_euler();cam.data.lens=lens
 scene.render.filepath=str(root.parent/(name+'-v03.png'))
 bpy.ops.render.render(write_still=True)
