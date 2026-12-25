// The everyday frames (overlays/everyday): ten families, three colours each, for any week of the year.
//
// Every family is one small program that draws all of its pieces, so they always belong together:
//   KIND 0  the frame, 1920 by 1080, see-through in the middle
//   KIND 1  the scripture plate        KIND 2  the song plate        KIND 3  the picture plate
// A piece is a function of its place and of T, which goes from 0 to 1 once round: a film of it loops
// without a seam, and it can be drawn as large as wanted (the stills are 3840 dots wide).
//
// tools/render-everyday-media.js turns them into pictures and films.
'use strict';

const LIB = `#version 300 es
precision highp float; precision highp int; out vec4 O;
uniform vec2 R; uniform float SC; uniform int KIND; uniform float T; uniform vec3 C[8]; uniform float V; uniform int AA; uniform float M;
const float PI=3.14159265, TAU=6.28318531; const vec3 AU=vec3(1.,.63,.235);
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h3(ivec2 p,int s){ return vec3(pcg(uvec3(uint(p.x+40000),uint(p.y+40000),uint(s+500))))*(1./4294967296.); }
float vn(vec2 p,int s){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h3(i,s).x,h3(i+ivec2(1,0),s).x,f.x),mix(h3(i+ivec2(0,1),s).x,h3(i+ivec2(1,1),s).x,f.x),f.y); }
float fbm(vec2 p,int n,int s){ float a=.5,r=0.; mat2 m=mat2(.8,-.6,.6,.8); for(int i=0;i<n;i++){ r+=a*vn(p,s+i); p=m*p*2.03+7.1; a*=.5; } return r/(1.-pow(.5,float(n))); }
vec2 loop(float r,float k){ float a=TAU*T+k; return vec2(cos(a),sin(a))*r; }        // a walk round a circle: noise read along it comes back to where it was
vec3 gam(vec3 c){ return pow(clamp(c,0.,1.),vec3(1./2.2)); }
vec3 lin(vec3 c){ return pow(max(c,0.),vec3(2.2)); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
float cov(float d){ return clamp(d*SC*float(AA)*.7+.5,0.,1.); }                      // how much of a dot is inside: d in dots, + inside
// colours are mixed as the screen mixes them. put(): over what is there. lit(): light added to it
void put(inout vec4 a,vec3 c,float o){ a=vec4(c*o,o)+a*(1.-o); }
void dim(inout vec4 a,float o){ a=vec4(a.rgb*(1.-o),o+a.a*(1.-o)); }
void lit(inout vec4 a,vec3 l){ l=max(l,0.); float m=clamp(max(l.r,max(l.g,l.b)),0.,1.); a.rgb=min(a.rgb+l*(1.-a.rgb*.6),1.); a.a=1.-(1.-a.a)*(1.-m); a.a=max(a.a,max(a.r,max(a.g,a.b))); }
float box(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
float MG(){ return M; }                                                 // room round a plate for its shadow
float outer(vec2 p,float r){ return KIND==0?-min(min(p.x,p.y),min(R.x-p.x,R.y-p.y)):box(p-R*.5,R*.5-MG(),r); }   // - inside the piece
float inner(vec2 p,float w,float r){ return box(p-R*.5,R*.5-MG()-w,r); }             // - inside its opening, w in from the edge
// which side of the border: 0 top 1 right 2 bottom 3 left, met at 45 degrees. .x along it from its middle, .y in from the edge
vec2 side(vec2 p,out int k,out float len){ vec2 a=p-MG(), b=R-MG()-p, S=R-2.*MG(); float m=min(min(a.x,a.y),min(b.x,b.y)); if(m==a.y){ k=0; len=S.x; return vec2(a.x-S.x*.5,a.y); } if(m==b.x){ k=1; len=S.y; return vec2(a.y-S.y*.5,b.x); } if(m==b.y){ k=2; len=S.x; return vec2(S.x*.5-a.x,b.y); } k=3; len=S.y; return vec2(S.y*.5-a.y,a.x); }
vec2 sideN(int k){ return k==0?vec2(0,-1):k==1?vec2(1,0):k==2?vec2(0,1):vec2(-1,0); }   // outwards
float round1(vec2 p){ return atan((p.y-R.y*.5)/R.y,(p.x-R.x*.5)/R.x)/TAU; }             // round the piece, 0 to 1
float glint(float a,float at,float k){ return pow(.5+.5*cos(TAU*(a-at)),k); }
// a photographer's studio for metal to reflect
vec3 studio(vec3 r){ float y=r.y, x=r.x; vec3 c=mix(vec3(.035,.032,.034),vec3(.30,.29,.30),smoothstep(-.35,.55,y)); c+=vec3(1.9)*smoothstep(.34,.42,y)*smoothstep(.66,.56,y)*(.55+.45*smoothstep(-.9,.2,x)); c+=vec3(.85)*smoothstep(.80,.90,y); c+=vec3(.55,.40,.26)*smoothstep(-.42,-.62,y)*smoothstep(-.95,-.70,y); c+=vec3(.7)*smoothstep(.62,.70,x)*smoothstep(.92,.80,x); return c; }
vec3 metal(vec3 n,vec3 f0){ vec3 r=reflect(vec3(0,0,-1),n); float fr=pow(1.-clamp(n.z,0.,1.),4.); return studio(r)*mix(f0,vec3(1),fr*.6); }
// a rounded bar of metal, x from -1 to 1 across it, its outward side towards o (y down)
vec3 bar(float x,vec2 o,vec3 f0,float lean){ x=clamp(x,-1.,1.); vec2 v=vec2(o.x,-o.y)*x*.93+vec2(lean,0); return metal(normalize(vec3(v,sqrt(max(.05,1.-dot(v,v))))),f0); }
void shadow(inout vec4 a,vec2 p,float r,float o){ if(KIND==0) return; float d=outer(p-vec2(0,7),r); dim(a,o*exp(-max(d,0.)*max(d,0.)/170.)); }
vec4 art(vec2 p);
void main(){ vec4 s=vec4(0); vec2 f=vec2(gl_FragCoord.x-.5,R.y*SC-gl_FragCoord.y-.5); for(int j=0;j<AA;j++) for(int i=0;i<AA;i++){ vec4 c=art((f+(vec2(i,j)+.5)/float(AA))/SC); s+=clamp(c,0.,1.); } s/=float(AA*AA); float g=(h3(ivec2(f),int(T*600.)).x-.5)/255.; O=s.a>.002?vec4(s.rgb/s.a+g,s.a):vec4(0); }
`;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

const F = [];

/* ------------------------------------------------------------------ simple */

