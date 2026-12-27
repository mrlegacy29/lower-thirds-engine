// How the calm frames (tools/calm/art.js) move, and the plates, camera frames and medallions that go with them. Each film is made
// from the finished still of the same name (tools/calm/film.js), so what is not moving is the still, dot for dot.
//
// Everything is flat and slow, like the frames themselves: shapes a shade lighter or darker than the bar they drift in, a fine
// second line that draws itself out from the medallion and goes again, a short light on the thin line, a small arc round the
// medallion, and the name taking on the color of the line for a moment. It all comes round in LOOP seconds, without a join.
'use strict';
const LOOP = 16, FPS = 30;
// what drifts in the solid color
const TEX = { none: 0, bands: 1, crest: 2, waves: 3, panels: 4, facets: 5, dots: 6, light: 7, climb: 8 };
// where the light on the thin line goes: along x, along y, round the frame, or both ways out from the medallion
const RUN = { none: 0, x: 1, y: 2, round: 3, out: 4 };
// the second line. by: [x, y] that far from the thin line; in: [how far in the line stands, how much further in this one is];
// box: a line of its own, [left, top, right, bottom, how round]; trail: what is slanted at the end of the bar goes on along it
const MOVE = {
  'crest-bar': { tex: 'crest', run: 'out', by: [0, -14] },
  'top-crest': { tex: 'crest', run: 'out', by: [0, 14] },
  keystone: { tex: 'facets', run: 'round', in: [20, 13] },
  'corner-badge': { tex: 'bands', run: 'x', by: [0, -13] },
  'right-rail': { tex: 'climb', run: 'y', by: [-14, 0] },
  horizon: { run: 'out', by: [0, -13] },
  brackets: { run: 'round', in: [42, 17] },
  inset: { tex: 'dots', run: 'round', box: (g) => [68, 68, 68, (g.name ? 118 : 40) + 28, 0] },
  swoosh: { tex: 'waves', run: 'x', by: [0, -15], sway: [7, 1500] },
  stage: { tex: 'panels', run: 'out', by: [0, -14] },
  architect: { run: 'round', in: [56, 14] },
  ribbon: { tex: 'climb', run: 'y' },
  capsule: { tex: 'crest', run: 'out' },
  masthead: { tex: 'waves', run: 'x', by: [0, 13] },
  pillars: { tex: 'panels', run: 'out', by: [0, -14] },
  chapel: { tex: 'facets', run: 'round', in: [22, 14] },

  hairline: { run: 'round', in: [48, 13] }, bulletin: { run: 'round', in: [52, 12] }, corners: { run: 'round', in: [46, 14] }, rounded: { tex: 'light', run: 'round', in: [40, 14] },
  'open-line': { run: 'round', in: [44, 13] }, 'side-lines': { run: 'round', in: [48, 13] }, ridge: { run: 'x', ridge: true }, cross: { run: 'round', in: [44, 13] },

  mat: { tex: 'dots', run: 'round', box: (g) => [43, 43, 43, (g.name ? 112 : 32) + 11, 14] },
  tab: { tex: 'bands', run: 'round', box: () => [26, 26, 26, 26, 0] },
  notch: { tex: 'panels', run: 'round', box: () => [27, 27, 27, 27, 24] },
  'two-tone': { tex: 'facets', run: 'round', box: (g) => [31, 31, 31, (g.name ? 82 : 20) + 11, 0] },
  cornerstone: { tex: 'facets', run: 'round', box: () => [25, 25, 25, 25, 0] },

  baseline: { tex: 'bands', run: 'x', by: [0, -13] }, letterbox: { tex: 'light', run: 'out', in: [77, 12] }, header: { tex: 'waves', run: 'x', by: [0, 13] },
  split: { tex: 'bands', run: 'x' }, slant: { tex: 'bands', run: 'x', trail: true }, arc: { tex: 'crest', run: 'out', by: [0, -13], sway: [4, 1920] },
  float: { tex: 'bands', run: 'x' }, layers: { tex: 'light', run: 'x', slide: true },

  'corner-edge': { tex: 'climb', run: 'round', box: (g) => [34, -40, -40, (g.name ? 82 : 22) + 12, 0] }, 'side-rail': { tex: 'climb', run: 'y', by: [13, 0] }, 'corner-card': { tex: 'bands', run: 'x', by: [0, -13] },
  lockup: { run: 'y' }, underline: { run: 'x', grow: 3.1 }, soft: { run: 'x', sway: [26, 1700], plate: 'light' },
};

