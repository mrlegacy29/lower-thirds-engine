// Ribbons woven out of fine bright lines that roll slowly along the foot and down from the top right.
'use strict';
module.exports = { id: 'flow', name: 'Light Flow', level: 'Modern stream', about: 'Ribbons woven out of fine lines of light that roll slowly along the bottom and down from the top corner.',
  badge: { x: 96, y: 88, r: 48 }, words: { x: 166, y: 54, w: 520, h: 68, size: 29, align: 'left' },
  colors: [
    { id: 'ocean', name: 'Ocean', c: ['#0b5cff', '#19e3d2', '#7a5cff', '#050d1b', '#0c2038'], coin: 'silver', ink: '#ffffff', soft: '#bfe3f5', accent: '#5fe6e0' },
    { id: 'sunrise', name: 'Sunrise', c: ['#ff3d5e', '#ffb02e', '#b43cff', '#14080e', '#2c1220'], coin: 'gold', ink: '#ffffff', soft: '#ffd6bf', accent: '#ffb765' }],
  kit: { font: 'sans', foot: 62, pad: [70, 30], song: [60, 22], pic: [12, 12], bold: true },
  glsl: `
// one ribbon: N lines; q along it (0 to 1 over its length L) and across it. Added to a
vec3 ribbon(float x,float y,float amp,float seed,float N,out float body){ vec3 s=vec3(0); body=0.; float t=TAU*T; float px=1.; float lo=1e9, hi=-1e9; for(float i=0.;i<34.;i++){ if(i>=N) break; float k=i/(N-1.); float w=sin(x*4.2+seed+t+k*1.5)*.62+sin(x*7.9-t+k*2.6+seed*2.)*.27+sin(x*2.1+t*2.+k*.8+seed)*.30; float yy=amp*(w*(.38+.62*k)+(k-.5)*1.25*(1.+.55*sin(x*3.3-t+seed)));
    float sl=amp*(cos(x*4.2+seed+t+k*1.5)*.62*4.2+cos(x*7.9-t+k*2.6+seed*2.)*.27*7.9)/1500.*(.38+.62*k); float d=abs(y-yy)/sqrt(1.+sl*sl); lo=min(lo,yy); hi=max(hi,yy); float tw=.45+.55*pow(.5+.5*sin(x*9.-t*2.+k*5.+seed),2.); vec3 c=mixl(mixl(C[0],C[1],smoothstep(.05,.8,x+.25*k-.1)),C[2],smoothstep(.55,1.,k)*.65); s+=c*tw*(.62*exp(-d*d/.62)+.022*exp(-d/7.)); } body=smoothstep(lo-30.,lo+30.,y)*smoothstep(hi+30.,hi-30.,y); return s; }
vec4 art(vec2 p){ vec4 a=vec4(0); vec3 f0=C[1].r>.9?vec3(1.,.70,.30):vec3(.93,.95,.98);
  if(KIND==0){ float e=-outer(p,0.); dim(a,.30*exp(-e/70.)); dim(a,.62*exp(-max(length((p-vec2(180.,50.))/vec2(2.4,1.))-70.,0.)/130.));
    float b; float x=p.x/1920.; // the foot
    float base=1052.-150.*smoothstep(.62,1.04,x)-46.*smoothstep(.25,-.05,x); dim(a,.70*smoothstep(-130.,60.,p.y-base)); float am=34.+92.*smoothstep(.55,1.,x)+38.*smoothstep(.3,0.,x);
    vec3 s=ribbon(x,p.y-base,am,0.,34.,b); vec3 c=mixl(mixl(C[0],C[1],x),C[2],.25); put(a,c*.30,b*.62); lit(a,s);
    // from the top right
    if(p.x>1040.&&p.y<460.){ vec2 q=rot(p-vec2(1920.,40.),-.42); float x2=(q.x+900.)/980.; float am2=16.+84.*smoothstep(.25,1.,x2); float f=smoothstep(0.,.35,x2); dim(a,.5*f*exp(-pow(q.y/(am2*2.2),2.))); vec3 s2=ribbon(x2+.3,q.y+20.,am2,2.4,26.,b); put(a,mixl(C[1],C[0],x2)*.42,b*.42*f); lit(a,s2*f); }
    // sparks
    for(int i=0;i<26;i++){ vec3 h=h3(ivec2(i,3),21), g=h3(ivec2(i,9),22); float f=fract(h.x+T*(1.+floor(h.y*2.))); vec2 c=vec2(mix(80.,1880.,f),1040.-130.*smoothstep(.62,1.04,f)-(20.+90.*g.x)-22.*sin(TAU*(T+g.y))); float r=1.+1.8*g.z, d=length(p-c); if(d<40.) lit(a,mixl(C[1],vec3(1),.5)*(exp(-d*d/(r*r))+.16*exp(-d/7.))*sin(PI*f)*(.4+.6*sin(TAU*(T*2.+h.z))*.5+.3)); }
    // a line under the name
    { float d=seg(p,vec2(166.,124.),vec2(690.,124.)), t=clamp((p.x-166.)/524.,0.,1.); vec3 k=mixl(C[0],C[1],t); float g=sweep(p.x,120.,760.,2.,0.,70.); put(a,mix(k,vec3(1),g*.7),cov(1.3-d)*(1.-t*.85)); lit(a,k*(.25+g*.7)*exp(-d/5.)*(1.-t)); }
    seat(a,p,vec2(96.,88.),48.,f0,C[3],.16); return a; }
  float r=KIND==3?14.:20., s=outer(p,r), i=max(-s,0.); vec2 S=R-2.*MG(), q=p-MG(), u=q/S; shadow(a,p,r,.55); vec3 k=mixl(mixl(C[0],C[1],u.x),C[2],.0);
  if(KIND==3){ put(a,C[3],cov(-s)); put(a,mixl(mixl(C[0],C[1],u.x),C[2],u.y*.7),cov(8.-i)*cov(-s)); float g=sweep(q.x+q.y,0.,S.x+S.y,2.,.1,110.); lit(a,vec3(1)*g*.5*cov(8.-i)*cov(-s)); put(a,vec3(1),cov(.7-abs(s+8.))*.55); return a; }
  put(a,mix(C[4],C[3],smoothstep(0.,.7,u.y)),cov(-s)*(KIND==2?.90:.94)); if(s<0.){ float b; float am=KIND==2?26.:40.; vec3 z=ribbon(u.x*1.1,q.y-S.y+(KIND==2?12.:18.),am*(.45+.55*smoothstep(.2,1.,u.x)),1.2,20.,b); float f=smoothstep(0.,14.,i); a.rgb=mix(a.rgb,k*.4,b*.18*f); lit(a,z*.70*f); }
  float g=sweep(q.x,0.,S.x,2.,.3,130.); put(a,mix(k,vec3(1),g*.7),cov(2.2-abs(s+2.2))*smoothstep(S.y*.6,0.,q.y)); lit(a,k*(.3+g*.6)*exp(-abs(s+2.)/6.)*step(s,0.)*smoothstep(S.y*.5,0.,q.y)); return a; }` };
