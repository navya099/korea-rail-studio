"""Generate tileable track materials in metric space. No external artwork."""
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
from PIL import Image, ImageDraw

rng=np.random.default_rng(1960)
def save(name,pixels):
    img=Image.fromarray(np.clip(pixels,0,255).astype('uint8'))
    img.save(Path('assets',name+'.jpg'),quality=92,subsampling=0)
def noise(shape,radius):
    data=gaussian_filter(rng.normal(size=shape),radius,mode='wrap')
    return data/data.std()
def ballast():
    # 3.3 m across, 2.5 m along the track. Periodic Voronoi fracture field.
    shape=(1024,1024)
    y,x=np.indices(shape)/1024
    pos=np.stack([3.3*x,2.5*y],-1)
    pos[:,:,0]+=noise(shape,2)*.0016+noise(shape,11)*.003
    pos[:,:,1]+=noise(shape,2)*.0016+noise(shape,11)*.003
    n=5600
    centers=rng.uniform([0,0],[3.3,2.5],(n,2))
    d,i=cKDTree(centers,boxsize=[3.3,2.5]).query(pos,k=3)
    ids=i[:,:,0]
    edge=np.maximum(0,d[:,:,1]-d[:,:,0])
    relief=np.minimum(edge,.012)+.001*noise(shape,1)
    gy,gx=np.gradient(relief)
    light=(gy-gx)*6200
    shade=rng.normal(122,20,n)[ids]+light+noise(shape,.45)*11+noise(shape,19)*6
    shade*=.41+.59*np.minimum(edge/.007,1)
    shade+=np.clip((d[:,:,2]-d[:,:,1])*550,0,16)-9
    shade-=np.clip((d[:,:,0]-.022)*1000,0,29)
    shade+=noise(shape,1.5)*7
    warm=rng.normal(4,6,n)[ids]
    rock=shade[:,:,None]+warm[:,:,None]*np.array([1,0,-1.25])
    save('ballast',rock)
    tx=np.abs(x-.5)*3.3
    tz=np.abs(y*4%1-.5)*.625
    seat=np.maximum(tx-1.26,tz-.133)
    rust=np.exp(-((tx-.754)/.22)**2)
    rock*=((1-.48*np.exp(-np.maximum(0,seat)/.035))*(1-.33*rust))[:,:,None]
    rock+=rust[:,:,None]*np.array([17,0,-10])
    save('bed',rock)
def concrete():
    shape=(512,512)
    base=158+noise(shape,24)*6+noise(shape,2)*5+noise(shape,.3)*10
    base[:3]*=.64
    base[:,[0,1,-1]]*=.78
    save('slab',base[:,:,None]+[6,4,0])
    shape=(128,1024)
    y,x=np.indices(shape)
    dx=np.abs(np.abs((x-512)*2.5/1024)-.754)
    base=173+noise(shape,13)*6+noise(shape,1)*8+noise(shape,.3)*9
    rust=np.exp(-(dx/.205)**2)
    base-=rust*60
    base[:6]+=26
    base[-8:]-=42
    base[:,[0,1,-2,-1]]*=.74
    img=Image.fromarray(np.clip(base[:,:,None]+rust[:,:,None]*[20,3,-12]+[6,4,0],0,255).astype('uint8'))
    g=ImageDraw.Draw(img)
    for center in [203,821]:
        g.rounded_rectangle((center-74,9,center+74,123),6,'#47372f')
        g.rounded_rectangle((center-70,7,center+70,115),5,'#635447',outline='#352d28',width=3)
        for side in [-1,1]:
            a=center+side*51
            g.rectangle((a-13,21,a+13,104),'#352c26')
            for offset,col in [(4,'#171918'),(0,'#a57b58'),(-2,'#d5b494')]:
                g.line([(center+side*u,v+offset) for u,v in [(31,34),(59,27),(65,46),(42,55),(42,71),(65,79),(58,96),(31,89)]],col,width=6 if offset>=0 else 2,joint='curve')
            g.ellipse((a-6,56,a+6,68),'#989389',outline='#292c2c')
    save('tie',np.array(img))
ballast()
concrete()
