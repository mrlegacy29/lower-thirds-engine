// the four moving plates, as loops: loop <0 waves 1 aurora 2 gold dust 3 ember> <width> <height> <seconds> <fps> -> rgb48le frames
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#define SH 275
#define TAU 6.2831853f
typedef struct{float r,g,b;}C;
static C hx(unsigned v){C c={((v>>16)&255)/255.f,((v>>8)&255)/255.f,(v&255)/255.f};return c;}
static C mix(C a,C b,float t){t=t<0?0:t>1?1:t;C c={a.r+(b.r-a.r)*t,a.g+(b.g-a.g)*t,a.b+(b.b-a.b)*t};return c;}
static float cl(float v){return v<0?0:v>1?1:v;}
static float ss(float a,float b,float x){x=cl((x-a)/(b-a));return x*x*(3-2*x);}
static float h2(int x,int y){uint32_t h=(uint32_t)x*374761393u+(uint32_t)y*668265263u;h=(h^(h>>13))*1274126177u;return ((h^(h>>16))&0xffffff)/16777215.f;}
static float gn(float x,float y){int i=(int)floorf(x),j=(int)floorf(y);float a=x-i,b=y-j,u=a*a*a*(a*(a*6-15)+10),v=b*b*b*(b*(b*6-15)+10);float g[4];for(int q=0;q<4;q++){int X=i+(q&1),Y=j+(q>>1);float h=h2(X,Y)*TAU;g[q]=cosf(h)*(a-(q&1))+sinf(h)*(b-(q>>1));}float p=g[0]+(g[1]-g[0])*u,r=g[2]+(g[3]-g[2])*u;return .5f+.72f*(p+(r-p)*v);}
static const unsigned P[4][3]={{0x071a3a,0x1d5fb4,0x7fc0ff},{0x101540,0x6a2c92,0x0f6f86},{0x0b0b0c,0x241a0c,0xe8c777},{0x3a0f1c,0xa8431f,0x7a1c30}};
#define ND 150
// w: once round in the length of the loop. What drifted on for a minute goes round in a circle here, at the same pace
static C bg(int k,float X,float Y,float w,float R){C a=hx(P[k][0]),b=hx(P[k][1]),c=hx(P[k][2]);float u=X/1920,v=Y/SH;
 if(k==0){C o=mix(a,b,.10f+.34f*u+.10f*(1-v));float g=0;for(int i=0;i<5;i++){float y=.5f+.22f*sinf(u*(3.1f+.7f*i)+w*(i>3?2:1)+i*1.7f)+.13f*sinf(u*(6.3f-.8f*i)-w+i*2.9f)+(i-2)*.07f;float d=v-y;g+=(d<0?expf(d*42):expf(-d*3.0f))*(.17f+.035f*i);}
  o=mix(o,b,cl(g)*.80f);return mix(o,c,cl(g-.38f)*.26f);}
 if(k==2)return mix(a,b,.25f+.75f*ss(0,1,1-fabsf(v-.9f)*1.1f)*(.6f+.4f*sinf(u*4+w)));
 #define S_(v,p) ((v)*R*sinf(w+(p)))
 #define C_(v,p) ((v)*R*cosf(w+(p)))
 float x=u*2.3f+3.7f,y=v*.55f+1.4f;float q=gn(x+S_(.050f,0),y+C_(.045f,0)),r=gn(x*.9f+S_(.042f,2),y+1.3f+C_(.035f,2));float n=gn(x+1.1f*q+S_(.03f,4),y+1.0f*r+C_(.04f,4)),m=gn(x*.8f+1.2f*r+9.3f,y+.9f*q+S_(.045f,1)+3.1f);C o=mix(a,b,ss(.26f,.78f,n));return mix(o,c,ss(.46f,.84f,m)*.70f);}
int main(int n,char**v){int k=atoi(v[1]),W=atoi(v[2]),H=atoi(v[3]),F=atoi(v[4])*atoi(v[5]);float T=atoi(v[4]),fps=atoi(v[5]),R=T/TAU,K=H/(float)SH;(void)n;
 uint16_t*o=malloc((size_t)W*H*6);float*du=malloc(sizeof(float)*W*H);float VW=W/K; // the part of the 1920 wide art this shows
 for(int f=0;f<F;f++){float t=f/fps,w=TAU*t/T;
  if(k==2){memset(du,0,sizeof(float)*W*H);for(int p=0;p<ND;p++){float z=h2(p,7),r0=(z<.82f?1.4f+2.6f*h2(p,3):7+13*h2(p,3)),sp=9+20*h2(p,9)*(r0>6?1.5f:1);
    // each one lives for one loop, begun at its own time, and is out of sight when it starts again
    float q=fmodf(t/T+h2(p,11),1),life=ss(0,.14f,q)*(1-ss(.80f,1,q)),A=q*T;float X=h2(p,1)*(VW+260)-160+A*sp*.45f,Y=h2(p,2)*(SH+90)-20-A*sp*.32f*(.45f+.55f*h2(p,5))+9*sinf(w*2+p);int tw=1+(int)(h2(p,6)*3.99f);
    float br=(r0>6?.13f:.95f)*(.55f+.45f*sinf(w*tw+p*2.1f))*life,cx=X*K,cy=Y*K,r=r0*K;int a0=(int)(cx-r*1.6f-1),a1=(int)(cx+r*1.6f+2),b0=(int)(cy-r*1.6f-1),b1=(int)(cy+r*1.6f+2);
    for(int j=b0<0?0:b0;j<b1&&j<H;j++)for(int i=a0<0?0:a0;i<a1&&i<W;i++){float D=hypotf(i+.5f-cx,j+.5f-cy)/r;du[j*W+i]+=br*(r0>6?1-ss(.7f,1.25f,D):expf(-D*D*2.2f));}}}
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){C c=bg(k,(x+.5f)/K,(y+.5f)/K,w,R);if(k==2)c=mix(c,hx(P[2][2]),fminf(du[y*W+x],.85f));
   float dz=(h2(x*3+1,y*7+5)+h2(x*5+9,y*3+2)-1)*.9f/255;uint16_t*q=o+(y*W+x)*3;q[0]=(uint16_t)(cl(c.r+dz)*65535);q[1]=(uint16_t)(cl(c.g+dz)*65535);q[2]=(uint16_t)(cl(c.b+dz)*65535);}
  fwrite(o,6,(size_t)W*H,stdout);}
 return 0;}
