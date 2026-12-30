import fs from 'fs';import zlib from 'zlib';import {MeshoptSimplifier as S,MeshoptEncoder as E} from 'meshoptimizer';await S.ready;await E.ready;
const O=process.env.RIGS+'/bake/',D=O+'raw/';
for(const n of process.argv.slice(2)){const rd=(e,T)=>{const b=fs.readFileSync(D+n+'.'+e);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
 const P=rd('p',Float32Array),N=rd('n',Float32Array),U=rd('u',Float32Array),J=rd('j',Uint8Array),W=rd('w',Uint8Array),I=rd('i',Uint32Array),V=P.length/3;
 // the head keeps more detail: scale it up for the error metric
 const A=new Float32Array(V*5);for(let i=0;i<V;i++){A.set(N.subarray(i*3,i*3+3),i*5);A[i*5+3]=U[i*2];A[i*5+4]=U[i*2+1]}
 const Q=P.slice();for(let i=0;i<V;i++){if(Q[i*3+1]>.84){Q[i*3]*=1.8;Q[i*3+2]*=1.8;Q[i*3+1]=.84+(Q[i*3+1]-.84)*1.8}}
 const go=(src,t,e)=>S.simplifyWithAttributes(src,Q,3,A,5,[.03,.03,.03,.05,.05],null,t*3,e,[])[0];
 // no triangle on a body is longer than a hand: anything that is, is a stray thread
 const solid=a=>{const o=[];for(let t=0;t<a.length;t+=3){let L=0;for(const[x,y]of[[0,1],[1,2],[2,0]]){const i=a[t+x]*3,j=a[t+y]*3;L=Math.max(L,Math.hypot(P[i]-P[j],P[i+1]-P[j+1],P[i+2]-P[j+2]))}if(L<.15)o.push(a[t],a[t+1],a[t+2])}return new Uint32Array(o)};
 let hi=go(I,60000,.02),lo=go(hi,8000,.2);if(lo.length>9000*3)lo=S.simplifySloppy?lo:lo;
 hi=solid(hi);lo=solid(lo);
 const [re,cnt]=E.reorderMesh(hi,true,true);const map=new Int32Array(V).fill(-1);for(let i=0;i<re.length;i++)if(re[i]!==0xffffffff)map[i]=re[i];
 const lo2=lo.map(i=>map[i]);const old=new Uint32Array(cnt);map.forEach((m,i)=>{if(m>=0)old[m]=i});
 const pos=new Uint16Array(cnt*3),nor=new Int8Array(cnt*3),uv=new Uint16Array(cnt*2),sj=new Uint8Array(cnt*4),sw=new Uint8Array(cnt*4);
 for(let i=0;i<cnt;i++){const o=old[i];for(let k=0;k<3;k++){pos[i*3+k]=Math.round((P[o*3+k]+(k==1?.1:.6))/1.2*65535);nor[i*3+k]=Math.round(N[o*3+k]*127)}for(let k=0;k<2;k++)uv[i*2+k]=Math.round(Math.min(1,Math.max(0,U[o*2+k]))*65535);for(let k=0;k<4;k++){sj[i*4+k]=J[o*4+k];sw[i*4+k]=W[o*4+k]}}
 const delta=(a,c)=>{const o=new a.constructor(a.length),n=a.length/c;for(let k=0;k<c;k++){let p=0;for(let i=0;i<n;i++){const v=a[i*c+k];o[k*n+i]=v-p;p=v}}return o};const split=a=>{const b=new Uint8Array(a.buffer,a.byteOffset,a.byteLength),h=b.length/2,o=new Uint8Array(b.length);for(let i=0;i<h;i++){o[i]=b[i*2];o[h+i]=b[i*2+1]}return o};
 const zz=a=>{const o=new Uint16Array(a.length);let p=0;for(let i=0;i<a.length;i++){const d=((a[i]-p)<<16)>>16;o[i]=(d<<1)^(d>>15);p=a[i]}return o};
 if(cnt>65535)throw n+' too many vertices '+cnt;
 const head=Buffer.from(JSON.stringify({...JSON.parse(fs.readFileSync(D+n+'.json')),v:cnt,hi:hi.length,lo:lo2.length}));const len=Buffer.alloc(4);len.writeUInt32LE(head.length);
 const body=Buffer.concat([len,head,split(delta(pos,3)),delta(nor,3),split(delta(uv,2)),delta(sj,4),delta(sw,4),split(zz(hi)),split(zz(lo2))].map(b=>Buffer.from(b.buffer??b,b.byteOffset??0,b.byteLength??b.length)));
 const z=zlib.gzipSync(body,{level:9});fs.writeFileSync(O+n+'.bin',z);console.log(n,'verts',cnt,'hi',hi.length/3,'lo',lo2.length/3,'kB',z.length>>10)}
