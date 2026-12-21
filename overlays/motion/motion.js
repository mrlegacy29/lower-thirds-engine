/* Motion overlays - the engine every page in this pack shares.

   Each page draws one see-through 1920x1080 canvas as a pure function of time: Motion.run(draw)
   calls draw(ctx, t) for every frame, where t is seconds into the loop. Every particle's place
   is worked out from t alone (no state carried from frame to frame), and every motion repeats
   exactly after LOOP seconds, so:
     - the rendered videos loop seamlessly: the frame after the last one IS the first one;
     - the page in OBS shows exactly what the video shows (same seed, same flakes);
     - a slow or busy PC drops frames but never drifts.

   How a particle can wander freely and still come back on cue: its life is cut into PASSES.
     fall(): it crosses the screen (falling or rising) k whole times per loop, so its speed is
             k * span / LOOP. Each pass starts above the screen (or below), where nobody sees
             it, so within a pass anything goes - sway, spin, wind - and each pass can start
             somewhere new (Motion.rnd(i, slot, pass)).
     life(): it fades in, lives, and fades out k whole times per loop; same idea, for things
             that drift slowly or hover (fireflies, dust, fog).

   URL settings every page takes (the page's own are listed in its header):
     speed : 0.5 = half speed ... 2 = double (default 1)
     loop  : seconds before it repeats (default 30, as the videos)
     seed  : another whole number gives another arrangement of the same effect
   No network, no libraries: one canvas, light enough for an OBS browser source.
*/
(function () {
  'use strict';
  const W = 1920, H = 1080;
  const q = new URLSearchParams(location.search);
  // Every URL setting the page reads, and what it accepts (test/motion_pack_test.js checks the
  // choices pack.json offers against it).
  const used = {};
  const num = (k, d, lo, hi) => { used[k] = { num: [lo, hi], def: d }; const v = parseFloat(q.get(k)); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
  const pick = (k, list, d) => { used[k] = { pick: list.slice(), def: d }; const v = q.get(k); return v != null && list.indexOf(v) >= 0 ? v : d; };
  const LOOP = num('loop', 30, 5, 600);
  const SPEED = num('speed', 1, 0.25, 4);
  const SEED = Math.round(num('seed', 1, 0, 2147483646));

  // A hash, not a sequence: the same (a, b, c) always gives the same number in [0, 1), so a
  // particle's looks never depend on drawing order or on frames dropped.
  function fmix(h) { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }
  function rnd(a, b, c) {
    let h = fmix((SEED ^ 0x9e3779b9) | 0);
    h = fmix((h + Math.imul(a | 0, 0x9e3779b1)) | 0);
    h = fmix((h ^ Math.imul(((b | 0) + 0x7f4a7c15) | 0, 0x85ebca77)) | 0);
    h = fmix((h + Math.imul(((c | 0) + 0x165667b1) | 0, 0xc2b2ae3d)) | 0);
    return h / 4294967296;
  }
  const lerp = (a, b, x) => a + (b - a) * x;
  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const ss = (e0, e1, x) => { const u = clamp((x - e0) / (e1 - e0), 0, 1); return u * u * (3 - 2 * u); };
  // 1 in the middle of a life, easing to 0 at both ends (a = fade-in share, b = fade-out share)
  const fade = (f, a, b) => ss(0, a, f) * (1 - ss(1 - (b == null ? a : b), 1, f));
  const TAU = Math.PI * 2;

  // A particle crossing the screen at `speed` px/s, `margin` px beyond each edge so it is
  // wholly out of sight when a pass begins and ends. A speed too slow to cross in one loop is
  // raised to the slowest that does (span / LOOP); a page wanting slower uses life().
  //   p    : which pass (0..k-1) - seeds where this pass starts
  //   f    : how far through the pass, 0..1
  //   age  : seconds since the pass began
  //   d    : distance travelled, from -margin: d is the y of a falling particle (H - d rising)
  //   v, span : the speed it really goes, and the length of a pass (>= H + 2 * margin)
  function fall(i, t, speed, margin, salt) {
    const span0 = H + 2 * margin;
    const k = Math.max(1, Math.floor(speed * LOOP / span0 + 1e-9));
    const span = Math.max(span0, speed * LOOP / k);
    const v = k * span / LOOP;
    const u = rnd(i, 7001, salt | 0) * k + t * v / span;
    const n = Math.floor(u), f = u - n;
    return { p: ((n % k) + k) % k, f, age: f * span / v, d: f * span - margin, v, k, span };
  }
  // A particle that lives about `len` seconds (a whole number of lives per loop), then is born
  // again elsewhere. With n given, n particles share the cycle evenly (each one's phase is
  // its own slice of it), so as many are fading in as out and the screen never pulses.
  function life(i, t, len, salt, n) {
    const k = Math.max(1, Math.round(LOOP / len)), l = LOOP / k;
    const ph = n ? (i + 0.15 + 0.7 * rnd(i, 7002, salt | 0)) / n : rnd(i, 7002, salt | 0);
    const u = ph + t / l;
    const m = Math.floor(u), f = u - m;
    return { p: ((m % k) + k) % k, f, age: f * l, len: l, k };
  }
  // A smooth wander (sum of sines) for within a pass: a different path for every (i, pass).
  function wander(i, p, age, amp, rate, salt) {
    let x = 0, y = 0;
    for (let j = 0; j < 3; j++) {
      const s = (salt | 0) + j * 31;
      const w = rate * (0.55 + 0.9 * rnd(i, 500 + s, p)) * (1 + j * 0.7);
      const a = amp / (1 + j * 1.3);
      x += a * Math.sin(w * age + TAU * rnd(i, 501 + s, p));
      y += a * 0.7 * Math.sin(w * 0.83 * age + TAU * rnd(i, 502 + s, p));
    }
    return { x, y };
  }

  // Off-screen canvases for sprites, drawn once and stamped many times.
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function sprite(w, h, paint) { const c = canvas(w, h); paint(c.getContext('2d'), c.width, c.height); return c; }
  // A round glow: stops are [[0..1, 'rgba(...)'], ...] from the centre out; r = sprite radius
  function glow(r, stops) {
    return sprite(r * 2, r * 2, (x, w) => {
      const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      for (const s of stops) g.addColorStop(s[0], s[1]);
      x.fillStyle = g; x.fillRect(0, 0, w, w);
    });
  }
  // The same sprite, softened (for things near the camera, out of focus)
  function blurred(src, px) {
    const pad = Math.ceil(px * 2.5);
    const c = canvas(src.width + pad * 2, src.height + pad * 2);
    const x = c.getContext('2d'); x.filter = 'blur(' + px + 'px)'; x.drawImage(src, pad, pad);
    c.pad = pad; return c;
  }
  // Stamp a sprite centred at (x, y), `size` px across (its longer side), turned by `rot`,
  // squashed to `sy` along its own y (a tilt), at `alpha`.
  function stamp(ctx, spr, x, y, size, rot, sy, alpha) {
    if (alpha <= 0.002) return;
    const s = size / Math.max(spr.width - 2 * (spr.pad || 0), spr.height - 2 * (spr.pad || 0));
    const c = Math.cos(rot || 0) * s, n = Math.sin(rot || 0) * s, k = sy == null ? 1 : sy;
    ctx.setTransform(c, n, -n * k, c * k, x, y);
    ctx.globalAlpha = alpha > 1 ? 1 : alpha;
    ctx.drawImage(spr, -spr.width / 2, -spr.height / 2);
  }

  // Stamp a flat thing (a flake, a leaf) tumbling in 3-D: it spins by `spin` in its own plane,
  // and that plane is tipped about the screen axis at `axis`, so it looks `k` as tall (0..1;
  // negative shows its back). `size` px across, as stamp().
  function tumble(ctx, spr, x, y, size, spin, axis, k, alpha) {
    if (alpha <= 0.002) return;
    const s = size / Math.max(spr.width - 2 * (spr.pad || 0), spr.height - 2 * (spr.pad || 0));
    const ca = Math.cos(axis), sa = Math.sin(axis), cb = Math.cos(spin - axis), sb = Math.sin(spin - axis);
    // R(axis) . diag(s, s*k) . R(spin - axis)
    const a = s * (ca * cb - sa * k * sb), b = s * (sa * cb + ca * k * sb);
    const c = s * (-ca * sb - sa * k * cb), d = s * (-sa * sb + ca * k * cb);
    ctx.setTransform(a, b, c, d, x, y);
    ctx.globalAlpha = alpha > 1 ? 1 : alpha;
    ctx.drawImage(spr, -spr.width / 2, -spr.height / 2);
  }

  // Value noise and fractal noise, for fog and cloud textures (built once, at load).
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const a = rnd(xi, yi, s), b = rnd(xi + 1, yi, s), c = rnd(xi, yi + 1, s), d = rnd(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, oct, s) {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let o = 0; o < oct; o++) {
      // each octave turned a little, so the lattice never lines up into a grid
      const a = o * 0.9, cx = Math.cos(a), sx = Math.sin(a);
      sum += amp * vnoise((x * cx - y * sx) * f + o * 13.7, (x * sx + y * cx) * f - o * 7.1, (s | 0) + o * 101);
      norm += amp; amp *= 0.5; f *= 2.07;
    }
    return sum / norm;
  }

  // Draws the page: draw(ctx, t) with t in seconds; a fresh, clear canvas every frame.
  function run(draw) {
    const c = canvas(W, H); c.id = 'motion'; document.body.appendChild(c);
    const ctx = c.getContext('2d');
    const paint = (t) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
      ctx.clearRect(0, 0, W, H);
      draw(ctx, t);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    };
    const tick = (now) => { paint(((now / 1000) * SPEED) % LOOP); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    // For the renderer (tools/render-motion-media.js): how long one loop is, and a check that
    // the picture at the end of the loop is the picture at its start (the seam can't show).
    window.__motion = {
      loop: LOOP / SPEED,
      paint,
      seam() {
        paint(0); const a = ctx.getImageData(0, 0, W, H).data;
        paint(LOOP); const b = ctx.getImageData(0, 0, W, H).data;
        let max = 0, diff = 0, lit = 0;
        for (let j = 3; j < a.length; j += 4) {
          if (a[j]) lit++;
          let m = 0;
          for (let k = -3; k <= 0; k++) { const d = Math.abs(a[j + k] - b[j + k]); if (d > m) m = d; }
          if (m > 2) diff++;
          if (m > max) max = m;
        }
        return { max, diff, lit };
      },
    };
  }

  window.Motion = { W, H, TAU, LOOP, SPEED, SEED, q, used, num, pick, rnd, lerp, clamp, ss, fade, fall, life, wander,
    canvas, sprite, glow, blurred, stamp, tumble, vnoise, fbm, run };
})();
