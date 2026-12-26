// The frames with the church's name (overlays/victory): twelve designs for any service, laid out like television
// graphics: the weight in one or two places, thin lines elsewhere, and a seat made for the medallion.
//
// Drawn like the everyday ones (tools/everyday-art.js: LIB, KIND 0 to 3, T once round):
//   node_modules/.bin/electron tools/render-everyday-media.js --art=tools/church/art.js --out=media-out/church
// The medallion and the name are layers of their own over the frame (tools/church/build.js), so both can be switched
// off: a cross stands in the seat then. badge: where the seat is and how large; name: where the words go.
'use strict';
const { LIB: BASE, hex } = require('../everyday-art.js');
const LIB = BASE + `
vec2 rot(vec2 p,float a){ float c=cos(a), s=sin(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a, d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
// a bar whose two ends lean by k dots for each dot up; x0 and x1 are where its foot stands
float slab(vec2 p,float x0,float x1,float y0,float y1,float k){ float X=p.x+(p.y-y1)*k; return max(max(x0-X,X-x1)/sqrt(1.+k*k),max(y0-p.y,p.y-y1)); }
float N21(vec2 p){ return h3(ivec2(floor(p)),7).x; }
vec3 mixl(vec3 a,vec3 b,float t){ return gam(mix(lin(a),lin(b),clamp(t,0.,1.))); }
// lacquer: light at its top, deep in the middle, a little light thrown back at its foot
vec3 lacquer(vec3 lo,vec3 hi,float v){ return mixl(lo,hi,.95*pow(clamp(1.-v,0.,1.),2.2)+.30*pow(clamp(v,0.,1.),5.)); }
void shade(inout vec4 a,float d,float r,float o){ dim(a,o*exp(-pow(max(d,0.)/r,2.))); }
float once(float x,float w){ return exp(-x*x/(w*w)); }
// a light that goes by: x along, from a to b, n times a round, wide w
float sweep(float x,float a,float b,float n,float at,float w){ return once(x-mix(a-w*3.,b+w*3.,fract(T*n+at)),w); }
// the seat of the medallion: a ring of metal f0, a dark (or light) dish, and in the dish a cross
void seat(inout vec4 a,vec2 p,vec2 c,float r,vec3 f0,vec3 dish,float glow){ vec2 q=p-c; float l=length(q); vec2 n=q/max(l,.001); shade(a,l-r-7.,13.,.62); put(a,gam(aces(bar((l-r-1.)/6.5,n,f0,.0)*1.15)),cov(6.5-abs(l-r-1.)));
  float v=clamp(q.y/r*.5+.5,0.,1.); vec3 d=dish*(1.25-.75*v)+.05*smoothstep(.9,.2,length(q/r+vec2(.3,.5))); d*=mix(.45,1.,smoothstep(0.,r*.24,r-4.-l)); put(a,d,cov(r-4.5-l));
  vec2 u=q/r; float k=min(box(u-vec2(0,.02),vec2(.085,.56),.02),box(u-vec2(0,-.17),vec2(.36,.085),.02))*r; shade(a,k<0.?0.:k,r*.05,.35*step(l,r-5.)); vec2 e=vec2(.6,0); 
  float B=r*.05, x=clamp(-k/B,0.,1.); vec2 g; { vec2 u1=(q+e.xy)/r,u2=(q-e.xy)/r,u3=(q+e.yx)/r,u4=(q-e.yx)/r; 
    #define CX(w) (min(box(w-vec2(0,.02),vec2(.085,.56),.02),box(w-vec2(0,-.17),vec2(.36,.085),.02))*r)
    g=vec2(CX(u1)-CX(u2),CX(u3)-CX(u4)); } vec3 N=normalize(vec3(g.x,-g.y,.35+1.6*x)); put(a,gam(aces(metal(N,f0)*1.25+f0*.10)),cov(-k)); lit(a,f0*glow*exp(-abs(l-r)/16.)); }
`;
const FAMILIES = ['newsroom', 'arena', 'headline', 'glass', 'neon', 'flow', 'screen', 'glory', 'rose', 'peaks', 'aspen', 'night'].map((n) => require('./' + n + '.js'));
module.exports = { LIB, FAMILIES, hex };
