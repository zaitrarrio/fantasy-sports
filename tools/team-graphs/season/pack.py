"""Pack two independent keyed animation loops per take. Input: downloaded raw directory."""
import sys, json, hashlib
from lettering import stabilize
from pathlib import Path
from PIL import Image
import cv2 as cv
import numpy as np
cv.setNumThreads(1)
base=Path(__file__).resolve().parent
roster=json.loads((base/'roster.json').read_text())
out=base.parents[2]/'web/public/motions/season'
out.mkdir(exist_ok=True)
raw=Path(sys.argv[1])
review=raw.parent/'review'
review.mkdir(exist_ok=True)
W,H,N=120,140,24
picks=set(np.round(np.linspace(0,123,N)).astype(int))

def key(a,player):
    b,g,r=cv.split(a.astype(np.int16))
    diff=g-np.maximum(b,r)
    count,label,stats,_=cv.connectedComponentsWithStats(np.uint8(diff<35))
    if count<2:return None
    main=1+np.argmax(stats[1:,4])
    x,y,w,h,size=map(int,stats[main])
    if size<3200 or x<=1 or y<=1 or x+w>=a.shape[1]-1 or y+h>=479 or h<95 or w>320:return None
    matte=np.clip((65-diff)*4,0,255)*cv.dilate(np.uint8(label==main),np.ones((3,3),'uint8'))
    g=np.minimum(g,(b+r)*.56+3).astype(np.int16)
    frame=cv.merge([r,g,b,matte]).astype('uint8')
    stabilize(frame[y:y+h,x:x+w],player['number'])
    hips=np.where(matte[y+int(.4*h):y+int(.62*h),:]>140)[1]
    cx=float(np.median(hips)) if len(hips) else x+w/2
    return frame,x,y,w,h,cx

def repair(src,side,player):
    # If one of the fixed samples clipped, re-time from the full 24 fps take.
    # Permit the inside arm to cross the centre line while the players are separate.
    cap=cv.VideoCapture(str(src),cv.CAP_FFMPEG,[cv.CAP_PROP_N_THREADS,1])
    good=[]
    for i in range(124):
        ok,a=cap.read()
        if not ok:raise ValueError('Truncated '+str(src))
        pic=key(a[:,max(0,416*side-70):416*(side+1)+70],player)
        if pic is not None:good.append(pic)
    cap.release()
    if len(good)<N:raise ValueError('Insufficient usable frames '+str(src))
    return [good[i] for i in np.round(np.linspace(0,len(good)-1,N)).astype(int)]

def row(pics,k,src,side,player):
    skipped=sum(p is None for p in pics)
    frames=repair(src,side,player) if skipped else pics
    jump=k in (6,8)
    ground=int(np.median([p[2]+p[4] for p in [frames[0],frames[-1]]]))
    def floor(p):
        return max(ground,p[2]+p[4]) if jump else p[2]+p[4]
    scale=min(114/244,135/max(floor(p)-p[2] for p in frames),116/max(p[3] for p in frames))
    line=[]
    for p in frames:
        frame,x,y,w,h,cx=p
        cx=np.clip(cx,x+w-58/scale,x+58/scale)
        mat=np.float32([[scale,0,W/2-cx*scale],[0,scale,H-2-floor(p)*scale]])
        line.append(cv.warpAffine(frame,mat,(W,H)))
    return np.stack(line),round(114/244/scale,3),skipped

def pack(j):
    rows=[[],[]]
    scales=[[],[]]
    skipped=[[],[]]
    hashes=[]
    for k in range(22):
        src=raw/f'{j:02}-{k:02}.mp4'
        hashes.append(hashlib.sha256(src.read_bytes()).hexdigest())
        cap=cv.VideoCapture(str(src),cv.CAP_FFMPEG,[cv.CAP_PROP_N_THREADS,1])
        pics=[[],[]]
        for f in range(124):
            if not cap.grab():raise ValueError('Truncated '+str(src))
            if f in picks:
                a=cap.retrieve()[1]
                for s in range(2):pics[s].append(key(a[:,416*s:416*(s+1)],roster[2*j+s]))
        cap.release()
        for s in range(2):
            line,scale,bad=row(pics[s],k,src,s,roster[2*j+s])
            rows[s].append(line)
            scales[s].append(scale)
            skipped[s].append(bad)
    for s in range(2):
        name=roster[2*j+s]['id']
        atlas=np.stack(rows[s])
        for k,scale in enumerate(scales[s]):
            zoom=cv.getRotationMatrix2D((W/2,H-2),0,scales[s][0]/scale)
            atlas[k,0]=atlas[k,-1]=cv.warpAffine(atlas[0,0],zoom,(W,H))
        def flatten(a):
            return Image.fromarray(a.transpose(0,2,1,3,4).reshape(len(a)*H,-1,4))
        flatten(atlas).save(out/(name+'.webp'),quality=88,method=3)
        frames=flatten(atlas[:,1::5])
        bg=Image.new('RGB',frames.size,'#455662')
        bg.paste(frames,mask=frames.getchannel('A'))
        bg.resize((300,1540)).save(review/(name+'.jpg'),quality=90)
        (review/(name+'.json')).write_text(json.dumps(dict(scales=scales[s],skipped=skipped[s],sha256=hashes)))
    print(j,sum(map(sum,skipped)),flush=True)
if __name__=='__main__':
    for arg in sys.argv[2:]:pack(int(arg))
