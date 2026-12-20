/*
  What the New Year's Eve slates share (countdown.html, midnight.html, preservice.html,
  postservice.html, and the ground of backdrop.html / celebrate.html): their settings, the
  night sky, the edge frame, the see-through panel, the medallion, the glitter, type that
  shrinks to fit, the clocks, the midnight countdown and slides that take turns. Keep it next
  to the pages, with slate.css, sky.js, fireworks.js and medallion.js.

  Every slate reads these from its address (and falls back to its own SETTINGS):
    theme    midnight (Midnight & Gold), champagne (Black & Champagne) or royal (Silver & Royal Blue)
    tone     classic or refined - the quieter slate: finer metal, lighter type, a calmer sky
             and the medallion a size down
    bg       full (the colourway's night sky, edge to edge) or clear (see-through: a panel
             behind the words, the camera round it); place=center or lower puts that panel
             mid-screen or low
    frame    none, or an edge frame style (frame.html's: midnight, champagne, royal) drawn
             round the screen
    logo     on / off - the church medallion turning at the centre of the metal rule
    coin     black / white - the medallion's finish
    sparkle  on / off - slow falling glitter

  The clock arithmetic is plain functions that touch no page (Slate.newYearAt, .midnight,
  .phase, .units, .clock), so test/newyear_test.js runs them in Node with a fake clock.
*/
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Slate = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  // frame.html's styles (test/newyear_test.js checks this list against the page).
  const FRAMES = ["midnight", "champagne", "royal"];
  const THEMES = ["midnight", "champagne", "royal"];
  // The rule's bezel per colourway: [light, deep, light].
  const BEZEL = { midnight: ["#f8e3a6", "#b98a35", "#f1d58c"], champagne: ["#f6ecd2", "#a8915f", "#efe0b8"], royal: ["#ffffff", "#8d9db5", "#e8eef7"] };
  // The fireworks' sparks and paper per colourway.
  const SPARKS = {
    midnight: { palette: ["#f6d98a", "#fff3d6", "#9fb4ff", "#ffc768"], confetti: ["#e6c46a", "#f6e3a6", "#ffffff", "#8fa8ff", "#c99a3c"] },
    champagne: { palette: ["#ecdcb2", "#fff7e6", "#d8dce3", "#f2c98a"], confetti: ["#e2cf9f", "#f6ecd2", "#ffffff", "#b9a274", "#2b2a30"] },
    royal: { palette: ["#ffffff", "#cfe0ff", "#8fb4ff", "#e6ecf5"], confetti: ["#dfe6f0", "#ffffff", "#5c86ef", "#b7c4d8", "#2a55c2"] },
  };
  const STAR = '<svg class="star" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1.5l1.6 7.3 7.3-2.6-5.6 5.8 5.6 5.8-7.3-2.6L12 22.5l-1.6-7.3-7.3 2.6 5.6-5.8-5.6-5.8 7.3 2.6z"/></svg>';
  const seal = (b) => '<span class="seal"><svg viewBox="0 0 188 188"><defs><linearGradient id="bezel" x1="0" y1="0" x2="0" y2="1">' +
    `<stop offset="0" stop-color="${b[0]}"/><stop offset=".5" stop-color="${b[1]}"/><stop offset="1" stop-color="${b[2]}"/></linearGradient></defs>` +
    '<circle cx="94" cy="94" r="84" fill="#050506"/><circle cx="94" cy="94" r="86" fill="none" stroke="url(#bezel)" stroke-width="5"/>' +
    '<circle cx="94" cy="94" r="92.5" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width="1"/></svg>' +
    '<canvas width="344" height="344"></canvas></span>';

  const $ = (id) => document.getElementById(id);
  let S = {};

  // The page's SETTINGS, each overridden by the address when it says so.
  function settings(defaults, search) {
    const q = new URLSearchParams(search != null ? search : root.location ? root.location.search : "");
    S = {};
    for (const k in defaults) S[k] = q.has(k) ? q.get(k) : defaults[k];
    if (!THEMES.includes(S.theme)) S.theme = "midnight";
    return S;
  }

  // A text slot: its words, or gone when there are none.
  function text(id, v) {
    const el = typeof id === "string" ? $(id) : id;
    if (!el) return;
    el.textContent = v || "";
    el.hidden = !v;
  }

  function canvas(id, z) {
    const c = document.createElement("canvas");
    c.id = id; c.width = 1920; c.height = 1080; c.className = "layer"; c.style.zIndex = z;
    document.body.insertBefore(c, document.body.firstChild);
    return c;
  }

  function setup() {
    const b = document.body, tone = S.tone === "refined" ? "refined" : "classic";
    b.classList.add("t-" + S.theme);
    if (tone === "refined") b.classList.add("refined");
    if (S.bg === "clear") {
      b.classList.add("clear"); document.documentElement.classList.add("clear");
      if (S.place === "lower") b.classList.add("lower");
    } else if (root.NYSky) {
      // The colourway's night sky: the still picture, then its drifting lights on a canvas.
      const sky = document.createElement("div");
      sky.className = "sky"; sky.setAttribute("aria-hidden", "true");
      sky.innerHTML = NYSky.svg({ theme: S.theme, tone });
      b.insertBefore(sky, b.firstChild);
      NYSky.motion(canvas("drift", 1), { theme: S.theme, tone });
    }
    if (FRAMES.includes(S.frame)) {
      // The edge frame is frame.html itself, so it is always the very border the Edge frame
      // scene draws. Its own medallion and words are left off: the slate carries both.
      b.classList.add("framed");
      const f = document.createElement("iframe");
      f.className = "edge"; f.tabIndex = -1; f.setAttribute("aria-hidden", "true"); f.setAttribute("scrolling", "no");
      f.src = "frame.html?" + new URLSearchParams({ style: S.frame, tone, logo: "none", greeting: "none", year: "none" }).toString();
      b.appendChild(f);
    }
    document.querySelectorAll(".rule").forEach(rule);
    if (S.sparkle !== "off" && root.NYSky) NYSky.sparkle(canvas("sparkle", 4), { theme: S.theme, tone, amount: S.bg === "clear" ? 0.6 : 1 });
  }

  // The metal rule: the medallion turning in its seal at the centre, or a small star.
  function rule(el) {
    // data-star: always the star (a second rule on a page that already turns the medallion).
    const medal = S.logo !== "off" && root.Medallion && !el.hasAttribute("data-star");
    el.innerHTML = "<i></i>" + (medal ? seal(BEZEL[S.theme] || BEZEL.midnight) : STAR) + "<i></i>";
    el.setAttribute("aria-hidden", "true");
    if (medal) {
      el.classList.add("sealed");
      Medallion.mount(el.querySelector("canvas"), { finish: S.coin === "white" ? "white" : "black" });
    }
  }

  // Fireworks and confetti over the whole screen, in the colourway's own colours.
  function celebrate(opts) {
    if (!root.NYFireworks) return null;
    const c = canvas("fireworks", 2);
    return NYFireworks.mount(c, Object.assign({}, SPARKS[S.theme] || SPARKS.midnight, opts || {}));
  }

  // The widest a line may run: inside the frame and inside the panel.
  function room() {
    const b = document.body.classList;
    return b.contains("clear") ? 1260 : b.contains("framed") ? 1540 : 1640;
  }
  // Long words shrink to fit on one line rather than running off the screen.
  function fit(el, max) {
    if (!el || el.hidden) return;
    el.style.fontSize = "";
    const w = Math.max(el.scrollWidth, el.getBoundingClientRect().width), lim = max || room();
    if (w > lim) {
      const fs = parseFloat(getComputedStyle(el).fontSize);
      el.style.fontSize = Math.max(fs * 0.4, Math.floor(fs * lim / w)) + "px";
    }
  }
  // A block that wraps (a verse) shrinks until it fits its height.
  function fitBox(el, maxH) {
    if (!el || el.hidden) return;
    el.style.fontSize = "";
    let fs = parseFloat(getComputedStyle(el).fontSize), guard = 40;
    while (el.scrollHeight > maxH && fs > 18 && guard--) { fs = Math.floor(fs * 0.93); el.style.fontSize = fs + "px"; }
  }
  function fitAll(rootEl) {
    (rootEl || document).querySelectorAll(".kicker,.church,h1,.sub,.line,.label,.ended,.clock,.ref").forEach((el) => fit(el));
  }

  /* ------------------------------------------------------------ the clocks */
  const pad = (n) => (n < 10 ? "0" : "") + n;
  // 4:59, or 1:04:59 past an hour.
  function clock(secs) {
    secs = Math.max(0, Math.ceil(secs));
    const h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), s = secs % 60;
    return h ? h + ":" + pad(m) + ":" + pad(s) : m + ":" + pad(s);
  }
  // The big midnight clock in groups, each with its word under it:
  // [["02","hours"],["14","minutes"],["09","seconds"]] - days lead when there are any, hours
  // only while there are hours left.
  function units(secs) {
    secs = Math.max(0, Math.ceil(secs));
    const d = Math.floor(secs / 86400), h = Math.floor(secs % 86400 / 3600), m = Math.floor(secs % 3600 / 60), s = secs % 60;
    const out = [];
    if (d) out.push([String(d), d === 1 ? "day" : "days"]);
    if (d || h) out.push([pad(h), h === 1 && !d ? "hour" : "hours"]);
    out.push([pad(m), "minutes"], [pad(s), "seconds"]);
    return out;
  }
  // The next midnight that starts a year, in this computer's time: 00:00 on 1 January. On New
  // Year's Day itself it is the midnight just gone (the page keeps saying Happy New Year).
  function newYearAt(ms) {
    const d = new Date(ms);
    const y = d.getMonth() === 0 && d.getDate() === 1 ? d.getFullYear() : d.getFullYear() + 1;
    return new Date(y, 0, 1, 0, 0, 0, 0).getTime();
  }
  // The countdown's clock. rehearse=N: the page opens N seconds before that midnight, so the
  // whole run-through - the last ten seconds and the celebration - can be tried any day.
  //   { target, now() } - target is the midnight (ms), now() the time the page counts from.
  function midnight(rehearse, nowFn) {
    const real = nowFn || (() => Date.now());
    const opened = real(), target = newYearAt(opened);
    const n = String(rehearse == null ? "" : rehearse).trim();
    const offset = /^\d+(\.\d+)?$/.test(n) ? target - Math.min(86400 * 400, +n) * 1000 - opened : 0;
    return { target, offset, now: () => real() + offset };
  }
  // What the midnight page shows `left` seconds before midnight:
  //   count (more than 10 s: the clock), final (the last 10 s: one huge number) or new (0 and after).
  function phase(left) {
    if (left > 10) return { phase: "count", units: units(left) };
    if (left > 0) return { phase: "final", n: Math.ceil(left) };
    return { phase: "new" };
  }
  // year=auto (or blank): the year that midnight begins; year=none: no year; else as given.
  function yearFor(setting, target) {
    const v = String(setting == null ? "auto" : setting).trim();
    if (v === "none") return "";
    if (!v || v === "auto") return String(new Date(target).getFullYear());
    return v.replace(/[^0-9A-Za-z' ]/g, "").slice(0, 8);
  }
  // Seconds from now until a 24-hour time today ("22:00"), or null for no time.
  function until(hhmm, nowMs) {
    const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const now = nowMs == null ? Date.now() : nowMs;
    const t = new Date(now); t.setHours(+m[1], +m[2], 0, 0);
    return (t.getTime() - now) / 1000;
  }
  // "22:00" -> "10:00 PM"
  function ampm(hhmm) {
    const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return "";
    const h = +m[1] % 24;
    return ((h % 12) || 12) + ":" + m[2] + (h < 12 ? " AM" : " PM");
  }

  // Slides that take turns, `secs` each, fading one into the next. `only` (1-based) holds one.
  function rotate(slides, secs, only, onShow) {
    const n = +only;
    if (n >= 1 && n <= slides.length) { const s = slides[n - 1]; s.hidden = false; s.classList.add("on"); onShow && onShow(s); return; }
    const list = slides.filter((s) => !s.hidden);
    if (!list.length) return;
    let i = -1;
    const ms = Math.max(4, +secs || 10) * 1000;
    (function next() {
      if (i >= 0) list[i].classList.remove("on");
      i = (i + 1) % list.length;
      list[i].classList.add("on");
      onShow && onShow(list[i]);
      if (list.length > 1) setTimeout(next, ms);
    })();
  }

  return { FRAMES, THEMES, SPARKS, settings, setup, text, fit, fitBox, fitAll, celebrate, clock, units,
    newYearAt, midnight, phase, yearFor, until, ampm, rotate };
});
