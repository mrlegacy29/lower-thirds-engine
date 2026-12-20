/*
  Fireworks and confetti for the New Year's pack, drawn on one canvas so they cost OBS very
  little. Used by midnight.html (at midnight), celebrate.html (a see-through layer) and the
  slates' celebration. Keep it next to the pages.

    NYFireworks.mount(canvas, {
      palette:  ["#f6d98a", "#ffffff", "#8fb0ff"],   // spark colours (a colourway's own)
      confetti: ["#e6c46a", "#ffffff", ...],          // paper colours ([] = no confetti)
      amount:   1,          // 0.25 - 3: how busy the sky is
      burst:    "loop",     // loop: keeps going; once: one salvo, the confetti settles, done
      rockets:  true,       // false: confetti only
      seed:     12345,      // the same seed draws the same show (the media renderer uses it)
      open:     true,       // start with a bang: shells already bursting and paper in the air
    }) -> { fire(n), stop() }

  Rockets rise from below the screen with a fading trail and break into one of five shells:
  peony (a round burst), willow (long drooping gold), ring, crossette (sparks that split) and
  glitter (crackling white). Sparks fall under gravity, slow in the air and twinkle out.
  Confetti flutters down, turning as it falls. prefers-reduced-motion draws one still scene.
  There are never more than ~2600 sparks and 420 pieces of paper at once.
*/
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NYFireworks = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const TAU = Math.PI * 2;
  const MAX_SPARKS = 2600, MAX_PAPER = 420;

  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const hex = (c) => { const m = String(c).replace("#", ""); const n = parseInt(m.length === 3 ? m.replace(/./g, "$&$&") : m, 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;
  const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function mount(canvas, opts) {
    const o = Object.assign({ palette: ["#f6d98a", "#ffffff", "#8fb0ff"], confetti: ["#e6c46a", "#ffffff", "#9fb4ff", "#f3e1a6"],
      amount: 1, burst: "loop", rockets: true, open: true, seed: (Date.now() & 0xffff) + 1 }, opts || {});
    if (o.seed == null) o.seed = (Date.now() & 0xffff) + 1;
    const ctx = canvas.getContext && canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;
    const R = rng(o.seed), rand = (a, b) => a + (b - a) * R(), pick = (a) => a[Math.floor(R() * a.length)];
    const amount = Math.max(0.25, Math.min(3, +o.amount || 1));
    const pal = o.palette.map(hex), paperCols = (o.confetti || []).map(hex);
    const gold = hex("#ffd27a"), white = [255, 255, 255];
    const rockets = [], sparks = [], paper = [];
    let stopped = false, t = 0, nextLaunch = 0.2, salvo = o.burst === "once" ? Math.round(9 * amount) : Infinity;
    let paperDue = 0, onceEnds = o.burst === "once" ? 7.5 : Infinity;
    // The opening: a few shells breaking at once across the sky (no climb to wait for).
    const nOpen = o.open && o.rockets ? Math.max(2, Math.round(4 * amount)) : 0;
    const opening = Array.from({ length: nOpen }, (_, i) => ({
      at: i * 0.22, x: W * (0.15 + 0.7 * (i + 0.5) / nOpen) + rand(-60, 60), y: H * rand(0.16, 0.36) }));

    function launch() {
      const x = rand(W * 0.12, W * 0.88), apex = rand(H * 0.12, H * 0.42);
      // Rise speed that reaches the apex under gravity g: v = sqrt(2 g h) (about 1.5 s up).
      const g = 520, h = H + 20 - apex;
      rockets.push({ x, y: H + 20, vx: rand(-40, 40), vy: -Math.sqrt(2 * g * h), g, col: pick(pal),
        kind: pick(["peony", "peony", "willow", "ring", "crossette", "glitter"]), trail: [] });
    }
    function spark(x, y, vx, vy, col, life, opt) {
      if (sparks.length >= MAX_SPARKS) return;
      sparks.push(Object.assign({ x, y, vx, vy, col, life, age: 0, drag: 1.6, g: 90, size: 3, tw: R() < 0.35, split: false, tail: 0 }, opt));
    }
    function explode(r) {
      const n = Math.round(rand(70, 110) * Math.min(1.4, 0.7 + amount * 0.3)), col = r.col, col2 = pick(pal);
      const speed = rand(300, 440);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(-0.04, 0.04);
        if (r.kind === "ring") {
          spark(r.x, r.y, Math.cos(a) * speed, Math.sin(a) * speed * 0.62, col, rand(1.3, 1.8), { size: 2.4 });
        } else if (r.kind === "willow") {
          const s = speed * Math.sqrt(R()) * 0.85;
          spark(r.x, r.y, Math.cos(a) * s, Math.sin(a) * s, gold, rand(2.6, 3.4), { drag: 2.2, g: 60, size: 1.8, tail: 1, tw: false });
        } else if (r.kind === "crossette") {
          if (i % 6) continue;
          spark(r.x, r.y, Math.cos(a) * speed * 0.8, Math.sin(a) * speed * 0.8, col, rand(0.7, 0.9), { split: true, size: 2.6 });
        } else if (r.kind === "glitter") {
          const s = speed * Math.sqrt(R());
          spark(r.x, r.y, Math.cos(a) * s, Math.sin(a) * s, white, rand(1.4, 2.2), { tw: true, size: 1.7 });
        } else {
          const s = speed * (0.55 + 0.45 * Math.sqrt(R()));
          spark(r.x, r.y, Math.cos(a) * s, Math.sin(a) * s, i % 3 ? col : col2, rand(1.2, 1.9), {});
        }
      }
      // A bright flash at the heart of the shell.
      spark(r.x, r.y, 0, 0, white, 0.18, { size: 26, g: 0, flash: true });
    }
    function addPaper(top) {
      if (!paperCols.length || paper.length >= MAX_PAPER) return;
      paper.push({ x: rand(-20, W + 20), y: top ? rand(-H * 0.6, -10) : rand(-H, H), vy: rand(70, 140), vx: rand(-20, 20),
        w: rand(9, 15), h: rand(5, 9), a: rand(0, TAU), spin: rand(-4, 4), flip: rand(0, TAU), flipV: rand(3, 8),
        sway: rand(0, TAU), col: pick(paperCols), curl: R() < 0.25 });
    }

    function step(dt) {
      t += dt;
      while (opening.length && opening[0].at <= t) {
        const p = opening.shift();
        explode({ x: p.x, y: p.y, col: pick(pal), kind: pick(["peony", "peony", "ring", "glitter", "willow"]) });
      }
      if (o.rockets) {
        nextLaunch -= dt;
        if (nextLaunch <= 0 && salvo > 0) {
          launch(); salvo--;
          nextLaunch = o.burst === "once" ? rand(0.18, 0.45) : rand(0.5, 1.3) / amount;
          if (R() < 0.25 * amount && salvo > 0) { launch(); salvo--; }
        }
      }
      // Confetti: a shower at the start (already in the air when it opens), then a steady
      // flutter (loop) or none (once).
      if (o.open && t === dt) for (let i = 0; i < 150 * amount; i++) { addPaper(false); const p = paper[paper.length - 1]; if (p) p.y = rand(-H * 0.4, H * 0.3); }
      paperDue += dt * (t < 2.5 ? 120 : o.burst === "once" ? 0 : 26) * amount;
      while (paperDue >= 1) { addPaper(true); paperDue--; }

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.trail.push([r.x, r.y]); if (r.trail.length > 10) r.trail.shift();
        r.vy += r.g * dt; r.x += r.vx * dt; r.y += r.vy * dt;
        if (r.vy >= -30) { explode(r); rockets.splice(i, 1); }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.age += dt;
        if (s.age >= s.life) {
          if (s.split) for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.6; spark(s.x, s.y, Math.cos(a) * 110 + s.vx * 0.2, Math.sin(a) * 110 + s.vy * 0.2, s.col, rand(0.6, 0.9), { size: 1.9 }); }
          sparks.splice(i, 1); continue;
        }
        const k = Math.exp(-s.drag * dt);
        s.px = s.x; s.py = s.y;
        s.vx *= k; s.vy = s.vy * k + s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      }
      for (let i = paper.length - 1; i >= 0; i--) {
        const p = paper[i];
        p.sway += dt * 1.6; p.flip += p.flipV * dt; p.a += p.spin * dt;
        p.x += (p.vx + Math.sin(p.sway) * 40) * dt; p.y += p.vy * dt;
        if (p.y > H + 30) paper.splice(i, 1);
      }
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      for (const r of rockets) {
        for (let j = 0; j < r.trail.length; j++) {
          const [x, y] = r.trail[j], a = (j + 1) / r.trail.length;
          ctx.fillStyle = rgba(gold, 0.5 * a); ctx.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
        }
        ctx.fillStyle = rgba(white, 0.95); ctx.beginPath(); ctx.arc(r.x, r.y, 2.4, 0, TAU); ctx.fill();
      }
      for (const s of sparks) {
        const life = 1 - s.age / s.life;
        let a = Math.min(1, life * 1.6);
        if (s.tw) a *= 0.45 + 0.55 * Math.abs(Math.sin(s.age * 24 + s.x));
        if (s.flash) {
          const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.size * 3);
          g.addColorStop(0, rgba(white, 0.55 * life)); g.addColorStop(1, rgba(white, 0));
          ctx.fillStyle = g; ctx.fillRect(s.x - s.size * 3, s.y - s.size * 3, s.size * 6, s.size * 6); continue;
        }
        const sz = s.size * (0.6 + 0.4 * life);
        if (s.px != null) {
          ctx.strokeStyle = rgba(s.col, a * (s.tail ? 0.6 : 0.5)); ctx.lineWidth = sz * 0.8;
          ctx.beginPath(); ctx.moveTo(s.px - (s.x - s.px) * (s.tail ? 3 : 1.2), s.py - (s.y - s.py) * (s.tail ? 3 : 1.2)); ctx.lineTo(s.x, s.y); ctx.stroke();
        }
        ctx.fillStyle = rgba(s.col, a * 0.22); ctx.fillRect(s.x - sz * 1.5, s.y - sz * 1.5, sz * 3, sz * 3);   // its glow
        ctx.fillStyle = rgba(s.col, a); ctx.fillRect(s.x - sz / 2, s.y - sz / 2, sz, sz);
      }
      ctx.globalCompositeOperation = "source-over";
      for (const p of paper) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
        const sx = Math.cos(p.flip), shade = 0.62 + 0.38 * Math.abs(sx);
        ctx.scale(sx, 1);
        ctx.fillStyle = rgba(p.col.map((c) => Math.round(c * shade)), 0.95);
        if (p.curl) { ctx.beginPath(); ctx.arc(0, 0, p.w * 0.5, 0.2, Math.PI - 0.2); ctx.lineWidth = 3; ctx.strokeStyle = ctx.fillStyle; ctx.stroke(); }
        else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
    }

    // A still scene for reduced motion: a few open shells and scattered paper.
    function still() {
      for (let k = 0; k < 4; k++) { const r = { x: W * (0.2 + 0.2 * k), y: H * rand(0.2, 0.35), col: pick(pal), kind: "peony" }; explode(r); }
      for (const s of sparks) { if (s.flash) continue; const tt = s.life * 0.45; const k = (1 - Math.exp(-s.drag * tt)) / s.drag; s.x += s.vx * k; s.y += s.vy * k + s.g * tt * tt / 2; s.age = s.life * 0.3; }
      sparks.splice(0, sparks.length, ...sparks.filter((s) => !s.flash));
      for (let i = 0; i < 90 * amount; i++) addPaper(false);
      draw();
    }

    const api = { fire(n) { for (let i = 0; i < (n || 1); i++) launch(); }, stop() { stopped = true; if (ctx) ctx.clearRect(0, 0, W, H); } };
    if (!ctx) return api;
    if (reduced()) { still(); return api; }
    let last = null;
    (function frame(now) {
      if (stopped) return;
      if (last == null) last = now;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      step(dt); draw();
      if (o.burst === "once" && t > onceEnds && !rockets.length && !sparks.length && !paper.length) { ctx.clearRect(0, 0, W, H); return; }
      requestAnimationFrame(frame);
    })(typeof performance !== "undefined" ? performance.now() : 0);
    return api;
  }

  return { mount };
});
