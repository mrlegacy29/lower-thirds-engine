/*
  The night sky the New Year's Eve pages share: backdrop.html, frame.html&fill=backdrop, the
  slates' full-screen ground and the "Full-screen background" looks. A deep gradient in the
  colourway, a field of stars, soft out-of-focus lights (bokeh) and, on the classic tone, faint
  distant fireworks. Also the slow glitter the slates use in place of snow.

    NYSky.art({ theme, tone, id })  -> { defs, still, moving }: SVG pieces for a 1920x1080
                                       picture. still is drawn once; moving (twinkles, distant
                                       blooms) belongs on a layer of its own, so OBS repaints
                                       only that while they animate. id prefixes every SVG id.
    NYSky.svg({ theme, tone })      -> one self-contained SVG document of the sky with its
                                       animation CSS (an <img> still runs it). The picture the
                                       "Full-screen background" looks carry.
    NYSky.motion(canvas, opts)      drifting bokeh and the odd distant burst, on a canvas
    NYSky.sparkle(canvas, opts)     slow falling glitter (the slates' sparkle=on)
    NYSky.THEMES                    the three colourways

  theme: midnight (Midnight & Gold), champagne (Black & Champagne), royal (Silver & Royal Blue)
  tone:  classic, or refined - a step deeper and calmer: fewer stars and lights, no bursts.

  Plain script that touches no DOM while it loads, so tools/build-newyear-looks.js runs it in
  Node as well. The drawing is seeded: the same theme and tone always draw the same sky.
  prefers-reduced-motion stops everything that moves.
*/
(function (root) {
  "use strict";
  const W = 1920, H = 1080;
  const THEMES = {
    midnight: {
      name: "Midnight & Gold",
      sky: ["#1a2a66", "#0c1640", "#030716"],       // centre, middle, edge
      haze: "#f2cf7a",                               // the warm glow low on the horizon
      star: "#fff7e2",
      bokeh: ["#f2cf7a", "#ffe6a8", "#9fb3ff"],
      burst: ["#f6d98c", "#fff3d6", "#b8c8ff"],
      glitter: ["#f6d98c", "#fff3d6", "#ffffff"],
    },
    champagne: {
      name: "Black & Champagne",
      sky: ["#2a282e", "#141316", "#030304"],
      haze: "#e6d3a3",
      star: "#fbf3e0",
      bokeh: ["#e6d3a3", "#fff0cc", "#c9ab72"],
      burst: ["#ecdcb2", "#fff7e6", "#d8dce3"],
      glitter: ["#ecdcb2", "#fff7e6", "#ffffff"],
    },
    royal: {
      name: "Silver & Royal Blue",
      sky: ["#2a5ad0", "#123189", "#040f3a"],
      haze: "#cfe2ff",
      star: "#ffffff",
      bokeh: ["#d6e6ff", "#ffffff", "#7fa6ff"],
      burst: ["#ffffff", "#dfe8f6", "#a9cbff"],
      glitter: ["#ffffff", "#e3ebf7", "#bcd6ff"],
    },
  };
  // The refined tone: the same sky a step deeper.
  const REFINED = {
    midnight: { sky: ["#141f4a", "#0a1232", "#030614"] },
    champagne: { sky: ["#1f1e22", "#111013", "#030304"] },
    royal: { sky: ["#1d439e", "#0f2770", "#040d30"] },
  };
  function theme(name, tone) {
    const t = THEMES[name] ? name : "midnight";
    const base = Object.assign({ id: t }, THEMES[t]);
    return tone === "refined" ? Object.assign(base, REFINED[t], { refined: true }) : base;
  }

  // Seeded randomness, so a reload (or a rebuilt look) draws exactly the same sky.
  const rng = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
  const f1 = (n) => (Math.round(n * 10) / 10).toString();
  // A four-point glint: concave sides, so it reads as a sparkle rather than a diamond.
  const glint = (x, y, r) => `M${f1(x)},${f1(y - r)}Q${f1(x)},${f1(y)} ${f1(x + r)},${f1(y)}Q${f1(x)},${f1(y)} ${f1(x)},${f1(y + r)}` +
                             `Q${f1(x)},${f1(y)} ${f1(x - r)},${f1(y)}Q${f1(x)},${f1(y)} ${f1(x)},${f1(y - r)}Z`;
  // A firework seen from far off: fine rays out from a point, a bead at each tip.
  function burstPath(x, y, r, n, rot) {
    let d = "", dots = "";
    for (let i = 0; i < n; i++) {
      const a = rot + i * 2 * Math.PI / n, c = Math.cos(a), s = Math.sin(a), k = i % 2 ? .78 : 1;
      d += `M${f1(x + c * r * .3)},${f1(y + s * r * .3)}L${f1(x + c * r * k)},${f1(y + s * r * k)}`;
      dots += `M${f1(x + c * r * k * 1.12)},${f1(y + s * r * k * 1.12)}h0`;
    }
    return { d, dots };
  }

  function art(opts) {
    opts = opts || {};
    const T = theme(opts.theme, opts.tone), R = !!T.refined, id = opts.id || "sky";
    const rnd = rng({ midnight: 1231, champagne: 2027, royal: 3141 }[T.id] + (R ? 7 : 0));
    const defs = `<radialGradient id="${id}G" gradientUnits="userSpaceOnUse" cx="${W / 2}" cy="${H * .4}" r="${W * .62}">` +
        `<stop offset="0" stop-color="${T.sky[0]}"/><stop offset=".55" stop-color="${T.sky[1]}"/><stop offset="1" stop-color="${T.sky[2]}"/></radialGradient>` +
      `<radialGradient id="${id}Hz" gradientUnits="userSpaceOnUse" cx="${W / 2}" cy="${H + 180}" r="${W * .56}">` +
        `<stop offset="0" stop-color="${T.haze}" stop-opacity="${R ? .14 : .22}"/><stop offset=".6" stop-color="${T.haze}" stop-opacity="${R ? .04 : .07}"/>` +
        `<stop offset="1" stop-color="${T.haze}" stop-opacity="0"/></radialGradient>` +
      `<radialGradient id="${id}Vg" gradientUnits="userSpaceOnUse" cx="${W / 2}" cy="${H / 2}" r="${W * .62}">` +
        `<stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${R ? .5 : .42}"/></radialGradient>` +
      T.bokeh.map((c, i) => `<radialGradient id="${id}B${i}"><stop offset="0" stop-color="${c}" stop-opacity=".85"/>` +
        `<stop offset=".62" stop-color="${c}" stop-opacity=".38"/><stop offset=".9" stop-color="${c}" stop-opacity=".12"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join("") +
      `<radialGradient id="${id}S"><stop offset="0" stop-color="${T.star}" stop-opacity=".9"/><stop offset="1" stop-color="${T.star}" stop-opacity="0"/></radialGradient>`;

    // Soft lights out of focus, kept mostly to the sides and low, so the middle stays calm
    // for words.
    let bokeh = "";
    for (let i = 0, n = R ? 12 : 22; i < n; i++) {
      let x = rnd() * W, y = H * (.3 + .7 * rnd());
      if (Math.abs(x - W / 2) < 430 && y < H * .78) x = x < W / 2 ? x - 430 : x + 430;
      const r = 26 + rnd() * (R ? 70 : 96), o = R ? .05 + rnd() * .07 : .06 + rnd() * .13;
      bokeh += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="url(#${id}B${i % T.bokeh.length})" opacity="${o.toFixed(2)}"/>`;
    }
    // The star field: three sizes, each one path of round dots, thicker towards the top.
    const sizes = [["", 1.2, .5], ["", 1.9, .72], ["", 2.7, .92]];
    for (let i = 0, n = R ? 150 : 260; i < n; i++) {
      const x = rnd() * W, y = H * Math.pow(rnd(), 1.35), k = rnd(), s = k < .62 ? 0 : k < .9 ? 1 : 2;
      sizes[s][0] += `M${f1(x)},${f1(y)}h0`;
    }
    const stars = sizes.map(([d, w, o]) => `<path d="${d}" stroke="${T.star}" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`).join("");
    // A few bright glints that hold still, and more that twinkle (on the moving layer).
    const glints = (n, rMin, rMax) => Array.from({ length: n }, () => {
      const x = 40 + rnd() * (W - 80), y = 30 + H * .8 * Math.pow(rnd(), 1.2), r = rMin + rnd() * (rMax - rMin);
      return { x, y, r };
    });
    let still = "";
    for (const g of glints(R ? 4 : 9, 5, 11)) still += `<circle cx="${f1(g.x)}" cy="${f1(g.y)}" r="${f1(g.r * 1.6)}" fill="url(#${id}S)" opacity=".35"/><path d="${glint(g.x, g.y, g.r)}" fill="${T.star}"/>`;
    let moving = "";
    glints(R ? 14 : 26, 4, 10).forEach((g, i) => {
      const d = (3.2 + rnd() * 4).toFixed(1), o = (rnd() * 6).toFixed(1);
      moving += `<g class="tw" style="--d:${d}s;--o:-${o}s;--lo:.08"><circle cx="${f1(g.x)}" cy="${f1(g.y)}" r="${f1(g.r * 1.7)}" fill="url(#${id}S)" opacity=".4"/>` +
                `<path d="${glint(g.x, g.y, g.r)}" fill="${T.star}"/></g>`;
    });
    // Distant fireworks (classic): three faint ones that hold still, three that bloom and fade.
    let bursts = "";
    if (!R) {
      const spots = [[.16, .2], [.83, .16], [.62, .3], [.3, .12], [.9, .36], [.08, .38]];
      spots.forEach(([u, v], i) => {
        const x = W * (u + (rnd() - .5) * .04), y = H * (v + (rnd() - .5) * .04), r = 46 + rnd() * 34;
        const c = T.burst[i % T.burst.length], p = burstPath(x, y, r, 26, rnd());
        const g = `<path d="${p.d}" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/><path d="${p.dots}" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`;
        if (i < 3) bursts += `<g opacity=".2">${g}</g>`;
        else moving += `<g class="bl" style="--d:${(11 + i * 1.7).toFixed(1)}s;--o:-${(i * 3.1).toFixed(1)}s"><g opacity=".55">${g}</g></g>`;
      });
    }
    still = `<rect width="${W}" height="${H}" fill="url(#${id}G)"/><rect width="${W}" height="${H}" fill="url(#${id}Hz)"/>` +
            `${bokeh}${stars}${bursts}${still}<rect width="${W}" height="${H}" fill="url(#${id}Vg)"/>`;
    return { defs, still, moving };
  }

  // The CSS the moving pieces need: twinkle, and the distant blooms.
  const CSS = ".tw{animation:tw var(--d,3s) ease-in-out var(--o,0s) infinite}" +
    "@keyframes tw{0%,100%{opacity:1}50%{opacity:var(--lo,.2)}}" +
    ".bl{transform-box:fill-box;transform-origin:center;opacity:0;animation:bl var(--d,12s) cubic-bezier(.2,.7,.3,1) var(--o,0s) infinite}" +
    "@keyframes bl{0%{opacity:0;transform:scale(.2)}5%{opacity:1}35%{opacity:0;transform:scale(1)}100%{opacity:0;transform:scale(1)}}" +
    "@media (prefers-reduced-motion:reduce){.tw,.bl{animation:none}}";

  function svg(opts) {
    const a = art(Object.assign({}, opts, { id: "s" }));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><style>${CSS}</style>` +
           `<defs>${a.defs}</defs>${a.still}${a.moving}</svg>`;
  }

  /* ------------------------------------------------------------- canvases */
  const reduced = () => !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")";
  };
  // One soft disc per colour, drawn once: blitting a sprite is far cheaper for OBS than a
  // fresh radial gradient every frame.
  function disc(hex, size) {
    const s = document.createElement("canvas"); s.width = s.height = size;
    const g = s.getContext("2d"); if (!g) return s;
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gr.addColorStop(0, rgba(hex, .9)); gr.addColorStop(.6, rgba(hex, .4)); gr.addColorStop(.9, rgba(hex, .12)); gr.addColorStop(1, rgba(hex, 0));
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return s;
  }
  // Runs draw(dtSeconds, nowMs) every frame until stop() is called.
  function loop(draw) {
    let last = null, on = true;
    function frame(now) {
      if (!on) return;
      const dt = last == null ? 0 : Math.min(0.1, (now - last) / 1000); last = now;
      draw(dt, now);
      root.requestAnimationFrame(frame);
    }
    root.requestAnimationFrame(frame);
    return () => { on = false; };
  }

  // Drifting bokeh, slowly rising and breathing, and (classic) a distant burst every few
  // seconds. For backdrop.html, over the still sky.
  function motion(canvas, opts) {
    opts = opts || {};
    const T = theme(opts.theme, opts.tone), R = !!T.refined;
    const x = canvas.getContext ? canvas.getContext("2d") : null;
    if (!x) return () => {};
    const w = canvas.width, h = canvas.height, sprites = T.bokeh.map((c) => disc(c, 128));
    const lights = Array.from({ length: R ? 12 : 22 }, (_, i) => ({
      x: Math.random() * w, y: Math.random() * h, r: 28 + Math.random() * 84,
      a: R ? .05 + Math.random() * .06 : .06 + Math.random() * .11,
      vx: (Math.random() - .5) * 5, vy: -(4 + Math.random() * 9), ph: Math.random() * 6.3, sp: .25 + Math.random() * .4,
      s: sprites[i % sprites.length] }));
    const sparks = [];
    let t = 0, next = 2.5;
    function draw(dt) {
      t += dt;
      x.clearRect(0, 0, w, h);
      for (const L of lights) {
        L.x += L.vx * dt; L.y += L.vy * dt;
        if (L.y < -L.r) { L.y = h + L.r; L.x = Math.random() * w; }
        if (L.x < -L.r) L.x = w + L.r; else if (L.x > w + L.r) L.x = -L.r;
        x.globalAlpha = L.a * (.7 + .3 * Math.sin(L.ph + t * L.sp));
        x.drawImage(L.s, L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
      }
      if (!R && t > next) {
        next = t + 4 + Math.random() * 5;
        const cx = w * (.12 + .76 * Math.random()), cy = h * (.08 + .3 * Math.random()), c = T.burst[Math.floor(Math.random() * T.burst.length)];
        for (let i = 0, n = 34; i < n; i++) {
          const a = i * 2 * Math.PI / n + Math.random() * .1, v = 34 + Math.random() * 18;
          sparks.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 2.2 + Math.random() * .6, c });
        }
      }
      x.globalCompositeOperation = "lighter";
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life += dt; if (p.life > p.max) { sparks.splice(i, 1); continue; }
        const k = Math.pow(.25, dt); p.vx *= k; p.vy = p.vy * k + 6 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        x.globalAlpha = .32 * (1 - p.life / p.max);
        x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, 1.6, 0, 6.283); x.fill();
      }
      x.globalCompositeOperation = "source-over"; x.globalAlpha = 1;
    }
    if (reduced()) { draw(0); return () => {}; }
    return loop(draw);
  }

  // Slow glitter: fine specks drifting down and sideways, catching the light now and then.
  // Sparse, so it never busies the words; on a canvas, so it costs OBS almost nothing.
  function sparkle(canvas, opts) {
    opts = opts || {};
    const T = theme(opts.theme, opts.tone), R = !!T.refined;
    const x = canvas.getContext ? canvas.getContext("2d") : null;
    if (!x) return () => {};
    const w = canvas.width, h = canvas.height, n = Math.round((R ? 46 : 70) * (opts.amount || 1));
    const specks = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: R ? .7 + Math.random() * 1.4 : .8 + Math.random() * 1.9,
      vy: R ? 9 + Math.random() * 14 : 11 + Math.random() * 20, d: Math.random() * 6.3, ph: Math.random() * 6.3,
      sp: .8 + Math.random() * 1.6, a: R ? .35 + Math.random() * .35 : .45 + Math.random() * .45,
      c: T.glitter[Math.floor(Math.random() * T.glitter.length)] }));
    let t = 0;
    function draw(dt) {
      t += dt;
      x.clearRect(0, 0, w, h);
      for (const s of specks) {
        s.y += s.vy * dt; s.d += .5 * dt; s.x += Math.sin(s.d) * 12 * dt;
        if (s.y > h + 6) { s.y = -6; s.x = Math.random() * w; }
        const glow = Math.pow(Math.abs(Math.sin(s.ph + t * s.sp)), 3);
        x.globalAlpha = s.a * (.3 + .7 * glow);
        x.fillStyle = s.c; x.beginPath(); x.arc(s.x, s.y, s.r, 0, 6.283); x.fill();
        if (glow > .85 && s.r > 1.4) {      // the brightest catch the light: a tiny cross
          const L = s.r * 4.5;
          x.globalAlpha = s.a * (glow - .85) * 5; x.strokeStyle = s.c; x.lineWidth = .8;
          x.beginPath(); x.moveTo(s.x - L, s.y); x.lineTo(s.x + L, s.y); x.moveTo(s.x, s.y - L); x.lineTo(s.x, s.y + L); x.stroke();
        }
      }
      x.globalAlpha = 1;
    }
    if (reduced()) { draw(0); return () => {}; }
    return loop(draw);
  }

  const API = { W, H, THEMES, theme, art, svg, motion, sparkle, CSS };
  if (typeof module === "object" && module.exports) module.exports = API;
  else root.NYSky = API;
})(typeof self !== "undefined" ? self : this);
