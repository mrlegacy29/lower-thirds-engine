// Fireworks over snow mountains, with a small valley of lights between them. The bursts light up the snow.
'use strict';
const land = `
uniform int MODE; uniform int OCT; const float TOP=3.6; const mat2 M2=mat2(.8,-.6,.6,.8);
float cone(vec2 p,vec2 c,float w){ vec2 d=p-c; float r=length(d)/w, a=atan(d.y,d.x), k=abs(fract(a*.7957+.13*c.x+.35*sin(r*5.+c.y))-.5)*2.; return pow(max(0.,1.-r*(.80+.62*k*smoothstep(0.,.25,r))),1.25); }
float env(vec2 p){ return .07+.80*(3.9*cone(p,vec2(-6.05,12.4),5.3)+1.5*cone(p,vec2(-9.6,11.2),4.)+1.7*cone(p,vec2(-3.3,15.4),4.)+3.55*cone(p,vec2(6.35,12.8),5.1)+2.0*cone(p,vec2(9.9,11.4),4.)+1.9*cone(p,vec2(3.7,15.4),3.9)+.85*cone(p,vec2(-.9,19.5),4.6)+.70*cone(p,vec2(1.3,18.5),3.8)+.40*cone(p,vec2(-5.2,7.4),2.5)+.38*cone(p,vec2(5.3,7.6),2.5)); }
float land(vec2 q,int n){ float e=env(q); vec2 p=q*.50+vec2(5.7,2.3); float a=0.,b=1.; vec2 d=vec2(0); for(int i=0;i<n;i++){ vec3 z=nd(p,3); d+=z.yz; a+=b*z.x/(1.+dot(d,d)); b*=.47; p=M2*p*2.; } return e*.56+.50*a*pow(e,.75)+.04*(a-.6); }
vec3 nrm(vec2 p,float e,int n){ return normalize(vec3(land(p-vec2(e,0),n)-land(p+vec2(e,0),n),2.*e,land(p-vec2(0,e),n)-land(p+vec2(0,e),n))); }
float walk(vec3 ro,vec3 rd,float t,float far,int n){ for(int i=0;i<900;i++){ vec3 p=ro+rd*t; float h=p.y-land(p.xz,n); if(h<.0005*t||t>far) break; t+=.20*h+.0004*t; if(p.y>TOP&&rd.y>0.) return far+1.; } return t; }
float shade(vec3 p,vec3 l,float far){ float r=1.,t=.015; for(int i=0;i<110;i++){ vec3 q=p+l*t; float h=q.y-land(q.xz,7); r=min(r,22.*h/t); t+=clamp(h*.55,.006,.35); if(r<.002||q.y>TOP||t>far) break; } return clamp(r,0.,1.); }
const vec3 L=normalize(vec3(-.80,.42,-.36)), F1=vec3(-4.2,4.6,8.6), F2=vec3(4.4,4.6,8.8);
float lit(vec3 p,vec3 n,vec3 nb,vec3 f){ vec3 l=f-p; float d=length(l); l/=d; float k=max(dot(n,l),0.); return k<.002?0.:k*shade(p+nb*.004,l,d)*22./(4.+d*d); }
vec4 one(vec2 px){ vec2 v=(px-.5*R)/R.y; vec3 ro=vec3(0,.42,-1.2), f=normalize(vec3(0.,.300,1.)), r=normalize(cross(vec3(0,1,0),f)), u=cross(f,r), rd=normalize(v.x*r+v.y*u+1.62*f);
  float t=walk(ro,rd,.6,34.,9); if(t>34.) return vec4(0); vec3 p=ro+rd*t, n=nrm(p.xz,.0009*t+.0005,OCT), nb=nrm(p.xz,.05,6); float hh=p.y;
  vec3 rock=mix(vec3(.040,.042,.055),vec3(.105,.105,.120),fbm(p.xz*7.+p.y*9.,5,20)); rock*=.6+.6*vn(vec2(p.y*40.+4.*vn(p.xz*5.,9),p.x*2.),12);
  float sn=smoothstep(.34,.86,hh+.55*(fbm(p.xz*3.2,5,25)-.5))*smoothstep(.40,.62,n.y+.14*(vn(p.xz*24.,14)-.5)); vec3 wood=mix(vec3(.006,.010,.014),vec3(.030,.040,.050),vn(p.xz*70.,31)*vn(p.xz*23.,32)*2.), alb=mix(mix(wood,rock,smoothstep(.30,.75,hh)),vec3(.78,.83,.95),sn);
  float fog=1.-exp(-pow(t*.036,2.4));
  if(MODE==1){ float a=lit(p,n,nb,F1), b=lit(p,n,nb,F2), w=dot(alb,vec3(.33)); return vec4(vec3(a*w,b*w,0.)*(1.-.45*fog),1.); }
  float d=max(dot(n,L),0.), s=d>.001?shade(p+nb*.004,L,40.):0.; vec3 l=vec3(.50,.64,1.05)*.120*d*s+vec3(.036,.052,.110)*(.40+.60*n.y)*(.5+.5*nb.y)*.17; vec3 c=mix(alb*l,vec3(.0035,.0065,.018),fog*.75);
  // the town in the valley: windows, and the streets' own light on the snow round it
  vec2 g=p.xz*vec2(26.,17.); ivec2 ci=ivec2(floor(g)); vec3 h=h3(ci,77); float val=smoothstep(.40,.24,hh)*smoothstep(2.6,.4,abs(p.x+.12*p.z-1.))*smoothstep(3.,4.4,p.z)*smoothstep(11.5,8.,p.z); vec2 df=(fract(g)-.2-.6*h.xy)*vec2(1.,1.25); if(h.z>.45) c+=mix(vec3(1.,.55,.18),vec3(1.,.80,.50),h.x)*val*exp(-dot(df,df)*46.)*1.5; c+=vec3(1.,.52,.18)*val*.018;
  return vec4(c,1.); }
void main(){ vec4 s=vec4(0); vec2 px=vec2(PX.x,R.y-PX.y); if(px.y>470.){ O=vec4(0); return; } for(int j=0;j<2;j++) for(int i=0;i<2;i++){ vec4 c=one(px+SUB(i,j,2)); s+=vec4(MODE==1?clamp(c.rgb*.62,0.,1.):aces(c.rgb*1.05),1.)*c.a; } if(s.a>0.) s.rgb/=s.a; O=vec4(MODE==1?sqrt(s.rgb):gam(s.rgb),s.a/4.); }`;
const G = [1.0, .66, .26], S = [.92, .95, 1.0], B = [.30, .52, 1.0], VI = [.68, .34, 1.0], P = [1.0, .34, .52], C = [.30, .92, .95], W = [1.0, .84, .56];
// the show: [when, x, y, kind, color, size, the color it turns to]
const SHOW = [[.4, 300, 262, 'willow', G, 1.12], [2.6, 1590, 235, 'mum', B, 1.0, S], [5.0, 1360, 150, 'strobe', S, .62], [6.4, 1660, 280, 'willow', G, 1.15], [8.8, 240, 215, 'peony', P, .92, G], [10.4, 500, 150, 'ring', S, .72], [11.8, 1530, 200, 'palm', G, 1.0], [13.8, 330, 265, 'mum', VI, 1.02, S], [15.6, 1690, 205, 'peony', C, .88, S], [17.2, 1420, 262, 'willow', G, 1.0], [19.0, 250, 255, 'palm', G, 1.12], [21.2, 540, 165, 'strobe', S, .66], [22.4, 1600, 250, 'mum', P, 1.06, G], [24.6, 340, 225, 'willow', G, 1.02], [26.6, 1640, 185, 'peony', B, .90, G], [28.2, 1450, 165, 'ring', G, .66]];
const gold = (s) => { const c = [s[0], s[1], s[2], s[3], s[4] === S ? S : s[4] === P || s[4] === VI ? W : G, s[5]]; if (s[6]) c.push(s[6] === G ? S : G); return c; };
// a word, as the points a sparkler would have to touch
const dots = (canvas, text, font, x0, y0, step, seed) => { const c = canvas(1920, 260), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = font; x.fillText(text, x0, y0); const d = x.getImageData(0, 0, 1920, 260).data, o = []; let n = seed; const r = () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; for (let j = 0; j < 260; j += step) for (let i = 0; i < 1920; i += step) { const a = i + (r() - .5) * step * .9, b = j + (r() - .5) * step * .9, k = (Math.round(b) * 1920 + Math.round(a)) * 4 + 3; if (d[k] > 128) o.push([a, b, r()]); } return o; };
const words = ({ canvas, k }) => { const c = canvas(1920 * k, 200 * k), g = c.getContext('2d'); g.scale(k, k); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 29px "Optima"'; g.letterSpacing = '13px'; g.fillText('HAPPY NEW YEAR', 966, 150); g.font = '700 132px "Bodoni 72"'; g.letterSpacing = '4px'; g.globalAlpha = .42; g.fillText('2027', 962, 78); return c; };
module.exports = { id: 'fireworks', name: 'Mountain Fireworks', level: 'Festive', about: 'Real-looking fireworks over snow mountains and a small town. Every burst lights up the snow, and the year is written in sparks.', still: 9.6, loop: 30, land,
  colors: [
    { id: 'color', name: 'All colors', v: 0, c: ['#070d24', '#111c44', '#cfd8ec', '#ffb85a', '#6aa0ff', '#ff6f92'], g: [], ink: '#fdfaf2', soft: '#cdd6ee', accent: '#ffd27d' },
    { id: 'gold', name: 'Gold', v: 1, c: ['#090b16', '#171a2c', '#e6c07a', '#ffb85a', '#ffd890', '#fff0cf'], g: [], ink: '#fdf8ec', soft: '#dcd2bd', accent: '#f4c878' }],
  bake: { base: () => ({ frag: land, i: { OCT: 12, MODE: 0 }, tiles: 14 }), light: () => ({ frag: land, i: { OCT: 11, MODE: 1 }, tiles: 14 }), words },
  kit: { font: 'serif', foot: 64, pad: [180, 36], song: [140, 28], pic: [20, 20] },
  frame: (N, col) => { const F = N.fire, show = col.v ? SHOW.map(gold) : SHOW, cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, YR = dots(cv, '2027', '700 132px "Bodoni 72"', 960, 78, 3.7, 77);
    return { lines: true, pics: ['base', 'light', 'words'],
      step(t, line, u) { const s = F.show(line, show, t, 30, { from: 900, gain: 1 }); u.set([...s.L, 0, ...s.R, 0]);
        // the year: every spark of it flickers by itself, and some of them fall away
        for (const [x, y, z] of YR) { const w = 1 + Math.floor(z * 5), f = .5 + .5 * Math.sin(N.TAU * (t / 30 * (20 + Math.floor(z * 70)) + z * 9)), b = .34 + 1.25 * f * f * f; line(x, y, x, y, .95, b, b * .74, b * .36); const L = 30 / (12 + w), a = ((t / L + z * 7.3) % 1) * L; if (z > .72 && a < .8) { const g = (1 - a / .8) ** 2 * .7, X = x + (z * 57 % 1 - .5) * 46 * a, Y = y + 74 * a * a + 6 * a; line(X, Y, X - (z * 57 % 1 - .5) * 2, Y - 5 * a - 1, .8, g, g * .62, g * .24); } } },
      frag: `
vec4 scene(vec2 p){ vec2 q=p/R; vec4 m=texture(X0,q); vec3 li=m.a>.01?texture(X1,q).rgb:vec3(0), e=light(q);
  // the night: thick at the top, thin at the sides, and lying behind the ridge
  float ridge=0.; for(int i=0;i<16;i++){ float k=float(i)+.5, a=k*2.39996; ridge+=tl(X0,q+vec2(cos(a),sin(a))*sqrt(k/16.)*78./R,4.).a; } ridge/=16.; float top=smoothstep(300.,0.,p.y), side=smoothstep(230.,0.,min(p.x,R.x-p.x)), a=1.-(1.-.97*pow(top,1.05))*(1.-.80*side*side)*(1.-.86*smoothstep(.0,.80,ridge));
  vec3 sky=mix(${col.v ? 'vec3(.0035,.0045,.012),vec3(.010,.013,.036)' : 'vec3(.0035,.007,.028),vec3(.009,.020,.075)'},smoothstep(0.,300.,p.y)), st=vec3(0); for(int k=0;k<2;k++){ float z=k==0?26.:43.; vec2 g=p/z; ivec2 c=ivec2(floor(g)); vec3 h=h3(c,k+3); vec2 d=(g-vec2(c)-.2-.6*h.xy)*z; float b=pow(h.z,14.)*(.65+.35*sin(T*TAU/30.*floor(6.+20.*h.x)+h.y*40.)); st+=mix(vec3(1.,.86,.66),vec3(.74,.86,1.),h.x)*b*exp(-dot(d,d)/(k==0?1.6:.9))*2.6; }
  sky+=st*smoothstep(.2,.7,a); sky+=(U[0].rgb+U[1].rgb)*.006; vec4 c=img(gam(sky),a); c=over(glow(e*1.15),c); float w=p.y<178.?texture(X2,vec2(q.x,p.y/200.)).a:0.; if(w>.003) c=over(img(mix(vec3(1.,.90,.70),vec3(1.,.74,.36),step(p.y,128.)),w),c);
  if(m.a>.003){ vec3 b=lin(m.rgb/m.a); vec2 l=pow(li.rg/max(m.a,.05),vec2(2.)); vec3 lit=b+l.x*U[0].rgb*.50+l.y*U[1].rgb*.50; lit*=mix(1.,.55,smoothstep(1000.,1080.,p.y)); c=over(vec4(gam(1.-exp(-lit*1.35))*m.a,m.a),c); }
  return c; }` }; },
  plate: `
float seg(vec2 p,vec2 a,vec2 b){ vec2 d=b-a, q=p-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
// a burst, caught in one moment: every ray slows down and sinks
vec3 burst(vec2 d,float r,int s,vec3 c,vec3 c2,int n){ vec3 l=vec3(0); if(length(d)>r*1.25) return l; for(int i=0;i<n;i++){ vec3 h=h3(ivec2(i,s),61); float z=1.-2.*(float(i)+.5)/float(n), an=float(i)*2.39996+h.x*.4, m=sqrt(1.-z*z)*(.82+.18*h.y); vec2 v=vec2(cos(an),sin(an))*m*r, a0=v*.34, p1=v*.72+vec2(0,r*.03), p2=v+vec2(0,r*.10); float e1=seg(d,a0,p1), e2=seg(d,p1,p2), w=r*.0075+.35; l+=c*.45*exp(-e1*e1/(w*w))*(.5+.5*h.z)+mix(c,c2,.6)*exp(-e2*e2/(w*w*1.4)); vec2 t=d-p2; l+=(c2+.35)*1.5*exp(-dot(t,t)/(w*w*3.4)); l+=c*.012*exp(-dot(t,t)/(r*r*.02)); } l+=c*.55*exp(-dot(d,d)/(r*r*.05)); return l; }
float ridgeL(float x,int s){ return .5*vn(vec2(x*.012,3.),s)+.28*vn(vec2(x*.031,7.),s+1)+.14*vn(vec2(x*.08,1.),s+2)+.07*vn(vec2(x*.2,1.),s+3); }
vec4 art(vec2 p){ vec4 a=vec4(0); shadow(a,p,10.,.62); float s=outer(p,10.), o=-s; if(s>1.) return a; vec2 Z=R-2.*MG(), q=p-MG(); float x=min(q.x,Z.x-q.x), H=Z.y, ends=KIND==3?0.:1.; vec3 bg=mix(C[0],C[1],pow(q.y/Z.y,1.3)); vec2 g=p/24.; ivec2 ci=ivec2(floor(g)); vec3 h=h3(ci,3); vec2 d=(g-vec2(ci)-.2-.6*h.xy)*24.; bg+=.8*pow(h.z,11.)*exp(-dot(d,d)/1.)*(KIND==3?.8:mix(1.,.2,smoothstep(120.,280.,x))); put(a,bg,1.);
  if(KIND!=3){ vec3 l=burst(q-vec2(H*.56,H*.40),H*.40,1,lin(C[3]),lin(C[5]),86)+burst(q-vec2(H*.17,H*.62),H*.20,2,lin(C[4]),vec3(.9),52)+burst(q-vec2(Z.x-H*.54,H*.42),H*.41,3,V==1.?lin(C[3]):lin(C[4]),V==1.?lin(C[5]):vec3(.85,.92,1.),86)+burst(q-vec2(Z.x-H*.16,H*.60),H*.19,4,lin(C[3]),lin(C[5]),52); lit(a,gam(1.-exp(-l*1.1)));
    for(int k=0;k<2;k++){ float z=float(k), rr=(.30-.09*z+.0)*H*(.35+1.15*ridgeL(q.x+z*400.,130+k*9))*smoothstep(.0,1.,1.-smoothstep(H*.2,H*1.75,x)); float y=Z.y-rr-q.y; if(y<0.){ float sn=smoothstep(.40,.75,vn(vec2(q.x*.10+q.y*.13,q.y*.05),160+k)+.4*smoothstep(-22.,0.,y)); vec3 c=mix(vec3(.020,.028,.060),vec3(.34,.42,.62),sn*(1.-.45*z)*smoothstep(-H*.30,0.,y)); put(a,mix(c,c*.35,z*.6),cov(-y)); } } }
  put(a,gam(aces(bar(o/2.4-1.,vec2(0.,-1.),V==1.?AU:vec3(.72,.78,.90),.15)*1.15)),cov(2.4-abs(o-2.4))); a*=cov(-s); return a; }` };