const GLSL = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D S; uniform vec2 R, AT; uniform float T, LT, AMP, ARC, TINT; uniform vec3 BAR, ACC, TWO, INK, LINE, ON, TC; uniform float PAD; uniform vec4 KB[4], BX, SW; uniform float BR; uniform int NB, TX, RN, EK, KIND, FX; uniform vec3 MK; uniform vec4 EC; uniform vec2 NS;
out vec4 O; const float PI=3.14159265;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float per(float x){ return .5-.5*cos(2.*PI*x); }
vec4 st(vec2 p){ return texture(S,p/R); }
float gap(vec2 p,vec4 b){ vec2 d=max(b.xy-p,p-b.xy-b.zw); return length(max(d,0.))+min(max(d.x,d.y),0.); }
float word(vec2 p){ float d=1e5; for(int i=0;i<NB;i++) d=min(d,gap(p,KB[i])); return d; }
float seal(vec2 p){ return MK.z>0.?length(p-MK.xy)-MK.z:1e5; }
float kept(vec2 p){ return min(word(p),seal(p)); }
// how much of the thin line is at this place
float am(vec2 p){ vec4 c=st(clamp(p,vec2(.5),R-.5)); if(c.a<.02) return 0.; float d=distance(c.rgb/c.a,ACC); return (1.-smoothstep(.07,.30,d))*c.a*step(1.,min(word(p)-PAD,seal(p))); }
float edge(float d){ return clamp(.5-d,0.,1.); }
float stripe(float u,float P,float a,float b){ float f=fract(u/P)*P; return clamp(f-a*P+.5,0.,1.)*clamp(b*P-f+.5,0.,1.); }
// what drifts in the solid color: 0 to 1
float tex(vec2 p){
  if(TX==1){ float u=p.x+p.y*.62; return .62*stripe(u-T*760.,760.,.06,.40)+.38*stripe(u-T*760.,760.,.47,.55)+.42*stripe(u+T*980.,980.,.15,.55); }
  if(TX==2){ float u=abs(p.x-AT.x)+(p.y-AT.y)*.62*sign(BR+.5); return .62*stripe(u-T*640.,640.,.05,.38)+.36*stripe(u-T*640.,640.,.46,.55)+.40*stripe(u-T*1280.,1280.,.30,.72); }
  if(TX==3){ float s=0.; for(int i=0;i<3;i++){ float k=float(i), v=p.y+(13.-3.*k)*sin(2.*PI*(p.x/(1150.-210.*k)-T*(k==1.?-1.:1.)+k*.37))+k*17.; float f=fract(v/58.); s+=(k==0.?.42:.26)*smoothstep(0.,.018,f)*(1.-smoothstep(.48,.498,f)); } return s; }
  if(TX==4){ float u=p.x+p.y*0., i=floor(u/68.), f=fract(u/68.)*68., a=.5+.5*sin(2.*PI*(T+h1(vec2(i,3.)))), b=.5+.5*sin(2.*PI*(T+h1(vec2(i-1.,3.)))); a*=a; b*=b; return mix(b,a,clamp(f+.5,0.,1.)); }
  if(TX==5){ vec2 q=vec2(p.x/104.,p.y/90.); float row=floor(q.y); q.x+=mod(row,2.)*.5; float fy=fract(q.y), x1=q.x-fy*.5, x2=q.x+fy*.5; vec2 id=vec2(floor(x1)*2.+(floor(x2)>floor(x1)?1.:0.)+floor(x2)*7.,row); float v=.5+.5*sin(2.*PI*(T+h1(id)+q.x*.03)); return v*v; }
  if(TX==6){ vec2 g=fract(p/20.)*20.-10., c=(floor(p/20.)+.5)*20.; float r=6.4*per(c.x/1300.+c.y/900.-T)*per(c.x/2100.-c.y/1500.+T); return r<.4?0.:edge(length(g)-r); }
  if(TX==7){ float a=(p.x-mix(-700.,R.x+700.,fract(T)))/430., b=(p.x-mix(R.x+700.,-700.,fract(T+.5)))/330.; return exp(-a*a)+.7*exp(-b*b); }
  if(TX==8){ float u=p.y+p.x*.62; return .62*stripe(u+T*540.,540.,.06,.40)+.38*stripe(u+T*540.,540.,.47,.55)+.42*stripe(u-T*760.,760.,.15,.55); }
  return 0.; }