F.push({ id: 'fineline', name: 'Fine Line', level: 'Simple', about: 'A thin double line with cut corners. A glint of light goes slowly round it.',
  colors: [
    { id: 'gold', name: 'Gold', c: ['#8a6424', '#d9ad5b', '#fff0c4', '#0d1322', '#18223a'], ink: '#fbf7ee', soft: '#d8c79f', accent: '#e4bf74' },
    { id: 'silver', name: 'Silver', c: ['#6d7885', '#c3ccd6', '#ffffff', '#12161c', '#20262f'], ink: '#ffffff', soft: '#c4ccd6', accent: '#dfe6ee' },
    { id: 'copper', name: 'Copper', c: ['#7c3f24', '#cf7d52', '#ffdcc2', '#1a1210', '#2b1d19'], ink: '#fdf4ee', soft: '#dcb9a5', accent: '#e39a71' }],
  glsl: `
float cut(vec2 p,float i,float r){ vec2 q=abs(p-R*.5)-(R*.5-MG()-i); return max(max(q.x,q.y),r-length(min(q,0.)+max(q,0.))); }
vec3 wire(vec2 p,float a){ float g=glint(a,T,60.)+glint(a,T+.5,60.), n=.5+.5*sin(TAU*(a*5.)+1.3)*cos(TAU*a*2.); return mix(mix(C[0],C[1],.35+.65*n),C[2],clamp(g+.18*n,0.,1.))*(1.+.35*g); }
vec4 art(vec2 p){ vec4 a=vec4(0); float t=round1(p);
  if(KIND==0){ float e=-outer(p,0.), c=cut(p,34.,30.); dim(a,.46*exp(-e/64.)+.10*exp(-e/190.));
    for(int i=0;i<2;i++){ float d=c+(i==0?0.:11.), w=i==0?2.6:1.; dim(a,.35*exp(-pow(max(abs(cut(p-vec2(0,2.5),34.,30.)+(i==0?0.:11.))-w*.5,0.)/3.2,2.))); put(a,wire(p,t),cov(w*.5-abs(d))*(i==0?1.:.75)); }
    vec2 q=abs(p-R*.5)-vec2(0,R.y*.5-34.); float z=abs(q.x)+abs(q.y); put(a,vec3(.02),cov(15.-z)*.9); put(a,wire(p,t),cov(9.-z)); put(a,vec3(.02),cov(5.-z)*.8);
    float g=glint(t,T,260.)+glint(t,T+.5,260.); lit(a,C[2]*g*(.55*exp(-abs(c)/3.5)+.16*exp(-abs(c)/22.))); return a; }
  float s=cut(p,0.,22.); vec2 u=(p-MG())/(R-2.*MG()); { float d=box(p-vec2(0,8)-R*.5,R*.5-MG(),14.); dim(a,.55*exp(-max(d,0.)*max(d,0.)/150.)); }
  vec3 b=mix(C[4],C[3],smoothstep(0.,1.,u.y))*(1.+.10*(1.-u.x)); put(a,b,cov(-s)*(KIND==2?.90:.96));
  float d1=cut(p,0.,22.)+1.6, d2=cut(p,9.,22.); put(a,wire(p,t),cov(1.6-abs(d1))); put(a,wire(p,t),cov(.6-abs(d2))*.8);
  float g=glint(t,T,120.)+glint(t,T+.5,120.); lit(a,C[2]*g*.5*exp(-abs(d1)/3.)); return a; }` });

F.push({ id: 'brackets', name: 'Brackets', level: 'Simple', about: 'Two bold corners and three slanted bars. Clean, like a sports or news broadcast.',
  colors: [
    { id: 'cobalt', name: 'Cobalt', c: ['#1746d1', '#38a4ff', '#ffffff', '#f7f9fc', '#e3e9f2'], ink: '#101a33', soft: '#4a5a7c', accent: '#1746d1', light: true },
    { id: 'emerald', name: 'Emerald', c: ['#04724d', '#25c78b', '#ffffff', '#f7faf8', '#e2ece7'], ink: '#0d2a20', soft: '#476358', accent: '#04724d', light: true },
    { id: 'coral', name: 'Coral', c: ['#e23d43', '#ff9a62', '#ffffff', '#20242c', '#2d333e'], ink: '#ffffff', soft: '#c9cfda', accent: '#ff8a66' }],
  glsl: `
float bars(vec2 q,float l,float h,float w){ return max(max(-q.x,q.x-l),max(-q.y,q.y-w)); }
vec4 art(vec2 p){ vec4 a=vec4(0); float br=.5+.5*sin(TAU*T);
  if(KIND==0){ float e=-outer(p,0.); dim(a,.30*exp(-e/70.)); 
    for(int k=0;k<2;k++){ vec2 q=k==0?p:R-p; q-=34.; float L=540.+26.*br, H=300.+18.*br, w=13.;
      for(int s=1;s>=0;s--){ vec2 z=q-(s==1?(k==0?vec2(0,6):vec2(0,-6)):vec2(0)); float d=min(max(max(-z.x,z.x-L+z.y*.55),max(-z.y,z.y-w)),max(max(-z.x,z.x-w),max(-z.y,z.y-H)));
        float d2=min(max(max(21.-z.x,z.x-L*.72),max(21.-z.y,z.y-23.5)),max(max(21.-z.x,z.x-23.5),max(21.-z.y,z.y-H*.62)));
        if(s==1){ dim(a,.42*exp(-pow(max(min(d,d2),0.)/9.,2.))); continue; }
        float along=clamp((z.x+z.y)/(L),0.,1.), g=exp(-pow((z.x+z.y-(-200.+1500.*fract(T*2.+float(k)*.5)))/70.,2.)); vec3 c=mix(C[0],C[1],along)*(1.+.10*step(z.y,2.5)); put(a,mix(c,vec3(1),g*.6),cov(-d)); put(a,C[2],cov(-d2)*.95);
        for(int i=0;i<4;i++){ float x=z.x-L+z.y*.55-14.-float(i)*30., f=max(max(-x,x-16.),max(-z.y,z.y-w)); float ph=fract(T*3.-float(i)*.16+float(k)*.5), o=(.95-.24*float(i))*(.62+.38*smoothstep(.0,.25,ph)*smoothstep(.75,.4,ph)); put(a,mix(C[0],C[1],1.),cov(-f)*o); } } }
    return a; }
  float s=outer(p,0.); vec2 S=R-2.*MG(), q=p-MG(), u=q/S; shadow(a,p,0.,.5); vec3 b=mix(C[3],C[4],smoothstep(.1,1.,u.y)); put(a,b,cov(-s)*(KIND==2?.95:.985));
  float w=KIND==3?10.:12.; vec3 c=mix(C[0],C[1],u.y); 
  float g=exp(-pow((q.x+q.y-(-200.+(S.x+S.y+400.)*fract(T*2.)))/80.,2.));
  { float L=S.x*.24, H=S.y*.999, d=max(q.x-w,-q.x); if(KIND==3) d=min(max(max(q.x-w,-q.x),q.y-S.y*.55),max(max(q.y-w,-q.y),q.x-S.x*.42)); put(a,mix(c,vec3(1),g*.5),cov(-max(d,s))); }
  { vec2 z=S-q; float L=KIND==3?S.x*.42:S.x*.16; float d=max(max(z.y-w*.6,-z.y),z.x-L+z.y*.55); if(KIND==3) d=min(max(max(z.y-w,-z.y),z.x-L),max(max(z.x-w,-z.x),z.y-S.y*.55)); put(a,mix(mix(C[1],C[0],z.x/L),vec3(1),g*.5),cov(-max(d,s)));
    if(KIND!=3) for(int i=0;i<4;i++){ float x=z.x-L+z.y*.55-9.-float(i)*20., f=max(max(-x,x-11.),max(-z.y,z.y-w*.6)); float ph=fract(T*3.-float(i)*.16); put(a,C[0],cov(-f)*(.95-.22*float(i))*(.7+.3*smoothstep(.0,.25,ph)*smoothstep(.75,.4,ph))); } }
  return a; }` });

