// What the slim frames share: nothing of them may reach far into the picture (the camera is what one looks at). Bands painted dot by dot
// along the edge, a tab for the church's name, lights that come round again after LOOP seconds.
'use strict';
const P = require('../newyear30/pen.js'), { TAU, LOOP, H, dice, lin, clamp, mix, ease, see, canvas, lay, memo } = P;
// noise: a table of 256 by 256 numbers, smooth between them; and the sum of finer and finer ones
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const table = (seed) => memo('table' + seed, () => { const q = dice(seed * 7919 + 13), a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = q(); return a; });
const noise = (L, x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), z = v * v * (3 - 2 * v), p = (j & 255) << 8, q = ((j + 1) & 255) << 8, a = i & 255, b = (i + 1) & 255, m = L[p | a] + (L[p | b] - L[p | a]) * s, n = L[q | a] + (L[q | b] - L[q | a]) * s; return m + (n - m) * z; };
const fbm = (L, x, y, o) => { let s = 0, a = .5, n = 0; while (o--) { s += a * noise(L, x, y); n += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / n; };
const smooth = (a, b, v) => ease((v - a) / (b - a));
const canvasR = (w, h) => { const c = canvas(w, h); c.x = c.getContext('2d', { willReadFrequently: true }); return c; };
const line = (g, p, closed, join) => { if (join !== false) g.beginPath(); p.forEach((v, i) => i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1])); if (closed) g.closePath(); };
const GOLD = ['#a87b2c', '#f7dfa3', '#c99a45', '#fbe6ae', '#b98a37'], gold = (g, a, b, c, d, st) => lin(g, a || 0, b || 0, c == null ? 1920 : c, d || 0, ...(st || GOLD));
const N = (t, n, o) => (((t / LOOP * n + (o || 0)) % 1) + 1) % 1;
const hump = (d, w) => Math.exp(-((d / w) ** 2)), near = (a, b) => { let d = a - b; d -= Math.round(d); return d; };
// the dots within reach of a line round the picture (in by i, corners of r): s how far along it (clockwise from the top left), d how far in from it, (u, v) which way in is
const band = (k, i, r, out, inn) => memo(['band', k, i, r, out, inn].join(), () => { const W = 1920 * k, HH = 1080 * k, id = [], S = [], D = [], U = [], V = [], w = 1920 - 2 * (i + r), h = 1080 - 2 * (i + r), q = H * r, L = 2 * (w + h) + 4 * q, a = i + r;
  for (let j = 0; j < HH; j++) for (let n = 0; n < W; n++) { const X = (n + .5) / k, Y = (j + .5) / k, qx = Math.abs(X - 960) - (960 - a), qy = Math.abs(Y - 540) - (540 - a), o = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; if (o > out || -o > inn) continue; let s, u, v;
    if (qx > 0 && qy > 0) { const R = X > 960, B = Y > 540, f = Math.atan2(qx, qy); u = R ? -Math.sin(f) : Math.sin(f); v = B ? -Math.cos(f) : Math.cos(f); s = !B && R ? w + f * r : R ? w + q + h + (H - f) * r : B ? 2 * w + 2 * q + h + f * r : 2 * w + 3 * q + 2 * h + (H - f) * r; }
    else if (qy > qx) { const B = Y > 540; u = 0; v = B ? -1 : 1; s = B ? w + 2 * q + h + (w - (X - a)) : X - a; } else { const R = X > 960; u = R ? -1 : 1; v = 0; s = R ? w + q + (Y - a) : 2 * w + 3 * q + h + (h - (Y - a)); }
    id.push((j * W + n) * 4); S.push(((s % L) + L) % L); D.push(-o); U.push(u); V.push(v); }
  return { L, n: id.length, id: Int32Array.from(id), s: Float32Array.from(S), d: Float32Array.from(D), u: Float32Array.from(U), v: Float32Array.from(V), w: W }; });
// f(n, put): the color of the n-th dot of the band; put(r, g, b, a)
const paint = (x, k, key, B, f) => { const c = memo('paint' + key + '@' + k, () => { const q = canvas(1920 * k, 1080 * k); q.x = q.getContext('2d', { willReadFrequently: true }); q.im = q.x.createImageData(q.width, q.height); return q; }), a = c.im.data; let i = 0; const put = (r, g, b, o) => { a[i] = r; a[i + 1] = g; a[i + 2] = b; a[i + 3] = o * 255; }; for (let n = 0; n < B.n; n++) { i = B.id[n]; a[i + 3] = 0; f(n, put); } c.x.putImageData(c.im, 0, 0); lay(x, k, c, 0, 0); };
// noise that comes again after p cells upward and q cells across (powers of two)
const pn = (T, x, y, q, p) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), z = v * v * (3 - 2 * v), J = (j & (p - 1)) << 8, K = ((j + 1) & (p - 1)) << 8, a = i & (q - 1), b = (i + 1) & (q - 1), m = T[J | a] + (T[J | b] - T[J | a]) * s, n = T[K | a] + (T[K | b] - T[K | a]) * s; return m + (n - m) * z; };
const ramp = (key, st, n) => memo('ramp' + key, () => { n = n || 512; const o = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const f = i / (n - 1); let j = 0; while (j < st.length - 2 && f > st[j + 1][0]) j++; const [a, c, p] = st[j], [b, e, q] = st[j + 1], v = clamp((f - a) / (b - a)), C = rgb(c), E = rgb(e); for (let m = 0; m < 3; m++) o[i * 4 + m] = mix(C[m], E[m], v); o[i * 4 + 3] = mix(p == null ? 1 : p, q == null ? 1 : q, v); } return o; });
// a dark edge under thin lights, so that they can be seen over a bright picture
const shade = (g, i, a, c) => { for (const [x0, y0, x1, y1, X, Y, W, HH] of [[0, 0, 0, i, 0, 0, 1920, i], [0, 1080, 0, 1080 - i, 0, 1080 - i, 1920, i], [0, 0, i, 0, 0, 0, i, 1080], [1920, 0, 1920 - i, 0, 1920 - i, 0, i, 1080]]) { g.fillStyle = P.lin(g, x0, y0, x1, y1, see(c || '#05070e', a), [.45, see(c || '#05070e', a * .55)], [1, see(c || '#05070e', 0)]); g.fillRect(X, Y, W, HH); } };
const brand = (X, Y, r, x, px, c, f, al) => ({ coin: [X, Y, r], name: [x, Y + 1, px, al || 'left', c, f] });
const shadow = (g, k, b, y, a, f) => { g.save(); g.shadowColor = 'rgba(2,4,10,' + a + ')'; g.shadowBlur = b * k; g.shadowOffsetY = y * k; f(); g.restore(); };
// a light on a line, thin and clear at both ends: path(a, b) draws the line from a to b; half its length h, middle c
const comet = (x, path, c, h, w, col, al, n) => { n = n || 26; x.lineCap = 'butt'; x.lineJoin = 'round'; for (let i = 0; i < n; i++) { const f = (i + 1) / n, z = h * (1 - ease(i / n) * .94); if (path(c - z, c + z) === false) continue; x.strokeStyle = see(col, 1 - (1 - al) ** (1.6 * f / n * 2)); x.lineWidth = w * (.25 + .75 * f); x.stroke(); } };
module.exports = { ...P, rgb, table, noise, fbm, smooth, canvasR, line, gold, comet, N, hump, near, band, paint, pn, ramp, shade, brand, shadow };
