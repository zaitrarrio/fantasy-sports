"""From the repository root: python tools/team-graphs/pack.py WORKDIR
Requires opencv-python-headless, numpy and Pillow. Keep rows in sync with teamGraph.ts.
"""
import sys
from pathlib import Path
import cv2 as cv
import numpy as np
from PIL import Image
cv.setNumThreads(1)
work=Path(sys.argv[1])
target=Path(__file__).resolve().parents[2]/'web/public/motions'
target.mkdir(exist_ok=True)
rows='idle side front back guard block start-side start-front start-back gather shoot fall'.split()
W,H=192,224

def cut(frame,tag):
    b,g,r=cv.split(frame.astype(np.float32))
    matte=np.clip((60-(g-np.maximum(r,b)))/65,0,1)
    # Exclude wide treadmill strips touching the cleats.
    if tag=="side": matte[(matte>.45).mean(axis=1)>.36]=0
    # Keep the person, excluding detached balls, edge flecks and shadows.
    count,labels,stats,_=cv.connectedComponentsWithStats((matte>.45).astype('uint8'))
    if count<2:raise ValueError('Empty matte')
    who=1+np.argmax(stats[1:,4])
    x,y,w,h,size=stats[who]
    mask=cv.dilate((labels==who).astype('uint8'),np.ones((3,3),'uint8'))
    alpha=matte*mask
    g=np.minimum(g,(r+b)*.54+6)
    rgba=cv.merge([r,g,b,alpha*255]).astype('uint8')
    return rgba,(x,y,w,h)

def sample(path,tag):
    cap=cv.VideoCapture(str(path))
    raw=[]
    while True:
        ok,frame=cap.read()
        if not ok:break
        raw.append(frame)
    cap.release()
    assert len(raw)==124,path
    contact=work/(path.stem+'.jpg')
    cv.imwrite(str(contact),np.hstack([cv.resize(raw[n],(136,78)) for n in range(0,124,10)]))
    picks=np.round(np.linspace(0,123,16)).astype(int)
    # The jump apex went above the camera. Cut on release, then
    # resume at the first uncropped follow-through.
    if path.stem=='hoop-shoot':
        picks=[0,6,12,18,22,25,76,78,80,83,87,92,98,105,114,123]
    result=[]
    shots=[cut(raw[i],tag) for i in picks]
    heights=[box[3] for _,box in shots]
    scale=min(190/np.median(heights),202/max(heights),186/max(box[2] for _,box in shots))
    if tag=='fall':scale=min(185/heights[0],186/max(box[2] for _,box in shots))
    for pic,(x,y,w,h) in shots:
        # Keep the centre of the hips over the ground anchor.
        ys,xs=np.where(pic[y+int(h*.36):y+int(h*.64),:,3]>128)
        cx=np.clip(np.median(xs),x+w-94/scale,x+94/scale)
        transform=np.float32([[scale,0,W/2-cx*scale],[0,scale,H-3-(y+h)*scale]])
        result.append(cv.warpAffine(pic,transform,(W,H)))
    return np.stack(result)

for group in sys.argv[2:] or ['grid','women','hoop']:
    data=np.zeros((12,16,H,W,4),dtype='uint8')
    complete=True
    for j,name in enumerate(rows):
        if group=='hoop' and name=='fall':continue
        path=work/(group+'-'+name+'.mp4')
        if not path.exists():
            complete=False
            continue
        cache=path.with_suffix('.npy')
        if not cache.exists() or cache.stat().st_mtime<max(path.stat().st_mtime,Path(__file__).stat().st_mtime):
            np.save(cache,sample(path,name))
        data[j]=np.load(cache)
    if not complete:continue
    # Canonical hub images avoid even small colour/position differences between takes.
    for row in range(5):data[row,-1]=data[row,0]
    for link,pose in [(5,4),(6,1),(7,2),(8,3)]:
        data[link,0]=data[0,0]
        data[link,-1]=data[pose,0]
    data[9,0]=data[10,-1]=data[11,0]=data[0,0]
    data[9,-1]=data[10,0]
    atlas=data.transpose(0,2,1,3,4).reshape(12*H,16*W,4)
    Image.fromarray(atlas).save(target/(group+'.webp'),quality=89,method=4)
    print(group,flush=True)
