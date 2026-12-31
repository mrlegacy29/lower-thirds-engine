// The art of the pack "Bake Off" (overlays/bake-off): a thin cream line round the picture with a bite out of two corners,
// the cookies that sit in them, and plates that come out from behind the largest one. Made for New Year's Eve 2026, to go
// with the church's award slides: their navy, their cream, their eight cookies.
//
// Everything is drawn with a canvas, in dots of a 1920 by 1080 screen; render.js says how large a dot is.
'use strict';
const TAU = Math.PI * 2, NAVY = '#0f1e40', NAVY2 = '#17295a', CREAM = '#fff7db', GOLD = '#ffd98a';
const LOOP = 20, STILL = 6;
// the large cookie at the bottom left: middle, radius, and which way its bite is. The plates stand against it
const BIG = { x: 196, y: 930, r: 112, t: 0, turn: .2, bite: -Math.PI * .52 };
// a plate begins behind that cookie; foot: where it ends at the bottom. m: room round it in its file, for the shadow and the cookie in its bite
const LEFT = 262, FOOT = 1018, M = 64, LOW = 42;
const SIZE = { plate: [1396, 206], song: [1180, 150], picture: [1040, 620], winner: [1120, 176] };
// as in tools/render-pieces.js, which cannot be asked from here: it starts to draw when it is loaded in a window (the test holds them side by side)
const SHAPES = { wide: [960, 540], standard: [800, 600], ultra: [1120, 480] }, NAME = { w: 560, h: 66, r: 48, m: 22, x: 118, right: 30 };
const METAL = { gold: { id: 'gold', name: 'Gold', n: '1', c: ['#fff3c4', '#f2c14e', '#a86e12', '#ffe08a'], ink: '#ffd76a' }, silver: { id: 'silver', name: 'Silver', n: '2', c: ['#ffffff', '#c3ccd8', '#6d7888', '#eef3f9'], ink: '#dfe7f1' }, bronze: { id: 'bronze', name: 'Bronze', n: '3', c: ['#ffe0c2', '#d98f55', '#7d431c', '#f3b988'], ink: '#f0ac78' } };
// one row of numbers for each thing that is thrown about, always the same ones
const dice = (n) => () => { n = (n * 48271) % 2147483647; return n / 2147483647; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };

