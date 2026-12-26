// A window: the night with its morning star at one corner, the sun coming up at the other. "I am the bright and morning star."
'use strict';
const pane = `
uniform highp sampler2D X0; uniform int MODE; const vec2 S=vec2(1836.,996.), ST=vec2(104.,104.);
float hole(vec2 p){ vec2 q=p-vec2(960.,540.), b=vec2(960.-84.,540.-84.); return rbox(q,b,q.y<0.?250.:(q.x>0.?300.:210.)); }
float RAD(int i){ float f=float(i); return 78.+f*62.+f*f*3.6; }
// the piece of glass here: xy a number for it, z how far to its lead, w how far out from the sun
vec4 pane(vec2 p){ vec2 q=p-S; float r=length(q), a=atan(-q.y,q.x); if(a<-1.7) a+=2.*PI; float e=1e9; int k=0; for(int i=0;i<40;i++){ float R1=RAD(i); if(r<R1){ k=i; e=min(e,R1-r); break; } e=min(e,r-R1); k=i+1; } if(k==0) return vec4(0.,0.,RAD(0)-r,r);
  float rm=.5*(RAD(k-1)+RAD(k)), n=max(9.,floor(rm*2.*PI/(58.+20.*h1(ivec2(k,7),5)))), sh=h1(ivec2(k,3),9), t=a/(2.*PI)*n+sh, c=floor(t), j0=.34*(h1(ivec2(k,int(c)),21)-.5), j1=.34*(h1(ivec2(k,int(c)+1),21)-.5), f=t-c; if(f<j0){ c-=1.; j1=j0; j0=.34*(h1(ivec2(k,int(c)),21)-.5); f=t-c; } else if(f>1.+j1){ c+=1.; j0=j1; j1=.34*(h1(ivec2(k,int(c)+1),21)-.5); f=t-c; }
  e=min(e,min(f-j0,1.+j1-f)/n*2.*PI*r); return vec4(float(k),c,e,r); }
float star(vec2 p,float R1,float R2,float n){ float a=atan(p.x,-p.y), k=PI/n; a=abs(mod(a+k,2.*k)-k); vec2 q=length(p)*vec2(cos(a),sin(a)), v1=vec2(R1,0.), v2=R2*vec2(cos(k),sin(k)), e=v2-v1, w=q-v1; float d=length(w-e*clamp(dot(w,e)/dot(e,e),0.,1.)); return (e.x*w.y-e.y*w.x)>0.?-d:d; }
vec3 hue(float t){ if(V==1.){ vec3 c=mix(vec3(1.35,1.12,.70),vec3(1.05,.72,.26),smoothstep(0.,.13,t)); c=mix(c,vec3(.42,.52,.62),smoothstep(.13,.30,t)); c=mix(c,vec3(.10,.30,.72),smoothstep(.28,.48,t)); c=mix(c,vec3(.03,.10,.50),smoothstep(.46,.72,t)); return mix(c,vec3(.010,.032,.24),smoothstep(.72,1.,t)); }
  vec3 c=mix(vec3(1.30,1.05,.62),vec3(1.25,.66,.12),smoothstep(0.,.10,t)); c=mix(c,vec3(1.10,.25,.08),smoothstep(.09,.24,t)); c=mix(c,vec3(.78,.06,.20),smoothstep(.22,.38,t)); c=mix(c,vec3(.34,.05,.52),smoothstep(.36,.54,t)); c=mix(c,vec3(.05,.10,.62),smoothstep(.52,.72,t)); return mix(c,vec3(.014,.045,.33),smoothstep(.72,1.,t)); }
// xyz the colour of the glass, w the distance to the lead
vec4 glass(vec2 p){ vec4 a=pane(p); vec3 z=h3(ivec2(int(a.x),int(a.y)),33); float t=clamp(a.w/2100.+.10*(z.x-.5),0.,1.); vec3 c=hue(t)*(.62+.75*z.y); if(z.z>.90) c=mix(c,vec3(.03,.55,.62)*(.5+z.y),.75*smoothstep(.25,.6,t)); if(z.z<.07) c=mix(c,vec3(1.2,.95,.55),.8); if(a.x<.5) c=vec3(1.7,1.42,.85); float e=a.z;
  // the morning star in the dark corner
  vec2 q=p-ST; float s1=star(q,92.,30.,4.), s2=star(mat2(.7071,-.7071,.7071,.7071)*q,54.,25.,4.), s=min(s1,s2); if(s<0.){ float an=atan(q.y,q.x), sp=abs(sin(an*4.))*length(q), side=step(0.,sin(an*8.)); c=mix(vec3(1.55,1.35,.92),vec3(1.10,.82,.36),side); e=min(-s,min(abs(s1),sp*.7071+1.)); if(s1>0.) c=vec3(.75,.88,1.35); e=min(e,abs(sin(an*4.))*length(q)*.5+.6); } else e=min(e,s);
  // a ring of small panes round the opening
  float o=hole(p); if(o<24.){ vec2 b=floor(p/34.), f=fract(p/34.)*34.; float k=mod(b.x+b.y,2.); vec3 zz=h3(ivec2(b),71), cc=mix(hue(clamp(a.w/2100.,0.,1.))*1.15,vec3(1.35,1.12,.70),k*.75); c=cc*(.75+.5*zz.x); vec2 gr=abs(normalize(vec2(hole(p+vec2(1,0))-hole(p-vec2(1,0)),hole(p+vec2(0,1))-hole(p-vec2(0,1))))); float along=gr.y>gr.x?min(f.x,34.-f.x):min(f.y,34.-f.y); e=min(min(24.-o,o-7.),along); } else e=min(e,o-24.);
  // the words, in pale glass on a long dark pane
  vec2 w=abs(p-vec2(960.,43.))-vec2(356.,26.); float bx=max(w.x+max(0.,(abs(p.y-43.)-8.)*.9),w.y); if(bx<6.){ if(bx<0.){ float n=texture(X0,p/R).r; c=vec3(.012,.030,.17); e=-bx; if(n>-1.2){ c=mix(c,vec3(1.75,1.45,.86),smoothstep(-.6,.6,n)); e=max(e,3.5); } } else e=min(e,bx); }
  e=min(e,min(min(p.x,p.y),min(R.x-p.x,R.y-p.y))-6.); return vec4(c,e); }
float LW(vec2 p){ return 2.5+.9*vn(p*.05,55); }
float hgt(vec2 p){ vec4 a=glass(p); float o=hole(p), w=LW(p), h=0.; if(a.w<w) h=3.4*sqrt(max(0.,1.-pow(max(a.w,0.)/w,2.))); if(o<7.) h=max(h,6.*sqrt(max(0.,1.-pow((o-3.5)/3.5,2.)))); float b=min(min(p.x,p.y),min(R.x-p.x,R.y-p.y)); if(b<6.) h=max(h,3.4); return h; }
void main(){ vec4 s=vec4(0); for(int j=0;j<3;j++) for(int k=0;k<3;k++){ vec2 p=PX+SUB(k,j,3); float o=hole(p); if(o<0.) continue; vec4 a=glass(p); float w=LW(p), lead=max(smoothstep(w+.5,w-.5,a.w),smoothstep(7.5,6.5,o));
   if(MODE==0){ float st=fbm(p*vec2(.012,.045)+a.xy,5,80), bub=smoothstep(.93,.97,vn(p*.23,90)); vec3 c=a.rgb*(.66+.55*st)*(1.+.22*(vn(p*.6,91)-.5))+bub*.18*a.rgb; c*=.55+.45*smoothstep(0.,16.,a.w); s+=vec4(sqrt(clamp(c*(1.-lead)*.5,0.,1.)),1.); }
   else { vec2 e=vec2(.6,0); vec3 n=normalize(vec3(hgt(p-e.xy)-hgt(p+e.xy),-(hgt(p-e.yx)-hgt(p+e.yx)),1.4)); vec3 c=metal(n,vec3(.42,.42,.46))*.42*(.7+.5*vn(p*.4,95)); if(o<7.) c=metal(n,GOLD)*.62; s+=vec4(gam(aces(c))*lead,lead); } }
  float n=s.a; if(n>0.) s.rgb/=n; O=vec4(s.rgb,n/9.); }`;
