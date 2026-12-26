// The whole picture is the face of a clock: a gold case, enamel cut with rays, the hours round the edge. A light goes round it once a minute.
'use strict';
const face = `
uniform highp sampler2D X0; uniform int MODE; const vec2 M=vec2(960.,540.);
float num(vec2 p){ return texture(X0,p/R).r; }
// height above the face, in dots: x the height, y what it is made of (1 gold, 0 enamel)
vec2 H2(vec2 p){ vec2 q=p-M; float o=-rbox(q,vec2(960.,540.),0.), i=rbox(q,vec2(960.-94.,540.-94.),26.); float h=0., m=0.;
  if(o<17.){ float k=o/17.; h=9.*sqrt(max(0.,1.-pow(2.*k-1.,2.)))+2.; m=1.; } else if(i<10.){ float k=i/10.; h=7.*sqrt(max(0.,1.-pow(2.*k-1.,2.)))+1.5; m=1.; }
  float n=num(p); if(m<.5){ float b=smoothstep(-.4,.9,n); if(b>0.){ h=3.2*sqrt(clamp(1.-pow(1.-min(n,5.)/5.,2.),0.,1.)); m=b; } } return vec2(h,m); }
float track(vec2 p){ vec2 q=p-M; float i=rbox(q,vec2(960.-94.,540.-94.),26.); float a=atan(q.x,q.y)/(2.*PI)+.5; float t=max(smoothstep(1.15,.35,abs(i-14.)),smoothstep(1.15,.35,abs(i-23.)));
  // sixty minutes, seen from the middle of the picture
  float k=floor(a*60.+.5), an=(k/60.-.5)*2.*PI; vec2 d=vec2(sin(an),cos(an)); float off=abs(q.x*d.y-q.y*d.x); float w=mod(k,5.)<.5?2.6:1.1; if(i>14.&&i<23.) t=max(t,smoothstep(w+.6,w-.4,off)); return t; }
void main(){ vec4 s=vec4(0); for(int j=0;j<3;j++) for(int k=0;k<3;k++){ vec2 p=PX+SUB(k,j,3), q=p-M; float in_=rbox(q,vec2(960.-94.,540.-94.),26.); if(in_<0.) continue;
  vec2 e=vec2(.55,0); vec2 z=H2(p); vec3 n=normalize(vec3(H2(p-e.xy).x-H2(p+e.xy).x,-(H2(p-e.yx).x-H2(p+e.yx).x),2.*e.x*1.25));
  float a=atan(q.y,q.x), r=length(q), ray=sin(a*300.), wav=sin(r*.9); vec3 ne=normalize(vec3(-sin(a)*ray*.13,-cos(a)*ray*.13,1.)), v=normalize(vec3(-.45,.75,.8)); float sp=pow(max(dot(reflect(-v,ne),vec3(0,0,1)),0.),18.), broad=pow(abs(cos(a*2.+.7)),2.);
  vec3 en=mix(C[0],C[1],.35+.65*broad)*(1.+.34*ray+.05*wav)+C[2]*sp*.55*broad; float o=-rbox(q,vec2(960.,540.),0.); en*=mix(.35,1.,smoothstep(17.,30.,o))*mix(.45,1.,smoothstep(9.,18.,in_)); float sh=smoothstep(.5,-6.,num(p+vec2(2.2,2.6))); en*=.38+.62*sh;
  float tr=track(p); vec3 c=mix(en,vec3(.92,.70,.34)*.55,tr*(1.-z.y)); c=mix(c,metal(n,GOLD),z.y); if(z.y>.9&&o>17.&&in_>10.) c+=vec3(.05,.035,.012);
  s+=vec4(MODE==0?aces(c*.95):vec3(n.xy*.5+.5,max(z.y,tr*.6)),1.); }
  if(s.a>0.) s.rgb/=s.a; O=vec4(MODE==0?gam(s.rgb):s.rgb,s.a/9.); }`;