/* ---- the cookies: eight of them, each in a square of 768 with a radius of 340 ---- */
let ATLAS = null;
function atlas() {
  if (ATLAS) return ATLAS; const R = dice(11), out = []; let x;
  const disc = (r, f) => { x.fillStyle = f; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); };
  const base = (d, rim, sp) => { disc(340, rim); const g = x.createRadialGradient(-90, -110, 40, 0, 0, 330); g.addColorStop(0, d[0]); g.addColorStop(1, d[1]); disc(318, g); for (let i = 0; i < 70; i++) { const a = R() * 7, r = Math.sqrt(R()) * 300; x.fillStyle = sp; x.globalAlpha = .10 + .16 * R(); x.beginPath(); x.ellipse(Math.cos(a) * r, Math.sin(a) * r, 4 + R() * 9, 3 + R() * 6, a, 0, 7); x.fill(); } x.globalAlpha = 1; };
  const TAN = [['#e9b577', '#d99c5c'], '#b87940', '#a9672f'], pts = [[-.38, -.63], [.03, -.38], [.50, -.33], [-.55, -.08], [0, 0], [-.20, .18], [.29, .37], [-.17, .64], [.62, .12], [-.60, .40]];
  const chip = (X, Y, r, a, b, h) => { x.fillStyle = 'rgba(60,25,10,.28)'; x.beginPath(); x.arc(X + 3, Y + 7, r + 3, 0, 7); x.fill(); const g = x.createRadialGradient(X - r * .3, Y - r * .35, 2, X, Y, r); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); x.fillStyle = h; x.beginPath(); x.arc(X - r * .34, Y - r * .38, r * .20, 0, 7); x.fill(); };
  const frost = (c1, c2, pal) => { base(...TAN); const sh = (k, oy) => { x.beginPath(); for (let i = 0; i <= 360; i++) { const a = i / 360 * TAU, r = (250 + 18 * Math.sin(a * 9) + 5 * Math.sin(a * 4 + 1)) * k; x.lineTo(Math.cos(a) * r, Math.sin(a) * r + oy); } x.closePath(); }; x.fillStyle = 'rgba(110,55,20,.35)'; sh(1.015, 8); x.fill(); const g = x.createRadialGradient(-80, -100, 20, 0, 0, 280); g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; sh(1, 0); x.fill();
    const put = []; for (let k = 0; k < 900 && put.length < 26; k++) { const a = R() * 7, r = Math.sqrt(R()) * 198, p = [Math.cos(a) * r, Math.sin(a) * r]; if (put.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 54)) put.push(p); }
    put.forEach((p, i) => { x.save(); x.translate(...p); x.rotate(R() * 3.14); x.lineCap = 'round'; x.lineWidth = 14; x.strokeStyle = 'rgba(60,20,50,.20)'; x.beginPath(); x.moveTo(-15, 4); x.lineTo(15, 4); x.stroke(); x.strokeStyle = pal[i % pal.length]; x.beginPath(); x.moveTo(-15, 0); x.lineTo(15, 0); x.stroke(); x.lineWidth = 3.5; x.strokeStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.moveTo(-12, -3); x.lineTo(11, -3); x.stroke(); x.restore(); });
    x.strokeStyle = 'rgba(255,255,255,.60)'; x.lineWidth = 11; x.lineCap = 'round'; x.beginPath(); x.arc(0, 0, 217, 3.35, 4.45); x.stroke(); };
  const cell = (f) => { const c = canvas(768, 768); x = c.getContext('2d'); x.translate(384, 384); f(); out.push(c); };
  cell(() => { base(...TAN); pts.forEach((p) => chip(p[0] * 330, p[1] * 330, 33, '#5d352a', '#331a17', 'rgba(255,255,255,.55)')); });
  cell(() => { base(...TAN); const star = (k, oy) => { const v = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = (i & 1 ? 142 : 300) * k; v.push([Math.cos(a) * r, Math.sin(a) * r + oy]); } x.lineJoin = 'round'; x.lineWidth = 36; x.beginPath(); v.forEach((p) => x.lineTo(...p)); x.closePath(); x.fill(); x.stroke(); }; x.fillStyle = x.strokeStyle = 'rgba(110,55,20,.32)'; star(.90, 9); const g = x.createRadialGradient(-50, -70, 20, 0, 0, 290); g.addColorStop(0, '#fff6c6'); g.addColorStop(1, '#f6dd85'); x.fillStyle = x.strokeStyle = g; star(.90, 0); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * .4; chip(Math.cos(a) * 176, Math.sin(a) * 176, 17, '#ffffff', '#dfe9ff', '#fff'); } });
  cell(() => frost('#fff4bd', '#f3da80', ['#ff4f8b', '#38b6e8', '#ffffff', '#4fc27a', '#ff9640']));
  cell(() => { base(['#6b4038', '#4b2a26'], '#341b1a', '#2a1413'); pts.forEach((p) => chip(p[0] * 330, p[1] * 330, 34, '#ffffff', '#ddd2c6', '#fff')); });
  cell(() => { base(...TAN); x.save(); x.rotate(.12); x.lineCap = 'round'; for (const [o, c, w] of [[5, 'rgba(255,225,175,.55)', 13], [0, '#a86a35', 15]]) { x.strokeStyle = c; x.lineWidth = w; for (let i = -2; i <= 2; i++) { const L = Math.sqrt(270 * 270 - (i * 88) ** 2) * .92; x.beginPath(); x.moveTo(i * 88 + o, -L + o); x.lineTo(i * 88 + o, L + o); x.moveTo(-L + o, i * 88 + o); x.lineTo(L + o, i * 88 + o); x.stroke(); } } x.restore(); });
  cell(() => frost('#f79be0', '#dc6fca', ['#ffffff', '#ffd23f', '#38b6e8', '#4fc27a', '#ff3d77']));
  cell(() => frost('#7fdcff', '#3fb4e6', ['#ff4f8b', '#ffd23f', '#ffffff', '#4fc27a', '#ff9640']));
  cell(() => frost('#ffffff', '#e4eefb', ['#ff4f8b', '#ffd23f', '#38b6e8', '#4fc27a', '#a06be0']));
  return ATLAS = out;
}