const words = (x) => { x.font = '600 43px "Optima"'; x.letterSpacing = '7px'; x.fillText('HAPPY NEW YEAR  2027', 963, 43); };
let S = null; const layer = (MODE) => ({ sdf }) => ({ frag: pane, i: { MODE }, tex: [S = S || sdf(1920, 1080, words)], tiles: 10 });
module.exports = { id: 'glass', name: 'Morning Star', level: 'Meaningful', about: 'A leaded window: the night and its star at one corner, the sun coming up at the other, for Revelation 22:16. The light moves through the panes.', still: 9, loop: 30,
  colors: [
    { id: 'sunrise', name: 'Sunrise', v: 0, c: ['#0a1338', '#111c4c', '#dcb46a'], g: [], ink: '#fffaf0', soft: '#d6d3ee', accent: '#ffd07a' },
    { id: 'blue', name: 'Blue and gold', v: 1, c: ['#08122f', '#0e1f4a', '#dcb46a'], g: [], ink: '#fffaf0', soft: '#cdd9f0', accent: '#ffd68c' }],
  bake: { pane: layer(0), lead: layer(1) },
  kit: { font: 'serif', foot: 104, pad: [100, 48], song: [80, 38], pic: [48, 48] },
  frame: () => ({ pics: ['pane', 'lead'],
    frag: `
float hole(vec2 p){ vec2 q=p-vec2(960.,540.), b=vec2(960.-84.,540.-84.); return rbox(q,b,q.y<0.?250.:(q.x>0.?300.:210.)); }
float sun(vec2 p){ float r=length(p-vec2(1836.,996.))/2200., w=.5+.5*cos(TAU*(T/15.-r*1.35)); vec2 o=vec2(cos(TAU*T/30.),sin(TAU*T/30.)); return .60+.95*pow(w,2.4)*(1.-.35*r)+.55*(vn(p*.0036+o*.9,7)-.5)+.45*exp(-r*7.); }
vec4 scene(vec2 p){ vec2 q=p/R; float o=hole(p); vec4 g=texture(X0,q), l=texture(X1,q), c=vec4(0);
  if(o<1.){ c=vec4(0,0,0,.55*exp(min(o,0.)/20.));
    // the colour the window throws into the room, from the nearest glass
    vec2 gr=normalize(vec2(hole(p+vec2(2,0))-hole(p-vec2(2,0)),hole(p+vec2(0,2))-hole(p-vec2(0,2)))+1e-5); vec3 s=vec3(0); float ws=0.; for(int i=0;i<18;i++){ float z=float(i)+.5, an=z*2.39996, dd=sqrt(z/18.)*96.; vec2 k=p+gr*(-o+44.)+vec2(cos(an),sin(an))*dd; vec4 v=tl(X0,k/R,4.); s+=v.rgb*sun(k); ws+=v.a; } s/=max(ws,2.); s=s*s*.10*exp(min(o,0.)/62.);
    vec2 d=p-vec2(1836.,996.); float a=atan(d.y,d.x), r=length(d), ray=smoothstep(.45,.95,vn(vec2(a*16.+sin(TAU*T/30.)*.6,3.),11)*.6+vn(vec2(a*41.-sin(TAU*T/30.)*1.1,9.),12)*.4); s+=vec3(1.,.62,.26)*ray*.075*exp(-r/290.)*sun(p); c=over(glow(s*1.6),c); }
  if(g.a>.003){ vec3 t=g.rgb/g.a; t=t*t*2.; float s=sun(p); vec3 v=t*s*1.12; v+=t*t*.35*s; vec3 col=1.-exp(-v*1.25); vec4 k=vec4(gam(col)*g.a,g.a); float la=l.a; vec3 lc=l.a>.003?lin(l.rgb/l.a):vec3(0); vec4 bl=tl(X0,q,3.5); lc+=pow(bl.rgb/max(bl.a,.2),vec3(2.))*s*.10; k=over(vec4(gam(lc)*la,la),k); c=over(k,c); }
  return c; }` }),
  plate: `
vec3 hue(float t){ if(V==1.){ vec3 c=mix(vec3(1.35,1.12,.70),vec3(1.05,.72,.26),smoothstep(0.,.13,t)); c=mix(c,vec3(.42,.52,.62),smoothstep(.13,.30,t)); c=mix(c,vec3(.10,.30,.72),smoothstep(.28,.48,t)); c=mix(c,vec3(.03,.10,.50),smoothstep(.46,.72,t)); return mix(c,vec3(.010,.032,.24),smoothstep(.72,1.,t)); }
  vec3 c=mix(vec3(1.30,1.05,.62),vec3(1.25,.66,.12),smoothstep(0.,.10,t)); c=mix(c,vec3(1.10,.25,.08),smoothstep(.09,.24,t)); c=mix(c,vec3(.78,.06,.20),smoothstep(.22,.38,t)); c=mix(c,vec3(.34,.05,.52),smoothstep(.36,.54,t)); c=mix(c,vec3(.05,.10,.62),smoothstep(.52,.72,t)); return mix(c,vec3(.014,.045,.33),smoothstep(.72,1.,t)); }
float star(vec2 p,float R1,float R2,float n){ float a=atan(p.x,-p.y), k=PI/n; a=abs(mod(a+k,2.*k)-k); vec2 q=length(p)*vec2(cos(a),sin(a)), v1=vec2(R1,0.), v2=R2*vec2(cos(k),sin(k)), e=v2-v1, w=q-v1; float d=length(w-e*clamp(dot(w,e)/dot(e,e),0.,1.)); return (e.x*w.y-e.y*w.x)>0.?-d:d; }
// the colour of the glass here and how far to its lead: rows of panes along the sides, the star top left, the sun bottom right
vec4 glass(vec2 p,float B,out float inn){ vec2 q=p-MG(), Z=R-2.*MG(); int k; float len; vec2 sd=side(p,k,len); float t=1.-clamp((q.x+q.y*.7)/(Z.x+Z.y*.7),0.,1.); float x=sd.x+len*.5, u=B*1.55, n=floor(len/u+.5); u=len/n; float c=floor(x/u), f=x-c*u; vec3 z=h3(ivec2(int(c)+k*97,3),33); float j0=(h3(ivec2(int(c)+k*97,5),21).x-.5)*.5*u*step(.5,c), j1=(h3(ivec2(int(c)+1+k*97,5),21).x-.5)*.5*u*step(c,n-1.5); float sl=(sd.y/B-.5)*u*.22*(z.y>.5?1.:-1.)*0.; float e=min(f-j0,u+j1-f); if(f<j0){ c-=1.; z=h3(ivec2(int(c)+k*97,3),33); e=j0-f; } else if(f>u+j1){ c+=1.; z=h3(ivec2(int(c)+k*97,3),33); e=f-u-j1; }
  vec3 col=hue(clamp(t+.12*(z.x-.5),0.,1.))*(.62+.75*z.y); if(z.z>.88) col=mix(col,vec3(.03,.55,.62)*(.5+z.y),.7*smoothstep(.25,.6,t)); if(z.z<.10) col=mix(col,vec3(1.2,.95,.55),.8); inn=B-sd.y; e=min(e,abs(inn)); float cx=min(abs(sd.x),1e4); e=min(e,(len*.5-abs(sd.x)-sd.y)*.7071+ (len*.5-abs(sd.x)<sd.y+.0?1e3:0.)); e=abs(e);
  vec2 s=q-vec2(B*1.02); float s1=star(s,B*1.5,B*.46,4.), s2=star(mat2(.7071,-.7071,.7071,.7071)*s,B*.86,B*.40,4.), so=min(s1,s2); if(so<0.){ float an=atan(s.y,s.x), wd=step(0.,sin(an*8.)); col=s1<0.?mix(vec3(1.55,1.35,.92),vec3(1.10,.82,.36),wd):vec3(.75,.88,1.35); e=min(-so,min(abs(s1),abs(sin(an*4.))*length(s)*.5+.6)); inn=-1.; } else e=min(e,so);
  vec2 d=q-(Z-B*.95); float r=length(d); float r1=B*1.05, r2=B*2.05; if(r<r2){ float an=atan(-d.y,d.x), n2=9., tt=an/TAU*n2*2.+.25, ii=floor(tt), ff=(tt-ii)/(n2*2.)*TAU*r; if(r<r1){ col=vec3(1.7,1.42,.85); e=r1-r; } else { vec3 zz=h3(ivec2(int(ii),9),51); col=hue(.03+.12*zz.x)*(.8+.5*zz.y); e=min(min(r2-r,r-r1),min(ff,TAU*r/(n2*2.)-ff)); } inn=-1.; } else e=min(e,r-r2); return vec4(col,e); }
vec4 art(vec2 p){ vec4 a=vec4(0); shadow(a,p,2.,.62); float s=outer(p,2.); if(s>1.) return a; float B=KIND==3?36.:KIND==2?26.:32., inn; vec4 g=glass(p,B,inn); vec2 q=(p-MG())/(R-2.*MG()); vec3 pa=mix(C[1],C[0],q.y);
  if(inn<0.||inn>=0.&&true){ if(inn<0.&&inn>-1.0001){ } }
  bool mid=outer(p,2.)<-B&&inn>-900.&&inn<0.&&inn!=-1.; if(mid){ put(a,pa,1.); vec3 near=hue(1.-clamp((q.x+q.y*.35)/1.35,0.,1.)); float di=-outer(p,2.)-B; lit(a,near*.11*exp(-di/26.)); dim(a,.38*exp(-di/6.)); }
  else { float sun=.80+.5*fbm(p*.004+3.,3,7)+.35*q.x, st=fbm(p*vec2(.02,.06)+g.xy*3.,5,80); vec3 c=g.rgb*(.66+.55*st)*sun*(.55+.45*smoothstep(0.,11.,g.w)); c+=c*c*.3; put(a,gam(1.-exp(-c*1.25)),1.); }
  float lw=KIND==2?1.7:2.1; float le=g.w/lw; if(!mid||abs(-outer(p,2.)-B)<lw){ float dd=min(g.w,abs(-outer(p,2.)-B)+(inn==-1.?1e3:0.)); le=dd/lw; if(le<1.3){ float h=sqrt(max(0.,1.-le*le)); put(a,mix(vec3(.05,.052,.06),vec3(.40,.41,.45),pow(h,2.5)*(.55+.45*vn(p*.2,33))),cov(lw-dd)); } }
  vec2 e=vec2(.8,0), N=normalize(vec2(outer(p+e.xy,2.)-outer(p-e.xy,2.),outer(p+e.yx,2.)-outer(p-e.yx,2.))+1e-5); float o=-s; put(a,gam(aces(bar(o/2.5-1.,-N,AU,.10)*1.1)),cov(2.5-abs(o-2.5))); a*=cov(-s); return a; }` };
