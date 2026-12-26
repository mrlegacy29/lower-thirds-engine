// A sports broadcast: carbon fibre and brushed metal along the foot, the medallion large at the left, chevrons at the right.
'use strict';
module.exports = { id: 'arena', name: 'Arena', level: 'TV broadcast', about: 'Carbon fiber and brushed metal like a sports broadcast: the medallion large at the bottom left, the name along the foot, chevrons that run.',
  badge: { x: 118, y: 962, r: 78 }, words: { x: 226, y: 1026, w: 620, h: 44, size: 27, align: 'left' },
  colors: [
    { id: 'navy', name: 'Navy & Silver', c: ['#0b1b3f', '#3f7bd8', '#eef4fb', '#0a0d14', '#1a2334', '#c9d3df'], coin: 'silver', ink: '#ffffff', soft: '#c5d0df', accent: '#9cc3ff' },
    { id: 'gold', name: 'Black & Gold', c: ['#3a2507', '#e0a83c', '#fff1c8', '#09090b', '#1e1c1a', '#e8bd68'], coin: 'gold', ink: '#ffffff', soft: '#dccfb0', accent: '#f0c468', v: 1 },
    { id: 'red', name: 'Red & Steel', c: ['#4a0710', '#e0323c', '#fff0f0', '#0c0a0c', '#251a1f', '#bcc4cd'], coin: 'steel', ink: '#ffffff', soft: '#e3c9cc', accent: '#ff8d8f', v: 2 }],
  kit: { font: 'sans', foot: 82, pad: [116, 34], song: [100, 26], pic: [26, 26], bold: true },
  glsl: `
vec3 F0(){ return V>.5&&V<1.5?vec3(1.,.70,.30):vec3(.86,.89,.94); }
// carbon fibre: a twill of small dark threads
vec3 carbon(vec2 p){ vec2 q=p/7.; float r=floor(q.y), c=floor(q.x+r*0.); vec2 f=fract(q); float w=mod(floor(q.x)+floor(q.y),4.); bool h=w<2.; float t=h?f.y:f.x, l=h?f.x:f.y; float s=pow(sin(t*PI),.6)*(.55+.45*sin(l*PI)); return mix(C[3],C[4],(h?.75:.30)*s+.05); }
vec3 steel(vec2 p,vec2 n,float x){ float g=vn(vec2(p.x*.02,p.y*1.6),3)*.5+vn(vec2(p.x*.05,p.y*3.1),4)*.5; vec3 c=metal(normalize(vec3(n.x+.06*(g-.5),n.y,.9-.5*abs(x))),F0()); return gam(aces(c*(.8+.4*g))); }
vec4 art(vec2 p){ vec4 a=vec4(0); vec3 f0=F0();
  if(KIND==0){ float e=-outer(p,0.); dim(a,.30*exp(-e/60.)); dim(a,.55*exp(-(1080.-p.y)/120.));
    // the bay: a floor with a step up at the left and one at the right
    float s=.0; float yl=1018.; float k=1.; float d=max(yl-p.y,-1e3); float up=smoothstep(0.,1.,0.);
    float X=p.x; float top=1018.-46.*clamp((330.-X)/46.,0.,1.)-46.*clamp((X-1602.)/46.,0.,1.); float dd=(top-p.y)*.75; shade(a,dd,16.,.65); vec3 cb=carbon(p)*(1.35-.8*clamp((p.y-top)/90.,0.,1.)); put(a,cb,cov(-dd));
    if(dd<0.){ float g=sweep(p.x,0.,1920.,1.,.0,300.); lit(a,C[1]*(.10+.24*g)*exp(dd/26.)); }
    // its edge: brushed metal with a line of colour under it
    { float o=-dd; vec2 n=(X>284.&&X<330.)||(X>1602.&&X<1648.)?normalize(vec2(X<960.?.7:-.7,-.7)):vec2(0,-1); put(a,steel(p,vec2(n.x*.4,.75*(1.-o/4.5)),(o-4.5)/4.5),cov(4.5-abs(o-4.5))); float g=sweep(p.x,0.,1920.,1.,.0,170.)+sweep(p.x,0.,1920.,1.,.5,170.); float l=abs(o-12.); put(a,mix(C[1],vec3(1),clamp(g,0.,1.)*.8),cov(1.6-l)); lit(a,C[1]*(.25+g*.9)*exp(-l/5.)); }
    // chevrons at the right, one after another
    for(int i=0;i<7;i++){ float x=1668.+float(i)*36.; vec2 q=vec2(p.x-x,abs(p.y-1032.)); float c=max(abs(q.x+q.y*.62)-8.,q.y-26.); float ph=fract(T*4.+float(i)*.11); float o=.16+.84*smoothstep(0.,.15,ph)*smoothstep(.7,.25,ph); shade(a,c,4.,.4); put(a,mix(C[1]*.55,mix(C[1],vec3(1),.25),o),cov(-c)); }
    // short blades above the step at the right
    for(int i=0;i<3;i++){ float x=1660.+float(i)*44.+3.*sin(TAU*(T+float(i)*.2)); float y=956.-float(i)*13.; float b=slab(p,x,2100.,y,y+(i==0?6.:3.),1.); shade(a,b,6.,.4); put(a,i==0?C[1]:C[5],cov(-b)*(i==0?1.:.8)); }
    // corners at the top: two hooks of metal
    for(int k=0;k<2;k++){ vec2 q=vec2(k==0?p.x-26.:1894.-p.x,p.y-26.); float L=k==0?300.:300., H=150.; float h1=max(max(-q.y,q.y-9.),max(-q.x+0.,q.x-L+q.y)), h2=max(max(-q.x,q.x-9.),max(-q.y,q.y-H+q.x)), h=min(h1,h2); shade(a,h,8.,.5); bool top=q.x>q.y; put(a,steel(top?p:p.yx,vec2(0.,.7*(1.-(top?q.y:q.x)/4.5)),.2),cov(-h)); float l=top?abs(q.y-14.):abs(q.x-14.); float in1=step(14.,min(q.x,q.y)+.8)*(top?smoothstep(L*.7,L*.7-60.,q.x):smoothstep(H*.7,H*.7-40.,q.y)); put(a,C[1],cov(1.2-l)*in1); }
    // rays of metal behind the medallion
    { vec2 q=p-vec2(118.,962.); float l=length(q), an=atan(q.y,q.x); float t=abs(fract(an/TAU*36.)-.5)*2.; float rr=104.+7.*smoothstep(.2,.8,t); shade(a,l-107.,14.,.6); float o=rr-l; put(a,carbon(p)*1.2,cov(o)); vec2 n=q/l; put(a,steel(p,n*.5,.3),cov(3.5-abs(o-3.5))); float g=.5+.5*cos(an-TAU*T); put(a,mix(C[1]*.5,mix(C[1],vec3(1),.35),pow(g,6.)),cov(2.2-abs(l-94.))); lit(a,C[1]*pow(g,6.)*.8*exp(-abs(l-94.)/5.)); }
    seat(a,p,vec2(118.,962.),78.,f0,C[3],.06); return a; }
  // a plate: carbon with metal ends cut at the corners
  vec2 S=R-2.*MG(), q=p-MG(), z=min(q,S-q), u=q/S; float ct=KIND==2?24.:30.; float s=max(outer(p,0.),(ct-(z.x+z.y))*.7071); { vec2 pp=p-vec2(0,7); vec2 qq=pp-MG(), zz=min(qq,S-qq); float so=max(outer(pp,0.),(ct-(zz.x+zz.y))*.7071); shade(a,so,13.,.62); }
  float o=-s, B=KIND==3?15.:8.; vec3 b=KIND==3?C[3]:mix(carbon(p)*.95,C[3],.45+.35*smoothstep(0.,.5,min(u.x,1.-u.x)*2.)); if(KIND!=3) b+=C[0]*.55*pow(1.-u.y,3.); put(a,b,cov(o)*(KIND==2?.95:.97));
  vec2 e=vec2(1.,0); vec2 n=vec2(0,-1); { float m=min(z.x,z.y); if(z.x+z.y-ct<m*1.4142) n=normalize(vec2(q.x<S.x*.5?-1.:1.,q.y<S.y*.5?-1.:1.)); else n=z.x<z.y?vec2(q.x<S.x*.5?-1.:1.,0):vec2(0,q.y<S.y*.5?-1.:1.); }
  float w=KIND==3?6.:3.6; put(a,steel(abs(n.x)>.8?p.yx:p,-n*vec2(.4,.75)*(1.-o/w),(o-w)/w),cov(w-abs(o-w))); float g=sweep(q.x+q.y,0.,S.x+S.y,2.,.0,110.); float l=abs(o-w*2.-4.); put(a,mix(C[1],vec3(1),g*.7),cov(1.3-l)); lit(a,C[1]*(.2+g*.8)*exp(-l/4.)*step(0.,o)*(KIND==3?step(o,w*2.+4.):1.));
  if(KIND!=3) for(int k=0;k<2;k++){ float x=k==0?q.x:S.x-q.x; for(int i=0;i<3;i++){ vec2 v=vec2(x-24.-float(i)*15.,abs(q.y-S.y*.5)); float c=max(abs(v.x-v.y*.55)-3.6,v.y-S.y*.20); float ph=fract(T*4.-float(i)*.14); put(a,C[1],cov(-c)*(.35+.65*smoothstep(0.,.2,ph)*smoothstep(.8,.3,ph))*(1.-.25*float(i))); } }
  return a; }` };
