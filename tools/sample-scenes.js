// The scenes of the sample library's pictures and films, as little programs for the graphics card
// (see tools/build-sample-media.js). f: the picture at the moment T (0 to 1, and at 1 it is where it
// was at 0), pixel by pixel. secs: it is a film. u: numbers for it.
'use strict';
module.exports = (COMMON) => {
  // a landscape: noise that wears itself down like rain does, walked through ray by ray. env says how high it may be where
  const land = (env) => `
uniform int OCT; const float TOP=3.4; const mat2 M2=mat2(.8,-.6,.6,.8);
${env}
float land(vec2 q,int n){ float e=env(q); vec2 p=q*.62+vec2(3.7,1.3); float a=0.,b=1.; vec2 d=vec2(0); for(int i=0;i<n;i++){ vec3 z=nd(p,3); d+=z.yz; a+=b*z.x/(1.+dot(d,d)); b*=.5; p=M2*p*2.; } return e*.40+.60*a*pow(e,.70)+.05*(a-.6); }
vec3 nrm(vec2 p,float e,int n){ return normalize(vec3(land(p-vec2(e,0),n)-land(p+vec2(e,0),n),2.*e,land(p-vec2(0,e),n)-land(p+vec2(0,e),n))); }
float walk(vec3 ro,vec3 rd,float t,float far,int n){ for(int i=0;i<900;i++){ vec3 p=ro+rd*t; float h=p.y-land(p.xz,n); if(h<.0005*t||t>far) break; t+=.20*h+.0004*t; if(p.y>TOP&&rd.y>0.) return far+1.; } return t; }
float shade(vec3 p,vec3 l){ float r=1.,t=.015; for(int i=0;i<110;i++){ vec3 q=p+l*t; float h=q.y-land(q.xz,7); r=min(r,26.*h/t); t+=clamp(h*.55,.006,.35); if(r<.002||q.y>TOP) break; } return clamp(r,0.,1.); }
`;
  const AA = (n, e) => `void main(){ vec2 px=gl_FragCoord.xy+TILE; vec3 c=vec3(0); for(int j=0;j<${n};j++) for(int i=0;i<${n};i++) c+=aces(view(px+(vec2(i,j)+.5)/${n}.-.5)*${e}); c=gam(c/${n * n}.); vec2 v=px/R-.5; c*=1.-.5*dot(v,v); O=done(c,px,2.); }`;
  /* letters and lines, on a sheet of their own */
  const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, x: c.getContext('2d', { willReadFrequently: true }) }; };
  let have = false; async function letters(h) { if (!have) { have = true; const t = h.fs.readFileSync(h.path.join(__dirname, '..', 'lt.html'), 'utf8'), m = /font-family:"LTE Archivo"[\s\S]{0,200}?url\((data:font\/woff2;base64,[^)]+)\)/.exec(t), f = new FontFace('LTE', 'url(' + m[1] + ')', { weight: '100 900', stretch: '62% 125%' }); await f.load(); document.fonts.add(f); } return 'LTE'; }
  async function save(h, s, name) { const b = await new Promise((r) => s.c.toBlob(r, 'image/png')), f = h.path.join(h.OUT, name); h.fs.writeFileSync(f, Buffer.from(await b.arrayBuffer())); return f; }
  function window_(x, X, Y, w, h, col) { x.fillStyle = col; x.beginPath(); x.moveTo(X, Y + h); x.lineTo(X, Y + w * .5); x.arc(X + w / 2, Y + w / 2, w / 2, Math.PI, 0); x.lineTo(X + w, Y + h); x.closePath(); x.fill(); x.save(); x.globalCompositeOperation = 'destination-out'; const b = w * .11, cy = Y + h * .40; x.fillRect(X + w / 2 - b / 2, Y - 2, b, h + 4); x.fillRect(X - 2, cy - b / 2, w + 4, b); x.restore(); }
  const films = {
    // slow folds of light
    drift: { secs: 14, crf: 23, f: COMMON + `
void main(){ vec2 px=gl_FragCoord.xy, p=(px-.5*R)/R.y; float t=T*2.*PI; vec2 o=vec2(cos(t),sin(t)), o2=vec2(sin(t+1.3),cos(t+1.3)); vec2 q=vec2(fbm(p*.85+.34*o+3.,3,5),fbm(p*.85+.30*o2+9.,3,8)); vec2 r=vec2(fbm(p*1.05+2.3*q+.22*o2+1.,3,12),fbm(p*1.05+2.3*q+.26*o+6.,3,16)); float f=fbm(p*.9+2.5*r,3,20);
  vec3 c=mix(vec3(.004,.010,.040),vec3(.020,.050,.170),smoothstep(.20,.75,f)); c=mix(c,vec3(.19,.050,.33),smoothstep(.42,.82,r.x)*.80); c=mix(c,vec3(.018,.17,.34),smoothstep(.50,.90,q.y)*.60); c+=vec3(.85,.42,.30)*pow(smoothstep(.56,.92,r.y*f*2.05),2.)*.17; float ln=pow(1.-abs(2.*fract(f*2.2+r.x)-1.),5.); c+=vec3(.20,.30,.62)*ln*.105*smoothstep(.35,.7,r.x+.15);
  c=gam(aces(c*.46)); vec2 v=px/R-.5; c*=1.-1.15*dot(v,v); O=done(c,px,1.6); }` },
  };
  return Object.assign({
    // snow peaks at first light, in a still lake
    mountain: { u: { OCT: 12 }, tiles: 14, f: COMMON + land(`
const float WATER=.085;
float cone(vec2 p,vec2 c,float w){ return pow(max(0.,1.-length(p-c)/w),1.5); }
float env(vec2 p){ float r=length((p-vec2(.3,.6))*vec2(.60,.80)); return .60*smoothstep(2.3,9.5,r)+1.95*cone(p,vec2(-2.9,13.6),8.2)+1.50*cone(p,vec2(3.3,15.5),7.8)+.95*cone(p,vec2(7.4,11.6),5.8)+.80*cone(p,vec2(-7.6,10.4),5.4)+.22*cone(p,vec2(-4.6,3.4),2.6)+.16*cone(p,vec2(5.2,3.9),2.4); }`) + `
const vec3 L=normalize(vec3(.80,.225,-.30));
vec3 sky(vec3 rd){ float y=max(rd.y,0.); vec3 c=mix(vec3(.80,.40,.30),vec3(.27,.24,.40),smoothstep(0.,.17,y)); c=mix(c,vec3(.030,.060,.175),smoothstep(.08,.50,y)); c+=vec3(.40,.16,.04)*exp(-y*9.)*(.5+.5*rd.x);
  vec2 q=rd.xz/(rd.y+.16); float k=fbm(q*vec2(.42,1.3)+vec2(3.,1.2),7,40), k2=fbm(q*vec2(1.0,2.9)+vec2(9.,4.),6,60); k=smoothstep(.47,.80,k*.70+k2*.34)*smoothstep(.03,.17,y); return mix(c,mix(vec3(1.10,.52,.38),vec3(.52,.42,.55),smoothstep(.10,.46,y)),k*.70); }
vec3 ground(vec3 ro,vec3 rd,float t){ vec3 p=ro+rd*t; vec3 n=nrm(p.xz,.0009*t+.0005,OCT), nb=nrm(p.xz,.05,6); float h=p.y;
  vec3 rock=mix(vec3(.075,.068,.072),vec3(.150,.140,.140),fbm(p.xz*7.+p.y*9.,5,20)); rock*=.6+.6*vn(vec2(p.y*40.+4.*vn(p.xz*5.,9),p.x*2.),12);
  float low=smoothstep(.60,.30,h+.16*(fbm(p.xz*2.6,4,55)-.5)); vec3 wood=mix(vec3(.002,.005,.007),vec3(.010,.017,.016),vn(p.xz*70.,31)*vn(p.xz*23.,32)*2.); vec3 c=mix(rock,wood,low*smoothstep(.36,.62,n.y));
  float sn=smoothstep(.44,.72,h+.30*(fbm(p.xz*3.2,5,25)-.5))*smoothstep(.46,.66,n.y+.12*(vn(p.xz*24.,14)-.5)); c=mix(c,vec3(.80,.83,.92),sn);
  float d=clamp(dot(n,L),0.,1.), sh=d>.001?shade(p+nb*.004,L):0.; vec3 l=vec3(5.6,2.75,1.45)*d*sh*(1.-.72*low)+vec3(.20,.29,.52)*(.40+.60*n.y)*(.5+.5*nb.y)+vec3(.36,.18,.12)*clamp(dot(n,normalize(vec3(-L.x,.1,-L.z))),0.,1.)*.25; return c*l; }
vec3 air(vec3 c,vec3 rd,float t,float y0){ float f=1.-exp(-pow(t*.024,1.8)), b=3.4, z=abs(rd.y)<1e-4?1e-4:rd.y, m=1.-exp(-max(0.,exp(-(y0-WATER)*b)*(1.-exp(-t*z*b))/(z*b))*.030); vec3 fc=mix(vec3(.20,.21,.36),vec3(.62,.35,.31),.5+.5*rd.x); return mix(mix(c,fc,f),vec3(.50,.36,.40),clamp(m,0.,.80)); }
vec3 look(vec3 ro,vec3 rd){ float t=walk(ro,rd,.02,34.,9); return t>34.?sky(rd):air(ground(ro,rd,t),rd,t,ro.y); }
vec3 view(vec2 px){ vec2 v=(px-.5*R)/R.y; vec3 ro=vec3(.2,WATER+.16,-1.2), f=normalize(vec3(-.015,.082,1.)), r=normalize(cross(vec3(0,1,0),f)), u=cross(f,r), rd=normalize(v.x*r+v.y*u+1.62*f);
  float tw=rd.y<0.?(ro.y-WATER)/-rd.y:1e9, tl=walk(ro,rd,.02,min(34.,tw+.01),9);
  if(tl>=tw){ vec3 p=ro+rd*tw; float a=1./(1.+tw*.5); vec2 w=vec2(vn(p.xz*vec2(20.,70.),70)-.5,vn(p.xz*vec2(16.,90.)+9.,71)-.5)*.012+vec2(0,fbm(p.xz*vec2(1.2,6.),3,72)-.5)*.012; vec3 n=normalize(vec3(w.x*a,1.,w.y*(a+.15))), q=reflect(rd,n); q.y=max(abs(q.y),.002); vec3 c=look(p+vec3(0,.002,0),q); float fr=.04+.96*pow(1.-max(dot(-rd,n),0.),5.); return air(mix(vec3(.010,.022,.038),c*vec3(.84,.88,.96),clamp(.42+fr,0.,.93)),rd,tw*.35,ro.y); }
  return tl>34.?sky(rd):air(ground(ro,rd,tl),rd,tl,ro.y); }
` + AA(2, '.50') },

    // hills one behind the other, firs on the near ones, mist in between, the sun just over the edge
    dawn: { f: COMMON + `
float firs(float x,float d,int s){ float r=0.; x*=d; for(int k=-1;k<=1;k++){ int c=int(floor(x))+k; vec3 z=h3(ivec2(c,3),s); float dx=abs(x-(float(c)+.5+.5*(z.x-.5))), t=1.-dx/(.34+.26*z.y); if(t>0.) r=max(r,(.35+.85*z.z)*(pow(t,1.15)*.90+.10*fract(t*7.+z.x))); } return r; }
float edge(float x,int i){ float k=float(i)/7., b=mix(.455,-.03,pow(k,1.12)), a=mix(.055,.150,k), f=mix(2.3,.95,k); float h=b+a*(fbm(vec2(x*f+float(i)*7.7,float(i)*3.1),i<4?7:4,80+i*10)*2.-1.); if(i>=3) h+=mix(.008,.066,pow((k-.42)/.58,1.6))*firs(x+float(i)*.37,mix(150.,31.,pow((k-.42)/.58,.60)),200+i); return h; }
vec3 view(vec2 px){ vec2 p=px/R.y; vec2 sun=vec2(1.235,.500); vec2 e=p-sun; float ds=length(e*vec2(1.,1.25)); float y=p.y;
  vec3 c=mix(vec3(1.00,.46,.20),vec3(.60,.26,.30),smoothstep(.40,.60,y)); c=mix(c,vec3(.17,.13,.29),smoothstep(.50,.80,y)); c=mix(c,vec3(.040,.055,.150),smoothstep(.70,1.05,y)); c+=vec3(1.,.55,.20)*.85*exp(-ds*4.2)+vec3(1.,.70,.36)*2.6*exp(-ds*17.);
  float k=fbm(vec2(p.x*1.5+2.,y*8.5+.5*fbm(p*3.,3,11)),7,30), k2=fbm(vec2(p.x*2.2-4.,y*15.),6,50); float cl=smoothstep(.50,.78,.62*k+.42*k2)*smoothstep(.50,.62,y)*smoothstep(1.02,.74,y); c=mix(c,mix(vec3(1.35,.55,.30),vec3(.30,.17,.30),smoothstep(.05,.62,ds+.6*(y-.55))),cl*.70);
  float disc=smoothstep(.034,.030,length(e)); c=mix(c,vec3(3.2,2.3,1.35),disc);
  for(int i=0;i<8;i++){ float k=float(i)/7., h=edge(p.x,i), d=h-y; float a=smoothstep(-.0007,.0007,d); if(a<=0.) continue; float near=exp(-abs(p.x-sun.x)*1.9), g=1.-pow(1.-k,1.6);
    vec3 haze=mix(vec3(.44,.23,.27),vec3(1.12,.56,.26),near), dark=mix(vec3(.010,.013,.028),vec3(.034,.017,.016),near*.7); vec3 body=mix(haze*.80,dark,g); float mist=smoothstep(.0,mix(.055,.20,k),d)*(1.-k*.80)*(.70+.55*fbm(vec2(p.x*2.6+float(i),y*9.),4,300+i)); body=mix(body,haze*mix(1.02,.72,k),clamp(mist*.86,0.,1.)); body+=vec3(1.,.55,.22)*near*(1.-k)*.35*exp(-d*70.); c=mix(c,body,a); }
  return c; }
` + AA(2, '.46') },

    // the night over a small town, one star brighter than the rest
    night: { f: COMMON + `
vec3 stars(vec2 p,float d,int s,float lim){ vec2 q=p*d; ivec2 c=ivec2(floor(q)); vec3 r=vec3(0); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 i=c+ivec2(x,y); vec3 z=h3(i,s), w=h3(i,s+1); if(w.x>lim) continue; vec2 o=vec2(i)+z.xy; float m=pow(w.y,7.)*1.9+.10, l=length(q-o)/d*R.y; r+=mix(vec3(.72,.82,1.25),vec3(1.25,.95,.70),w.z)*m*(exp(-l*l*.75)+.05*m*exp(-l*.40)); } return r; }
float box(vec2 p,vec2 b){ vec2 d=abs(p)-b; return max(d.x,d.y); }
vec3 view(vec2 px){ vec2 p=px/R.y; float y=p.y; vec3 c=mix(vec3(.115,.125,.200),vec3(.026,.044,.110),smoothstep(.10,.55,y)); c=mix(c,vec3(.007,.012,.036),smoothstep(.45,1.05,y)); c+=vec3(.34,.17,.075)*exp(-pow((p.x-1.18)/.55,2.))*exp(-max(0.,y-.12)*7.)*.62;
  float a=.62; vec2 u=mat2(cos(a),sin(a),-sin(a),cos(a))*(p-vec2(.70,.72)); float w=fbm(u*vec2(2.2,3.4)+3.,6,12), band=exp(-pow((u.y+.10*(w-.5))/.150,2.)), neb=fbm(u*vec2(3.2,7.)+vec2(1.,5.),8,33), dust=smoothstep(.45,.70,fbm(u*vec2(3.6,10.)+8.,7,70))*exp(-pow(u.y/.075,2.)); float up=smoothstep(.16,.46,y);
  c+=(vec3(.085,.105,.200)*pow(neb,1.5)*3.1+vec3(.20,.13,.15)*pow(neb,3.5)*3.)*band*up*(1.-.80*dust); vec3 st=stars(p,34.,20,.30)*1.7+stars(p,96.,24,.16+.26*band)*.66+stars(p,230.,28,.07+.42*band)*.40; c+=st*up*(1.-.55*dust)*(.55+.45*smoothstep(.2,.8,y));
  vec2 e=p-vec2(1.262,.735); float l=length(e), sp=exp(-abs(e.x)*430.)*exp(-abs(e.y)*9.5)+exp(-abs(e.y)*430.)*exp(-abs(e.x)*15.); vec2 f=mat2(.7071,.7071,-.7071,.7071)*e; sp+=.35*(exp(-abs(f.x)*520.)*exp(-abs(f.y)*34.)+exp(-abs(f.y)*520.)*exp(-abs(f.x)*34.)); c+=vec3(1.,.95,.86)*(1.5*sp+4.*exp(-l*230.)+.30*exp(-l*27.))+vec3(.36,.46,.80)*.24*exp(-l*7.5);
  for(int i=0;i<3;i++){ float k=float(i), h=mix(.205,.085,k/2.)+mix(.055,.075,k/2.)*(fbm(vec2(p.x*(1.9-k*.35)+k*5.3+1.4,k*4.),6,90+i*9)*2.-1.); vec3 g=mix(vec3(.036,.044,.082),vec3(.004,.006,.013),k/2.); if(i==1) g+=vec3(.10,.045,.018)*exp(-pow((p.x-1.18)/.36,2.))*smoothstep(-.10,.0,y-h);
    if(i==1){ for(int row=0;row<3;row++){ float cw=.026-.003*float(row), x=p.x/cw+float(row)*.37; int ci=int(floor(x)); vec3 z=h3(ivec2(ci,row),400), z2=h3(ivec2(ci,row),401); float cx=(float(ci)+.5-float(row)*.37)*cw, on=step(abs(cx-1.18)/.34+.35*z2.x,.98); if(on<.5) continue; float hh=mix(.205,.085,.5)+mix(.055,.075,.5)*(fbm(vec2(cx*1.55+5.3+1.4,4.),6,99)*2.-1.), gh=hh+.004+.030*exp(-pow((cx-1.18)/.17,2.))*(1.-float(row)*.5)-.012*float(row); vec2 b=vec2(cw*(.36+.16*z.x),.012+.015*z.y); vec2 o=vec2(p.x-cx,y-gh-b.y*.4); float d=box(o,b); if(z.z>.86) d=min(d,max(length(o-vec2(0.,b.y))-b.x*.62,-(o.y-b.y+.002))); float m=smoothstep(.0008,-.0008,d); vec3 wall=mix(vec3(.040,.032,.036),vec3(.095,.060,.040),z.x*.7+.3*smoothstep(-b.y,b.y,-o.y)); c=mix(c,wall,m);
        for(int n=0;n<2;n++){ vec3 q=h3(ivec2(ci*2+n,row),410); if(q.x>.74) continue; vec2 wo=o-vec2((float(n)-.5)*b.x*.95+(q.y-.5)*.002,(q.z-.45)*b.y*.8); float wd=box(wo,vec2(.00135,.0023)); c+=vec3(1.7,.92,.36)*(smoothstep(.0008,-.0006,wd)*(.7+.6*q.y)*1.25+.050*exp(-length(wo)*150.))*m; } } }
    float A=smoothstep(-.0008,.0008,h-y); c=mix(c,g,A); }
  return c; }
` + AA(2, '.62') },

    // candles, and the lights of a room far out of focus behind them
    candles: { f: COMMON + `
float sm(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
vec3 bokeh(vec2 p){ vec3 c=vec3(0); for(int l=0;l<4;l++){ float d=3.2+float(l)*1.5; vec2 q=p*d+float(l)*3.7; ivec2 i=ivec2(floor(q)); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 k=i+ivec2(x,y); vec3 z=h3(k,600+l), w=h3(k,620+l); vec2 o=vec2(k)+.15+.7*z.xy; float hy=(o.y-float(l)*3.7)/d; if(w.x>.62*smoothstep(.16,.44,hy)*smoothstep(1.12,.66,hy)+.05) continue; float r=.20+.34*z.z, e=length(q-o); float f=smoothstep(r,r-.05-.035*float(3-l),e)*(.62+.50*smoothstep(r*.55,r*.97,e)); vec3 t=mix(vec3(1.,.36,.10),vec3(1.,.66,.28),w.y); t=mix(t,vec3(1.,.86,.60),step(.90,w.z)); c+=t*f*(.022+.23*w.z*w.z*w.z); } } return c; }
vec3 view(vec2 px){ vec2 p=px/R.y; vec3 c=mix(vec3(.030,.012,.008),vec3(.010,.006,.010),smoothstep(.1,1.,p.y)); c+=vec3(.085,.026,.007)*exp(-pow((p.y-.44)/.34,2.))*(.55+.45*sin(p.x*1.7+.4)); float tb=.098; bool below=p.y<tb; vec2 q=below?vec2(p.x+.004*(vn(vec2(p.x*60.,p.y*200.),5)-.5),2.*tb-p.y):p; vec3 b=bokeh(q); c+=b*(below?.30:1.); if(below) c*=.62;
  float X[7]=float[7](.150,.262,.392,1.392,1.528,1.640,1.718), H[7]=float[7](.250,.405,.175,.200,.440,.290,.160), W[7]=float[7](.040,.046,.054,.052,.047,.041,.050); vec3 add=vec3(0);
  for(int i=0;i<7;i++){ float x=q.x-X[i], h=H[i]+tb, w=W[i]; float dim=below?.20*exp(-(tb-p.y)*9.):1.; float wx=clamp(x/w,-1.,1.), top=h+.0045*sqrt(max(0.,1.-wx*wx)); float body=smoothstep(.0011,-.0011,abs(x)-w)*smoothstep(.0011,-.0011,q.y-top)*step(tb,q.y+.0005);
    float glow=exp(-(top-q.y)*8.5), lit=sqrt(max(0.,1.-wx*wx)); vec3 wax=mix(vec3(.115,.045,.020),vec3(1.00,.46,.155),glow)*(.20+.84*lit)+vec3(1.,.48,.14)*.55*exp(-(top-q.y)*26.); wax*=.80+.20*exp(-(q.y-tb)*-3.); float rim=smoothstep(.0,.0060,top-q.y); wax=mix(vec3(1.35,.84,.42),wax,rim); if(body>0.) c=mix(c,wax*(below?.32:.92),body*(below?dim*3.2:1.));
    float wick=smoothstep(.0012,.0002,abs(x-.0008*sin((q.y-h)*300.))-.0011)*step(h,q.y)*step(q.y,h+.018); c=mix(c,vec3(.03,.012,.008),wick*(below?0.:1.));
    vec2 f=vec2(x,q.y-h-.010); float fh=.074+.016*h1(ivec2(i,9),700), v=clamp(f.y/fh,0.,1.), lean=.0035*(h1(ivec2(i,10),700)-.5); f.x-=lean*v*v*3.; float fw=.0132*pow(sin(PI*pow(v,.62)),.95)*(1.05-.45*v); float in1=smoothstep(fw,fw*.35,abs(f.x))*step(0.,f.y)*step(f.y,fh)*step(1e-4,fw); vec3 fl=mix(vec3(2.4,1.55,.62),vec3(3.2,2.55,1.55),smoothstep(.12,.5,v)); fl=mix(fl,vec3(1.9,.80,.20),smoothstep(.62,1.,v)); fl=mix(vec3(.16,.24,.72),fl,smoothstep(.02,.20,v)); add+=fl*in1*dim; float l=length((q-vec2(X[i],h+.045))*vec2(1.,.80)); add+=vec3(1.,.46,.13)*(.50*exp(-l*17.)+.070*exp(-l*4.6))*dim; }
  return c+add; }
` + AA(3, '.62') },

    // light falling through deep blue
    rays: { f: COMMON + `
vec3 view(vec2 px){ vec2 p=px/R.y; vec2 s=vec2(.62,1.42), e=p-s; float a=atan(e.x,-e.y), l=length(e); vec3 c=mix(vec3(.004,.014,.044),vec3(.014,.085,.185),smoothstep(-.05,1.05,p.y+.18*(1.-abs(p.x-.75)))); float n=fbm(vec2(a*7.,1.),6,15), m=fbm(vec2(a*21.+4.,2.),5,25), r=pow(smoothstep(.30,.92,n*.80+m*.26),2.1); float fall=exp(-l*1.35)*smoothstep(1.55,.25,abs(a)); c+=vec3(.16,.50,.72)*r*fall*2.6+vec3(.10,.32,.50)*exp(-l*2.1)*1.5;
  float sm=fbm(p*vec2(2.1,1.5)+fbm(p*2.6,4,44)*1.2,7,50); c*=.62+.72*sm; for(int k=0;k<3;k++){ float d=9.+13.*float(k); vec2 q=p*d; ivec2 i=ivec2(floor(q)); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 g=i+ivec2(x,y); vec3 z=h3(g,70+k), w=h3(g,80+k); if(w.x>.42) continue; float rr=(.012+.075*pow(z.z,4.))*(k==0?1.35:1.), q1=length(q-vec2(g)-z.xy); c+=vec3(.45,.80,1.)*smoothstep(rr,rr*.2,q1)*(.03+.30*w.y*w.y)*(.25+2.6*r*fall+.5*exp(-l*1.8)); } }
  return c; }
` + AA(2, '.50') },

    // paper on a table by a window
    paper: { q: 3, f: COMMON + `
float bx(vec2 p,vec2 a,vec2 b,float s){ return smoothstep(a.x-s,a.x+s,p.x)*smoothstep(b.x+s,b.x-s,p.x)*smoothstep(a.y-s,a.y+s,p.y)*smoothstep(b.y+s,b.y-s,p.y); }
float leaf(vec2 p,vec2 o,float a,float l,float w,float s){ p-=o; p=mat2(cos(a),-sin(a),sin(a),cos(a))*p; float v=clamp(p.x/l,0.,1.), h=w*sin(PI*pow(v,.72))*(1.-.12*v); return smoothstep(s,-s,abs(p.y)-h)*smoothstep(-s,s,p.x)*smoothstep(l+s,l-s,p.x); }
vec3 view(vec2 px){ vec2 p=px/R.y; float fib=fbm(p*vec2(230.,42.),4,5)*.5+fbm(p*vec2(38.,260.),4,9)*.5, blot=fbm(p*5.,5,14); vec3 c=vec3(.840,.800,.735)*(.965+.050*fib+.030*blot);
  vec2 q=p-vec2(.92,.52); q=vec2(q.x+q.y*.62,q.y-.10*q.x); float s=.030, w=0.; for(int j=0;j<3;j++) for(int i=0;i<3;i++){ vec2 a=vec2(-.92+float(i)*.62,-.86+float(j)*.58); w=max(w,bx(q,a,a+vec2(.565,.525),s)); }
  float lv=0., sd=9.; vec2 st=vec2(1.86,.985), pr=st; for(int i=1;i<=20;i++){ float t=float(i)/20.; vec2 o=st+vec2(-.98*t,-.34*t-.24*t*t), d=o-pr, e=p-pr; sd=min(sd,length(e-d*clamp(dot(e,d)/dot(d,d),0.,1.))+.002*t); pr=o; } lv=.85*smoothstep(.019,.0,sd);
  for(int i=0;i<13;i++){ float t=.04+.96*float(i)/12.; vec2 o=st+vec2(-.98*t,-.34*t-.24*t*t); float dir=atan(-.34-.48*t,-.98), up=mod(float(i),2.)<.5?1.:-1.; lv=max(lv,leaf(p,o,dir+up*(.86-.42*t)*(i==12?0.:1.),.235-.095*t,.036-.012*t,.011+.010*t)); }
  float light=w*(1.-.86*lv); c*=mix(vec3(.800,.790,.800),vec3(1.120,1.085,1.020),light); return c; }
void main(){ vec2 px=gl_FragCoord.xy+TILE; vec3 c=vec3(0); for(int j=0;j<2;j++) for(int i=0;i<2;i++) c+=view(px+(vec2(i,j)+.5)/2.-.5); c=gam(c*.25); O=done(c,px,3.); }` },

    /* ---- films ---- */
    // gold dust in the light of a lamp
    dust: { secs: 14, crf: 26, f: COMMON + `
void main(){ vec2 px=gl_FragCoord.xy, p=px/R.y; float t=T*2.*PI; vec3 c=mix(vec3(.0050,.0022,.0018),vec3(.022,.0085,.0030),exp(-pow(length((p-vec2(1.30,.88))*vec2(.72,1.)),2.)*1.5)); c+=vec3(.30,.115,.024)*exp(-length(p-vec2(1.46,1.12))*2.9)*(1.+.05*sin(t)); c+=vec3(.040,.010,.006)*exp(-length(p-vec2(.10,-.05))*2.6); c*=.72+.56*fbm(p*1.2+.10*vec2(cos(t),sin(t)),4,3);
  for(int l=0;l<6;l++){ float d=float(l)<1.?2.3:float(l)<2.?3.6:4.+float(l)*3.1; vec2 q=p*d+float(l)*5.3; ivec2 i=ivec2(floor(q)); float dof=l<2?1.:0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 g=i+ivec2(x,y); vec3 z=h3(g,30+l), w=h3(g,50+l), u=h3(g,60+l); if(w.x>(l<2?.46:.10+.95*smoothstep(.30,.72,vn(vec2(g)*.45/d*6.,90+l)))) continue; float n1=1.+floor(u.x*2.), n2=1.+floor(u.y*2.); vec2 o=vec2(g)+.5+(z.xy-.5)*.75+vec2(.30*sin(t*n1+u.z*6.28),.34*cos(t*n2+u.x*6.28)+.10*sin(2.*t+u.y*6.28)); float e=length(q-o), tw=.55+.45*sin(t*(2.+floor(w.z*4.))+w.y*6.28); float lit=.16+1.15*exp(-length(p-vec2(1.35,.95))*1.35);
      if(l<2){ float r=.13+.17*z.z; c+=vec3(1.,.56,.20)*smoothstep(r,r*.80,e)*(.75+.35*smoothstep(r*.5,r,e))*(.006+.060*w.z*w.z)*tw*lit; } else { float r=(.020+.052*z.z*z.z)*(1.+.12*float(l)); c+=mix(vec3(1.,.60,.22),vec3(1.,.86,.56),w.z)*(smoothstep(r,r*.15,e)*(.16+1.9*w.y*w.y*w.y)+.045*w.y*exp(-e*12.))*tw*lit; } } }
  c=gam(aces(c*1.0)); vec2 v=px/R-.5; c*=1.-.9*dot(v,v); O=done(c,px,1.4); }` },
    // snow at night, a few warm windows far behind
    snow: { secs: 10, crf: 27, f: COMMON + `
float tr(float x,float d,int s,float bl){ float r=0.; x*=d; for(int k=-1;k<=1;k++){ int c=int(floor(x))+k; vec3 z=h3(ivec2(c,5),s); float dx=abs(x-(float(c)+.5+.6*(z.x-.5))), t=1.-dx/(.30+.24*z.y); r=max(r,(.40+.80*z.z)*(max(t,0.)*.88+step(0.,t)*.12*fract(t*6.+z.x))); } return r; }
vec3 back(vec2 p){ float y=p.y; vec3 c=mix(vec3(.052,.090,.170),vec3(.012,.024,.062),smoothstep(.15,.95,y)); c+=vec3(.05,.085,.15)*fbm(p*vec2(1.3,2.2),4,3)*.6; c+=vec3(.22,.115,.05)*exp(-pow((p.x-1.30)/.40,2.)-pow((y-.21)/.15,2.))*.75;
  for(int i=0;i<4;i++){ float k=float(i)/3., b=mix(.250,.055,k)+.028*(fbm(vec2(p.x*1.4+float(i)*4.,1.),4,20+i)*2.-1.); float soft=mix(.004,.006,k), h=b+mix(.13,.36,k)*tr(p.x+float(i)*.31,mix(13.,4.6,k),60+i,0.)*(1.-.75*k*exp(-pow((p.x-.86)/.42,2.))); float a=smoothstep(-soft,soft,h-y); vec3 g=mix(vec3(.040,.074,.135),vec3(.006,.012,.026),k); c=mix(c,g,a); if(i==2) for(int n=0;n<13;n++){ vec3 z=h3(ivec2(n,2),700); vec2 o=vec2(1.30+.70*(z.x-.5),.115+.070*z.y); float r=.0125+.013*z.z, e=length(p-o); r*=.62; c+=vec3(1.,.50,.16)*smoothstep(r,r*.72,e)*(.9+1.4*z.z); } }
  float gr=.075+.020*sin(p.x*2.2+.8); c=mix(c,vec3(.070,.105,.180)*(1.-.5*smoothstep(.0,.09,gr-y))+vec3(.15,.075,.03)*exp(-pow((p.x-1.30)/.35,2.)),smoothstep(-.018,.018,gr-y)); return c; }
void main(){ vec2 px=gl_FragCoord.xy, p=px/R.y; float t=T*2.*PI; vec3 c=vec3(0); for(int n=0;n<40;n++){ float a=float(n)*2.39996, q=sqrt((float(n)+.5)/40.)*.0165; c+=back(p+q*vec2(cos(a),sin(a))); } c*=1./40.; float s=0.;
  for(int l=0;l<6;l++){ float d=l==0?1.55:l==1?2.6:3.6+float(l-1)*3.4; int laps=l==0?6:l==1?7:l==2?9:l==3?14:l==4?17:20; vec2 q=p*d; q.y+=T*float(laps); q.x+=.16*d*.10*sin(t+float(l))+float(l)*3.3; ivec2 i=ivec2(floor(q)); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 g=i+ivec2(x,y), m=ivec2(g.x,((g.y%laps)+laps)%laps); vec3 z=h3(m,100+l), w=h3(m,120+l); if(w.x>(l<2?.36:.66)) continue; vec2 o=vec2(g)+.5+(z.xy-.5)*.7+vec2(.15*sin(t*(1.+floor(w.y*3.))+w.z*6.28),0.); float e=length((q-o)*vec2(1.,.94)); float r=l<2?.075+.055*z.z:.028+.040*z.z; float f=smoothstep(r,l<2?r*.55:r*.25,e); s+=f*(l<2?.105:.34+.40*w.y)*(l>3?.72:1.); } }
  c+=vec3(.72,.82,1.)*s*(.55+.45*exp(-pow((p.x-1.2)/.8,2.)))*1.05; c=gam(aces(c*.50)); vec2 v=px/R-.5; c*=1.-.9*dot(v,v); O=done(c,px,1.2); }` },

    /* ---- drawn with letters: the app's own font, out of lt.html ---- */
    // a made-up church's sign: a window with a cross for its bars
    logo: { draw: async (h) => { const f = await letters(h), c = sheet(1480, 400), x = c.x; window_(x, 30, 30, 236, 340, '#fff'); x.fillStyle = '#fff'; x.font = '600 190px ' + f; x.letterSpacing = '-4px'; x.textBaseline = 'alphabetic'; x.fillText('Your Church', 330, 266); return save(h, c, 'logo.png'); } },
    mark: { draw: async (h) => { const c = sheet(512, 512); window_(c.x, 106, 46, 300, 420, '#fff'); return save(h, c, 'mark.png'); } },
    // a chord chart as a band has it on paper
    chart: { draw: async (h) => { const f = await letters(h), c = sheet(1920, 1080), x = c.x; x.fillStyle = '#fbfaf7'; x.fillRect(0, 0, 1920, 1080); x.textBaseline = 'alphabetic';
      const say = (t, X, y, font, col, ls) => { x.font = font + ' ' + f; x.fillStyle = col; x.letterSpacing = (ls || 0) + 'px'; x.fillText(t, X, y); return x.measureText(t).width; };
      say('Amazing Grace', 96, 142, '700 76px', '#16181d', -1.5); say('John Newton, 1779. Tune: New Britain, 1829. Public domain', 98, 192, '400 27px', '#666b75'); [['Key', 'G'], ['Time', '3/4'], ['Tempo', '84']].forEach(([a, b], i) => { const X = 1372 + i * 156; x.strokeStyle = '#c9ccd3'; x.lineWidth = 2; x.beginPath(); x.roundRect(X, 78, 140, 104, 14); x.stroke(); say(a.toUpperCase(), X + 20, 112, '600 18px', '#7b808a', 1.5); say(b, X + 20, 162, '700 44px', '#16181d', -.5); });
      x.fillStyle = '#d9dbe0'; x.fillRect(96, 226, 1728, 2);
      const V = [['Verse 1', ['A|[G]mazing |[G7]grace! how |[C]sweet the |[G]sound', 'That |[G]saved a wretch like |[D]me!', 'I |[G]once was |[G7]lost, but |[C]now am |[G]found;', 'Was |[Em]blind, but |[D]now I |[G]see.']], ['Verse 2', ["'Twas |[G]grace that |[G7]taught my |[C]heart to |[G]fear,", 'And |[G]grace my fears re|[D]lieved;', 'How |[G]precious |[G7]did that |[C]grace ap|[G]pear', 'The |[Em]hour I |[D]first be|[G]lieved!']]];
      V.forEach(([n, l], k) => { const X = 98 + k * 890; let y = 300; say(n.toUpperCase(), X, y, '700 24px', '#b4531a', 3); y += 28; l.forEach((t) => { y += 150; let at = X; t.split('|').forEach((p) => { const m = /^\[(\w+)\](.*)$/.exec(p), w = m ? m[2] : p; if (m) say(m[1], at, y - 50, '700 38px', '#1d5fd0'); at += say(w, at, y, '400 44px', '#16181d', -.3); }); }); });
      say('ENDING', 98, 1008, '700 24px', '#b4531a', 3); say('C', 236, 1010, '700 34px', '#1d5fd0'); say('G/D', 296, 1010, '700 34px', '#1d5fd0'); say('D7', 392, 1010, '700 34px', '#1d5fd0'); say('G', 470, 1010, '700 34px', '#1d5fd0'); say('let it ring', 520, 1009, '400 27px', '#666b75'); return save(h, c, 'chart.png'); } },
    // ten seconds, and the service begins. Its sound: tools/build-sample-sounds.js, countdown.wav
    countdown: { draw: async (h) => { const f = await letters(h), W = h.draft ? 960 : 1920, H = W * 9 / 16, k = W / 1920, g = h.glFor(films.drift, W, H), c = sheet(W, H), x = c.x, n = 13 * h.FPS, file = h.path.join(h.OUT, 'countdown.mp4'), wav = h.path.join(require('os').tmpdir(), 'countdown.wav'), ez = (v) => 1 - Math.pow(1 - Math.max(0, Math.min(1, v)), 3);
      const r = require('child_process').spawnSync('node', [h.path.join(__dirname, 'build-sample-sounds.js'), '--only=countdown.wav', '--out=' + require('os').tmpdir()], { env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '' }) }); if (r.status || !h.fs.existsSync(wav)) throw new Error('no sound: ' + r.stderr);
      const mid = (t, y, font, a, ls, col) => { x.font = font + ' ' + f; x.letterSpacing = (ls || 0) + 'px'; x.globalAlpha = Math.max(0, Math.min(1, a)); x.fillStyle = col || '#fff'; x.textAlign = 'center'; x.fillText(t, (ls || 0) / 2, y); x.globalAlpha = 1; };
      await h.film.feed(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', W + 'x' + H, '-r', String(h.FPS), '-i', '-', '-i', wav, ...h.film.X264(23), '-c:a', 'aac', '-b:a', '128k', '-shortest', file], (async function* () { for (let i = 0; i < n; i++) { const t = i / h.FPS, u = t % 1, left = Math.max(0, 1 - t / 10), e = Math.max(0, t - 10); g.at((i / n) * .9, i); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'copy'; x.drawImage(g.cv, 0, 0); x.globalCompositeOperation = 'source-over'; const v = x.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, H * .75); v.addColorStop(0, 'rgba(2,5,16,.62)'); v.addColorStop(1, 'rgba(2,5,16,.30)'); x.fillStyle = v; x.fillRect(0, 0, W, H);
        x.setTransform(k, 0, 0, k, W / 2, H / 2); const R = 330 + 60 * ez(e / 1.4), al = 1 - ez(e / 1.2), a0 = -Math.PI / 2; x.lineCap = 'round';
        for (let j = 0; j < 120; j++) { const q = a0 + j / 120 * 2 * Math.PI, on = j / 120 < left, big = j % 12 === 0; x.globalAlpha = al * (on ? big ? .85 : .42 : .13); x.strokeStyle = '#fff'; x.lineWidth = big ? 3 : 1.6; x.beginPath(); x.moveTo(Math.cos(q) * (R + 30), Math.sin(q) * (R + 30)); x.lineTo(Math.cos(q) * (R + (big ? 50 : 42)), Math.sin(q) * (R + (big ? 50 : 42))); x.stroke(); }
        x.globalAlpha = al * .16; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, R, 0, 2 * Math.PI); x.stroke(); x.globalAlpha = al; const full = e > 0 ? 1 : left; if (full > .002) { const gr = x.createLinearGradient(-R, -R, R, R); gr.addColorStop(0, '#ffd9a6'); gr.addColorStop(.5, '#ffffff'); gr.addColorStop(1, '#8fd3ff'); x.strokeStyle = gr; x.shadowColor = 'rgba(160,205,255,.75)'; x.shadowBlur = 26 * k; x.lineWidth = 7; x.beginPath(); x.arc(0, 0, R, a0, a0 + full * 2 * Math.PI); x.stroke(); x.shadowBlur = 0; if (!e) { x.fillStyle = '#fff'; x.beginPath(); x.arc(Math.cos(a0 + left * 2 * Math.PI) * R, Math.sin(a0 + left * 2 * Math.PI) * R, 10, 0, 7); x.fill(); } }
        x.globalAlpha = 1; if (t < 10) { mid('WE BEGIN IN', -168, '600 27px', .72, 9); const z = 1.05 - .05 * ez(u / .30); x.save(); x.scale(z, z); mid(String(10 - Math.floor(t)), 122, '200 380px', Math.min(ez(u / .16), (1 - u) / .10 + .0), -12); x.restore(); } else { x.save(); const z = .96 + .04 * ez(e / 1.6); x.scale(z, z); mid('Welcome', 58, '300 208px', ez(e / .7), -6); x.restore(); mid('WE ARE GLAD YOU ARE HERE', 150, '600 27px', .75 * ez((e - .5) / .8), 8); }
        yield Buffer.from(x.getImageData(0, 0, W, H).data.buffer.slice(0)); } })()); return file; } },
  }, films);
};
