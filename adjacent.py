from PIL import Image
from pathlib import Path
for slab in [False,True]:
    base=Image.open('assets/'+('slab' if slab else 'bed')+'.jpg').resize((512,512))
    tie=Image.open('assets/tie.jpg').resize((388,53))
    for i in range(4):
        base.paste(tie,(62,38+i*128))
    base.save('assets/'+('adjConcrete' if slab else 'adjTrack')+'.jpg',quality=95)