const hours = (x) => { const W = 1920, H = 1080, BAND = 47, cx = W / 2, cy = H / 2, hw = cx - BAND, hh = cy - BAND, NUM = ['2027', 'I', 'II', 'III', 'IIII', 'V', '', 'VII', 'VIII', 'IX', 'X', 'XI'], TURN = [0, 0, .7854, 1.5708, 2.3562, Math.PI, Math.PI, Math.PI, -2.3562, -1.5708, -.7854, 0];
  NUM.forEach((n, i) => { if (!n) return; const a = i / 12 * 2 * Math.PI, s0 = Math.sin(a), c0 = -Math.cos(a), k0 = Math.min(hw / Math.max(1e-6, Math.abs(s0)), hh / Math.max(1e-6, Math.abs(c0))); x.save(); let k = 1; if (i === 2 || i === 4 || i === 8 || i === 10) { const s = i < 6 ? 1 : -1, t = i === 2 || i === 10 ? -1 : 1; x.translate(cx + s * (cx - 58), cy + t * (cy - 58)); k = .86; } else x.translate(cx + s0 * k0, cy + c0 * k0); x.rotate(TURN[i]); x.font = (i ? '700 54px' : '700 60px') + ' "Bodoni 72"'; x.scale((i ? 1.02 : 1.10) * k, k); x.fillText(n, 0, i ? 3 : 4); x.restore(); });
  x.font = '600 34px "Optima"'; x.letterSpacing = '9px'; x.fillText('HAPPY NEW YEAR', cx + 4, H - BAND + 3); };
