// A theatre sign: enamel, gold trim, round lamps that run all the way round, and the year in lamps over the door.
'use strict';
const D = { 2: [[0, 1], [.35, .15], [1, 0], [1.65, .15], [2, 1], [1.7, 1.75], [1.1, 2.5], [.5, 3.25], [0, 4], [.67, 4], [1.33, 4], [2, 4]], 0: [[1, 0], [1.72, .42], [2, 1.2], [2, 2], [2, 2.8], [1.72, 3.58], [1, 4], [.28, 3.58], [0, 2.8], [0, 2], [0, 1.2], [.28, .42]], 7: [[0, 0], [.67, 0], [1.33, 0], [2, 0], [1.72, .82], [1.42, 1.6], [1.14, 2.4], [.90, 3.2], [.70, 4]] }, P = [];
'2027'.split('').forEach((c, i) => D[c].forEach(([a, b]) => P.push([960 + (i - 1.5) * 62 - 19 + a * 19, 68 + b * 14.6])));
const sign = `
uniform highp sampler2D X0; uniform int MODE; const int NP=${P.length}; const vec2 PT[NP]=vec2[NP](${P.map((p) => 'vec2(' + p[0].toFixed(2) + ',' + p[1].toFixed(2) + ')').join(',')});
const float IN=68.;
float plaque(vec2 p){ return min(rbox(p-vec2(960.,66.),vec2(214.,88.),34.),rbox(p-vec2(960.,36.),vec2(268.,46.),20.)); }
float hole(vec2 p){ return max(rbox(p-vec2(960.,540.),vec2(960.-IN,540.-IN),30.),-plaque(p)); }
// the lamps stand on a line round the picture
const vec2 HB=vec2(960.-35.,540.-35.); const float RR=34.;
float per(){ return 4.*(HB.x+HB.y)-8.*RR+2.*PI*RR; }
vec2 onpath(float s){ s=mod(s,per()); vec2 b=HB-RR; float q=.5*PI*RR; if(s<2.*b.x) return vec2(-b.x+s,-HB.y); s-=2.*b.x; if(s<q){ float a=s/RR; return vec2(b.x+sin(a)*RR,-b.y-cos(a)*RR); } s-=q; if(s<2.*b.y) return vec2(HB.x,-b.y+s); s-=2.*b.y; if(s<q){ float a=s/RR; return vec2(b.x+cos(a)*RR,b.y+sin(a)*RR); } s-=q; if(s<2.*b.x) return vec2(b.x-s,HB.y); s-=2.*b.x; if(s<q){ float a=s/RR; return vec2(-b.x-sin(a)*RR,b.y+cos(a)*RR); } s-=q; if(s<2.*b.y) return vec2(-HB.x,b.y-s); s-=2.*b.y; float a=s/RR; return vec2(-b.x-cos(a)*RR,-b.y-sin(a)*RR); }
const int NB=129;
float tr(float d,float a,float b){ return d>a&&d<b?6.*sqrt(max(0.,1.-pow(2.*(d-a)/(b-a)-1.,2.))):0.; }
float ht(vec2 P){ return max(tr(hole(P),0.,9.),max(tr(min(min(P.x,P.y),min(R.x-P.x,R.y-P.y)),0.,8.),plaque(P)<12.?tr(abs(plaque(P)),-3.5,3.5):0.)); }
void main(){ vec4 s=vec4(0); for(int jj=0;jj<2;jj++) for(int kk=0;kk<2;kk++){ vec2 p=PX+SUB(kk,jj,2); float o=hole(p); if(o<0.) continue; float pl=plaque(p), ou=min(min(p.x,p.y),min(R.x-p.x,R.y-p.y)); if(pl<0.) ou=min(p.y,1e3); float e=min(o,ou); vec2 E1=vec2(.6,0);
   float hgt=ht(p); vec3 n=normalize(vec3(ht(p-E1.xy)-ht(p+E1.xy),-(ht(p-E1.yx)-ht(p+E1.yx)),1.5)); float g=hgt>0.?1.:0.; if(g<.5) n=vec3(0,0,1);
   vec3 tint=g>.5?GOLD:(pl<0.?C[1]:C[0]*(.9+.2*vn(p*.06,9))); vec3 un=g>.5?metal(n,GOLD)*.42:tint*(.16+.55*pow(max(0.,1.-abs(e-34.)/60.),2.))+vec3(.03)*pow(vn(vec2(p.x*.01+p.y*.02,2.),5),3.); vec3 li=vec3(0);
   for(int i=0;i<NB;i++){ vec2 c=vec2(960.,540.)+onpath((float(i)+.5)*per()/float(NB)); if(plaque(c)<13.) continue; vec2 d=p-c; float r2=dot(d,d); if(r2>150.*150.) continue; int ph=i%3; float l=sqrt(r2); vec3 L=normalize(vec3(-d.x,d.y,13.)); float v=(g>.5?pow(max(dot(reflect(vec3(0,0,-1),n),L),0.),5.)*2.6+.35*max(dot(n,L),0.):max(L.z*.2+.10,0.)*2.8)*170./(170.+r2); if(l<11.5){ float z=sqrt(1.-pow(l/11.5,2.)); v=5.5+26.*pow(z,3.); tint=vec3(1.,.83,.52); un=vec3(.16,.13,.09)*(.4+z)+vec3(.8)*pow(max(0.,1.-length(d/11.5+vec2(.35,.4))*2.2),2.); g=1.; } else if(l<14.5) un*=.35; li[ph]+=v; }
   if(pl<4.) for(int i=0;i<NP;i++){ vec2 d=p-PT[i]; float r2=dot(d,d); if(r2>90.*90.) continue; float l=sqrt(r2), v=.9*60./(60.+r2); if(l<7.6){ float z=sqrt(1.-pow(l/7.6,2.)); v=4.5+20.*pow(z,3.); tint=vec3(1.,.83,.52); un=vec3(.16,.13,.09); } li+=v*.3333; }
   float t=texture(X0,p/R).r; if(pl<0.&&t>-1.){ float k=smoothstep(-.7,.7,t); tint=mix(tint,vec3(1.,.78,.44),k); li+=k*1.7; un=mix(un,vec3(.5,.36,.18)*.4,k); }
   s+=vec4(MODE==0?un:MODE==1?sqrt(tint):pow(clamp(li/32.,0.,1.),vec3(.45)),1.); }
  if(s.a>0.) s.rgb/=s.a; O=vec4(MODE==0?gam(aces(s.rgb)):s.rgb,s.a/4.); }`;
