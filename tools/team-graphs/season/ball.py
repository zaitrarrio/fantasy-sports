"""Find frames with a ball already held in a keyed take, to avoid a second game ball."""
from pathlib import Path
import json,cv2 as cv
import numpy as np
cv.setNumThreads(1)
base=Path(__file__).resolve().parent
web=base.parents[2]/'web'
def visible(a,k,scale,hoops):
    b,g,r,alpha=cv.split(a.astype(np.int16))
    # Round foreground areas that are neither uniform fabric nor white equipment.
    body=(alpha>160)
    jersey=(r>g+43)&(b>g+17)
    if not jersey.any():return False
    mask=body&~jersey&(b<135)&(g<155)&(b<=g+10)
    if not hoops:mask&=(g<87)&(r<167)&(r>g+12)
    dist=cv.distanceTransform(np.uint8(mask),cv.DIST_L2,5)*scale
    y,x=np.indices(dist.shape)
    if hoops:
        cy=np.median(np.where(jersey)[0])
        if k in [14,15,11,13]:
            dist[y<cy]=0
        else:
            # Exclude the head above the shoulder line, except when a raised ball
            # and the head form two separate candidates.
            peaky,peakx=np.where((dist>5.6)&(dist==cv.dilate(dist,np.ones((9,9),'uint8'))))
            if len(peaky)>1 and peaky.min()+11<np.percentile(np.where(jersey)[0],5) and peaky.max()-peaky.min()>13:
                return True
            dist[y<np.percentile(np.where(jersey)[0],5)+2]=0
    return bool(dist.max()>(5.7 if hoops else 4.1))

def detect(player,scales):
    img=cv.imread(str(web/'public/motions/season'/(player+'.webp')),cv.IMREAD_UNCHANGED)
    hoops=player.startswith('hoop-')
    result={}
    for k in ([4,8,11,13,14,15] if hoops else [4,8,13,14]):
        frames=[visible(img[140*k:140*(k+1),f*120:(f+1)*120],k,scales[k],hoops) for f in range(24)]
        # Shots transition to free flight. Eliminate isolated detections near the reset.
        if k==8:frames[16:]=[False]*8
        frames=[v and (frames[i-1] or frames[i+1]) if 0<i<23 else False for i,v in enumerate(frames)]
        if k in [4,8]:
            seen=np.flatnonzero(frames)
            if len(seen)>1:frames[seen[0]:seen[-1]+1]=[True]*(seen[-1]+1-seen[0])
        result[k]=sum(int(flag)<<f for f,flag in enumerate(frames))
    return result