// how far round the frame a place is, in dots, from the top left corner
float ring(vec2 p){ vec2 q=(p-R*.5)/(R*.5); float W=R.x,H=R.y; if(abs(q.x)*W<abs(q.y)*H+(W-H)) { if(abs(q.y)>.35||KIND>0) return q.y<0.?p.x:W+H+(W-p.x); } return q.x>0.?W+p.y:2.*W+H+(H-p.y); }
float apart(float a,float b){ float L=2.*(R.x+R.y), d=abs(a-b); return min(d,L-d); }
// the light on the thin line: 0 to 1
float run(vec2 p){ float w=KIND>0?R.x*.17:270., t=fract(T+.08), d;
  if(RN==1) d=p.x-mix(-3.*w,R.x+3.*w,t); else if(RN==2) d=p.y-mix(-3.*w,R.y+3.*w,t); else if(RN==4) d=abs(p.x-AT.x)-mix(-3.*w,max(AT.x,R.x-AT.x)+3.*w,t);
  else if(RN==3){ float L=2.*(R.x+R.y), s=ring(p); d=min(apart(s,fract(T)*L),apart(s,fract(T+.5)*L)); } else return 0.; d/=w; return exp(-d*d); }
// the second line comes out from AT and goes the same way
float drawn(vec2 p){ float q,soft; if(EK==1&&abs(EC.x)>0.) { q=abs(p.y-AT.y)/max(AT.y,R.y-AT.y); soft=90./R.y; } else if(EK==1||RN==4&&EK==2) { q=abs(p.x-AT.x)/max(AT.x,R.x-AT.x); soft=130./R.x; } else { float L=R.x+R.y; q=apart(ring(p),ring(AT))/L; soft=140./L; }
  float a=smoothstep(.07,.40,T)*(1.+2.*soft)-soft, b=smoothstep(.56,.90,T)*(1.+2.*soft)-soft; return smoothstep(-soft,soft,a-q)*smoothstep(-soft,soft,q-b); }
