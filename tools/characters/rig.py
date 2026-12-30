import os
RIGS=os.path.join(os.environ['RIGS'],'');PORTRAITS=os.path.join(os.environ.get('PORTRAITS','.'),'')
import numpy as np,json,struct,io
from PIL import Image
D=RIGS
CT={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def qmat(q):
    x,y,z,w=q;return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def load(n):
    b=open(D+n+'.glb','rb').read();L=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+L]);B=b[28+L:]
    def acc(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0);c=NC[a['type']];t=CT[a['componentType']];st=v.get('byteStride')
        if st and st!=c*np.dtype(t).itemsize: return np.lib.stride_tricks.as_strided(np.frombuffer(B,np.uint8,offset=o)[:],(a['count'],c*np.dtype(t).itemsize),(st,1)).copy().view(t)
        return np.frombuffer(B,t,a['count']*c,o).reshape(a['count'],c).copy()
    m=j['meshes'][0]['primitives'][0];A=m['attributes'];S=j['skins'][0]
    def img(i):
        im=j['images'][j['textures'][i]['source']];v=j['bufferViews'][im['bufferView']];return Image.open(io.BytesIO(B[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])).convert('RGB')
    mt=j['materials'][m['material']]
    N=j['nodes'];par={}
    for i,q in enumerate(N):
        for c in q.get('children',[]):par[c]=i
    def world(i):
        q=N[i]
        if 'matrix' in q: M=np.array(q['matrix']).reshape(4,4).T
        else:
            M=np.eye(4);M[:3,:3]=qmat(q.get('rotation',[0,0,0,1]))*np.array(q.get('scale',[1,1,1]));M[:3,3]=q.get('translation',[0,0,0])
        return world(par[i])@M if i in par else M
    J=S['joints'];names=[N[i]['name'] for i in J]
    return dict(j=j,P=acc(A['POSITION']),Nn=acc(A['NORMAL']),UV=acc(A['TEXCOORD_0']),I=acc(m['indices']).ravel().astype(np.int64).reshape(-1,3),JI=acc(A['JOINTS_0']).astype(int),W=acc(A['WEIGHTS_0']).astype(np.float32),names=names,world=np.array([world(i) for i in J]),ibm=acc(S['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1),parent=[J.index(par[i]) if par.get(i) in J else -1 for i in J],local=[N[i] for i in J],img=img,mat=mt,B=B)