const words = (x) => { x.font = '700 37px "Futura"'; x.letterSpacing = '9px'; x.fillText('HAPPY NEW YEAR', 964, 36); };
let S = null; const layer = (MODE) => ({ sdf }) => ({ frag: sign, i: { MODE }, tex: [S = S || sdf(1920, 1080, words)], tiles: 10 });
module.exports = { id: 'marquee', name: 'Marquee', level: 'Festive', about: 'A theatre sign with lamps all the way round. They run round the picture, and the year is spelled in lamps at the top.', still: 1, loop: 30,
  colors: [
    { id: 'ruby', name: 'Ruby', c: ['#7c1020', '#4c0812', '#14131a', '#1d1b25', '#dcb46a', '#ffdf9a'], g: [[.36, .012, .030], [.020, .022, .040]], ink: '#fff8ea', soft: '#eacfb4', accent: '#ffd384' },
    { id: 'midnight', name: 'Midnight', c: ['#12235c', '#0a143a', '#0c1020', '#141a30', '#dcb46a', '#ffdf9a'], g: [[.012, .034, .170], [.012, .014, .030]], ink: '#fff8ea', soft: '#cdd5ea', accent: '#ffd384' },
    { id: 'black', name: 'Black', c: ['#26262b', '#131316', '#0d0d10', '#17171b', '#dcb46a', '#ffdf9a'], g: [[.022, .022, .026], [.050, .006, .010]], ink: '#fff8ea', soft: '#d8d0c2', accent: '#ffd384' }],
  bake: { base: layer(0), tint: layer(1), light: layer(2) },
  kit: { font: 'sans', foot: 88, pad: [88, 52], song: [72, 42], pic: [46, 46], bold: true },
  frame: () => ({ pics: ['base', 'tint', 'light'],
    step(t, line, u) { const f = [0, 0, 0], q = t * 1.6; for (let i = 0; i < 3; i++) { const p = ((q - i / 3) % 1 + 1) % 1; f[i] = .34 + .66 * Math.pow(Math.max(0, Math.cos((p - .5) * Math.PI)), 3) * 1.15; } u.set([...f, 0]); },
    frag: `
vec4 scene(vec2 p){ vec2 q=p/R; vec4 b=texture(X0,q), t=texture(X1,q), l=texture(X2,q); float a=b.a; vec4 c=vec4(0,0,0,.62*smoothstep(.0,.9,tl(X0,(p-vec2(0.,8.))/R,4.4).a)); vec4 s=tl(X2,q,3.2), w=tl(X2,q,5.); vec3 L=U[0].rgb, amber=vec3(1.,.62,.26); float gl=dot(pow(s.rgb,vec3(2.2)),L)*2.4+dot(pow(w.rgb,vec3(2.2)),L)*3.2; c=over(glow(amber*gl*.9),c);
  if(a>.003){ vec3 un=lin(b.rgb/a), ti=t.rgb/max(t.a,.01); ti*=ti; vec3 li=pow(l.rgb/max(l.a,.01),vec3(2.222))*32.; float I=dot(li,L); vec3 col=un*.8+ti*vec3(1.,.80,.52)*I+amber*gl*.35*ti; c=over(vec4(gam(1.-exp(-col*1.05))*a,a),c); }
  return c; }` }),
  plate: `
vec4 art(vec2 p){ vec4 a=vec4(0); shadow(a,p,18.,.62); float s=outer(p,18.); float B=KIND==3?38.:KIND==2?32.:36.; vec2 h=R*.5-MG()-B*.5, q=p-R*.5; float r=KIND==2?5.4:6.6, rr=max(18.-B*.5,4.);
  // the nearest lamp on a line in the middle of the border
  float P=4.*(h.x+h.y), n=floor(P/(KIND==2?25.:29.)/4.+.5)*4., best=1e3; vec2 bd=vec2(0); float u; vec2 aq=abs(q); if(aq.x/h.x>aq.y/h.y||(aq.x>h.x-20.&&aq.y<h.y-20.)) u=0.; else u=0.;
  float gl=0.; int k; float len; vec2 sd=side(p,k,len); for(int j=0;j<4;j++){ float L=(j==0||j==2)?2.*h.x:2.*h.y, c=floor(L/(KIND==2?25.:29.)+.5), st=L/c; float x=j==0?q.x:j==1?q.y:j==2?q.x:q.y; float i=clamp(floor((x+L*.5)/st+.5),0.,c), at=i*st-L*.5; vec2 C0=j==0?vec2(at,-h.y):j==1?vec2(h.x,at):j==2?vec2(at,h.y):vec2(-h.x,at); vec2 d=q-C0; float l=length(d); if(l<best){ best=l; bd=d; } float w=mod(i,3.)<.5?1.:.62; for(int m=-2;m<=2;m++){ vec2 e=d-(j==0||j==2?vec2(float(m)*st,0.):vec2(0.,float(m)*st)); gl+=w*(.5+.5*float(abs(i+float(m)-c*.5)<=c*.5))*26./(60.+dot(e,e)); } }
  if(s<1.){ float o=-s; vec2 e=vec2(.8,0), N=normalize(vec2(outer(p+e.xy,18.)-outer(p-e.xy,18.),outer(p+e.yx,18.)-outer(p-e.yx,18.))+1e-5); vec3 en=mix(C[1],C[0],.5+.5*exp(-pow((o-B*.5)/12.,2.))); en*=.55+.9*min(gl*.45,1.1); en+=vec3(1.,.55,.2)*gl*.05; vec3 in3=mix(C[3],C[2],p.y/R.y); in3*=mix(.55,1.,smoothstep(B,B+20.,o)); in3+=vec3(1.,.62,.26)*.10*exp(-(o-B)/14.)*step(B,o); put(a,o<B?en:in3,1.);
    put(a,gam(aces(bar(o/3.5-1.,-N,AU,.10)*(1.1+.5*gl))),cov(3.5-abs(o-3.5))); put(a,gam(aces(bar((o-B)/3.,-N,AU,-.10)*(1.1+.5*gl))),cov(3.-abs(o-B))); a*=cov(-s); }
  if(best<r*3.){ dim(a,.45*smoothstep(r+4.,r,best)*step(s,0.)); float z=sqrt(max(0.,1.-pow(best/r,2.))); put(a,mix(vec3(1.,.80,.46),vec3(1.,.985,.94),smoothstep(.15,.75,z)),cov(r-best)); }
  if(s<0.) lit(a,vec3(1.,.62,.26)*.20*exp(-max(best-r,0.)/9.)); return a; }` };