F.push({ id: 'glow', name: 'Edge Light', level: 'Simple', about: 'Soft light round the edge that slowly changes, like the lights behind a stage screen.',
  colors: [
    { id: 'ember', name: 'Ember', c: ['#ff5a1f', '#ffb347', '#ff2e63', '#14090a', '#26100f'], ink: '#fff7f0', soft: '#ffcfae', accent: '#ffb066' },
    { id: 'ocean', name: 'Ocean', c: ['#0a6cff', '#22e0e6', '#4b3bff', '#050d1c', '#0a1a33'], ink: '#f3fbff', soft: '#a9d8f2', accent: '#4fd6ee' },
    { id: 'orchid', name: 'Orchid', c: ['#8b3dff', '#ff5fc4', '#3a6bff', '#0f0819', '#1c1030'], ink: '#fdf6ff', soft: '#dbbcf5', accent: '#e58aff' }],
  glsl: `
vec3 hue(vec2 p){ float g=KIND==0?1.:1.5, a=0., b=0.; for(int i=-2;i<3;i++){ vec2 q=(p+vec2(float(i)*48./g,0.))*.0017*g; a+=fbm(q+loop(.55,0.),2,11)*.2; b+=fbm(q*1.2+loop(.6,2.1)+9.,2,31)*.2; } return gam(mix(mix(lin(C[0]),lin(C[1]),smoothstep(.30,.66,a)),lin(C[2]),smoothstep(.40,.72,b))); }
vec4 art(vec2 p){ vec4 a=vec4(0); vec3 h=hue(p); float n=.45+1.1*smoothstep(.25,.75,fbm(p*.0021+loop(.7,4.)+20.,3,51));
  if(KIND==0){ float d=box(p-R*.5,R*.5-15.,34.), i=max(-d,0.), o=max(d,0.); dim(a,.55*exp(-i/40.)*step(d,0.)+step(0.,d)*.86); put(a,h*.34,cov(d)*.9);
    lit(a,h*n*(.62*exp(-i/15.)+.36*exp(-i/58.))*step(d,0.)); lit(a,h*n*.7*exp(-o/9.)*step(0.,d)); put(a,mix(h,vec3(1),.72),cov(2.1-abs(d+1.))*(.72+.28*n)); return a; }
  float r=KIND==3?22.:30., s=outer(p,r), i=max(-s,0.), o=max(s,0.); vec2 u=(p-MG())/(R-2.*MG()); shadow(a,p,r,.45); lit(a,h*n*(.42*exp(-o/7.)+.12*exp(-o/16.))*step(0.,s)*smoothstep(26.,12.,o));
  put(a,mix(C[4],C[3],u.y),cov(-s)*(KIND==2?.88:.94)); if(s<0.) lit(a,h*n*(.34*exp(-i/9.)+.10*exp(-i/34.))); put(a,mix(h,vec3(1),.66),cov(1.7-abs(s+1.7))*(.75+.25*n)); return a; }` });

/* ------------------------------------------------------------------ medium */

F.push({ id: 'silk', name: 'Silk', level: 'Medium', about: 'Satin, draped along the top and the bottom. It moves as if there were a little air under it.',
  colors: [
    { id: 'navy', name: 'Navy & Gold', c: ['#0f2f6e', '#c08a3a', '#081a42', '#0a1530', '#132552', '#e9c77a'], ink: '#fdf9ef', soft: '#cfd9f0', accent: '#e9c77a' },
    { id: 'burgundy', name: 'Burgundy & Rose', c: ['#741028', '#d99a86', '#420919', '#26060f', '#46101f', '#f0c0a8'], ink: '#fff6f1', soft: '#efc9c0', accent: '#f0b9a0' },
    { id: 'pearl', name: 'Pearl & Champagne', c: ['#ded6c8', '#c9a56a', '#f7f3ea', '#fbf9f4', '#eee8dc', '#b98f4e'], ink: '#33291b', soft: '#7a6a51', accent: '#a77a35', light: true }],
  glsl: `
float fold(vec2 q){ float a=TAU*T; vec2 w=q; for(int i=1;i<5;i++){ float f=float(i); w.x+=.55/f*sin(f*1.35*w.y+f*1.9+(i==1?a:0.)); w.y+=.34/f*sin(f*1.15*w.x+f*2.7-(i<3?a:0.)); } return .62*sin(w.y*2.5+w.x*.75)+.26*sin(w.y*5.3-w.x*1.1+1.)+.12*sin(w.y*9.+w.x*2.3); }
// q along the cloth and across it, in dots; c its colour
vec3 satin(vec2 q,vec3 c,float sd){ vec2 k=vec2(.0034,.0150)/(KIND==0?1.:.56); vec2 u=q*k+sd; float e=.03, h=fold(u), hx=(fold(u+vec2(e,0))-h)/e, hy=(fold(u+vec2(0,e))-h)/e; vec3 n=normalize(vec3(-hx*.42,-hy*.36,1.)); vec3 L=normalize(vec3(-.35,.62,.66)), L2=normalize(vec3(.7,-.35,.6)); c=lin(c); float df=.5+.5*dot(n,L), s1=pow(max(0.,dot(reflect(vec3(0,0,-1),n),L)),9.), s2=pow(max(0.,dot(reflect(vec3(0,0,-1),n),L2)),14.), rim=pow(1.-n.z,1.6), th=vn(vec2(q.x*.10,q.y*2.4),77)*.5+vn(vec2(q.x*2.2,q.y*.2),78)*.5; 
  vec3 o=c*(.10+1.05*df*df)*(.62+.38*smoothstep(-.9,.7,h)); o+=mix(c*2.6+.03,vec3(1.,.97,.93),.16)*(s1*.40+s2*.12); o+=c*rim*.7; o*=.93+.14*th; return gam(aces(o*1.15)); }
float drape(float x,float ph,float b,float m){ float a=TAU*T; return mix(b,m,smoothstep(0.,.62,x)*.86+.14*x)+(b*.16+5.)*sin(x*7.2+ph+.55*sin(a+ph))*(1.-.45*x)+m*.22*sin(x*15.+ph*2.3+.5*cos(a)); }
// cloth lies from the foot of the picture up to drape(): twice, the under one in the second colour
void cloth(inout vec4 a,vec2 q,float len,float b,float m,float lim){ float z=KIND==0?1.:.55; for(int i=1;i>=0;i--){ float x=q.x/len, ph=float(i)*2.1+.4, k=i==1?1.24:1., H=drape(x,ph,b*k,m*k+(i==1?9.*z:0.)), H2=drape((q.x+2.)/len,ph,b*k,m*k+(i==1?9.*z:0.)), sl=(H2-H)*.5, d=(H-q.y)/sqrt(1.+sl*sl); if(q.x<-2.||q.x>lim) d=-1e3;
    dim(a,.46*smoothstep(-20.*z,5.*z,d-2.)*step(d,1.)); if(d<-1.) continue; vec3 c=satin(vec2(q.x,q.y-H*.55),i==1?C[1]:mix(C[0],C[2],smoothstep(0.,1.,x)*.7),float(i)*3.7); c*=.72+.28*smoothstep(0.,16.*z,d); float hem=d/(2.2*z+.5); if(d<5.*z) c=mix(c,gam(aces(bar(clamp(1.-hem,-1.,1.),vec2(0,-1),lin(C[5]),.15*sin(TAU*T+q.x*.004))*1.25)),smoothstep(2.05,1.9,hem)); put(a,c,cov(d)); } }
vec4 art(vec2 p){ vec4 a=vec4(0);
  if(KIND==0){ float e=-outer(p,0.); dim(a,.42*exp(-e/60.)); float d=box(p-R*.5,R*.5-24.,0.); dim(a,.35*exp(-pow(max(abs(d)-1.,0.)/3.5,2.))); put(a,C[5],cov(1.2-abs(d))); cloth(a,vec2(p.x,R.y-p.y),R.x,150.,42.,1e4); cloth(a,vec2(R.x-p.x,p.y),R.x,150.,42.,1e4); return a; }
  float s=outer(p,5.); vec2 S=R-2.*MG(), q=p-MG(), u=q/S; shadow(a,p,5.,.55); put(a,mix(C[4],C[3],smoothstep(0.,1.,u.y)),cov(-s)*.98); float in1=cov(-s); vec4 b=vec4(0); float w=KIND==3?70.:S.y*.36; cloth(b,vec2(S.y-q.y,q.x),S.y,w,w*.36,1e4); cloth(b,vec2(q.y,S.x-q.x),S.y,w,w*.36,1e4); a=b*in1+a*(1.-b.a*in1); put(a,C[5],cov(1.2-abs(s+1.2))); return a; }` });

