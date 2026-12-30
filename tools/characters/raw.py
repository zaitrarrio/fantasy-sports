import os
RIGS=os.path.join(os.environ['RIGS'],'');PORTRAITS=os.path.join(os.environ.get('PORTRAITS','.'),'')
import json;from geo import *
import sys
for n in sys.argv[1:]:
    g=build(n)
    if n not in GL:
        from PIL import Image;g=shells(n,g,np.asarray(Image.open(RIGS+'bake/'+n+'-m.webp').convert('RGB')))
    k,w=top4(g['W']);q=np.floor(w*255+.5).astype(int);q[:,0]+=255-q.sum(1);r=g['r'];d=RIGS+'bake/raw/'+n
    for a,b in (('p',g['P'].astype(np.float32)),('n',g['N'].astype(np.float32)),('u',g['UV'].astype(np.float32)),('i',g['I'].astype(np.uint32)),('j',k.astype(np.uint8)),('w',q.astype(np.uint8))): np.ascontiguousarray(b).tofile(d+'.'+a)
    json.dump(dict(joints=[dict(name=a,parent=p,t=l.get('translation',[0,0,0]),q=l.get('rotation',[0,0,0,1])) for a,p,l in zip(r['names'],r['parent'],r['local'])]),open(d+'.json','w'))
