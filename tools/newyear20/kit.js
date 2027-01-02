// What the twenty frames of the pack "New Year's 2027, Set 2" (tools/newyear20) share: the colors and lines, the plates, the frames for
// a small camera. Everything is drawn with a canvas, in dots of a 1920 by 1080 screen (k: how large a dot is), and everything that moves
// is a function of the time alone and the same again after LOOP seconds, so a film of it has no seam.
'use strict';
const TAU = Math.PI * 2, LOOP = 16, FPS = 30, STILL = 6;
// low: the room round a low plate in its file (the app takes the panel to begin in the upper fifth of the file when it makes one wider)
const M = 64, LOW = 42, SIZE = { plate: [1396, 206], song: [1180, 150], lower: [860, 150], picture: [1040, 585] };
// as in tools/render-pieces.js, which cannot be asked from here: it starts to draw when it is loaded in a window (the test holds them side by side)
const SHAPES = { wide: [960, 540], standard: [800, 600], ultra: [1120, 480] }, NAME = { w: 560, h: 66, r: 48, m: 22, x: 118, right: 30 };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const dice = (n) => () => { n = (n * 48271) % 2147483647; return n / 2147483647; };
const clamp = (v, a, b) => Math.max(a == null ? 0 : a, Math.min(b == null ? 1 : b, v)), mix = (a, b, f) => a + (b - a) * f, ease = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, back = (v) => { v = clamp(v); const c = 1.5; return 1 + (c + 1) * (v - 1) ** 3 + c * (v - 1) ** 2; };
// n times round in a loop, from -1 to 1; from 0 to 1; and how far a moment lies past a, in seconds, round the end
const wave = (t, n, p) => Math.sin(t / LOOP * TAU * n + (p || 0)), beat = (t, n, p) => .5 + .5 * wave(t, n, p), since = (t, a) => ((t - a) % LOOP + LOOP) % LOOP;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const tint = (a, b, f) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => mix(v, q[i], f))); }, see = (c, a) => { const [r, g, b] = rgb(c); return 'rgba(' + r + ',' + g + ',' + b + ',' + clamp(a).toFixed(3) + ')'; };
const rr = (x, X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); }, disc = (x, X, Y, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(X, Y, Math.max(0, r), 0, TAU); x.fill(); };
const poly = (x, pts, f) => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); if (f) { x.fillStyle = f; x.fill(); } };
const at = (x, X, Y, turn, s, f) => { x.save(); x.translate(X, Y); if (turn) x.rotate(turn); if (s != null && s !== 1) x.scale(s, s); f(x); x.restore(); };
const lin = (x, a, b, c, d, ...st) => { const g = x.createLinearGradient(a, b, c, d); st.forEach((v, i) => g.addColorStop(Array.isArray(v) ? v[0] : i / (st.length - 1), Array.isArray(v) ? v[1] : v)); return g; };
const rad = (x, X, Y, r, ...st) => { const g = x.createRadialGradient(X, Y, 0, X, Y, r); st.forEach((v, i) => g.addColorStop(Array.isArray(v) ? v[0] : i / (st.length - 1), Array.isArray(v) ? v[1] : v)); return g; };
// a soft light
const glow = (x, X, Y, r, c, a) => { if (a <= .003 || r <= 0) return; x.fillStyle = rad(x, X, Y, r, [0, see(c, a)], [.25, see(c, a * .55)], [.6, see(c, a * .14)], [1, see(c, 0)]); x.fillRect(X - r, Y - r, 2 * r, 2 * r); };
// a star of four points (n: more), pinched in the middle
const star = (x, X, Y, r, f, turn, n, pinch) => { n = n || 4; const q = pinch || .16; at(x, X, Y, turn || 0, 1, () => { x.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * TAU - Math.PI / 2, b = a + Math.PI / n, c = a + TAU / n; if (!i) x.moveTo(Math.cos(a) * r, Math.sin(a) * r); x.quadraticCurveTo(Math.cos(b) * r * q * .55, Math.sin(b) * r * q * .55, Math.cos(c) * r, Math.sin(c) * r); } x.closePath(); x.fillStyle = f; x.fill(); }); };
const star5 = (x, r, inner) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i & 1 ? r * (inner || .45) : r; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); };
// drawn once, with a shade under it, and laid down every time after that
const kept = new Map(), once = (key, k, w, h, f) => { const n = key + '@' + k; let c = kept.get(n); if (!c) { c = canvas(w * k, h * k); const g = c.getContext('2d'); g.scale(k, k); f(g); kept.set(n, c); } return c; };
const lay = (x, k, c, X, Y) => { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(c, X * k, Y * k); x.restore(); };
const shaded = (key, k, w, h, f, o) => once(key + ':s', k, w, h, (g) => { const a = canvas(w * k, h * k), b = a.getContext('2d'); b.scale(k, k); f(b); g.save(); g.shadowColor = (o && o.c) || 'rgba(4,6,16,.5)'; g.shadowBlur = ((o && o.b) || 9) * k; g.shadowOffsetY = ((o && o.y) || 2) * k; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(a, 0, 0); g.restore(); });
// a line with places left open: a list of the ways it goes, each [[x, y], ...] with round corners of r
const lines = (g, ways, c, w, r) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; for (const p of ways) { g.beginPath(); g.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) g.arcTo(...p[i], ...p[i + 1], r || 0); g.lineTo(...p[p.length - 1]); g.stroke(); } };
// a point on the border of a rectangle, f of the way round from its top left, as the clock goes: [x, y, which way]
const round = (X, Y, w, h, f) => { const L = 2 * (w + h); let d = ((f % 1) + 1) % 1 * L; if (d < w) return [X + d, Y, 0]; d -= w; if (d < h) return [X + w, Y + d, Math.PI / 2]; d -= h; if (d < w) return [X + w - d, Y + h, Math.PI]; d -= w; return [X, Y + h - d, -Math.PI / 2]; };

