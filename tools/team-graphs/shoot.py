"""Run next to refs/ and out/ in the fastvideo-ots h3-orbit environment."""
import hashlib, subprocess, time
from pathlib import Path
from types import SimpleNamespace
from fastvideo_ots.h3 import H3
from PIL import Image

def plan(i):
    side, front, back = [f'run{i*3+j}' for j in range(3)]
    ready, throw, guard = [f'act{i*3+j}' for j in range(3)]
    for tag, pose, direction in [('side',side,'to screen right, strict side profile'),('front',front,'directly toward camera'),('back',back,'away from camera, back view')]:
        yield tag,pose,pose,'Runs '+direction+' continuously with powerful alternating strides and arms pumping, full steady sprint in slow motion on an invisible treadmill.'
    yield 'idle',ready,ready,'Remains in this athletic ready stance breathing, bouncing lightly on toes, subtly shifting weight.'
    yield 'block',ready,guard,'Raises both hands to block an opponent, planting both feet and leaning forward.'
    yield 'guard',guard,guard,'Keeps both hands up and presses forward repeatedly bracing against imaginary opponent without moving feet.'
    yield 'shoot',throw,ready,('Jumps up, releases a basketball up to the right with a wrist flick, lands back in ready stance.' if i==2 else 'Throws one tight spiral to the right. Right arm sweeps across body in follow through, feet planted.')
    for tag,pose,way in [('side',side,'right'),('front',front,'toward camera'),('back',back,'away from camera')]:
        yield 'start-'+tag,ready,pose,'Accelerates from standing into a sprint '+way+' on the spot, arms pumping.'
    yield 'gather',ready,throw,'Receives one ball in hands then prepares to throw it.'
    if i!=2:
        yield 'fall',ready,None,'Loses balance, falls forward onto the ground and stays lying on the ground.'
args=SimpleNamespace(backend='h3-orbit',weights='/workspace/weights',fps=24,width=832,height=480,steps=4,frames=124,references=[],last_image=None,image='start.png',prompt='init')
engine=H3(args)
for i,group in enumerate(['grid','women','hoop']):
    for k,(tag,start,end,prompt) in enumerate(plan(i)):
        dst=Path('out')/(group+'-'+tag+'.mp4')
        if dst.exists():continue
        args.image='refs/'+start+'.jpg'
        args.last_image='refs/'+end+'.jpg' if end else None
        args.prompt=prompt+' Full body photoreal athlete in magenta kit, always centered in frame from head to shoes. Fixed camera. Solid bright green chroma screen background and green floor unchanged. No additional objects or people.'
        args.seed=2310+i*20+k
        t=time.time()
        engine._orbit(args,'raw.mp4')
        subprocess.run(['ffmpeg','-loglevel','error','-y','-i','raw.mp4','-an','-c:v','copy',str(dst)],check=True)
        with open('out/list.txt','a') as f:print(hashlib.sha256(dst.read_bytes()).hexdigest(),dst.name,file=f)
        print(dst.name,time.time()-t,flush=True)
