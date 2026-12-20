/*
  What the Christmas Eve slates share (countdown.html, preservice.html, candlelight.html,
  postservice.html): their settings, the edge frame, the see-through panel, the medallion,
  the snow, type that shrinks to fit, the clock and slides that take turns. Keep it next to
  the pages, with slate.css and medallion.js.

  Every slate reads these from its address (and falls back to its own SETTINGS):
    theme  evergreen (deep pine + gold) or candlelight (midnight navy + gold)
    tone   classic or refined - the quieter slate: finer gold, lighter type, gentler snow
           and the medallion a size down
    bg     full (the slate's own ground) or clear (see-through: a panel behind the words,
           the camera round it); place=center or lower puts that panel mid-screen or low
    frame  none, or an edge frame style (frame.html's: ornaments, santa, tinsel, candycane,
           lights, evergreen, candlelight, and the ornaments colourways) drawn round the screen
    logo   on / off - the church medallion turning at the centre of the gold rule
    coin   black / white - the medallion's finish
    snow   on / off
*/
(function () {
  "use strict";
  // frame.html's styles (test/packs_test.js checks this list against the page).
  const FRAMES = ["ornaments", "ornaments-emerald", "ornaments-midnight", "ornaments-royal", "ornaments-onyx",
    "ornaments-snow", "santa", "tinsel", "candycane", "lights", "evergreen", "candlelight"];
  const STAR = '<svg class="star" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1.5l1.6 7.3 7.3-2.6-5.6 5.8 5.6 5.8-7.3-2.6L12 22.5l-1.6-7.3-7.3 2.6 5.6-5.8-5.6-5.8 7.3 2.6z"/></svg>';
  const SEAL = '<span class="seal"><svg viewBox="0 0 188 188"><defs><linearGradient id="bezel" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#f8e3a6"/><stop offset=".5" stop-color="#b98a35"/><stop offset="1" stop-color="#f1d58c"/></linearGradient></defs>' +
    '<circle cx="94" cy="94" r="84" fill="#050506"/><circle cx="94" cy="94" r="86" fill="none" stroke="url(#bezel)" stroke-width="5"/>' +
    '<circle cx="94" cy="94" r="92.5" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width="1"/></svg>' +
    '<canvas width="344" height="344"></canvas></span>';

  const $ = (id) => document.getElementById(id);
  let S = {};

  // The page's SETTINGS, each overridden by the address when it says so.
  function settings(defaults) {
    const q = new URLSearchParams(location.search);
    S = {};
    for (const k in defaults) S[k] = q.has(k) ? q.get(k) : defaults[k];
    return S;
  }

  // A text slot: its words, or gone when there are none.
  function text(id, v) {
    const el = typeof id === "string" ? $(id) : id;
    if (!el) return;
    el.textContent = v || "";
    el.hidden = !v;
  }

  function setup() {
    const b = document.body;
    if (S.theme === "candlelight") b.classList.add("candlelight");
    if (S.tone === "refined") b.classList.add("refined");
    if (S.bg === "clear") {
      b.classList.add("clear"); document.documentElement.classList.add("clear");
      if (S.place === "lower") b.classList.add("lower");
    }
    if (FRAMES.includes(S.frame)) {
      // The edge frame is frame.html itself, so it is always the very border the Edge frame
      // scene draws. Its own medallion and greeting are left off: the slate carries both.
      b.classList.add("framed");
      const f = document.createElement("iframe");
      f.className = "edge"; f.tabIndex = -1; f.setAttribute("aria-hidden", "true"); f.setAttribute("scrolling", "no");
      f.src = "frame.html?" + new URLSearchParams({ style: S.frame, tone: S.tone === "refined" ? "refined" : "classic",
        logo: "none", greeting: "none" }).toString();
      b.appendChild(f);
    }
    document.querySelectorAll(".rule").forEach(rule);
    snow();
  }

  // The gold rule: the medallion turning in its seal at the centre, or a small star.
  function rule(el) {
    const medal = S.logo !== "off" && window.Medallion;
    el.innerHTML = "<i></i>" + (medal ? SEAL : STAR) + "<i></i>";
    el.setAttribute("aria-hidden", "true");
    if (medal) {
      el.classList.add("sealed");
      Medallion.mount(el.querySelector("canvas"), { finish: S.coin === "white" ? "white" : "black" });
    }
  }

  // Gentle snowfall: sparse, slow, soft, on a canvas so it costs OBS almost nothing.
  // Refined: fewer, finer, a little fainter and slower.
  function snow() {
    if (S.snow === "off") return;
    const c = document.createElement("canvas");
    c.id = "snow"; c.width = 1920; c.height = 1080;
    document.body.insertBefore(c, document.body.firstChild);
    const x = c.getContext("2d"), W = c.width, H = c.height, R = S.tone === "refined";
    const flakes = Array.from({ length: R ? 64 : 90 }, () => ({
      x: Math.random() * W, y: Math.random() * H, r: R ? 0.7 + Math.random() * 1.8 : 0.8 + Math.random() * 2.4,
      v: R ? 0.2 + Math.random() * 0.45 : 0.25 + Math.random() * 0.6, d: Math.random() * Math.PI * 2,
      a: R ? 0.2 + Math.random() * 0.36 : 0.25 + Math.random() * 0.5 }));
    let last = performance.now();
    function frame(now) {
      const dt = Math.min(50, now - last) / 16.67; last = now;
      x.clearRect(0, 0, W, H);
      for (const f of flakes) {
        f.y += f.v * dt; f.d += 0.008 * dt; f.x += Math.sin(f.d) * 0.35 * dt;
        if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
        x.beginPath(); x.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        x.fillStyle = "rgba(255,250,240," + f.a + ")"; x.fill();
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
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
  function fitAll(root) {
    (root || document).querySelectorAll(".kicker,.church,h1,.sub,.line,.label,.ended,.verse,.clock").forEach((el) => fit(el));
  }

  const pad = (n) => (n < 10 ? "0" : "") + n;
  // 4:59, or 1:04:59 past an hour.
  function clock(secs) {
    secs = Math.max(0, Math.ceil(secs));
    const h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), s = secs % 60;
    return h ? h + ":" + pad(m) + ":" + pad(s) : m + ":" + pad(s);
  }
  // Seconds from now until a 24-hour time today ("17:00"), or null for no time.
  function until(hhmm) {
    const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const t = new Date(); t.setHours(+m[1], +m[2], 0, 0);
    return (t - Date.now()) / 1000;
  }
  // "17:00" -> "5:00 PM"
  function ampm(hhmm) {
    const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return "";
    const h = +m[1] % 24;
    return ((h % 12) || 12) + ":" + m[2] + (h < 12 ? " AM" : " PM");
  }

  // Slides that take turns, `secs` each, fading one into the next. `only` (1-based) holds one.
  function rotate(slides, secs, only, onShow) {
    // Holding one: that slide, by its own number, even one the loop leaves out.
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

  window.Slate = { FRAMES, settings, setup, text, fit, fitAll, clock, until, ampm, rotate };
})();
