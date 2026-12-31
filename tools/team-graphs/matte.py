import cv2 as cv
import numpy as np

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
