// A clear night in the high country: the Milky Way, pines against it, the medallion where the moon would be.
'use strict';
module.exports = { id: 'high-country', name: 'High Country Night', level: 'Colorado and nature', about: 'Stars over dark pines, with the medallion hanging where the moon would be. Now and then a star falls.',
  badge: { x: 1796, y: 118, r: 66 }, words: { x: 1130, y: 78, w: 560, h: 80, size: 30, align: 'right' },
  colors: [
    { id: 'midnight', name: 'Milky Way', c: ['#3f62d8', '#b7c8ff', '#8a5bd0', '#0a1130', '#03050f', '#ffe6b8'], coin: 'silver', ink: '#ffffff', soft: '#c6d2f2', accent: '#b7c8ff' },
    { id: 'aurora', name: 'Northern Lights', c: ['#1fd8a0', '#a8ffd9', '#5a6cff', '#06202a', '#020a0f', '#d9fff0'], coin: 'silver', ink: '#ffffff', soft: '#bfeadb', accent: '#7ff0c8', v: 1 }],
  kit: { font: 'sans', foot: 68, pad: [78, 32], song: [68, 24], pic: [14, 14], bold: true },
  glsl: `
float pine(vec2 p,float x0,float y0,float h,float w,float s){ float y=(y0-p.y)/h; if(y<-.02||y>1.02) return -9.; float t=1.-y; float n=8.+floor(s*5.); float k=floor(t*n); float saw=fract(t*n); float j=h3(ivec2(int(k),int(s*900.)),320).x; float side=p.x>x0?1.:-1.; float hw=w*(t*.95+.03)*(.42+.68*saw)*(.74+.5*j+.14*side*(j-.5)); hw=max(hw,y>.9?1.:0.); return hw-abs(p.x-x0); }
float woods(vec2 p,float base,float cell,float h0,int sd,float hs){ float k=floor(p.x/cell); float d=-9.; for(int i=-2;i<3;i++){ vec3 h=h3(ivec2(int(k)+i,sd),sd); float x0=(k+float(i)+.15+.7*h.x)*cell; float sw=.42+.95*pow(abs(x0/R.x-.5)*2.,2.2); float hh=h0*(.5+.8*h.y)*mix(1.,sw,hs); d=max(d,pine(p,x0,base+8.*h.z,hh,hh*.185,h.z)); } return max(d,p.y-base-4.+7.*vn(vec2(p.x*.03,1.),sd)); }
void stars(inout vec4 a,vec2 p,float cell,int sd,float dens,float o){ ivec2 c=ivec2(floor(p/cell)); for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ ivec2 k=c+ivec2(i,j); vec3 h=h3(k,sd), g=h3(k,sd+1); if(h.z>dens) continue; vec2 q=p-(vec2(k)+.15+.7*h.xy)*cell; float l=length(q); float m=pow(g.x,3.); float r=.55+1.35*m; float tw=.55+.45*sin(TAU*(T*(2.+floor(g.y*5.))+g.z)); vec3 col=mix(C[1],C[5],step(.7,g.y)); float b=(.35+.65*m)*mix(1.,tw,.7)*o; lit(a,mix(col,vec3(1),.45)*b*(exp(-l*l/(r*r))+m*.22*exp(-l/4.))); if(m>.55) lit(a,col*b*.55*(exp(-abs(q.y)/.7-abs(q.x)/7.)+exp(-abs(q.x)/.7-abs(q.y)/7.))); } }
vec4 art(vec2 p){ vec4 a=vec4(0); vec3 f0=vec3(.92,.95,1.); 
  if(KIND==0){ vec2 mc=vec2(1796.,118.); float lm=length(p-mc);
    // the sky: deep at the top and in the corners, open in the middle of the picture
    float top=exp(-max(p.y-10.-120.*pow(abs(p.x/R.x-.5)*2.,2.),0.)/92.), low=exp(-max(R.y-p.y,0.)/(95.+70.*pow(abs(p.x/R.x-.5)*2.,2.))), sd=.62*exp(-min(p.x,R.x-p.x)/46.); float sk=clamp(1.-(1.-top*.94)*(1.-low*.92)*(1.-sd),0.,1.); vec3 sky=mixl(C[4],C[3],smoothstep(0.,300.,p.y)*.8); put(a,sky,sk);
    if(V<.5){ // the band of the Milky Way across the upper left
      vec2 q=rot(p-vec2(520.,60.),.16); float n=fbm(p*.0042+loop(.10,0.),5,330), n2=fbm(p*.0095+3.,5,337); float b=exp(-pow((q.y+30.*(n-.5)*4.)/84.,2.)); b*=smoothstep(1250.,300.,abs(q.x)); float dust=smoothstep(.46,.66,n2)*exp(-pow((q.y+8.)/36.,2.)); lit(a,mixl(C[0],C[2],smoothstep(.35,.7,n))*b*(.25+.75*n2)*.72*(1.-.75*dust)*sk); lit(a,C[5]*b*b*.20*n2*(1.-dust)*sk); stars(a,p,17.,341,.55*b,.75*sk); }
    else { for(int k=0;k<3;k++){ float s=float(k); float x=p.x/R.x; float w=.5+.5*sin(x*5.+TAU*T+s*2.); float yb=150.+36.*sin(x*4.2+s*1.7+TAU*T)+20.*sin(x*9.7-TAU*T+s)-s*46.; float n=fbm(vec2(p.x*.0085+s*5.+.4*sin(TAU*T+s),1.5+s)+loop(.35,s),4,350+k); float up=yb-p.y; float c=(up>0.?exp(-up/(74.+80.*n)):exp(up/10.)); float ray=.35+.65*pow(vn(vec2(p.x*.045+3.*sin(TAU*T+s),s*3.+2.*cos(TAU*T)),360+k),1.5); vec3 col=mixl(C[0],C[2],smoothstep(20.,190.,up)); lit(a,col*c*ray*(.35+.85*n)*.80*smoothstep(0.,.10,x)*(.45+.55*w)); } }
    stars(a,p,46.,344,.62,sk); stars(a,p,120.,347,.75,sk);
    // a star falls, once a round
    { float t=fract(T*1.+.35)*7.; if(t<1.){ vec2 h=mix(vec2(980.,24.),vec2(420.,176.),t), d=normalize(vec2(-560.,152.)); vec2 q=p-h; float al=dot(q,-d), ac=abs(dot(q,vec2(d.y,-d.x))); float f=step(0.,al)*exp(-al/110.)*sin(PI*t); lit(a,vec3(1)*f*(exp(-ac*ac/1.4)+.18*exp(-ac/5.))*1.2); lit(a,vec3(1)*exp(-dot(q,q)/9.)*sin(PI*t)); } }
    // the moon behind the medallion
    lit(a,mixl(C[1],C[5],.4)*(.50*exp(-max(lm-70.,0.)/26.)+.22*exp(-max(lm-70.,0.)/100.)));
    // mist, and the woods
    { float d=woods(p,1046.,24.,104.,361,1.); put(a,mixl(C[3],C[0],.22),cov(d)*.96); float m=fbm(vec2(p.x*.0032,p.y*.014)+loop(.6,0.),4,370); put(a,mixl(C[0],C[1],.35),clamp((m-.38)*2.,0.,1.)*.36*exp(-pow((p.y-1020.)/30.,2.))); d=woods(p,1066.,34.,150.,363,1.); put(a,mixl(C[4],C[3],.62),cov(d)); put(a,mixl(C[0],C[1],.3),clamp((fbm(vec2(p.x*.0028+5.,p.y*.012)+loop(.5,2.),4,372)-.42)*2.,0.,1.)*.24*exp(-pow((p.y-1052.)/22.,2.))); d=woods(p,1086.,52.,226.,365,1.); put(a,C[4],cov(d)); }
    { float d=abs(p.y-160.), o=smoothstep(1060.,1640.,p.x)*step(p.x,1690.); float g=sweep(p.x,1040.,1700.,1.,.5,80.); put(a,C[1],cov(.9-d)*o*.8); lit(a,C[1]*g*.8*exp(-d/5.)*o); }
    seat(a,p,mc,66.,f0,C[4]*1.2,.0); return a; }
  float r=KIND==3?10.:16., s=outer(p,r), i=max(-s,0.); vec2 S=R-2.*MG(), q=p-MG(), u=q/S; shadow(a,p,r,.58); vec3 k=mixl(C[0],C[1],.45);
  if(KIND==3){ put(a,C[4],cov(-s)); put(a,mixl(C[3],C[0],.35+.3*u.y),cov(8.-i)*cov(-s)); put(a,C[1],cov(.8-abs(i-1.2))*cov(-s)); put(a,C[1],cov(.6-abs(i-8.))*.7); if(i<8.){ vec4 z=vec4(0); stars(z,p,30.,380,.7,1.); lit(a,z.rgb*step(s,0.)); } return a; }
  put(a,mixl(C[4],C[3],smoothstep(1.1,.0,u.y)*.85),cov(-s)*(KIND==2?.90:.94)); if(s<0.){ vec4 z=vec4(0); stars(z,p,40.,381,.5,.8); float ed=smoothstep(.22,.0,min(u.x,1.-u.x))*.9+.12; lit(a,z.rgb*ed); if(V<.5) lit(a,mixl(C[0],C[2],u.x)*.16*fbm(p*.006,4,383)*smoothstep(.75,.0,u.y)); else lit(a,mixl(C[0],C[2],1.-u.y)*.34*pow(fbm(vec2(p.x*.010,1.)+loop(.4,0.),4,384),1.6)*smoothstep(.0,.35,u.y)*smoothstep(.8,.3,u.y)); 
    float H=KIND==2?46.:78.; float d=woods(vec2(p.x,p.y),MG()+S.y+3.,24.,H,385,1.); float o=smoothstep(.30,.02,min(u.x,1.-u.x)); a.rgb=mix(a.rgb,mixl(C[4],C[0],.10),cov(d)*o*.95); }
  float t=round1(p), g=glint(t,T,40.)+glint(t,T+.5,40.); put(a,k,cov(.9-abs(s+1.2))*.85); lit(a,C[1]*(.10+g)*.6*exp(-abs(s+1.2)/5.)*smoothstep(18.,6.,s)); return a; }` };
