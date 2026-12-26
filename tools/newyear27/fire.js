/* Fireworks as they really burn: every star flies out, slows in the air, falls, and leaves its light behind it.
   All of it worked out from the time, nothing remembered. show: [when, x, y, kind, color, size, color it turns to] */
(function () {
  'use strict';
  const { rnd, TAU } = window.NYE, cache = new Map();
  const KIND = {
    willow: { n: 118, v: 262, k: 1.25, g: 62, life: 4.2, tail: 1.5, seg: 15, w: 1.15, hot: 1.0, glit: .75, spread: .30 },
    palm: { n: 17, v: 300, k: 1.15, g: 95, life: 3.0, tail: 1.05, seg: 14, w: 2.3, hot: 1.5, glit: .35, spread: .22 },
    mum: { n: 128, v: 300, k: 1.75, g: 46, life: 2.3, tail: .46, seg: 7, w: 1.25, hot: 1.25, glit: 0, spread: .10 },
    peony: { n: 150, v: 310, k: 1.95, g: 42, life: 1.9, tail: .13, seg: 2, w: 1.75, hot: 1.9, glit: 0, spread: .06 },
    strobe: { n: 130, v: 270, k: 1.8, g: 34, life: 3.0, tail: .05, seg: 1, w: 1.5, hot: 2.2, glit: 0, spread: .9, blink: 1 },
    ring: { n: 58, v: 290, k: 1.6, g: 40, life: 1.9, tail: .20, seg: 3, w: 1.6, hot: 1.7, glit: 0, spread: .02, flat: 1 }
  };
  function stars(kind, seed) { const id = kind + seed; if (cache.has(id)) return cache.get(id); const K = KIND[kind], r = rnd(seed * 7919 + 13), a = [], tilt = r() * TAU, lean = .30 + .5 * r();
    for (let i = 0; i < K.n; i++) { let x, y, z; if (K.flat) { const q = i / K.n * TAU, c = Math.cos(q), s = Math.sin(q) * lean; x = c * Math.cos(tilt) - s * Math.sin(tilt); y = c * Math.sin(tilt) + s * Math.cos(tilt); z = 0; } else { z = 1 - 2 * (i + .5) / K.n; const q = i * 2.399963 + r() * .5, m = Math.sqrt(1 - z * z); x = Math.cos(q) * m; y = Math.sin(q) * m; }
      const v = 1 - K.spread * r(); a.push({ x: x * v, y: y * v, l: .72 + .28 * r(), p: r() * 50, z }); } cache.set(id, a); return a; }
  const hash = (a) => { const s = Math.sin(a * 127.1) * 43758.5453; return s - Math.floor(s); };
  // draws one shell, a seconds after it broke
  function shell(line, s, a, seed, gain) { const [, X, Y, kind, c, size, c2] = s, K = KIND[kind]; if (a < 0 || a > K.life * 1.05) return; const v = K.v * size, k = K.k, g = K.g * size, list = stars(kind, seed);
    const at = (st, t) => { const e = (1 - Math.exp(-k * t)) / k; return [X + st.x * v * e, Y + st.y * v * e + g * (t - e) / k]; };
    if (a < .30) { const f = (1 - a / .30) ** 2 * gain; line(X, Y, X, Y, 26 * size, 5 * f, 4.4 * f, 3.6 * f); line(X, Y, X, Y, 7 * size, 30 * f, 28 * f, 25 * f); }
    for (const st of list) { const L = K.life * st.l; if (a > L + K.tail) continue; const t1 = Math.min(a, L), out = Math.min(1, Math.max(0, (L - a) / (L * .42) + (a > L ? 0 : 0)));
      for (let j = 0; j < K.seg; j++) { const ta = a - j * K.tail / K.seg, tb = ta - K.tail / K.seg; if (ta <= 0) break; if (tb > L) continue; const u = Math.min(ta, t1), w = Math.max(0, tb); if (u <= w) continue; const p = at(st, u), q = at(st, w), age = j / K.seg, drift = K.tail > .4 ? age * age * K.tail * g * .22 : 0;
        let b = K.hot * gain * (1 - age) ** 1.7 * (.16 + .84 * (kind === 'willow' ? Math.min(1, Math.max(0, (L - u) / (L * .5))) ** .8 : out)); if (K.glit) b *= 1 - K.glit * hash(st.p + Math.floor(u * 26) + j * 3.7) * Math.min(1, u * 1.2); if (K.blink) b *= a < .35 ? 1 : hash(st.p * 3.1 + Math.floor(a * 11)) > .70 ? 2.4 : .05; if (j === 0 && K.seg > 1) b *= 1.6; if (b < .012) continue;
        const m = c2 ? Math.min(1, Math.max(0, (u / L - .34) * 5)) : 0, r = c[0] + (c2 ? (c2[0] - c[0]) * m : 0), G = c[1] + (c2 ? (c2[1] - c[1]) * m : 0), B = c[2] + (c2 ? (c2[2] - c[2]) * m : 0), hot = Math.max(0, 1 - u * 3.2) * .8, far = .70 + .30 * st.z; line(q[0], q[1] + drift, p[0], p[1] + drift, K.w * (1 - .55 * age) * (.8 + .25 * size), (r + hot) * b * far, (G + hot * .9) * b * far, (B + hot * .7) * b * far); } } }
  // the climb: a spark with a short tail
  function climb(line, s, a, from, gain) { if (a < 0 || a > 1.15) return; const [, X, Y] = s, y = (t) => from + (Y - from) * (1 - (1 - t / 1.15) ** 2), x = (t) => X + 14 * Math.sin(t * 5 + X) * (1 - t / 1.15); for (let j = 0; j < 9; j++) { const t = a - j * .024; if (t < .02) break; const b = (1 - j / 9) ** 2 * 1.3 * gain * (.5 + .5 * hash(j + Math.floor(a * 30) * 1.7)); line(x(t), y(t), x(t - .02), y(t - .02), 1.3, b, b * .72, b * .36); } }
  /* the whole show at time t, going round every loop seconds. lamps: how brightly it shines on what is to the left and to the right */
  function show(line, list, t, loop, o) { const L = [0, 0, 0], R = [0, 0, 0], gain = (o && o.gain) || 1, from = (o && o.from) || 1080; list.forEach((s, i) => { let a = ((t - s[0]) % loop + loop) % loop; climb(line, s, a > loop - 1.15 ? a - loop + 1.15 : -1, from, gain); shell(line, s, a, i + 1, gain); const life = KIND[s[3]].life; if (a < life) { const f = (Math.exp(-a * 7) * 2.2 + Math.min(1, a * 6) * Math.max(0, 1 - a / life) ** 1.6) * s[5] * s[5] * gain, side = Math.min(1, Math.max(0, s[1] / 1920)), c = s[6] && a > life * .4 ? s[6] : s[4]; for (let k = 0; k < 3; k++) { L[k] += c[k] * f * (1 - side); R[k] += c[k] * f * side; } } }); return { L, R }; }
  window.NYE.fire = { show, shell, climb, KIND, hash };
})();
