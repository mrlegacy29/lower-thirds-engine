// A rail down the left side with the name running up it, a bright block and thin type lines: a modern morning show.
'use strict';
module.exports = { id: 'headline', name: 'Headline', level: 'TV broadcast', about: 'A bold rail down the left side with the name running up it, and clean blocks of color. Like a modern morning show.',
  badge: { x: 62, y: 996, r: 44 }, words: { x: 62, y: 560, w: 700, h: 60, size: 30, align: 'center', turn: -90 },
  colors: [
    { id: 'daylight', name: 'Daylight', c: ['#0f55e8', '#23c3ff', '#ffffff', '#ffffff', '#e4ecf7', '#ffb300'], coin: 'silver-light', ink: '#0d1a33', soft: '#4b5b78', accent: '#0f55e8', light: true, panel: '#ffffff', nameInk: '#0d1a33' },
    { id: 'evening', name: 'Evening', c: ['#ff5a36', '#ffb03a', '#ffffff', '#141821', '#262d3b', '#22d3c5'], coin: 'gold', ink: '#ffffff', soft: '#c9d0dc', accent: '#ffa35c', panel: '#141821', v: 1 }],
  kit: { font: 'sans', foot: 66, pad: [84, 28], song: [70, 20], pic: [14, 14], bold: true },
  glsl: `
vec4 art(vec2 p){ vec4 a=vec4(0); vec3 f0=V>.5?vec3(1.,.70,.30):vec3(.93,.95,.98); float br=sin(TAU*T), W=124.;
  if(KIND==0){ float e=-outer(p,0.); dim(a,.26*exp(-e/60.)); 
    // the corner at the bottom right: blocks that slide past each other
    { float s=22.*br; float d=max(1920.-540.-s-p.x,1062.-p.y); shade(a,d,8.,.4); put(a,mixl(C[0],C[1],(p.x-1380.)/540.),cov(-d)); d=max(1920.-250.+s-p.x,1044.-p.y); d=max(d,p.y-1062.); put(a,C[5],cov(-d)); d=max(1920.-18.-p.x,880.+s-p.y); shade(a,d,8.,.3); put(a,mixl(C[1],C[0],(p.y-880.)/200.),cov(-d)); }
    // the top: a line from the rail, and a block at its end
    { float s=16.*sin(TAU*T+1.); float d=max(max(W-p.x,p.x-(1030.+s)),p.y-8.); shade(a,d,7.,.35); put(a,mixl(C[0],C[1],(p.x-W)/900.),cov(-d)); d=max(max(1040.+s-p.x,p.x-(1130.+s)),p.y-8.); put(a,C[5],cov(-d)); }
    // the rail
    { float d=p.x-W; shade(a,d,20.,.5); vec3 c=mix(C[3],C[4],smoothstep(.2,1.,p.x/W)*.75+.25*p.y/1080.); put(a,c,cov(-d)); 
      // big soft shapes in it that drift: circles of the same family of colour
      if(d<0.){ for(int i=0;i<4;i++){ vec2 o=vec2(20.+float(i%2)*90.,170.+float(i)*230.+40.*sin(TAU*(T+float(i)*.27))); float r=length(p-o); float k=smoothstep(130.,0.,r); a.rgb=mix(a.rgb,mixl(C[1],C[0],float(i)/3.),k*(V>.5?.22:.16)*cov(-d)); } }
      float dc=max(d,p.y-150.-10.*br); put(a,mixl(C[0],C[1],p.y/170.),cov(-dc)); for(int j=0;j<4;j++) for(int i=0;i<4;i++){ vec2 q=p-vec2(26.+float(i)*24.,30.+float(j)*24.); float ph=.5+.5*sin(TAU*(T*2.+float(i+j)*.13)); put(a,vec3(1),cov(2.6+1.2*ph-length(q))*(.35+.6*ph)*step(p.y,146.)); } 
      put(a,mixl(C[0],C[1],p.y/1080.),cov(3.-abs(d+3.))); float g=sweep(p.y,1080.,0.,1.,.2,140.); lit(a,vec3(1)*g*.6*cov(3.-abs(d+3.))); 
      float b=max(max(24.-p.x,p.x-(W-24.)),abs(p.y-(196.+0.))-2.); put(a,C[5],cov(-b)); b=max(max(24.-p.x,p.x-(W-24.)),abs(p.y-914.)-2.); put(a,C[5],cov(-b)); }
    seat(a,p,vec2(62.,996.),44.,f0,V>.5?C[3]*.7:vec3(.90,.93,.97),.05); return a; }
  vec2 S=R-2.*MG(), q=p-MG(), u=q/S; float s=outer(p,0.); shadow(a,p,0.,.48); if(KIND==3){ put(a,C[3],cov(-s)); float g=sweep(q.x+q.y,0.,S.x+S.y,2.,.1,100.); float f=min(min(q.x,S.x-q.x),min(q.y,S.y-q.y)); put(a,C[3],cov(9.-f)*cov(-s)); float d=max(q.y-9.,q.x-S.x*.36); put(a,mix(mixl(C[0],C[1],u.x*3.),vec3(1),g*.5),cov(-max(d,s))); d=max(S.y-9.-q.y,S.x*.64-q.x); put(a,mixl(C[0],C[1],(u.x-.6)*2.5),cov(-max(d,s))); d=max(q.x-9.,q.y-S.y*.5); put(a,C[0],cov(-max(d,s))); d=max(S.x-9.-q.x,S.y*.5-q.y); put(a,C[1],cov(-max(d,s))); d=max(S.x-9.-q.x,abs(q.y-S.y*.5+34.)-26.); put(a,C[5],cov(-max(d,s))); return a; }
  put(a,mix(C[3],C[4],u.x*.7+.3*u.y),cov(-s)*(KIND==2?.96:.985)); float w=KIND==2?22.:28.; { float d=q.x-w; put(a,mixl(C[0],C[1],u.y),cov(-max(d,s))); for(int j=0;j<14;j++) for(int i=0;i<2;i++){ vec2 v=q-vec2(w*.5-5.+float(i)*10.,13.+float(j)*18.); float ph=.5+.5*sin(TAU*(T*2.+float(i+j)*.13)); put(a,vec3(1),cov(1.4+.8*ph-length(v))*(.35+.6*ph)*cov(-max(d,s))); } }
  { float d=max(S.y-6.-q.y,S.x*.70-q.x); put(a,mixl(C[0],C[1],(u.x-.7)*3.3),cov(-max(d,s))); d=max(S.y-6.-q.y,max(S.x*.70-10.-q.x-S.x*.045,q.x-S.x*.70+10.)); put(a,C[5],cov(-max(d,s))); } return a; }` };
