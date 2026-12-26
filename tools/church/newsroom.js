// Television news: glossy slanted panels at the top left and the bottom right, a strip along the foot, light that sweeps over them.
'use strict';
module.exports = { id: 'newsroom', name: 'Newsroom', level: 'TV broadcast', about: 'Glossy slanted panels like a news channel: the name at the top left, a strip along the foot, light that sweeps across.',
  badge: { x: 104, y: 86, r: 54 }, words: { x: 178, y: 52, w: 520, h: 68, size: 30, align: 'left' },
  colors: [
    { id: 'blue', name: 'Blue', c: ['#0a2a7a', '#2f8dff', '#ffffff', '#071434', '#1d4fb4', '#ff9d2e'], coin: 'silver', ink: '#ffffff', soft: '#bcd3f5', accent: '#7db9ff' },
    { id: 'crimson', name: 'Crimson', c: ['#7a0a1c', '#f23a4a', '#ffffff', '#25060d', '#a11b30', '#ffc247'], coin: 'silver', ink: '#ffffff', soft: '#f3c3c8', accent: '#ff9aa2' },
    { id: 'onyx', name: 'Onyx & Gold', c: ['#6d4a14', '#f0c05a', '#fff3cf', '#0b0b0e', '#34343c', '#f0c05a'], coin: 'gold', ink: '#ffffff', soft: '#d9cfb6', accent: '#f0c05a' }],
  kit: { font: 'sans', foot: 74, pad: [76, 30], song: [66, 22], pic: [16, 16], bold: true },
  glsl: `
const float K=.42;
vec3 metalOf(){ return lin(C[1]).r>lin(C[1]).b*1.6&&lin(C[1]).g>.4?vec3(1.,.70,.30):vec3(.93,.95,.98); }
float hatch(vec2 p,float w){ float f=fract((p.x+p.y*K*2.2)/w+T*2.); return smoothstep(.0,.06,f)*smoothstep(.5,.44,f); }
void panel(inout vec4 a,vec2 p,float d,float y0,float y1,vec3 lo,vec3 hi,float o){ float v=(p.y-y0)/(y1-y0); put(a,lacquer(lo,hi,v),cov(-d)*o); if(d<0.){ lit(a,hi*.55*exp(-(p.y-y0)/2.2)); lit(a,vec3(.10)*smoothstep(.52,.0,v)*step(v,.52)); } }
vec4 art(vec2 p){ vec4 a=vec4(0); vec3 f0=metalOf(); float br=sin(TAU*T);
  if(KIND==0){ float e=-outer(p,0.); dim(a,.34*exp(-e/60.)); dim(a,.50*exp(-max(length((p-vec2(170.,60.))/vec2(1.9,1.))-40.,0.)/110.)); dim(a,.45*exp(-max(length((p-vec2(1920.,1080.))/vec2(1.9,1.))-40.,0.)/120.));
    // thin lines down the two sides, with ticks
    { float x=min(abs(p.x-22.),abs(p.x-1898.)), y0=p.x<960.?210.:26., y1=p.x<960.?1010.:860.; float in1=step(y0,p.y)*step(p.y,y1), f=smoothstep(0.,140.,min(p.y-y0,y1-p.y)); put(a,C[2],cov(1.-x)*in1*f*.75); float g=sweep(p.y,y0,y1,1.,p.x<960.?0.:.5,90.); lit(a,C[1]*g*exp(-x/5.)*in1*.9); }
    // the foot: a strip with a bright upper edge
    { float y0=1040., d=y0-p.y; shade(a,d,11.,.55); panel(a,p,d,y0,1080.,C[3],C[4],.97); if(d<0.){ a.rgb+=C[1]*hatch(p,34.)*.05*smoothstep(1900.,300.,p.x)*a.a; } float g=sweep(p.x,0.,1920.,1.,.15,240.); float l=abs(p.y-y0-1.5); vec3 c=mixl(C[1],C[5],smoothstep(1250.,1700.,p.x)); put(a,mix(c,vec3(1),g*.75),cov(2.2-l)); lit(a,c*(.20+g*.7)*exp(-l/7.)); }
    // the corner at the bottom right: panels one behind the other
    { float s=6.*br; float d0=slab(p,1452.+s,2200.,1008.,1080.,K); shade(a,d0,12.,.5); panel(a,p,d0,1008.,1080.,C[3],C[4],.92); 
      float d1=slab(p,1560.-s*.6,2200.,972.,1062.,K); shade(a,d1,14.,.6); panel(a,p,d1,972.,1062.,C[0],C[1],1.); if(d1<0.){ a.rgb+=vec3(1)*hatch(p,46.)*.055*a.a; float g=sweep(p.x+p.y*K,1940.,2370.,2.,.0,60.); lit(a,vec3(1)*g*.45); }
      float d2=slab(p,1612.-s,2200.,944.,957.,K); shade(a,d2,8.,.5); put(a,C[5],cov(-d2)); if(d2<0.) lit(a,vec3(.4)*sweep(p.x,1500.,2000.,2.,.1,50.));
      float d3=slab(p,1676.+s*1.6,2200.,925.,931.,K); put(a,C[2],cov(-d3)*.9);
      for(int i=0;i<5;i++){ float x=1590.+float(i)*26.; float d=slab(p,x,x+13.,1000.,1032.,K), ph=fract(T*4.-float(i)*.12); put(a,C[2],cov(-d)*(.30+.70*smoothstep(0.,.18,ph)*smoothstep(.8,.35,ph))); } }
    // the name at the top left
    { float s=5.*br; float d0=slab(p,-60.,770.+s*1.6,66.,138.,K); shade(a,d0,13.,.5); panel(a,p,d0,66.,138.,C[0],C[1],1.); if(d0<0.) a.rgb+=vec3(1)*hatch(p,46.)*.05*a.a;
      float d2=slab(p,-60.,824.+s*2.4,116.,124.,K); shade(a,d2,7.,.5); put(a,C[5],cov(-d2));
      float d1=slab(p,-60.,716.,48.,124.,K); shade(a,d1,13.,.6); panel(a,p,d1,48.,124.,C[3],C[4],1.); if(d1<0.){ float g=sweep(p.x+p.y*K,0.,800.,1.,.3,70.); lit(a,vec3(1)*g*.28); lit(a,C[1]*.35*exp(-(124.-p.y)/6.)); }
      float ed=abs(slab(p,-60.,716.,48.,124.,K)); put(a,C[2],cov(1.-ed)*.75*smoothstep(380.,716.,p.x)); }
    seat(a,p,vec2(104.,86.),54.,f0,C[3]*.55,.10+.10*sweep(p.x,0.,800.,1.,.3,200.));
    // small slanted marks at the top right
    for(int i=0;i<6;i++){ float x=1700.+float(i)*30.; float d=slab(p,x,x+15.,30.,44.,K), ph=fract(T*3.-float(i)*.10); shade(a,d,5.,.35); put(a,i>3?C[5]:C[1],cov(-d)*(.45+.55*smoothstep(0.,.2,ph)*smoothstep(.85,.4,ph))); }
    { float d=slab(p,1690.,2000.,50.,52.5,K); put(a,C[2],cov(-d)*.8); }
    return a; }
  // a plate: a dark panel, a coloured block at its left, a coloured line under it
  vec2 S=R-2.*MG(), q=p-MG(), u=q/S; float s=outer(p,3.); shadow(a,p,3.,.55); float bw=KIND==3?0.:KIND==2?20.:24., ln=KIND==3?9.:7.;
  if(KIND==3){ put(a,C[3],cov(-s)); float d=min(min(q.x,S.x-q.x),q.y), b=S.y-q.y; float g=sweep(q.x+q.y,0.,S.x+S.y,2.,.1,90.); vec3 c=lacquer(C[0],C[1],clamp(q.y/60.,0.,1.)*.6); put(a,mix(C[1],vec3(1),g*.5),cov(5.-d)*cov(-s)); put(a,mixl(C[0],C[1],.5+.5*u.x),cov(12.-b)*cov(-s)); put(a,C[5],cov(-max(slab(q,S.x*.74,S.x*2.,S.y-12.,S.y,K),s)));
    float d1=slab(q,-20.,S.x*.20,0.,14.,K); put(a,C[1],cov(-max(d1,s))); return a; }
  float t=slab(q,-50.,S.x+50.,0.,S.y,0.); vec3 b=lacquer(C[3],C[4],u.y); put(a,mix(b,C[3],.30),cov(-s)*(KIND==2?.94:.965)); if(s<0.){ a.rgb+=C[1]*hatch(p,46.)*.022*smoothstep(.4,1.,u.x)*a.a; lit(a,C[4]*.8*exp(-q.y/2.)); }
  { float d=slab(q,-90.,bw+S.y*.10,0.,S.y,K*.24); put(a,lacquer(C[0],C[1],u.y),cov(-max(d,s))); float d2=max(abs(d-9.)-2.6,s); put(a,C[5],cov(-d2)); }
  { float d=slab(q,S.x*.60,S.x+99.,S.y-ln,S.y,K); float d3=slab(q,-99.,S.x*.60-8.,S.y-ln,S.y,K); float g=sweep(q.x,0.,S.x,2.,.2,120.); put(a,mix(mixl(C[0],C[1],u.x*1.6),vec3(1),g*.7),cov(-max(d3,s))); put(a,mix(C[5],vec3(1),g*.6),cov(-max(d,s))); }
  { float d=slab(q,S.x-S.y*.10-16.,S.x+90.,0.,S.y*.5,K); put(a,C[1],cov(-max(d,s))*.9); }
  return a; }` };