/* ---- a bite: three tooth marks on the side it comes from (a, seen from the middle of what is bitten) ---- */
// how: how far the mouth is in, 0 to 1. grow: a little more or less all round
const mouth = (cx, cy, r, a, how, grow) => { const f = how == null ? 1 : how, g = grow || 0, d = r * (.98 + (1 - f) * .72), R = r * .62, X = cx + Math.cos(a) * d, Y = cy + Math.sin(a) * d, b = a + Math.PI, l = [[X, Y, R * .86 + g]]; for (let j = -1; j <= 1; j++) { const t = b + j * .74; l.push([X + Math.cos(t) * R * .66, Y + Math.sin(t) * R * .66, R * .40 + g]); } return l; };
const cut = (x, l) => { x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; for (const [a, b, r] of l) if (r > 0) { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); } x.restore(); };
const crumb = (x, X, Y, z, R, dark) => { x.save(); x.translate(X, Y); x.rotate(R() * 6); x.fillStyle = dark ? '#6b4038' : R() < .6 ? '#e6b06f' : '#c98d4c'; x.beginPath(); for (let v = 0; v < 7; v++) { const p = v / 7 * TAU, f = z * (.75 + .5 * R()); x.lineTo(Math.cos(p) * f, Math.sin(p) * f * .8); } x.closePath(); x.fill(); x.restore(); };
// one cookie. bites: [[side, how far in], ...]; size: of the whole of it, 1 as large as r; sh: its shadow
function cookie(x, k, t, X, Y, r, turn, bites, size, sh) {
  const s = size == null ? 1 : size; if (s <= .01) return; r *= s; const W = Math.ceil(r * 2.3 * k), layer = () => { const c = canvas(W, W), g = c.getContext('2d'); g.setTransform(k, 0, 0, k, W / 2, W / 2); return [c, g]; }, [c, g] = layer(), z = r / 340 * 768; g.imageSmoothingQuality = 'high';
  const L = (bites || []).filter((b) => b[1] > 0);
  if (L.length) { g.fillStyle = t === 3 ? '#5b372f' : '#f3c98b'; g.beginPath(); g.arc(0, 0, r - .5, 0, TAU); g.fill(); L.forEach((b) => cut(g, mouth(0, 0, r, b[0], b[1]))); const [d, h] = layer(); h.imageSmoothingQuality = 'high'; h.save(); h.rotate(turn || 0); h.drawImage(atlas()[t], -z / 2, -z / 2, z, z); h.restore(); L.forEach((b) => cut(h, mouth(0, 0, r, b[0], b[1], r * .034))); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(d, 0, 0); }
  else { g.rotate(turn || 0); g.drawImage(atlas()[t], -z / 2, -z / 2, z, z); }
  x.save(); if (sh !== false) { x.shadowColor = 'rgba(4,8,22,.45)'; x.shadowBlur = r * .16 * k; x.shadowOffsetY = r * .06 * k; } x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(c, Math.round(X * k - W / 2), Math.round(Y * k - W / 2)); x.restore();
}
const crumbs = (x, X, Y, r, a, seed, n, far) => { const R = dice(seed); for (let i = 0; i < n; i++) { const q = a + (R() - .5) * 1.2, l = r * (.72 + R() * (far || .62)); crumb(x, X + Math.cos(q) * l, Y + Math.sin(q) * l, r * (.022 + R() * .045), R); } };

