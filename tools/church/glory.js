// Beams of light that fan out from behind the medallion, dust in the light, thin rings like the halo in an old painting.
'use strict';
module.exports = { id: 'glory', name: 'Glory', level: 'Cinematic worship', about: 'Beams of light fan out from behind the medallion and dust drifts through them, with thin halo rings in the far corner.',
  badge: { x: 116, y: 108, r: 62 }, words: { x: 204, y: 68, w: 540, h: 80, size: 31, align: 'left' },
  colors: [
    { id: 'dawn', name: 'Dawn', c: ['#ff9b2f', '#ffe0a0', '#ffffff', '#140c06', '#2b1a0c'], coin: 'gold', ink: '#ffffff', soft: '#f0d9b2', accent: '#ffd38a', v: 1 },
    { id: 'heaven', name: 'Heaven Blue', c: ['#2f7dff', '#a9dcff', '#ffffff', '#060c1a', '#0f1f3b'], coin: 'silver', ink: '#ffffff', soft: '#c9def5', accent: '#a5d8ff' }],
  kit: { font: 'serif', foot: 66, pad: [84, 34], song: [74, 26], pic: [16, 16], bold: false },
  glsl: `
vec3 F0(){ return V>.5?vec3(1.,.70,.30):vec3(.90,.94,1.); }
float beams(float an,float s){ float b=0.; b+=.55*pow(vn(vec2(an*5.+2.*sin(TAU*T),s+1.6*cos(TAU*T)),81),2.); b+=.9*pow(vn(vec2(an*13.-3.*cos(TAU*T),s+2.*sin(TAU*T)+5.),82),3.); b+=.7*pow(vn(vec2(an*31.+4.*sin(TAU*T+1.),s+2.*cos(TAU*T)+9.),83),4.); return b; }
void halo(inout vec4 a,vec2 p,vec2 c,float k){ vec2 q=p-c; float l=length(q), an=atan(q.y,q.x)/TAU; for(int i=0;i<4;i++){ float r=150.+float(i)*44.; float d=abs(l-r); float g=pow(.5+.5*cos(TAU*(an*2.-T*(i%2==0?1.:-1.)+float(i)*.27)),6.); float w=i==1?1.6:.8; put(a,mixl(C[0],C[1],.55+.45*g),cov(w-d)*(.30+.70*g)*k); lit(a,C[1]*g*.55*k*exp(-d/6.)); if(i==2){ float t=abs(fract(an*120.)-.5)/120.*TAU*l; put(a,C[1],cov(1.-t)*cov(5.-abs(l-r-9.))*.75*k); } } }
vec4 art(vec2 p){ vec4 a=vec4(0); vec3 f0=F0();
  if(KIND==0){ vec2 c=vec2(116.,108.), q=p-c; float l=length(q), an=atan(q.y,q.x); float e=-outer(p,0.); dim(a,.30*exp(-e/70.)); dim(a,.50*exp(-max(length(q/vec2(2.6,1.))-60.,0.)/130.)); dim(a,.46*exp(-length((p-vec2(1920.,1080.))/vec2(1.5,1.))/170.));
    // the beams
    float f=exp(-l/430.)*smoothstep(20.,120.,l); float b=beams(an,3.); lit(a,mixl(C[0],C[1],clamp(.25+b*.7,0.,1.))*(b*1.15+.05)*f); lit(a,C[0]*(.55*exp(-l/90.)+.16*exp(-l/240.)));
    // from the far corner, weaker
    { vec2 z=p-vec2(1960.,1120.); float m=length(z); lit(a,mixl(C[0],C[1],.4)*beams(atan(z.y,z.x)+3.,7.)*.55*exp(-m/260.)); lit(a,C[0]*.40*exp(-m/170.)); }
    // dust in the light
    for(int i=0;i<64;i++){ vec3 h=h3(ivec2(i,1),91), g=h3(ivec2(i,2),92); float w=h.x*1.9-.15, r0=90.+640.*g.x*g.x; vec2 k=i<44?c+vec2(cos(w),sin(w))*r0:vec2(1900.,1070.)-vec2(cos(h.x*1.6),sin(h.x*1.6))*(60.+330.*g.x); k+=vec2(26.*sin(TAU*(T+h.y)),20.*cos(TAU*(T+h.z))); float s=length(p-k); if(s<26.){ float r=.8+2.0*g.y*g.y; float tw=.35+.65*pow(.5+.5*sin(TAU*(T*(1.+floor(g.z*3.))+h.y)),2.); lit(a,mixl(C[1],vec3(1),.5)*tw*(exp(-s*s/(r*r))+.14*exp(-s/5.))*smoothstep(760.,300.,i<44?r0:300.)); } }
    // a thin line along the top and down the side, and along the foot to the halo
    { float d=seg(p,vec2(206.,152.),vec2(1180.,152.)), t=clamp((p.x-206.)/974.,0.,1.); float g=sweep(p.x,150.,1200.,1.,.0,120.); float o=pow(1.-t,1.6); put(a,mixl(C[0],C[1],.6),cov(.9-d)*o); lit(a,C[1]*(g*.8+.12)*exp(-d/5.)*o); }
    { float y=1046.; float d=abs(p.y-y), t=clamp(p.x/1500.,0.,1.); float o=smoothstep(.12,1.,t)*step(p.x,1640.); float g=sweep(p.x,200.,1640.,1.,.5,120.); put(a,mixl(C[0],C[1],.6),cov(.9-d)*o); lit(a,C[1]*g*.7*exp(-d/5.)*o); }
    halo(a,p,vec2(1900.,1060.),1.);
    { float r=84.; float d=abs(l-r); put(a,mixl(C[0],C[1],.7),cov(1.-d)); float t=abs(fract(an/TAU*72.)-.5)/72.*TAU*l; put(a,C[1],cov(.9-t)*cov(4.-abs(l-93.))*.8); lit(a,C[1]*.35*exp(-d/7.)); }
    seat(a,p,c,62.,f0,C[3],.30); return a; }
  float r=KIND==3?10.:12., s=outer(p,r), i=max(-s,0.); vec2 S=R-2.*MG(), q=p-MG(), u=q/S; shadow(a,p,r,.55);
  if(KIND==3){ put(a,C[3],cov(-s)); float t=round1(p), g=glint(t,T,30.)+glint(t,T+.5,30.); put(a,mixl(C[0],C[1],.35+.65*clamp(g,0.,1.)),cov(5.-i)*cov(-s)); lit(a,C[1]*(.3+g)*.6*exp(-abs(i-2.)/5.)*step(s,0.)); put(a,C[1],cov(.7-abs(i-11.))*.8); lit(a,C[0]*(.25+.6*g)*exp(-max(s,0.)/6.)*step(0.,s)*smoothstep(24.,10.,s)); return a; }
  put(a,mix(C[4],C[3],smoothstep(0.,.9,u.y)),cov(-s)*(KIND==2?.88:.92)); if(s<0.){ vec2 z=q-vec2(-40.,-60.); float m=length(z); lit(a,mixl(C[0],C[1],.4)*beams(atan(z.y,z.x),3.)*.55*exp(-m/(S.x*.34))); lit(a,C[0]*.22*exp(-m/160.)); z=q-S-vec2(40.,50.); m=length(z); lit(a,C[0]*.25*exp(-m/180.)); }
  float t=round1(p), g=glint(t,T,40.)+glint(t,T+.5,40.); put(a,mixl(C[0],C[1],.45+.55*clamp(g,0.,1.)),cov(1.1-abs(s+1.4))); lit(a,C[1]*(.12+g)*.7*exp(-abs(s+1.4)/6.)*smoothstep(20.,6.,s)); put(a,C[1],cov(.5-abs(s+9.))*.45); return a; }` };
