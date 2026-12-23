/* ============================================================================
   Lower Thirds Engine — preload
   ----------------------------------------------------------------------------
   Runs in the renderer with context isolation. It does two things:
     1) Exposes a tiny safe API on window.ltDesktop (version + update controls).
     2) Injects an "Update available" banner directly into the page DOM, so the
        app HTML (lt.html) needs no changes and the same file still works in a
        plain browser / OBS where there is no updater.
   ========================================================================== */

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("ltDesktop", {
  isDesktop: true,
  appInfo: () => ipcRenderer.invoke("app:info"),
  checkForUpdates: () => ipcRenderer.send("updater:check"),
  installUpdate: () => ipcRenderer.send("updater:install"),
  onUpdate: (cb) => ipcRenderer.on("updater:status", (_e, s) => { try { cb(s); } catch (e) {} }),

  // A key of the operator's own for clearing the scripture reference list. GLOBAL, because
  // the operator is looking at ProPresenter when they press it — see main.js for why
  // ProPresenter's own API cannot be used to tell Clear All from Clear Slide.
  clearKey: {
    set: (accel) => ipcRenderer.invoke("clearkey:set", accel),
    get: () => ipcRenderer.invoke("clearkey:get"),
    onFire: (cb) => ipcRenderer.on("lt:clear-list", () => { try { cb(); } catch (e) {} }),
  },
  // Clear All. The app owns the key and forwards the clear to ProPresenter, because
  // ProPresenter's API cannot report which clear was pressed — see main.js.
  clearAllKey: {
    set: (accel) => ipcRenderer.invoke("clearallkey:set", accel),
    get: () => ipcRenderer.invoke("clearallkey:get"),
    onFire: (cb) => ipcRenderer.on("lt:clear-all", (_e, info) => { try { cb(info); } catch (e) {} }),
  },
  // Clear Slide. The app owns the key too, so F2 takes the lower third down even while
  // ProPresenter isn't answering, and keeps the scripture list — see main.js.
  clearSlideKey: {
    set: (accel) => ipcRenderer.invoke("clearslidekey:set", accel),
    get: () => ipcRenderer.invoke("clearslidekey:get"),
    onFire: (cb) => ipcRenderer.on("lt:clear-slide", (_e, info) => { try { cb(info); } catch (e) {} }),
  },
  // F1 / F2 handed on to ProPresenter while it isn't answering, so its own screen clears
  // too — see keypass.js. ask: macOS's question about sending key presses.
  passKey: {
    send: (key) => ipcRenderer.invoke("passkey:send", key),
    status: () => ipcRenderer.invoke("passkey:status"),
    ask: () => ipcRenderer.invoke("passkey:ask"),
  },

  // DeckLink fill + key. Present only in the desktop app — lt.html feature-detects
  // this, so the same file still runs in a plain browser and in OBS. id: the screen a card sends; none is the one on the OBS and output page of Settings.
  sdi: {
    status:  () => ipcRenderer.invoke("sdi:status"),
    modes:   () => ipcRenderer.invoke("sdi:modes"),
    devices: () => ipcRenderer.invoke("sdi:devices"),
    start:   (opts) => ipcRenderer.invoke("sdi:start", opts),
    stop:    (id) => ipcRenderer.invoke("sdi:stop", id),
    setLevel:(v, id) => ipcRenderer.invoke("sdi:level", v, id),
    ramp:    (dir, frames, id) => ipcRenderer.send("sdi:ramp", dir, frames, id),
    test:    (seconds, id) => ipcRenderer.invoke("sdi:test", seconds, id),
    onStatus:(cb) => ipcRenderer.on("sdi:status", (_e, s) => { try { cb(s); } catch (e) {} }),
  },
  // The menus (menus.js): the console says what is in them, and hears the name of what was chosen
  menu: {
    set:   (lines) => ipcRenderer.send("menu:set", String(lines)),
    onRun: (cb) => ipcRenderer.on("menu:run", (_e, name, byKey) => { try { cb(String(name), byKey === true); } catch (e) {} }),
  },
  // Open with the computer: {on, can}
  login: { get: () => ipcRenderer.invoke("login:get"), set: (on) => ipcRenderer.invoke("login:set", on === true) },
  // Recording and streaming (cast.js): what the console plays, 48 kHz, two channels, 16 bits
  cast: { sound: (b) => ipcRenderer.send("cast:sound", b) },
  // Shows' display screens (displays.js): the monitors, and a full-screen window per screen
  displays: {
    list:    () => ipcRenderer.invoke("displays:list"),
    status:  () => ipcRenderer.invoke("displays:status"),
    open:    (req) => ipcRenderer.invoke("displays:open", req),
    close:   (screen) => ipcRenderer.invoke("displays:close", screen),
    onChange:(cb) => ipcRenderer.on("displays:changed", (_e, l) => { try { cb(l); } catch (e) {} }),
  },
});