F.push({ id: 'paper', name: 'Cut Paper', level: 'Medium', about: 'Sheets of heavy paper, cut by hand and laid one over the other, with real shadows between them.',
  colors: [
    { id: 'ocean', name: 'Ocean', c: ['#0b2545', '#13506f', '#1f8a8c', '#7cc7b8', '#dff0e4', '#f8f6ee'], ink: '#0e2b45', soft: '#3d6473', accent: '#13708a', light: true },
    { id: 'canyon', name: 'Canyon', c: ['#4a1524', '#8a2b2b', '#c8553d', '#e79a5e', '#f6d9ac', '#fbf5e9'], ink: '#431a1c', soft: '#855045', accent: '#b0432f', light: true },
    { id: 'dusk', name: 'Dusk', c: ['#1b1440', '#3d2467', '#7a3b83', '#c96a8a', '#f4ab8e', '#1d1743'], ink: '#fff5ef', soft: '#dcbfd6', accent: '#f4ab8e' }],
  glsl: `
float depth(vec2 p){ vec2 a=p-MG(), b=R-MG()-p; float k=KIND==0?.020:.05; return -log(exp(-k*a.x)+exp(-k*a.y)+exp(-k*b.x)+exp(-k*b.y))/k; }
float sheet(vec2 p,int i){ float f=float(i), z=KIND==0?1.:.42, n=fbm(p*.0034/z*(1.+.06*f)+vec2(f*7.3,f*3.1)+loop(.10+.02*f,f*1.3),3,60+i*7), w=(15.+21.*f)*z; if(KIND==1||KIND==2) return w*1.25+(n-.5)*78.*(.55+.12*f)-(min(p.x,R.x-p.x)-MG()); return w+(n-.5)*(KIND==0?84.:34.)*(.55+.12*f)-depth(p); }
vec4 art(vec2 p){ vec4 a=vec4(0); vec2 L=vec2(5.,8.)+vec2(2.2,0.)*sin(TAU*T); float z=KIND==0?1.:.6, m=1.; if(KIND!=0){ float s=outer(p,4.); shadow(a,p,4.,.5); m=cov(-s); vec3 b=C[5]*(1.-.03*(vn(p*1.1,3)-.5)-.035*(fbm(p*.09,3,9)-.5)); put(a,b,m); }
  for(int i=4;i>=0;i--){ if(KIND==3&&V<1.5&&i==4) continue;      // the palest sheet passes for the middle, and a picture put in would lie over it with a torn edge
    float f=sheet(p,i), fs=sheet(p-L*z*1.5,i); dim(a,m*.33*smoothstep(-15.*z,7.*z,fs)*step(f,.5)); dim(a,m*.13*smoothstep(-40.*z,14.*z,sheet(p-L*z*3.2,i))*step(f,.5));
    vec2 g=vec2(sheet(p+vec2(1,0),i)-f,sheet(p+vec2(0,1),i)-f); float gl=max(length(g),.35), d=f/gl; g/=gl; float li=dot(g,normalize(vec2(1.,1.4))); vec3 c=C[i]; c*=1.+.05*(vn(p*.9+float(i)*31.,4)-.5)+.09*(fbm(vec2(p.x*.035,p.y*.05)+float(i)*5.,4,20+i)-.5); c*=1.05-.16*smoothstep(0.,130.*z,d);
    float ed=smoothstep(2.4,1.,d); c=mix(c,mix(c*.72,mix(c,vec3(1),.42),smoothstep(-.35,.5,li)),ed); put(a,c,cov(d)*m); }
  return a; }` });

F.push({ id: 'metal', name: 'Brushed Metal', level: 'Medium', about: 'A machined metal frame, mitered at the corners, with a thin line of color let into it.',
  colors: [
    { id: 'graphite', name: 'Graphite', c: ['#4b5058', '#e0a64a', '#15181d', '#232830'], ink: '#f6f7f9', soft: '#b9c0ca', accent: '#e6b566' },
    { id: 'champagne', name: 'Champagne', c: ['#d2b184', '#fff3da', '#1d1814', '#2e2721'], ink: '#fdf8f0', soft: '#dccbb0', accent: '#e7cda0' },
    { id: 'steel', name: 'Blue Steel', c: ['#3a5472', '#58d0ff', '#0d1722', '#172636'], ink: '#f3f9ff', soft: '#aec5da', accent: '#74d5ff' }],
  glsl: `
vec4 art(vec2 p){ vec4 a=vec4(0); float W=KIND==0?50.:KIND==3?18.:15., r=0., s=outer(p,r); int k; float len; vec2 q=side(p,k,len); float e=q.y/W; vec2 N=sideN(k); vec3 f0=lin(C[0]);
  if(KIND==0){ float i=max(inner(p-vec2(0,5),W,0.)*-1.,0.); dim(a,.55*exp(-i/11.)+.20*exp(-i/50.)); } else { shadow(a,p,r,.6); vec2 u=(p-MG())/(R-2.*MG()); put(a,mix(C[3],C[2],u.y),cov(-s)*(KIND==2?.93:.97)); if(s<0.){ float i=max(-inner(p-vec2(0,3),W,0.),0.); dim(a,.55*exp(-i/6.)); } }
  float in1=inner(p,W,0.); if(s<0.&&in1>-1.){ float br=vn(vec2(q.x*.014+float(k)*77.,q.y*2.6),7)*.6+vn(vec2(q.x*.05+float(k)*31.,q.y*5.5),8)*.4-.5;
    float bev=0.; if(e<.12) bev=mix(1.,.75,e/.12); else if(e>.90) bev=-mix(.75,1.,(e-.90)/.1); float gr=smoothstep(.055,.03,abs(e-.76));
    float half1=len*.5; vec3 c; if(abs(bev)>0.){ c=bar(bev,N,f0*1.1,.12*sin(TAU*T)); c*=.9+.2*br; }
    else { float x=q.x/half1, h=0.; for(int j=0;j<3;j++){ float at=mix(-1.15,1.15,fract(float(j)/3.+T+float(k)*.27)), wd=.13+.05*float(j); h+=exp(-pow((x-at)/wd,2.))*(j==1?.75:1.); } float up1=k==0?1.:k==2?.62:.8; c=f0*(.30+.42*up1+.95*h)*(1.+.62*br)+vec3(.10*h); c*=mix(1.,.86,smoothstep(.1,.7,e)); }
    vec3 g=gam(aces(c*1.25)); g=mix(g,g*.35,smoothstep(.030,.012,abs(e-.12))*.6+smoothstep(.03,.012,abs(e-.90))*.7); put(a,g,cov(-in1<=0.?1.:in1+1.)*cov(-s));
    float gl=glint(round1(p),T,30.)+glint(round1(p),T+.5,30.); vec3 ac=C[1]*(.80+.5*gl); put(a,vec3(.03),smoothstep(.075,.055,abs(e-.76))*.9); put(a,min(ac,1.),gr);
    vec2 m=abs(p-R*.5)-(R*.5-MG()); put(a,vec3(0),.45*cov(.7-abs(m.x-m.y)*.7071)); }
  return a; }` });

