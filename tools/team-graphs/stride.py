"""Keep the full side view at 24 fps for planted foot selection."""
import json,sys
import numpy as np
import cv2 as cv
from PIL import Image
from pathlib import Path
from matte import cut
cv.setNumThreads(1)
work=Path(sys.argv[1])
target=Path(__file__).resolve().parents[2]/'web/public/motions'
W,H=192,224
for group in ['grid','women','hoop']:
    cap=cv.VideoCapture(str(work/(group+'-side.mp4')))
    frames=[]
    anchors=[]
    for i in range(124):
        ok,frame=cap.read()
        assert ok
        pic,(x,y,w,h)=cut(frame,'side')
        scale=min(190/h,186/w)
        cx=np.clip(np.median(np.where(pic[y+int(h*.36):y+int(h*.64),:,3]>128)[1]),x+w-94/scale,x+94/scale)
        mat=np.float32([[scale,0,W/2-cx*scale],[0,scale,H-3-(y+h)*scale]])
        cell=cv.warpAffine(pic,mat,(W,H))
        ys,xs=np.where(cell[:,:,3]>160)
        anchors.append(round(float(np.median(xs[ys>=ys.max()-6])-W/2),1))
        frames.append(cv.resize(cell,(144,168),interpolation=cv.INTER_AREA))
    cap.release()
    frames.extend(frames[:4])
    atlas=np.stack(frames).reshape(8,16,168,144,4).transpose(0,2,1,3,4).reshape(8*168,16*144,4)
    Image.fromarray(atlas).save(target/(group+'-steps.webp'),quality=91)
    (target/(group+'-steps.json')).write_text(json.dumps(anchors))
    print(group,anchors[:36],flush=True)