/* ---- the frame ---- */
const rr = (x, X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };
const ease = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); }, back = (v) => { v = Math.max(0, Math.min(1, v)); const c = 1.4; return 1 + (c + 1) * (v - 1) ** 3 + c * (v - 1) ** 2; };
// the line, open where the cookies are
function line(x, k) { const c = canvas(1920 * k, 1080 * k), g = c.getContext('2d'); g.scale(k, k); const m = 34, w = 4.5; g.strokeStyle = CREAM; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(1640, m); g.lineTo(m + 26, m); g.arcTo(m, m, m, m + 26, 26); g.lineTo(m, 806); g.moveTo(326, 1080 - m); g.lineTo(1920 - m - 26, 1080 - m); g.arcTo(1920 - m, 1080 - m, 1920 - m, 1080 - m - 26, 26); g.lineTo(1920 - m, 288); g.stroke(); x.save(); x.shadowColor = 'rgba(4,8,22,.55)'; x.shadowBlur = 9 * k; x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(c, 0, 0); x.restore(); }
// the pink one at the top is eaten in three bites, then there is a new one. When: seconds of the twenty
const SIDES = [Math.PI * .78, Math.PI * .47, Math.PI * 1.10], WHEN = [2.6, 8.2, 12.6], GONE = 16.2;
function frame(x, k, t) {
  if (!x.line) { x.line = canvas(1920 * k, 1080 * k); line(x.line.getContext('2d'), k); x.still = canvas(1920 * k, 1080 * k); const g = x.still.getContext('2d'); g.scale(k, k); cookie(g, k, BIG.t, BIG.x, BIG.y, BIG.r, BIG.turn, [[BIG.bite, 1]]); crumbs(g, BIG.x, BIG.y, BIG.r, BIG.bite, 21, 9); }
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 1920 * k, 1080 * k); x.drawImage(x.line, 0, 0); x.drawImage(x.still, 0, 0); x.setTransform(k, 0, 0, k, 0, 0); const T = t / LOOP * TAU, sway = (n, p) => Math.sin(T * n + p);
  // round it, at the bottom left
  cookie(x, k, 5, 84, 858, 42, T, null); cookie(x, k, 2, 92, 1004, 56, .6 - T, null);
  // the top right
  const P = [1804, 112, 82], out = ease((t - GONE) / .5), fresh = back((t - GONE - .7) / .7), whole = t > GONE + .6, bites = whole ? [] : SIDES.map((a, i) => [a, ease((t - WHEN[i]) / .55)]);
  if (!whole) { cookie(x, k, 5, P[0], P[1], P[2], .3 + .05 * sway(1, 0), bites, 1 - out); SIDES.forEach((a, i) => { const u = t - WHEN[i] - .25; if (u > 0 && u < 1.5) { const R = dice(31 + i); x.save(); x.globalAlpha = 1 - ease((u - .8) / .7); for (let n = 0; n < 7; n++) { const q = a + (R() - .5) * 1.1, v = 40 + R() * 70, l = P[2] * (.7 + .2 * R()); crumb(x, P[0] + Math.cos(q) * (l + v * u), P[1] + Math.sin(q) * (l + v * u * .5) + 95 * u * u, 2 + R() * 3.2, R); } x.restore(); } }); }
  else cookie(x, k, 5, P[0], P[1], P[2], .3 + .05 * sway(1, 0), null, Math.max(0, fresh));
  cookie(x, k, 0, 1682, 74, 37, 1 + T, null); cookie(x, k, 6, 1862, 236, 40, .2 - T, null);
}