/* ------------------------------------------------------------------ advanced */

F.push({ id: 'glass', name: 'Stained Glass', level: 'Advanced', about: 'A leaded window all the way round. Clouds pass behind it, and the light moves through the panes.',
  colors: [
    { id: 'sapphire', name: 'Sapphire', c: ['#0a2f9a', '#a80f28', '#eda834', '#1c62b8', '#0a1330', '#111f49', '#6d8cc0'], ink: '#fffaf0', soft: '#cdd8f4', accent: '#f6c661' },
    { id: 'dawn', name: 'Dawn', c: ['#e2703a', '#a82456', '#ffd37a', '#f4a35c', '#2a0f1c', '#451a2c', '#d98f66'], ink: '#fff7ee', soft: '#f3cdb8', accent: '#ffc777' },
    { id: 'garden', name: 'Garden', c: ['#0f7a4c', '#0a5c78', '#f0c24b', '#66b35a', '#07211c', '#0e362d', '#8fae78'], ink: '#fbfdf3', soft: '#c3dccb', accent: '#f0cb68' }],
  glsl: `
float W1(){ return KIND==0?88.:KIND==3?38.:KIND==2?28.:34.; }
// one pane: how far the lead is, which colour, a number of its own
void pane(vec2 q,float len,int k,out float ld,out vec3 col,out float id){ float W=W1(), z=W/96., h=W*.5; ld=1e3; vec2 c; float L=len-2.*W;
  if(abs(q.x)>L*.5){ c=vec2(abs(q.x)-L*.5-h,q.y-h); float cid=(k*2+(q.x>0.?1:0))==0?0.:0.; vec2 b=abs(c); float ro=length(c), an=atan(c.y,c.x); float sq=h-max(b.x,b.y); ld=min(ld,abs(ro-h*.86)); float pt=an/TAU*8.+.0, pi=floor(pt+.5), pa=(pt-pi)*TAU/8.; vec2 pq=ro*vec2(cos(pa),sin(pa)); float pet=length(vec2((pq.x-h*.53)/1.55,pq.y))-h*.185; ld=min(ld,abs(ro-h*.20));
    if(ro>h*.86){ col=C[0]; id=100.+step(0.,c.x)*2.+step(0.,c.y); } else if(ro<h*.20){ col=C[2]; id=110.; } else if(pet<0.){ col=mod(pi,2.)==0.?C[1]:C[3]; id=120.+pi; ld=min(ld,abs(pet)); } else { col=C[6]; id=130.+floor(pt); ld=min(ld,min(abs(pet),abs(ro*sin((fract(pt)-.5)*TAU/8.)))); } ld=min(ld,min(sq,1e3)); return; }
  float n=max(1.,floor(L/(W*(KIND==0?1.72:2.3))+.5)), u=L/n, x=q.x+L*.5, i=floor(x/u); c=vec2(x-(i+.5)*u,q.y-h); float st=h*.74, y=abs(c.y); ld=min(ld,abs(y-st)); ld=min(ld,abs(q.x)-L*.5<0.?L*.5-abs(q.x):1e3);
  if(y>st){ float hx=mod(x,u*.5)-u*.25; ld=min(ld,u*.25-abs(hx)); ld=min(ld,h-y); float j=floor(x/(u*.5)); col=mod(j+(c.y>0.?1.:0.),2.)==0.?C[0]:C[3]; id=200.+j+(c.y>0.?500.:0.); return; }
  vec2 g=vec2(u*.5,st); float lz=(abs(c.x)/g.x+y/g.y-1.)/length(1./g), ro=length(c)-st*.42; vec2 pc=abs(c); 
  float arc=length(vec2(abs(c.x)-u*.5,c.y))-st*.52;
  if(lz<0.){ if(ro<0.){ col=C[2]; id=300.+i; ld=min(ld,-ro); } else { col=C[0]; id=1000.+i*4.+step(0.,c.x)*2.+step(0.,c.y); ld=min(ld,min(ro,-lz)); ld=min(ld,min(abs(c.x),y)); } if(arc<0.){ col=C[1]; id=2000.+i+step(0.,c.x); ld=min(ld,-arc);} else ld=min(ld,arc); }
  else { if(arc<0.){ col=C[1]; id=2000.+i+step(0.,c.x); ld=min(ld,-arc); } else { col=mod(i+(c.y>0.?1.:0.),2.)==0.?C[3]:C[6]; id=3000.+i*4.+step(0.,c.x)*2.+step(0.,c.y); ld=min(ld,min(lz,arc)); } } }
vec4 art(vec2 p){ vec4 a=vec4(0); float W=W1(), s=outer(p,0.), z=W/96.; int k; float len; vec2 q=side(p,k,len); vec2 N=sideN(k); float in1=inner(p,W,0.);
  float sun=.5*fbm(p*.0019+loop(.42,0.),4,14)+.5*fbm(p*.0042+loop(.55,2.)+5.,3,24); sun=.34+1.35*smoothstep(.34,.68,sun);
  if(KIND==0){ float i=max(-in1,0.); dim(a,.50*exp(-i/16.)+.22*exp(-i/70.)); vec3 cc=mix(mix(C[0],C[3],smoothstep(.3,.7,fbm(p*.004+3.,2,70))),C[2],smoothstep(.45,.75,fbm(p*.006+13.,2,71))); lit(a,cc*sun*(.17*exp(-i/30.)+.07*exp(-i/120.))*step(in1,0.)); }
  else { shadow(a,p,0.,.6); vec2 u=(p-MG())/(R-2.*MG()); put(a,mix(C[5],C[4],u.y),cov(-s)); if(in1<0.){ vec3 cc=mix(C[0],C[2],smoothstep(.35,.7,fbm(p*.008+3.,2,70))); lit(a,cc*sun*.12*exp(in1/16.)); dim(a,.45*exp(in1/5.)); } }
  if(s<0.&&in1>-1.){ float ld,id; vec3 col; pane(q,len,k,ld,col,id); ivec2 ii=ivec2(int(id)*7+k*911,int(id)%97); vec3 r=h3(ii,40); vec3 g=lin(col); g*=mix(vec3(.72,.80,.86),vec3(1.30,1.16,1.10),r.x); float ro=r.y*PI; vec2 tq=mat2(cos(ro),-sin(ro),sin(ro),cos(ro))*p/z; float st=fbm(vec2(tq.x*.05,tq.y*.012)+r.xy*50.,4,80), bub=smoothstep(.80,.92,vn(p/z*.35+r.yz*40.,90)); 
    vec3 c=g*(.30+1.0*st)*sun*(.72+.55*r.z); c+=g*bub*.25*sun; c+=pow(g+.02,vec3(.8))*.10*sun*smoothstep(0.,14.*z,ld); c*=mix(.42,1.,smoothstep(0.,9.*z,ld)); vec3 o=gam(aces(c*1.45)); o+=.07*smoothstep(.62,.75,fbm(p/z*.028+vec2(p.y*.01,0.)+T*0.,2,95))*smoothstep(3.,9.,ld/z); put(a,min(o,1.),1.);
    float lw=3.3*z+.5, le=ld/lw; if(le<1.35){ float hgt=sqrt(max(0.,1.-le*le)); vec3 lc=mix(vec3(.035,.037,.042),vec3(.36,.38,.42),pow(hgt,2.5)*(.55+.45*vn(p*.12,33))); lc+=.35*pow(hgt,18.)*(.4+.6*sun*.5); put(a,lc,cov(lw-ld)); }
    float eo=q.y, ei=W-q.y; float rm=min(eo,ei), rw=5.*z+1.; if(rm<rw*1.0){ float x=(rm/rw)*2.-1.; vec3 bc=gam(aces(bar(eo<ei?-x:x,N,vec3(.23,.23,.25),.1)*1.3)); if(KIND!=0||eo>=ei) put(a,bc,cov(rw-rm)); } a*=cov(-s); }
  return a; }` });

