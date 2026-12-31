"""π-H3 Orbit worker. One GPU per process, one work directory per GPU."""
import json, os, subprocess, sys, time
from pathlib import Path
from types import SimpleNamespace
from fastvideo_ots.h3 import H3

moves = {
'ready':'breathes and shifts weight between planted feet, scanning left to right',
'brace':'bends knees, digs both feet in and extends open hands forward to block',
'drive':'turns to right side profile, sprints in place on an invisible treadmill pumping arms powerfully',
'shuffle':'takes quick defensive side steps left then right in a low wide stance',
'reach':'reaches forward with open hands at chest height to catch an imaginary pass then secures it against chest',
'cut':'plants right foot, drops hips and sharply cuts to the left with powerful arm swing',
'rise':'jumps straight up with both arms overhead to intercept a high pass, lands with bent knees',
'burst':'sprints in place directly facing camera on an invisible treadmill with powerful alternating strides',
'action':('drops back, cocks right arm and throws an imaginary American football overhand towards screen right, follows through','shoots a jump shot with imaginary basketball, extending right arm overhead and holding wrist flick, lands softly'),
'right':'plants left foot and drives off hard to the right with lowered shoulders, stops sharply',
'back':'turns around for a rear three quarter view, runs in place away from camera, looking over shoulder',
'contact':('lowers shoulder, steps into a controlled wrap tackle, both arms scoop around an imaginary opponent at waist height, drives feet','lunges low and swipes at an imaginary basketball with right hand, pulling back into defensive stance'),
'recover':'drops to one knee, braces on floor with one hand and pushes back up into a low stance',
'low':'sinks very low to scoop up an imaginary low pass with both hands, pulls it to chest',
'carry':('tucks imaginary football tight under left arm and drives right palm forward in a stiff arm','repeatedly dribbles an imaginary basketball low with the right hand, springing from foot to foot'),
'cross':('spins on one planted foot to evade a defender, showing the back of jersey and turning to face camera again','performs a basketball crossover dribble with imaginary ball, rocking shoulders and shifting weight hard from right to left'),
'pump':'celebrates victory with a forceful double fist pump and a yell',
'dance':'celebrates by dancing with quick footwork and shimmying shoulders, swinging elbows',
'sky':'celebrates pointing both index fingers up to the sky, looking up',
'flex':'celebrates flexing both biceps in a strong victory pose',
'heart':'celebrates tapping chest twice then pointing straight toward camera',
'bow':'celebrates arms spread wide and bows to the crowd',
}
if __name__=='__main__':
 root=Path(sys.argv[1])
 roster=json.loads((root/'roster.json').read_text())
 args=SimpleNamespace(backend='h3-orbit',weights='/workspace/weights',fps=24,width=832,height=480,steps=4,frames=124,references=[],last_image=None,image='start.png',prompt='init')
 engine=H3(args)
 jobs=list(range(48))
 # Interleave divisions, keeping each pair together in the download queue.
 for j in sorted(jobs,key=lambda j:(j%16,j//16)):
    i=2*j
    sport=['female American football','male American football','male basketball'][i//32]
    for k,(name,instruction) in enumerate(moves.items()):
        path=root/'raw'/f'{j:02}-{k:02}.mp4'
        lock=root/'locks'/path.stem
        if path.exists():continue
        try:lock.mkdir()
        except FileExistsError:continue
        if isinstance(instruction,tuple):instruction=instruction[int(i>=64)]
        args.image=args.last_image=str(root/'frames'/f'{j}.jpg')
        args.prompt=f"Two separate adult {sport} athletes in magenta uniforms numbers {roster[i]['number']} and {roster[i+1]['number']}, training side by side without touching, each centered in their own half of the screen. Each athlete independently {instruction}, then resets. Photorealistic full body, constant distance, locked wide camera. Head and shoes always visible. Solid chroma green floor and background. Identical uniforms throughout. Empty hands, no balls, no props, no other people."
        args.seed=196000+j*100+k
        start=time.time()
        engine._orbit(args,'raw.mp4')
        tmp=path.with_suffix('.part')
        subprocess.run(['ffmpeg','-loglevel','error','-y','-i','raw.mp4','-an','-c:v','copy','-f','mp4',str(tmp)],check=True)
        tmp.rename(path)
        print(path.name,round(time.time()-start,1),flush=True)