/* ---- the plates ---- */
// where the large cookie covers it: the plate ends there, two dots under its edge, so that it fits whichever of the two lies on top
const behind = (x, L, T) => { x.save(); x.globalCompositeOperation = 'destination-out'; const c = canvas(400, 400), g = c.getContext('2d'); g.translate(200, 200); g.fillStyle = '#000'; g.beginPath(); g.arc(0, 0, BIG.r - 2.5, 0, TAU); g.fill(); cut(g, mouth(0, 0, BIG.r, BIG.bite, 1, 3)); x.drawImage(c, BIG.x - L - 200, BIG.y - T - 200); x.restore(); };
// w by h dots with a margin round it: M, and LOW for a low plate (the app takes the panel to begin in the upper fifth of the file when it makes a plate wider). Z: the margin of the piece that is being drawn.
// o: line (its color, or [colors] for metal), hug: it stands behind the large cookie, bite: the size of the one at its top right, kid: the cookie in it
let Z = M;
function panel(k, w, h, o) {
  Z = o.hug ? LOW : M; const E = Z, W = (w + 2 * E) * k, H = (h + 2 * E) * k, mk = () => { const c = canvas(W, H), g = c.getContext('2d'); g.scale(k, k); g.translate(E, E); return [c, g]; }, r = o.r || 18, l = o.line || CREAM, lw = o.lw || 3, q = o.bite || 0, B = q ? [[w - q * .10, q * .02, q * .86], ...[-1, 0, 1].map((j) => { const t = Math.PI * .75 + j * .74; return [w - q * .10 + Math.cos(t) * q * .66, q * .02 + Math.sin(t) * q * .66, q * .40]; })] : [];
  const [a, g] = mk(); const G = Array.isArray(l) ? (() => { const n = g.createLinearGradient(0, 0, w, h); [0, .3, .62, 1].forEach((s, i) => n.addColorStop(s, l[i])); return n; })() : l; g.fillStyle = G; rr(g, 0, 0, w, h, r); g.fill(); if (q) cut(g, B);
  const [b, f] = mk(), N = f.createLinearGradient(0, 0, 0, h); N.addColorStop(0, NAVY2); N.addColorStop(.75, NAVY); N.addColorStop(1, NAVY); f.fillStyle = N; rr(f, lw, lw, w - 2 * lw, h - 2 * lw, r - lw); f.fill(); if (q) cut(f, B.map(([X, Y, R]) => [X, Y, R + lw])); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(b, 0, 0); g.setTransform(k, 0, 0, k, E * k, E * k);
  if (o.on) o.on(g, w, h);
  if (o.hug) { const T = FOOT - h; g.save(); g.globalCompositeOperation = 'source-atop'; const s = g.createRadialGradient(BIG.x - LEFT, BIG.y - T + 7, BIG.r - 6, BIG.x - LEFT, BIG.y - T + 7, BIG.r + 26); s.addColorStop(0, 'rgba(3,7,20,.55)'); s.addColorStop(.35, 'rgba(3,7,20,.26)'); s.addColorStop(1, 'rgba(3,7,20,0)'); g.fillStyle = s; g.fillRect(-E, -E, w + 2 * E, h + 2 * E); g.restore(); behind(g, LEFT, T); }
  const [c, x] = mk(); if (o.under) o.under(x, w, h); x.save(); x.shadowColor = 'rgba(3,7,20,.50)'; x.shadowBlur = 24 * k; x.shadowOffsetY = 7 * k; x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(a, 0, 0); x.restore(); if (o.hug) behind(x, LEFT, FOOT - h); if (o.over) o.over(x, w, h); return c;
}
// cookie() counts from the corner of the file
const on = (k, x, t, X, Y, r, turn, bites) => { cookie(x, k, t, X + Z, Y + Z, r, turn, bites); };
const plates = {
  plate: (k) => panel(k, ...SIZE.plate, { hug: true, bite: 92, over: (x, w) => on(k, x, 6, w - 6, 2, 34, .4) }),
  song: (k) => panel(k, ...SIZE.song, { hug: true, bite: 78, over: (x, w) => on(k, x, 6, w - 4, 0, 29, .4) }),
  picture: (k) => panel(k, ...SIZE.picture, { r: 20, under: (x, w, h) => { on(k, x, 5, w - 14, 10, 62, .3); on(k, x, 0, w - 92, -10, 38, 1); on(k, x, 6, w + 14, 86, 34, .2); on(k, x, 0, 16, h - 8, 58, .2); on(k, x, 2, 92, h + 12, 36, .6); } }),
};
// the medal: a cookie of metal, with its number
function medal(x, m, X, Y, r) {
  x.save(); x.translate(X, Y); const shape = (R) => { x.beginPath(); for (let i = 0; i <= 360; i++) { const a = i / 360 * TAU, q = R * (1 + .035 * Math.sin(a * 14)); x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); }, g = (R, c, n) => { const l = x.createLinearGradient(-R * .7, -R, R * .7, R); c.forEach((v, i) => l.addColorStop(n[i], v)); return l; };
  x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 12 * x.getTransform().a; x.shadowOffsetY = 3 * x.getTransform().a; x.fillStyle = g(r, [m.c[0], m.c[1], m.c[2], m.c[3]], [0, .38, .72, 1]); shape(r); x.fill(); x.restore(); x.fillStyle = g(r * .8, [m.c[2], m.c[1], m.c[0]], [0, .55, 1]); x.beginPath(); x.arc(0, 0, r * .82, 0, TAU); x.fill(); x.fillStyle = g(r * .76, [m.c[3], m.c[1], m.c[2]], [0, .55, 1]); x.beginPath(); x.arc(0, 0, r * .76, 0, TAU); x.fill();
  x.font = '800 ' + r * 1.08 + 'px "LTE M"'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; const q = x.measureText(m.n), y = (q.actualBoundingBoxAscent - q.actualBoundingBoxDescent) / 2, dx = (q.actualBoundingBoxLeft - q.actualBoundingBoxRight) / 2; x.fillStyle = 'rgba(255,255,255,.55)'; x.fillText(m.n, dx, y + r * .026); x.fillStyle = m.id === 'bronze' ? '#4a2208' : m.id === 'gold' ? '#5c3a02' : '#2b3442'; x.fillText(m.n, dx, y); x.restore();
}
const winner = (k, m) => panel(k, ...SIZE.winner, { hug: true, line: m.c, lw: 4, bite: 82, over: (x, w, h) => { medal(x, m, 102, h / 2, 46); on(k, x, 6, w - 4, 0, 30, .4); } });
// a frame for a small camera: open in the middle. Its opening: [left, top, right, bottom, how round] in dots of the file
const BAR = 13; const camera = (k, w, h) => { const c = panel(k, w + 2 * BAR, h + 2 * BAR, { r: 24, on: (g) => { g.save(); g.globalCompositeOperation = 'destination-out'; rr(g, BAR, BAR, w, h, 13); g.fill(); g.restore(); } }), x = c.getContext('2d'); x.setTransform(k, 0, 0, k, M * k, M * k); x.save(); x.globalCompositeOperation = 'destination-out'; rr(x, BAR, BAR, w, h, 13); x.fill(); x.restore();
  const W = w + 2 * BAR, H = h + 2 * BAR; on(k, x, 5, W - 10, 12, 50, .3, [[Math.PI * .78, 1]]); on(k, x, 0, W - 78, -4, 27, 1); on(k, x, 6, W + 8, 78, 27, .2); on(k, x, 0, 12, H - 10, 50, .2, [[-Math.PI * .40, 1]]); on(k, x, 2, 76, H + 6, 29, .6); return { c, win: [M + BAR - 1.5, M + BAR - 1.5, M + BAR - 1.5, M + BAR - 1.5].map((v) => Math.round(v * k)).concat(Math.round(12 * k)) }; };
