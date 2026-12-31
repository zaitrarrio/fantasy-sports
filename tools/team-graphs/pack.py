"""From the repository root: python tools/team-graphs/pack.py WORKDIR
Requires opencv-python-headless, numpy and Pillow. Keep rows in sync with teamGraph.ts.
"""
import sys, json
from pathlib import Path
import cv2 as cv
import numpy as np
from PIL import Image
cv.setNumThreads(1)
work=Path(sys.argv[1])
target=Path(__file__).resolve().parents[2]/'web/public/motions'
target.mkdir(exist_ok=True)
rows='idle side front back guard block start-side start-front start-back gather shoot fall sprint-side sprint-front sprint-back'.split()
W,H=192,224

from matte import cut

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
    # One left/right cycle per loop. The football rear camera recorded three.
    view=tag.removeprefix('sprint-')
    if view in ('side','front','back'):
        cycle=41 if view=='back' and not path.stem.startswith('hoop') else 62
        start=cycle if tag.startswith('sprint-') else 0
        picks=np.round(np.linspace(start,min(start+cycle,123),16)).astype(int)
    # The jump apex went above the camera. Cut on release, then
    # resume at the first uncropped follow-through.
    if path.stem=='hoop-shoot':
        picks=[0,6,12,18,22,25,76,78,80,83,87,92,98,105,114,123]
    result=[]
    shots=[cut(raw[i],view) for i in picks]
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
    data=np.zeros((len(rows),16,H,W,4),dtype='uint8')
    complete=True
    for j,name in enumerate(rows):
        if group=='hoop' and name=='fall':continue
        path=work/(group+'-'+name.removeprefix('sprint-')+'.mp4')
        if not path.exists():
            complete=False
            continue
        cache=work/(group+'-'+name+'.npy')
        if not cache.exists() or cache.stat().st_mtime<max(path.stat().st_mtime,Path(__file__).stat().st_mtime):
            np.save(cache,sample(path,name))
        data[j]=np.load(cache)
    if not complete:continue
    # Canonical hub images avoid even small colour/position differences between takes.
    for row in range(5):data[row,-1]=data[row,0]
    for row in range(12,15):
        data[row,0]=data[row,-1]=data[row-11,0]
    for link,pose in [(5,4),(6,1),(7,2),(8,3)]:
        data[link,0]=data[0,0]
        data[link,-1]=data[pose,0]
    data[9,0]=data[10,-1]=data[0,0]
    if group!="hoop":data[11,0]=data[0,0]
    data[9,-1]=data[10,0]
    # Feet in atlas pixels relative to the centre. Use the median of the
    # lowest opaque shoe pixels so a stray stud cannot move the anchor.
    feet=[]
    for line in data:
        tracks=[]
        for frame in line:
            ys,xs=np.where(frame[:,:,3]>160)
            tracks.append(round(float(np.median(xs[ys>=ys.max()-6])-W/2),1) if len(xs) else 0)
        feet.append(tracks)
    (target/(group+'.json')).write_text(json.dumps(feet))
    atlas=data.transpose(0,2,1,3,4).reshape(len(rows)*H,16*W,4)
    Image.fromarray(atlas).save(target/(group+'.webp'),quality=89,method=4)
    print(group,flush=True)
