import os
RIGS=os.path.join(os.environ['RIGS'],'');PORTRAITS=os.path.join(os.environ.get('PORTRAITS','.'),'')
import numpy as np,ctypes,cv2
L=ctypes.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'ras.so'));p=lambda a:a.ctypes.data_as(ctypes.c_void_p)
def atlas(uv,I,S):
    uv=np.ascontiguousarray(uv,np.float32);I=np.ascontiguousarray(I,np.int32);i=np.empty(S*S,np.int32);b=np.zeros((S*S,2),np.float32);L.ras(p(uv),p(I),len(I),S,p(i),p(b));return i,b
def lerp(A,I,i,b):
    m=i>=0;o=np.zeros((len(i),A.shape[1]),np.float32);t=I[i[m]];v,w=b[m,0:1],b[m,1:2];o[m]=A[t[:,0]]*(1-v-w)+A[t[:,1]]*v+A[t[:,2]]*w;return o
def view(P,I,cx,cy,sc,W,H,sgn=1):
    Q=np.stack([(P[:,0]*sgn-cx)*sc+W/2,H/2-(P[:,1]-cy)*sc,P[:,2]*sgn],1).astype(np.float32);Q=np.ascontiguousarray(Q);I=np.ascontiguousarray(I,np.int32);i=np.empty(W*H,np.int32);b=np.zeros((W*H,2),np.float32);z=np.empty(W*H,np.float32);L.zb(p(Q),p(I),len(I),W,H,p(i),p(b),p(z));return i,b,z.reshape(H,W)
