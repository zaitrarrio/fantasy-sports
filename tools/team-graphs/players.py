"""Build individual run sheets from both filmed strides, jersey and portrait data.
Run after pack.py. Each sheet contains two front and two rear takes."""
import subprocess, json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
root=Path(__file__).resolve().parents[2]/'web'
public=root/'public'
out=public/'motions'/'players'
out.mkdir(exist_ok=True)
cmd="""import {athletes} from './src/lib/registry.ts'
import {lookOf} from './src/watch/looks.ts'
console.log(JSON.stringify(athletes.filter(a=>a.league!=='soccer'&&a.club).map(a=>({...a,skin:lookOf(a.id).skin}))))"""
players=json.loads(subprocess.check_output(['node','--input-type=module','-e',cmd],cwd=root))
font=ImageFont.truetype(sys.argv[1] if len(sys.argv)>1 else 'DejaVuSansCondensed-Bold.ttf',22)

def sample(a):
    if a['league']=='football':
        return int(a['skin'][1:3],16)
    portrait=np.asarray(Image.open(public/'athletes'/(a['id']+'.webp')).convert('RGB').resize((120,140))).astype(float)
    r,g,b=portrait[11:54,44:76].transpose(2,0,1)
    mask=(r>g+13)&(r>b+25)&(r<249)&(g>b*.96)
    return int(np.percentile(r[mask],68)) if mask.sum()>22 else 135

def sheet(a,source):
    result=Image.new('RGBA',(16*108,4*126))
    level=sample(a)
    for line,row in enumerate([2,3,13,14]):
        for frame in range(16):
            x,y=frame*192,row*224
            pic=source.crop((x,y,x+192,y+224))
            rgb=np.array(pic)
            r,g,b,alpha=rgb.astype(float).transpose(2,0,1)
            # The torso is the largest continuous panel of fabric near centre.
            fabric=(r>g+38)&(b>g+19)&(alpha>200)
            top=np.where(alpha>170)[0].min()
            cy=top+(50 if a['league']!='basketball' else 55)
            pos=np.where(fabric[cy-10:cy+10,65:127])[1]
            cx=65+int(np.median(pos)) if len(pos) else 96
            skin=(r>g+13)&(g>b-5)&(alpha>100)&~fabric
            base={'football':189,'gridiron':113,'basketball':122}[a['league']]
            factor=np.clip(level/base,.59,1.68)
            rgb[skin,:3]=np.clip(rgb[skin,:3]*factor,0,255)
            # Mask lettering behind crossing arms and hair.
            mask=Image.new('L',pic.size)
            ImageDraw.Draw(mask).text((cx,cy),str(a['number']),anchor='mm',font=font,fill=255,stroke_width=0)
            ink=(np.asarray(mask).astype(float)/255*fabric)[...,None]
            rgb[:,:,:3]=rgb[:,:,:3]*(1-ink)+np.clip(r*.7+84,0,253)[...,None]*ink
            result.paste(Image.fromarray(rgb).resize((108,126),Image.Resampling.LANCZOS),(frame*108,line*126))
    result.save(out/(a['id']+'.webp'),quality=91,method=3)

for league,name in [('basketball','hoop'),('gridiron','grid'),('football','women')]:
    src=Image.open(public/'motions'/(name+'.webp')).convert('RGBA')
    for a in players:
        if a['league']==league:sheet(a,src)
    print(league,flush=True)
