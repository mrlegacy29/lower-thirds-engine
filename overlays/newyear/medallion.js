/*
  The Victory World Outreach medallion: the church's raised-hands mark struck into a 3-D coin
  in black and white, spinning slowly. Shared by the Christmas overlays (frame.html,
  welcome.html, closing.html). Works offline: the mark is embedded below.

    Medallion.mount(canvas, { finish, turn })   spin a coin in <canvas> until the page closes
        finish  "black" (black field, white figure and rim - the default) or "white"
        turn    seconds per full turn (default Medallion.TURN, 30: slow and subtle, so the
                logo never pulls the eye); 0 holds it still, facing the camera
    Medallion.still(px, { finish, yaw })        -> Promise of a PNG data URL of the coin
                                                (for places that cannot run script, like the
                                                scripture plate picture)

  The coin is ray-traced in a small WebGL shader: a struck relief, a reeded edge and studio
  reflections that slide across the metal as it turns. OBS browser sources have WebGL
  (Settings > Advanced > "Enable Browser Source Hardware Acceleration", on by default); with
  it off, a flat 2-D coin turns in its place instead, so the logo never disappears.
  prefers-reduced-motion holds it still.
*/
(function () {
  "use strict";
  // The mark (white raised-hands figure on transparency, 512 px). Only its alpha is used.
  const MASK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAgAAAAIACAQAAABecRxxAAA06ElEQVR42u2dd5xdVdW/n33unXunl1RIDyQQkBYIvagUX6qCIkVBfEWxICBdBRQpGooUlYC8gPwQBQUVUJqCYIlSAyF0QkkvkzKZPnPvPfv3xzkzmSQzyZTb9/fJBz8Qk7n37LPXd6+19tprG4sQwlU8DYEQEgAhhARACCEBEEJIAIQQEgAhhARACCEBEEJIAIQQEgAhhARACCEBEEJIAIQQEgAhhARACCEBEEJIAIQQEgAhhARACCEBEEJIAIQQEgAhhARACCEBEEJIAIQQEgAhhARACCEBEEJIAIQQEgAhhARACCEBEEJIAIQQEgAhhARACCEBEEJIAISQAAghJABCCAmAEEICIISQAAghJABCCAmAEEICIISQAAghJABCCAmAEEICIISQAAghJABCCAmAEEICIISQAAghJABCCAmAEEICIISQAAghJABCCAmAEEICIISQAAghJABCCAmAEEICIISQAAghJABCCAmAEEICIISQAAghJABCCAmAEEICIISQAAghARBCSACEEBIAIYQEQAghARBCSACEEBIAIYQEQAghARBCSACEEBIAIYQEQAghARBCSACEEBIAIYQEQAghARBCSACEEBIAIYQEQAghARBCSACEEBIAIYQEQAghARBCSACEEBIAIYQEQAghARBCSACEEHklAIYSYhpmIdwUAMtYYhiMhloI9wRgOJYWLFbBhhD5RzSj7n+UXZlMByv5J+1E8LEaciFcEACDZSrncjSNLOfP/JfHaAtDAcmAEHmBsZkz/+FcyNmUhb+zhD/yXx6lqd/m7xGnA18vSYjCE4AIJ/MjJmHCFd8AS7mOWaRIYTYjAwbLcRyJoZVrWbzZPyuEyLsQwGDZlW8wqfu/wWIZw3c5mKe5i6YtmPUefBWAWi5iuSRAuL5QZ8oCohn6siP5JntusPlnMFhGcwwHUs5trO3zb0OMSpJYopyKx0Us1QwQzpo+QDUVmbECLyNfOM7n+DQlvUpDilou5FvUdT/cxljKGE403DWYvpk/KUQhmfFgsFgsrVQxNhN2kIndecvunM7IXp0WQwRLHefzlV4EootSYqHPYEiogkAUPBaDN2Dz9Ygzlb2ZToz3qKY0/YGAl4FHHcMZ7LpZNfSp4yKOwvYxJK20df97imbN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";

  // Finishes. Field = the coin's face, figure = the raised mark, rim = the raised edge ring.
  const FINISH = {
    black: {
      field: [0.030, 0.030, 0.034], figure: [0.97, 0.97, 0.98], rim: [0.90, 0.91, 0.93],
      metalField: 0.45, metalFigure: 0.32, glossField: 0.95, glossFigure: 0.78,
      amb: [0.16, 0.66], relief: 0.7, reed: 0.45, aoK: 0.5, brush: 0.08, gain: 1.25,
      flat: { field: "#0b0b0d", field2: "#2a2a2e", figure: "#f6f6f6", rim: "#e9eaee", rimDark: "#6e7078" },
    },
    white: {
      field: [0.93, 0.93, 0.94], figure: [0.035, 0.035, 0.04], rim: [0.90, 0.91, 0.93],
      metalField: 0.3, metalFigure: 0.45, glossField: 0.78, glossFigure: 0.95,
      amb: [0.66, 0.16], relief: -0.7, reed: 0.45, aoK: 0.40, brush: 0.10, gain: 1.25,
      flat: { field: "#f3f3f3", field2: "#c9c9cd", figure: "#111114", rim: "#e9eaee", rimDark: "#6e7078" },
    },
  };

  const VERT = "attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,0.,1.);}";
  // Ray-trace a short cylinder (the coin), then shade its faces from a height field: a raised
  // rim ring plus the figure, read from the mask (G = slightly blurred, B = widely blurred,
  // for the crease shadow around the figure).
  const FRAG = `
precision highp float;
varying vec2 vP;
uniform sampler2D uTex;
uniform float uYaw,uPx,uZoom;
uniform vec3 uField,uFigure,uRim;
uniform float uMetalField,uMetalFigure,uGlossField,uGlossFigure;
uniform vec2 uAmb;
uniform float uRelief,uReed,uAoK,uBrush,uGain;
const float R=1.0, T=0.085, TILT=-0.12;
mat3 rotX(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 rotY(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 env(vec3 d){
  float up=d.y*0.5+0.5;
  vec3 grad=mix(vec3(0.045),vec3(0.56),smoothstep(0.12,0.9,up));
  float k1=pow(max(dot(d,normalize(vec3(-0.35,0.72,0.55))),0.0),20.0)*3.4;
  float k2=pow(max(dot(d,normalize(vec3(0.85,0.15,0.38))),0.0),70.0)*1.25;
  float fl=pow(max(-d.y,0.0),3.0)*0.09;
  float strip=smoothstep(0.30,0.36,d.y)*(1.0-smoothstep(0.44,0.50,d.y))*smoothstep(-0.2,0.5,d.z)*1.5;
  float side=smoothstep(0.62,0.70,-d.x)*(1.0-smoothstep(0.80,0.88,-d.x))*smoothstep(-0.4,0.3,d.y)*0.8;
  return (grad+vec3(k1)+vec3(k2)+vec3(fl)+vec3(strip)+vec3(side))*uGain;
}
vec2 capUv(vec2 pl){return vec2(pl.x*0.5+0.5,0.5-pl.y*0.5);}
float figAt(vec2 uv){return texture2D(uTex,uv).g;}
// The figure's height: a crisp bevelled edge (G) on a body that swells toward its thickest
// parts (R, a medium blur), so the torso stands proud of the arms like a struck relief.
float figH(vec2 uv){vec4 t=texture2D(uTex,uv);return t.g*(0.42+0.58*t.r);}
float figWide(vec2 uv){return texture2D(uTex,uv).b;}
float heightAt(vec2 pl){
  float r=length(pl);
  float rim=smoothstep(0.855,0.915,r)*(1.0-smoothstep(0.962,0.998,r));
  float fig=figH(capUv(pl))*(1.0-smoothstep(0.80,0.90,r));
  return rim*0.55+uRelief*0.38*fig;
}
void main(){
  vec3 ro=vec3(0.,0.,3.0);
  vec3 rd=normalize(vec3(vP*uZoom,-1.0));
  mat3 Minv=rotY(-uYaw)*rotX(-TILT);
  mat3 M=rotX(TILT)*rotY(uYaw);
  vec3 o=Minv*ro,d=Minv*rd;
  float tBest=1e9;int face=0;
  if(abs(d.z)>1e-6){
    float t1=(T-o.z)/d.z;vec3 p1=o+d*t1;
    if(t1>0.0&&dot(p1.xy,p1.xy)<=R*R&&t1<tBest){tBest=t1;face=1;}
    float t2=(-T-o.z)/d.z;vec3 p2=o+d*t2;
    if(t2>0.0&&dot(p2.xy,p2.xy)<=R*R&&t2<tBest){tBest=t2;face=2;}
  }
  float a=dot(d.xy,d.xy);
  if(a>1e-8){
    float b=dot(o.xy,d.xy),c=dot(o.xy,o.xy)-R*R,disc=b*b-a*c;
    if(disc>0.0){float t=(-b-sqrt(disc))/a;vec3 p=o+d*t;if(t>0.0&&abs(p.z)<=T&&t<tBest){tBest=t;face=3;}}
  }
  if(face==0){gl_FragColor=vec4(0.);return;}
  vec3 p=o+d*tBest;
  vec3 nl;float m=0.0,rimM=0.0,brushV=0.0;
  if(face==3){
    nl=vec3(p.xy/R,0.0);
    float ang=atan(p.y,p.x);
    nl=normalize(nl+vec3(-p.y,p.x,0.)/R*uReed*0.35*sin(ang*140.0));
    rimM=1.0;
  }else{
    float s=(face==1)?1.0:-1.0;
    vec2 pl=vec2(p.x*s,p.y);
    float e=uPx;
    float hx=heightAt(pl+vec2(e,0.))-heightAt(pl-vec2(e,0.));
    float hy=heightAt(pl+vec2(0.,e))-heightAt(pl-vec2(0.,e));
    float K=0.10/e;
    nl=normalize(vec3(-hx*K*s,-hy*K,s));
    float r=length(pl);
    m=figAt(capUv(pl))*(1.0-smoothstep(0.80,0.90,r));
    rimM=smoothstep(0.855,0.915,r);
    float ang=atan(pl.y,pl.x);
    brushV=(hash(vec2(floor(r*430.0),floor(ang*5.0)))-0.5)*(1.0-m)*(1.0-rimM);
  }
  vec3 N=M*nl,V=-rd;
  vec3 tint=mix(mix(uField,uFigure,m),uRim,rimM);
  float metal=mix(mix(uMetalField,uMetalFigure,m),0.92,rimM);
  float amb=mix(mix(uAmb.x,uAmb.y,m),0.3,rimM);
  float gloss=mix(mix(uGlossField,uGlossFigure,m),0.8,rimM*0.4);
  gloss=clamp(gloss+brushV*uBrush*0.35,0.05,1.0);
  vec3 Rv=reflect(-V,N);
  float fres=pow(1.0-max(dot(N,V),0.0),5.0);
  vec3 envC=env(Rv)*(0.72+0.75*fres);
  vec3 L=normalize(vec3(-0.35,0.55,0.85));
  float ndl=max(dot(N,L),0.0);
  vec3 H=normalize(L+V);
  float spec=pow(max(dot(N,H),0.0),mix(24.0,240.0,gloss))*mix(0.4,1.6,gloss);
  float ao=1.0;
  if(face!=3){
    vec2 pl=vec2(p.x*((face==1)?1.0:-1.0),p.y);
    float fw=figWide(capUv(pl));
    float crease=(uRelief>0.0)?(fw*(1.0-m)):(m*(1.0-fw));
    ao=1.0-uAoK*clamp(crease*1.6,0.0,1.0);
  }
  vec3 col=tint*envC*metal+tint*(amb+0.55*ndl)*(1.0-metal)+spec*mix(vec3(1.0),tint,0.55);
  col*=ao;
  col+=brushV*uBrush*0.05;
  gl_FragColor=vec4(pow(col,vec3(0.9)),1.0);
}`;

  const reduced = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  let maskImg = null;
  function loadMask() {
    if (!maskImg) maskImg = new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = MASK; });
    return maskImg;
  }

  function boxBlur(src, w, h, r, passes) {
    let a = Float32Array.from(src), b = new Float32Array(a.length);
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < h; y++) {
        let acc = 0; const row = y * w;
        for (let x = -r; x <= r; x++) acc += a[row + Math.min(w - 1, Math.max(0, x))];
        for (let x = 0; x < w; x++) { b[row + x] = acc / (2 * r + 1); acc += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)]; }
      }
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let y = -r; y <= r; y++) acc += b[Math.min(h - 1, Math.max(0, y)) * w + x];
        for (let y = 0; y < h; y++) { a[y * w + x] = acc / (2 * r + 1); acc += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; }
      }
    }
    return a;
  }
  let texData = null;
  function texture(img) {
    if (texData) return texData;
    const S = 512, c = document.createElement("canvas"); c.width = c.height = S;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0, S, S);
    const px = x.getImageData(0, 0, S, S).data, fig = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) fig[i] = px[i * 4 + 3] / 255;
    const small = boxBlur(fig, S, S, 2, 1), mid = boxBlur(fig, S, S, 6, 3), wide = boxBlur(fig, S, S, 9, 3), out = new Uint8Array(S * S * 4);
    for (let i = 0; i < S * S; i++) { out[i * 4] = Math.round(mid[i] * 255); out[i * 4 + 1] = Math.round(small[i] * 255); out[i * 4 + 2] = Math.round(wide[i] * 255); out[i * 4 + 3] = 255; }
    return (texData = { data: out, size: S });
  }

  // A WebGL coin painter for one canvas; null when WebGL is not available.
  function glPainter(canvas, img, F) {
    const gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) return null;
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.warn("medallion:", gl.getShaderInfoLog(sh)); return null; }
      gl.attachShader(prog, sh);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aP");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = texture(img);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tex.size, tex.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, tex.data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    const U = (n) => gl.getUniformLocation(prog, n);
    gl.uniform1i(U("uTex"), 0); gl.uniform1f(U("uPx"), 1 / 512); gl.uniform1f(U("uZoom"), 0.37);
    gl.uniform3fv(U("uField"), F.field); gl.uniform3fv(U("uFigure"), F.figure); gl.uniform3fv(U("uRim"), F.rim);
    gl.uniform1f(U("uMetalField"), F.metalField); gl.uniform1f(U("uMetalFigure"), F.metalFigure);
    gl.uniform1f(U("uGlossField"), F.glossField); gl.uniform1f(U("uGlossFigure"), F.glossFigure);
    gl.uniform2fv(U("uAmb"), F.amb); gl.uniform1f(U("uRelief"), F.relief); gl.uniform1f(U("uReed"), F.reed);
    gl.uniform1f(U("uAoK"), F.aoK); gl.uniform1f(U("uBrush"), F.brush); gl.uniform1f(U("uGain"), F.gain);
    const uYaw = U("uYaw");
    return (yaw) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uYaw, yaw); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }

  // The fallback: a flat coin face (field, rim ring, figure) drawn once, then turned by
  // squeezing it horizontally, with its edge showing as it goes past side-on.
  function flatPainter(canvas, img, F) {
    const ctx = canvas.getContext("2d"), S = canvas.width, r = S * 0.45, c = F.flat;
    const face = document.createElement("canvas"); face.width = face.height = S;
    const f = face.getContext("2d");
    const g = f.createRadialGradient(S * 0.38, S * 0.32, r * 0.1, S / 2, S / 2, r);
    g.addColorStop(0, c.field2); g.addColorStop(1, c.field);
    f.fillStyle = g; f.beginPath(); f.arc(S / 2, S / 2, r, 0, 7); f.fill();
    const rg = f.createLinearGradient(0, S / 2 - r, 0, S / 2 + r);
    rg.addColorStop(0, c.rim); rg.addColorStop(0.5, c.rimDark); rg.addColorStop(1, c.rim);
    f.strokeStyle = rg; f.lineWidth = r * 0.1; f.beginPath(); f.arc(S / 2, S / 2, r * 0.94, 0, 7); f.stroke();
    const tint = document.createElement("canvas"); tint.width = tint.height = S;
    const t = tint.getContext("2d"); const k = 2 * r;   // the mask spans the whole face, as in the shader
    t.drawImage(img, S / 2 - k / 2, S / 2 - k / 2, k, k);
    t.globalCompositeOperation = "source-in"; t.fillStyle = c.figure; t.fillRect(0, 0, S, S);
    f.save(); f.beginPath(); f.arc(S / 2, S / 2, r * 0.86, 0, 7); f.clip(); f.drawImage(tint, 0, 0); f.restore();
    return (yaw) => {
      const k = Math.cos(yaw), e = Math.abs(Math.sin(yaw)) * r * 0.17;
      ctx.clearRect(0, 0, S, S);
      ctx.fillStyle = c.rimDark;
      ctx.beginPath(); ctx.ellipse(S / 2, S / 2, Math.max(1, Math.abs(k) * r + e), r, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(S / 2, S / 2); ctx.scale(Math.abs(k) < 0.02 ? 0.02 : k, 1); ctx.drawImage(face, -S / 2, -S / 2); ctx.restore();
    };
  }

  function painter(canvas, img, F, allowGL) {
    return (allowGL !== false && glPainter(canvas, img, F)) || flatPainter(canvas, img, F);
  }

  // One speed for every overlay, so the frame and the slates always turn alike.
  const TURN = 30;

  window.Medallion = {
    TURN,
    FINISHES: Object.keys(FINISH),
    async mount(canvas, opts) {
      opts = opts || {};
      const F = FINISH[opts.finish] || FINISH.black;
      const turn = opts.turn == null ? TURN : +opts.turn;
      const img = await loadMask();
      const paint = painter(canvas, img, F, opts.webgl);
      // A fixed start angle, then time-based, so every reload and every layer agrees.
      const start = performance.now(), yaw0 = opts.yaw == null ? 0 : opts.yaw;
      if (!turn || reduced) { paint(yaw0); return; }
      const w = 2 * Math.PI / turn;
      const frame = (now) => { paint(yaw0 + w * (now - start) / 1000); requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
    },
    async still(px, opts) {
      opts = opts || {};
      const F = FINISH[opts.finish] || FINISH.black;
      const img = await loadMask();
      const c = document.createElement("canvas"); c.width = c.height = px;
      painter(c, img, F, opts.webgl)(opts.yaw || 0);
      return c.toDataURL("image/png");
    },
  };
})();
