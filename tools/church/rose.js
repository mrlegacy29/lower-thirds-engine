// A rose window: coloured glass in lead, petals round the medallion, the light behind it moving as clouds go by.
'use strict';
module.exports = { id: 'rose', name: 'Rose Window', level: 'Cinematic worship', about: 'A round church window with the medallion at its heart and a second one rising from the far corner. Clouds pass behind the glass, so its light keeps changing.',
  badge: { x: 158, y: 156, r: 52 }, words: { x: 322, y: 98, w: 560, h: 78, size: 31, align: 'left' },
  colors: [
    { id: 'royal', name: 'Royal', c: ['#1c3f9e', '#a3202f', '#e0a63a', '#1f6d62', '#54307f', '#0a0b12'], coin: 'gold', ink: '#ffffff', soft: '#e4d6b4', accent: '#f0c468', v: 1 },
    { id: 'daybreak', name: 'Daybreak', c: ['#2b7f97', '#d9705a', '#f3c787', '#86ac98', '#8d5578', '#0d0d12'], coin: 'silver', ink: '#ffffff', soft: '#ead9cf', accent: '#ffc98a' }],
  kit: { font: 'serif', foot: 66, pad: [142, 34], song: [98, 26], pic: [18, 18], bold: false },
  glsl: `
vec3 F0(){ return V>.5?vec3(1.,.70,.30):vec3(.90,.94,1.); }
vec3 pick(float k){ k=mod(k,5.); return k<1.?C[0]:k<2.?C[1]:k<3.?C[2]:k<4.?C[3]:C[4]; }
// a pane: its colour, its own thickness and bubbles, and the sky behind it
vec3 pane(vec2 p,float k,float id){ vec3 c=lin(pick(k)); float sky=.50+1.25*smoothstep(.25,.78,fbm(p*.0046+loop(.75,0.)+40.,3,101)); float w=fbm(p*vec2(.022,.030)+id*7.,3,103); float s=vn(p*.19+id*3.,105); vec3 h=h3(ivec2(int(id)+300,3),104); c=mix(c,vec3(dot(c,vec3(.33))),.10+.10*h.y); c*=(.45+1.05*w)*(.70+.65*h.x)*sky*(.90+.2*s); c+=(c+.02)*1.4*pow(w,3.); return gam(aces(c*1.35)); }
void lead(inout vec4 a,float d,float w){ put(a,vec3(.010),cov(w+1.5-d)*.8); float x=clamp(d/w,0.,1.); put(a,mix(vec3(.27,.28,.31),vec3(.035,.036,.042),smoothstep(0.,.9,x)),cov(w-d)); }
// N petals between the rings R0 and R1, small panes out to R2; R0 is left open for the medallion
vec4 window(vec2 p,vec2 c,float N,float R0,float R1,float R2,float w0){ vec4 a=vec4(0); vec2 q=p-c; float l=length(q), an=atan(q.y,q.x)/TAU+.5/N; float s=an*N, k=mod(floor(s)+N,N), f=fract(s)-.5; float w=f/N*TAU*l; vec3 col; float ld=1e9; float sp=sin(PI/N), cr=R1*sp/(1.+sp)*.98, cc=R1-cr-2.; // the round end of a petal
  float hw=tan(PI/N)*l; float tip=length(vec2(l*sin(f/N*TAU),l*cos(f/N*TAU)-cc))-cr; float s2=an*N+.5, k2=mod(floor(s2)+N,N), f2=fract(s2)-.5; float al=TAU*f2/N; float rr=R1*.5*sp*.62; float ro=length(vec2(l*sin(al),l*cos(al)-(R1-rr-1.)))-rr;
  if(l<R1){ bool in1=(l*cos(f/N*TAU)<cc)||tip<0.; vec2 z=vec2(l*sin(f/N*TAU),l*cos(f/N*TAU)-mix(R0,R1,.52)); float bud=length(z*vec2(1.75,1.))-(R1-R0)*.23; if(ro<0.&&!in1){ col=pane(p,2.,k2+80.); } else if(in1) col=pane(p,bud<0.?2.:mod(k,2.)<1.?0.:1.,k+(bud<0.?20.:0.)); else col=pane(p,4.,k2+40.); ld=min(ld,abs(bud)*.8); ld=min(ld,in1&&l*cos(f/N*TAU)<cc?min(hw-abs(w),1e9):abs(tip)); if(!in1||ro>0.) ld=min(ld,abs(ro)); }
  else { float M=N*3.; float s3=an*M, k3=floor(s3); float f3=(fract(s3)-.5)/M*TAU*l; col=pane(p,mod(k3,3.)<1.?2.:mod(k3,6.)<3.?3.:0.,k3+120.); ld=min(ld,PI/M*l-abs(f3)); }
  ld=min(ld,abs(l-R1)); put(a,col,cov(R2-l)*cov(l-R0)); lead(a,ld+step(R2,l)*9.,w0); a*=cov(R2-l)*cov(l-R0); return a; }
void lay(inout vec4 a,vec4 b){ a=b+a*(1.-b.a); }
void bead(inout vec4 a,float d,float w,vec2 n,vec3 f0){ put(a,gam(aces(bar(d/w,n,f0,.15)*1.15)),cov(w-abs(d))); }
vec4 art(vec2 p){ vec4 a=vec4(0); vec3 f0=F0();
  if(KIND==0){ float e=-outer(p,0.); dim(a,.30*exp(-e/70.)); vec2 c=vec2(158.,156.), c2=vec2(1934.,1094.); float l=length(p-c), l2=length(p-c2); dim(a,.50*exp(-max(length((p-vec2(420.,100.))/vec2(2.8,1.))-60.,0.)/120.));
    // the light the windows throw on the room
    { float an=atan(p.y-c.y,p.x-c.x)/TAU; float n=fbm(p*.006+loop(.4,0.),3,133); lit(a,mixl(pick(floor(an*12.+12.5)),C[2],.35)*.30*n*exp(-max(l-140.,0.)/90.)*step(140.,l)); an=atan(p.y-c2.y,p.x-c2.x)/TAU; lit(a,mixl(pick(floor(an*20.+20.5)),C[2],.35)*.30*n*exp(-max(l2-250.,0.)/90.)*step(250.,l2)); }
    // two thin lines of metal: from the window along the top, and along the foot to the far corner
    { float o=smoothstep(1120.,420.,p.x)*step(290.,p.x); float d=p.y-178.; shade(a,abs(d),7.,.4*o); vec4 z=vec4(0); bead(z,d,1.6,vec2(0,-1),f0); lay(a,z*o); float g=sweep(p.x,280.,1120.,1.,.0,90.); lit(a,C[2]*g*.8*exp(-abs(d)/4.)*o); o=smoothstep(560.,1300.,p.x)*step(p.x,1690.); d=p.y-1050.; shade(a,abs(d),7.,.4*o); z=vec4(0); bead(z,d,1.6,vec2(0,-1),f0); lay(a,z*o); g=sweep(p.x,560.,1690.,1.,.5,90.); lit(a,C[2]*g*.8*exp(-abs(d)/4.)*o); }
    float o1=R.y/1080.; // (sizes told at drawing time: some graphics drivers work the petals out wrongly from fixed ones)
    shade(a,l-140.,22.,.62); shade(a,l2-250.,26.,.62); if(l<150.) lay(a,window(p,c,12.*o1,56.*o1,112.*o1,136.*o1,2.2)); if(l2<262.) lay(a,window(p,c2,20.*o1,96.*o1,206.*o1,246.*o1,2.8)); vec2 n=(p-c)/max(l,1.), n2=(p-c2)/max(l2,1.); bead(a,l-113.,2.2,n,f0); bead(a,l-138.,4.6,n,f0); bead(a,l2-208.,2.8,n2,f0); bead(a,l2-249.,5.6,n2,f0); put(a,mix(C[5],vec3(0),.3),cov(92.-l2)); bead(a,l2-94.,4.,n2,f0);
    { float an=atan(p.y-c.y,p.x-c.x)/TAU, g=glint(an,T,60.)+glint(an,T+.5,60.); lit(a,C[2]*g*.7*exp(-abs(l-138.)/5.)); an=atan(p.y-c2.y,p.x-c2.x)/TAU; g=glint(an,-T,160.)+glint(an,-T+.5,160.)+glint(an,-T+.25,160.)+glint(an,-T+.75,160.); lit(a,C[2]*g*.7*exp(-abs(l2-249.)/6.)); }
    seat(a,p,c,52.,f0,C[5],.0); return a; }
  float r=5., s=outer(p,r), i=max(-s,0.); vec2 S=R-2.*MG(), q=p-MG(), u=q/S; shadow(a,p,r,.6); int k; float len; vec2 sd=side(p,k,len); vec2 n=sideN(k);
  if(KIND==3){ float w=44., kk=floor(sd.x/w+.5); float ld=min(w*.5-abs(sd.x-kk*w),1e3); put(a,C[5],cov(-s)); put(a,pane(p,mod(kk+float(k),3.)<1.?2.:mod(kk,2.)<1.?0.:1.,kk+300.+float(k)*50.),cov(sd.y-3.)*cov(14.-sd.y)*cov(-s)); vec4 z=vec4(0); lead(z,ld,1.8); lay(a,z*cov(sd.y-3.)*cov(14.-sd.y)); bead(a,sd.y-2.2,2.2,n,f0); bead(a,sd.y-15.,2.,-n,f0); return a; }
  put(a,mix(C[5]*2.,C[5],smoothstep(0.,.9,u.y)),cov(-s)*(KIND==2?.92:.95));
  // half a window at each end
  { float R2=S.y*.5-(KIND==2?5.:7.); for(int j=0;j<2;j++){ vec2 c=vec2(j==0?MG():R.x-MG(),R.y*.5); float l=length(p-c); if(l<R2+8.&&s<1.){ shade(a,l-R2,8.,.5*cov(-s)); vec4 z=window(p,c,12.,R2*.34,R2*.80,R2,1.8); lay(a,z*cov(-s)); vec2 m=(p-c)/max(l,1.); vec4 y=vec4(0); bead(y,l-R2,2.6,m,f0); bead(y,l-R2*.80,1.4,m,f0); put(y,mix(C[5],vec3(0),.2),cov(R2*.34-l)); bead(y,l-R2*.34,1.8,m,f0); lay(a,y*cov(-s)); } } }
  { float an=round1(p), g=glint(an,T,80.)+glint(an,T+.5,80.); bead(a,i-2.2,2.2*step(s,2.),n,f0); lit(a,C[2]*g*.7*exp(-abs(s+2.)/4.)); } return a; }` };
