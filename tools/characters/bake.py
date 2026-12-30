import os
RIGS=os.path.join(os.environ['RIGS'],'');PORTRAITS=os.path.join(os.environ.get('PORTRAITS','.'),'')
import numpy as np,cv2,sys,os,re,dlib,face_recognition_models as frm
from geo import *;from tex import *
from scipy.interpolate import RBFInterpolator;from scipy.spatial import cKDTree
from PIL import Image
OUT=RIGS+'bake/';os.makedirs(OUT,exist_ok=True);S=2048
det=dlib.get_frontal_face_detector();lm=dlib.shape_predictor(frm.pose_predictor_model_location())
SK=dict(a="e8c3ab",b="d9ab8c",c="bd8a66",d="8f5f42",e="6a4230",f="4c2e22");HR=dict(k="17110f",n="3a2418",m="6a4427",g="c79a5f",l="dcbf8c",r="8d3a1c")
s=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../web/src/watch/looks.ts')).read();CODE=dict((a or b,c) for a,b,c in re.findall(r'(?:"([a-z-]+)"|\b([a-z]+)): "([a-f][a-z][a-z])"',s))
hexlab=lambda h:lab(np.array([[[int(h[i:i+2],16) for i in(0,2,4)]]],np.float32))[0,0]
lab=lambda a:cv2.cvtColor(np.clip(a,0,255).astype(np.float32)/255,cv2.COLOR_RGB2LAB);rgb=lambda a:np.clip(cv2.cvtColor(a.astype(np.float32),cv2.COLOR_LAB2RGB)*255,0,255)
FW,FH,FS=750,900,5000
def marks(img):
    g=cv2.createCLAHE(2.5,(8,8)).apply(cv2.cvtColor(img,cv2.COLOR_RGB2GRAY))
    for up in(0,1,2):
        r=det(g,up)
        if r: r=max(r,key=lambda q:q.area());return np.array([[q.x,q.y] for q in lm(g,r).parts()],float)
def template(n,fb=False):
    g=build(n);P,N,W,I,J,ix=g['P'],g['N'],g['W'],g['I'],g['J'],g['ix'];im=np.asarray(g['r']['img'](1))
    if im.shape[0]!=S: im=cv2.resize(im,(S,S),interpolation=cv2.INTER_AREA)
    i,b=atlas(g['UV'],I,S);on=(i>=0).reshape(S,S);names=np.array(g['names'])
    grp=lambda *k:np.array([any(q in a for q in k) for a in names])
    R=np.stack([W[:,grp('Thigh','Calf')].sum(1),W[:,grp('Foot','ToeBase')].sum(1),W[:,grp('Upperarm','Forearm','Hand')].sum(1),W[:,grp('Head','Neck')].sum(1),W[:,grp('Hand')].sum(1)],1)
    pm=lerp(P,I,i,b).reshape(S,S,3);nm=lerp(N,I,i,b).reshape(S,S,3);rm=lerp(R.astype(np.float32),I,i,b).reshape(S,S,5)
    L=lab(im);y=pm[...,1];x=pm[...,0];z=pm[...,2];C=np.hypot(L[...,1],L[...,2]);legs,foot,arms,head,hand=np.moveaxis(rm,2,0)
    # how far along the arm: 0 shoulder, 1 wrist
    ta=np.zeros((S,S),np.float32)
    for s_,sg in(('L',1),('R',-1)):
        a,h=J[ix[s_+'_Upperarm']],J[ix[s_+'_Hand']];d=h-a;q=((pm-a)@d)/(d@d);ta=np.where(x*sg>0,q,ta)
    # head window from the front
    cy=.915;sc=FS;vi,vb,vz=view(P,I,0,cy,sc,FW,FH);vuv=lerp(g['UV'],I,vi,vb).reshape(FH,FW,2);F=cv2.remap(im,vuv[...,0].astype(np.float32)*S-.5,vuv[...,1].astype(np.float32)*S-.5,cv2.INTER_LINEAR);F[(vi<0).reshape(FH,FW)]=90
    return dict(g=g,im=im,on=on,pm=pm,nm=nm,L=L,C=C,y=y,x=x,z=z,legs=legs,foot=foot,arms=arms,head=head,hand=hand,ta=ta,F=F,vz=vz,cy=cy,i=i,b=b)

