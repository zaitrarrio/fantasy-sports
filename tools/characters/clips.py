import os
RIGS=os.path.join(os.environ['RIGS'],'');PORTRAITS=os.path.join(os.environ.get('PORTRAITS','.'),'')
import json,gzip,struct,numpy as np
from geo import *
r=load('linden');names=r['names'];ix={a:i for i,a in enumerate(names)}
for c,T in(('run',.633),('walk',2.333)):
    t=np.linspace(0,T,71);M=np.array([canon(fk(r,c,a)[:,:3,3]) for a in t]);h=M[:,ix['Hip']];l=M[:,ix['L_Foot']]-h;q=M[:,ix['R_Foot']]-h
    print(c,'L z',l[::5,2].round(2),'\n  R z',q[::5,2].round(2),'argmax',t[l[:,2].argmax()],t[q[:,2].argmax()])
t=np.linspace(0,2.46,42);M=np.array([canon(fk(r,'shoot',a)[:,:3,3]) for a in t]);h=M[:,ix['Hip']]
for i in range(0,42,2): print(round(t[i],2),'L',(M[i,ix['L_Foot']]-h[i]).round(2),'R',(M[i,ix['R_Foot']]-h[i]).round(2),'chestfwd',(M[i,ix['R_Clavicle']]-M[i,ix['L_Clavicle']]).round(3))
def samp(c,a,b,fps):
    n=max(2,round((b-a)*fps)+1);o=np.zeros((n,len(names),4))
    by={k['joint']:k for k in CL[c]['tracks']}
    for j,nm in enumerate(names):
        q0=np.array(r['local'][j].get('rotation',[0,0,0,1]))
        if nm not in by:o[:,j]=q0;continue
        T=np.array(by[nm]['times']);v=np.array(by[nm]['values']).reshape(-1,4)
        for i in range(1,len(v)):
            if v[i]@v[i-1]<0:v[i]*=-1
        for k in range(4):o[:,j,k]=np.interp(np.linspace(a,b,n),T,v[:,k])
    return o/np.linalg.norm(o,axis=2,keepdims=True)
S=dict(run=(0,.6333,30),walk=(0,2.3333,24),idle=(0,15.3,6),strike=(4.7,5.6,30),cheer=(0,12,12),catch=(.2,1.7,24))
SRC=dict(strike='football_pass',catch='football_catch');H=[];B=b''
# clips fitted from video, one file each
import glob
for f in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../motion/clips/*.json'))):
    c=json.load(open(f));CL[c['name']]=c;S[c['name']]=(0,c['length'],24)
for k,(a,b,f) in S.items():
    o=samp(SRC.get(k,k),a,b,f);q=np.round(o*32767).astype(np.int16);H.append(dict(name=k,n=len(o),a=a,b=b,**{e:CL[k][e] for e in('mark','lift') if k in CL and e in CL[k]}));x=q.reshape(len(o),-1);d=np.diff(np.concatenate([x[:1]*0,x]).astype(np.int32),axis=0).astype(np.int16).T.copy();y=np.frombuffer(d.tobytes(),np.uint8);B+=y[0::2].tobytes()+y[1::2].tobytes()
h=json.dumps(dict(joints=names,clips=H)).encode();z=gzip.compress(struct.pack('<I',len(h))+h+B,9,mtime=0);open(RIGS+'bake/clips.bin','wb').write(z);print(len(z)>>10,'kB',[(q['name'],q['n']) for q in H])