/* ---------------- update banner (injected, dark, top-center) ---------------- */
let bannerEl = null, textEl = null, btnEl = null, dismissed = "", hideT = null;

// Never inject UI on the OBS Output layer — it would composite on-air.
const IS_OUTPUT = /(^|[?&])view=output/.test(location.search) || /(^|#)output/.test(location.hash) || /\/output\/?$/.test(location.pathname);

function injectBanner() {
  if (IS_OUTPUT) return;
  if (document.getElementById("lt-upd")) return;
  const css = document.createElement("style");
  css.textContent = `
    #lt-upd{position:fixed;top:0;left:50%;transform:translate(-50%,-120%);z-index:2147483647;
      display:flex;align-items:center;gap:12px;max-width:92vw;
      font-family:'Inter',system-ui,Segoe UI,Roboto,Arial,sans-serif;font-size:13px;color:#eef3fb;
      background:linear-gradient(180deg,#16203a,#101830);border:1px solid #2b3a5e;border-top:none;
      border-radius:0 0 12px 12px;padding:10px 14px;box-shadow:0 10px 34px rgba(0,0,0,.5);
      transition:transform .35s cubic-bezier(.2,.9,.3,1)}
    #lt-upd.show{transform:translate(-50%,0)}
    #lt-upd .dot{width:9px;height:9px;border-radius:50%;background:#ffb02e;box-shadow:0 0 10px #ffb02e;flex:0 0 auto}
    #lt-upd.ready .dot{background:#36d07a;box-shadow:0 0 10px #36d07a}
    #lt-upd.err .dot{background:#ff5b52;box-shadow:0 0 10px #ff5b52}
    #lt-upd b{font-weight:700}
    #lt-upd .btn{appearance:none;border:none;cursor:pointer;font-weight:700;font-size:12px;
      color:#06210f;background:linear-gradient(180deg,#48e08a,#1fa85a);padding:6px 12px;border-radius:8px}
    #lt-upd .btn:hover{filter:brightness(1.06)}
    #lt-upd .x{appearance:none;border:none;background:transparent;color:#9fb0cc;cursor:pointer;
      font-size:16px;line-height:1;padding:2px 4px;margin-left:2px}
    #lt-upd .x:hover{color:#eef3fb}
    #lt-upd .bar{position:relative;width:120px;height:6px;border-radius:99px;background:#0c1428;overflow:hidden}
    #lt-upd .bar > i{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,#48e08a,#ffb02e);transition:width .2s}
  `;
  document.head.appendChild(css);

  bannerEl = document.createElement("div");
  bannerEl.id = "lt-upd";
  const dot = document.createElement("span"); dot.className = "dot";
  textEl = document.createElement("span"); textEl.className = "txt";
  const barWrap = document.createElement("span"); barWrap.className = "bar"; barWrap.style.display = "none";
  const bar = document.createElement("i"); barWrap.appendChild(bar);
  btnEl = document.createElement("button"); btnEl.className = "btn"; btnEl.style.display = "none";
  btnEl.textContent = "Install now";   // optional shortcut — closing the app applies it anyway
  btnEl.addEventListener("click", () => ipcRenderer.send("updater:install"));
  const x = document.createElement("button"); x.className = "x"; x.innerHTML = "&times;"; x.title = "Dismiss";
  x.addEventListener("click", () => { dismissed = bannerEl.dataset.key || "1"; hide(); });

  bannerEl.append(dot, textEl, barWrap, btnEl, x);
  bannerEl._bar = bar; bannerEl._barWrap = barWrap;
  document.body.appendChild(bannerEl);
}

function show() { if (bannerEl) requestAnimationFrame(() => bannerEl.classList.add("show")); }
function hide() { if (bannerEl) bannerEl.classList.remove("show"); }
// A message that goes by itself. render() stops the clock, or "You're up to date" could
// take an update that got ready a second later down with it.
function hideSoon(ms) { clearTimeout(hideT); hideT = setTimeout(hide, ms); }

function render(s) {
  if (!bannerEl) return;
  s = s || {};
  clearTimeout(hideT);
  if (s.asked) dismissed = "";      // Help > Check for Updates brings a closed banner back
  bannerEl.classList.remove("ready", "err");
  bannerEl._barWrap.style.display = "none";
  btnEl.style.display = "none";

  if (s.status === "available" || s.status === "downloading") {
    const key = "dl:" + (s.newVersion || "");
    // hide() before returning. A bare `return` left the banner VISIBLE still carrying
    // whatever text the previous status wrote, with the install button hidden — so it could
    // sit on screen reading "downloading..." with no way to install.
    bannerEl.dataset.key = key; if (dismissed === key) { hide(); return; }
    if (s.status === "downloading") {
      bannerEl._barWrap.style.display = "";
      bannerEl._bar.style.width = (s.percent || 0) + "%";
      textEl.innerHTML = "<b>Update downloading\u2026</b> " + (s.percent || 0) + "%";
    } else {
      textEl.innerHTML = "<b>Update available</b>" + (s.newVersion ? " (v" + s.newVersion + ")" : "") + " \u2014 downloading\u2026";
    }
    show();
  } else if (s.status === "ready") {
    const key = "ready:" + (s.newVersion || "");
    bannerEl.dataset.key = key; if (dismissed === key) { hide(); return; }
    bannerEl.classList.add("ready");
    const ver = s.newVersion ? " (v" + s.newVersion + ")" : "";
    if (s.hot) {
      // hotupdate.js: the new files are on disk and checked. A restart is the whole update,
      // and closing the app applies it too (the next start uses them).
      textEl.innerHTML = "<b>Update ready</b>" + ver +
                         " \u2014 restart to use it. It takes a few seconds, and it applies anyway the next time you open the app.";
      btnEl.textContent = "Restart now";
    } else if (s.inPlace) {
      // macupdate.js: the new app is copied out of the installer; restarting swaps it in.
      textEl.innerHTML = "<b>Update ready</b>" + ver + " \u2014 restart and the app updates itself.";
      btnEl.textContent = "Restart now";
    } else if (s.manual) {
      // macOS (see macupdate.js): the update can't apply itself, so the button opens the
      // downloaded installer and closes the app, and the operator drags the new copy in.
      textEl.innerHTML = "<b>Update ready</b>" + ver +
                         " \u2014 Install closes the app and opens the installer: drag Lower Thirds Engine onto Applications, then choose Replace.";
      btnEl.textContent = "Install";
    } else {
      // autoInstallOnAppQuit is on, so closing the app IS the update \u2014 say so, rather than
      // implying the button is the only way. Dismissing this no longer strands the update.
      textEl.innerHTML = "<b>Update ready</b>" + ver + " \u2014 installs itself when you close the app, or restart now.";
      btnEl.textContent = "Restart now";
    }
    btnEl.style.display = "";
    show();
  } else if (s.status === "current" && s.announce) {
    // Only when the operator explicitly asked (Help > Check for Updates). Previously a
    // successful "you're up to date" produced no feedback whatsoever, so the menu item
    // looked broken. Background checks still stay silent.
    bannerEl.dataset.key = "current";
    if (s.waiting) {
      // macupdate.js: a newer version is out, but its Mac app isn't there yet
      textEl.innerHTML = "<b>Version " + s.waiting + " is coming.</b> Its Mac app is still being made. It shows here as soon as it's ready.";
    } else textEl.innerHTML = "<b>You're up to date.</b>" + (s.version ? " (v" + s.version + ")" : "");
    show();
    hideSoon(s.waiting ? 9000 : 3500);
  } else if (s.status === "error") {
    if (s.quiet) { hide(); return; }   // background (launch/periodic) check — don't nag during a service
    // hide() before returning, matching the two branches above. A bare `return` left the
    // banner VISIBLE carrying whatever the previous status wrote — typically "Update ready"
    // — with the Install button already stripped off by the reset at the top of render().
    bannerEl.dataset.key = "err"; if (dismissed === "err") { hide(); return; }
    bannerEl.classList.add("err");
    textEl.innerHTML = "<b>Update check failed.</b> Will retry shortly.";
    // a reason worth reading (an update that didn't start here) is said in words
    if (s.message && /didn't start/.test(s.message)) { textEl.textContent = ""; const b = document.createElement("b"); b.textContent = "Update skipped. "; textEl.append(b, s.message); }
    show();
    hideSoon(6000);
  } else {
    // idle | checking | current  -> nothing to show
    hide();
  }
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", injectBanner);
} else { injectBanner(); }

// Preload runs at document-start, where document.head/body are still null. An updater
// message arriving before DOMContentLoaded would throw in injectBanner(), so hold the
// latest state and render it once the document exists.
let pendingStatus = null;
ipcRenderer.on("updater:status", (_e, s) => {
  if (document.readyState === "loading" || !document.body) { pendingStatus = s; return; }
  injectBanner(); render(s);
});
window.addEventListener("DOMContentLoaded", () => {
  if (pendingStatus) { injectBanner(); render(pendingStatus); pendingStatus = null; }
});
