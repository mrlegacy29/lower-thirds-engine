// Tubes of light with cut corners, in two colours, with pulses that run along them.
'use strict';
module.exports = { id: 'pulse', name: 'Neon Pulse', level: 'Modern stream', about: 'Tubes of light in two colors with cut corners. Pulses run along them, like the best gaming and concert streams.',
  badge: { x: 1812, y: 102, r: 54 }, words: { x: 1196, y: 42, w: 540, h: 62, size: 28, align: 'right' },
  colors: [
    { id: 'electric', name: 'Electric', c: ['#00c8ff', '#ff2fb3', '#ffffff', '#070a14', '#111a30'], coin: 'silver', ink: '#ffffff', soft: '#bfe6f7', accent: '#5fdcff' },
    { id: 'sunset', name: 'Sunset', c: ['#ff8a1e', '#ff2d6f', '#ffffff', '#120709', '#2a1016'], coin: 'gold', ink: '#ffffff', soft: '#ffd3b8', accent: '#ffb066' },
    { id: 'aurora', name: 'Aurora', c: ['#22f0a0', '#2f86ff', '#ffffff', '#050f10', '#0b2226'], coin: 'silver', ink: '#ffffff', soft: '#bdf2dc', accent: '#5ff5bb' }],
  kit: { font: 'sans', foot: 74, pad: [72, 30], song: [62, 22], pic: [16, 16], bold: true },
  glsl: `
// a path of four points: how far a dot is from it, and how far along the nearest place is (0 to 1)
float path(vec2 p,vec2 A,vec2 B,vec2 D,vec2 E,out float t){ float la=length(B-A), lb=length(D-B), lc=length(E-D), L=la+lb+lc; float d=1e9; t=0.; vec2 q; float h;
  vec2 x=B-A; h=clamp(dot(p-A,x)/dot(x,x),0.,1.); float e=length(p-A-x*h); if(e<d){ d=e; t=h*la/L; } x=D-B; h=clamp(dot(p-B,x)/dot(x,x),0.,1.); e=length(p-B-x*h); if(e<d){ d=e; t=(la+h*lb)/L; } x=E-D; h=clamp(dot(p-D,x)/dot(x,x),0.,1.); e=length(p-D-x*h); if(e<d){ d=e; t=(la+lb+h*lc)/L; } return d; }
void tube(inout vec4 a,float d,float t,vec3 c,float w,float k,float ph){ float g=0.; for(int i=0;i<2;i++){ float x=t-(fract(T*2.+ph+float(i)*.5)*1.3-.15); g+=exp(-x*x/.0009)+.5*exp(-max(-x,0.)/.05)*step(x,0.); } float en=smoothstep(0.,.012,t)*smoothstep(1.,.988,t); shade(a,d-w,9.,.5*k); lit(a,c*k*(.62*exp(-max(d-w,0.)/6.)+.26*exp(-max(d-w,0.)/24.)+.10*exp(-max(d-w,0.)/70.))*(.8+1.0*g)); put(a,mix(c,vec3(1),clamp(.50+.5*g,0.,1.)*smoothstep(w,0.,d*.8)),cov(w-d)*k); }
float hexd(vec2 p){ p=abs(p); return max(dot(p,vec2(.866,.5)),p.y); }
float hexes(vec2 p,float s){ vec2 r=vec2(1.7320508,1.)*s, h=r*.5, a=mod(p,r)-h, b=mod(p-h,r)-h; vec2 g=dot(a,a)<dot(b,b)?a:b; return s*.5-hexd(g.xy); }
float cut4(vec2 p,vec2 c,vec2 b,float k){ vec2 q=abs(p-c)-b; return max(max(q.x,q.y),(q.x+q.y+k)*.7071); }
vec4 art(vec2 p){ vec4 a=vec4(0); vec3 f0=C[0].r>.8?vec3(1.,.70,.30):vec3(.93,.95,.98); float t;
  if(KIND==0){ float e=-outer(p,0.); dim(a,.42*exp(-e/70.)); dim(a,.40*exp(-max(length((p-vec2(1700.,40.))/vec2(2.2,1.))-60.,0.)/120.));
    // cells of light in two corners, that come and go
    for(int k=0;k<2;k++){ vec2 c=k==0?vec2(0.,0.):vec2(1920.,1080.); float f=exp(-length((p-c)/vec2(1.5,1.))/150.); if(f>.02){ float h=hexes(p+vec2(9.,0.),44.); vec2 id=floor(p/44.); float n=vn(p/60.+loop(1.4,float(k)*2.),5); vec3 cc=k==0?C[0]:C[1]; lit(a,cc*f*(.9*exp(-abs(h)/1.1)*(.3+.9*n)+.38*smoothstep(.55,.85,n)*smoothstep(0.,3.,h))); } }
    float d=path(p,vec2(26.,800.),vec2(26.,96.),vec2(96.,26.),vec2(1120.,26.),t); tube(a,d,t,mixl(C[0],C[1],t*.55),3.2,1.,0.);
    d=path(p,vec2(48.,470.),vec2(48.,105.),vec2(105.,48.),vec2(640.,48.),t); tube(a,d,1.-t,C[1],1.6,.85,.3);
    d=path(p,vec2(1894.,330.),vec2(1894.,984.),vec2(1824.,1054.),vec2(700.,1054.),t); tube(a,d,t,mixl(C[1],C[0],t*.55),3.2,1.,.25);
    d=path(p,vec2(1872.,640.),vec2(1872.,975.),vec2(1815.,1032.),vec2(1290.,1032.),t); tube(a,d,1.-t,C[0],1.6,.85,.55);
    // short dashes beside the ends of the tubes
    for(int k=0;k<2;k++) for(int i=0;i<6;i++){ float x=k==0?1146.+float(i)*0.:0.; vec2 c=k==0?vec2(26.,824.+float(i)*17.):vec2(676.-float(i)*17.,1054.); vec2 b=k==0?vec2(3.2,5.):vec2(5.,3.2); float q=box(p-c,b,1.); float ph=fract(T*4.-float(i)*.12); float o=.25+.75*smoothstep(0.,.2,ph)*smoothstep(.8,.3,ph); vec3 cc=k==0?C[0]:mixl(C[1],C[0],.55); lit(a,cc*o*.6*exp(-max(q,0.)/6.)); put(a,mix(cc,vec3(1),.5),cov(-q)*o); }
    // the name: a dark plate with one slanted end
    { float s=slab(p,1238.,2000.,22.,118.,-.72); s=max(s,-(p.y-22.)); shade(a,max(s,0.),16.,.5); put(a,mix(C[4],C[3],smoothstep(22.,118.,p.y)),cov(-s)*.88); if(s<0.){ float h=hexes(p+vec2(9.,0.),44.); lit(a,mixl(C[0],C[1],.5)*.13*exp(-abs(h)/1.1)*smoothstep(1300.,1800.,p.x)); }
      d=path(p,vec2(1150.,26.),vec2(1172.,26.),vec2(1240.,120.),vec2(1740.,120.),t); tube(a,d,t,mixl(C[0],C[1],.35+.65*t),2.6,1.,.6); }
    { vec2 q=p-vec2(1812.,102.); float l=length(q), an=atan(q.y,q.x)/TAU; float dd=abs(l-72.); float seg1=step(.10,abs(fract(an*3.+T)-.5)); lit(a,mixl(C[0],C[1],.5+.5*sin(TAU*an))*(.7*exp(-dd/7.)+.2*exp(-dd/26.))*(.5+.5*seg1)); put(a,mix(mixl(C[0],C[1],.5+.5*sin(TAU*an)),vec3(1),.55),cov(1.8-dd)*seg1); }
    seat(a,p,vec2(1812.,102.),54.,f0,C[3],.0); return a; }
  float ct=KIND==3?24.:28.; vec2 c=R*.5, b=R*.5-MG(); float s=cut4(p,c,b,ct), i=max(-s,0.); vec2 u=(p-MG())/(R-2.*MG()); shade(a,max(cut4(p-vec2(0,6),c,b,ct),0.),13.,.55); vec3 k=mixl(C[0],C[1],smoothstep(.1,.9,u.x)); lit(a,k*(.45*exp(-max(s,0.)/6.)+.14*exp(-max(s,0.)/16.))*smoothstep(26.,12.,s)*step(0.,s));
  if(KIND==3){ put(a,C[3],cov(-s)); } else { put(a,mix(C[4],C[3],smoothstep(0.,.8,u.y)),cov(-s)*(KIND==2?.88:.92)); if(s<0.){ float h=hexes(p+vec2(9.,0.),44.); lit(a,k*.16*exp(-abs(h)/1.1)*(smoothstep(.80,1.,u.x)+smoothstep(.20,0.,u.x))); lit(a,k*.26*exp(-i/16.)); } }
  float an=round1(p), g=0.; for(int j=0;j<2;j++) g+=pow(.5+.5*cos(TAU*(an-T-float(j)*.5)),40.); if(s<4.) lit(a,k*(.3+g)*.7*exp(-abs(s+3.)/6.)*(KIND==3?step(-10.,s):1.)); put(a,mix(k,vec3(1),clamp(.42+g,0.,1.)),cov(2.-abs(s+2.5))); if(KIND!=3) put(a,k,cov(.7-abs(s+11.))*.6); else put(a,mix(k,vec3(1),.3),cov(.8-abs(s+10.))*.8); return a; }` };
