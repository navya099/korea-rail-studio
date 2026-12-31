from PIL import Image,ImageDraw
import numpy as np
from scipy.ndimage import zoom
rng=np.random.default_rng(2401)
def cloud(n,h,w,stretch=1):
 a=rng.normal(size=(max(2,int(h*stretch/n)),int(w/n)))
 return zoom(a,(h/a.shape[0],w/a.shape[1]),order=3,mode='grid-wrap',grid_mode=True)
def save(name,a):
 Image.fromarray(np.clip(a,0,255).astype('uint8')).save('assets/'+name+'.jpg',quality=93)
h,w=1024,4096
y=np.linspace(0,1,h)[:,None,None]
base=np.clip((y-.08)/.68,0,1)**1.6
sky=[49,116,185]+base*[160,110,55]
v=sum(cloud(n,h,w,2.8)*(n/256)**.46 for n in [512,256,128,64,32,16,8,4])
alpha=np.clip((v-.27)*.48,0,1)[:,:,None]*np.clip((.77-y)*6,0,1)
sky=sky*(1-alpha)+alpha*(np.array([244,248,249])-np.clip(v[:,:,None]-1.5,0,2)*12)
save('sky',sky)
h=w=512
def grain():return rng.normal(size=(512,512))
save('river',np.array([56,115,145])+(cloud(32,h,w,7)*6+cloud(9,h,w,5)*6+grain()*2+np.maximum(0,cloud(16,h,w,8)-1.4)*39)[:,:,None])
save('forest',np.array([73,102,69])+(cloud(120,h,w)*10+cloud(23,h,w)*8+cloud(6,h,w)*7+grain()*5)[:,:,None])
for lanes in [1,2,3,4]:
 a=np.array([79,82,85])+(grain()*6+cloud(35,h,w)*2)[:,:,None]
 a[:,6:11]=a[:,-11:-6]=[228,227,204]
 if lanes>1:
  for i in range(1,lanes):
   x=int(512*i/lanes)
   if i*2==lanes:a[:,x-4:x+4]=[246,183,57]
   else:a[:240,x-3:x+3]=[230,230,221]
 save('asphalt'+str(lanes),a)
a=np.array([161,177,177])+(grain()*6)[:,:,None]
for i in range(0,512,64):
 a[i:i+5]=[67,84,88];a[i+5:i+8]=[205,218,213]
 for j in range(i+12,i+60,5):a[j:j+2]*=.8
a[256:320]=[79,127,137]
a[:250]=np.array([125,164,179])+np.linspace(25,-16,250)[:,None,None]
for j in range(0,512,128):
 a[:256,j:j+5]=[78,106,110]
 for k in range(7):a[32*k:32*k+2,j:j+128]=[210,224,220]
save('barrier',a)
