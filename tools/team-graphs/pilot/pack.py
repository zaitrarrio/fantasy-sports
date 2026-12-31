"""python pilot/pack.py /directory/with/mp4s. Also generates contact sheets for review."""
import sys, json
import numpy as np
import cv2 as cv
from pathlib import Path
from PIL import Image
cv.setNumThreads(1)
work=Path(sys.argv[1])
out=Path(__file__).resolve().parents[3]/'web/public/motions/pilot'
out.mkdir(exist_ok=True)
actions='ready brace drive shuffle reach cut rise burst action'.split()
W,H,N=168,196,24

def key(a):
    b,g,r=cv.split(a.astype(np.float32))
    mask=np.clip((65-g+np.maximum(b,r))/66,0,1)
    mask[(mask>.48).mean(axis=1)>.64]=0
    count,label,stats,_=cv.connectedComponentsWithStats(np.uint8(mask>.5))
    if count<2: raise ValueError('Empty key')
    main=1+np.argmax(stats[1:,4])
    x,y,w,h,size=stats[main]
    matte=mask*cv.dilate(np.uint8(label==main),np.ones((3,3),'uint8'))
    g=np.minimum(g,(b+r)*.57+2)
    return cv.merge([r,g,b,255*matte]).astype('uint8'),[int(n) for n in [x,y,w,h]]

def take(path,move):
    cap=cv.VideoCapture(str(path))
    picks=np.round(np.linspace(0,123,N)).astype(int)
    # Skip frames with a spurious ball touching the raised hands on the block.
    if path.stem=='hoop-0-rise-wide':picks[9]=52
    if path.stem=='rose-rise-wide':picks[8:11]=[41,43,57]
    pics=[]
    boxes=[]
    for i in range(124):
        ok,a=cap.read()
        if not ok:raise ValueError('Truncated '+path.name)
        if i in picks:
            frame,box=key(a)
            pics.append(frame)
            boxes.append(box)
    cap.release()
    ys=[y+h for x,y,w,h in boxes]
    ground=int(np.percentile(ys,80))
    ceiling=min(y for x,y,w,h in boxes)
    height=ground-ceiling
    scale=min(163/boxes[0][3],188/height,160/max(box[2] for box in boxes))
    frames=[]
    for i,(frame,(x,y,w,h)) in enumerate(zip(pics,boxes)):
        hips=np.where(frame[y+int(.4*h):y+int(.62*h),:,3]>140)[1]
        cx=np.clip(np.median(hips),x+w-81/scale,x+81/scale)
        # Leave room for the rise off the floor. Ground stays fixed on jumps.
        base=max(ground,y+h) if move in ['rise','action','drive','burst'] else y+h
        mat=np.float32([[scale,0,W/2-cx*scale],[0,scale,H-3-base*scale]])
        frames.append(cv.warpAffine(frame,mat,(W,H)))
    issues=[i for i,(x,y,w,h) in enumerate(boxes) if y<=2 or y+h>=478 or x<3 or x+w>=829 or h<140]
    path.with_suffix('.json').write_text(json.dumps(dict(boxes=boxes,issues=issues,scale=scale)))
    return np.stack(frames)

for player in ['grid-0','rose','hoop-0']:
    rows=[]
    for name in actions:
        file=work/(player+'-'+name+'.mp4')
        wide=work/(player+'-'+name+'-wide.mp4')
        if wide.exists() and (name=='rise' or (player=='hoop-0' and name=='action')):file=wide
        if not file.exists():continue
        cache=file.with_suffix('.npy')
        if not cache.exists() or cache.stat().st_mtime<max(file.stat().st_mtime,Path(__file__).stat().st_mtime):
            np.save(cache,take(file,name))
        line=np.load(cache)
        rows.append(line)
    if not rows:continue
    atlas=np.stack(rows)
    inspect=atlas[:,::3].transpose(0,2,1,3,4).reshape(len(rows)*H,-1,4)
    bg=Image.new('RGB',(inspect.shape[1],inspect.shape[0]),'#435462')
    bg.paste(Image.fromarray(inspect),mask=Image.fromarray(inspect[:,:,3]))
    bg.resize((640,round(bg.height*640/bg.width))).save(work/(player+'.jpg'),quality=92)
    if len(rows)==len(actions):
        # Store a consistent apparent height for the ready hub, while
        # allowing more headroom in the jump rows. Draw at calibrated scale.
        hub=atlas[0,0].copy()
        for j,name in enumerate(actions):
            ratio=1.
            if name=='rise':ratio={'grid-0':1.333,'rose':1.351,'hoop-0':1.462}[player]
            if player=='hoop-0' and name=='action':ratio=1.347
            m=cv.getRotationMatrix2D((W/2,H-3),0,1/ratio)
            atlas[j,0]=atlas[j,-1]=cv.warpAffine(hub,m,(W,H))
        Image.fromarray(atlas.transpose(0,2,1,3,4).reshape(len(rows)*H,N*W,4)).save(out/(player+'.webp'),quality=92)
