// Broken stone, put together again with gold: "Behold, I make all things new." Light runs through the seams from the corners.
'use strict';
const stone = `
uniform highp sampler2D X0; uniform int MODE;
vec2 warp(vec2 p){ return p+vec2(fbm(p*.011,4,10)-.5,fbm(p*.011+9.,4,14)-.5)*46.+vec2(fbm(p*.05,3,18)-.5,fbm(p*.05+5.,3,22)-.5)*11.; }
float need(vec2 c){ float e=min(min(c.x,R.x-c.x),min(c.y,R.y-c.y)); vec2 k=min(c,R-c); float cor=1.-smoothstep(0.,430.,length(k)); return e-(74.+112.*cor*cor); }
const float CS=86.; vec2 seed(ivec2 i){ vec3 z=h3(i,41); return (vec2(i)+.10+.80*z.xy)*CS; } const vec2 SL=vec2(960.,44.);
// the piece here (its middle), how far to the next piece, whether that one is there
vec2 crack(vec2 p,out float open,out vec2 id){ vec2 sb=abs(p-SL)-vec2(352.,46.); float slab=max(sb.x+max(0.,abs(p.y-20.)*.32),sb.y)+3.5*(vn(p*.045,140)-.5)+1.6*(vn(p*.2,141)-.5); if(slab<0.){ open=p.y>60.||p.y<8.?-slab:1e9; id=SL; return vec2(p.y>8.?-slab:1e9,1.); }
 vec2 q=warp(p); ivec2 g=ivec2(floor(q/CS)); float d1=1e9; vec2 a=vec2(0); for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 s=seed(g+ivec2(i,j)); float d=dot(q-s,q-s); if(d<d1){ d1=d; a=s; } } float e=1e9, eo=1e9; for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 s=seed(g+ivec2(i,j)), v=s-a; if(dot(v,v)<1.) continue; float d=dot((s+a)*.5-q,normalize(v)); if(need(s)<0.) e=min(e,d); else eo=min(eo,d); } open=eo; id=a; e=min(e,slab); return vec2(e,need(a)<0.?1.:0.); }
float hair(vec2 p){ vec2 q=warp(p+7.); float c=62.; ivec2 g=ivec2(floor(q/c)); float d1=1e9; vec2 a=vec2(0); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 s=(vec2(g+ivec2(i,j))+.1+.8*h3(g+ivec2(i,j),61).xy)*c; float d=dot(q-s,q-s); if(d<d1){ d1=d; a=s; } } float e=1e9; for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ ivec2 k=g+ivec2(i,j); vec2 s=(vec2(k)+.1+.8*h3(k,61).xy)*c, v=s-a; if(dot(v,v)<1.) continue; float on=h1(ivec2((s+a)*.37),63); if(on>.34) continue; e=min(e,dot((s+a)*.5-q,normalize(v))); } return e; }
float width(vec2 p){ return 2.2+4.2*pow(vn(p*.018,71),1.6)+.9*vn(p*.12,72); }
// how high the gold stands, -1 where there is none
float au(vec2 p){ float o; vec2 id; vec2 c=crack(p,o,id); float w=width(p), h=-1.; if(c.y>.5){ if(c.x<w) h=max(h,3.6*sqrt(1.-pow(c.x/w,2.))); float r=2.6+1.6*vn(p*.05,74); if(o<r) h=max(h,3.2*sqrt(max(0.,1.-pow((o-r*.35)/(r*.66),2.)))); float n=id==SL?1e3:hair(p), hw=.8+.8*vn(p*.06,75); if(n<hw) h=max(h,1.5*sqrt(1.-pow(n/hw,2.))); float t=texture(X0,p/R).r; if(t>-.5) h=max(h,3.4*sqrt(clamp(1.-pow(1.-min(t+.5,4.5)/4.5,2.),0.,1.))); } return h; }
void main(){ vec4 s=vec4(0); for(int j=0;j<2;j++) for(int k=0;k<2;k++){ vec2 p=PX+SUB(k,j,2); float o; vec2 id; vec2 c=crack(p,o,id); if(c.y<.5) continue; float t=texture(X0,p/R).r, g=au(p); vec3 col, n; float m=0.;
   if(g>=0.){ vec2 e=vec2(.7,0); float ru=.10*(vn(p*.55,81)-.5)+.07*(vn(p*1.3,82)-.5); n=normalize(vec3(max(au(p-e.xy),0.)-max(au(p+e.xy),0.)+ru*2.,-(max(au(p-e.yx),0.)-max(au(p+e.yx),0.))+ru*2.,1.7)); col=metal(n,GOLD)*.95+vec3(.05,.032,.010); m=1.; }
   else { vec2 z=h3(ivec2(id),91).xy, v=p*.006+z*20.; float f=fbm(v+2.2*vec2(fbm(v*1.3,4,101),fbm(v*1.3+4.,4,105)),6,110), vein=pow(1.-abs(2.*f-1.),16.)*smoothstep(.35,.75,fbm(v*.7+3.,3,120)); vec3 st=mix(C[0],C[1],smoothstep(.3,.75,f)); if(id==SL){ vein*=.25; st=mix(st,C[3],V==2.?1.:.85); } st=mix(st,st+C[2],vein*.42); if(V==1.) st=mix(st,vec3(1.,.72,.25)*.55,smoothstep(.75,.86,vn(p*.33,97))*smoothstep(.45,.7,fbm(v*2.,3,98))*.8); vec2 tl=(z-.5)*.22; n=normalize(vec3(tl+.03*(vec2(f)-.5),1.)); float edge=min(c.x-width(p),min(o,60.)); st*=.55+.45*smoothstep(0.,12.,edge); vec3 r=reflect(vec3(0,0,-1),n); st+=studio(normalize(r+vec3((p-R*.5)/R*vec2(.9,-.9),0.)))*.022; st*=mix(.55,1.,smoothstep(-1.,-9.,t)); col=st; }
   s+=vec4(MODE==0?aces(col):vec3(n.xy*.5+.5,m),1.); }
  float a=s.a; if(a>0.) s.rgb/=a; O=vec4(MODE==0?gam(s.rgb):s.rgb,a/4.); }`;