// the plate for the church's name, with a seat for the medallion (N: tools/render-pieces.js, NAME)
const nameplate = (k, N) => { const W = N.w + 2 * N.m, H = 2 * N.r + 16 + 2 * N.m, c = canvas(W * k, H * k), x = c.getContext('2d'), cx = N.m + N.r + 4, cy = H / 2; x.scale(k, k); const bar = (o) => { rr(x, cx + o, cy - N.h / 2 + o, W - N.m - cx - 2 * o, N.h - 2 * o, 33 - o); }, ring = (r, f) => { x.fillStyle = f; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); };
  x.save(); x.shadowColor = 'rgba(3,7,20,.5)'; x.shadowBlur = 14 * k; x.shadowOffsetY = 4 * k; x.fillStyle = CREAM; bar(0); x.fill(); ring(N.r + 3, CREAM); x.restore(); x.fillStyle = CREAM; bar(0); x.fill(); x.fillStyle = NAVY; bar(2.5); x.fill(); ring(N.r + 3, CREAM); ring(N.r + .5, NAVY); return c; };
module.exports = { SHAPES, NAME, LOOP, STILL, LEFT, FOOT, M, LOW, SIZE, METAL, BIG, NAVY, NAVY2, CREAM, GOLD, frame, plates, winner, camera, nameplate };