F.push({ id: 'branch', name: 'Olive Branch', level: 'Advanced', about: 'Branches at two corners and a gold line. The leaves move a little, as they would by an open window.',
  leaves: true, m: 46,
  colors: [
    { id: 'olive', name: 'Olive', v: 0, c: ['#3f5a2c', '#7f9a52', '#b9c4a0', '#5a4630', '#d9b25f', '#fbf8ef', '#efe8d6', '#3b2a3c'], ink: '#2c3320', soft: '#6c7355', accent: '#7c6427', light: true },
    { id: 'eucalyptus', name: 'Eucalyptus', v: 1, c: ['#4a6f63', '#7ea293', '#a9c3b5', '#6e5546', '#cfd6d6', '#f8fbfa', '#e6efec', '#c6d8d0'], ink: '#203a36', soft: '#5b7a74', accent: '#3e7a6e', light: true },
    { id: 'gilded', name: 'Gilded', v: 2, c: ['#9a6d22', '#e8c06a', '#fff0c2', '#6e4d1c', '#e2bb68', '#12161f', '#1f2632', '#f6dc9a'], ink: '#fdf8ea', soft: '#d9c8a0', accent: '#e8c477' }],
  glsl: `
const int NL=420; uniform vec4 LA[NL]; uniform vec4 LB[NL]; uniform int LN; const int NS=14; uniform vec4 SA[NS]; uniform vec4 SB[NS]; uniform int SN;   // leaves: foot x y, turn, length | half width, bend, tone, kind (0 leaf, 1 olive). stems: from, over, to, thickness
vec2 sway(vec2 q){ return vec2(2.6*sin(TAU*T+q.y*.006+q.x*.003),2.2*cos(TAU*T+q.x*.005)); }
float leafD(vec2 p,vec4 A,vec4 B,out float u,out float v){ float t=A.z+.055*sin(TAU*T+A.x*.02+A.y*.013)+.03*sin(TAU*2.*T+A.x*.05); vec2 d=p-A.xy-sway(A.xy); float c=cos(t), s=sin(t); vec2 q=vec2(d.x*c+d.y*s,-d.x*s+d.y*c); u=q.x/A.w; float uu=clamp(u,0.,1.); q.y-=B.y*A.w*uu*(1.-uu)*2.; float w; if(B.w>.5) w=B.x*sqrt(max(0.,1.-pow(uu*2.-1.,2.))); else if(V==1.) w=B.x*pow(max(0.,sin(PI*pow(uu,.80))),.62); else w=B.x*pow(max(0.,sin(PI*pow(uu,.86))),1.12); v=q.y/max(w,.01); float o=max(-q.x,q.x-A.w); return min(w-abs(q.y),-o); }
void stems(inout vec4 a,vec2 p,bool sh){ for(int i=0;i<SN;i++){ vec2 A=SA[i].xy, B=SA[i].zw, D=SB[i].xy; float w=SB[i].z; vec2 lo=min(min(A,B),D)-20., hi=max(max(A,B),D)+20.; if(any(lessThan(p,lo))||any(greaterThan(p,hi))) continue; float m=1e3, mt=0.; vec2 pv=A+sway(A); for(int j=1;j<=14;j++){ float t=float(j)/14.; vec2 c=mix(mix(A,B,t),mix(B,D,t),t); c+=sway(c); vec2 ab=c-pv, ap=p-pv; float h=clamp(dot(ap,ab)/dot(ab,ab),0.,1.), d=length(ap-ab*h); if(d<m){ m=d; mt=t; } pv=c; } float r=w*mix(1.,.35,mt); if(sh) dim(a,.30*smoothstep(r+7.,r-2.,m)); else { vec3 c=C[3]*(.75+.5*sqrt(max(0.,1.-pow(m/r,2.)))); if(V==2.) c=gam(aces(metal(normalize(vec3(.2,(1.-m/r)*.9-.2,.6)),AU)*1.1)); put(a,c,cov(r-m)); } } }
void leaves(inout vec4 a,vec2 p){ stems(a,p-vec2(5,8),true); stems(a,p,false);
  for(int i=0;i<LN;i++){ vec4 A=LA[i], B=LB[i]; if(distance(p,A.xy)>A.w*1.12+26.) continue; float u,v, d=leafD(p-vec2(5,9),A,B,u,v); dim(a,.34*smoothstep(-11.,5.,d)); d=leafD(p,A,B,u,v); if(d<-1.) continue; vec3 c; float tn=B.z;
    if(B.w>.5){ vec2 n=vec2(u*2.-1.,v); float z=sqrt(max(0.,1.-dot(n,n)*.9)); c=C[7]*(.45+.75*z)+.55*pow(max(0.,dot(normalize(vec3(-n.x*.7,-v,z)),normalize(vec3(-.3,-.55,.8)))),26.); if(V==2.) c=gam(aces(metal(normalize(vec3(n.x*.8,-v*.8,z)),AU)*1.2)); }
    else { bool back=tn>.80; float fold=v>0.?1.:-1.; vec3 b=back?C[2]:mix(C[0],C[1],clamp(tn*1.25,0.,1.)); float rib=smoothstep(.10,.02,abs(v))*smoothstep(1.,.8,u), vein=.5+.5*cos((u*A.w/(V==1.?7.:5.5)-abs(v)*2.4)*TAU); c=b*(1.+.13*fold*(back?-.6:1.)); c*=.80+.34*sqrt(max(0.,1.-v*v)); c*=1.-.07*vein*smoothstep(.05,.3,abs(v)); c*=.80+.30*smoothstep(0.,.5,u); c=mix(c,mix(c,C[2],.62),rib*.75); float an=A.z+fold*.5+.25*sin(TAU*T+A.x*.02); float gl=pow(max(0.,.5+.5*cos(an*2.+1.1-u*1.6)),9.); c+=(V==1.?.09:.15)*gl*(back?.4:1.);
      if(V==2.){ vec3 n=normalize(vec3(vec2(cos(A.z),-sin(A.z))*(u-.5)*.9+vec2(sin(A.z),cos(A.z))*(v*.55+fold*.28)+.12*vec2(sin(TAU*T+A.x*.02),cos(TAU*T+A.y*.02)),.8)); c=gam(aces(metal(n,mix(vec3(1.,.66,.27),vec3(1.,.82,.52),tn))*1.15*(1.-.12*vein)*(1.-.35*rib))); } }
    put(a,clamp(c,0.,1.),cov(d)); } }
vec3 gold(vec2 p,vec2 n,float x){ return gam(aces(bar(x,n,V==1.?vec3(.86,.88,.9):AU,.14*sin(TAU*T+p.x*.004+p.y*.003))*1.15)); }
vec4 art(vec2 p){ vec4 a=vec4(0); int k; float len; vec2 q=side(p,k,len);
  if(KIND==0){ float e=-outer(p,0.); dim(a,.42*exp(-e/56.)+.08*exp(-e/170.)); float d=box(p-R*.5,R*.5-30.,0.), ds=box(p-vec2(2,4)-R*.5,R*.5-30.,0.); dim(a,.4*exp(-pow(max(abs(ds)-1.5,0.)/4.,2.))); put(a,gold(p,sideN(k),d/2.2),cov(2.-abs(d))); leaves(a,p); return a; }
  float s=outer(p,3.); vec2 u=(p-MG())/(R-2.*MG()); shadow(a,p,3.,.5); vec3 b=mix(C[5],C[6],smoothstep(.2,1.,u.y)); b*=1.-.025*(vn(p*1.3,3)-.5)-.03*(fbm(p*.07,3,9)-.5); put(a,b,cov(-s)); float d=s+11.; put(a,gold(p,sideN(k),d/1.4),cov(1.2-abs(d))); float ed=s+1.; put(a,gold(p,sideN(k),ed),cov(1.1-abs(ed))); leaves(a,p); return a; }` });

