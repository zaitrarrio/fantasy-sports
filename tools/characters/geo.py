import os
RIGS=os.path.join(os.environ['RIGS'],'');PORTRAITS=os.path.join(os.environ.get('PORTRAITS','.'),'')
import numpy as np,sys
from rig import load
from scipy.sparse import coo_matrix,csr_matrix
from scipy.sparse.csgraph import connected_components
GL={'brenner','kira-vance','rose'}
def canon(v): return np.stack([-v[...,2],v[...,1],v[...,0]],-1)
def seg(P,a,b):
    d=b-a;t=((P-a)@d)/(d@d);tc=np.clip(t,0,1);return np.linalg.norm(P-(a+tc[:,None]*d),axis=1),t
def build(n):
    r=load(n);P=canon(r['P']);N=canon(r['Nn']);J=canon(r['world'][:,:3,3]);ix={a:i for i,a in enumerate(r['names'])};nj=len(ix);V=len(P)
    W=np.zeros((V,nj),np.float32);np.add.at(W,(np.arange(V)[:,None].repeat(4,1),r['JI']),r['W'])
    im=np.asarray(r['img'](1));H=im.shape[0];uv=r['UV'];c=im[np.clip((uv[:,1]*H).astype(int),0,H-1),np.clip((uv[:,0]*H).astype(int),0,H-1)].astype(np.float32)
    lum=c.max(1)
    # weld for smoothing
    key=np.round(P*20000).astype(np.int64);_,wid=np.unique(key,axis=0,return_inverse=True);wid=wid.ravel();nw=wid.max()+1
    I=r['I'];E=np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]);e=wid[E];A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(nw,nw)).tocsr();A=((A+A.T)>0).astype(np.float32);deg=np.maximum(np.asarray(A.sum(1)).ravel(),1)
    first=np.zeros(nw,int);first[wid]=np.arange(V);Pw=P[first]
    def wavg(x): s=np.zeros(nw);np.add.at(s,wid,x);return s/np.bincount(wid,minlength=nw)
    lw=wavg(lum);side_arm=np.zeros(nw,int)
    for s,sg in (('L',1),('R',-1)):
        f,h=J[ix[s+'_Forearm']],J[ix[s+'_Hand']];u=J[ix[s+'_Upperarm']];d=(h-f)/np.linalg.norm(h-f);tip=h+d*.15
        df,tf=seg(Pw,f,h);dh,th=seg(Pw,h-d*.01,tip);arm=((df<.04)&(tf>-.02))|((dh<(.075 if n in GL else .055))&(th>0))
        arm&=Pw[:,0]*sg>.06
        body=np.zeros(nw,bool)
        # legs and trunk volume
        t0,t1=J[ix[s+'_Thigh']],J[ix[s+'_Calf']];dt,_=seg(Pw,t0,t1)
        if n in GL: body=dt<.06
        else: body=(lw<62)&(dt<.1)
        ok=arm&~body;x=ok.astype(np.float32)
        for _ in range(14): x=np.where(arm,.5*x+.5*(A@x)/deg,0)
        ok=arm&(x>.5)
        # keep the piece attached to the forearm
        nc,lab=connected_components(A[ok][:,ok],directed=False);big=np.bincount(lab,minlength=nc);id_=np.nonzero(ok)[0];keep=big[lab]>400;m=np.zeros(nw,bool);m[id_[keep]]=True;side_arm[m]=sg
    # stragglers wholly inside the hand reach stay with the body
    sa=side_arm[wid]
    G={'L':[ix[a] for a in ix if a.startswith('L_') and any(k in a for k in('Forearm','Hand'))],'R':[ix[a] for a in ix if a.startswith('R_') and any(k in a for k in('Forearm','Hand'))]}
    up={'L':[ix['L_Upperarm'],ix['L_UpperarmTwist01'],ix['L_UpperarmTwist02']],'R':[ix['R_Upperarm'],ix['R_UpperarmTwist01'],ix['R_UpperarmTwist02']]}
    W2=W.copy()
    for s,sg in (('L',1),('R',-1)):
        m=sa==sg;keepj=np.zeros(nj,bool);keepj[G[s]+up[s]]=True
        W2[np.ix_(m,~keepj)]=0
        lost=m&(W2.sum(1)<.35) # give them the arm bone they sit on
        f,h=J[ix[s+'_Forearm']],J[ix[s+'_Hand']];_,t=seg(P,f,h);q=np.clip((t-.86)/.2,0,1)
        W2[lost]=0;W2[lost,ix[s+'_Hand']]=q[lost];W2[lost,ix[s+'_ForearmTwist02']]=1-q[lost]
        notarm=(sa!=sg)&(P[:,0]*sg<np.inf)
        # body vertices drop hand and forearm influence, except around the elbow and above
        elbow=seg(P,J[ix[s+'_Upperarm']],J[ix[s+'_Forearm']])[0]<.05
        z=notarm&~elbow;W2[np.ix_(z,np.array(G[s]))]=0
    bad=W2.sum(1)<.35
    # refill from nearest leg/trunk bone
    if bad.any():
        good=np.nonzero(~bad&(sa==0))[0];from scipy.spatial import cKDTree
        _,k=cKDTree(P[good]).query(P[bad]);W2[bad]=W2[good[k]]
    W2/=W2.sum(1,keepdims=True)
    # soften the changed weights within each piece
    Ww=np.zeros((nw,nj),np.float32);np.add.at(Ww,wid,W2);Ww/=np.bincount(wid,minlength=nw)[:,None]
    Es=(side_arm[e[:,0]]==side_arm[e[:,1]]);A2=coo_matrix((np.ones(Es.sum()),(e[Es,0],e[Es,1])),(nw,nw)).tocsr();A2=((A2+A2.T)>0).astype(np.float32);d2=np.asarray(A2.sum(1)).ravel()
    for _ in range(6): Ww=np.where(d2[:,None]>0,.5*Ww+.5*(A2@Ww)/np.maximum(d2,1)[:,None],Ww)
    W2=Ww[wid]
    f=sa[I];elb=np.zeros(V,bool)
    for s in 'LR': elb|=np.linalg.norm(P-J[ix[s+'_Forearm']],axis=1)<.06
    cut=((f.max(1)!=f.min(1)))&~elb[I].any(1)
    I2=I[~cut]
    # drop crumbs
    w3=wid[I2];ee=np.concatenate([w3[:,[0,1]],w3[:,[1,2]]]);nc,lab=connected_components(coo_matrix((np.ones(len(ee)),(ee[:,0],ee[:,1])),(nw,nw)),directed=False);sz=np.bincount(lab[w3[:,0]],minlength=nc);I2=I2[sz[lab[w3[:,0]]]>60]
    I2=unstretch(r,W2,I2,n)
    if n not in GL:
        import cv2;lb=cv2.cvtColor(c[None]/255,cv2.COLOR_RGB2LAB)[0];ch=np.hypot(lb[:,1],lb[:,2]);tip_=(sa==0)&(ch>12)&(lb[:,0]>11)&(P[:,1]>.385)&(P[:,1]<.48)&(np.abs(P[:,0])>.055);x=np.zeros(nw,np.float32);np.maximum.at(x,wid,tip_.astype(np.float32));
        for _ in range(3):x=np.maximum(x,((A@x)/deg>.3).astype(np.float32)*(side_arm==0)*(np.abs(Pw[:,0])>.055))
        d_=(x[wid][I2]>0).any(1);print('  fingertip tris',d_.sum());I2=I2[~d_] if d_.sum()<2500 else I2
    I2=crumbs(I2,wid,nw,P)
    if n not in GL:
        W3=flank(P,N,W2,J,ix,sa,r['names']);moved=abs(W3-W2).sum(1)>.3;am=np.array([any(k in a for k in('Upperarm','Forearm','Hand')) for a in r['names']]);limb=(W3[:,am].sum(1)>.45)&~moved;W2=W3
        I2=I2[~(moved[I2].any(1)&limb[I2].any(1))];I2=crumbs(unstretch(r,W2,I2,n,.012,2.6),wid,nw,P)
    print(n,'arm verts',(sa==1).sum(),(sa==-1).sum(),'cut',cut.sum(),'tris',len(I2),'refilled',bad.sum())
    return dict(r=r,P=P,N=N,UV=uv,I=I2,W=W2,J=J,ix=ix,sa=sa,names=r['names'])