let S = null; const layer = (MODE) => ({ sdf }) => ({ frag: face, i: { MODE }, tex: [S = S || sdf(1920, 1080, hours)], tiles: 6 });
module.exports = { id: 'clock', name: 'Midnight Clock', level: 'Elegant', about: 'The picture is the face of a clock: gold hours all the way round, 2027 where the twelve should be. A light goes round it once a minute.', still: 4, loop: 60,
  colors: [
    { id: 'navy', name: 'Navy', c: ['#070b1c', '#14225a', '#5f86d8', '#dcb46a', '#0a1026', '#101a3c'], g: [[.0025, .0045, .014], [.009, .019, .062], [.10, .17, .42]], ink: '#fdf8ec', soft: '#cfd6ea', accent: '#e9c27a' },
    { id: 'onyx', name: 'Onyx', c: ['#0b0b0d', '#2a2a2f', '#9c9ca8', '#dcb46a', '#0c0c0f', '#1b1b20'], g: [[.0035, .0035, .0040], [.018, .018, .021], [.26, .26, .30]], ink: '#fdf8ec', soft: '#d8d2c4', accent: '#e9c27a' },
    { id: 'emerald', name: 'Emerald', c: ['#04140f', '#0d4a36', '#4fc096', '#dcb46a', '#061a14', '#0b3024'], g: [[.0012, .0080, .0055], [.0045, .046, .028], [.09, .40, .27]], ink: '#fbfaec', soft: '#c6dccf', accent: '#ecc67c' }],
  bake: { base: layer(0), relief: layer(1) },
  kit: { font: 'serif', foot: 112, pad: [86, 46], song: [70, 36], pic: [42, 42] },
  frame: (N) => ({ lines: true, pics: ['base', 'relief'],
    step(t, line, u) { const a = ((t / 60) % 1) * N.TAU, hw = 960 - 113, hh = 540 - 113, at = (z) => { const s = Math.sin(z), c = -Math.cos(z), k = Math.min(hw / Math.max(1e-6, Math.abs(s)), hh / Math.max(1e-6, Math.abs(c))); return [960 + s * k, 540 + c * k]; };
      const p = at(a); for (let i = 0; i < 46; i++) { const q = at(a - i * .0045), r = at(a - (i + 1) * .0045), b = (1 - i / 46) ** 2.2 * 2.2; line(q[0], q[1], r[0], r[1], 2.6 * (1 - i / 60), b, b * .72, b * .34); } line(p[0], p[1], p[0], p[1], 5.5, 14, 11, 7); u.set([p[0], p[1], a, 0]); },
    frag: `
vec4 scene(vec2 p){ vec2 q=p/R, c0=p-R*.5; vec4 b=texture(X0,q), m=texture(X1,q); vec3 e=light(q); float in_=rbox(c0,vec2(960.-94.,540.-94.),26.); vec4 c=vec4(0.,0.,0.,in_<0.?.62*exp(min(in_,0.)/26.):0.);
  if(b.a>.003){ vec3 col=lin(b.rgb/b.a); vec2 lean=.13*vec2(sin(T*TAU/30.),cos(T*TAU/20.)); float g=smoothstep(.62,1.,m.b/max(m.a,.01)); vec3 n=up(m.rg/max(m.a,.01),lean); if(g>0.) col=mix(col,metal(n,GOLD),g);
    vec2 d=U[0].xy-p; float r=length(d), near=exp(-r*r/16000.); vec3 l=normalize(vec3(d.x,-d.y,70.)); float s=pow(max(dot(reflect(vec3(0,0,-1),n),l),0.),7.); col+=vec3(1.,.74,.38)*near*(.05+col*2.2+g*s*2.2);
    float a=atan(c0.x,-c0.y), back=mod(U[0].z-a,TAU), tr=smoothstep(.30,.75,m.b)*(1.-g)*smoothstep(.02,.03,in_); col+=vec3(1.,.70,.30)*tr*exp(-back*2.2)*.9;
    c=over(vec4(gam(aces(col*.95))*b.a,b.a),c); }
  return over(glow(e),c); }` }),
  plate: `
vec4 art(vec2 p){ vec4 a=vec4(0); shadow(a,p,16.,.62); float s=outer(p,16.); if(s>1.) return a; float o=-s, B=KIND==3?32.:KIND==2?22.:27.; vec2 e=vec2(.8,0), N=normalize(vec2(outer(p+e.xy,16.)-outer(p-e.xy,16.),outer(p+e.yx,16.)-outer(p-e.yx,16.))+1e-5), q=p-R*.5;
  float an=atan(q.y,q.x), ray=sin(an*300.), broad=pow(abs(cos(an*2.+.7)),2.); vec3 en=mix(C[4],C[5],.25+.75*broad*smoothstep(0.,R.y,abs(q.y)+R.y*.35))*(1.+(o<B?.20:.045)*ray); en+=C[2]*(o<B?.10:.03)*broad; if(o<B) en*=.62; else en*=mix(.62,1.,smoothstep(B+4.,B+26.,o)); put(a,en,1.);
  // sixty minutes round the edge
  int k; float len; vec2 sd=side(p,k,len); float st=len/floor(len/21.+.5), u=mod(sd.x+(mod(floor(len/21.+.5),2.)>.5?0.:st*.5),st)-st*.5, id=floor((sd.x+(mod(floor(len/21.+.5),2.)>.5?0.:st*.5))/st); bool five=mod(abs(id),5.)<.5; float md=10.+(B-10.)*.5, lw=five?1.5:.7; if(o>10.&&o<B&&abs(sd.x)<len*.5-B-2.) put(a,C[3],cov(min(lw-abs(u),(B-10.)*.5-3.5-abs(o-md))));
  put(a,gam(aces(bar(o/4.5-1.,-N,AU,.10)*1.15)),cov(4.5-abs(o-4.5))); put(a,gam(aces(bar((o-B)/3.-0.,-N,AU,-.10)*1.1)),cov(3.-abs(o-B)));
  dim(a,.32*exp(-max(o-B-3.,0.)/5.)*step(B+3.,o)); a*=cov(-s); return a; }` };
