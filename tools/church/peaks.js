// The Front Range along the foot of the picture: three ridges one behind the other, snow, mist that drifts, pines in front.
'use strict';
module.exports = { id: 'front-range', name: 'Front Range', level: 'Colorado and nature', about: 'Snowy peaks along the bottom, highest at the right, with mist that drifts between the ridges and pines in front.',
  badge: { x: 108, y: 100, r: 56 }, words: { x: 186, y: 62, w: 520, h: 76, size: 30, align: 'left' },
  colors: [
    { id: 'alpenglow', name: 'Alpenglow', c: ['#ff8f5e', '#ffd2a0', '#6d4a78', '#2b2140', '#0d0b16', '#ffb27d'], coin: 'rose', ink: '#ffffff', soft: '#f3d3c4', accent: '#ffb98f' },
    { id: 'bluehour', name: 'Blue Hour', c: ['#7fb2ea', '#e3f1ff', '#3a5f8f', '#152a48', '#060d18', '#8fc4f5'], coin: 'silver', ink: '#ffffff', soft: '#c9def2', accent: '#9fd0ff', v: 1 },
    { id: 'evergreen', name: 'Evergreen', c: ['#c9d8c4', '#fbfff6', '#4d7566', '#16382f', '#06130f', '#d9b56a'], coin: 'gold', ink: '#ffffff', soft: '#cfe3d6', accent: '#e2c27c', v: 2 }],
  kit: { font: 'sans', foot: 64, pad: [76, 32], song: [66, 24], pic: [14, 14], bold: true },
  glsl: `
vec3 F0(){ return V>1.5?vec3(1.,.70,.30):V>.5?vec3(.90,.94,1.):vec3(1.,.60,.45); }
float rid(vec2 p,int n,int s){ float a=.5,r=0.,w=1.; for(int i=0;i<n;i++){ float v=1.-abs(2.*vn(p,s+i)-1.); v*=v; r+=a*v*w; w=clamp(v*1.6,0.,1.); p=p*2.07+vec2(3.7,1.9); a*=.5; } return r; }
// how high the ridge stands at x: tall at the right, low in the middle, a shoulder at the left
float swell(float x){ x/=R.x; return .30+.95*smoothstep(.58,.93,x)+.42*smoothstep(.30,0.,x); }
float crest(float x,int k){ float s=float(k); float f=k==0?.0042:k==1?.0058:.0075; return (rid(vec2(x*f+s*13.3,s*3.1+.5),6,140+k*10)*1.25-.12); }
// one ridge: its colour at p, given how far below its crest p is
vec3 rock(vec2 p,float dep,int k,float hgt){ float f=k==0?.011:.013; vec2 q=vec2(p.x*f,dep*f*.62); float e=.05; vec2 z=q+vec2(dep*.004,0.); float n=rid(z,5,170+k*9), nx=rid(z-vec2(e,0.),5,170+k*9), ny=rid(z-vec2(0.,e),5,170+k*9); float li=clamp(.48+(n-nx)*2.6+(n-ny)*1.1,0.,1.); float sn=smoothstep(.10,-.16,dep/max(hgt,1.)-.36+(n-.45)*.9); sn*=smoothstep(.12,.42,li+.22);
  vec3 dark=mixl(C[3],C[2],k==0?.75:.38), sun=mixl(C[2],C[0],k==0?.55:.40); vec3 r=mixl(dark,sun,li*li); vec3 snow=mixl(mixl(C[2],C[1],.42),mixl(C[1],C[0],.12),smoothstep(.25,.8,li)); return mixl(r,snow,sn*(k==0?.92:.70)); }
float pine(vec2 p,float x0,float y0,float h,float w,float s){ float y=(y0-p.y)/h; if(y<-.02||y>1.02) return -9.; float t=1.-y; float saw=fract(t*9.+s); float hw=w*t*(.55+.55*saw)*(.82+.3*vn(vec2(p.y*.35+s*40.,s*9.),190)); return hw-abs(p.x-x0); }
void woods(inout vec4 a,vec2 p,float base,float cell,float h0,vec3 c,int sd,float o){ float k=floor(p.x/cell); float d=-9.; for(int i=-2;i<3;i++){ vec3 h=h3(ivec2(int(k)+i,sd),sd); float x0=(k+float(i)+.2+.6*h.x)*cell; float hh=h0*(.55+.75*h.y)*(.75+.35*swell(x0)); d=max(d,pine(p,x0,base+10.*h.z,hh,hh*.20,h.z)); } d=max(d,p.y-base-6.+5.*vn(vec2(p.x*.05,1.),sd)); put(a,c,cov(d)*o); }
vec4 scene(vec2 p,float foot,float H){ vec4 a=vec4(0); float sw=swell(p.x);
  for(int k=0;k<2;k++){ float hg=H*(k==0?1.:.66)*sw, top=foot-hg*(.45+.62*crest(p.x+(k==0?0.:900.),k)); float dep=p.y-top; if(k==0) shade(a,-dep,22.,.42); vec3 c=rock(p,dep,k,hg); float fog=smoothstep(.15,1.,dep/max(hg*.95,1.)); c=mixl(c,mixl(C[2],C[0],.35),fog*(k==0?.72:.45)); put(a,c,cov(dep));
    float m=fbm(vec2(p.x*.0028+(k==0?0.:4.),p.y*.012)+loop(.55,float(k)*2.),4,200+k); float band=exp(-pow((p.y-(foot-H*(k==0?.40:.20)*sw))/(H*.17),2.)); put(a,mixl(C[1],C[0],.35),clamp((m-.36)*2.2,0.,1.)*band*(k==0?.62:.42)*cov(dep+20.)); }
  return a; }
vec4 art(vec2 p){ vec4 a=vec4(0); vec3 f0=F0();
  if(KIND==0){ float e=-outer(p,0.); dim(a,.30*exp(-e/70.)); dim(a,.55*exp(-max(length((p-vec2(260.,70.))/vec2(2.7,1.))-60.,0.)/130.)); 
    // glow in the sky behind the high ridge
    lit(a,C[0]*.34*exp(-length((p-vec2(1700.,900.))/vec2(2.,1.))/150.)); vec4 s=scene(p,1092.,232.); a=s+a*(1.-s.a); woods(a,p,1066.,26.,62.,mixl(C[3],C[4],.45),211,1.); woods(a,p,1082.,38.,84.,C[4],223,1.);
    // snow in the air
    for(int i=0;i<34;i++){ vec3 h=h3(ivec2(i,1),231), g=h3(ivec2(i,2),232); float y=fract(h.y+T*(1.+floor(g.x*2.))); vec2 c=vec2(1920.*h.x+36.*sin(TAU*(T+g.y)),760.+330.*y); float d=length(p-c); if(d<9.){ float r=1.1+1.5*g.z; put(a,vec3(1),smoothstep(r+1.,r-1.,d)*.75*sin(PI*y)); } }
    // the top: a thin line that turns into a little ridge at the right end
    { float x=p.x-186.; float y=140.; float d=abs(p.y-y); float o=smoothstep(0.,20.,x)*smoothstep(640.,120.,x); put(a,mixl(C[5],C[1],.3),cov(1.1-d)*o); float g=sweep(p.x,150.,800.,1.,0.,80.); lit(a,C[5]*g*.8*exp(-d/5.)*o); }
    { vec2 q=p-vec2(1700.,78.); float d=min(min(seg(q,vec2(-60.,26.),vec2(-14.,-22.)),seg(q,vec2(-14.,-22.),vec2(12.,6.))),min(seg(q,vec2(12.,6.),vec2(40.,-34.)),seg(q,vec2(40.,-34.),vec2(98.,26.)))); d=min(d,min(seg(q,vec2(-420.,26.),vec2(-60.,26.))+ (q.x<-60.?0.:0.),seg(q,vec2(98.,26.),vec2(180.,26.)))); float o=smoothstep(-420.,-60.,q.x); shade(a,d,7.,.45*o); put(a,mixl(C[5],C[1],.4),cov(1.8-d)*o); float g=sweep(p.x,1280.,1880.,1.,.5,70.); lit(a,C[5]*g*.8*exp(-d/5.)*o); }
    seat(a,p,vec2(108.,100.),56.,f0,C[4],.10); return a; }
  float r=KIND==3?8.:12., s=outer(p,r), i=max(-s,0.); vec2 S=R-2.*MG(), q=p-MG(), u=q/S; shadow(a,p,r,.58);
  if(KIND==3){ put(a,C[4],cov(-s)); vec3 c=mixl(C[5],C[1],.4*(1.-u.y)); put(a,c,cov(4.-i)*cov(-s)); put(a,c,cov(.7-abs(i-9.))*.8); float g=round1(p); g=glint(g,T,50.)+glint(g,T+.5,50.); lit(a,vec3(1)*g*.45*cov(4.-i)*cov(-s)); return a; }
  put(a,mixl(mixl(C[3],C[4],.35),C[4],smoothstep(0.,.9,u.y)),cov(-s)*(KIND==2?.90:.94)); if(s<0.){ float H=KIND==2?64.:104.; vec2 z=vec2(q.x/S.x*1920.*.80+384.,q.y); for(int k=0;k<2;k++){ float hg=H*(k==0?1.:.62)*swell(z.x)*1.15, top=S.y+8.-hg*(.45+.62*crest(z.x+(k==0?0.:900.),k)); float dep=q.y-top; vec3 c=mixl(C[4],C[2],k==0?.42:.20); float cr=exp(-max(dep,0.)/2.2); c=mixl(c,C[0],cr*(k==0?.45:.25)); float o=smoothstep(.42,.78,u.x)*(k==0?.85:.95); a.rgb=mix(a.rgb,mixl(c,C[4],smoothstep(0.,1.,dep/hg)*.55),cov(dep)*o*cov(-s)); } lit(a,C[0]*.12*exp(-length((q-S*vec2(.95,.9))/vec2(2.4,1.))/90.)); }
  { float w=KIND==2?5.:6.; put(a,mix(C[5],mixl(C[5],C[1],.6),u.y),cov(w-q.x)*cov(-s)); float g=sweep(q.y,0.,S.y,2.,0.,50.); lit(a,vec3(1)*g*.4*cov(w-q.x)*cov(-s)); put(a,mixl(C[5],C[1],.3),cov(.8-abs(s+1.))*.55); } return a; }` };