def crumbs(I,wid,nw,P):
    w3=wid[I];ee=np.concatenate([w3[:,[0,1]],w3[:,[1,2]]]);nc,lab=connected_components(coo_matrix((np.ones(len(ee)),(ee[:,0],ee[:,1])),(nw,nw)),directed=False);l=lab[w3[:,0]];sz=np.bincount(l,minlength=nc);cy=np.bincount(l,P[I[:,0],1],minlength=nc)/np.maximum(sz,1);cx=np.abs(np.bincount(l,P[I[:,0],0],minlength=nc)/np.maximum(sz,1))
    drop=(sz<60)|((sz<3500)&(cy>.36)&(cy<.6)&(cx>.05));return I[~drop[l]]
import json
CL=json.load(open(RIGS+'clips.json'))['clips']
from rig import qmat
def fk(r,clip,t):
    by={k['joint']:k for k in CL[clip]['tracks']};M=[]
    for i,(a,p,l) in enumerate(zip(r['names'],r['parent'],r['local'])):
        q=l.get('rotation',[0,0,0,1])
        if a in by: T=np.array(by[a]['times']);v=np.array(by[a]['values']).reshape(-1,4);q=v[min(np.searchsorted(T,t),len(T)-1)];q=q/np.linalg.norm(q)
        m=np.eye(4);m[:3,:3]=qmat(q);m[:3,3]=l.get('translation',[0,0,0]);M.append(m if p<0 else M[p]@m)
    return np.array(M)