F.push({ id: 'marble', name: 'Marble & Gold', level: 'Advanced', about: 'Polished marble with a gold bead let into it. Light slides over the stone.',
  colors: [
    { id: 'black', name: 'Black', v: 0, c: ['#0b0b0e', '#23232a', '#d9cdb8', '#c79a4b'], ink: '#fdf9f0', soft: '#d3c7b0', accent: '#e6c078' },
    { id: 'white', name: 'White', v: 1, c: ['#f4f2ee', '#d5d3d2', '#7f8288', '#b99a63'], ink: '#2a2a2e', soft: '#6c6a6a', accent: '#96702f', light: true },
    { id: 'emerald', name: 'Emerald', v: 2, c: ['#04271f', '#0c5b45', '#bfe0c6', '#d2ad5c'], ink: '#fafdf6', soft: '#bcd9c8', accent: '#e8c87f' }],
  glsl: `
float vein(vec2 q,vec2 st,float wd,int sd){ vec2 w=vec2(fbm(q*.9,3,sd+40),fbm(q*.9+11.,3,sd+50))-.5; float f=fbm((q+w*.55)*st,3,sd)-.5+.05*(fbm(q*5.,3,sd+60)-.5), g=max(length(st)*.55,.2), m=smoothstep(.34,.60,fbm(q*.55+3.,2,sd+70)), t=wd*(.35+1.3*m); return ((1.-smoothstep(0.,t,abs(f)/g))+.30*(1.-smoothstep(0.,t*8.,abs(f)/g)))*(.25+.75*m); }
vec3 stone(vec2 p){ vec2 q=mat2(.80,-.60,.60,.80)*p*.0040; float cl=fbm(q*vec2(.7,1.6)+(fbm(q*1.4,3,99)-.5)*1.2,5,121), a=vein(q,vec2(.42,1.5),.030,131), b=vein(q*1.9+7.,vec2(.5,1.7),.022,231), g=vein(mat2(.94,.34,-.34,.94)*q*1.3+15.,vec2(.4,1.6),.012,331), fn=fbm(p*.11,3,141)-.5; vec3 c;
  if(V==1.){ c=mix(C[0],C[1],smoothstep(.42,.70,cl)*.75); c=mix(c,C[2],clamp(a*.62+b*.30,0.,.85)); c=mix(c,C[3],clamp(g*.75,0.,.9)); c*=1.+.03*fn; } else { c=mix(C[0],C[1],smoothstep(.40,.72,cl)); c=mix(c,C[2],clamp(a*(V==0.?.62:.46)+b*.24,0.,.85)); c=mix(c,C[3],clamp(g*.95,0.,.95)); c*=1.+.16*fn; } return c; }
vec3 gold(vec2 n,float x,vec2 p){ return gam(aces(bar(x,n,AU,.16*sin(TAU*T+p.x*.005+p.y*.004))*1.2)); }
vec4 art(vec2 p){ vec4 a=vec4(0); float W=KIND==0?74.:KIND==3?30.:26., s=outer(p,0.), z=W/74.; int k; float len; vec2 q=side(p,k,len); vec2 N=sideN(k); float in1=inner(p,W,0.);
  if(KIND==0){ float i=max(-inner(p-vec2(0,6),W,0.),0.); dim(a,.60*exp(-i/13.)+.20*exp(-i/60.)); } else shadow(a,p,0.,.6);
  if(s<0.&&(KIND!=0||in1>-1.)){ vec3 c=stone(p*(KIND==0?1.:1.5)+float(KIND)*611.); if(in1<0.&&KIND!=0) c=mix(c,C[0],V==1.?.74:.84);
    float hl=0.; for(int j=0;j<2;j++){ float x=(p.x+p.y*.55-(-500.+3400.*fract(T+float(j)*.5)))/(j==0?150.:70.); hl+=exp(-x*x)*(j==0?.55:.35); } vec3 o=c+(V==1.?.10:.12)*hl*(in1>0.?1.:.35); 
    float e=q.y; float ch=smoothstep(7.*z,1.,e); if(KIND==0) ch=0.; o=mix(o,o*1.0+.22*(N.y<0.?1.:N.y>0.?-.55:.25),ch*.8); put(a,clamp(o,0.,1.),cov(-s)); 
    // the two gold rails, and a bead of small balls between them
    float x1=(W-5.*z-e)/(5.*z), x2=(W-26.*z-e)/(3.2*z); dim(a,.55*(exp(-pow(max(abs(x1)-1.,0.)*5.*z/3.4,2.))+exp(-pow(max(abs(x2)-1.,0.)*3.2*z/3.,2.)))*step(0.,in1+3.)); put(a,gold(N,x1,p),cov((1.-abs(x1))*5.*z)); put(a,gold(N,x2,p),cov((1.-abs(x2))*3.2*z));
    float bw=13.*z, by=W-16.*z, n=floor((len-2.*by)/bw+.5); if(abs(q.x)<len*.5-by+bw*.5){ float u=(len-2.*by)/n, bx=q.x-floor(q.x/u+.5)*u; if(mod(n,2.)>.5) bx=q.x-(floor(q.x/u)+.5)*u; vec2 b=vec2(bx,e-by)/(5.2*z); float l=length(b); if(l<1.2){ vec2 t=vec2(-N.y,N.x); vec2 w=t*b.x*(1.)-N*b.y; w.y=-w.y; float zz=sqrt(max(0.,1.-l*l)); vec3 n3=normalize(vec3(w*.96+vec2(.10*sin(TAU*T),0.),max(zz,.15))); put(a,gam(aces(metal(n3,AU)*1.2)),cov((1.-l)*5.2*z)); } } 
    if(KIND!=0){ float x3=(e-1.8*z)/(1.8*z+.4); put(a,gold(N,-x3,p),cov((1.-abs(x3))*2.)); } }
  return a; }` });