// the gold, out of focus: the light it throws
const focus = require('./focus.js'), glow = (r) => ({ L, canvas }) => focus(L.relief, r, canvas);
const words = (x) => { x.font = '700 64px "Bodoni 72"'; x.letterSpacing = '5px'; x.fillText('2027', 963, 47); x.font = 'italic 500 38px "Bodoni 72"'; x.letterSpacing = '1px'; x.fillText('Happy', 800, 48); x.fillText('New Year', 1148, 48); };
let S = null; const layer = (MODE) => ({ sdf }) => ({ frag: stone, i: { MODE }, tex: [S = S || sdf(1920, 1080, words)], tiles: 8 });
module.exports = { id: 'seams', name: 'Made New', level: 'Meaningful', about: 'Broken stone put together again with gold, for Revelation 21:5: “Behold, I make all things new.” Light runs through the seams.', still: 7, loop: 30,
  colors: [
    { id: 'black', name: 'Black stone', v: 0, c: ['#101216', '#2b2f37', '#7d828c', '#0c0d11'], g: [[.006, .0068, .009], [.030, .034, .044], [.20, .21, .24], [.006, .0068, .009]], ink: '#fdf8ec', soft: '#d9d2c2', accent: '#ecc67c' },
    { id: 'lapis', name: 'Lapis', v: 1, c: ['#0b1a4a', '#1c3f94', '#8fb2ea', '#0a1538'], g: [[.004, .012, .070], [.014, .052, .250], [.20, .34, .62], [.004, .010, .052]], ink: '#fdf8ec', soft: '#cdd7ee', accent: '#f0cb82' },
    { id: 'ivory', name: 'Ivory', v: 2, light: true, c: ['#e9e4d8', '#f8f5ec', '#b9ab90', '#f6f2e8'], g: [[.60, .49, .34], [.90, .79, .60], [-.62, -.58, -.48], [.017, .012, .008]], ink: '#2b251a', soft: '#6d624c', accent: '#8a6420' }],
  bake: { base: layer(0), relief: layer(1), soft: glow(7), wide: glow(24) },
  kit: { font: 'serif', foot: 84, pad: [150, 38], song: [120, 28], pic: [30, 30] },
  frame: () => ({ pics: ['base', 'relief', 'soft', 'wide'],
    frag: `
float run(vec2 p){ float a=length(p-vec2(0.,1080.)), b=length(p-vec2(1920.,0.)), d=min(a,b); d+=60.*(vn(p*.013,5)-.5); float f=fract(d/1240.-T/7.5); float g=fract(f+.5); return pow(f,8.)*smoothstep(1.,.86,f)*1.9+.9*pow(g,14.)*smoothstep(1.,.88,g); }
vec4 scene(vec2 p){ vec2 q=p/R; vec4 b=texture(X0,q), m=texture(X1,q); float w=run(p); vec4 c=vec4(0,0,0,.72*smoothstep(0.,1.,texture(X2,(p-vec2(0.,9.))/R).a)); float soft=texture(X2,q).b, wide=texture(X3,q).b, near=soft*.75+wide*.55; vec3 warm=vec3(1.,.50,.13);
  c=over(glow(warm*w*(wide*.95+soft*.35)*1.1),c);
  if(b.a>.003){ vec3 col=lin(b.rgb/b.a); float g=smoothstep(.45,.95,m.b/max(m.a,.01)); vec2 lean=.16*vec2(sin(TAU*T/30.),cos(TAU*T/15.)); vec3 n=up(m.rg/max(m.a,.01),lean); vec3 au=metal(n,GOLD)*.95+vec3(.05,.032,.010); au+=warm*w*3.6*(.5+au); float sp=pow(max(dot(n,normalize(vec3(-.35+.5*sin(TAU*T/30.+p.x*.002),.55,.8))),0.),60.); au+=vec3(1.,.86,.55)*sp*1.6;
    vec3 st=col*(1.+(col.g>.2?.12:.5)*sin(TAU*T/30.+p.x*.004-p.y*.006)); st+=warm*w*near*.16+warm*near*.010; col=mix(st,au,g); c=over(vec4(gam(aces(col))*b.a,b.a),c); }
  return c; }` }),
  plate: `
vec2 wp(vec2 p){ return p+vec2(fbm(p*.013,4,10)-.5,fbm(p*.013+9.,4,14)-.5)*40.+vec2(fbm(p*.06,3,18)-.5,fbm(p*.06+5.,3,22)-.5)*9.; }
float edgeD(vec2 p){ return outer(p,3.)+2.6*(vn(p*.05,140)-.5)+1.4*(vn(p*.21,141)-.5)+1.5; }
// cracks come in from both ends and close before they reach the words
float gold(vec2 p){ float o=-edgeD(p), h=-1.; float r=3.4+1.8*vn(p*.05,74); if(o>-.5&&o<r*1.7) h=3.4*sqrt(max(0.,1.-pow((o-r*.8)/(r*.9),2.)));
  float W=R.x-2.*MG(), x=min(p.x-MG(),W-(p.x-MG())), y=min(p.y-MG(),R.y-MG()-p.y), L=KIND==3?30.:KIND==2?96.:128., fade=1.-smoothstep(L*.35,L,x+18.*(vn(p*.03,33)-.5)); if(KIND==3) fade=max(fade,1.-smoothstep(10.,30.,y)); if(fade<=0.) return h;
  vec2 q=wp(p); float CS=KIND==2?58.:70.; ivec2 g=ivec2(floor(q/CS)); float d1=1e9; vec2 a=vec2(0); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 s=(vec2(g+ivec2(i,j))+.12+.76*h3(g+ivec2(i,j),41).xy)*CS; float d=dot(q-s,q-s); if(d<d1){ d1=d; a=s; } } float e=1e9; for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 s=(vec2(g+ivec2(i,j))+.12+.76*h3(g+ivec2(i,j),41).xy)*CS, v=s-a; if(dot(v,v)<1.) continue; e=min(e,dot((s+a)*.5-q,normalize(v))); }
  float w=(1.4+3.2*pow(vn(p*.02,71),1.5))*fade; if(e<w&&w>.25) h=max(h,3.2*sqrt(1.-pow(e/w,2.))*min(1.,w*.8)); return h; }
vec4 art(vec2 p){ vec4 a=vec4(0); shadow(a,p,3.,.66); float s=edgeD(p); if(s>1.) return a; vec2 z=vec2(.37,.71)*float(KIND), v=p*.0062+z*20.; float f=fbm(v+2.2*vec2(fbm(v*1.3,4,101),fbm(v*1.3+4.,4,105)),6,110), vein=pow(1.-abs(2.*f-1.),16.)*smoothstep(.35,.75,fbm(v*.7+3.,3,120)); float W=R.x-2.*MG(), x=min(p.x-MG(),W-(p.x-MG())), calm=KIND==3?1.:smoothstep(40.,190.,x); // (a picture's plate is even all over: the app finds the opening by the panel's color)
  vec3 st=mix(C[0],C[1],smoothstep(.3,.75,f)*(1.-.45*calm)); st=mix(st,C[2],vein*(V==2.?.50:.55)*(1.-.75*calm)); st=mix(st,C[3],calm*.72); if(V==1.) st=mix(st,vec3(.93,.76,.42),smoothstep(.78,.88,vn(p*.33,97))*smoothstep(.45,.7,fbm(v*2.,3,98))*.7*(1.-calm)); st*=1.+(V==2.?.02:.10)*(1.-2.*(p.y-MG())/(R.y-2.*MG())); float g=gold(p), near=0.; put(a,st,1.); dim(a,(V==2.?.20:.45)*exp(-max(-s-5.,0.)/7.));
  if(g<=0.){ float k=0.; for(int i=0;i<8;i++){ float t=float(i)*.7854; k+=step(0.,gold(p+vec2(cos(t),sin(t))*4.)); } dim(a,.045*k); }
  if(g>0.){ vec2 e=vec2(.7,0); float ru=.10*(vn(p*.55,81)-.5)+.07*(vn(p*1.3,82)-.5); vec3 n=normalize(vec3(max(gold(p-e.xy),0.)-max(gold(p+e.xy),0.)+ru*2.,-(max(gold(p-e.yx),0.)-max(gold(p+e.yx),0.))+ru*2.,1.7)); put(a,gam(aces(metal(n,AU)*1.05+vec3(.05,.032,.010))),smoothstep(0.,.5,g)); }
  a*=cov(-s); return a; }` };