def deform(r,W,clip,t):
    S=np.einsum('vj,jab->vab',W,fk(r,clip,t)@r['ibm']);return np.einsum('vab,vb->va',S[:,:3,:3],r['P'])+S[:,:3,3]
def unstretch(r,W,I,n,most=.02,times=4):
    L=lambda Q:np.stack([np.linalg.norm(Q[I[:,a]]-Q[I[:,b]],axis=1) for a,b in((0,1),(1,2),(2,0))],1);b0=L(r['P']);bad=np.zeros(len(I),bool)
    for c,t in(('cheer',2),('football_catch',.9),('run',.15),('run',.45),('shoot',1.8),('fall',1.3),('run',.3),('cheer',5),('cheer',8)):
        b=L(deform(r,W,c,t)).max(1);bad|=(b>most)&(b>times*b0.max(1))
    print('  stretched tris cut',bad.sum());return I[~bad]
def flank(P,N,W,J,ix,sa,names):
    """The scans hang the arms against the ribs, and some of the shirt there was bound to the arm. Whatever lies inside the arm and faces out is the body's."""
    from scipy.spatial import cKDTree
    arm=np.array([any(k in a for k in('Upperarm','Forearm','Hand')) for a in names]);W=W.copy()
    for s,sg in(('L',1),('R',-1)):
        a,b,c=(J[ix[s+k]] for k in('_Upperarm','_Forearm','_Hand'));y=P[:,1];ax=np.where(y>b[1],np.interp(y,[b[1],a[1]],[b[0],a[0]]),np.interp(y,[c[1],b[1]],[c[0],b[0]]))
        on=(sa==0)&(P[:,0]*sg>.03)&(y<a[1]-.055)&(y>.45);w=W[:,arm].sum(1);inner=on&((P[:,0]-ax)*sg<-.004)&(N[:,0]*sg>.25)
        good=np.nonzero((sa==0)&(w<.05)&(y<a[1]-.02)&(y>.42)&(P[:,0]*sg>0))[0];m=np.nonzero(inner&(w>.05))[0]
        if len(m): _,k=cKDTree(P[good]).query(P[m],16);W[m]=W[good[k]].mean(1)
        print('  flank',s,len(m))
    return W/W.sum(1,keepdims=True)
