"""Stabilise jersey lettering in a video lane when there is a visible number panel."""
import cv2 as cv
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from functools import lru_cache

@lru_cache(None)
def digits(number):
    im=Image.new('L',(96,64))
    font=ImageFont.truetype('DejaVuSansCondensed-Bold.ttf',48)
    ImageDraw.Draw(im).text((48,32),str(number),font=font,anchor='mm',fill=255)
    return np.array(im.crop(im.getbbox()))

def stabilize(crop,number):
    r,g,b,a=cv.split(crop.astype(np.int16))
    fabric=np.uint8((r>g+45)&(b>g+20)&(a>150))
    # Raised hands and helmet stripes are excluded by requiring ink enclosed in fabric.
    ink=np.uint8((g>80)&(g>r*.6)&(b>r*.62)&(a>180))
    ink[cv.blur(fabric*255,(23,19))<60]=0
    count,labels,stats,_=cv.connectedComponentsWithStats(cv.dilate(ink,np.ones((3,7),'uint8')))
    if count<2:return
    x,y,w,h,area=stats[1+np.argmax(stats[1:,4])]
    if not 13<=h<=48 or not 12<=w<=63 or area<135 or y<16 or y>len(crop)*.6:return
    band=crop[y:y+h,x:x+w,:3]
    mask=ink[y:y+h,x:x+w]
    cloth=fabric[y:y+h,x:x+w]
    if cloth.mean()<.19 or mask.mean()<.13:return
    patch=digits(number)
    width=min(int(h*patch.shape[1]/patch.shape[0]),int(1.45*w))
    center=x+w//2
    left=center-width//2
    if left<0 or left+width>crop.shape[1]:return
    # Match the local fabric, leaving any occluding hands and hair intact.
    colour=np.median(band[cloth>0],axis=0)
    region=mask>0
    band[region]=colour
    target=crop[y+1:y+h-1,left:left+width,:3]
    alpha=cv.resize(patch,(width,h-2),interpolation=cv.INTER_AREA)/255.
    alpha*=np.maximum(fabric,ink)[y+1:y+h-1,left:left+width]
    target[:]=target*(1-alpha[:,:,None])+np.clip(colour[0]*.56+120,155,250)*alpha[:,:,None]
