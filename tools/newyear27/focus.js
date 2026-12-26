// A drawn layer, out of focus: the light round letters and gold. In full precision, not in 256 steps: the darkest of
// those would end in an edge on the screen, where the light has to go down to nothing.
'use strict';
module.exports = (src, r, canvas) => {
  const w = 960, h = 540, c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, n = Math.ceil(r * 3.5), g = []; let sum = 0; for (let i = -n; i <= n; i++) { const v = Math.exp(-i * i / (2 * r * r)) * (1 - i * i / ((n + 1) * (n + 1))); g.push(v); sum += v; } for (let i = 0; i < g.length; i++) g[i] /= sum;
  let a = new Float32Array(w * h * 4); for (let i = 0; i < a.length; i += 4) { const q = d[i + 3] / 255; a[i] = d[i] / 255 * q; a[i + 1] = d[i + 1] / 255 * q; a[i + 2] = d[i + 2] / 255 * q; a[i + 3] = q; }
  // along every line, then down every column; outside there is nothing
  const pass = (from, len, step, lines, next) => { const to = new Float32Array(from.length); for (let l = 0; l < lines; l++) for (let i = 0; i < len; i++) { const o = l * next + i * step, lo = Math.max(-n, -i), hi = Math.min(n, len - 1 - i); let p = 0, q = 0, s = 0, t = 0; for (let k = lo; k <= hi; k++) { const v = g[k + n], j = o + k * step; p += from[j] * v; q += from[j + 1] * v; s += from[j + 2] * v; t += from[j + 3] * v; } to[o] = p; to[o + 1] = q; to[o + 2] = s; to[o + 3] = t; } return to; };
  a = pass(a, w, 4, h, w * 4); a = pass(a, h, w * 4, w, 4); return { f32: a, w, h };
};