vec4 over(vec4 a,vec4 b){ return a+b*(1.-a.a); }
void main(){ vec2 p=gl_FragCoord.xy, q=p; float far=kept(p);
  if(SW.x>0.){ float f=smoothstep(6.,64.,word(p))*smoothstep(4.,300.,seal(p)); q.y+=f*SW.x*(sin(2.*PI*(p.x/SW.y-T))+.45*sin(2.*PI*(p.x/(SW.y*.61)+T+.3))); }
  if(SW.z>0.&&p.x>SW.z) q.x=SW.z+(p.x-SW.z)/(1.+.30*sin(2.*PI*T));
  vec4 c=st(q); vec3 u=c.a>.004?c.rgb/c.a:BAR; float solid=smoothstep(.78,.93,c.a);
  // the shapes in the solid color
  if(TX>0){ float wb=(1.-smoothstep(.02,.075,distance(u,BAR)))*solid, wt=TWO.x<0.?0.:(1.-smoothstep(.03,.09,distance(u,TWO)))*smoothstep(.4,.6,c.a); float v=tex(p)*AMP*(MK.z>0.?smoothstep(-2.,1.,length(p-MK.xy)-MK.z):1.);
    vec3 tb=LT>.5?mix(BAR*.35,ACC,.35):clamp(mix(BAR*3.4+.10,vec3(1),.30),0.,1.), tt=LT>.5?TWO*.35:clamp(mix(TWO*1.8+.1,vec3(1),.35),0.,1.); u=mix(u,mix(BAR,tb,v),wb); u=mix(u,mix(TWO,tt,v*.9),wt*(1.-wb)); }
  float a=am(q), g=run(p);
  // the light on the thin line. A line that is white already is a little quieter where the light isn't
  if(LINE.x>=0.){ if(KIND>0) u=mix(u,BAR,a*.44*(1.-g)); else c.a*=1.-a*.44*(1.-g); u=mix(u,mix(LINE,vec3(1),.5),a*g); } else u=mix(u,mix(ACC,vec3(1),LT>.5?.5:.66),a*g);
  // the name takes on the color of the line as it goes by
  if(TINT>0.&&NB>0){ float d=1e5; vec4 B=KB[0]; for(int i=0;i<NB;i++){ if(gap(p,KB[i])<d){ d=gap(p,KB[i]); B=KB[i]; } } if(d<3.){ float along=NS.y>0.?(p.y-NS.x)/NS.y:(p.x-NS.x)/-NS.y, w=(along-mix(-.45,1.45,smoothstep(.16,.62,T)))/.17; vec3 z=INK-ON; float k=clamp(dot(u-ON,z)/dot(z,z),0.,1.); u+=(TC-INK)*k*exp(-w*w)*TINT; } }
  c=vec4(clamp(u,0.,1.)*c.a,c.a);
  vec3 LC=LINE.x>=0.?LINE:ACC; float e=0.;
  if(EK==1) { vec2 n=abs(EC.x)>0.?vec2(1.2,0.):vec2(0.,1.2); vec2 o=q-EC.xy; e=min(am(o+n),am(o-n)); } else if(EK==2) { vec2 H=R*.5, k=(H-EC.x)/(H-EC.x-EC.y); e=am(H+(p-H)*k); }
  else if(EK==3) { vec2 lo=BX.xy, hi=R-BX.zw, m=(lo+hi)*.5, s=(hi-lo)*.5; vec2 d=abs(p-m)-s+BR; e=edge(abs(length(max(d,0.))+min(max(d.x,d.y),0.)-BR)-1.1); }
  else if(EK==4) { for(int i=0;i<3;i++){ float f=fract(T*2.+float(i)/3.); e=max(e,am(p-vec2(f*330.,0.))*smoothstep(0.,.12,f)*(1.-f)*.75); } }
  else if(EK==5) { float s=mix(1.,EC.x,smoothstep(.06,.40,T)*(1.-smoothstep(.60,.94,T))); e=am(AT+(p-AT)*vec2(1./s,1.)); }
  if(e>0.){ if(EK<4) e*=drawn(p)*.85*smoothstep(12.,34.,far); c=over(c,vec4(LC,1.)*e); }
  // a second, fainter ridge far behind the first
  if(FX==1){ for(int i=0;i<2;i++){ float k=float(i), sg=i==0?1.:-1.; vec2 o=vec2(i==0?R.x-p.x:p.x*.82+170.,p.y+(i==0?30.:58.)); o.x+=sg*62.*sin(2.*PI*(T+k*.25)); vec4 z=st(clamp(o,vec2(1.),R-1.)); float l=(1.-smoothstep(.07,.3,distance(z.rgb/max(z.a,.01),ACC)))*z.a*step(o.y,975.); c=over(c,vec4(LC,1.)*l*(i==0?.42:.22)); } }
  // a small arc round the medallion, one turn in a loop
  if(MK.z>0.&&ARC>0.){ vec2 d=p-MK.xy; float th=atan(d.y,d.x), l=length(d), r=MK.z+ARC, w=0.; for(int i=0;i<2;i++){ float z=abs(mod(th-2.*PI*T-float(i)*PI+PI,2.*PI)-PI); w=max(w,1.-smoothstep(.42,.80,z)); } c=over(vec4(LC,1.)*w*edge(abs(l-r)-1.35),c); }
  // a medallion by itself: the light goes round its ring
  if(KIND==9){ vec2 d=p-R*.5; float th=atan(d.y,d.x), l=length(d)/(R.x*.5), z=abs(mod(th-2.*PI*T+PI,2.*PI)-PI), w=1.-smoothstep(.35,1.35,z); if(TINT>0.){ float on=edge((abs(l-.855)-.0105)*R.x*.5); c.rgb=mix(c.rgb,INK*c.a,on*w); } else c*=mix(1.,mix(.42,1.,w),smoothstep(.872,.884,l)); }
  // the color of the bar behind what is clear, so that its edge keeps its color in the film
  O=c.a<.004?vec4(BAR,0.):vec4(c.rgb/c.a,c.a); }`;

// The same picture as a film keeps it: how light each dot is, then the two colors at half the size, then how solid each dot is, one
// after the other, four in one dot of what is drawn. (BT.601, 16 to 235: a film that can be seen through is read that way by the app's
// browser, and by OBS's; as BT.709 a navy bar came out a shade off its still.) So nothing has to be turned over again on the way to ffmpeg.
const PACK = `#version 300 es
precision highp float; precision highp int; uniform sampler2D D; uniform ivec2 Z; out vec4 O;
vec4 at(int x,int y){ return texelFetch(D,ivec2(x,y),0); }
float luma(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
float bright(int x,int y){ return (16.+219.*luma(at(x,y).rgb))/255.; }
float tone(int i,bool red){ int w=Z.x/2, x=(i%w)*2, y=(i/w)*2; vec3 c=(at(x,y).rgb+at(x+1,y).rgb+at(x,y+1).rgb+at(x+1,y+1).rgb)*.25; return (128.+224.*(red?(c.r-luma(c))/1.402:(c.b-luma(c))/1.772))/255.; }
void main(){ int x=int(gl_FragCoord.x), y=int(gl_FragCoord.y), W=Z.x, H=Z.y;
  if(y<H){ O=vec4(bright(x*4,y),bright(x*4+1,y),bright(x*4+2,y),bright(x*4+3,y)); return; } y-=H;
  if(y<H/2){ int i=y*W+x*4, n=W*H/4; bool r=i>=n; if(r) i-=n; O=vec4(tone(i,r),tone(i+1,r),tone(i+2,r),tone(i+3,r)); return; } y-=H/2;
  O=vec4(at(x*4,y).a,at(x*4+1,y).a,at(x*4+2,y).a,at(x*4+3,y).a); }`;

// what the drawing needs to know of one still
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), OFF = [-1, -1, -1];
function uniforms(a, kind, ver, keep, w, h) {
  const { f, c } = a, m = MOVE[f.id], boxes = keep || [], mk = boxes.find((b) => b[2] === b[3]), nm = boxes.filter((b) => b !== mk), thin = !!c.line && !m.tex, u = {};
  Object.assign(u, { R: [w, h], BAR: rgb(thin ? '#05070b' : c.bar), ACC: rgb(c.line || c.acc), TWO: c.two ? rgb(c.two) : OFF, INK: rgb(c.ink), LINE: thin || (c.line && kind === 'frame') ? rgb(c.line) : OFF, LT: c.light ? 1 : 0, ON: [0, 0, 0], TC: [1, 1, 1], PAD: 0 });
  // words stand on a plate: what drifts in it is fainter still. A white line on a white plate isn't there to be lit
  if (kind !== 'frame') { const no = c.line === c.bar; Object.assign(u, { BAR: rgb(c.bar), ACC: rgb(no ? c.acc : c.line || c.acc), LINE: c.line && !no ? rgb(c.line) : OFF, TX: TEX[m.plate || m.tex || 'bands'], AMP: c.light ? .075 : .072, RN: no ? 0 : kind === 'name' ? RUN.x : RUN.round, EK: 0, KIND: 1, NB: 0, MK: [0, 0, 0], AT: [w / 2, h / 2], ARC: 0, TINT: 0, FX: 0, BR: 0, SW: [0, 0, 0, 0] }); return u; }
  if (thin) u.INK = f.id === 'underline' || f.id === 'brackets' ? [1, 1, 1] : rgb(c.line);
  // what the letters stand on, and the color they take on for a moment
  const lift = (v, k) => v.map((x) => x + (1 - x) * k); u.ON = f.id === 'split' ? rgb(c.two) : f.id === 'ribbon' ? rgb('#05070b') : u.BAR; u.TC = thin && f.id !== 'underline' && f.id !== 'brackets' ? [1, 1, 1] : c.light ? rgb(c.acc) : lift(rgb(c.line && c.line !== '#ffffff' ? c.line : c.acc), .12); if (f.id === 'rounded') u.PAD = 46;
  const all = nm.reduce((o, b) => [Math.min(o[0], b[0]), Math.min(o[1], b[1]), Math.max(o[2], b[0] + b[2]), Math.max(o[3], b[1] + b[3])], [1e5, 1e5, 0, 0]), up = nm.length && nm[0][3] > nm[0][2] * 2, g = { name: !!nm.length, mark: !!mk };
  const at = mk ? [mk[0] + mk[2] / 2, mk[1] + mk[3] / 2] : nm.length ? [(all[0] + all[2]) / 2, (all[1] + all[3]) / 2] : /^top|^open|^mast|^header|^ribbon|^tab|^notch|^corner-card/.test(f.id) ? [960, 20] : [960, 1050];
  // white letters over a picture have no other color to take on
  Object.assign(u, { TX: TEX[m.tex || 'none'], AMP: c.light ? /^(facets|panels)$/.test(m.tex) ? .085 : .12 : .125, RN: RUN[m.run || 'none'], KIND: 0, NB: nm.length, KB: nm, MK: mk ? [at[0], at[1], mk[2] / 2] : [0, 0, 0], AT: f.id === 'underline' ? [nm.length ? nm[0][0] : mk ? 180 : 56, 86] : at, ARC: mk ? 6 : 0, TINT: thin && c.line === '#ffffff' && f.id !== 'brackets' ? 0 : 1, FX: m.ridge ? 1 : 0, BR: m.by && m.by[1] > 0 ? -1 : 0, EK: 0, NS: up ? [all[1], all[3] - all[1]] : [all[0], -(all[2] - all[0])], SW: [m.sway ? m.sway[0] : 0, m.sway ? m.sway[1] : 1, 0, 0] });
  if (m.by) Object.assign(u, { EK: 1, EC: [m.by[0], m.by[1], 0, 0] }); if (m.in) Object.assign(u, { EK: 2, EC: [m.in[0], m.in[1], 0, 0] }); if (m.box) { const b = m.box(g); Object.assign(u, { EK: 3, BX: b.slice(0, 4), BR: b[4] }); }
  if (m.trail) u.EK = 4; if (m.grow) Object.assign(u, { EK: 5, EC: [m.grow, 0, 0, 0] }); if (m.slide) u.SW = [0, 1, (nm.length ? all[2] + 70 : 760) + 6, 0];
  return u;
}
// a flat medallion by itself: ink, and the figure's color on a solid one
const coin = (ink, on) => ({ R: [512, 512], BAR: rgb(on || ink), ACC: rgb(ink), TWO: OFF, INK: rgb(on || '#ffffff'), LINE: OFF, LT: 0, TX: 0, AMP: 0, RN: 0, EK: 0, KIND: 9, NB: 0, MK: [0, 0, 0], AT: [256, 256], ARC: 0, TINT: on ? 1 : 0, FX: 0, BR: 0, SW: [0, 0, 0, 0], ON: [0, 0, 0], TC: [1, 1, 1], PAD: 0 });
module.exports = { LOOP, FPS, MOVE, TEX, RUN, GLSL, PACK, uniforms, coin };
