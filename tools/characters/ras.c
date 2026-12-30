#include <math.h>
#include <string.h>
// rasterise triangles in uv space, writing triangle id and barycentrics
void ras(const float*uv,const int*I,int nt,int S,int*id,float*b){for(int i=0;i<S*S;i++)id[i]=-1;
 for(int t=0;t<nt;t++){const float*A=uv+2*I[3*t],*B=uv+2*I[3*t+1],*C=uv+2*I[3*t+2];float ax=A[0]*S-.5f,ay=A[1]*S-.5f,bx=B[0]*S-.5f,by=B[1]*S-.5f,cx=C[0]*S-.5f,cy=C[1]*S-.5f;float d=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);if(fabsf(d)<1e-9f)continue;
  int x0=floorf(fminf(ax,fminf(bx,cx))),x1=ceilf(fmaxf(ax,fmaxf(bx,cx))),y0=floorf(fminf(ay,fminf(by,cy))),y1=ceilf(fmaxf(ay,fmaxf(by,cy)));if(x0<0)x0=0;if(y0<0)y0=0;if(x1>=S)x1=S-1;if(y1>=S)y1=S-1;
  for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float v=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/d,w=((bx-ax)*(y-ay)-(by-ay)*(x-ax))/d,u=1-v-w;if(u<-.02f||v<-.02f||w<-.02f)continue;int k=y*S+x;id[k]=t;b[2*k]=v;b[2*k+1]=w;}}}
// ortho z-buffer: pixel -> triangle id, bary. P in pixel coords, z bigger = nearer
void zb(const float*P,const int*I,int nt,int W,int H,int*id,float*b,float*z){for(int i=0;i<W*H;i++){id[i]=-1;z[i]=-1e9;}
 for(int t=0;t<nt;t++){const float*A=P+3*I[3*t],*B=P+3*I[3*t+1],*C=P+3*I[3*t+2];float d=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(fabsf(d)<1e-9f)continue;
  int x0=floorf(fminf(A[0],fminf(B[0],C[0]))),x1=ceilf(fmaxf(A[0],fmaxf(B[0],C[0]))),y0=floorf(fminf(A[1],fminf(B[1],C[1]))),y1=ceilf(fmaxf(A[1],fmaxf(B[1],C[1])));if(x0<0)x0=0;if(y0<0)y0=0;if(x1>=W)x1=W-1;if(y1>=H)y1=H-1;
  for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float v=((x-A[0])*(C[1]-A[1])-(y-A[1])*(C[0]-A[0]))/d,w=((B[0]-A[0])*(y-A[1])-(B[1]-A[1])*(x-A[0]))/d,u=1-v-w;if(u<0||v<0||w<0)continue;float q=u*A[2]+v*B[2]+w*C[2];int k=y*W+x;if(q>z[k]){z[k]=q;id[k]=t;b[2*k]=v;b[2*k+1]=w;}}}}
