// The cinema: black bars above and below, thin lines of metal, long flares that slide along them, soft lights out of focus.
'use strict';
module.exports = { id: 'premiere', name: 'Premiere', level: 'Cinematic worship', about: 'Wide movie bars with a thin metal line, long lens flares that slide along it and soft lights out of focus. The medallion hangs in the top bar.',
  badge: { x: 960, y: 66, r: 50 }, words: { x: 480, y: 1012, w: 960, h: 50, size: 28, align: 'center' },
  colors: [
    { id: 'gold', name: 'Gold', c: ['#b9771f', '#ffcf7a', '#fff3d6', '#050507', '#15110c'], coin: 'gold', ink: '#ffffff', soft: '#e3d2ae', accent: '#ffd07f', v: 1 },
    { id: 'blue', name: 'Anamorphic Blue', c: ['#1657d8', '#7cc0ff', '#ffffff', '#04060b', '#0b1220'], coin: 'silver', ink: '#ffffff', soft: '#c3d6ee', accent: '#8ec8ff' },
    { id: 'rose', name: 'Rose', c: ['#b83a52', '#ffb39c', '#fff0ea', '#090506', '#1b0f12'], coin: 'rose', ink: '#ffffff', soft: '#ecc9c4', accent: '#ffb3a2', v: 2 }],
  kit: { font: 'serif', foot: 104, pad: [90, 34], song: [80, 26], pic: [16, 16], bold: false },
  glsl: `
vec3 F0(){ return V>1.5?vec3(1.,.56,.42):V>.5?vec3(1.,.70,.30):vec3(.90,.94,1.); }
void flare(inout vec4 a,vec2 p,vec2 c,float w,float k){ vec2 q=p-c; float x=abs(q.x)/w, f=exp(-x*2.2)*smoothstep(1.35,0.,x); lit(a,mixl(C[1],vec3(1),exp(-x*7.))*k*f*(.95*exp(-q.y*q.y/3.)+.34*exp(-abs(q.y)/9.)+.10*exp(-abs(q.y)/38.))); float l=length(q*vec2(1.,1.)); lit(a,mixl(C[1],vec3(1),.7)*k*(.9*exp(-l*l/60.)+.35*exp(-l/22.))); }
vec4 art(vec2 p){ vec4 a=vec4(0); vec3 f0=F0();
  if(KIND==0){ float top=62.+34.*exp(-pow((p.x-960.)/128.,4.)), bot=1080.-88.; float d1=top-p.y, d2=p.y-bot, d=max(d1,d2); 
    dim(a,.46*exp(-max(-d,0.)/46.)+.16*exp(-max(-d,0.)/150.)); vec3 blk=mix(C[3],C[4],d1>d2?smoothstep(0.,1.,p.y/top):smoothstep(1.,0.,(p.y-bot)/88.)); put(a,blk,cov(d)*.985);
    // lights out of focus, along the bars
    for(int i=0;i<22;i++){ vec3 h=h3(ivec2(i,1),61), g=h3(ivec2(i,2),62); bool up=i%3==0; float x=mix(-80.,2000.,fract(h.x+(h.y-.5)*.16*sin(TAU*(T+g.x)))); if(up&&abs(x-960.)<190.) x+=x<960.?-190.:190.; float y=up?mix(-10.,96.,g.y):mix(960.,1086.,g.y); y+=10.*sin(TAU*(T+g.z)); float r=mix(12.,46.,h.z*h.z); vec2 q=p-vec2(x,y); float l=length(q)-r; if(l<14.){ float k=(.10+.22*g.x)*(.55+.45*sin(TAU*(T*(1.+floor(g.z*2.))+h.y))); vec3 c=mixl(C[0],C[1],h.y); lit(a,c*k*(smoothstep(3.,-3.,l)*(.55+.45*smoothstep(-r*.5,0.,l))+.25*exp(-max(l,0.)/5.))); } }
    // the two lines of metal
    { float g=sweep(p.x,0.,1920.,1.,.2,220.)+sweep(p.x,1920.,0.,1.,.7,220.); vec2 n=vec2(0,d1>d2?1.:-1.); float s=1./sqrt(1.+pow(34.*4.*pow((p.x-960.)/128.,3.)/128.*exp(-pow((p.x-960.)/128.,4.))*step(d2,d1),2.)); float o=d*s; vec3 m=gam(aces(bar((o-3.)/3.,n,f0,.35*sin(p.x*.004))*1.2)); put(a,m,cov(3.-abs(o-3.))); put(a,mixl(C[0],C[1],.4),cov(.6-abs(o-13.))*.75); lit(a,C[1]*g*.6*exp(-abs(o-3.)/5.)); }
    flare(a,p,vec2(mix(-200.,2120.,.5-.5*cos(TAU*T)),bot),560.,.85); flare(a,p,vec2(mix(2060.,1130.,.5-.5*cos(TAU*(T+.12))),63.),420.,.60);
    // small marks at the ends of the bottom bar
    for(int k=0;k<2;k++){ float x=k==0?p.x-60.:1860.-p.x; float l=abs(p.y-1037.); put(a,mixl(C[0],C[1],.6),cov(.7-l)*smoothstep(0.,30.,x)*smoothstep(340.,240.,x)*.9); vec2 q=vec2(x-356.,p.y-1037.); put(a,C[1],cov(5.-abs(q.x)-abs(q.y))); }
    seat(a,p,vec2(960.,66.),50.,f0,C[4]*.9,.14); return a; }
  float r=3., s=outer(p,r), i=max(-s,0.); vec2 S=R-2.*MG(), q=p-MG(), u=q/S; shadow(a,p,r,.60); 
  if(KIND==3){ put(a,C[3],cov(-s)); vec2 n; { vec2 z=min(q,S-q); n=z.x<z.y?vec2(q.x<S.x*.5?-1.:1.,0):vec2(0,q.y<S.y*.5?-1.:1.); } put(a,gam(aces(bar((i-4.)/4.,-n,f0,.2)*1.15)),cov(4.-abs(i-4.))*cov(-s)); put(a,mixl(C[0],C[1],.5),cov(.6-abs(i-12.))); flare(a,p,vec2(MG()+S.x*(.5+.42*sin(TAU*T)),MG()+4.),230.,.55*step(s,6.)*step(-12.,s)); return a; }
  put(a,mix(C[4],C[3],smoothstep(0.,.8,u.y)),cov(-s)*(KIND==2?.90:.94)); for(int k=0;k<7;k++){ vec3 h=h3(ivec2(k,5),71); vec2 c=vec2(MG()+S.x*mix(.62,1.02,h.x)+14.*sin(TAU*(T+h.y)),MG()+S.y*mix(0.,1.,h.y)); float rr=mix(14.,44.,h.z), l=length(p-c)-rr; lit(a,mixl(C[0],C[1],h.y)*(.05+.10*h.x)*smoothstep(3.,-3.,l)*(.55+.45*smoothstep(-rr*.5,0.,l))*step(s,0.)*(.6+.4*sin(TAU*(T+h.x)))); }
  { float y=min(q.y,S.y-q.y); vec2 n=vec2(0,q.y<S.y*.5?-1.:1.); put(a,gam(aces(bar((y-2.)/2.,-n,f0,.3*sin(p.x*.005))*1.2)),cov(2.-abs(y-2.))*cov(-s)); put(a,mixl(C[0],C[1],.5),cov(.55-abs(y-10.))*smoothstep(0.,.06,min(u.x,1.-u.x)-.02)*.7); }
  flare(a,p,vec2(MG()+S.x*(.5+.46*sin(TAU*T)),MG()+2.),300.,.62*smoothstep(12.,0.,s)); flare(a,p,vec2(MG()+S.x*(.5-.46*sin(TAU*T)),MG()+S.y-2.),240.,.45*smoothstep(12.,0.,s)); return a; }` };