F.push({ id: 'wood', name: 'Timber & Brass', level: 'Advanced', about: 'Solid timber, mitered and oiled, with a brass line. Warm sunlight comes and goes across it.',
  colors: [
    { id: 'walnut', name: 'Walnut', v: 0, c: ['#24130b', '#5e3820', '#94643e', '#24130b', '#3a2114'], ink: '#fff6ea', soft: '#e0c6a8', accent: '#e8ba72' },
    { id: 'oak', name: 'Oak', v: 1, c: ['#573e28', '#92704b', '#b3926a', '#fbf6ec', '#efe5d2'], ink: '#3a2714', soft: '#7d6244', accent: '#94611f', light: true },
    { id: 'ebony', name: 'Ebony', v: 2, c: ['#0d0b0b', '#2b2422', '#5d4c43', '#141211', '#231e1c'], ink: '#fbf6ef', soft: '#cdbfb0', accent: '#dcb072' }],
  glsl: `
vec3 grain(vec2 q,float sd){ q+=vec2(sd*531.,sd*173.); vec2 w=vec2(fbm(q*vec2(.0022,.012),4,201),fbm(q*vec2(.0030,.016)+9.,4,211))-.5; float kx=vn(vec2(q.x*.0026,sd),221), y=q.y+w.x*46.+20.*sin(q.x*.0036+sd*3.); float rg=y*.150+w.y*2.2; float f=fract(rg), ring=smoothstep(0.,.72,f)*smoothstep(1.,.90,f); float fine=vn(vec2(q.x*.035,q.y*2.1+w.x*30.),231)*.6+vn(vec2(q.x*.09,q.y*4.3),241)*.4, pore=smoothstep(.72,.86,vn(vec2(q.x*.045,q.y*1.9),251))*smoothstep(.2,.7,ring+.2);
  float soft=.35+.65*fbm(vec2(q.x*.004,q.y*.03)+8.,3,271); vec3 c=mix(C[1],C[0],.18+ring*.46*soft); c=mix(c,C[2],smoothstep(.50,.80,fbm(vec2(q.x*.0024,q.y*.02)+4.,4,261))*.42); c*=.84+.30*fine; c*=1.-.45*pore; return c; }
vec3 brass(vec2 n,float x,vec2 p){ return gam(aces(bar(x,n,vec3(.96,.68,.30),.16*sin(TAU*T+p.x*.004+p.y*.005))*1.12)); }
vec4 art(vec2 p){ vec4 a=vec4(0); float W=KIND==0?78.:KIND==3?32.:26., s=outer(p,2.), z=W/78.; int k; float len; vec2 q=side(p,k,len); vec2 N=sideN(k); float in1=inner(p,W,0.);
  if(KIND==0){ float i=max(-inner(p-vec2(0,7),W,0.),0.); dim(a,.62*exp(-i/14.)+.22*exp(-i/64.)); } else { shadow(a,p,2.,.6); vec2 u=(p-MG())/(R-2.*MG()); vec3 b=mix(C[4],C[3],u.y); if(V!=1.) b=mix(b,grain(p*1.4,9.)*.42,.30); if(KIND==3) b=mix(vec3(.94,.91,.85),vec3(.89,.86,.79),u.y); put(a,b,cov(-s)); float i=max(-inner(p-vec2(0,3),W,0.),0.); if(in1<0.) dim(a,.50*exp(-i/6.)); }
  if(s<0.&&in1>-1.){ float e=q.y/z, W0=78.; vec3 c=grain(vec2(q.x,q.y/z*.95)*(KIND==0?1.:1.3),float(k)+float(KIND)*4.); 
    // the moulding: a rounded outer edge, a flat, a cove, and a lip at the opening
    float h=0.; if(e<12.) h=1.-e/12.; else if(e>40.&&e<58.) h=-.75*sin((e-40.)/18.*PI*1.)*sign(49.-e)*-1.; else if(e>66.) h=-(e-66.)/12.; vec3 n=normalize(vec3(vec2(N.x,-N.y)*h*.95,1.)); vec3 L=normalize(vec3(-.35+.25*sin(TAU*T),.72,.62)); float df=max(0.,dot(n,L)), sp=pow(max(0.,dot(reflect(vec3(0,0,-1),n),L)),20.); 
    float sun=smoothstep(.42,.66,fbm((p+vec2(p.y*.5,0.))*.0021+loop(.5,1.),3,281)); vec3 o=lin(c)*(.30+1.10*df)*(1.+.70*sun*vec3(1.12,1.,.82))+vec3(1.,.9,.74)*sp*(.10+.16*sun); put(a,gam(aces(o*1.35)),cov(-s)); dim(a,.5*smoothstep(1.4,.4,abs(e-40.))); dim(a,.35*smoothstep(1.4,.4,abs(e-58.)));
    float x=(e-62.)/3.1; put(a,vec3(.03),smoothstep(5.,3.6,abs(e-62.))*.75); put(a,brass(N,-x,p),cov((1.-abs(x))*3.1*z));
    if(KIND==3&&V==2.) dim(a,.55*smoothstep(66.,67.5,e));      // its lip as dark as can be: a lighter one passes for the shade on the mat, and a picture put in would lie over it
    vec2 m=abs(p-R*.5)-(R*.5-MG()); dim(a,.62*cov(.75-abs(m.x-m.y)*.7071)); a*=cov(in1+1.); }
  return a; }` });

// the branches: worked out once for each piece, then only moved by the wind
function branch(R, kind, v) {
  let s = 77 + kind * 13 + v * 5; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const M = kind ? 46 : 0, k = kind === 0 ? 1 : kind === 3 ? .46 : .52, W = R[0], H = R[1], stems = [], leaves = [];
  // from the corner: along the top, down the side, and short ones between them
  const plan = [[[-30, 66], [250, -14], [620, 44], 5], [[46, -30], [30, 220], [72, 470], 5], [[-20, 10], [210, 66], [390, 152], 4], [[6, -20], [90, 170], [192, 300], 4], [[-10, -10], [120, 60], [220, 62], 3.4], [[-30, 6], [150, 10], [330, 14], 3.4]];
  for (const flip of [0, 1]) for (const [A, B, D, w] of plan.slice(0, kind === 0 ? 6 : kind === 3 ? 2 : 4)) {
    const at = ([x, y]) => { x = x * k + M - (kind ? 6 : 0); y = y * k * (kind === 1 || kind === 2 ? .52 : 1) + M - (kind ? 6 : 0); return flip ? [W - x, H - y] : [x, y]; }; const a = at(A), b = at(B), d = at(D); stems.push([...a, ...b, ...d, w * k]);
    const long = Math.hypot(d[0] - a[0], d[1] - a[1]), step = (v === 1 ? 40 : 25) * k, n = Math.max(3, Math.round(long / step));
    for (let i = 1; i <= n; i++) { const t = i / n, x = (1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * d[0], y = (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * d[1], dx = 2 * (1 - t) * (b[0] - a[0]) + 2 * t * (d[0] - b[0]), dy = 2 * (1 - t) * (b[1] - a[1]) + 2 * t * (d[1] - b[1]), dir = Math.atan2(dy, dx), grow = Math.sin(Math.PI * Math.min(1, .25 + t * .72)) * .45 + .62;
      for (const sd of i === n ? [0] : [1, -1]) { const L = (v === 1 ? 62 : 82) * k * grow * (.82 + rnd() * .36), wd = L * (v === 1 ? .40 + rnd() * .06 : .125 + rnd() * .035); leaves.push([x, y, dir + sd * (v === 1 ? 1.05 + (rnd() - .5) * .3 : .62 + rnd() * .30) + (rnd() - .5) * .16, L, wd, (rnd() - .5) * .5 * (sd || 1), rnd(), 0]); }
      if (v !== 1 && kind === 0 && i > 1 && i < n && rnd() < .34) { const sd = rnd() < .5 ? 1 : -1, ang = dir + sd * 1.25; leaves.push([x + Math.cos(ang) * 9, y + Math.sin(ang) * 9, ang, 25 * k * (.9 + rnd() * .3), 9.5 * k, 0, 0, 1]); } } }
  return { stems, leaves: leaves.slice(0, 420) };
}

module.exports = { LIB, FAMILIES: F, branch, hex };