def shells(n,g,mask):
    """Clean cloth just under the scanned shorts and shirt. It shows through wherever a hand was cut away, and gives the shorts a straight hem. mask: the baked kit mask."""
    import cv2;from scipy.spatial import cKDTree;from scipy.ndimage import gaussian_filter
    P,W,I,J,ix,sa=g['P'],g['W'],g['I'],g['J'],g['ix'],g['sa'];S=mask.shape[0];uv=g['UV'];m=mask[np.clip((uv[:,1]*S).astype(int),0,S-1),np.clip((uv[:,0]*S).astype(int),0,S-1)];y=P[:,1]
    arm=np.array([any(k in a for k in('Upperarm','Forearm','Hand')) for a in g['names']]);aw=W[:,arm].sum(1);cloth=(m[:,1]>128)&(y>.33)&(y<.56)&(sa==0)&(aw<.2);top=(m[:,0]>128)&(sa==0)&(aw<.25);out=[];drop=np.zeros(len(I),bool)
    def spot(ch):
        d=cv2.distanceTransform((mask[...,ch]>200).astype(np.uint8),cv2.DIST_L2,5);
        if ch==1: # the shorts, not the socks: weigh by where the texel sits on the body
            ok=np.zeros((S,S),np.uint8);q=cloth;ok[np.clip((uv[q,1]*S).astype(int),0,S-1),np.clip((uv[q,0]*S).astype(int),0,S-1)]=1;d=d*cv2.dilate(ok,np.ones((3,3)))
        k=np.unravel_index(d.argmax(),d.shape);return np.array([(k[1]+.5)/S,(k[0]+.5)/S])
    def loft(sel,ys,axis,inset,na,uvp,clip=0):
        q=P[sel];th=np.arctan2(q[:,0]-axis(q[:,1])[:,0],q[:,2]-axis(q[:,1])[:,1]);r=np.hypot(q[:,0]-axis(q[:,1])[:,0],q[:,2]-axis(q[:,1])[:,1]);A=np.linspace(-np.pi,np.pi,na,endpoint=False);R=np.full((len(ys),na),np.nan)
        for i,h in enumerate(ys):
            a=abs(q[:,1]-h)<.014
            for j,t in enumerate(A):
                b=a&(abs((th-t+np.pi)%(2*np.pi)-np.pi)<.14)
                if b.sum()>6: R[i,j]=np.percentile(r[b],55)
        bad=np.isnan(R);yy,xx=np.nonzero(~bad);far=np.stack([np.r_[yy,yy,yy]*1.6,np.r_[xx-na,xx,xx+na]],1);by,bx=np.nonzero(bad)
        if len(by): R[by,bx]=np.r_[R[yy,xx]]  [cKDTree(far).query(np.stack([by*1.6,bx],1),6)[1]%len(yy)].mean(1)
        R=np.minimum(R,gaussian_filter(R,(1.5,3),mode=('nearest','wrap'))+.004);R=gaussian_filter(R,(.6,1.1),mode=('nearest','wrap'))
        c=axis(ys);V=np.stack([c[:,:1]+(R-inset)*np.sin(A),np.repeat(ys[:,None],na,1),c[:,1:]+(R-inset)*np.cos(A)],-1)
        if clip: V[...,0]=np.where(V[...,0]*clip<.0008,.0008*clip,V[...,0])
        pt=V.reshape(-1,3);w=W[sel][cKDTree(q).query(pt,24)[1]].mean(1).reshape(len(ys),na,-1);w=gaussian_filter(w,(1,1.5,0),mode=('nearest','wrap','nearest')).reshape(len(pt),-1)
        a=np.arange(len(ys)-1)[:,None]*na+np.arange(na);b=np.arange(len(ys)-1)[:,None]*na+(np.arange(na)+1)%na;T=np.concatenate([np.stack([a,b,b+na],-1).reshape(-1,3),np.stack([a,b+na,a+na],-1).reshape(-1,3)])
        fn=np.cross(pt[T[:,1]]-pt[T[:,0]],pt[T[:,2]]-pt[T[:,0]]);nn=np.zeros_like(pt);[np.add.at(nn,T[:,k],fn) for k in range(3)];nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-12
        if (nn*(pt-np.stack([axis(pt[:,1])[:,0],pt[:,1],axis(pt[:,1])[:,1]],1))).sum()<0: nn=-nn;T=T[:,::-1]
        out.append((pt,nn,np.repeat(uvp[None],len(pt),0),T,w));return A,R
    for s,sg in(('L',1),('R',-1)):
        a,b=J[ix[s+'_Thigh']],J[ix[s+'_Calf']];axis=lambda h,a=a,b=b:np.stack([np.interp(h,[b[1],a[1]],[b[0],a[0]]),np.interp(h,[b[1],a[1]],[b[2],a[2]])],1);sel=cloth&(P[:,0]*sg>.002);q=P[sel];t=np.arctan2(q[:,0]-axis(q[:,1])[:,0],q[:,2]-axis(q[:,1])[:,1]);lo=[np.percentile(q[k,1],2) for z in np.linspace(-np.pi,np.pi,25)[:-1] for k in[(t>=z)&(t<z+.262)&(q[:,1]<.45)] if k.sum()>10];hem=np.median(lo)-.004
        ys=np.linspace(hem,.505,16);A,R=loft(sel,ys,axis,.0012,56,spot(1),sg)
        c=P[I].mean(1);ci=cloth[I].all(1)&(c[:,0]*sg>0);ca=axis(c[:,1]);tc=np.arctan2(c[:,0]-ca[:,0],c[:,2]-ca[:,1]);rc=np.hypot(c[:,0]-ca[:,0],c[:,2]-ca[:,1]);rs=R[np.clip(np.searchsorted(ys,c[:,1]),0,len(ys)-1),np.round((tc+np.pi)/(2*np.pi)*56).astype(int)%56];drop|=ci&(((rc>rs+.007)&(c[:,1]<.47))|(c[:,1]<hem));print('  hem',s,round(float(hem),3),'rags',int(drop.sum()))
    ty=P[top&(y<.62),1];h0=np.percentile(ty,3)+.004;ys=np.linspace(h0,.765,21);mid=np.array([np.percentile(P[top&(abs(y-h)<.012),2],(4,96)).mean() for h in ys]);mid=np.polyval(np.polyfit(ys,mid,2),ys);loft(top&(y<.79),ys,lambda h:np.stack([np.zeros(len(h)),np.interp(h,ys,mid)],1),.0022,72,spot(0))
    o=len(P);keep=I[~drop];Ps,Ns,Us,Is,Ws=[P],[g['N']],[uv],[keep],[W]
    for p,nn,u,T,w in out: Ps.append(p);Ns.append(nn);Us.append(u);Is.append(T+o);Ws.append(w/w.sum(1,keepdims=True));o+=len(p)
    return dict(g,P=np.concatenate(Ps),N=np.concatenate(Ns),UV=np.concatenate(Us),I=np.concatenate(Is),W=np.concatenate(Ws))
def top4(W):
    k=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,k,1);w[w<.01]=0;w/=w.sum(1,keepdims=True);return k,w