/* ---- the plates ----
   A plate is a panel with a line round it, and a light that runs along the line in the film. s: how it is made (D.plate):
     r: how round (or how much is cut off a corner), kind: line | double | step | cut | tab | under | top | soft, lw
   D.dress(g, w, h, hole): a pattern on the panel, if the design has one. The app stretches a plate between its ends: what has a shape belongs within 56 dots of one */
const BARE = ['soft', 'tab', 'under', 'top'];
function shape(x, w, h, r, kind, i) { i = i || 0; const X = i, Y = i, W = w - 2 * i, H = h - 2 * i; if (kind === 'step') { const n = Math.max(2, 13 - i * .4); poly(x, [[X + n, Y], [X + W - n, Y], [X + W - n, Y + n], [X + W, Y + n], [X + W, Y + H - n], [X + W - n, Y + H - n], [X + W - n, Y + H], [X + n, Y + H], [X + n, Y + H - n], [X, Y + H - n], [X, Y + n], [X + n, Y + n]]); } else if (kind === 'cut') { const n = Math.max(2, r - i * .586); poly(x, [[X + n, Y], [X + W - n, Y], [X + W, Y + n], [X + W, Y + H - n], [X + W - n, Y + H], [X + n, Y + H], [X, Y + H - n], [X, Y + n]]); } else rr(x, X, Y, W, H, Math.max(0, r - i)); }
function body(k, D, w, h, E, t, o) {
  const s = D.plate, r = s.r, kind = s.kind, W = w + 2 * E, H = h + 2 * E, key = [D.id, w, h, E, o && o.hole ? 1 : 0].join();
  const base = once(key + ':base', k, W, H, (g) => { const a = canvas(W * k, H * k), b = a.getContext('2d'); b.scale(k, k); b.translate(E, E); const lw = s.lw == null ? 3 : s.lw, bare = BARE.includes(kind);
    if (!bare) { shape(b, w, h, r, kind); b.fillStyle = Array.isArray(D.line) ? lin(b, 0, 0, w, h, ...D.line) : D.line; b.fill(); }
    shape(b, w, h, r, kind, bare ? 0 : lw); b.fillStyle = lin(b, 0, 0, 0, h, D.bar2, [.72, D.bar], [1, D.bar]); b.fill();
    if (D.dress) { b.save(); shape(b, w, h, r, kind, bare ? 0 : lw); b.clip(); D.dress(b, w, h, !!(o && o.hole), k); b.restore(); }
    if (kind === 'double' || kind === 'step' || kind === 'cut') { shape(b, w, h, r, kind, lw + 6); b.strokeStyle = see(Array.isArray(D.line) ? D.line[0] : D.line, .75); b.lineWidth = 1.3; b.stroke(); }
    if (kind === 'tab') { b.save(); shape(b, w, h, r, kind); b.clip(); b.fillStyle = D.acc; b.fillRect(w - 10, 0, 10, h); b.restore(); }
    if (kind === 'top') { b.save(); shape(b, w, h, r, kind); b.clip(); b.fillStyle = D.acc; b.fillRect(0, 0, w, 12); b.restore(); }
    if (kind === 'under') { b.save(); shape(b, w, h, r, kind); b.clip(); b.fillStyle = D.acc; b.fillRect(0, h - 6, w, 6); b.restore(); }
    if (o && o.hole) { b.save(); b.globalCompositeOperation = 'destination-out'; rr(b, o.hole[0], o.hole[1], w - 2 * o.hole[0], h - 2 * o.hole[1], o.hole[2]); b.fill(); b.restore(); }
    g.save(); g.shadowColor = 'rgba(4,6,16,.46)'; g.shadowBlur = 24 * k; g.shadowOffsetY = 7 * k; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(a, 0, 0); g.restore();
    if (o && o.hole) { g.save(); g.translate(E, E); g.globalCompositeOperation = 'destination-out'; rr(g, o.hole[0], o.hole[1], w - 2 * o.hole[0], h - 2 * o.hole[1], o.hole[2]); g.fill(); g.restore(); } });
  const c = canvas(W * k, H * k), x = c.getContext('2d', { willReadFrequently: true }); c.x = x; return { c, x, base, W, H, E, k, t, w, h };
}
// the light along the line: two of them, half way round from each other
function gleam(P, D, t) { const { x, w, h, k, E } = P, s = D.plate; if (t == null) return; const c = canvas(P.W * k, P.H * k), g = c.getContext('2d'); g.scale(k, k); g.translate(E, E); const bare = BARE.includes(s.kind);
  if (s.kind === 'under' || s.kind === 'soft') { const X = mix(-.15, 1.15, (t / LOOP * 2) % 1) * w; g.save(); shape(g, w, h, s.r, s.kind); g.clip(); g.fillStyle = rad(g, X, h - 3, 150, see(D.shine || '#ffffff', .95), see(D.shine || '#ffffff', 0)); g.fillRect(X - 160, h - (s.kind === 'under' ? 6 : 3), 320, 6); g.restore(); }
  else if (s.kind === 'top') { const X = mix(-.15, 1.15, (t / LOOP * 2) % 1) * w; g.save(); shape(g, w, h, s.r, s.kind); g.clip(); g.fillStyle = rad(g, X, 6, 150, see('#ffffff', .7), see('#ffffff', 0)); g.fillRect(X - 160, 0, 320, 12); g.restore(); }
  else if (s.kind === 'tab') { const Y = mix(-.4, 1.4, (t / LOOP * 2) % 1) * h; g.save(); shape(g, w, h, s.r, s.kind); g.clip(); g.fillStyle = rad(g, w - 5, Y, 60, see('#ffffff', .9), see('#ffffff', 0)); g.fillRect(w - 10, Y - 70, 10, 140); g.restore(); }
  else for (const o of [0, .5]) { const [X, Y] = round(0, 0, w, h, t / LOOP + o); g.fillStyle = rad(g, X, Y, 130, see(D.shine || '#ffffff', 1), see(D.shine || '#ffffff', .55), see(D.shine || '#ffffff', 0)); g.fillRect(X - 130, Y - 130, 260, 260); }
  if (!bare) { g.globalCompositeOperation = 'destination-in'; const m = once([D.id, w, h, E, 'ring'].join(), k, P.W, P.H, (b) => { b.translate(E, E); shape(b, w, h, s.r, s.kind); b.fill(); b.globalCompositeOperation = 'destination-out'; shape(b, w, h, s.r, s.kind, s.lw || 3); b.fill(); }); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(m, 0, 0); }
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = .85; x.drawImage(c, 0, 0); x.restore(); }
const open = (P) => { const { x, c, k, E, base } = P; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.drawImage(base, 0, 0); x.setTransform(k, 0, 0, k, E * k, E * k); };
// a picture has square corners: where one stands inside, much less is cut off or rounded than on a plate with words
const near = (D) => { const p = D.plate, r = p.kind === 'cut' ? 12 : p.r > 40 ? 36 : p.r; return r === p.r ? D : { ...D, plate: { ...p, r } }; };
// t: a moment of the film; none: the still, without the light on the line
// (the app puts a picture in all that has the plate's own color: a card of that color says rim, a line round it that keeps the picture out)
function plate(k, D, kind, t) { if (kind === 'picture') D = near(D); const [w, h] = SIZE[kind], E = kind === 'picture' ? M : LOW, P = body(k, D, w, h, E, t); open(P); gleam(P, D, t); const u = t == null ? STILL : t, s = kind === 'plate' ? 34 : kind === 'picture' ? 46 : 28; if (kind === 'picture') { D.charm(P.x, w + 2, 0, s, u, k, true); D.charm(P.x, 0, h + 2, s * .8, u + 3, k, true); } else D.charm(P.x, w - 10, 6, s, u, k); return P.c; }
// a frame for a small camera: open in the middle. win: its opening, [left, top, right, bottom, how round] in dots of the file
const BAR = 13;
function camera(k, D, w, h, t) { D = near(D); const round = D.plate.kind === 'step' ? 4 : D.plate.r > 30 ? D.plate.r - BAR : Math.min(13, D.plate.r), P = body(k, D, w + 2 * BAR, h + 2 * BAR, M, t, { hole: [BAR, BAR, round] }); open(P); gleam(P, D, t); const u = t == null ? STILL : t; D.charm(P.x, w + 2 * BAR - 14, 14, 42, u, k); D.charm(P.x, 16, h + 2 * BAR - 14, 36, u + 3, k); return { c: P.c, win: [0, 0, 0, 0].map(() => Math.round((M + BAR - 1.5) * k)).concat(Math.round(Math.max(3, round - 1) * k)) }; }
// the plate for the church's name, with a seat for the medallion
function nameplate(k, D, t) { const N = NAME, W = N.w + 2 * N.m, H = 2 * N.r + 16 + 2 * N.m, cx = N.m + N.r + 4, cy = H / 2, line = Array.isArray(D.line) ? D.line[0] : D.line, bar = (x, o) => rr(x, cx + o, cy - N.h / 2 + o, W - N.m - cx - 2 * o, N.h - 2 * o, 33 - o);
  const base = once(D.id + ':name', k, W, H, (x) => { x.save(); x.shadowColor = 'rgba(4,6,16,.5)'; x.shadowBlur = 14 * k; x.shadowOffsetY = 4 * k; bar(x, 0); x.fillStyle = line; x.fill(); disc(x, cx, cy, N.r + 3, line); x.restore(); bar(x, 0); x.fillStyle = line; x.fill(); bar(x, 2.5); x.fillStyle = D.bar; x.fill(); disc(x, cx, cy, N.r + 3, line); disc(x, cx, cy, N.r + .5, D.bar); });
  const c = canvas(W * k, H * k), x = c.getContext('2d', { willReadFrequently: true }); c.x = x; x.drawImage(base, 0, 0); if (t != null) { x.scale(k, k); const X = mix(-.1, 1.1, (t / LOOP * 2) % 1) * W; x.save(); x.beginPath(); x.roundRect(cx, cy - N.h / 2, W - N.m - cx, N.h, 33); x.roundRect(cx + 2.5, cy - N.h / 2 + 2.5, W - N.m - cx - 5, N.h - 5, 30.5); x.arc(cx, cy, N.r + 3, 0, TAU); x.arc(cx, cy, N.r + .5, 0, TAU); x.clip('evenodd'); x.fillStyle = rad(x, X, cy, 110, see(D.shine || '#ffffff', .95), see(D.shine || '#ffffff', 0)); x.globalCompositeOperation = 'source-atop'; x.fillRect(X - 110, 0, 220, H); x.restore(); } return c; }
module.exports = { TAU, LOOP, FPS, STILL, M, LOW, SIZE, SHAPES, NAME, canvas, dice, clamp, mix, ease, back, wave, beat, since, tint, see, rr, disc, poly, at, lin, rad, glow, star, star5, once, lay, shaded, lines, round, plate, camera, nameplate, FOOT: 1018 };
