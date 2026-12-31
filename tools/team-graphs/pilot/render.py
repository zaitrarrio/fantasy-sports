"""One numbered athlete per division. Run in the same environment as shoot.py."""
import hashlib, subprocess, sys
from PIL import Image
from pathlib import Path
from types import SimpleNamespace
from fastvideo_ots.h3 import H3

players={'grid-0':'male American football quarterback number 12','rose':'female American football running back number 33, long ponytail','hoop-0':'male basketball point guard number 3, curly hair and trimmed beard'}
moves={
 'ready':'Stays in this ready stance, breathing, eyes scanning left and right, lightly shifting weight between both planted feet.',
 'brace':'Plants both feet, bends knees into a wide defensive stance, pushes both open hands forward at chest height to block and leans in, then resets.',
 'drive':'Explodes into a full sprint in side profile facing screen right with powerful alternating strides and pumps both arms, running on the spot on an invisible treadmill, brakes and settles.',
 'shuffle':'Shuffles laterally with two low quick defensive side steps, then back with bent knees, feet never cross.',
 'reach':'Stretches both hands out to the right high at shoulder level to make an imaginary catch, pulls both hands firmly into chest, returns to ready stance.',
 'cut':'Plants the right foot, lowers hips sharply, pivots to the left to evade an opponent, pushes off and returns to original facing.',
 'rise':'Jumps vertically with both arms raised slightly overhead to block an incoming pass, lands softly bending knees, resets.',
 'burst':'Sprints straight toward the camera pumping both arms in strong strides on an invisible treadmill, staying centered, brakes and resets.',
 'action':{'grid-0':'Takes a short drop step back, cocks right arm and performs a powerful overhand quarterback throw towards screen right, follows through across body, resets.', 'rose':'Tucks an imaginary football against right ribs, drives the left palm forward in a stiff arm, shoulder low, resets.','hoop-0':'Shoots an imaginary basketball with a textbook short jump shot, hands rise together, right wrist snaps forward, holds follow through then resets.'}}
args=SimpleNamespace(backend='h3-orbit',weights='/workspace/weights',fps=24,width=832,height=480,steps=4,frames=124,references=[],last_image=None,image='start.png',prompt='init')
engine=H3(args)
out=Path('out')
out.mkdir(exist_ok=True)
for j,(move,prompt) in enumerate(moves.items()):
 for i,(player,who) in enumerate(players.items()):
    wide="--wide" in sys.argv
    if wide and not (move=="rise" or move=="action"):continue
    dst=out/(player+'-'+move+('-wide' if wide else '')+'.mp4')
    if dst.exists():continue
    args.image=args.last_image=f'pilot/{player}.jpg'
    args.prompt=f'Photorealistic full body {who} in a magenta uniform. '+(prompt[player] if isinstance(prompt,dict) else prompt)+' Entire athlete head to shoes always stays inside frame, steady distance. Locked camera. Flat solid chroma green background and floor. Identical uniform and jersey number. Empty hands. No ball, no other objects or people.'
    args.seed=7010+3*j+i
    if wide:
        base=Image.open(args.image).convert("RGB")
        ref=Image.new('RGB',base.size,(0,255,0))
        ref.paste(base.resize((592,342),Image.Resampling.LANCZOS),(120,111))
        ref.save('wide.png')
        args.image=args.last_image='wide.png'
        args.seed+=601
    engine._orbit(args,'raw.mp4')
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i','raw.mp4','-an','-c:v','copy',str(dst)],check=True)
    with open(out/'list.txt','a') as f:print(hashlib.sha256(dst.read_bytes()).hexdigest(),dst.name,file=f)
    print(dst.name,flush=True)