TPL={"brenner":"brenner","anker":"anker","mensah":"mensah","linden":"linden","ibarra":"ibarra","okafor":"okafor","talvi":"talvi","kovac":"kovac","harrow":"harrow","tara-corvo":"tara-corvo","renner":"renner","solis":"solis","halden":"halden",
"kira-vance":"tara-corvo","weiss":"kovac","ndiaye":"okafor","solace":"linden","holloway":"kovac","kowalska":"talvi","andrade":"ibarra","ashford":"kovac","bara":"anker","strom":"talvi","vasquez":"harrow","fenn":"tara-corvo","adeleke":"linden","falk":"brenner","kestrel":"tara-corvo"}
def fill(a,on):
    d,l=cv2.distanceTransformWithLabels((~on).astype(np.uint8),cv2.DIST_L2,3,labelType=cv2.DIST_LABEL_PIXEL);k=np.zeros(l.max()+1,int);yy,xx=np.nonzero(on);k[l[yy,xx]]=yy*on.shape[1]+xx;return a.reshape(-1,*a.shape[2:])[k[l]]
def portrait_face(a,mt):
    im=np.asarray(Image.open(PORTRAITS+a+'.jpg').convert('RGB'));up=cv2.resize(im[:560],None,fx=3,fy=3,interpolation=cv2.INTER_CUBIC);q=marks(cv2.resize(im[:560],None,fx=2,fy=2,interpolation=cv2.INTER_CUBIC))*1.5
    f=RBFInterpolator(mt,q,kernel='thin_plate_spline',smoothing=3.);gx,gy=np.meshgrid(np.arange(0,FW+9,10),np.arange(0,FH+9,10));M=f(np.stack([gx.ravel(),gy.ravel()],1).astype(float)).reshape(*gx.shape,2).astype(np.float32)
    M=cv2.resize(M,None,fx=10,fy=10,interpolation=cv2.INTER_LINEAR)
    A=cv2.warpAffine(M,np.float32([[1,0,-4.5],[0,1,-4.5]]),(M.shape[1],M.shape[0]),borderMode=cv2.BORDER_REPLICATE)[:FH,:FW]
    return cv2.remap(up,A[...,0],A[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
def hullmask(mt):
    up=mt[17:27].copy();h=mt[8,1]-mt[17:27,1].mean();cx_=up[:,0].mean();hw=abs(up[:,0]-cx_).max();up[:,1]-=h*(.20+.24*np.sqrt(np.clip(1-((up[:,0]-cx_)/hw)**2,0,1)));up[:,0]=(up[:,0]-cx_)*.95+cx_;jaw=mt[1:16].copy();c=mt.mean(0);jaw=c+(jaw-c)*.94
    m=np.zeros((FH,FW),np.uint8);cv2.fillConvexPoly(m,cv2.convexHull(np.concatenate([jaw,up]).astype(np.int32)),255);return m
def nblur(a,w,s):
    b=cv2.GaussianBlur(a*w[...,None],(0,0),s);d=cv2.GaussianBlur(w,(0,0),s);return b/np.maximum(d,1e-3)[...,None]
def features(mt):
    m=np.zeros((FH,FW),np.uint8)
    for a,b,g in((17,22,10),(22,27,10),(36,42,16),(42,48,16),(48,60,14),(31,36,12)):
        h=cv2.convexHull(mt[a:b].astype(np.int32));cv2.fillConvexPoly(m,h,255);cv2.polylines(m,[h],True,255,g*2)
    cv2.line(m,tuple(mt[28].astype(int)),tuple(mt[33].astype(int)),255,26);return cv2.GaussianBlur(m,(0,0),9).astype(np.float32)[...,None]/255
def relight(img,mask,target,mt):
    A=lab(cv2.bilateralFilter(img,5,18,3));w=(mask>0).astype(np.float32);lo=nblur(A,w,55);ft=features(mt);sm=nblur(cv2.bilateralFilter(A,9,14,8),w,7);A=A*ft+(lo+(sm-lo)*.42+(A-sm)*.22)*(1-ft);med=np.median(A[mask>0],0);O=A.copy()
    O[...,0]=target[0]+(A[...,0]-lo[...,0])*1.02+(lo[...,0]-med[0])*.18;d=O[...,0]-target[0];O[...,0]=target[0]+np.where(d>0,12*np.tanh(d*.8/12),d*.9);O[...,1:]=target[1:]+(A[...,1:]-lo[...,1:])*.75+(lo[...,1:]-med[1:])*.1;return O
def regions(t):
    x,y,z,L,C=t['x'],t['y'],t['z'],t['L'],t['C'];g=t['g'];J,ix=g['J'],g['ix'];on=t['on'];l0=L[...,0]
    skinny=(C>13)&(l0>13)
    hemK=.40 if t['n'] in('ibarra','tara-corvo') else .378
    leg=(t['legs']+t['foot']>.45)&(y<.47)
    # one straight edge round the top of the sock, at the height where most of the way round stops being sock
    top_=.262
    for h_ in np.arange(.262,.306,.004):
        q_=leg&(abs(y-h_)<.003);top_=h_ if q_.sum()>50 and (~skinny[q_]).mean()>.5 else top_
    sock=leg&(y<top_);shorts=~sock&((y>hemK+.016)|((y>hemK-.02)&~skinny))&(leg|(t['arms']<.5))&(y<.50)
    if t['n']=='okafor': sock=leg&(y<.285);shorts=~sock&(y>hemK)&(leg|(t['arms']<.5))&(y<.5)
    boot=(t['foot']>.4)&(y<.072)&(z>J[ix['L_Foot']][2]-.004)|(t['foot']+t['legs']>.4)&(y<.05);sock&=~boot
    arm=(t['arms']>.5)&(abs(x)>.045)
    sleeve=arm&((t['ta']<.315)|((t['ta']<.39)&~skinny));bare=arm&~sleeve
    trunk=on&~leg&~arm&~shorts
    nk=(J[ix['NeckTwist01']]+J[ix['Head']])/2;hz=J[ix['Head']][2];r=np.hypot(x-nk[0],z-nk[2])
    chin=t['cy']+(FH/2-t['mt'][8,1])/FS;brow=t['cy']+(FH/2-t['mt'][19,1])/FS;top=brow+(brow-chin)*.8
    fs=t['fs'];hair_c=np.median(L[(y>.975)&on],0);ds=np.linalg.norm((L-fs)*[.7,1,1],axis=-1);dh=np.linalg.norm((L-hair_c)*[.7,1,1],axis=-1)
    colsk=(ds<dh*.95)
    hd=trunk&(y>.80)
    hm=cv2.dilate(t['hull'],np.ones((27,27)));ih=cv2.remap(hm,(x*FS+FW/2).astype(np.float32),(FH/2-(y-t['cy'])*FS).astype(np.float32),cv2.INTER_NEAREST)>0
    neck=hd&(y<chin+.018)&(r<.037)&((colsk)|(l0>25))&(y>.815)
    neck|=hd&(y>chin-.02)&(y<chin+.03)&(abs(x-t['fx'])<.036)&(z>nk[2]+.012)&(y<chin+.004+.35*np.maximum(0,z-nk[2]-.02))
    v=trunk&(y>.775)&(y<=.83)&skinny&(z>nk[2]-.01)&(abs(x)<.04)&(ds<30) # open collar
    front=hd&ih&(y>chin-.004)&(y<top+.012)&(z>hz+.018)&(abs(x)<.058)
    face=front&(colsk|((y<brow+.01)&(abs(x-t['fx'])<.036)))
    ear=hd&(y>chin+.01)&(y<brow+.006)&(z>hz-.022)&(z<=hz+.03)&(abs(x)>.034)&colsk&(ds<26)&(t['n'] not in('renner','solis','halden','anker','mensah','ibarra','talvi'))
    skinh=face|neck|ear|v
    cut,wd=dict(okafor=(.74,.075),mensah=(.75,.05),ibarra=(.80,.05),harrow=(.79,.028),solis=(.8,.05)).get(t['n'],(.70,.06) if t['n']=='tara-corvo' else (2.,0.))
    if t['n']=='tara-corvo': neck|=hd&(y>.835)&(y<.88)&(r<.047)&(z>nk[2]-.022)
    neck|=hd&(y<.872)&(r<.041)&(z<=nk[2]+.012)
    tied=t['n'] in('talvi','kovac','linden','harrow','brenner','anker','halden');trap=(y<.868)&(r>.040)&((z>nk[2]-.012)|tied|(abs(x-nk[0])>.05))&((z>nk[2]-.02)|(t['n']!='brenner'))
    side=hd&(y<chin)&~neck&(z>nk[2]-.012);neck|=side&(l0>25)&skinny&(r<.05)&(t['n'] in('talvi','kovac','linden','brenner','harrow','tara-corvo'));trap|=side&(l0<14)&(y<.868)&(L[...,1]<3)
    head=trunk&(((y>.838)&~trap)|((y>cut)&(z<nk[2]-.012)&(abs(x)<wd)))
    hue=(L[...,1]>3.5)&(l0>5)&(l0<80)&(L[...,2]>1)|((C>20)&(L[...,2]>9)&(L[...,1]>-3)&(l0<80))
    strand=trunk&~skinh&hue&(abs(x)<.12)&(y>.64)&(t['n'] in('halden','talvi','ibarra','solis','renner','anker'))
    # hair over the shirt: let each spot take the colour most of its neighbours in space have
    box=trunk&~skinh&(y>.62)&(y<.875)&(abs(x)<.14);yy,xx=np.nonzero(box);yy,xx=yy[::7],xx[::7];pt=t['pm'][yy,xx];from_=cKDTree(pt);vt=np.array([strand[yy[k],xx[k]].mean() if len(k) else 0 for k in from_.query_ball_point(pt,.011)]);yb,xb=np.nonzero(box);_,nn=from_.query(t['pm'][yb,xb],workers=2);o=np.zeros_like(strand);o[yb,xb]=(vt[nn]>.3)&(t['n'] in('halden','talvi','ibarra','solis','renner','anker'));strand=o&~head|(o&trap)
    hair=((head&~skinh)|strand)&~skinh
    shirt=trunk&~hair&~skinh|sleeve
    if t['n']=='anker': m_=hair&(y<.85)&(abs(x-nk[0])<.03)&(z>nk[2]);hair&=~m_;shirt|=m_
    m_=shirt&(y>.843)&(r<.055)&~arm;to=(t['n'] in('talvi','kovac','linden','harrow','brenner','okafor','tara-corvo'))|(z>nk[2]+.02);skinh=skinh|(m_&to);hair=hair|(m_&~to);shirt=shirt&~m_
    # settle speckles round the collar by a vote in space
    box=trunk&(y>.775)&(y<.885)&(abs(x)<.12);yb,xb=np.nonzero(box);yy,xx=yb[::9],xb[::9];pt=t['pm'][yy,xx];lbl=np.where(hair,2,np.where(skinh,1,0))[yy,xx];tr_=cKDTree(pt);d_,k_=tr_.query(pt,60,workers=2);vote=np.stack([((lbl[k_]==c)).mean(1) for c in range(3)],1).argmax(1)
    _,nn=tr_.query(t['pm'][yb,xb],workers=2);v_=vote[nn];hair[yb,xb]=v_==2;skinh[yb,xb]=v_==1;shirt[yb,xb]=v_==0
    return dict(sock=sock,shorts=shorts,boot=boot,bare=bare,legskin=leg&~sock&~shorts&~boot,skinh=skinh,hair=hair,shirt=shirt)
def down(a,k): return cv2.resize(a,(k,k),interpolation=cv2.INTER_AREA)
def bake(a,t,Z=1024):
    on=t['on'];R=t['R'];L=t['L'];c=CODE[a];sk,hr=hexlab(SK[c[0]]),hexlab(HR[c[1]]);hr=hexlab('5e2a1c') if a=='kira-vance' else hr;sk[0]-=(sk[0]-35)*.17;hr*=np.array([.84,.8,.85]) if hr[0]>30 else 1;O=np.zeros_like(L);O[...,0]=30
    n=lambda m,tg,k,lo,hi,kc=.3:O.__setitem__(m,np.concatenate([(tg[0]+np.clip((L[m][:,:1]-np.median(L[m][:,0]))*k,lo,hi)),tg[1:]+np.clip((L[m][:,1:]-np.median(L[m][:,1:],0))*kc,-5,5)],1))
    for m,k in((R['bare'],.35),(R['legskin'],.45),(R['skinh'],.3)):
        if m.any(): n(m,sk,k,-9,7,.15)
    h=hr.copy();h[0]=max(h[0],12);n(R['hair'],h,.5,-14 if h[0]>30 else -7,13 if h[0]>30 else 8,.12)
    m=R['boot'];O[m]=np.stack([np.clip(L[m][:,0]*.9,6,70),L[m][:,1]*.1,L[m][:,2]*.1],1)
    # face from the portrait
    M=t['hull'];F=relight(portrait_face(a,t['mt']),M,sk,t['mt']);w=cv2.GaussianBlur(cv2.erode(M,np.ones((31,31))),(0,0),13).astype(np.float32)/255
    px=(t['x']*FS+FW/2).astype(np.float32);py=(FH/2-(t['y']-t['cy'])*FS).astype(np.float32);f=cv2.remap(F.astype(np.float32),px,py,cv2.INTER_LINEAR);wt=cv2.remap(w,px,py,cv2.INTER_LINEAR);vz=cv2.remap(t['vz'].astype(np.float32),px,py,cv2.INTER_NEAREST)
    wt*=np.clip((t['nm'][...,2]-.12)/.25,0,1)*(t['z']>vz-.006)*on*(t['z']>t['g']['J'][t['g']['ix']['Head']][2]);O=O*(1-wt[...,None])+f*wt[...,None]
    o=fill(rgb(O).astype(np.uint8),on);Image.fromarray(down(o,Z)).save(OUT+a+'.webp',quality=84,method=6);return down(o,Z)
def calm(t,shirt,top=.81):
    # the old names and numbers are pressed into the relief; smooth them out where the new ones go
    nm=np.asarray(t['g']['r']['img'](0).resize((S,S),Image.LANCZOS)).astype(np.float32);z=(shirt&(abs(t['x'])<.09)&(t['y']>.55)&(t['y']<top)).astype(np.float32);w=(t['on']&shirt).astype(np.float32);b=nblur(nm,w,11);k=(cv2.GaussianBlur(z,(0,0),6)*w)[...,None]
    return down(np.clip(nm*(1-k)+b*k,0,255).astype(np.uint8),1024)
def masks(n,t):
    R=t['R'];m=np.zeros((S,S,3),np.uint8);m[...,0]=R['shirt']*255;m[...,1]=(R['shorts']|R['sock'])*255;m[...,2]=np.where(R['bare'],np.clip(60+195*t['ta'],60,255),0);m=fill(m,t['on']);Image.fromarray(down(m,512)).save(OUT+n+'-m.webp',quality=90,method=6)
    Image.fromarray(calm(t,R['shirt'])).save(OUT+n+'-n.webp',quality=82,method=6)
def prep(n):
    t=template(n);t['n']=n;t['mt']=marks(t['F']);t['hull']=hullmask(t['mt']);t['fs']=np.median(lab(t['F'])[t['hull']>0],0);t['fx']=(t['mt'][27,0]-FW/2)/FS;t['R']=regions(t);return t
def front(t,tex,k=300,h=.24,cy=.9,sgn=1):
    i,b,_=view(t['g']['P'],t['g']['I'],0,cy,k/h,k,k,sgn);uv=lerp(t['g']['UV'],t['g']['I'],i,b);z=tex.shape[0];o=cv2.remap(tex,(uv[:,0]*z-.5).reshape(k,k).astype(np.float32),(uv[:,1]*z-.5).reshape(k,k).astype(np.float32),cv2.INTER_LINEAR);o[(i<0).reshape(k,k)]=70;return o
def job(n):
    t=prep(n);masks(n,t);out=[]
    seg=np.zeros((S,S,3),np.uint8);R=t['R']
    for k,c in dict(shirt=(40,40,200),shorts=(200,40,200),sock=(40,200,200),boot=(120,120,120),bare=(240,170,130),legskin=(240,130,90),skinh=(255,200,160),hair=(120,60,10)).items(): seg[R[k]]=c
    out.append(('zz-'+n,np.hstack([front(t,seg,300,1.05,.5),front(t,seg,300,1.05,.5,-1),front(t,seg),front(t,seg,300,.24,.9,-1)])))
    for a,b in TPL.items():
        if b==n: o=bake(a,t);out.append((a,np.hstack([front(t,o),front(t,o,300,.24,.9,-1)])))
    return out
def rose():
    t=template('rose');t['n']='rose';on,y,x,z,L,C=[t[k] for k in('on','y','x','z','L','C')];l0=L[...,0];red=(L[...,1]>22)&(C>28)&(L[...,1]>L[...,2]*1.05);arm=(t['arms']>.5)&(abs(x)>.045);ta=t['ta']
    leg=(t['legs']+t['foot']>.45)&(y<.53);boot=(y<.125);helm=(y>.835)&(t['head']>.3)|(y>.9);face=helm&(z>.035)&(L[...,2]>14)&(l0>30)&(L[...,1]<L[...,2]*1.15)&(abs(x)<.045)&(y<.94)
    hand=(ta>.93)&arm;skin=arm&~hand&(ta>.24)&~red;shirt=on&~leg&~helm&~arm|arm&~hand&~skin;hm=helm&~face&(red|(L[...,1]<-6))&((y>.925)|((z<.025)&(y>.875))) # painted shell, its stripe included
    belt=(y>.487)&(y<.51)&~arm;low=leg&~boot&~belt;shirt&=~belt|arm
    m=np.zeros((S,S,3),np.uint8);m[...,0]=shirt*255;m[...,1]=(low|hm)*255;m[...,2]=np.where(skin,np.clip(60+195*ta,60,255),np.where(face,60,0));Image.fromarray(down(fill(m,on),1024)).save(OUT+'rose-m.webp',quality=90,method=6)
    O=L.copy();sk=hexlab(SK['b'])
    for q,k in((skin,.35),(face,.75)):
        md=np.median(L[q],0);O[q]=np.stack([sk[0]+np.clip((L[q][:,0]-md[0])*k,-40,8),*[(sk[c]+np.clip((L[q][:,c]-md[c])*.3,-5,5)) for c in(1,2)]],1)
    q=boot|hand|belt;O[q,1:]*=.12
    q=shirt|low|hm;O[q]=[50,0,0]
    q=helm&~face&~hm;dark=(y<.945)&(l0<75);O[q&dark,0]=np.clip(L[q&dark][:,0]*.45,4,26);O[q,1:]*=.08
    o=fill(rgb(O).astype(np.uint8),on);Image.fromarray(down(o,1024)).save(OUT+'rose.webp',quality=84,method=6);Image.fromarray(calm(t,shirt)).save(OUT+'rose-n.webp',quality=82,method=6)
    seg=down(m,1024);d=down(o,1024);return [('zz',np.hstack([front(t,seg,600,1.05,.5),front(t,seg,600,1.05,.5,-1),front(t,seg,600),front(t,d,600,1.05,.5),front(t,d,600)]))]
if __name__=='__main__':
    if sys.argv[1:]==['rose']: Image.fromarray(rose()[0][1]).save('/tmp/a3.jpg');sys.exit()
    import multiprocessing as mp
    T=sorted(set(TPL.values()));T=[n for n in T if len(sys.argv)<2 or n in sys.argv[1:]]
    with mp.Pool(2) as p: r=sum(p.map(job,T,1),[])
    A=[b for a,b in r if a[:2]!='zz'];Z=[b for a,b in r if a[:2]=='zz']
    print([a for a,b in r if a[:2]!='zz'])
    while len(A)%4:A.append(A[0]*0)
    while len(Z)%2:Z.append(Z[0]*0)
    Image.fromarray(np.vstack([np.hstack(A[i:i+4]) for i in range(0,len(A),4)])).save('/tmp/a1.jpg',quality=90)
    Image.fromarray(np.vstack([np.hstack(Z[i:i+2]) for i in range(0,len(Z),2)])).save('/tmp/a2.jpg')
