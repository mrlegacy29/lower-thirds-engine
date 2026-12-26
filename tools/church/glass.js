// Panes of frosted glass with coloured light moving behind them, rounded corners and bright rims.
'use strict';
module.exports = { id: 'frosted', name: 'Frosted Glass', level: 'Modern stream', about: 'Panes of frosted glass with slow color behind them, round corners and bright rims.',
  badge: { x: 92, y: 84, r: 38 }, words: { x: 158, y: 50, w: 500, h: 68, size: 28, align: 'left' },
  colors: [
    { id: 'ice', name: 'Ice', c: ['#1b7bff', '#38e1ff', '#8f9bff', '#0b1626', '#16293f'], coin: 'silver', ink: '#ffffff', soft: '#cbe4f7', accent: '#8fe3ff' },
    { id: 'violet', name: 'Violet', c: ['#7a35ff', '#ff6fd0', '#3f7dff', '#130c22', '#241640'], coin: 'silver', ink: '#ffffff', soft: '#e0cdf7', accent: '#f0a6ff' },
    { id: 'coral', name: 'Coral', c: ['#f0553d', '#ffb489', '#c93b82', '#1c0c12', '#34161f'], coin: 'rose', ink: '#ffffff', soft: '#f7d3c8', accent: '#ffb79b', v: 1 }],
  kit: { font: 'sans', foot: 56, pad: [66, 30], song: [56, 22], pic: [12, 12], bold: true },
  glsl: `
vec3 mesh(vec2 p){ float a=.5+.27*sin(p.x*.0043+p.y*.0029+TAU*T)+.23*sin(p.x*.0021-p.y*.0062-TAU*T+1.7), b=.5+.27*sin(p.x*.0034-p.y*.0041+TAU*T+3.)+.23*sin(p.x*.0062+p.y*.0033-TAU*T); return gam(mix(mix(lin(C[0]),lin(C[1]),smoothstep(.15,.95,a)*.85),lin(C[2]),smoothstep(.45,1.,b)*.8)); }
// one pane: d is how far outside it a dot is, n the way out, v how far down it
void pane(inout vec4 a,vec2 p,float d,vec2 n,float v,float o,float tint){ float i=max(-d,0.); shade(a,max(d,0.),26.,.40); vec3 m=mesh(p); vec3 b=mixl(C[3],m,tint+.18*(1.-v)); b+=(h3(ivec2(p*2.),3).x-.5)*.018; put(a,b,cov(-d)*o); if(d<0.){ 
    float s=(p.x+p.y*1.3)/1.; lit(a,vec3(.085)*smoothstep(0.,40.,mod(s,520.)-120.)*smoothstep(250.,210.,mod(s,520.)-0.)*(1.-v*.7)); lit(a,vec3(.10)*exp(-i/22.)*(1.-v)); lit(a,m*.42*exp(-i/16.)); }
  float r=.22+.78*pow(clamp(.5+.5*dot(n,normalize(vec2(-.55,-.83))),0.,1.),1.6)+.42*pow(clamp(dot(n,normalize(vec2(.6,.8))),0.,1.),4.); put(a,mix(vec3(1),m,.18),cov(1.15-abs(d+1.15))*min(r,1.)); }
vec2 way(vec2 p,vec2 c,vec2 b,float r){ vec2 e=vec2(1,0); return normalize(vec2(box(p-c+e.xy,b,r)-box(p-c-e.xy,b,r),box(p-c+e.yx,b,r)-box(p-c-e.yx,b,r))+1e-5); }
vec4 art(vec2 p){ vec4 a=vec4(0); vec3 f0=V>.5?vec3(1.,.60,.45):vec3(.93,.95,.98); vec3 m=mesh(p);
  if(KIND==0){ float e=-outer(p,0.); dim(a,.30*exp(-e/70.)); dim(a,.42*exp(-max(length((p-vec2(200.,60.))/vec2(2.2,1.))-60.,0.)/130.)); dim(a,.40*exp(-max(length((p-vec2(1920.,1080.))/vec2(1.6,1.))-60.,0.)/150.));
    // a line of light round the picture, bright in two places
    { float d=box(p-R*.5,R*.5-22.,40.), t=round1(p); float g=pow(.5+.5*cos(TAU*(t-T)*1.),5.)+pow(.5+.5*cos(TAU*(t-T-.5)),5.); put(a,mix(m,vec3(1),.55),cov(1.1-abs(d))*(.16+.84*g)); lit(a,m*g*(.75*exp(-abs(d)/5.)+.22*exp(-abs(d)/26.))); }
    // panes at the bottom right, one over the other, partly off the picture
    for(int i=0;i<3;i++){ float f=float(i), s=sin(TAU*(T+f*.21)); vec2 c=vec2(1806.-f*96.+7.*s,1042.-f*4.+5.*cos(TAU*(T+f*.3))), b=vec2(150.-f*22.,96.-f*30.); if(i==0){ c=vec2(1858.+5.*s,950.+8.*s); b=vec2(104.,150.); } vec2 q=p-c; float r=34.; float d=box(q,b,r); if(d<70.) pane(a,p,d,way(p,c,b,r),q.y/b.y*.5+.5,.80,.40+.10*f); }
    // a small pane at the top right
    { float s=sin(TAU*(T+.4)); for(int i=0;i<2;i++){ vec2 c=i==0?vec2(1846.,70.+4.*s):vec2(1760.-5.*s,58.), b=i==0?vec2(52.,34.):vec2(26.,17.); float r=i==0?26.:17.; float d=box(p-c,b,r); if(d<70.) pane(a,p,d,way(p,c,b,r),(p.y-c.y)/b.y*.5+.5,.78,.5); } }
    // the name
    { vec2 c=vec2(346.,84.), b=vec2(316.,46.); float d=box(p-c,b,46.); pane(a,p,d,way(p,c,b,46.),(p.y-c.y)/b.y*.5+.5,.86,.20); }
    seat(a,p,vec2(92.,84.),38.,f0,C[3],.10); return a; }
  float r=KIND==3?26.:34., s=outer(p,r); vec2 S=R-2.*MG(), u=(p-MG())/S; if(KIND==3){ shade(a,max(s-0.,0.),14.,.5); put(a,C[3],cov(-s)); float i=max(-s,0.); vec2 n=way(p,R*.5,R*.5-MG(),r); float rl=.35+.65*pow(clamp(.5+.5*dot(n,normalize(vec2(-.55,-.83))),0.,1.),1.4); put(a,mixl(C[3],m,.62),cov(9.-i)*cov(-s)); lit(a,m*.35*exp(-i/6.)*cov(-s)); put(a,mix(vec3(1),m,.1),cov(1.3-abs(s+1.3))*rl); put(a,mix(vec3(1),m,.35),cov(.8-abs(s+9.))*.65); return a; }
  { float o=max(s,0.); dim(a,.50*exp(-o*o/170.)); } vec3 b=mixl(C[3],m,.16+.20*(1.-u.y)+.18*smoothstep(.55,1.,u.x)); b+=(h3(ivec2(p*2.),3).x-.5)*.016; put(a,b,cov(-s)*(KIND==2?.84:.88)); float i=max(-s,0.);
  if(s<0.){ float z=(p.x+p.y*1.3); lit(a,vec3(.055)*smoothstep(0.,40.,mod(z,640.)-160.)*smoothstep(300.,260.,mod(z,640.))*(1.-u.y*.7)); lit(a,m*.36*exp(-i/15.)); }
  vec2 n=way(p,R*.5,R*.5-MG(),r); float rl=.24+.76*pow(clamp(.5+.5*dot(n,normalize(vec2(-.55,-.83))),0.,1.),1.6)+.42*pow(clamp(dot(n,normalize(vec2(.6,.8))),0.,1.),4.); put(a,mix(vec3(1),m,.12),cov(1.3-abs(s+1.3))*min(rl,1.)); float t=round1(p), g=pow(.5+.5*cos(TAU*(t-T)),14.); lit(a,m*g*.9*exp(-abs(s+1.)/6.)*step(s,8.)); return a; }` };
